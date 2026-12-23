import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { InventoriesView } from '../InventoriesView';
import { InventoriesPanel } from '../InventoriesPanel';
import { useGameState } from '../../../stores/gameState';
import { useSettingsStore } from '../../../stores/settings';
import { useStorageStore } from '../../../stores/entities/storage';
import type { InventoryRow, InventoryType } from '../../../core/inventories';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const row = (type: InventoryType, name: string, ratio: number): InventoryRow => ({
  storeId: `${type}-${name}`,
  type,
  name,
  fill: { ratio, inboundRatio: 0, unit: 't', isFull: false, fullInDays: null },
  ...(type === 'SHP' && { shipId: `id-${name}` }),
});
const rows = [
  row('CX', 'ANT', 0.1),
  row('BS', 'Katoa', 0.2),
  row('BS', 'Montem', 0.9),
  row('WAR', 'Montem', 0.3),
  row('SHP', 'AVI-0042', 0.4),
  row('SHP', 'AVI-0043', 0.5),
];
vi.mock('../useInventories', () => ({ useInventories: () => rows }));

let host: HTMLDivElement;
let root: Root;
const render = (ui: React.ReactElement) => act(() => root.render(ui));
const bars = () =>
  [...host.querySelectorAll('[role=img]')].map((b) => b.getAttribute('aria-label')!.split(' ')[0]);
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
  it('orders the filters ALL, CX, BS, WAR, SHP and combines them', () => {
    render(<InventoriesView />);
    const labels = [...host.querySelectorAll('button')].map((b) => b.textContent!.trim());
    expect(labels.slice(0, 5)).toEqual(['ALL', 'CX', 'BS', 'WAR', 'SHP']);

    act(() => button('CX').click());
    act(() => button('WAR').click());
    expect(bars()).toEqual(['CX', 'WAR']);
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
    const input = host.querySelector('input')!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'mont');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    expect(bars()).toEqual(['BS', 'WAR']);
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
    expect(bars()).toEqual(['BS', 'SHP', 'SHP', 'WAR', 'BS']);
    act(() => button('View\u00a0all').click());
    expect(useGameState.getState().activeTab).toBe('inventories');
  });

  it('collapses, and stays collapsed after leaving the tab', () => {
    useSettingsStore.setState({ inventoriesPanelCollapsed: false });
    render(<InventoriesPanel />);
    act(() => host.querySelector<HTMLButtonElement>('[aria-label="Collapse panel"]')!.click());
    render(<div />);
    render(<InventoriesPanel />);
    expect(host.querySelector('[aria-label="Expand panel"]')).not.toBeNull();
  });
});
