// Cargo planning: which local materials can go into a ship's hold, or between
// a base and its warehouse, from where, and how many fit. Pure decision logic —
// the transfers are driven by lib/ship-actions.ts. Unlike fuel (volume-only),
// these stores are constrained by BOTH weight and volume.
//
// Same accepted location gap as core/refuel.ts: atSameLocation compares
// PLANET/STATION lines only, so deep-space (system-only) warehouses never
// match.

import type { PrunApi } from '../types/prun-api';
import { atSameLocation } from '../lib/act/actions/utils';
import type { MaterialInfo } from '../stores/reference';
import { stockOf } from './refuel';

/**
 * Where stock sits, in the game's own terms: base inventory or warehouse.
 * SHIP is the hold or tank of another of your ships at the same place.
 */
export type CargoSource = 'INV' | 'WAR' | 'SHIP';

export interface LoadableMaterial {
  ticker: string;
  /** FIO camelCase name — display via toDisplayName / material lookup. */
  name: string;
  sourceStoreId: string;
  source: CargoSource;
  stock: number;
  /** Units that fit the target store ALONE (per-row cap; the combined fit across a
   *  multi-material pick is validated separately). */
  maxUnits: number;
}

export interface LoadPick {
  ticker: string;
  sourceStoreId: string;
  amount: number;
}

export type ValidatedPick = LoadPick & { name: string; source: CargoSource };

export type ValidatedLoad =
  | { ok: true; picks: ValidatedPick[] }
  | { ok: false; reason: string };

export type LoadableList =
  | { available: true; materials: LoadableMaterial[]; freeWeight: number; freeVolume: number }
  | { available: false; reason: 'no-hold' | 'hold-full' | 'nothing-loadable' | 'no-reference-data' };

function cargoSource(store: PrunApi.Store): CargoSource {
  if (store.type === 'STORE') return 'INV';
  return store.type === 'WAREHOUSE_STORE' ? 'WAR' : 'SHIP';
}

function localSourceStores(ship: PrunApi.Ship, allStores: PrunApi.Store[]): PrunApi.Store[] {
  const own = new Set([ship.idShipStore, ship.idStlFuelStore, ship.idFtlFuelStore]);
  const hold = allStores.find((s) => s.id === ship.idShipStore);
  if (!hold) return [];
  return allStores.filter((s) => !own.has(s.id) && atSameLocation(s, hold));
}

/**
 * Every material available to load, one entry per store holding it: base and
 * warehouse stock load separately, so the user picks from either or both.
 * maxUnits is the fit of that entry alone — min(stock, weight fit, volume fit).
 */
export function listLoadableMaterials(
  ship: PrunApi.Ship,
  allStores: PrunApi.Store[],
  getMaterial: (ticker: string) => MaterialInfo | undefined
): LoadableList {
  const hold = allStores.find((s) => s.id === ship.idShipStore);
  if (!hold) return { available: false, reason: 'no-hold' };
  return listTransferable(hold, localSourceStores(ship, allStores), getMaterial);
}

/** Every material that can move from one store to another at the same place. */
export function listMovableMaterials(
  sourceStoreId: string,
  targetStoreId: string,
  allStores: PrunApi.Store[],
  getMaterial: (ticker: string) => MaterialInfo | undefined
): LoadableList {
  const source = allStores.find((s) => s.id === sourceStoreId);
  const target = allStores.find((s) => s.id === targetStoreId);
  if (!source || !target || !atSameLocation(source, target)) {
    return { available: false, reason: 'no-hold' };
  }
  return listTransferable(target, [source], getMaterial);
}

function listTransferable(
  target: PrunApi.Store,
  sourceStores: PrunApi.Store[],
  getMaterial: (ticker: string) => MaterialInfo | undefined
): LoadableList {
  const freeWeight = target.weightCapacity - target.weightLoad;
  const freeVolume = target.volumeCapacity - target.volumeLoad;
  if (freeWeight <= 0 || freeVolume <= 0) return { available: false, reason: 'hold-full' };

  const sources: { ticker: string; store: PrunApi.Store; stock: number }[] = [];
  let sawUnknownMaterial = false;
  for (const store of sourceStores) {
    const tickers = new Set(store.items.flatMap((item) => item.quantity?.material.ticker ?? []));
    for (const ticker of tickers) {
      const stock = stockOf(store, ticker);
      if (stock > 0) sources.push({ ticker, store, stock });
    }
  }
  if (sources.length === 0) return { available: false, reason: 'nothing-loadable' };

  const materials: LoadableMaterial[] = [];
  for (const { ticker, store, stock } of sources) {
    const mat = getMaterial(ticker);
    if (!mat) {
      sawUnknownMaterial = true;
      continue;
    }
    // + 1e-6: float division can land just under a whole number, losing a unit
    const maxUnits = Math.min(
      stock,
      Math.floor(freeWeight / mat.weight + 1e-6),
      Math.floor(freeVolume / mat.volume + 1e-6)
    );
    if (maxUnits <= 0) continue;
    materials.push({
      ticker,
      name: mat.name,
      sourceStoreId: store.id,
      source: cargoSource(store),
      stock,
      maxUnits,
    });
  }
  if (materials.length === 0) {
    // Stock existed but nothing made the list: either reference data is
    // missing (can't compute fit) or nothing fits the remaining space.
    return { available: false, reason: sawUnknownMaterial ? 'no-reference-data' : 'hold-full' };
  }
  materials.sort(
    (a, b) => a.ticker.localeCompare(b.ticker) || a.source.localeCompare(b.source)
  );
  return { available: true, materials, freeWeight, freeVolume };
}

/**
 * Act-time recheck of the user's picks against live data: every pick must
 * still source (refuse the whole run otherwise — no silent substitution),
 * amounts are re-capped to current stock (a clamp is visible in the returned
 * amounts), and the COMBINED weight+volume of the batch must fit the target.
 *
 * @param list - What can be transferred now, listed at act time
 */
export function validatePicks(
  picks: LoadPick[],
  list: LoadableList,
  getMaterial: (ticker: string) => MaterialInfo | undefined
): ValidatedLoad {
  const active = picks.filter((p) => p.amount > 0);
  if (active.length === 0) return { ok: false, reason: 'Nothing selected' };

  if (!list.available) return { ok: false, reason: 'Nothing here can be transferred any more' };

  let weight = 0;
  let volume = 0;
  const validated: ValidatedPick[] = [];
  for (const pick of active) {
    const row = list.materials.find(
      (m) => m.ticker === pick.ticker && m.sourceStoreId === pick.sourceStoreId
    );
    const mat = getMaterial(pick.ticker);
    if (!row || !mat) return { ok: false, reason: `${pick.ticker} is no longer available here` };
    const amount = Math.min(pick.amount, row.stock);
    weight += amount * mat.weight;
    volume += amount * mat.volume;
    validated.push({
      ticker: pick.ticker,
      name: row.name,
      amount,
      sourceStoreId: row.sourceStoreId,
      source: row.source,
    });
  }
  if (weight > list.freeWeight || volume > list.freeVolume) {
    return { ok: false, reason: 'Selection exceeds the capacity left' };
  }
  return { ok: true, picks: validated };
}
