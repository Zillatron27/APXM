// Load-cargo planning: per-ticker source pick, both-axes fit arithmetic,
// combined-batch validation. Fixtures mirror core/__tests__/refuel.test.ts.

import { describe, it, expect, beforeEach } from 'vitest';
import {
  listLoadableMaterials,
  listMovableMaterials,
  validatePicks,
  type LoadPick,
} from '../load-cargo';
import type { MaterialInfo } from '../../stores/reference';
import { useSitesStore, useShipsStore } from '../../stores/entities';
import { useWarehouseStore } from '../../stores/warehouses';
import {
  createTestShip,
  createTestSite,
  createTestStorage,
  createAddress,
} from '../../__tests__/fixtures/factories';
import type { PrunApi } from '../../types/prun-api';

// A dense material (weight-bound) and a bulky one (volume-bound).
const MATERIALS: Record<string, MaterialInfo> = {
  FE: { ticker: 'FE', name: 'iron', category: 'metals', weight: 7.8, volume: 1 },
  RAT: { ticker: 'RAT', name: 'basicRations', category: 'foods', weight: 0.2, volume: 1 },
};
const getMaterial = (t: string) => MATERIALS[t];
const validateLoadPicks = (picks: LoadPick[], ship: PrunApi.Ship, stores: PrunApi.Store[]) =>
  validatePicks(picks, listLoadableMaterials(ship, stores, getMaterial), getMaterial);

function item(ticker: string, amount: number, type = 'INVENTORY'): PrunApi.StoreItem {
  return {
    id: `item-${ticker}-${type}`,
    type,
    quantity: {
      material: { ticker, name: ticker, id: ticker, category: 'c', weight: 1, volume: 1 },
      amount,
      weight: amount,
      volume: amount,
    },
    weight: amount,
    volume: amount,
  } as unknown as PrunApi.StoreItem;
}

function seed(opts: { holdFreeWeight?: number; holdFreeVolume?: number } = {}) {
  const address = createAddress({ planetName: 'Montem' });
  const ship = createTestShip({ id: 'ship-1', address });
  const site = createTestSite({ siteId: 'site-1', address });
  useShipsStore.getState().setAll([ship]);
  useSitesStore.getState().setAll([site]);
  const freeW = opts.holdFreeWeight ?? 100;
  const freeV = opts.holdFreeVolume ?? 100;
  const hold = createTestStorage({
    id: ship.idShipStore,
    addressableId: ship.id,
    type: 'SHIP_STORE',
    weightLoad: 0,
    weightCapacity: freeW,
    volumeLoad: 0,
    volumeCapacity: freeV,
    items: [],
  });
  return { ship, site, hold };
}

/** RAT in both the base store and a warehouse on the ship's planet. */
function seedBaseAndWarehouse(baseStock: number, warehouseStock: number) {
  const { ship, site, hold } = seed();
  useWarehouseStore.getState().setWarehouses([
    { warehouseId: 'wh-1', name: 'Warehouse', storeId: 'ws-1', systemNaturalId: 'MORIA', stationNaturalId: null, planetNaturalId: 'MONTEM' },
  ]);
  const base = createTestStorage({
    id: 'store-base',
    name: null,
    addressableId: site.siteId,
    type: 'STORE',
    items: [item('RAT', baseStock)],
  });
  const warehouse = createTestStorage({
    id: 'ws-1',
    name: null,
    addressableId: 'wh-1',
    type: 'WAREHOUSE_STORE',
    items: [item('RAT', warehouseStock)],
  });
  return { ship, hold, base, warehouse };
}

beforeEach(() => {
  useShipsStore.getState().clear();
  useSitesStore.getState().clear();
  useWarehouseStore.getState().clear();
});

