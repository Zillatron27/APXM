import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { InventoriesView } from '../InventoriesView';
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

const runShipUnload = vi.hoisted(() => vi.fn());
vi.mock('../../../lib/ship-actions', () => ({ runShipUnload, runShipLoadCargo: vi.fn() }));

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
    createTestShip({ id: 'docked', name: 'Dora', registration: 'AVI-001', address: here, flightId: null, idShipStore: 'hold' }),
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
  useMaterialsStore
    .getState()
    .setAll([{ ticker: 'RAT', name: 'rations', category: '', weight: 0.21, volume: 0.1 }]);
  runShipUnload.mockReset();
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

  const unloadDora = () => host.querySelector<HTMLButtonElement>('[aria-label="Unload Dora"]')!;
  const fillHold = () =>
    act(() =>
      useStorageStore.getState().setOne(
        createTestStorage({
          id: 'hold',
          addressableId: 'docked',
          type: 'SHIP_STORE',
          weightLoad: 250,
          weightCapacity: 500,
          volumeLoad: 10,
          volumeCapacity: 500,
        })
      )
    );

  it('unloads a docked ship, but not an empty one', async () => {
    act(() => button('SHIPS')!.click());
    expect(host.textContent).toContain('0% t');
    expect(unloadDora().disabled).toBe(true);

    fillHold();
    expect(host.textContent).toContain('50% t');
    runShipUnload.mockResolvedValue({ ok: true });
    await act(async () => unloadDora().click());
    expect(runShipUnload).toHaveBeenCalledExactlyOnceWith('AVI-001');
  });

  it('shows why an unload failed, and stops offering one APEX refused', async () => {
    act(() => button('SHIPS')!.click());
    fillHold();
    runShipUnload.mockResolvedValueOnce({ ok: false, error: 'No space' });
    await act(async () => unloadDora().click());
    expect(host.textContent).toContain('No space');
    expect(unloadDora().disabled).toBe(false);

    runShipUnload.mockResolvedValueOnce({ ok: false, disabledInApex: true, error: 'Not available in APEX' });
    await act(async () => unloadDora().click());
    expect(host.textContent).toContain('Not available in APEX');
    expect(unloadDora().disabled).toBe(true);
  });
});

describe('ship marker on the INV tab', () => {
  const marker = () => host.querySelector('[aria-label^="Ships:"]');
  const isFilled = () => marker()!.querySelector('svg')!.getAttribute('fill') !== 'none';

  it('is filled for a docked ship, outlined for one only inbound, else absent', () => {
    act(() => root.render(<InventoriesView />));
    // The base only, not the docked ship's own row.
    expect(host.querySelectorAll('[aria-label^="Ships:"]')).toHaveLength(1);
    expect(marker()!.getAttribute('aria-label')).toBe('Ships: 1 docked, 1 inbound');
    expect(isFilled()).toBe(true);

    act(() => useShipsStore.getState().removeOne('docked'));
    expect(marker()!.getAttribute('aria-label')).toBe('Ships: 1 inbound');
    expect(isFilled()).toBe(false);

    act(() => useShipsStore.getState().removeOne('coming'));
    expect(marker()).toBeNull();
  });
});
