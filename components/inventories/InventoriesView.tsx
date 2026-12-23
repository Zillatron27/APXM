import { useLayoutEffect, useRef, useState } from 'react';
import { INVENTORY_TYPES } from '../../core/inventories';
import { FilterBar, Panel } from '../shared';
import { useGameState, type InventoryFilter } from '../../stores/gameState';
import { InventoryRowItem } from './InventoryRowItem';
import { NoInventories } from './InventoriesPanel';
import { StorageAge } from './StorageAge';
import { useInventories } from './useInventories';

const FILTER_OPTIONS: { id: InventoryFilter; label: string }[] = [
  { id: 'all', label: 'ALL' },
  ...INVENTORY_TYPES.map((type) => ({ id: type, label: type })),
];

/**
 * Every inventory, filtered by type and searched by name. Like the
 * Notifications view it takes the tab's content slot, not a sheet, so a row
 * can open its own sheet over the list.
 */
export function InventoriesView() {
  const rows = useInventories();
  const filters = useGameState((s) => s.inventoryFilters);
  const toggleFilter = useGameState((s) => s.toggleInventoryFilter);
  const setInventoriesViewOpen = useGameState((s) => s.setInventoriesViewOpen);
  const [search, setSearch] = useState('');
  const searchRef = useRef<HTMLInputElement>(null);

  // The tab's scroll position carries over, and VIEW ALL is usually tapped
  // from the bottom of the Status tab.
  useLayoutEffect(() => {
    const scroller = searchRef.current?.closest('main');
    if (scroller) scroller.scrollTop = 0;
  }, []);

  const query = search.trim().toLowerCase();
  const visible = rows.filter(
    (row) =>
      (filters.has('all') || filters.has(row.type)) && row.name.toLowerCase().includes(query)
  );

  return (
    <Panel
      title="Inventories"
      code="INV"
      summary={`${visible.length} of ${rows.length}`}
      onClose={() => setInventoriesViewOpen(false)}
    >
      <FilterBar options={FILTER_OPTIONS} activeFilters={filters} onChange={toggleFilter} />
      <input
        ref={searchRef}
        type="search"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Search by name"
        aria-label="Search inventories by name"
        className="mb-3 w-full min-h-touch px-3 py-2 text-base bg-apxm-bg border border-apxm-accent text-apxm-text placeholder:text-apxm-muted outline-none focus:border-prun-yellow"
      />
      <StorageAge />
      {rows.length === 0 ? (
        <NoInventories />
      ) : visible.length === 0 ? (
        <p className="py-4 text-center text-sm text-apxm-muted">No inventories match</p>
      ) : (
        visible.map((row) => <InventoryRowItem key={row.storeId} row={row} />)
      )}
    </Panel>
  );
}
