import { useLayoutEffect, useRef, useState } from 'react';
import { findMaterial, groupByPlace, INVENTORY_TYPES } from '../../core/inventories';
import { FilterBar } from '../shared';
import { useGameState, type InventoryFilter } from '../../stores/gameState';
import { STORE_LABELS } from './StoreBarButton';
import { InventoryRowItem } from './InventoryRowItem';
import { NoInventories } from './InventoriesPanel';
import { StorageAge } from './StorageAge';
import { useInventories } from './useInventories';
import { useFindShipsAtStore } from './useShipsAtStore';

const FILTER_OPTIONS: { id: InventoryFilter; label: string }[] = [
  { id: 'all', label: 'ALL' },
  ...INVENTORY_TYPES.map((type) => ({ id: type, label: STORE_LABELS[type] })),
];

/**
 * INV tab: every inventory, bases paired with their warehouse, filtered by
 * type and searched by name or by the ticker of a material they hold.
 */
export function InventoriesView() {
  const rows = useInventories();
  const findShipsAtStore = useFindShipsAtStore();
  const filters = useGameState((s) => s.inventoryFilters);
  const toggleFilter = useGameState((s) => s.toggleInventoryFilter);
  const [search, setSearch] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);

  // Tabs share one scroll position, and VIEW ALL is usually tapped from the
  // bottom of the Status tab.
  useLayoutEffect(() => {
    const scroller = searchRef.current?.closest('main');
    if (scroller) scroller.scrollTop = 0;
  }, []);

  // WAR shows the bases that have a warehouse, with both of their bars.
  const places = groupByPlace(rows).filter(
    ({ main, warehouse }) =>
      filters.has('all') || filters.has(main.type) || (warehouse && filters.has('WAR'))
  );
  const query = search.trim().toLowerCase();
  const material = findMaterial(places, query);
  const visible = places.filter((place) => {
    const name = place.main.name.toLowerCase();
    return material ? material.amounts.has(place) || name.startsWith(query) : name.includes(query);
  });

  return (
    <div>
      <FilterBar options={FILTER_OPTIONS} activeFilters={filters} onChange={toggleFilter} />
      <input
        ref={searchRef}
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search"
        aria-label="Search inventories by name or material ticker"
        className="mb-3 w-full min-h-touch px-3 py-2 text-base bg-apxm-bg border border-apxm-accent text-apxm-text placeholder:text-apxm-muted outline-none focus:border-prun-yellow"
      />
      <StorageAge />
      {material && (
        <p className="mb-2 font-mono text-xs text-apxm-text/70">
          {material.ticker}: {material.total.toLocaleString()} in {material.amounts.size}{' '}
          {material.amounts.size === 1 ? 'place' : 'places'}
        </p>
      )}
      {rows.length === 0 ? (
        <NoInventories />
      ) : visible.length === 0 ? (
        <p className="py-4 text-center text-sm text-apxm-muted">No inventories match</p>
      ) : (
        <div className="space-y-1">
          {visible.map((place) => {
            const amount = material?.amounts.get(place);
            return (
              <InventoryRowItem
                key={place.main.storeId}
                row={place.main}
                warehouse={place.warehouse}
                note={amount ? `${amount.toLocaleString()} ${material?.ticker}` : undefined}
                // A ship's own row needs no marker for itself.
                ships={place.main.shipId ? undefined : findShipsAtStore(place.main.storeId)}
                boxed
              />
            );
          })}
        </div>
      )}
    </div>
  );
}
