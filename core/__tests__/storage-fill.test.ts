import { beforeEach, describe, expect, it } from 'vitest';
import {
  calculateStoreFill,
  daysUntilFull,
  getBaseStorageFill,
  shouldWarnOfFill,
} from '../storage-fill';
import type { BurnRate, SiteBurnSummary } from '../burn';
import { clearAllEntityStores, useFlightsStore, useShipsStore, useSitesStore, useStorageStore } from '../../stores/entities';
import { useMaterialsStore } from '../../stores/reference';
import { useSettingsStore } from '../../stores/settings';
import { useWarehouseStore } from '../../stores/warehouses';
import { markBurnPart } from '../../stores/site-data-sources';
import {
  createAddress,
  createTestFlight,
  createTestShip,
  createTestSite,
  createTestStorage,
} from '../../__tests__/fixtures/factories';

const capacity = (weightLoad: number, volumeLoad: number, cap = 100) => ({
  weightLoad,
  weightCapacity: cap,
  volumeLoad,
  volumeCapacity: cap,
});
const rate = (materialTicker: string, dailyAmount: number) =>
  ({ materialTicker, dailyAmount, daysRemaining: Infinity }) as BurnRate;
const FE = { ticker: 'FE', name: 'iron', category: 'metals', weight: 2, volume: 1 };
const dimensions = (ticker: string) => (ticker === 'FE' ? FE : undefined);

describe('calculateStoreFill', () => {
  it('reports whichever of weight and volume is fuller', () => {
    expect(calculateStoreFill(capacity(82, 40))).toMatchObject({ ratio: 0.82, unit: 't' });
    expect(calculateStoreFill(capacity(10, 14))).toMatchObject({ ratio: 0.14, unit: 'm³' });
  });

  it('keeps inbound cargo out of the current load, and out of isFull', () => {
    expect(calculateStoreFill(capacity(50, 0), [capacity(60, 0)])).toMatchObject({
      ratio: 0.5,
      inboundRatio: 0.6,
      isFull: false,
    });
  });

  it('is full from 99%', () => {
    expect(calculateStoreFill(capacity(98.9, 0)).isFull).toBe(false);
    expect(calculateStoreFill(capacity(0, 99)).isFull).toBe(true);
  });

  it('reads a store with no capacity as empty', () => {
    expect(calculateStoreFill(capacity(0, 0, 0)).ratio).toBe(0);
  });
});

describe('daysUntilFull', () => {
  it('uses the limit reached first', () => {
    // 10 FE/day is 20 t and 10 m³; 40 t and 90 m³ of room gives 2 and 9 days.
    expect(daysUntilFull(capacity(60, 10), [rate('FE', 10)], [], dimensions)).toBe(2);
  });

  it('never fills when the base uses more than it makes', () => {
    expect(daysUntilFull(capacity(60, 10), [rate('FE', -10)], [], dimensions)).toBe(Infinity);
  });

  it("counts an inbound ship's whole hold as room", () => {
    expect(daysUntilFull(capacity(60, 10), [rate('FE', 10)], [capacity(0, 0)], dimensions)).toBe(7);
  });

  it('is unknown when a material has no reference data', () => {
    expect(daysUntilFull(capacity(60, 10), [rate('XX', 1)], [], dimensions)).toBeNull();
  });
});

describe('shouldWarnOfFill', () => {
  it.each([
    [2, Infinity, true],
    [2.9, 10, true],
    [3, Infinity, false],
    // Resupply is due with a day left, so on day 1 here, before it fills.
    [2, 2, false],
    [2, 4, true],
  ])('fills in %s days, supplies last %s: %s', (fillDays, supplyDays, expected) => {
    expect(shouldWarnOfFill(fillDays, supplyDays)).toBe(expected);
  });
});

