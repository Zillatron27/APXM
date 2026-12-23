import { useState } from 'react';
import { listStoreContents, type ContentsSort, type StoreContentsLine } from '../../core/store-contents';
import { groupByPlace, type InventoryRow } from '../../core/inventories';
import { useGameState } from '../../stores/gameState';
import { useStorageStore } from '../../stores/entities/storage';
import { isConsumable } from '../../lib/material-lookup';
import { btnSegment, FilterBar, MaterialTile } from '../shared';
import { STORE_LABELS } from './StoreBarButton';
import { StorageAge } from './StorageAge';
import { useInventories } from './useInventories';

type ContentsFilter = 'all' | 'consumables' | 'other';

const FILTER_MATCHES: Record<ContentsFilter, (line: StoreContentsLine) => boolean> = {
  all: () => true,
  consumables: ({ material }) => material !== null && isConsumable(material.ticker),
  other: ({ material }) => material === null || !isConsumable(material.ticker),
};

/** Up to two decimals, never rounded up. The nudge absorbs float error (0.29 * 100). */
function formatLoad(value: number): string {
  return (Math.floor(value * 100 + 1e-6) / 100).toLocaleString(undefined, {
    maximumFractionDigits: 2,
  });
}

/** Contents sheet for a base, warehouse or exchange store: room used, then materials. */
export function InventoryDetailView({ storeId }: { storeId: string }) {
  const store = useStorageStore((s) => s.entities.get(storeId));
  const rows = useInventories();
  const fill = rows.find((row) => row.storeId === storeId)?.fill;
  const place = groupByPlace(rows).find(
    ({ main, warehouse }) => main.storeId === storeId || warehouse?.storeId === storeId
  );
  const [sort, setSort] = useState<ContentsSort>('name');
  const [filter, setFilter] = useState<ContentsFilter>('all');

  if (!store) return <p className="text-sm text-apxm-muted">Inventory data unavailable.</p>;

  const lines = listStoreContents(store, sort);
  const visible = lines.filter(FILTER_MATCHES[filter]);
  const fullInDays = fill?.fullInDays ?? null;

  return (
    <div>
      {place?.warehouse && (
        <StoreSwitch stores={[place.main, place.warehouse]} activeStoreId={storeId} />
      )}
      <StorageAge />
      <div className="space-y-1.5">
        <LoadBar label="Weight" load={store.weightLoad} capacity={store.weightCapacity} unit="t" />
        <LoadBar label="Volume" load={store.volumeLoad} capacity={store.volumeCapacity} unit="m³" />
      </div>
      {fill?.isFull && <p className="mt-2 font-mono text-xs text-status-critical">FULL</p>}
      {fullInDays !== null && (
        <p className="mt-2 font-mono text-xs text-status-warning">
          FULL IN {fullInDays < 1 ? '<1' : Math.floor(fullInDays)}D
        </p>
      )}

      {lines.length === 0 ? (
        <p className="py-4 text-center text-sm text-apxm-muted">Empty</p>
      ) : (
        <>
          {/* What to show on the left, what order on the right. */}
          <div className="mt-4 flex justify-between">
            <FilterBar<ContentsFilter>
              options={[
                { id: 'all', label: 'ALL' },
                { id: 'consumables', label: 'CONS' },
                { id: 'other', label: 'OTHER' },
              ]}
              activeFilters={new Set([filter])}
              onChange={setFilter}
            />
            <FilterBar<'amount' | 'name'>
              options={[
                { id: 'amount', label: `AMOUNT ${sort === 'least' ? '▲' : '▼'}` },
                { id: 'name', label: 'A–Z' },
              ]}
              activeFilters={new Set([sort === 'name' ? 'name' : 'amount'])}
              onChange={(id) => setSort(id === 'name' ? 'name' : sort === 'most' ? 'least' : 'most')}
            />
          </div>
          <table className="w-full text-right font-mono text-xs tabular-nums text-apxm-text">
            <thead className="text-[10px] text-apxm-text/70">
              <tr>
                <th scope="col" className="pb-1 text-left font-normal uppercase">Material</th>
                <th scope="col" className="pb-1 font-normal uppercase">Amount</th>
                <th scope="col" className="pb-1 font-normal">t</th>
                <th scope="col" className="pb-1 font-normal">m³</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((line) => (
                <ContentsRow key={line.id} line={line} />
              ))}
            </tbody>
          </table>
          {visible.length === 0 && (
            <p className="py-4 text-center text-sm text-apxm-muted">
              No materials match the selected filter
            </p>
          )}
        </>
      )}
    </div>
  );
}

/** Flips the sheet between a base's own store and its warehouse. */
function StoreSwitch({ stores, activeStoreId }: { stores: InventoryRow[]; activeStoreId: string }) {
  const setDetailView = useGameState((s) => s.setDetailView);
  return (
    <div className="mb-4 flex gap-2">
      {stores.map(({ storeId, name, type }) => (
        <button
          key={storeId}
          type="button"
          aria-pressed={storeId === activeStoreId}
          className={`flex-1 min-h-touch ${btnSegment(storeId === activeStoreId)}`}
          onClick={() =>
            setDetailView({ type: 'inventory', storeId, storeName: name, storeType: type })
          }
        >
          {STORE_LABELS[type]}
        </button>
      ))}
    </div>
  );
}

function LoadBar({ label, load, capacity, unit }: { label: string; load: number; capacity: number; unit: string }) {
  const percent = capacity > 0 ? Math.min((load / capacity) * 100, 100) : 0;
  return (
    <div className="font-mono text-xs">
      <div className="mb-1 flex justify-between">
        <span className="text-apxm-text/70">{label}</span>
        <span className="tabular-nums text-apxm-text">
          {formatLoad(load)} / {formatLoad(capacity)} {unit}
        </span>
      </div>
      <div className="h-2 overflow-hidden rounded-sm bg-apxm-surface">
        <div className="h-full bg-bar-cargo" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}

function ContentsRow({ line: { material, isShipment, weight, volume } }: { line: StoreContentsLine }) {
  return (
    <tr className="border-t border-apxm-surface">
      <td className="py-1 text-left">
        {material && <MaterialTile ticker={material.ticker} size="sm" />}
        {isShipment && <span className={material ? 'ml-2 text-apxm-text/70' : ''}>Shipment</span>}
        {!material && !isShipment && 'Unknown item'}
      </td>
      <td>{material ? material.amount.toLocaleString() : '—'}</td>
      <td className="text-apxm-text/70">{formatLoad(weight)}</td>
      <td className="text-apxm-text/70">{formatLoad(volume)}</td>
    </tr>
  );
}
