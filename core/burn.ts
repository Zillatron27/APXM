/**
 * Burn Rate Calculation Engine
 *
 * Computes daily material consumption/production for each site,
 * determines inventory runout times, and classifies urgency.
 */

import type { PrunApi } from '../types/prun-api';
import { useSettingsStore, type BurnThresholds } from '../stores/settings';
export type { BurnThresholds } from '../stores/settings';
import { getProductionBySiteId } from '../stores/entities/production';
import { getWorkforceBySiteId } from '../stores/entities/workforce';
import { getStorageByAddressableId, useStorageStore } from '../stores/entities/storage';
import { useSitesStore } from '../stores/entities/sites';
import { useShipsStore } from '../stores/entities/ships';
import { useFlightsStore } from '../stores/entities/flights';
import { getEntityDisplayName, extractPlanetNaturalId } from '../lib/address';

// ============================================================================
// Types
// ============================================================================

export type BurnType = 'input' | 'output' | 'workforce';
export type Urgency = 'critical' | 'warning' | 'ok' | 'surplus';

export interface BurnRate {
  materialTicker: string;
  dailyAmount: number; // negative = consuming, positive = producing
  type: BurnType;
  productionInput: number; // daily consumed by production (>= 0)
  productionOutput: number; // daily produced (>= 0)
  workforceConsumption: number; // daily consumed by workforce (>= 0)
  /** Store amount plus workforce remaining allocation plus inbound ship cargo — see calculateSiteBurn. */
  inventoryAmount: number;
  /** Units of inventoryAmount that are still on ships flying to this base (>= 0). */
  inboundAmount: number;
  daysRemaining: number; // Infinity if not consuming
  need: number; // amount to buy to reach green threshold
  urgency: Urgency;
}

export interface SiteBurnSummary {
  siteId: string;
  siteName: string;
  burns: BurnRate[];
  mostUrgent: BurnRate | null;
  /** Any ship is flying to this base's planet — true even when the base excludes inbound, so the UI can still offer the toggle. */
  hasInboundShips: boolean;
  lastCalculated: number;
}

// ============================================================================
// Internal Types
// ============================================================================

interface ProductionRateEntry {
  input: number;
  output: number;
}

interface WorkforceRateEntry {
  consumption: number;
  /** Sum of the needs' remainingAllocation — stock drawn but not yet consumed. */
  allocation: number;
}

// ============================================================================
// Helper Functions (exported for testing)
// ============================================================================

const MS_PER_DAY = 86400000;

/**
 * Net rates below this (units/day) are floating-point noise from balanced
 * production chains — treat as effectively zero consumption. Shared by the
 * site and empire paths so a chain that nets out per-site also nets out
 * when aggregated across sites.
 */
export const NET_RATE_EPSILON = 0.001;

/**
 * Returns the orders that represent the ongoing production plan for rate calculation.
 * Started orders are excluded — when an order starts executing, its inputs are immediately
 * deducted from inventory and it's no longer part of the queue. Including them would
 * double-count rates for materials that are both produced and consumed on the same planet.
 * Of the remaining queued orders, recurring orders take priority (steady-state plan).
 */
export function getOrdersForCalculation(
  orders: PrunApi.ProductionOrder[]
): PrunApi.ProductionOrder[] {
  if (orders.length === 0) return [];
  const queued = orders.filter((o) => !o.started);
  const recurring = queued.filter((o) => o.recurring);
  return recurring.length > 0 ? recurring : queued;
}

/**
 * Calculates daily production input/output rates from production lines.
 * Returns a Map keyed by material ticker.
 */
