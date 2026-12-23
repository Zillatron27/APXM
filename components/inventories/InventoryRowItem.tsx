import type { InventoryRow } from '../../core/inventories';
import { CapacityBar } from '../shared';
import { useGameState } from '../../stores/gameState';
import { STORE_LABELS } from './StoreBarButton';

interface InventoryRowItemProps {
  row: InventoryRow;
  /** Draws the row as its own box, like the Fleet tab's rows. */
  boxed?: boolean;
}

/** One inventory: name, then its label and fill. Opens its contents, or the ship sheet for a ship. */
export function InventoryRowItem({ row, boxed = false }: InventoryRowItemProps) {
  const setDetailView = useGameState((s) => s.setDetailView);
  const { storeId, shipId, name, type, fill } = row;

  return (
    <button
      type="button"
      className={`grid w-full min-h-touch grid-cols-2 items-center gap-4 text-left hover:bg-apxm-accent/30 active:bg-apxm-accent/50 ${
        boxed ? 'px-3 bg-apxm-surface border border-apxm-accent' : ''
      }`}
      onClick={() =>
        setDetailView(
          shipId
            ? { type: 'ship', shipId, shipName: name }
            : { type: 'inventory', storeId, storeName: name, storeType: type }
        )
      }
    >
      <span className="truncate text-sm text-apxm-text">{name}</span>
      <CapacityBar label={STORE_LABELS[type]} fill={fill} />
    </button>
  );
}