describe('listLoadableMaterials', () => {
  it.each([
    ["the ship's planet", 'MONTEM', true],
    ['another planet in the same system', 'PROMITOR', false],
  ])('warehouse on %s: offered only from the same planet', (_where, planetNaturalId, offered) => {
    const { ship, hold } = seed();
    useWarehouseStore.getState().setWarehouses([
      { warehouseId: 'wh-1', name: 'Warehouse', storeId: 'ws-1', systemNaturalId: 'MORIA', stationNaturalId: null, planetNaturalId },
    ]);
    const warehouse = createTestStorage({
      id: 'ws-1',
      name: null,
      addressableId: 'wh-1',
      type: 'WAREHOUSE_STORE',
      items: [item('RAT', 50)],
    });

    const list = listLoadableMaterials(ship, [hold, warehouse], getMaterial);

    if (!offered) {
      expect(list).toEqual({ available: false, reason: 'nothing-loadable' });
      return;
    }
    expect(list).toMatchObject({
      available: true,
      materials: [{ ticker: 'RAT', sourceStoreId: 'ws-1', source: 'WAR', stock: 50 }],
    });
  });

  it('counts every unit that fits despite float rounding (1.2 m3 hold holding 0.30 has room for 15)', () => {
    const { ship, site, hold } = seed();
    const partlyFull = { ...hold, volumeCapacity: 1.2, volumeLoad: 0.3 };
    const base = createTestStorage({
      id: 'store-base',
      addressableId: site.siteId,
      type: 'STORE',
      items: [item('SF', 1000)],
    });
    const sf: MaterialInfo = { ticker: 'SF', name: 'stlFuel', category: 'fuels', weight: 0.001, volume: 0.06 };
    const list = listLoadableMaterials(ship, [partlyFull, base], () => sf);
    expect(list.available && list.materials[0].maxUnits).toBe(15);
  });

  it('lists local materials with per-row fit caps (weight- and volume-bound)', () => {
    const { ship, site, hold } = seed();
    const base = createTestStorage({
      id: 'store-base',
      addressableId: site.siteId,
      type: 'STORE',
      items: [item('FE', 1000), item('RAT', 1000)],
    });
    const list = listLoadableMaterials(ship, [hold, base], getMaterial);
    expect(list.available).toBe(true);
    if (!list.available) return;
    const fe = list.materials.find((m) => m.ticker === 'FE');
    const rat = list.materials.find((m) => m.ticker === 'RAT');
    expect(fe?.maxUnits).toBe(12); // weight-bound: floor(100/7.8)
    expect(rat?.maxUnits).toBe(100); // volume-bound: floor(100/1)
  });

  it('lists a material once per store holding it, each with its own stock', () => {
    const { ship, hold, base, warehouse } = seedBaseAndWarehouse(50, 500);
    const list = listLoadableMaterials(ship, [hold, warehouse, base], getMaterial);
    expect(list).toMatchObject({
      available: true,
      materials: [
        { ticker: 'RAT', sourceStoreId: 'store-base', source: 'INV', stock: 50, maxUnits: 50 },
        { ticker: 'RAT', sourceStoreId: 'ws-1', source: 'WAR', stock: 500, maxUnits: 100 },
      ],
    });
  });

  it("does not pass another docked ship's stock off as base inventory", () => {
    const { ship, hold } = seed();
    const other = createTestShip({ id: 'ship-2', address: ship.address });
    useShipsStore.getState().setAll([ship, other]);
    const otherHold = createTestStorage({
      id: 'other-hold',
      addressableId: other.id,
      type: 'SHIP_STORE',
      items: [item('RAT', 20)],
    });
    expect(listLoadableMaterials(ship, [hold, otherHold], getMaterial)).toMatchObject({
      available: true,
      materials: [{ ticker: 'RAT', source: 'SHIP' }],
    });
  });

  it('excludes SHIPMENT items (contract goods are not free stock)', () => {
    const { ship, site, hold } = seed();
    const base = createTestStorage({
      id: 'store-base',
      addressableId: site.siteId,
      type: 'STORE',
      items: [item('RAT', 500, 'SHIPMENT')],
    });
    const list = listLoadableMaterials(ship, [hold, base], getMaterial);
    expect(list).toMatchObject({ available: false, reason: 'nothing-loadable' });
  });

  it('reports hold-full when no free space remains', () => {
    const { ship, site } = seed();
    const fullHold = createTestStorage({
      id: ship.idShipStore,
      addressableId: ship.id,
      type: 'SHIP_STORE',
      weightLoad: 100,
      weightCapacity: 100,
      volumeLoad: 50,
      volumeCapacity: 100,
      items: [],
    });
    const base = createTestStorage({
      id: 'store-base',
      addressableId: site.siteId,
      type: 'STORE',
      items: [item('RAT', 500)],
    });
    const list = listLoadableMaterials(ship, [fullHold, base], getMaterial);
    expect(list).toMatchObject({ available: false, reason: 'hold-full' });
  });
});