export function calculateProductionRates(
  lines: PrunApi.ProductionLine[]
): Map<string, ProductionRateEntry> {
  const rates = new Map<string, ProductionRateEntry>();

  for (const line of lines) {
    const orders = getOrdersForCalculation(line.orders);
    if (orders.length === 0) continue;

    // Total cycle duration for relevant orders
    const totalDurationMs = orders.reduce(
      (sum, o) => sum + (o.duration?.millis ?? 0),
      0
    );
    if (totalDurationMs === 0) continue;

    const totalDurationDays = totalDurationMs / MS_PER_DAY;

    for (const order of orders) {
      // Process inputs
      for (const input of order.inputs) {
        const ticker = input.material.ticker;
        // dailyRate = (amount × capacity) / (totalDuration in days)
        const dailyRate = (input.amount * line.capacity) / totalDurationDays;

        const existing = rates.get(ticker) ?? { input: 0, output: 0 };
        existing.input += dailyRate;
        rates.set(ticker, existing);
      }

      // Process outputs
      for (const output of order.outputs) {
        const ticker = output.material.ticker;
        const dailyRate = (output.amount * line.capacity) / totalDurationDays;

        const existing = rates.get(ticker) ?? { input: 0, output: 0 };
        existing.output += dailyRate;
        rates.set(ticker, existing);
      }
    }
  }

  return rates;
}

/**
 * Calculates daily workforce consumption rates.
 * unitsPerInterval is already daily — do not multiply by time or population.
 */
export function calculateWorkforceConsumption(
  workforces: PrunApi.Workforce[]
): Map<string, WorkforceRateEntry> {
  const rates = new Map<string, WorkforceRateEntry>();

  for (const workforce of workforces) {
    // DOMAIN RULES (source: rPrun core/burn.ts):
    // a tier with population <= 1 is reported by the game but doesn't consume (known game bug);
    // capacity 0 means homeless pops after housing was demolished, which don't consume either.
    if (workforce.population <= 1 || workforce.capacity === 0) continue;

    for (const need of workforce.needs) {
      const ticker = need.material.ticker;
      // unitsPerInterval is already the daily rate
      const dailyRate = need.unitsPerInterval;

      const existing = rates.get(ticker) ?? { consumption: 0, allocation: 0 };
      existing.consumption += dailyRate;
      // Nullish guard: workforce entities cached by a build that predates
      // the field, or FIO-sourced ones, carry no allocation.
      existing.allocation += need.remainingAllocation ?? 0;
      rates.set(ticker, existing);
    }
  }

  return rates;
}

/**
 * Extracts inventory amounts from stores, filtering to STORE type only.
 * WAREHOUSE_STORE, SHIP_STORE do not count — game cannot draw workforce/production
 * consumables from them.
 */
export function getInventoryFromStores(
  stores: PrunApi.Store[]
): Map<string, number> {
  const inventory = new Map<string, number>();

  // ONLY type === 'STORE' counts for burn calculation
  const baseStores = stores.filter((s) => s.type === 'STORE');

  for (const store of baseStores) {
    for (const item of store.items) {
      if (item.quantity?.material?.ticker) {
        const ticker = item.quantity.material.ticker;
        const current = inventory.get(ticker) ?? 0;
        inventory.set(ticker, current + item.quantity.amount);
      }
    }
  }

  return inventory;
}

/**
 * The player's ships whose current flight is heading to the given planet.
 * `now` guards a stale store: a flight whose arrival has passed is no longer
 * inbound, whatever the ship still says.
 */
export function getInboundShips(planetNaturalId: string | null, now: number): PrunApi.Ship[] {
  if (planetNaturalId === null) return [];
  return useShipsStore.getState().getAll().filter((ship) => {
    const flight = ship.flightId && useFlightsStore.getState().getById(ship.flightId);
    return (
      flight &&
      flight.arrival.timestamp > now &&
      extractPlanetNaturalId(flight.destination) === planetNaturalId
    );
  });
}

/**
 * Cargo on ships inbound to the given planet, summed by ticker. A freighter
 * already en route is supply the base will have (matches rPrun's BURN).
 */
export function getInboundCargo(
  planetNaturalId: string | null,
  now: number
): { cargo: Map<string, number>; hasShips: boolean } {
  const cargo = new Map<string, number>();
  const ships = getInboundShips(planetNaturalId, now);

  for (const ship of ships) {
    const store = useStorageStore.getState().getById(ship.idShipStore);
    for (const item of store?.items ?? []) {
      if (item.quantity?.material?.ticker) {
        const ticker = item.quantity.material.ticker;
        cargo.set(ticker, (cargo.get(ticker) ?? 0) + item.quantity.amount);
      }
    }
  }

  return { cargo, hasShips: ships.length > 0 };
}

