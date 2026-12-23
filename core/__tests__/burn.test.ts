import { describe, it, expect, beforeEach } from 'vitest';
import type { PrunApi } from '../../types/prun-api';
import {
  getOrdersForCalculation,
  calculateProductionRates,
  calculateWorkforceConsumption,
  getInventoryFromStores,
  classifyBurnType,
  classifyUrgency,
  calculateNeed,
  getSiteNameFromAddress,
  findMostUrgent,
  calculateSiteBurn,
  calculateAllBurns,
  aggregateEmpireBurn,
  type BurnRate,
  type BurnThresholds,
  type SiteBurnSummary,
} from '../burn';
import { useSettingsStore } from '../../stores/settings';
import { useSitesStore } from '../../stores/entities/sites';
import { useProductionStore } from '../../stores/entities/production';
import { useWorkforceStore } from '../../stores/entities/workforce';
import { useStorageStore } from '../../stores/entities/storage';
import { useShipsStore } from '../../stores/entities/ships';
import { useFlightsStore } from '../../stores/entities/flights';
import {
  createProductionOrder,
  createTestProductionLine,
  createWorkforce,
  createNeed,
  createMaterial,
  createMaterialAmountValue,
  createTestStorage,
  createStoreItem,
  createAddress,
  createTestSite,
  createTimeSpan,
  resetIdCounter,
  createStorageWithItems,
  createOrderWithIO,
  createDateTime,
  createTestShip,
  createTestFlight,
} from '../../__tests__/fixtures/factories';
import { createEmpireFixture } from '../../__tests__/fixtures/empire';
import type { WorkforceEntity } from '../../stores/entities/workforce';

const MS_PER_DAY = 86400000;

