/**
 * The CAT sort: materials grouped by category, as in APEX's inventories.
 * Order follows rPrun (core/sort-materials.ts): categories A–Z, then the
 * hand-picked order below where there is one, then ticker.
 */

import { getMaterialCategory } from './material-lookup';

/** Categories that players read in a set order rather than A–Z. */
const TICKER_ORDER: Record<string, string[]> = {
  'consumables-basic': [
    'DW', 'RAT', 'OVE', 'EXO', 'PT', 'MED', 'HMS', 'SCN', 'FIM', 'HSS', 'PDA', 'MEA', 'LC', 'WS',
  ],
  'consumables-luxury': ['COF', 'PWO', 'KOM', 'REP', 'ALE', 'SC', 'GIN', 'VG', 'WIN', 'NST'],
  'consumable-bundles': ['PBU', 'SBU', 'TBU', 'EBU', 'CBU'],
  'construction-prefabs': [
    'BBH', 'BDE', 'BSE', 'BTA', 'LBH', 'LDE', 'LSE', 'LTA', 'RBH', 'RDE', 'RSE', 'RTA', 'ABH',
    'ADE', 'ASE', 'ATA', 'HSE',
  ],
  drones: ['DRF', 'DCH'],
  fuels: ['SF', 'FF'],
  'ship-kits': [
    'TCB', 'VSC', 'SCB', 'MCB', 'LCB', 'WCB', 'VCB', 'HCB', 'SSL', 'MSL', 'LSL', 'SFL', 'MFL',
    'LFL',
  ],
};

/** Compares tickers for the CAT sort. Materials with no known category go last. */
export function compareByCategory(tickerA: string, tickerB: string): number {
  const categoryA = getMaterialCategory(tickerA);
  const categoryB = getMaterialCategory(tickerB);
  if (categoryA !== categoryB) {
    if (!categoryA || !categoryB) return categoryA ? -1 : 1;
    return categoryA.localeCompare(categoryB);
  }
  const order = TICKER_ORDER[categoryA] ?? [];
  // Tickers missing from the order follow the ones in it.
  const position = (ticker: string) =>
    order.includes(ticker) ? order.indexOf(ticker) : order.length;
  return position(tickerA) - position(tickerB) || tickerA.localeCompare(tickerB);
}
