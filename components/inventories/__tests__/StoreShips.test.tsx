import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { InventoryDetailView } from '../InventoryDetailView';
import {
  clearAllEntityStores,
  useFlightsStore,
  useShipsStore,
  useSitesStore,
  useStorageStore,
} from '../../../stores/entities';
import { useMaterialsStore } from '../../../stores/reference';
import {
  createAddress,
  createStorageWithItems,
  createTestFlight,
  createTestShip,
  createTestSite,
  createTestStorage,
} from '../../../__tests__/fixtures/factories';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const here = createAddress({ planetName: 'Bober' });
const elsewhere = createAddress({ planetName: 'Katoa' });

let host: HTMLDivElement;
let root: Root;
const button = (label: string) =>
  [...host.querySelectorAll('button')].find((b) => b.textContent?.includes(label));

beforeEach(() => {
  clearAllEntityStores();
  useSitesStore.getState().setAll([createTestSite({ siteId: 'site', address: here })]);
  useStorageStore.getState().setAll([
    { ...createStorageWithItems('site', [{ ticker: 'RAT', name: 'Rations', amount: 50 }]), id: 'base' },
    createTestStorage({ id: 'hold', addressableId: 'docked', type: 'SHIP_STORE', weightLoad: 0, volumeLoad: 0 }),
  ]);
  useShipsStore.getState().setAll([
    createTestShip({ id: 'docked', name: 'Dora', address: here, flightId: null, idShipStore: 'hold' }),
    createTestShip({ id: 'coming', name: 'Inga', address: null, flightId: 'f-in' }),
    // Left this planet for another: neither docked here nor inbound.
    createTestShip({ id: 'gone', name: 'Gerd', address: here, flightId: 'f-out' }),
    createTestShip({ id: 'far', name: 'Fritz', address: elsewhere, flightId: null }),
  ]);
  const arrival = { timestamp: Date.now() + 3_600_000 };
  useFlightsStore.getState().setAll([
    createTestFlight({ id: 'f-in', shipId: 'coming', destination: here, arrival }),
    createTestFlight({ id: 'f-out', shipId: 'gone', destination: elsewhere, arrival }),
  ]);
  useMaterialsStore.getState().clear();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root.render(<InventoryDetailView storeId="base" />));
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  clearAllEntityStores();
});

describe('ships in the contents sheet', () => {
  it('lists ships docked at the place and flying to it, and loads only docked ones', () => {
    act(() => button('SHIPS')!.click());
    expect(button('SHIPS')!.textContent).toContain('1 docked · 1 inbound');
    expect([...host.querySelectorAll('li')].map((li) => li.textContent)).toEqual([
      expect.stringContaining('Dora'),
      expect.stringContaining('Inga'),
    ]);
    expect(host.querySelectorAll('[aria-label^="Load "]')).toHaveLength(1);
  });

  it('always gives the docked count, even when it is 0', () => {
    act(() => useShipsStore.getState().removeOne('docked'));
    expect(button('SHIPS')!.textContent).toContain('0 docked · 1 inbound');
    act(() => useShipsStore.getState().removeOne('coming'));
    expect(button('SHIPS')!.textContent).toMatch(/0 docked$/);
  });

  it('opens Load Cargo for the ship, and Back returns to the contents', () => {
    act(() => button('SHIPS')!.click());
    act(() => host.querySelector<HTMLButtonElement>('[aria-label="Load Dora"]')!.click());
    expect(button('SHIPS')).toBeUndefined();
    act(() => button('Back')!.click());
    expect(button('SHIPS')).toBeDefined();
  });
});