describe('getBaseStorageFill', () => {
  const NOW = 1_000_000;
  const siteId = 'site-1';
  const address = createAddress({ planetName: 'Montem' });
  const summary: SiteBurnSummary = {
    siteId,
    siteName: 'Montem',
    burns: [rate('FE', 10)],
    mostUrgent: null,
    hasInboundShips: false,
    lastCalculated: NOW,
  };
  const markBurnData = () => {
    markBurnPart('workforce', [siteId], 'websocket');
    markBurnPart('production', [siteId], 'websocket');
  };
  const sendShip = (arrival: number) => {
    const ship = createTestShip({ id: 'ship-1', idShipStore: 'hold', flightId: 'flight-1' });
    useShipsStore.getState().setOne(ship);
    useFlightsStore.getState().setOne(
      createTestFlight({ id: 'flight-1', shipId: ship.id, destination: address, arrival: { timestamp: arrival } })
    );
    useStorageStore.getState().setOne(
      createTestStorage({ id: 'hold', addressableId: ship.id, type: 'SHIP_STORE', ...capacity(30, 5) })
    );
  };

  beforeEach(() => {
    clearAllEntityStores();
    useWarehouseStore.getState().clear();
    useSettingsStore.setState({ excludeInboundSiteIds: [] });
    useMaterialsStore.getState().setAll([FE]);
    useSitesStore.getState().setAll([createTestSite({ siteId, address })]);
    useStorageStore.getState().setAll([
      createTestStorage({ id: 'base', addressableId: siteId, type: 'STORE', ...capacity(60, 10) }),
    ]);
  });

  it('gives the base store, and no warehouse where there is none', () => {
    const fill = getBaseStorageFill(summary, NOW);
    expect(fill.inventory).toMatchObject({ ratio: 0.6, unit: 't' });
    expect(fill.warehouse).toBeNull();
  });

  it("finds the warehouse on the base's planet", () => {
    useWarehouseStore.getState().setWarehouses([
      { warehouseId: 'wh-1', name: 'Warehouse', storeId: 'ws-1', systemNaturalId: 'MORIA', stationNaturalId: null, planetNaturalId: 'MONTEM' },
    ]);
    useStorageStore.getState().setOne(
      createTestStorage({ id: 'ws-1', addressableId: 'wh-1', type: 'WAREHOUSE_STORE', ...capacity(5, 14) })
    );
    expect(getBaseStorageFill(summary, NOW).warehouse).toMatchObject({ ratio: 0.14, unit: 'm³' });
  });

  it('forecasts only with complete burn data', () => {
    markBurnPart('workforce', [siteId], 'websocket');
    expect(getBaseStorageFill(summary, NOW).inventory?.fullInDays).toBeNull();
    markBurnData();
    expect(getBaseStorageFill(summary, NOW).inventory?.fullInDays).toBe(2);
  });

  it('shows inbound cargo and lets the ship hold back the forecast until it arrives', () => {
    markBurnData();
    sendShip(NOW + 1);
    expect(getBaseStorageFill(summary, NOW).inventory).toMatchObject({ inboundRatio: 0.3, fullInDays: null });
    expect(getBaseStorageFill(summary, NOW + 1).inventory).toMatchObject({ inboundRatio: 0, fullInDays: 2 });
  });

  it('ignores inbound ships when the base excludes them', () => {
    markBurnData();
    sendShip(NOW + 1);
    useSettingsStore.setState({ excludeInboundSiteIds: [siteId] });
    expect(getBaseStorageFill(summary, NOW).inventory).toMatchObject({ inboundRatio: 0, fullInDays: 2 });
  });

  it('still says full when a ship is on its way', () => {
    markBurnData();
    sendShip(NOW + 1);
    useStorageStore.getState().setOne(
      createTestStorage({ id: 'base', addressableId: siteId, type: 'STORE', ...capacity(100, 10) })
    );
    expect(getBaseStorageFill(summary, NOW).inventory).toMatchObject({ isFull: true, fullInDays: null });
  });
});
