/** What a store holds, one line per material. */

import type { PrunApi } from '../types/prun-api';
import { getMaterialCategory } from '../lib/material-lookup';

export interface StoreContentsLine {
  id: string;
  /** Null when the game does not say what is inside, as with sealed shipments. */
  material: { ticker: string; amount: number } | null;
  /** Contract cargo: takes up room, but is not free stock. */
  isShipment: boolean;
  weight: number;
  volume: number;
}

export type ContentsSort = 'type' | 'amount' | 'name';

/**
 * Free stock is added up per material. Shipments stay separate, so stock never
 * looks larger than what can be used, yet the lines still add up to the load.
 */
export function listStoreContents(store: PrunApi.Store, sort: ContentsSort): StoreContentsLine[] {
  const lines = new Map<string, StoreContentsLine>();
  for (const { id, type, quantity, weight, volume } of store.items) {
    const isShipment = type === 'SHIPMENT';
    const key = isShipment || !quantity ? id : `stock-${quantity.material.ticker}`;
    const line = lines.get(key);
    if (line?.material && quantity) {
      line.material.amount += quantity.amount;
      line.weight += weight;
      line.volume += volume;
      continue;
    }
    const material = quantity
      ? { ticker: quantity.material.ticker, amount: quantity.amount }
      : null;
    lines.set(key, { id: key, material, isShipment, weight, volume });
  }
  return [...lines.values()].sort((a, b) => compareLines(a, b, sort));
}

function compareLines(a: StoreContentsLine, b: StoreContentsLine, sort: ContentsSort): number {
  if (a.isShipment !== b.isShipment) return a.isShipment ? 1 : -1;
  if (!a.material || !b.material) return Number(!a.material) - Number(!b.material);
  const byTicker = a.material.ticker.localeCompare(b.material.ticker);
  switch (sort) {
    case 'name':
      return byTicker;
    case 'amount':
      return b.material.amount - a.material.amount || byTicker;
    case 'type':
      return compareCategories(a.material.ticker, b.material.ticker) || byTicker;
  }
}

/** Materials with no known category go last. */
function compareCategories(tickerA: string, tickerB: string): number {
  const a = getMaterialCategory(tickerA);
  const b = getMaterialCategory(tickerB);
  return Number(!a) - Number(!b) || a.localeCompare(b);
}
