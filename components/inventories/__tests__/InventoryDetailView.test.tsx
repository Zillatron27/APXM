import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { InventoryDetailView } from '../InventoryDetailView';
import { useGameState } from '../../../stores/gameState';
import { useStorageStore } from '../../../stores/entities/storage';
import { createStorageWithItems, createTestStorage } from '../../../__tests__/fixtures/factories';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('../useInventories', () => ({
  useInventories: () => [
    {
      storeId: 'base',
      type: 'BS',
      name: 'Katoa',
      planet: 'p-katoa',
      fill: { ratio: 0.8, inboundRatio: 0, unit: 't', isFull: false, fullInDays: 2.4 },
    },
    {
      storeId: 'wh',
      type: 'WAR',
      name: 'Katoa',
      planet: 'p-katoa',
      fill: { ratio: 0.1, inboundRatio: 0, unit: 't', isFull: false, fullInDays: null },
    },
    {
      storeId: 'cx',
      type: 'CX',
      name: 'ANT',
      fill: { ratio: 0.1, inboundRatio: 0, unit: 't', isFull: false, fullInDays: null },
    },
  ],
}));

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  useStorageStore.getState().clear();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const tap = (label: string) =>
  act(() => [...host.querySelectorAll('button')].find((b) => b.textContent === label)!.click());
const tickers = () => [...host.querySelectorAll('tbody tr')].map((r) => r.children[0].textContent);

describe('InventoryDetailView', () => {
  it('shows exact weight and volume, the forecast, and materials to sort and filter', () => {
    const items = createStorageWithItems('site-1', [
      { ticker: 'RAT', name: 'Rations', amount: 5 },
      { ticker: 'FE', name: 'Iron', amount: 1200 },
    ]).items;
    useStorageStore.getState().setAll([
      createTestStorage({
        id: 'base',
        items,
        weightLoad: 1240.299,
        weightCapacity: 1500,
        volumeLoad: 0.29,
        volumeCapacity: 1500,
      }),
    ]);
    act(() => root.render(<InventoryDetailView storeId="base" />));

    expect(host.textContent).toContain('1,240.29 / 1,500 t');
    expect(host.textContent).toContain('0.29 / 1,500 m³');
    expect(host.textContent).toContain('FULL IN 2D');
    expect(tickers()).toEqual(['FE', 'RAT']);

    tap('AMOUNT ▼');
    expect(tickers()).toEqual(['FE', 'RAT']);
    tap('AMOUNT ▼');
    expect(tickers()).toEqual(['RAT', 'FE']);
    tap('AMOUNT ▲');
    expect(tickers()).toEqual(['FE', 'RAT']);

    tap('CAT');
    expect(tickers()).toEqual(['RAT', 'FE']);

    tap('CONS');
    expect(tickers()).toEqual(['RAT']);
    tap('ALL');
    expect(tickers()).toHaveLength(2);
  });

  it('switches between a base and its warehouse, and only there', () => {
    useStorageStore
      .getState()
      .setAll(['base', 'wh', 'cx'].map((id) => createTestStorage({ id })));
    const pressed = () => host.querySelector('[aria-pressed="true"]')?.textContent;

    act(() => root.render(<InventoryDetailView storeId="base" />));
    expect(pressed()).toBe('INV');
    tap('WAR');
    expect(useGameState.getState().detailView).toEqual({
      type: 'inventory',
      storeId: 'wh',
      storeName: 'Katoa',
      storeType: 'WAR',
    });
    act(() => root.render(<InventoryDetailView storeId="wh" />));
    expect(pressed()).toBe('WAR');

    act(() => root.render(<InventoryDetailView storeId="cx" />));
    expect(pressed()).toBeUndefined();
  });

  it('says so when the store is empty or gone', () => {
    useStorageStore.getState().setAll([createTestStorage({ id: 'base' })]);
    act(() => root.render(<InventoryDetailView storeId="base" />));
    expect(host.textContent).toContain('Empty');
    act(() => useStorageStore.getState().clear());
    expect(host.textContent).toContain('Inventory data unavailable');
  });
});
