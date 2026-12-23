import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { InventoryDetailView } from '../InventoryDetailView';
import { clearAllEntityStores, useSitesStore, useStorageStore } from '../../../stores/entities';
import { useMaterialsStore } from '../../../stores/reference';
import { useWarehouseStore } from '../../../stores/warehouses';
import {
  createAddress,
  createStorageWithItems,
  createTestSite,
  createTestStorage,
} from '../../../__tests__/fixtures/factories';

const runStoreMove = vi.hoisted(() => vi.fn());
vi.mock('../../../lib/ship-actions', () => ({ runStoreMove }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;
const button = (label: string) =>
  [...host.querySelectorAll('button')].find((b) => b.textContent?.startsWith(label));
const show = (storeId: string) => act(() => root.render(<InventoryDetailView storeId={storeId} />));

beforeEach(() => {
  clearAllEntityStores();
  runStoreMove.mockReset();
  useSitesStore
    .getState()
    .setAll([createTestSite({ siteId: 'site', address: createAddress({ planetName: 'Bober' }) })]);
  useWarehouseStore.getState().setWarehouses([
    { warehouseId: 'w', name: 'Bober', storeId: 'wh', systemNaturalId: 'S', stationNaturalId: null, planetNaturalId: 'BOBER' },
  ]);
  const room = { weightLoad: 0, weightCapacity: 1000, volumeLoad: 0, volumeCapacity: 1000 };
  useStorageStore.getState().setAll([
    { ...createStorageWithItems('site', [{ ticker: 'RAT', name: 'Rations', amount: 50 }]), ...room, id: 'base' },
    createTestStorage({ ...room, id: 'wh', addressableId: 'w', type: 'WAREHOUSE_STORE', items: [] }),
  ]);
  useMaterialsStore
    .getState()
    .setAll([{ ticker: 'RAT', name: 'rations', category: '', weight: 0.21, volume: 0.1 }]);
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
  clearAllEntityStores();
});

describe('moving between a base and its warehouse', () => {
  it('moves only what was picked, only on the final tap', async () => {
    show('base');
    act(() => button('Move to WAR')!.click());
    expect(host.textContent).toContain('Moving INV to WAR');
    act(() => button('MAX')!.click());
    expect(runStoreMove).not.toHaveBeenCalled();

    runStoreMove.mockResolvedValue({ ok: true, transferred: ['RAT'] });
    await act(async () => button('Move 1 selected')!.click());
    expect(runStoreMove).toHaveBeenCalledExactlyOnceWith('base', 'wh', [
      { ticker: 'RAT', sourceStoreId: 'base', amount: 50 },
    ]);
    expect(host.textContent).toContain('Moved RAT');
    act(() => button('Back')!.click());
    expect(button('Move to WAR')).toBeDefined();
  });

  it('still shows the result when the move leaves nothing to pick', async () => {
    show('base');
    act(() => button('Move to WAR')!.click());
    act(() => button('MAX')!.click());
    runStoreMove.mockImplementation(async () => {
      useStorageStore.getState().setOne({ ...useStorageStore.getState().getById('base')!, items: [] });
      return { ok: false, error: 'not confirmed', transferred: ['RAT'] };
    });
    await act(async () => button('Move 1 selected')!.click());
    expect(host.textContent).toContain('Moved RAT — then failed: not confirmed');
    expect(host.textContent).toContain('Nothing to move');
  });

  it('says why when nothing can move, and offers nothing without a warehouse', () => {
    show('wh');
    expect(button('Nothing to move')!.disabled).toBe(true);
    act(() => useWarehouseStore.getState().setWarehouses([]));
    show('base');
    expect(button('Move')).toBeUndefined();
  });
});
