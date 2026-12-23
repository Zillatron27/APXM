import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { LoadCargoPicker } from '../LoadCargoPicker';
import type { CargoSource, LoadableMaterial } from '../../../core/load-cargo';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const row = (ticker: string, source: CargoSource, stock: number): LoadableMaterial => ({
  ticker,
  name: ticker,
  source,
  sourceStoreId: `store-${source}`,
  stock,
  maxUnits: stock,
});

// ADE only in the warehouse, FIM only in the base, RAT in both, SF in another ship.
const materials = [
  row('ADE', 'WAR', 48),
  row('FIM', 'INV', 758),
  row('RAT', 'INV', 50),
  row('RAT', 'WAR', 500),
  row('SF', 'SHIP', 20),
];

vi.mock('../useLoadableMaterials', () => ({
  useLoadableMaterials: () => ({ available: true, materials, freeWeight: 5000, freeVolume: 5000 }),
  LOADABLE_REASON_TEXT: {},
}));

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root.render(<LoadCargoPicker shipId="ship-1" onClose={() => {}} />));
});

afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const button = (label: string) =>
  [...host.querySelectorAll('button')].find((b) => b.textContent?.startsWith(label))!;
const inputs = () => [...host.querySelectorAll('input')];
const rows = () => inputs().map((i) => i.getAttribute('aria-label'));
const sourceTags = () =>
  [...host.querySelectorAll('span')].map((s) => s.textContent).filter((t) => t === 'INV' || t === 'WAR' || t === 'SHIP');
const tap = (label: string) => act(() => button(label).click());

describe('LoadCargoPicker filters', () => {
  it('orders the filters ALL, INV, WAR, CONS, OTHER', () => {
    const labels = [...host.querySelectorAll('button')].slice(0, 5).map((b) => b.textContent);
    expect(labels).toEqual(['ALL (5)', 'INV (2)', 'WAR (2)', 'CONS', 'OTHER']);
  });

  it.each([
    ['INV', ['FIM amount from INV', 'RAT amount from INV']],
    ['WAR', ['ADE amount from WAR', 'RAT amount from WAR']],
    ['CONS', ['FIM amount from INV', 'RAT amount from INV', 'RAT amount from WAR']],
    ['OTHER', ['ADE amount from WAR', 'SF amount from SHIP']],
  ])('%s shows only its own rows', (label, expected) => {
    tap(label);
    expect(rows()).toEqual(expected);
  });

  it('tags the source only on a material listed twice or held by another ship', () => {
    expect(sourceTags()).toEqual(['INV', 'WAR', 'SHIP']);
    tap('INV');
    expect(sourceTags()).toEqual([]);
  });

  it('can open on one store, naming the ship', () => {
    act(() => root.unmount());
    root = createRoot(host);
    act(() =>
      root.render(
        <LoadCargoPicker shipId="ship-1" initialFilter="war" heading="Loading Dora" onClose={() => {}} />
      )
    );
    expect(host.textContent).toContain('Loading Dora');
    expect(rows()).toEqual(['ADE amount from WAR', 'RAT amount from WAR']);
  });

  it('keeps an amount entered under one filter when switching to another', () => {
    tap('INV');
    act(() => button('+10').click());
    tap('WAR');
    expect(inputs().map((i) => i.value)).toEqual(['', '']);
    tap('ALL');
    expect(inputs().map((i) => i.value)).toEqual(['', '10', '', '', '']);
  });
});
