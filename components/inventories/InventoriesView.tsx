import { useLayoutEffect, useRef, useState } from 'react';
import { groupByPlace, INVENTORY_TYPES } from '../../core/inventories';
import { FilterBar } from '../shared';
import { useGameState, type InventoryFilter } from '../../stores/gameState';
import { BaseInventoryCard } from './BaseInventoryCard';
import { InventoryRowItem } from './InventoryRowItem';
import { NoInventories } from './InventoriesPanel';
import { StorageAge } from './StorageAge';
import { useInventories } from './useInventories';

const FILTER_OPTIONS: { id: InventoryFilter; label: string }[] = [
  { id: 'all', label: 'ALL' },
  ...INVENTORY_TYPES.map((type) => ({ id: type, label: type })),
];

/** INV tab: every inventory, bases paired with their warehouse, filtered by type and searched by name. */
export function InventoriesView() {
  const rows = useInventories();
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

  const query = search.trim().toLowerCase();
  // WAR shows the bases that have a warehouse, with both of their bars.
  const visible = groupByPlace(rows).filter(
    ({ main, warehouse }) =>
      (filters.has('all') || filters.has(main.type) || (warehouse && filters.has('WAR'))) &&
      main.name.toLowerCase().includes(query)
  );

  return (
    <div>
      <FilterBar options={FILTER_OPTIONS} activeFilters={filters} onChange={toggleFilter} />
      <input
        ref={searchRef}
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search"
        aria-label="Search inventories by name"
        className="mb-3 w-full min-h-touch px-3 py-2 text-base bg-apxm-bg border border-apxm-accent text-apxm-text placeholder:text-apxm-muted outline-none focus:border-prun-yellow"
      />
      <StorageAge />
      {rows.length === 0 ? (
        <NoInventories />
      ) : visible.length === 0 ? (
        <p className="py-4 text-center text-sm text-apxm-muted">No inventories match</p>
      ) : (
        <div className="space-y-1">
          {visible.map(({ main, warehouse }) =>
            main.type === 'BS' ? (
              <BaseInventoryCard key={main.storeId} base={main} warehouse={warehouse} />
            ) : (
              <InventoryRowItem key={main.storeId} row={main} boxed />
            )
          )}
        </div>
      )}
    </div>
  );
}
