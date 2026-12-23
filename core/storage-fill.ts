/**
 * How full a base's storage and planet warehouse are, and whether the base is
 * about to run out of room. Rules follow rPrun's XIT BS inventory bars
 * (core/storage-analysis.ts), with two differences:
 *  - Inbound cargo is reported apart from the current load, so a base never
 *    reads as fuller than it is.
 *  - A base that is full now is always reported full. rPrun lets a ship on its
 *    way there clear that; here the ship only holds back the forecast.
 */

import type { PrunApi } from '../types/prun-api';
import { getInboundShips, type SiteBurnSummary } from './burn';
import {
  materialDimensionsLookup,
  type MaterialDimensionsLookup,
  type StoreCapacity,
} from './resupply';
import { getBaseWarehouseStore } from './base-stores';
import { getStorageByAddressableId, useStorageStore } from '../stores/entities/storage';
import { useSitesStore } from '../stores/entities/sites';
import { useSettingsStore } from '../stores/settings';
import { deriveBurnEntry, useSiteSourceStore } from '../stores/site-data-sources';
import { extractPlanetNaturalId } from '../lib/address';

/** Item sizes make an exact 100% rare, so this counts as full (rPrun). */
export const FULL_RATIO = 0.99;
/** Forecasts further out than this are not yet worth acting on (rPrun). */
export const FILL_WARNING_DAYS = 2.9;

export interface StoreFill {
  /** Current load over capacity in the fuller of weight and volume. */
  ratio: number;
  /** What inbound cargo would add, in the same dimension. */
  inboundRatio: number;
  unit: 't' | 'm³';
  isFull: boolean;
  /** Days until full, only when that is close enough to warn about. */
  fullInDays: number | null;
}

export type BaseStoreFill = StoreFill & { storeId: string };

export interface BaseStorageFill {
  inventory: BaseStoreFill | null;
  warehouse: BaseStoreFill | null;
}

const ratioOf = (load: number, capacity: number) => (capacity > 0 ? load / capacity : 0);

export function calculateStoreFill(
  store: StoreCapacity,
  inboundHolds: StoreCapacity[] = []
): StoreFill {
  const inboundWeight = inboundHolds.reduce((sum, hold) => sum + hold.weightLoad, 0);
  const inboundVolume = inboundHolds.reduce((sum, hold) => sum + hold.volumeLoad, 0);
  const weight = {
    unit: 't' as const,
    ratio: ratioOf(store.weightLoad, store.weightCapacity),
    inboundRatio: ratioOf(inboundWeight, store.weightCapacity),
  };
  const volume = {
    unit: 'm³' as const,
    ratio: ratioOf(store.volumeLoad, store.volumeCapacity),
    inboundRatio: ratioOf(inboundVolume, store.volumeCapacity),
  };
  const fuller = volume.ratio > weight.ratio ? volume : weight;
  return { ...fuller, isFull: fuller.ratio >= FULL_RATIO, fullInDays: null };
}

/** Fill of a ship's hold. A full one is a well-loaded ship, not a problem to flag. */
export function calculateHoldFill(hold: StoreCapacity): StoreFill {
  return { ...calculateStoreFill(hold), isFull: false };
}

/**
 * Days until the store fills at the base's net daily output. Infinity when it
 * is not filling; null when a material's size is unknown, since leaving it out
 * would make the forecast wrong either way.
 *
 * An inbound ship's whole hold counts as extra room: it is expected to take
 * finished goods away.
 */
export function daysUntilFull(
  store: StoreCapacity,
  burns: SiteBurnSummary['burns'],
  inboundHolds: StoreCapacity[],
  dimensions: MaterialDimensionsLookup
): number | null {
  let netWeight = 0;
  let netVolume = 0;
  for (const { materialTicker, dailyAmount } of burns) {
    const material = dimensions(materialTicker);
    if (!material) return null;
    netWeight += dailyAmount * material.weight;
    netVolume += dailyAmount * material.volume;
  }
  let weightRoom = store.weightCapacity - store.weightLoad;
  let volumeRoom = store.volumeCapacity - store.volumeLoad;
  for (const hold of inboundHolds) {
    weightRoom += hold.weightCapacity;
    volumeRoom += hold.volumeCapacity;
  }
  return Math.min(
    netWeight > 0 ? Math.max(weightRoom, 0) / netWeight : Infinity,
    netVolume > 0 ? Math.max(volumeRoom, 0) / netVolume : Infinity
  );
}

/**
 * Whether to warn: the base fills soon, and before a resupply ship is due to
 * bring relief. Resupply is due when the most urgent consumable has a day left.
 */
export function shouldWarnOfFill(fillDays: number, mostUrgentDays: number): boolean {
  return fillDays <= FILL_WARNING_DAYS && fillDays < Math.max(mostUrgentDays - 1, 0);
}

/** Fill of a base's storage and its planet's warehouse; null where there is none. */
export function getBaseStorageFill(summary: SiteBurnSummary, now: number): BaseStorageFill {
  const { siteId, burns, mostUrgent } = summary;
  const warehouseStore = getBaseWarehouseStore(siteId);
  const warehouse = warehouseStore
    ? { ...calculateStoreFill(warehouseStore), storeId: warehouseStore.id }
    : null;

  const store = getStorageByAddressableId(siteId).find((s) => s.type === 'STORE');
  if (!store) return { inventory: null, warehouse };

  const inboundHolds = useSettingsStore.getState().excludeInboundSiteIds.includes(siteId)
    ? []
    : getInboundHolds(siteId, now);
  const inventory = { ...calculateStoreFill(store, inboundHolds), storeId: store.id };

  // Half the burn data would give a forecast for a base that doesn't exist.
  const hasBurnData =
    deriveBurnEntry(useSiteSourceStore.getState().getById(siteId)) !== undefined;
  if (!inventory.isFull && hasBurnData) {
    const days = daysUntilFull(store, burns, inboundHolds, materialDimensionsLookup());
    if (days !== null && shouldWarnOfFill(days, mostUrgent?.daysRemaining ?? Infinity)) {
      inventory.fullInDays = days;
    }
  }
  return { inventory, warehouse };
}

function getInboundHolds(siteId: string, now: number): PrunApi.Store[] {
  const site = useSitesStore.getState().getById(siteId);
  const planet = site ? extractPlanetNaturalId(site.address) : null;
  return getInboundShips(planet, now).flatMap(
    (ship) => useStorageStore.getState().getById(ship.idShipStore) ?? []
  );
}