describe('burn.ts', () => {
  beforeEach(() => {
    resetIdCounter();
    // Clear all stores
    useSettingsStore.getState().reset();
    useSitesStore.getState().clear();
    useProductionStore.getState().clear();
    useWorkforceStore.getState().clear();
    useStorageStore.getState().clear();
    useShipsStore.getState().clear();
    useFlightsStore.getState().clear();
  });

  // ==========================================================================
  // Unit Tests: Pure Helper Functions
  // ==========================================================================

  describe('getOrdersForCalculation', () => {
    it('returns empty array for empty input', () => {
      expect(getOrdersForCalculation([])).toEqual([]);
    });

    it('returns all orders when none are recurring', () => {
      const orders = [
        createProductionOrder({ recurring: false }),
        createProductionOrder({ recurring: false }),
      ];
      expect(getOrdersForCalculation(orders)).toHaveLength(2);
    });

    it('returns only recurring orders when some are recurring', () => {
      const recurring1 = createProductionOrder({ recurring: true });
      const nonRecurring = createProductionOrder({ recurring: false });
      const recurring2 = createProductionOrder({ recurring: true });
      const orders = [recurring1, nonRecurring, recurring2];

      const result = getOrdersForCalculation(orders);
      expect(result).toHaveLength(2);
      expect(result.every((o) => o.recurring)).toBe(true);
    });

    it('returns all recurring orders when all are recurring', () => {
      const orders = [
        createProductionOrder({ recurring: true }),
        createProductionOrder({ recurring: true }),
      ];
      expect(getOrdersForCalculation(orders)).toHaveLength(2);
    });

    it('excludes started orders from recurring filter', () => {
      const orders = [
        createProductionOrder({ recurring: true, started: createDateTime() }),
        createProductionOrder({ recurring: true }),
        createProductionOrder({ recurring: true }),
        createProductionOrder({ recurring: false }),
      ];
      const result = getOrdersForCalculation(orders);
      expect(result).toHaveLength(2);
      expect(result.every((o) => o.recurring && !o.started)).toBe(true);
    });

    it('excludes started orders from non-recurring fallback', () => {
      const orders = [
        createProductionOrder({ recurring: false, started: createDateTime() }),
        createProductionOrder({ recurring: false }),
        createProductionOrder({ recurring: false }),
      ];
      const result = getOrdersForCalculation(orders);
      expect(result).toHaveLength(2);
      expect(result.every((o) => !o.started)).toBe(true);
    });

    it('falls through to non-recurring when all recurring orders are started', () => {
      const orders = [
        createProductionOrder({ recurring: true, started: createDateTime() }),
        createProductionOrder({ recurring: true, started: createDateTime() }),
        createProductionOrder({ recurring: false }),
        createProductionOrder({ recurring: false }),
      ];
      const result = getOrdersForCalculation(orders);
      expect(result).toHaveLength(2);
      expect(result.every((o) => !o.recurring && !o.started)).toBe(true);
    });

    it('returns empty when all orders are started', () => {
      const orders = [
        createProductionOrder({ recurring: true, started: createDateTime() }),
        createProductionOrder({ recurring: false, started: createDateTime() }),
      ];
      expect(getOrdersForCalculation(orders)).toHaveLength(0);
    });
  });

  describe('calculateProductionRates', () => {
    it('returns empty map for no lines', () => {
      const rates = calculateProductionRates([]);
      expect(rates.size).toBe(0);
    });

    it('returns empty map for lines with no orders', () => {
      const line = createTestProductionLine({ orders: [] });
      const rates = calculateProductionRates([line]);
      expect(rates.size).toBe(0);
    });

    it('calculates input rate correctly for single line', () => {
      const order = createOrderWithIO(
        [{ ticker: 'H2O', amount: 4 }],
        [{ ticker: 'RAT', amount: 10 }],
        MS_PER_DAY // 1 day duration
      );
      const line = createTestProductionLine({ orders: [order], capacity: 1 });

      const rates = calculateProductionRates([line]);

      expect(rates.get('H2O')?.input).toBe(4); // 4 per day
      expect(rates.get('RAT')?.output).toBe(10); // 10 per day
    });

    it('applies capacity multiplier correctly', () => {
      const order = createOrderWithIO(
        [{ ticker: 'H2O', amount: 4 }],
        [{ ticker: 'RAT', amount: 10 }],
        MS_PER_DAY
      );
      const line = createTestProductionLine({ orders: [order], capacity: 3 });

      const rates = calculateProductionRates([line]);

      expect(rates.get('H2O')?.input).toBe(12); // 4 × 3
      expect(rates.get('RAT')?.output).toBe(30); // 10 × 3
    });

    it('handles multiple orders in queue (totals duration)', () => {
      const order1 = createOrderWithIO(
        [{ ticker: 'H2O', amount: 4 }],
        [{ ticker: 'RAT', amount: 10 }],
        MS_PER_DAY / 2 // 12 hours
      );
      const order2 = createOrderWithIO(
        [{ ticker: 'H2O', amount: 2 }],
        [{ ticker: 'RAT', amount: 5 }],
        MS_PER_DAY / 2 // 12 hours
      );
      const line = createTestProductionLine({
        orders: [order1, order2],
        capacity: 1,
      });

      const rates = calculateProductionRates([line]);

      // Total duration = 1 day, total input = 6, total output = 15
      expect(rates.get('H2O')?.input).toBe(6);
      expect(rates.get('RAT')?.output).toBe(15);
    });

    it('handles null duration gracefully', () => {
      const order = createProductionOrder({ duration: null });
      const line = createTestProductionLine({ orders: [order] });

      const rates = calculateProductionRates([line]);
      expect(rates.size).toBe(0);
    });

    it('handles zero duration gracefully', () => {
      const order = createOrderWithIO(
        [{ ticker: 'H2O', amount: 4 }],
        [{ ticker: 'RAT', amount: 10 }],
        0
      );
      const line = createTestProductionLine({ orders: [order] });

      const rates = calculateProductionRates([line]);
      expect(rates.size).toBe(0);
    });

    it('accumulates rates across multiple lines', () => {
      const order1 = createOrderWithIO(
        [{ ticker: 'H2O', amount: 4 }],
        [{ ticker: 'RAT', amount: 10 }],
        MS_PER_DAY
      );
      const order2 = createOrderWithIO(
        [{ ticker: 'H2O', amount: 2 }],
        [{ ticker: 'RAT', amount: 5 }],
        MS_PER_DAY
      );
      const line1 = createTestProductionLine({
        orders: [order1],
        capacity: 1,
      });
      const line2 = createTestProductionLine({
        orders: [order2],
        capacity: 1,
      });

      const rates = calculateProductionRates([line1, line2]);

      expect(rates.get('H2O')?.input).toBe(6); // 4 + 2
      expect(rates.get('RAT')?.output).toBe(15); // 10 + 5
    });

    it('calculates consumption from single workforce tier', () => {
      const workforce = createWorkforce({
        needs: [
          createNeed({
            material: createMaterial({ ticker: 'RAT' }),
            unitsPerInterval: 4,
          }),
          createNeed({
            material: createMaterial({ ticker: 'DW' }),
            unitsPerInterval: 5,
          }),
        ],
      });

      const rates = calculateWorkforceConsumption([workforce]);

      expect(rates.get('RAT')?.consumption).toBe(4);
      expect(rates.get('DW')?.consumption).toBe(5);
    });

    it('ignores a one-pop tier, which the game reports but does not feed', () => {
      const bugged = createWorkforce({
        population: 1,
        needs: [createNeed({ material: createMaterial({ ticker: 'RAT' }), unitsPerInterval: 4 })],
      });

      expect(calculateWorkforceConsumption([bugged]).has('RAT')).toBe(false);
    });

    it('ignores homeless pops (capacity 0) after housing was demolished', () => {
      const homeless = createWorkforce({
        capacity: 0,
        needs: [createNeed({ material: createMaterial({ ticker: 'RAT' }), unitsPerInterval: 4 })],
      });

      expect(calculateWorkforceConsumption([homeless]).has('RAT')).toBe(false);
    });

    it('accumulates consumption from multiple tiers', () => {
      const pioneers = createWorkforce({
        level: 'PIONEER',
        needs: [
          createNeed({
            material: createMaterial({ ticker: 'RAT' }),
            unitsPerInterval: 4,
          }),
        ],
      });
      const settlers = createWorkforce({
        level: 'SETTLER',
        needs: [
          createNeed({
            material: createMaterial({ ticker: 'RAT' }),
            unitsPerInterval: 3,
          }),
        ],
      });

      const rates = calculateWorkforceConsumption([pioneers, settlers]);

      expect(rates.get('RAT')?.consumption).toBe(7); // 4 + 3
    });

    it('handles same material from different tiers', () => {
      const pioneers = createWorkforce({
        needs: [
          createNeed({
            material: createMaterial({ ticker: 'DW', name: 'drinkingWater' }),
            unitsPerInterval: 5,
          }),
        ],
      });
      const settlers = createWorkforce({
        needs: [
          createNeed({
            material: createMaterial({ ticker: 'DW', name: 'drinkingWater' }),
            unitsPerInterval: 8,
          }),
        ],
      });

      const rates = calculateWorkforceConsumption([pioneers, settlers]);

      expect(rates.get('DW')?.consumption).toBe(13);
    });
  });

  describe('getInventoryFromStores', () => {
    it('returns empty map for no stores', () => {
      const inventory = getInventoryFromStores([]);
      expect(inventory.size).toBe(0);
    });

    it('extracts inventory from STORE type only', () => {
      const baseStore = createStorageWithItems(
        'site-1',
        [{ ticker: 'RAT', amount: 100 }],
        'STORE'
      );
      const shipStore = createStorageWithItems(
        'site-1',
        [{ ticker: 'RAT', amount: 50 }],
        'SHIP_STORE'
      );

      const inventory = getInventoryFromStores([baseStore, shipStore]);

      expect(inventory.get('RAT')).toBe(100); // Only base store counts
    });

    it('ignores WAREHOUSE_STORE', () => {
      const warehouseStore = createStorageWithItems(
        'site-1',
        [{ ticker: 'RAT', amount: 200 }],
        'WAREHOUSE_STORE'
      );

      const inventory = getInventoryFromStores([warehouseStore]);

      expect(inventory.size).toBe(0);
    });

    it('excludes WAREHOUSE_STORE when combined with STORE', () => {
      // STORE has 100 RAT, WAREHOUSE_STORE has 1000 RAT
      // Only the STORE's 100 should count for burn calculations
      const baseStore = createStorageWithItems(
        'site-1',
        [{ ticker: 'RAT', amount: 100 }],
        'STORE'
      );
      const warehouseStore = createStorageWithItems(
        'site-1',
        [{ ticker: 'RAT', amount: 1000 }],
        'WAREHOUSE_STORE'
      );

      const inventory = getInventoryFromStores([baseStore, warehouseStore]);

      expect(inventory.get('RAT')).toBe(100);
    });

    it('accumulates from multiple base stores', () => {
      const store1 = createStorageWithItems(
        'site-1',
        [{ ticker: 'RAT', amount: 100 }],
        'STORE'
      );
      const store2 = createStorageWithItems(
        'site-1',
        [{ ticker: 'RAT', amount: 50 }],
        'STORE'
      );

      const inventory = getInventoryFromStores([store1, store2]);

      expect(inventory.get('RAT')).toBe(150);
    });

    it('handles null quantity gracefully', () => {
      const store = createTestStorage({
        type: 'STORE',
        items: [createStoreItem({ quantity: null })],
      });

      const inventory = getInventoryFromStores([store]);

      expect(inventory.size).toBe(0);
    });
  });

  describe('classifyBurnType', () => {
    it('returns output when net positive', () => {
      // net = output - input - workforce = 10 - 3 - 0 = 7 > 0
      expect(classifyBurnType(3, 10, 0)).toBe('output');
    });

    it('returns input when consuming and has production input', () => {
      // net = 5 - 10 - 0 = -5 < 0, has production input
      expect(classifyBurnType(10, 5, 0)).toBe('input');
    });

    it('returns workforce when consuming without production input', () => {
      // net = 0 - 0 - 5 = -5 < 0, no production input
      expect(classifyBurnType(0, 0, 5)).toBe('workforce');
    });

    it('prioritizes input over workforce when both present', () => {
      // net = 0 - 5 - 3 = -8 < 0, has production input
      expect(classifyBurnType(5, 0, 3)).toBe('input');
    });
  });

  describe('classifyUrgency', () => {
    const thresholds: BurnThresholds = { critical: 3, warning: 5, resupply: 30 };

    it('returns surplus when net positive', () => {
      expect(classifyUrgency(Infinity, 5, thresholds)).toBe('surplus');
    });

    it('returns critical when days remaining <= critical threshold', () => {
      expect(classifyUrgency(0, -10, thresholds)).toBe('critical');
      expect(classifyUrgency(2, -10, thresholds)).toBe('critical');
      expect(classifyUrgency(3, -10, thresholds)).toBe('critical');
    });

    it('returns warning when days remaining <= warning threshold', () => {
      expect(classifyUrgency(3.01, -10, thresholds)).toBe('warning');
      expect(classifyUrgency(4, -10, thresholds)).toBe('warning');
      expect(classifyUrgency(5, -10, thresholds)).toBe('warning');
    });

    it('returns ok when days remaining > warning threshold', () => {
      expect(classifyUrgency(5.01, -10, thresholds)).toBe('ok');
      expect(classifyUrgency(10, -10, thresholds)).toBe('ok');
    });

    it('handles exact boundary values', () => {
      expect(classifyUrgency(3, -10, thresholds)).toBe('critical');
      expect(classifyUrgency(5, -10, thresholds)).toBe('warning');
    });
  });

  describe('calculateNeed', () => {
    it('returns 0 when not consuming', () => {
      expect(calculateNeed(5, 100, 5)).toBe(0);
      expect(calculateNeed(0, 100, 5)).toBe(0);
    });

    it('calculates need to reach warning threshold', () => {
      // threshold = 5 days, consumption = 10/day, target = 50
      // current = 20, need = 30
      expect(calculateNeed(-10, 20, 5)).toBe(30);
    });

    it('returns 0 when inventory already above threshold', () => {
      // threshold = 5 days, consumption = 10/day, target = 50
      // current = 60, need = 0
      expect(calculateNeed(-10, 60, 5)).toBe(0);
    });

    it('calculates full need when inventory is 0', () => {
      // threshold = 5 days, consumption = 10/day, target = 50
      expect(calculateNeed(-10, 0, 5)).toBe(50);
    });
  });

  describe('getSiteNameFromAddress', () => {
    it('extracts planet name', () => {
      const address = createAddress({ planetName: 'Montem' });
      expect(getSiteNameFromAddress(address)).toBe('Montem');
    });

    it('falls back to naturalId when name is missing', () => {
      const address: PrunApi.Address = {
        lines: [
          {
            type: 'PLANET',
            entity: { id: 'p1', naturalId: 'MONT', name: '' },
          },
        ],
      };
      expect(getSiteNameFromAddress(address)).toBe('MONT');
    });

    it('uses the station CX code (naturalId) when no planet', () => {
      const address: PrunApi.Address = {
        lines: [
          {
            type: 'STATION',
            entity: { id: 's1', naturalId: 'STN', name: 'Station Alpha' },
          },
        ],
      };
      expect(getSiteNameFromAddress(address)).toBe('STN');
    });

    it('returns Unknown for empty address', () => {
      const address: PrunApi.Address = { lines: [] };
      expect(getSiteNameFromAddress(address)).toBe('Unknown');
    });
  });

  describe('findMostUrgent', () => {
    it('returns null for empty burns', () => {
      expect(findMostUrgent([])).toBeNull();
    });

    it('returns null when all burns are output/surplus', () => {
      const burns: BurnRate[] = [
        {
          materialTicker: 'RAT',
          dailyAmount: 5,
          type: 'output',
          productionInput: 0,
          productionOutput: 10,
          workforceConsumption: 5,
          inventoryAmount: 100,
          inboundAmount: 0,
          daysRemaining: Infinity,
          need: 0,
          urgency: 'surplus',
        },
      ];
      expect(findMostUrgent(burns)).toBeNull();
    });

    it('returns burn with lowest daysRemaining', () => {
      const burns: BurnRate[] = [
        {
          materialTicker: 'RAT',
          dailyAmount: -5,
          type: 'input',
          productionInput: 5,
          productionOutput: 0,
          workforceConsumption: 0,
          inventoryAmount: 50,
          inboundAmount: 0,
          daysRemaining: 10,
          need: 0,
          urgency: 'ok',
        },
        {
          materialTicker: 'DW',
          dailyAmount: -10,
          type: 'workforce',
          productionInput: 0,
          productionOutput: 0,
          workforceConsumption: 10,
          inventoryAmount: 20,
          inboundAmount: 0,
          daysRemaining: 2,
          need: 30,
          urgency: 'critical',
        },
      ];

      const result = findMostUrgent(burns);
      expect(result?.materialTicker).toBe('DW');
    });

    it('prioritizes input over workforce when daysRemaining is tied', () => {
      const burns: BurnRate[] = [
        {
          materialTicker: 'DW',
          dailyAmount: -10,
          type: 'workforce',
          productionInput: 0,
          productionOutput: 0,
          workforceConsumption: 10,
          inventoryAmount: 50,
          inboundAmount: 0,
          daysRemaining: 5,
          need: 0,
          urgency: 'warning',
        },
        {
          materialTicker: 'H2O',
          dailyAmount: -10,
          type: 'input',
          productionInput: 10,
          productionOutput: 0,
          workforceConsumption: 0,
          inventoryAmount: 50,
          inboundAmount: 0,
          daysRemaining: 5,
          need: 0,
          urgency: 'warning',
        },
      ];

      const result = findMostUrgent(burns);
      expect(result?.materialTicker).toBe('H2O');
    });
  });

  // ==========================================================================
  // NaN Invariant Tests
  // ==========================================================================

  describe('NaN invariant (daysRemaining is never NaN)', () => {
    it('handles zero-duration order gracefully', () => {
      // Zero duration should not produce NaN - calculateProductionRates
      // guards against this by continuing when totalDurationMs === 0
      const order = createOrderWithIO(
        [{ ticker: 'H2O', amount: 4 }],
        [{ ticker: 'RAT', amount: 10 }],
        0 // zero duration
      );
      const line = createTestProductionLine({ orders: [order] });

      const rates = calculateProductionRates([line]);

      // Should have no rates (guarded by zero duration check)
      expect(rates.size).toBe(0);
    });

    it('handles zero unitsPerInterval workforce need gracefully', () => {
      // Zero consumption is valid - worker doesn't need that material
      const workforce = createWorkforce({
        needs: [
          createNeed({
            material: createMaterial({ ticker: 'RAT' }),
            unitsPerInterval: 0,
          }),
        ],
      });

      const rates = calculateWorkforceConsumption([workforce]);

      const ratRate = rates.get('RAT');
      expect(ratRate?.consumption).toBe(0);
      expect(Number.isFinite(ratRate?.consumption)).toBe(true);
    });

    it('all burn calculations return finite or Infinity daysRemaining, never NaN', () => {
      // Set up a site with workforce consuming materials with zero inventory
      const siteId = 'nan-test-site';
      const site = createTestSite({
        siteId,
        address: createAddress({ planetName: 'Test' }),
      });
      useSitesStore.getState().setOne(site);

      const workforce: WorkforceEntity = {
        siteId,
        address: createAddress({ planetName: 'Test' }),
        workforces: [
          createWorkforce({
            needs: [
              createNeed({
                material: createMaterial({ ticker: 'RAT' }),
                unitsPerInterval: 10,
              }),
            ],
          }),
        ],
      };
      useWorkforceStore.getState().setOne(workforce);

      // No storage → zero inventory
      const result = calculateSiteBurn(siteId);

      for (const burn of result.burns) {
        expect(Number.isNaN(burn.daysRemaining)).toBe(false);
        expect(
          burn.daysRemaining === Infinity || Number.isFinite(burn.daysRemaining)
        ).toBe(true);
      }
    });
  });

  // ==========================================================================
  // Integration Tests: With Store Setup
  // ==========================================================================

  describe('calculateSiteBurn (integration)', () => {
    const siteId = 'test-site';

    beforeEach(() => {
      // Set up a test site
      const site = createTestSite({
        siteId,
        address: createAddress({ planetName: 'Montem' }),
      });
      useSitesStore.getState().setOne(site);
    });

    it('counts the workforce remaining allocation as inventory (#102)', () => {
      // Amethyst b WS as observed: store 0, allocation 0.59, burn 0.01/d.
      // Store-only maths says 0d (false RED); the allocation is real stock.
      useWorkforceStore.getState().setOne({
        siteId,
        address: createAddress({ planetName: 'Montem' }),
        workforces: [
          createWorkforce({
            level: 'PIONEER',
            needs: [
              createNeed({
                material: createMaterial({ ticker: 'WS' }),
                unitsPerInterval: 0.01,
                remainingAllocation: 0.59,
              }),
            ],
          }),
        ],
      });
      useStorageStore.getState().setOne(createStorageWithItems(siteId, [{ ticker: 'WS', amount: 0 }]));

      const ws = calculateSiteBurn(siteId).burns.find((b) => b.materialTicker === 'WS');
      expect(ws?.inventoryAmount).toBeCloseTo(0.59);
      expect(ws?.daysRemaining).toBeCloseTo(59);
    });

    it('calculates pioneers-only consumption correctly', () => {
      // Pioneers consuming RAT (4/day) and DW (5/day)
      const workforce: WorkforceEntity = {
        siteId,
        address: createAddress({ planetName: 'Montem' }),
        workforces: [
          createWorkforce({
            level: 'PIONEER',
            needs: [
              createNeed({
                material: createMaterial({ ticker: 'RAT' }),
                unitsPerInterval: 4,
              }),
              createNeed({
                material: createMaterial({ ticker: 'DW' }),
                unitsPerInterval: 5,
              }),
            ],
          }),
        ],
      };
      useWorkforceStore.getState().setOne(workforce);

      // Inventory: 20 RAT, 25 DW
      const store = createStorageWithItems(siteId, [
        { ticker: 'RAT', amount: 20 },
        { ticker: 'DW', amount: 25 },
      ]);
      useStorageStore.getState().setOne(store);

      const result = calculateSiteBurn(siteId);

      expect(result.siteName).toBe('Montem');
      expect(result.burns).toHaveLength(2);

      const ratBurn = result.burns.find((b) => b.materialTicker === 'RAT');
      expect(ratBurn?.dailyAmount).toBe(-4);
      expect(ratBurn?.type).toBe('workforce');
      expect(ratBurn?.daysRemaining).toBe(5); // 20 / 4
      expect(ratBurn?.urgency).toBe('warning'); // exactly at warning threshold

      const dwBurn = result.burns.find((b) => b.materialTicker === 'DW');
      expect(dwBurn?.dailyAmount).toBe(-5);
      expect(dwBurn?.daysRemaining).toBe(5); // 25 / 5
    });

    it('handles FRM producing RAT while pioneers consume RAT', () => {
      // FRM producing 10 RAT/day, consuming 4 H2O/day
      const order = createOrderWithIO(
        [{ ticker: 'H2O', amount: 4 }],
        [{ ticker: 'RAT', amount: 10 }],
        MS_PER_DAY
      );
      const prodLine = createTestProductionLine({
        siteId,
        orders: [order],
        capacity: 1,
      });
      useProductionStore.getState().setOne(prodLine);

      // Pioneers consuming 4 RAT/day
      const workforce: WorkforceEntity = {
        siteId,
        address: createAddress({ planetName: 'Montem' }),
        workforces: [
          createWorkforce({
            needs: [
              createNeed({
                material: createMaterial({ ticker: 'RAT' }),
                unitsPerInterval: 4,
              }),
            ],
          }),
        ],
      };
      useWorkforceStore.getState().setOne(workforce);

      const store = createStorageWithItems(siteId, [
        { ticker: 'RAT', amount: 100 },
        { ticker: 'H2O', amount: 40 },
      ]);
      useStorageStore.getState().setOne(store);

      const result = calculateSiteBurn(siteId);

      // RAT: +10 (production) - 4 (workforce) = +6 net
      const ratBurn = result.burns.find((b) => b.materialTicker === 'RAT');
      expect(ratBurn?.dailyAmount).toBe(6);
      expect(ratBurn?.type).toBe('output');
      expect(ratBurn?.daysRemaining).toBe(Infinity);
      expect(ratBurn?.urgency).toBe('surplus');

      // H2O: -4 (production input)
      const h2oBurn = result.burns.find((b) => b.materialTicker === 'H2O');
      expect(h2oBurn?.dailyAmount).toBe(-4);
      expect(h2oBurn?.type).toBe('input');
      expect(h2oBurn?.daysRemaining).toBe(10); // 40 / 4
    });

    it('sums DW consumed by both workforce AND production', () => {
      // Production consuming 2 DW/day
      const order = createOrderWithIO(
        [{ ticker: 'DW', amount: 2 }],
        [{ ticker: 'RAT', amount: 5 }],
        MS_PER_DAY
      );
      const prodLine = createTestProductionLine({
        siteId,
        orders: [order],
        capacity: 1,
      });
      useProductionStore.getState().setOne(prodLine);

      // Workforce consuming 5 DW/day
      const workforce: WorkforceEntity = {
        siteId,
        address: createAddress({ planetName: 'Montem' }),
        workforces: [
          createWorkforce({
            needs: [
              createNeed({
                material: createMaterial({ ticker: 'DW' }),
                unitsPerInterval: 5,
              }),
            ],
          }),
        ],
      };
      useWorkforceStore.getState().setOne(workforce);

      const store = createStorageWithItems(siteId, [{ ticker: 'DW', amount: 70 }]);
      useStorageStore.getState().setOne(store);

      const result = calculateSiteBurn(siteId);

      const dwBurn = result.burns.find((b) => b.materialTicker === 'DW');
      // Net: -2 (prod input) - 5 (workforce) = -7
      expect(dwBurn?.dailyAmount).toBe(-7);
      expect(dwBurn?.productionInput).toBe(2);
      expect(dwBurn?.workforceConsumption).toBe(5);
      expect(dwBurn?.type).toBe('input'); // production input takes priority
      expect(dwBurn?.daysRemaining).toBe(10); // 70 / 7
    });

    it('handles multiple workforce tiers (Pioneer + Settler)', () => {
      const workforce: WorkforceEntity = {
        siteId,
        address: createAddress({ planetName: 'Montem' }),
        workforces: [
          createWorkforce({
            level: 'PIONEER',
            needs: [
              createNeed({
                material: createMaterial({ ticker: 'RAT' }),
                unitsPerInterval: 4,
              }),
            ],
          }),
          createWorkforce({
            level: 'SETTLER',
            needs: [
              createNeed({
                material: createMaterial({ ticker: 'RAT' }),
                unitsPerInterval: 3,
              }),
            ],
          }),
        ],
      };
      useWorkforceStore.getState().setOne(workforce);

      const store = createStorageWithItems(siteId, [{ ticker: 'RAT', amount: 35 }]);
      useStorageStore.getState().setOne(store);

      const result = calculateSiteBurn(siteId);

      const ratBurn = result.burns.find((b) => b.materialTicker === 'RAT');
      expect(ratBurn?.workforceConsumption).toBe(7); // 4 + 3
      expect(ratBurn?.daysRemaining).toBe(5); // 35 / 7
    });

    it('returns 0 daysRemaining when inventory is 0', () => {
      const workforce: WorkforceEntity = {
        siteId,
        address: createAddress({ planetName: 'Montem' }),
        workforces: [
          createWorkforce({
            needs: [
              createNeed({
                material: createMaterial({ ticker: 'RAT' }),
                unitsPerInterval: 4,
              }),
            ],
          }),
        ],
      };
      useWorkforceStore.getState().setOne(workforce);

      // No storage or empty storage
      const store = createStorageWithItems(siteId, []);
      useStorageStore.getState().setOne(store);

      const result = calculateSiteBurn(siteId);

      const ratBurn = result.burns.find((b) => b.materialTicker === 'RAT');
      expect(ratBurn?.daysRemaining).toBe(0);
      expect(ratBurn?.urgency).toBe('critical');
    });

    it('returns Infinity daysRemaining for net positive production', () => {
      const order = createOrderWithIO(
        [],
        [{ ticker: 'LSE', amount: 10 }],
        MS_PER_DAY
      );
      const prodLine = createTestProductionLine({
        siteId,
        orders: [order],
        capacity: 1,
      });
      useProductionStore.getState().setOne(prodLine);

      const store = createStorageWithItems(siteId, [{ ticker: 'LSE', amount: 50 }]);
      useStorageStore.getState().setOne(store);

      const result = calculateSiteBurn(siteId);

      const lseBurn = result.burns.find((b) => b.materialTicker === 'LSE');
      expect(lseBurn?.daysRemaining).toBe(Infinity);
      expect(lseBurn?.urgency).toBe('surplus');
    });

    it('treats a near-balanced net rate as balanced at the site level (NET_RATE_EPSILON)', () => {
      // The empire path already covers the epsilon; the site path must stay
      // covered independently in case the shared buildBurnRate helper is ever
      // split per-path (see issue #31).
      // One order, capacity 1, 1-day duration: output 10/day, input 10.0005/day
      // of the same ticker → net = 10 - 10.0005 = -0.0005/day. That is inside
      // NET_RATE_EPSILON (0.001), so it is floating-point noise from a balanced
      // chain, not real consumption.
      const order = createOrderWithIO(
        [{ ticker: 'RAT', amount: 10.0005 }],
        [{ ticker: 'RAT', amount: 10 }],
        MS_PER_DAY
      );
      const prodLine = createTestProductionLine({
        siteId,
        orders: [order],
        capacity: 1,
      });
      useProductionStore.getState().setOne(prodLine);

      const store = createStorageWithItems(siteId, [{ ticker: 'RAT', amount: 50 }]);
      useStorageStore.getState().setOne(store);

      const result = calculateSiteBurn(siteId);

      const ratBurn = result.burns.find((b) => b.materialTicker === 'RAT');
      // Without the epsilon this would read 50 / 0.0005 = 100,000 days — a
      // nonsense countdown. Balanced reads the same as an exact zero.
      expect(ratBurn?.daysRemaining).toBe(Infinity);
      expect(ratBurn?.urgency).toBe('surplus');
      expect(ratBurn?.dailyAmount).toBe(0);
    });

    it('handles empty production queue (no contribution)', () => {
      const prodLine = createTestProductionLine({ siteId, orders: [] });
      useProductionStore.getState().setOne(prodLine);

      const workforce: WorkforceEntity = {
        siteId,
        address: createAddress({ planetName: 'Montem' }),
        workforces: [
          createWorkforce({
            needs: [
              createNeed({
                material: createMaterial({ ticker: 'RAT' }),
                unitsPerInterval: 4,
              }),
            ],
          }),
        ],
      };
      useWorkforceStore.getState().setOne(workforce);

      const result = calculateSiteBurn(siteId);

      // Only workforce consumption, no production
      const ratBurn = result.burns.find((b) => b.materialTicker === 'RAT');
      expect(ratBurn?.productionInput).toBe(0);
      expect(ratBurn?.productionOutput).toBe(0);
      expect(ratBurn?.workforceConsumption).toBe(4);
    });

    it('uses only recurring orders when present (mixed queue)', () => {
      // Non-recurring order: 10 output
      const nonRecurring = createOrderWithIO(
        [],
        [{ ticker: 'RAT', amount: 10 }],
        MS_PER_DAY,
        false
      );
      // Recurring order: 5 output
      const recurring = createOrderWithIO(
        [],
        [{ ticker: 'RAT', amount: 5 }],
        MS_PER_DAY,
        true
      );
      const prodLine = createTestProductionLine({
        siteId,
        orders: [nonRecurring, recurring],
        capacity: 1,
      });
      useProductionStore.getState().setOne(prodLine);

      const result = calculateSiteBurn(siteId);

      // Should only use recurring order (5 per day)
      const ratBurn = result.burns.find((b) => b.materialTicker === 'RAT');
      expect(ratBurn?.productionOutput).toBe(5);
    });

    it('calculates need using resupply target (not warning threshold)', () => {
      const workforce: WorkforceEntity = {
        siteId,
        address: createAddress({ planetName: 'Montem' }),
        workforces: [
          createWorkforce({
            needs: [
              createNeed({
                material: createMaterial({ ticker: 'RAT' }),
                unitsPerInterval: 10,
              }),
            ],
          }),
        ],
      };
      useWorkforceStore.getState().setOne(workforce);

      // Default resupply = 30 days, consumption = 10/day
      // target = 30 × 10 = 300, inventory = 20, need = 280
      const store = createStorageWithItems(siteId, [{ ticker: 'RAT', amount: 20 }]);
      useStorageStore.getState().setOne(store);

      const result = calculateSiteBurn(siteId);

      const ratBurn = result.burns.find((b) => b.materialTicker === 'RAT');
      expect(ratBurn?.need).toBe(280);
    });

    it('uses custom resupply threshold for need calculation', () => {
      useSettingsStore.getState().setBurnThresholds({ resupply: 14 });

      const workforce: WorkforceEntity = {
        siteId,
        address: createAddress({ planetName: 'Montem' }),
        workforces: [
          createWorkforce({
            needs: [
              createNeed({
                material: createMaterial({ ticker: 'RAT' }),
                unitsPerInterval: 10,
              }),
            ],
          }),
        ],
      };
      useWorkforceStore.getState().setOne(workforce);

      // resupply = 14, consumption = 10/day
      // target = 14 × 10 = 140, inventory = 20, need = 120
      const store = createStorageWithItems(siteId, [{ ticker: 'RAT', amount: 20 }]);
      useStorageStore.getState().setOne(store);

      const result = calculateSiteBurn(siteId);

      const ratBurn = result.burns.find((b) => b.materialTicker === 'RAT');
      expect(ratBurn?.need).toBe(120);
    });

    it('handles missing workforce gracefully (production burns only)', () => {
      // Site with production but no workforce entry
      const order = createOrderWithIO(
        [{ ticker: 'H2O', amount: 4 }],
        [{ ticker: 'RAT', amount: 10 }],
        MS_PER_DAY
      );
      const prodLine = createTestProductionLine({
        siteId,
        orders: [order],
        capacity: 1,
      });
      useProductionStore.getState().setOne(prodLine);

      const store = createStorageWithItems(siteId, [{ ticker: 'H2O', amount: 40 }]);
      useStorageStore.getState().setOne(store);

      // No workforce set for this site
      const result = calculateSiteBurn(siteId);

      // Should have production burns without crashing
      expect(result.burns.length).toBeGreaterThan(0);
      const h2oBurn = result.burns.find((b) => b.materialTicker === 'H2O');
      expect(h2oBurn?.productionInput).toBe(4);
      expect(h2oBurn?.workforceConsumption).toBe(0);
    });

    it('handles missing production gracefully (workforce burns only)', () => {
      // Site with workforce but no production entry
      const workforce: WorkforceEntity = {
        siteId,
        address: createAddress({ planetName: 'Montem' }),
        workforces: [
          createWorkforce({
            needs: [
              createNeed({
                material: createMaterial({ ticker: 'RAT' }),
                unitsPerInterval: 4,
              }),
            ],
          }),
        ],
      };
      useWorkforceStore.getState().setOne(workforce);

      const store = createStorageWithItems(siteId, [{ ticker: 'RAT', amount: 20 }]);
      useStorageStore.getState().setOne(store);

      // No production set for this site
      const result = calculateSiteBurn(siteId);

      // Should have workforce burns without crashing
      expect(result.burns.length).toBeGreaterThan(0);
      const ratBurn = result.burns.find((b) => b.materialTicker === 'RAT');
      expect(ratBurn?.workforceConsumption).toBe(4);
      expect(ratBurn?.productionInput).toBe(0);
      expect(ratBurn?.productionOutput).toBe(0);
    });

    it('handles missing storage gracefully (inventory treated as 0)', () => {
      // Site with workforce but no storage entry
      const workforce: WorkforceEntity = {
        siteId,
        address: createAddress({ planetName: 'Montem' }),
        workforces: [
          createWorkforce({
            needs: [
              createNeed({
                material: createMaterial({ ticker: 'RAT' }),
                unitsPerInterval: 4,
              }),
            ],
          }),
        ],
      };
      useWorkforceStore.getState().setOne(workforce);

      // No storage set for this site
      const result = calculateSiteBurn(siteId);

      // Should calculate burns with inventory = 0
      const ratBurn = result.burns.find((b) => b.materialTicker === 'RAT');
      expect(ratBurn?.inventoryAmount).toBe(0);
      expect(ratBurn?.daysRemaining).toBe(0);
      expect(ratBurn?.urgency).toBe('critical');
    });

    it('identifies mostUrgent correctly', () => {
      const workforce: WorkforceEntity = {
        siteId,
        address: createAddress({ planetName: 'Montem' }),
        workforces: [
          createWorkforce({
            needs: [
              createNeed({
                material: createMaterial({ ticker: 'RAT' }),
                unitsPerInterval: 10,
              }),
              createNeed({
                material: createMaterial({ ticker: 'DW' }),
                unitsPerInterval: 5,
              }),
            ],
          }),
        ],
      };
      useWorkforceStore.getState().setOne(workforce);

      // RAT: 20 / 10 = 2 days (critical)
      // DW: 30 / 5 = 6 days (ok)
      const store = createStorageWithItems(siteId, [
        { ticker: 'RAT', amount: 20 },
        { ticker: 'DW', amount: 30 },
      ]);
      useStorageStore.getState().setOne(store);

      const result = calculateSiteBurn(siteId);

      expect(result.mostUrgent?.materialTicker).toBe('RAT');
      expect(result.mostUrgent?.daysRemaining).toBe(2);
    });

    it('changing thresholds changes urgency classification', () => {
      const workforce: WorkforceEntity = {
        siteId,
        address: createAddress({ planetName: 'Montem' }),
        workforces: [
          createWorkforce({
            needs: [
              createNeed({
                material: createMaterial({ ticker: 'RAT' }),
                unitsPerInterval: 10,
              }),
            ],
          }),
        ],
      };
      useWorkforceStore.getState().setOne(workforce);

      // 40 RAT / 10 per day = 4 days remaining
      const store = createStorageWithItems(siteId, [{ ticker: 'RAT', amount: 40 }]);
      useStorageStore.getState().setOne(store);

      // Default thresholds: critical=3, warning=5
      // 4 days → warning (between critical and warning)
      const result1 = calculateSiteBurn(siteId);
      expect(result1.burns.find((b) => b.materialTicker === 'RAT')?.urgency).toBe('warning');

      // Raise warning to 3 (same as critical) — 4 days is now "ok"
      useSettingsStore.getState().setBurnThresholds({ critical: 2, warning: 3 });
      const result2 = calculateSiteBurn(siteId);
      expect(result2.burns.find((b) => b.materialTicker === 'RAT')?.urgency).toBe('ok');
    });

    it('excludes started orders from burn rate (balanced production chain)', () => {
      // Bug scenario from #12: DRF produced by Line A, consumed by Line B.
      // Rates should balance (10/day each), but a started order on Line A
      // would double-count production if not filtered out.
      const lineAId = 'prodline-A';
      const lineBId = 'prodline-B';

      // Line A: queued recurring producing 10 DRF/day + started recurring (should be ignored)
      const lineAQueued = createOrderWithIO(
        [{ ticker: 'H2O', amount: 5 }],
        [{ ticker: 'DRF', amount: 10 }],
        MS_PER_DAY,
        true
      );
      const lineAStarted = createOrderWithIO(
        [{ ticker: 'H2O', amount: 5 }],
        [{ ticker: 'DRF', amount: 10 }],
        MS_PER_DAY,
        true,
        createDateTime()
      );
      const lineA = createTestProductionLine({
        siteId,
        orders: [lineAQueued, lineAStarted],
        capacity: 1,
      });
      lineA.id = lineAId;

      // Line B: queued recurring consuming 10 DRF/day, producing 10 DCH/day
      const lineBOrder = createOrderWithIO(
        [{ ticker: 'DRF', amount: 10 }],
        [{ ticker: 'DCH', amount: 10 }],
        MS_PER_DAY,
        true
      );
      const lineB = createTestProductionLine({
        siteId,
        orders: [lineBOrder],
        capacity: 1,
      });
      lineB.id = lineBId;

      useProductionStore.getState().setOne(lineA);
      useProductionStore.getState().setOne(lineB);

      const store = createStorageWithItems(siteId, [
        { ticker: 'DRF', amount: 50 },
        { ticker: 'H2O', amount: 100 },
      ]);
      useStorageStore.getState().setOne(store);

      const result = calculateSiteBurn(siteId);

      // DRF: 10 produced (queued only) - 10 consumed = net 0 → Infinity days
      const drfBurn = result.burns.find((b) => b.materialTicker === 'DRF');
      expect(drfBurn?.productionOutput).toBe(10);
      expect(drfBurn?.productionInput).toBe(10);
      expect(drfBurn?.daysRemaining).toBe(Infinity);
    });
  });

  describe('calculateAllBurns', () => {
    it('calculates burns for all sites', () => {
      const site1 = createTestSite({
        siteId: 'site-1',
        address: createAddress({ planetName: 'Montem' }),
      });
      const site2 = createTestSite({
        siteId: 'site-2',
        address: createAddress({ planetName: 'Promitor' }),
      });
      useSitesStore.getState().setAll([site1, site2]);

      const results = calculateAllBurns();

      expect(results).toHaveLength(2);
      expect(results.map((r) => r.siteId).sort()).toEqual(['site-1', 'site-2']);
    });

    it('returns empty array when no sites exist', () => {
      const results = calculateAllBurns();
      expect(results).toEqual([]);
    });
  });

  describe('inbound ship cargo', () => {
    const siteId = 'inbound-site';
    const now = Date.now();
    const HOUR = 3600000;

    beforeEach(() => {
      useSitesStore.getState().setOne(
        createTestSite({ siteId, address: createAddress({ planetName: 'Montem' }) })
      );
      useWorkforceStore.getState().setOne({
        siteId,
        address: createAddress({ planetName: 'Montem' }),
        workforces: [
          createWorkforce({
            level: 'PIONEER',
            needs: [
              createNeed({
                material: createMaterial({ ticker: 'RAT' }),
                unitsPerInterval: 10,
                remainingAllocation: 5,
              }),
            ],
          }),
        ],
      });
      useStorageStore.getState().setOne(createStorageWithItems(siteId, [{ ticker: 'RAT', amount: 20 }]));
    });

    /** Seeds a ship carrying `amount` RAT; flight overrides decide whether it is inbound. */
    function seedShip(
      amount: number,
      flight: Partial<PrunApi.Flight> | null,
      planetName = 'Montem'
    ): void {
      const shipStore = createStorageWithItems('ship', [{ ticker: 'RAT', amount }], 'SHIP_STORE');
      useStorageStore.getState().setOne(shipStore);
      const ship = createTestShip({ idShipStore: shipStore.id });
      if (flight) {
        const f = createTestFlight({
          shipId: ship.id,
          destination: createAddress({ planetName }),
          arrival: createDateTime(now + HOUR),
          ...flight,
        });
        useFlightsStore.getState().setOne(f);
        ship.flightId = f.id;
      }
      useShipsStore.getState().setOne(ship);
    }

    const rat = () => calculateSiteBurn(siteId).burns.find((b) => b.materialTicker === 'RAT');

    it('counts cargo on a ship flying to the base planet; days use store + allocation + inbound', () => {
      seedShip(50, {});

      expect(rat()?.inboundAmount).toBe(50);
      expect(rat()?.inventoryAmount).toBe(75);
      expect(rat()?.daysRemaining).toBeCloseTo(7.5);
      expect(calculateSiteBurn(siteId).hasInboundShips).toBe(true);
    });

    it('raises need only by what the ship does not already cover', () => {
      const without = rat()?.need ?? 0;
      seedShip(50, {});
      expect(rat()?.need).toBeCloseTo(without - 50);
    });

    it('ignores a ship heading to a different planet', () => {
      seedShip(50, {}, 'Promitor');
      expect(rat()?.inboundAmount).toBe(0);
      expect(calculateSiteBurn(siteId).hasInboundShips).toBe(false);
    });

    it('ignores a flight whose arrival has passed, even if the ship still references it', () => {
      seedShip(50, { arrival: createDateTime(now - 1) });
      expect(rat()?.inboundAmount).toBe(0);
      expect(calculateSiteBurn(siteId).hasInboundShips).toBe(false);
    });

    it('ignores a ship with no flightId', () => {
      seedShip(50, null);
      expect(rat()?.inboundAmount).toBe(0);
    });

    it('ignores a ship whose flight is missing from the flights store', () => {
      seedShip(50, {});
      useFlightsStore.getState().clear();
      expect(rat()?.inboundAmount).toBe(0);
      expect(calculateSiteBurn(siteId).hasInboundShips).toBe(false);
    });

    it('excluded site: inbound is 0 and days ignore the cargo, but hasInboundShips stays true', () => {
      seedShip(50, {});
      useSettingsStore.getState().toggleExcludeInbound(siteId);

      const summary = calculateSiteBurn(siteId);
      const burn = summary.burns.find((b) => b.materialTicker === 'RAT');
      expect(burn?.inboundAmount).toBe(0);
      expect(burn?.inventoryAmount).toBe(25);
      expect(burn?.daysRemaining).toBeCloseTo(2.5);
      expect(summary.hasInboundShips).toBe(true);
    });

    it('toggleExcludeInbound adds then removes the site id', () => {
      useSettingsStore.getState().toggleExcludeInbound(siteId);
      expect(useSettingsStore.getState().excludeInboundSiteIds).toEqual([siteId]);
      useSettingsStore.getState().toggleExcludeInbound(siteId);
      expect(useSettingsStore.getState().excludeInboundSiteIds).toEqual([]);
    });
  });

  describe('aggregateEmpireBurn', () => {
    const thresholds: BurnThresholds = { critical: 3, warning: 5, resupply: 30 };

    /**
     * Aggregation reads only the component fields (rates, inventory, name)
     * and recomputes the derived ones, so fixtures only set components.
     */
    function makeRate(
      overrides: Partial<BurnRate> & { materialTicker: string }
    ): BurnRate {
      return {
        dailyAmount: 0,
        type: 'workforce',
        productionInput: 0,
        productionOutput: 0,
        workforceConsumption: 0,
        inventoryAmount: 0,
        inboundAmount: 0,
        daysRemaining: Infinity,
        need: 0,
        urgency: 'ok',
        ...overrides,
      };
    }

    function makeSummary(siteId: string, burns: BurnRate[]): SiteBurnSummary {
      return {
        siteId,
        siteName: siteId,
        burns,
        mostUrgent: null,
        hasInboundShips: false,
        lastCalculated: 0,
      };
    }

    it('sums inbound amounts across sites', () => {
      const rows = aggregateEmpireBurn(
        [
          makeSummary('a', [
            makeRate({ materialTicker: 'DW', workforceConsumption: 2, inventoryAmount: 30, inboundAmount: 20 }),
          ]),
          makeSummary('b', [
            makeRate({ materialTicker: 'DW', workforceConsumption: 1, inventoryAmount: 10, inboundAmount: 5 }),
          ]),
        ],
        thresholds
      );

      expect(rows[0].inboundAmount).toBe(25);
      expect(rows[0].inventoryAmount).toBe(40);
    });

    it('returns empty array for no sites', () => {
      expect(aggregateEmpireBurn([], thresholds)).toEqual([]);
    });

    it('computes daysRemaining from summed inventory and rate, not averaged per-site days', () => {
      // Site A: 10 DW at 2/d = 5 days. Site B: 100 DW at 1/d = 100 days.
      // Empire: 110 DW at 3/d ≈ 36.67 days (an average would give 52.5).
      const rows = aggregateEmpireBurn(
        [
          makeSummary('a', [
            makeRate({ materialTicker: 'DW', workforceConsumption: 2, inventoryAmount: 10 }),
          ]),
          makeSummary('b', [
            makeRate({ materialTicker: 'DW', workforceConsumption: 1, inventoryAmount: 100 }),
          ]),
        ],
        thresholds
      );

      expect(rows).toHaveLength(1);
      const dw = rows[0];
      expect(dw.materialTicker).toBe('DW');
      expect(dw.dailyAmount).toBe(-3);
      expect(dw.inventoryAmount).toBe(110);
      expect(dw.daysRemaining).toBeCloseTo(110 / 3, 5);
      expect(dw.urgency).toBe('ok');
    });

    it('classifies a cross-site flow that nets to zero as surplus with no need', () => {
      // Producer covers the consumer exactly — empire-wide, nothing to buy.
      const rows = aggregateEmpireBurn(
        [
          makeSummary('producer', [
            makeRate({ materialTicker: 'RAT', productionOutput: 10 }),
          ]),
          makeSummary('consumer', [
            makeRate({ materialTicker: 'RAT', workforceConsumption: 10 }),
          ]),
        ],
        thresholds
      );

      expect(rows).toHaveLength(1);
      expect(rows[0].dailyAmount).toBe(0);
      expect(rows[0].daysRemaining).toBe(Infinity);
      expect(rows[0].urgency).toBe('surplus');
      expect(rows[0].need).toBe(0);
    });

    it('classifies a net-produced material as surplus (valid per-material at empire level)', () => {
      const rows = aggregateEmpireBurn(
        [
          makeSummary('producer', [
            makeRate({ materialTicker: 'GRN', productionOutput: 10 }),
          ]),
          makeSummary('consumer', [
            makeRate({ materialTicker: 'GRN', productionInput: 4 }),
          ]),
        ],
        thresholds
      );

      expect(rows[0].dailyAmount).toBe(6);
      expect(rows[0].urgency).toBe('surplus');
    });

    it('treats near-zero net rates as floating-point noise, the same as an exact zero', () => {
      // Imbalance below NET_RATE_EPSILON is not consumption: no runout, no
      // need, and INF (surplus) rather than GREEN in the BURN filter.
      const rows = aggregateEmpireBurn(
        [
          makeSummary('producer', [
            makeRate({ materialTicker: 'AL', productionOutput: 10 }),
          ]),
          makeSummary('consumer', [
            makeRate({ materialTicker: 'AL', productionInput: 10.0005 }),
          ]),
        ],
        thresholds
      );

      expect(rows[0].daysRemaining).toBe(Infinity);
      expect(rows[0].urgency).toBe('surplus');
    });

    it('shows no need for a balanced material with no stock', () => {
      // 1.1 * 3 is 3.3000000000000003, so net is -4.4e-16. With no stock to
      // absorb it, that used to round up to a need of 1.
      const rows = aggregateEmpireBurn(
        [
          makeSummary('a', [
            makeRate({ materialTicker: 'AL', productionInput: 1.1 * 3, productionOutput: 3.3 }),
          ]),
        ],
        thresholds
      );

      expect(rows[0].dailyAmount).toBe(0);
      expect(rows[0].need).toBe(0);
    });

    it('recomputes need at empire level: a producing site offsets consumers', () => {
      // Site A consumes 2/d with nothing stocked → site-level need is 60
      // (30-day resupply). Site B produces 1/d. Empire net is only -1/d,
      // so the empire need is 30 — less than the per-site sum.
      const rows = aggregateEmpireBurn(
        [
          makeSummary('a', [
            makeRate({ materialTicker: 'COF', workforceConsumption: 2, need: 60 }),
          ]),
          makeSummary('b', [
            makeRate({ materialTicker: 'COF', productionOutput: 1 }),
          ]),
        ],
        thresholds
      );

      expect(rows[0].dailyAmount).toBe(-1);
      expect(rows[0].need).toBe(30);
    });

    it('classifies type from aggregated sums', () => {
      const rows = aggregateEmpireBurn(
        [
          makeSummary('a', [
            makeRate({ materialTicker: 'RAT', productionOutput: 5 }),
            makeRate({ materialTicker: 'H2O', productionInput: 3 }),
          ]),
          makeSummary('b', [
            makeRate({ materialTicker: 'RAT', workforceConsumption: 2 }),
            makeRate({ materialTicker: 'H2O', workforceConsumption: 2 }),
          ]),
        ],
        thresholds
      );

      const rat = rows.find((r) => r.materialTicker === 'RAT');
      const h2o = rows.find((r) => r.materialTicker === 'H2O');
      expect(rat?.type).toBe('output'); // net +3
      expect(h2o?.type).toBe('input'); // net negative with production input
    });

    it('marks a consuming material with zero empire inventory as critical with 0 days', () => {
      const rows = aggregateEmpireBurn(
        [
          makeSummary('a', [
            makeRate({ materialTicker: 'DW', workforceConsumption: 4 }),
          ]),
        ],
        thresholds
      );

      expect(rows[0].daysRemaining).toBe(0);
      expect(rows[0].urgency).toBe('critical');
      expect(rows[0].need).toBe(120); // 30 days × 4/d, nothing stocked
    });

    it('aggregates the empire fixture consistently with per-site results', () => {
      const fixture = createEmpireFixture();
      useSitesStore.getState().setAll(fixture.sites);
      useStorageStore.getState().setAll(fixture.storages);
      useWorkforceStore.getState().setAll(fixture.workforces);
      useProductionStore.getState().setAll(fixture.productionLines);

      const summaries = calculateAllBurns();
      const rows = aggregateEmpireBurn(
        summaries,
        useSettingsStore.getState().burnThresholds
      );

      // DW is a workforce consumable on every base — the fixture must
      // exercise true cross-site aggregation for it.
      const dwSites = summaries.filter((s) =>
        s.burns.some((b) => b.materialTicker === 'DW')
      );
      expect(dwSites.length).toBeGreaterThanOrEqual(2);

      // Every empire row's components equal the sums of the per-site rows.
      for (const row of rows) {
        const siteRows = summaries.flatMap((s) =>
          s.burns.filter((b) => b.materialTicker === row.materialTicker)
        );
        const sum = (pick: (b: BurnRate) => number) =>
          siteRows.reduce((acc, b) => acc + pick(b), 0);

        expect(row.workforceConsumption).toBeCloseTo(
          sum((b) => b.workforceConsumption),
          5
        );
        expect(row.productionInput).toBeCloseTo(sum((b) => b.productionInput), 5);
        expect(row.productionOutput).toBeCloseTo(sum((b) => b.productionOutput), 5);
        expect(row.inventoryAmount).toBeCloseTo(sum((b) => b.inventoryAmount), 5);
      }

      // And every material seen at any site appears exactly once.
      const tickers = rows.map((r) => r.materialTicker);
      expect(new Set(tickers).size).toBe(tickers.length);
      const allSiteTickers = new Set(
        summaries.flatMap((s) => s.burns.map((b) => b.materialTicker))
      );
      expect(new Set(tickers)).toEqual(allSiteTickers);
    });
  });
});
