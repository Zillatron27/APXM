import { beforeEach, describe, expect, it } from 'vitest';
import { findMaterial, fullestInventories, groupByPlace, listInventories, type InventoryRow } from '../inventories';
import { calculateSiteBurn } from '../burn';
import { clearAllEntityStores, useShipsStore, useSitesStore, useStorageStore } from '../../stores/entities';
import { useWarehouseStore } from '../../stores/warehouses';
import type { PrunApi } from '../../types/prun-api';
import {
  createAddress,
  createTestShip,
  createTestSite,
  createTestStorage,
  createStorageWithItems,
} from '../../__tests__/fixtures/factories';

const store = (id: string, addressableId: string, type: PrunApi.StoreType, weightLoad = 10) =>
  createTestStorage({
    id,
    addressableId,
    type,
    weightLoad,
    weightCapacity: 100,
    volumeLoad: 0,
    volumeCapacity: 100,
  });
const warehouse = (id: string, name: string, station: string | null, planet: string | null) => ({
  warehouseId: id,
  name,
  storeId: '',
  systemNaturalId: 'SYS',
  stationNaturalId: station,
  planetNaturalId: planet,
});
const list = () =>
  listInventories(useSitesStore.getState().getAll().map((s) => calculateSiteBurn(s.siteId)), 0);

describe('listInventories', () => {
  beforeEach(() => {
    clearAllEntityStores();
    useSitesStore.getState().setAll([
      createTestSite({ siteId: 'site-1', address: createAddress({ planetName: 'Montem' }) }),
      createTestSite({ siteId: 'site-2', address: createAddress({ planetName: 'Katoa' }) }),
    ]);
    useShipsStore.getState().setAll([
      createTestShip({ id: 'ship-1', idShipStore: 'hold', name: '', registration: 'AVI-0042' }),
    ]);
    useWarehouseStore.getState().setWarehouses([
      warehouse('wh-cx', 'ANT', 'ANT', null),
      warehouse('wh-pl', 'Promitor', null, 'VH-331a'),
    ]);
  });

  it('lists CX, bases, planet warehouses then ships, each by name', () => {
    useStorageStore.getState().setAll([
      store('hold', 'ship-1', 'SHIP_STORE'),
      store('ws-pl', 'wh-pl', 'WAREHOUSE_STORE'),
      store('b1', 'site-1', 'STORE'),
      store('b2', 'site-2', 'STORE'),
      store('ws-cx', 'wh-cx', 'WAREHOUSE_STORE'),
    ]);
    expect(list().find((r) => r.type === 'WAR')?.planet).toBe('VH-331a');
    expect(list().map((r) => `${r.type} ${r.name}`)).toEqual([
      'CX ANT',
      'BS Katoa',
      'BS Montem',
      'WAR Promitor',
      'SHP AVI-0042',
    ]);
  });

  it('leaves out fuel tanks and stores it cannot name', () => {
    useStorageStore.getState().setAll([
      store('tank', 'ship-1', 'STL_FUEL_STORE'),
      store('ws-x', 'unknown', 'WAREHOUSE_STORE'),
      store('hold-x', 'unknown', 'SHIP_STORE'),
      store('b-x', 'unknown', 'STORE'),
    ]);
    expect(list()).toEqual([]);
  });

  it('flags a full base, but not a full ship', () => {
    useStorageStore.getState().setAll([
      store('b1', 'site-1', 'STORE', 100),
      store('hold', 'ship-1', 'SHIP_STORE', 100),
    ]);
    expect(list().map((r) => [r.type, r.fill.ratio, r.fill.isFull])).toEqual([
      ['BS', 1, true],
      ['SHP', 1, false],
    ]);
  });
});

describe('groupByPlace', () => {
  const row = (type: InventoryRow['type'], name: string, planet: string | null = null) =>
    ({ storeId: `${type}-${name}`, type, name, planet }) as InventoryRow;

  it('pairs each base with the warehouse on its planet and keeps the rest single', () => {
    const rows = [
      row('CX', 'ANT'),
      row('BS', 'Katoa', 'UV-351a'),
      row('BS', 'Montem', 'OT-580b'),
      row('WAR', 'Montem', 'OT-580b'),
      row('WAR', 'Promitor', 'VH-331a'),
      row('SHP', 'AVI-0042'),
    ];
    expect(groupByPlace(rows).map((p) => [p.main.storeId, p.warehouse?.storeId])).toEqual([
      ['CX-ANT', undefined],
      ['BS-Katoa', undefined],
      ['BS-Montem', 'WAR-Montem'],
      ['WAR-Promitor', undefined],
      ['SHP-AVI-0042', undefined],
    ]);
  });
});

describe('findMaterial', () => {
  const holding = (id: string, amount: number, shipment = false): PrunApi.Store => {
    const made = createStorageWithItems(id, [{ ticker: 'RAT', name: 'Rations', amount }]);
    const items = shipment ? made.items.map((i) => ({ ...i, type: 'SHIPMENT' as const })) : made.items;
    return { ...made, id, items };
  };
  const row = (storeId: string) => ({ storeId }) as InventoryRow;
  const both = { main: row('base'), warehouse: row('wh') };
  const contractOnly = { main: row('hold') };

  it('adds up free stock at each place, for an exact ticker in any case', () => {
    useStorageStore.getState().setAll([holding('base', 20), holding('wh', 300), holding('hold', 9, true)]);
    const match = findMaterial([both, contractOnly], ' rat ');
    expect(match).toMatchObject({ ticker: 'RAT', total: 320 });
    expect([...match!.amounts]).toEqual([[both, 320]]);
    expect(findMaterial([both], 'RA')).toBeNull();
    expect(findMaterial([both], '')).toBeNull();
  });
});

describe('fullestInventories', () => {
  const row = (name: string, ratio: number, fullInDays: number | null = null): InventoryRow => ({
    storeId: name,
    type: 'BS',
    name,
    fill: { ratio, inboundRatio: 0, unit: 't', isFull: false, fullInDays },
  });

  it('puts warnings first, then the fullest', () => {
    const rows = [row('low', 0.1), row('ship', 1), row('filling', 0.7, 2), row('mid', 0.5)];
    expect(fullestInventories(rows, 3).map((r) => r.name)).toEqual(['filling', 'ship', 'mid']);
  });
});