/**
 * Classifies the burn type for a material based on its activity.
 * Priority: output > input > workforce
 */
export function classifyBurnType(
  productionInput: number,
  productionOutput: number,
  workforceConsumption: number
): BurnType {
  const net = productionOutput - productionInput - workforceConsumption;

  if (net > 0) return 'output';
  if (productionInput > 0) return 'input';
  return 'workforce';
}

/**
 * Classifies urgency based on days remaining and net consumption rate.
 */
export function classifyUrgency(
  daysRemaining: number,
  netDailyAmount: number,
  thresholds: BurnThresholds
): Urgency {
  // Net positive = surplus
  if (netDailyAmount >= 0) return 'surplus';

  // Consuming — check thresholds
  if (daysRemaining <= thresholds.critical) return 'critical';
  if (daysRemaining <= thresholds.warning) return 'warning';
  return 'ok';
}

/**
 * Calculates how much material needs to be purchased to reach the resupply target.
 * greenThreshold = resupply target in days (how much inventory to buy up to)
 */
export function calculateNeed(
  netDailyAmount: number,
  inventory: number,
  greenThreshold: number
): number {
  // Not consuming — no need
  if (netDailyAmount >= 0) return 0;

  // Need = (threshold × daily consumption) - current inventory
  const targetInventory = greenThreshold * Math.abs(netDailyAmount);
  return Math.max(0, targetInventory - inventory);
}

/**
 * Extracts a human-readable site name from an address.
 * Derives display names for unnamed planets in named systems.
 */
export function getSiteNameFromAddress(address: PrunApi.Address): string {
  return getEntityDisplayName(address);
}

/**
 * Finds the most urgent burn rate from a list.
 * Prioritizes lowest daysRemaining, with 'input' prioritized over 'workforce' when tied.
 */
export function findMostUrgent(burns: BurnRate[]): BurnRate | null {
  const consuming = burns.filter(
    (b) => b.type === 'input' || b.type === 'workforce'
  );
  if (consuming.length === 0) return null;

  return consuming.sort((a, b) => {
    if (a.daysRemaining !== b.daysRemaining) {
      return a.daysRemaining - b.daysRemaining;
    }
    // Tie-breaker: 'input' before 'workforce'
    if (a.type === 'input' && b.type === 'workforce') return -1;
    if (a.type === 'workforce' && b.type === 'input') return 1;
    return 0;
  })[0];
}

/**
 * Builds one BurnRate from daily rates and inventory. Shared by the per-site
 * and empire paths so both classify days remaining, urgency, and need
 * identically.
 */
function buildBurnRate(
  ticker: string,
  productionInput: number,
  productionOutput: number,
  workforceConsumption: number,
  inventoryAmount: number,
  inboundAmount: number,
  thresholds: BurnThresholds
): BurnRate {
  // Net daily amount: positive = producing, negative = consuming. Noise from a
  // balanced chain becomes exactly 0, so days, urgency and need all agree that
  // the material is not being consumed.
  const net = productionOutput - productionInput - workforceConsumption;
  const dailyAmount = Math.abs(net) < NET_RATE_EPSILON ? 0 : net;

  let daysRemaining: number;
  if (dailyAmount >= 0) {
    daysRemaining = Infinity;
  } else {
    daysRemaining =
      inventoryAmount === 0 ? 0 : inventoryAmount / Math.abs(dailyAmount);
  }

  const type = classifyBurnType(
    productionInput,
    productionOutput,
    workforceConsumption
  );
  const urgency = classifyUrgency(daysRemaining, dailyAmount, thresholds);
  const need = calculateNeed(dailyAmount, inventoryAmount, thresholds.resupply);

  return {
    materialTicker: ticker,
    dailyAmount,
    type,
    productionInput,
    productionOutput,
    workforceConsumption,
    inventoryAmount,
    inboundAmount,
    daysRemaining,
    need,
    urgency,
  };
}

// ============================================================================
// Main Entry Points
// ============================================================================

/**
 * Calculates burn rates for a single site.
 */
