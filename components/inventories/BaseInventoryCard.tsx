import type { InventoryRow } from '../../core/inventories';
import { useGameState } from '../../stores/gameState';
import { StoreBarButton } from './StoreBarButton';

interface BaseInventoryCardProps {
  base: InventoryRow;
  /** The warehouse on the base's planet, if there is one. */
  warehouse?: InventoryRow;
}

/** A base with its INV and WAR bars laid out as on the Base tab. The name opens INV. */
export function BaseInventoryCard({ base, warehouse }: BaseInventoryCardProps) {
  const setDetailView = useGameState((s) => s.setDetailView);
  const { storeId, name, type } = base;

  return (
    <div className="border border-apxm-accent bg-apxm-surface">
      <button
        type="button"
        className="block w-full min-h-touch truncate px-3 text-left text-sm text-apxm-text hover:bg-apxm-accent/30 active:bg-apxm-accent/50"
        onClick={() =>
          setDetailView({ type: 'inventory', storeId, storeName: name, storeType: type })
        }
      >
        {name}
      </button>
      {/* Pulled up over the space below the name, to keep the card short. */}
      <div className="relative -mt-3 grid grid-cols-2 gap-4 px-3">
        {[base, warehouse].map(
          (store) =>
            store && (
              <StoreBarButton
                key={store.storeId}
                storeId={store.storeId}
                storeName={store.name}
                storeType={store.type}
                fill={store.fill}
              />
            )
        )}
      </div>
    </div>
  );
}
