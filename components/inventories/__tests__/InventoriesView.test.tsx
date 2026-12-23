import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { InventoriesView } from '../InventoriesView';
import { InventoriesPanel } from '../InventoriesPanel';
import { useGameState } from '../../../stores/gameState';
import { useStorageStore } from '../../../stores/entities/storage';
import { createStorageWithItems } from '../../../__tests__/fixtures/factories';
import type { InventoryRow, InventoryType } from '../../../core/inventories';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const row = (
  type: InventoryType,
  name: string,
  ratio: number,
  planet: string | null = null
): InventoryRow => ({
  planet,
  storeId: `${type}-${name}`,
  type,
  name,
  fill: { ratio, inboundRatio: 0, unit: 't', isFull: false, fullInDays: null },
  ...(type === 'SHP' && { shipId: `id-${name}` }),
});
const rows = [
  row('CX', 'ANT', 0.1),
  row('BS', 'Katoa', 0.2, 'p-katoa'),
  row('BS', 'Montem', 0.9, 'p-montem'),
  row('WAR', 'Montem', 0.3, 'p-montem'),
  row('WAR', 'Promitor', 0.1, 'p-promitor'),
  row('SHP', 'AVI-0042', 0.4),
  row('SHP', 'AVI-0043', 0.5),
];
vi.mock('../useInventories', () => ({ useInventories: () => rows }));

let host: HTMLDivElement;
let root: Root;
const render = (ui: React.ReactElement) => act(() => root.render(ui));
const bars = () =>
  [...host.querySelectorAll('[role=img]')].map((b) => b.getAttribute('aria-label')!.split(' ')[0]);
const type = (text: string) =>
  act(() => {
    const input = host.querySelector('input')!;
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, text);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
const button = (text: string) =>
  [...host.querySelectorAll('button')].find((b) => b.textContent?.trim() === text)!;

beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  useGameState.setState({
    inventoryFilters: new Set(['all']),
    activeTab: 'status',
    detailView: null,
  });
  useStorageStore.setState({ fetched: true, dataSource: 'websocket', lastUpdated: Date.now() });
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

describe('InventoriesView', () => {
  it('orders the filters ALL, CX, INV, WAR, SHP and combines them', () => {
    render(<InventoriesView />);
    const labels = [...host.querySelectorAll('button')].map((b) => b.textContent!.trim());
    expect(labels.slice(0, 5)).toEqual(['ALL', 'CX', 'INV', 'WAR', 'SHP']);

    act(() => button('CX').click());
    act(() => button('SHP').click());
    expect(bars()).toEqual(['CX', 'SHP', 'SHP']);
  });

  it('shows a base and its warehouse as one entry under INV or WAR', () => {
    render(<InventoriesView />);
    act(() => button('INV').click());
    expect(bars()).toEqual(['INV', 'INV', 'WAR']);
    expect(host.textContent).not.toContain('Promitor');

    act(() => button('WAR').click());
    act(() => button('INV').click());
    // Katoa has no warehouse; Promitor has one but no base.
    expect(bars()).toEqual(['INV', 'WAR', 'WAR']);
    expect(host.textContent).not.toContain('Katoa');
    expect(host.textContent).toContain('Promitor');
  });

  it('opens at the top even when the tab was scrolled down', () => {
    render(<main />);
    const main = host.querySelector('main')!;
    main.scrollTop = 500;
    render(<main><InventoriesView /></main>);
    expect(host.querySelector('main')).toBe(main);
    expect(main.scrollTop).toBe(0);
  });

  it('searches by name whatever the case', () => {
    render(<InventoriesView />);
    type('mont');
    expect(bars()).toEqual(['INV', 'WAR']);
  });

  it('finds the places holding a material, and how much', () => {
    useStorageStore.setState({
      entities: new Map(
        [
          ['BS-Montem', 1200],
          ['WAR-Montem', 34],
        ].map(([id, amount]) => [
          id as string,
          createStorageWithItems(id as string, [{ ticker: 'RAT', name: 'Rations', amount: amount as number }]),
        ])
      ),
    });
    render(<InventoriesView />);
    type('rat');
    expect(host.textContent).toContain('RAT: 1,234 in 1 place');
    expect(host.textContent).toContain('1,234 RAT');
    expect(bars()).toEqual(['INV', 'WAR']);
  });

  it('opens the ship sheet from a ship row', () => {
    render(<InventoriesView />);
    act(() => [...host.querySelectorAll('button')].find((b) => b.textContent!.includes('AVI-0042'))!.click());
    expect(useGameState.getState().detailView).toEqual({
      type: 'ship',
      shipId: 'id-AVI-0042',
      shipName: 'AVI-0042',
    });
  });

  it('opens the base store when the row also shows a warehouse', () => {
    render(<InventoriesView />);
    act(() => host.querySelector<HTMLElement>('[aria-label^="WAR 30%"]')!.click());
    expect(useGameState.getState().detailView).toMatchObject({ storeId: 'BS-Montem', storeType: 'BS' });
  });

  it('opens the contents of a base without a warehouse', () => {
    render(<InventoriesView />);
    act(() => [...host.querySelectorAll('button')].find((b) => b.textContent!.includes('Katoa'))!.click());
    expect(useGameState.getState().detailView).toEqual({
      type: 'inventory',
      storeId: 'BS-Katoa',
      storeName: 'Katoa',
      storeType: 'BS',
    });
  });

  it('shows where stock came from only when it is not live', () => {
    render(<InventoriesView />);
    expect(host.textContent).not.toMatch(/cached|FIO/);
    act(() => useStorageStore.setState({ dataSource: 'cache', lastUpdated: Date.now() - 3 * 3600_000 }));
    expect(host.textContent).toContain('cached · 3h ago');
    act(() => useStorageStore.setState({ dataSource: 'fio' }));
    expect(host.textContent).toContain('FIO data');
  });
});

describe('InventoriesPanel', () => {
  it('shows the five fullest and opens the INV tab', () => {
    render(<InventoriesPanel />);
    expect(bars()).toEqual(['INV', 'SHP', 'SHP', 'WAR', 'INV']);
    act(() => button('View\u00a0all').click());
    expect(useGameState.getState().activeTab).toBe('inventories');
  });
});