export function calculateSiteBurn(siteId: string): SiteBurnSummary {
  const { burnThresholds: thresholds, excludeInboundSiteIds } =
    useSettingsStore.getState();
  const site = useSitesStore.getState().getById(siteId);
  const siteName = site
    ? getSiteNameFromAddress(site.address)
    : 'Unknown Site';

  // Get data from stores
  const productionLines = getProductionBySiteId(siteId);
  const workforceEntity = getWorkforceBySiteId(siteId);
  const stores = getStorageByAddressableId(siteId);

  // Calculate rates
  const productionRates = calculateProductionRates(productionLines);
  const workforceRates = calculateWorkforceConsumption(
    workforceEntity?.workforces ?? []
  );
  const inventory = getInventoryFromStores(stores);
  const inbound = getInboundCargo(
    site ? extractPlanetNaturalId(site.address) : null,
    Date.now()
  );
  const countInbound = !excludeInboundSiteIds.includes(siteId);

  // Collect all material tickers with any activity
  const allTickers = new Set<string>([
    ...productionRates.keys(),
    ...workforceRates.keys(),
  ]);

  const burns: BurnRate[] = [];

  for (const ticker of allTickers) {
    const production = productionRates.get(ticker) ?? { input: 0, output: 0 };
    const workforce = workforceRates.get(ticker) ?? { consumption: 0, allocation: 0 };

    const inboundAmount = countInbound ? (inbound.cargo.get(ticker) ?? 0) : 0;

    burns.push(
      buildBurnRate(
        ticker,
        production.input,
        production.output,
        workforce.consumption,
        // The store holds whole units; the workforce's remaining allocation
        // is the fraction already drawn from it. Both get consumed before
        // the base runs dry, so days/need count both (#102; matches rPrun).
        // Inbound ship cargo is supply the base will have, so it counts too.
        (inventory.get(ticker) ?? 0) + workforce.allocation + inboundAmount,
        inboundAmount,
        thresholds
      )
    );
  }

  return {
    siteId,
    siteName,
    burns,
    mostUrgent: findMostUrgent(burns),
    hasInboundShips: inbound.hasShips,
    lastCalculated: Date.now(),
  };
}

/**
 * Calculates burn rates for all sites.
 */
export function calculateAllBurns(): SiteBurnSummary[] {
  const sites = useSitesStore.getState().getAll();
  return sites.map((site) => calculateSiteBurn(site.siteId));
}

/**
 * Aggregates per-site burns into one empire-wide row per material.
 *
 * Rates and inventory are summed across sites; daysRemaining is
 * Σinventory / |Σnet| — never an average of per-site days — and need is
 * recomputed at the empire level, so a site producing a material offsets
 * the sites consuming it. Unlike a site's mostUrgent, an empire row can
 * legitimately be 'surplus': a material net-produced across the empire
 * needs no resupply purchase.
 *
 * Inventory counts only sites where the material has burn activity,
 * matching the per-site semantics (stock at an inactive site feeds no
 * burn until it is shipped somewhere that consumes it).
 */
export function aggregateEmpireBurn(
  summaries: SiteBurnSummary[],
  thresholds: BurnThresholds
): BurnRate[] {
  interface MaterialTotals {
    productionInput: number;
    productionOutput: number;
    workforceConsumption: number;
    inventoryAmount: number;
    inboundAmount: number;
  }

  const totals = new Map<string, MaterialTotals>();

  for (const summary of summaries) {
    for (const burn of summary.burns) {
      const existing = totals.get(burn.materialTicker) ?? {
        productionInput: 0,
        productionOutput: 0,
        workforceConsumption: 0,
        inventoryAmount: 0,
        inboundAmount: 0,
      };
      existing.productionInput += burn.productionInput;
      existing.productionOutput += burn.productionOutput;
      existing.workforceConsumption += burn.workforceConsumption;
      existing.inventoryAmount += burn.inventoryAmount;
      existing.inboundAmount += burn.inboundAmount;
      totals.set(burn.materialTicker, existing);
    }
  }

  const rows: BurnRate[] = [];
  for (const [ticker, t] of totals) {
    rows.push(
      buildBurnRate(
        ticker,
        t.productionInput,
        t.productionOutput,
        t.workforceConsumption,
        t.inventoryAmount,
        t.inboundAmount,
        thresholds
      )
    );
  }
  return rows;
}
