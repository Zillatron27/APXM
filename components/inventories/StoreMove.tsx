import { useMemo } from 'react';
import type { InventoryRow } from '../../core/inventories';
import { listMovableMaterials, type LoadableList } from '../../core/load-cargo';
import { runStoreMove } from '../../lib/ship-actions';
import { useStorageStore } from '../../stores/entities/storage';
import { useWarehouseStore } from '../../stores/warehouses';
import { useMaterialsStore } from '../../stores/reference';
import { btnSecondary } from '../shared';
import { TransferPicker } from '../shared/TransferPicker';
import { STORE_LABELS } from './StoreBarButton';

interface StoreMoveProps {
  source: InventoryRow;
  target: InventoryRow;
}

function useMovableMaterials({ source, target }: StoreMoveProps): LoadableList {
  const stores = useStorageStore((s) => s.entities);
  const warehouses = useWarehouseStore((s) => s.warehouses);
  const materialsUpdated = useMaterialsStore((s) => s.lastUpdated);
  return useMemo(
    () =>
      listMovableMaterials(source.storeId, target.storeId, [...stores.values()], (ticker) =>
        useMaterialsStore.getState().getById(ticker)
      ),
    // The listing also reads where warehouses are and material sizes.
    [source.storeId, target.storeId, stores, warehouses, materialsUpdated]
  );
}

function reasonText(list: LoadableList, target: string): string {
  if (list.available) return '';
  switch (list.reason) {
    case 'hold-full':
      return `${target} is full`;
    case 'nothing-loadable':
      return 'Nothing to move';
    case 'no-reference-data':
      return 'Material data loading';
    case 'no-hold':
      return `${target} data unavailable`;
  }
}

/** Opens the move picker. When there is nothing to move, it says why instead. */
export function MoveButton({ source, target, onOpen }: StoreMoveProps & { onOpen: () => void }) {
  const list = useMovableMaterials({ source, target });
  const targetLabel = STORE_LABELS[target.type];
  return (
    <div className="sticky -bottom-4 z-10 -mx-4 -mb-4 mt-3 border-t border-apxm-surface bg-apxm-bg px-4 py-3">
      <button
        type="button"
        className={`${btnSecondary} w-full min-h-touch px-4 py-2 disabled:opacity-50 disabled:shadow-none disabled:cursor-not-allowed`}
        disabled={!list.available}
        onClick={onOpen}
      >
        {list.available ? `Move to ${targetLabel}` : reasonText(list, targetLabel)}
      </button>
    </div>
  );
}

/** Load Cargo's picker, moving stock between a base and its warehouse. */
export function MovePicker({ source, target, onClose }: StoreMoveProps & { onClose: () => void }) {
  const list = useMovableMaterials({ source, target });
  const targetLabel = STORE_LABELS[target.type];
  return (
    <TransferPicker
      list={list}
      unavailableText={reasonText(list, targetLabel)}
      filters={['all', 'consumables']}
      heading={`Moving ${STORE_LABELS[source.type]} to ${targetLabel}`}
      verb={{ present: 'Move', past: 'Moved' }}
      onCommit={(picks) => runStoreMove(source.storeId, target.storeId, picks)}
      onClose={onClose}
    />
  );
}
