/**
 * Every store the player has, with how full it is. Rows and types follow
 * rPrun's XIT INV: exchange warehouses, bases, planet warehouses and ship
 * holds. Fuel tanks are left out, as there.
 */

import type { PrunApi } from '../types/prun-api';
import type { SiteBurnSummary } from './burn';
import { calculateStoreFill, getBaseStorageFill, type StoreFill } from './storage-fill';
import { extractPlanetNaturalId, getEntityDisplayName } from '../lib/address';
import { useShipsStore } from '../stores/entities/ships';
import { useSitesStore } from '../stores/entities/sites';
import { useStorageStore } from '../stores/entities/storage';
import { useWarehouseStore } from '../stores/warehouses';

/** In display order. */
export const INVENTORY_TYPES = ['CX', 'BS', 'WAR', 'SHP'] as const;
export type InventoryType = (typeof INVENTORY_TYPES)[number];

export interface InventoryRow {
  storeId: string;
  type: InventoryType;
  name: string;
  fill: StoreFill;
  /** Set on ship holds only. */
  shipId?: string;
  /** Natural id of the planet a base or planet warehouse is on. */
  planet?: string | null;
}

/** One place on the INV tab: a base with its planet's warehouse, or a single store. */
export interface InventoryPlace {
  main: InventoryRow;
  /** Only on a base. */
  warehouse?: InventoryRow;
}

/**
 * All inventories, by type then name. A store whose base, ship or warehouse
 * is not known yet is skipped: it could not be named.
 */
export function listInventories(burnSummaries: SiteBurnSummary[], now: number): InventoryRow[] {
  const summaryBySite = new Map(burnSummaries.map((s) => [s.siteId, s]));
  const shipByHold = new Map(
    useShipsStore.getState().getAll().map((ship) => [ship.idShipStore, ship])
  );
  const { warehouses } = useWarehouseStore.getState();

  const toRow = (store: PrunApi.Store): InventoryRow | null => {
    switch (store.type) {
      case 'STORE': {
        const site = useSitesStore.getState().getById(store.addressableId);
        if (!site) return null;
        const summary = summaryBySite.get(site.siteId);
        const baseFill = summary && getBaseStorageFill(summary, now).inventory;
        return {
          storeId: store.id,
          type: 'BS',
          name: getEntityDisplayName(site.address),
          fill: baseFill ?? calculateStoreFill(store),
          planet: extractPlanetNaturalId(site.address),
        };
      }
      case 'WAREHOUSE_STORE': {
        const warehouse = warehouses.find(
          (w) => w.warehouseId === store.addressableId || w.storeId === store.id
        );
        if (!warehouse) return null;
        return {
          storeId: store.id,
          type: warehouse.stationNaturalId ? 'CX' : 'WAR',
          name: warehouse.name,
          fill: calculateStoreFill(store),
          planet: warehouse.planetNaturalId,
        };
      }
      case 'SHIP_STORE': {
        const ship = shipByHold.get(store.id);
        if (!ship) return null;
        return {
          storeId: store.id,
          type: 'SHP',
          name: ship.name || ship.registration,
          // A full hold is a well-loaded ship, not a problem to flag.
          fill: { ...calculateStoreFill(store), isFull: false },
          shipId: ship.id,
        };
      }
      default:
        return null;
    }
  };

  return useStorageStore
    .getState()
    .getAll()
    .flatMap((store) => toRow(store) ?? [])
    .sort(
      (a, b) =>
        INVENTORY_TYPES.indexOf(a.type) - INVENTORY_TYPES.indexOf(b.type) ||
        a.name.localeCompare(b.name)
    );
}

/**
 * Joins each warehouse to the base on its planet, keeping the rows' order. A
 * warehouse where the player has no base stays a place of its own.
 */
export function groupByPlace(rows: InventoryRow[]): InventoryPlace[] {
  const onSamePlanet = (row: InventoryRow, type: InventoryType) =>
    row.planet ? rows.find((r) => r.type === type && r.planet === row.planet) : undefined;

  return rows.flatMap((row) => {
    if (row.type === 'WAR' && onSamePlanet(row, 'BS')) return [];
    return { main: row, warehouse: row.type === 'BS' ? onSamePlanet(row, 'WAR') : undefined };
  });
}

/** The fullest few, with any FULL or FULL IN warning ahead of the rest. */
export function fullestInventories(rows: InventoryRow[], count: number): InventoryRow[] {
  const hasWarning = ({ fill }: InventoryRow) => fill.isFull || fill.fullInDays !== null;
  return [...rows]
    .sort(
      (a, b) =>
        Number(hasWarning(b)) - Number(hasWarning(a)) || b.fill.ratio - a.fill.ratio
    )
    .slice(0, count);
}
