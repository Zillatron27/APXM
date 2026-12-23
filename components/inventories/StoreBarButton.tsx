import type { InventoryType } from '../../core/inventories';
import type { StoreFill } from '../../core/storage-fill';
import { CapacityBar } from '../shared';
import { useGameState } from '../../stores/gameState';

/** Bar labels. A base's own store is INV, as on the Base tab. */
export const STORE_LABELS: Record<InventoryType, string> = {
  CX: 'CX',
  BS: 'INV',
  WAR: 'WAR',
  SHP: 'SHP',
};

interface StoreBarButtonProps {
  storeId: string;
  storeName: string;
  storeType: InventoryType;
  fill: StoreFill;
}

/** A store's fill bar that opens its contents. */
export function StoreBarButton({ storeId, storeName, storeType, fill }: StoreBarButtonProps) {
  const setDetailView = useGameState((s) => s.setDetailView);
  return (
    <button
      type="button"
      className="min-h-touch min-w-0 text-left hover:brightness-125 active:brightness-125"
      onClick={() => setDetailView({ type: 'inventory', storeId, storeName, storeType })}
    >
      <CapacityBar label={STORE_LABELS[storeType]} fill={fill} />
    </button>
  );
}
