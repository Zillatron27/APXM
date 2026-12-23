import { describe, expect, it } from 'vitest';
import { listStoreContents, type ContentsSort } from '../store-contents';
import type { PrunApi } from '../../types/prun-api';
import {
  createMaterial,
  createMaterialAmountValue,
  createStoreItem,
  createTestStorage,
} from '../../__tests__/fixtures/factories';

const item = (ticker: string | null, amount: number, type: PrunApi.StoreItem['type'] = 'INVENTORY') =>
  createStoreItem({
    type,
    weight: amount,
    volume: amount / 2,
    quantity: ticker
      ? createMaterialAmountValue({ material: createMaterial({ ticker }), amount })
      : null,
  });
const store = createTestStorage({
  items: [
    item(null, 7, 'SHIPMENT'),
    item('RAT', 5),
    item('GRN', 20),
    item('FE', 10),
    item('RAT', 30, 'SHIPMENT'),
    item('RAT', 1),
    item('ZZZ', 40),
  ],
});
const show = (sort: ContentsSort) =>
  listStoreContents(store, sort).map(
    (l) => `${l.material?.ticker ?? '?'} ${l.material?.amount ?? l.weight}${l.isShipment ? ' shipment' : ''}`
  );
const shipments = ['RAT 30 shipment', '? 7 shipment'];

describe('listStoreContents', () => {
  it('groups by category, unknown categories next, shipments last', () => {
    // agricultural-products, consumables-basic, metals, then the unknown ZZZ
    expect(show('type')).toEqual(['GRN 20', 'RAT 6', 'FE 10', 'ZZZ 40', ...shipments]);
  });

  it('sorts by amount and by name', () => {
    expect(show('amount')).toEqual(['ZZZ 40', 'GRN 20', 'FE 10', 'RAT 6', ...shipments]);
    expect(show('name')).toEqual(['FE 10', 'GRN 20', 'RAT 6', 'ZZZ 40', ...shipments]);
  });

  it('accounts for the whole load', () => {
    const total = listStoreContents(store, 'type').reduce((sum, l) => sum + l.weight, 0);
    expect(total).toBe(113);
  });
});
