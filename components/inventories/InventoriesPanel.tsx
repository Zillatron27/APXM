import type { ReactNode } from 'react';
import { fullestInventories } from '../../core/inventories';
import { Panel } from '../shared';
import { useGameState } from '../../stores/gameState';
import { useSettingsStore } from '../../stores/settings';
import { useStorageStore } from '../../stores/entities/storage';
import { InventoryRowItem } from './InventoryRowItem';
import { StorageAge } from './StorageAge';
import { useInventories } from './useInventories';

const PANEL_ROWS = 5;

/**
 * Status-tab panel: the fullest few inventories, with the rest on the INV tab.
 * Starts open; collapsing it is remembered.
 */
export function InventoriesPanel({ handle }: { handle?: ReactNode }) {
  const setActiveTab = useGameState((s) => s.setActiveTab);
  const collapsed = useSettingsStore((s) => s.inventoriesPanelCollapsed);
  const toggleCollapsed = useSettingsStore((s) => s.toggleInventoriesPanelCollapsed);
  const fullest = fullestInventories(useInventories(), PANEL_ROWS);

  return (
    <Panel
      title="Inventories"
      code="INV"
      onViewAll={() => setActiveTab('inventories')}
      handle={handle}
      collapsible
      collapsed={collapsed}
      onToggleCollapse={toggleCollapsed}
    >
      <StorageAge />
      {fullest.length === 0 ? (
        <NoInventories />
      ) : (
        fullest.map((row) => <InventoryRowItem key={row.storeId} row={row} />)
      )}
    </Panel>
  );
}

export function NoInventories() {
  const fetched = useStorageStore((s) => s.fetched);
  return (
    <p className="text-xs text-apxm-muted">{fetched ? 'No inventories' : 'Loading inventories...'}</p>
  );
}