describe('validateLoadPicks', () => {
  it('takes the same material from two stores, each capped to its own stock', () => {
    const { ship, hold, base, warehouse } = seedBaseAndWarehouse(20, 500);
    const result = validateLoadPicks(
      [
        { ticker: 'RAT', sourceStoreId: 'store-base', amount: 30 },
        { ticker: 'RAT', sourceStoreId: 'ws-1', amount: 40 },
      ],
      ship,
      [hold, base, warehouse],
    );
    expect(result).toMatchObject({
      ok: true,
      picks: [
        { sourceStoreId: 'store-base', amount: 20 },
        { sourceStoreId: 'ws-1', amount: 40 },
      ],
    });
  });

  it('counts both stores against the hold', () => {
    const { ship, hold, base, warehouse } = seedBaseAndWarehouse(500, 500);
    const result = validateLoadPicks(
      [
        { ticker: 'RAT', sourceStoreId: 'store-base', amount: 60 },
        { ticker: 'RAT', sourceStoreId: 'ws-1', amount: 60 },
      ],
      ship,
      [hold, base, warehouse],
    );
    expect(result).toMatchObject({ ok: false, reason: 'Selection exceeds the capacity left' });
  });

  it('accepts a fitting batch and resolves names + sources', () => {
    const { ship, site, hold } = seed();
    const base = createTestStorage({
      id: 'store-base',
      addressableId: site.siteId,
      type: 'STORE',
      items: [item('FE', 1000), item('RAT', 1000)],
    });
    const result = validateLoadPicks(
      [
        { ticker: 'FE', sourceStoreId: 'store-base', amount: 5 },
        { ticker: 'RAT', sourceStoreId: 'store-base', amount: 30 },
      ],
      ship,
      [hold, base],
    );
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.picks).toHaveLength(2);
      expect(result.picks[0]).toMatchObject({ sourceStoreId: 'store-base' });
    }
  });

  it('refuses a batch whose COMBINED weight exceeds the hold (each alone fits)', () => {
    const { ship, site, hold } = seed();
    const base = createTestStorage({
      id: 'store-base',
      addressableId: site.siteId,
      type: 'STORE',
      items: [item('FE', 1000), item('RAT', 1000)],
    });
    // 10 FE = 78kg... 78 weight; 60 RAT = 12 weight + 60 vol → weight 90 fits,
    // volume 70 fits. Use amounts that individually fit but jointly bust
    // weight: 12 FE (93.6) + 40 RAT (8) = 101.6 > 100.
    const result = validateLoadPicks(
      [
        { ticker: 'FE', sourceStoreId: 'store-base', amount: 12 },
        { ticker: 'RAT', sourceStoreId: 'store-base', amount: 40 },
      ],
      ship,
      [hold, base],
    );
    expect(result).toMatchObject({ ok: false, reason: 'Selection exceeds the capacity left' });
  });

  it('refuses when a picked material is no longer available (no substitution)', () => {
    const { ship, site, hold } = seed();
    const base = createTestStorage({
      id: 'store-base',
      addressableId: site.siteId,
      type: 'STORE',
      items: [item('RAT', 100)],
    });
    const result = validateLoadPicks(
      [{ ticker: 'FE', sourceStoreId: 'store-base', amount: 5 }],
      ship,
      [hold, base],
    );
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.reason).toContain('FE');
  });

  it('re-caps amounts to current stock (visible clamp, not a silent one)', () => {
    const { ship, site, hold } = seed();
    const base = createTestStorage({
      id: 'store-base',
      addressableId: site.siteId,
      type: 'STORE',
      items: [item('RAT', 25)],
    });
    const result = validateLoadPicks(
      [{ ticker: 'RAT', sourceStoreId: 'store-base', amount: 80 }],
      ship,
      [hold, base],
    );
    expect(result.ok).toBe(true);
    if (result.ok) expect(result.picks[0].amount).toBe(25);
  });
});

describe('listMovableMaterials', () => {
  it('lists what one store can send the other, either way, capped to its free space', () => {
    const { base, warehouse } = seedBaseAndWarehouse(50, 500);
    const tight = { ...warehouse, weightLoad: 0, weightCapacity: 1000, volumeLoad: 0, volumeCapacity: 30 };
    const toWarehouse = listMovableMaterials(base.id, tight.id, [base, tight], getMaterial);
    expect(toWarehouse).toMatchObject({
      available: true,
      materials: [{ ticker: 'RAT', source: 'INV', stock: 50, maxUnits: 30 }],
    });
    const roomy = { ...base, weightLoad: 0, weightCapacity: 1000, volumeLoad: 0, volumeCapacity: 1000 };
    expect(listMovableMaterials(tight.id, roomy.id, [roomy, tight], getMaterial)).toMatchObject({
      available: true,
      materials: [{ ticker: 'RAT', source: 'WAR', stock: 500, maxUnits: 500 }],
    });
  });

  it('refuses stores that are not at the same place', () => {
    const { base, warehouse } = seedBaseAndWarehouse(50, 500);
    useWarehouseStore.getState().setWarehouses([
      { warehouseId: 'wh-1', name: 'Warehouse', storeId: 'ws-1', systemNaturalId: 'MORIA', stationNaturalId: null, planetNaturalId: 'ELSEWHERE' },
    ]);
    expect(
      listMovableMaterials(base.id, warehouse.id, [base, warehouse], getMaterial).available
    ).toBe(false);
  });
});
