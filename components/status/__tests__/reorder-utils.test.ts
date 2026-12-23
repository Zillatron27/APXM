import { describe, it, expect } from 'vitest';
import { applyReorder, mergeVisibleOrder, reconcileOrder } from '../reorder-utils';

describe('reconcileOrder', () => {
  it('returns the canonical order for an empty/default input', () => {
    expect(reconcileOrder([])).toEqual([
      'bases',
      'fleet',
      'contracts',
      'empire',
      'inventories',
    ]);
  });

  it('preserves a valid saved order', () => {
    const saved = ['fleet', 'inventories', 'empire', 'contracts', 'bases'];
    expect(reconcileOrder(saved)).toEqual(saved);
  });

  it('drops unknown ids (e.g. the now-pinned cash panel)', () => {
    expect(reconcileOrder(['fleet', 'cash', 'bases'])).toEqual([
      'fleet',
      'bases',
      // appended in canonical order
      'contracts',
      'empire',
      'inventories',
    ]);
  });

  it('drops a retired panel id from a saved order (the alerts panel moved to the header bell)', () => {
    expect(reconcileOrder(['alerts', 'fleet', 'bases', 'contracts', 'empire'])).toEqual([
      'fleet',
      'bases',
      'contracts',
      'empire',
      'inventories',
    ]);
  });

  it('appends known panels missing from a stale saved order (no migration needed)', () => {
    expect(reconcileOrder(['fleet', 'bases'])).toEqual([
      'fleet',
      'bases',
      'contracts',
      'empire',
      'inventories',
    ]);
  });

  it('dedupes a corrupted saved order (a repeated id must not render a panel twice)', () => {
    expect(reconcileOrder(['fleet', 'fleet', 'bases'])).toEqual([
      'fleet',
      'bases',
      'contracts',
      'empire',
      'inventories',
    ]);
  });
});

describe('applyReorder', () => {
  const order = ['a', 'b', 'c', 'd'];

  it('moves an item down (insertAt past its origin collapses by one)', () => {
    // Drag 'a' (index 0) to the slot after 'c' (insertAt 3) → a lands at index 2.
    expect(applyReorder(order, 0, 3)).toEqual(['b', 'c', 'a', 'd']);
  });

  it('moves an item up', () => {
    // Drag 'd' (index 3) to slot 1 → ['a', 'd', 'b', 'c'].
    expect(applyReorder(order, 3, 1)).toEqual(['a', 'd', 'b', 'c']);
  });

  it('moves to the very end', () => {
    expect(applyReorder(order, 1, 4)).toEqual(['a', 'c', 'd', 'b']);
  });

  it('moves to the very start', () => {
    expect(applyReorder(order, 2, 0)).toEqual(['c', 'a', 'b', 'd']);
  });

  it('is a no-op when dropped into its own slot', () => {
    expect(applyReorder(order, 1, 1)).toBe(order);
    expect(applyReorder(order, 1, 2)).toBe(order);
  });
});

describe('mergeVisibleOrder', () => {
  it('keeps a hidden panel in its slot while the visible ones move', () => {
    // 'b' is hidden; the user drags 'd' to the top of a, c, d.
    expect(mergeVisibleOrder(['a', 'b', 'c', 'd'], ['d', 'a', 'c'])).toEqual(['d', 'b', 'a', 'c']);
  });
});
