import { useState } from 'react';
import { listStoreContents, type ContentsSort, type StoreContentsLine } from '../../core/store-contents';
import { useStorageStore } from '../../stores/entities/storage';
import { MaterialTile } from '../shared';
import { StorageAge } from './StorageAge';
import { useInventories } from './useInventories';

const SORTS: { id: ContentsSort; label: string }[] = [
  { id: 'type', label: 'Type' },
  { id: 'amount', label: 'Amount' },
  { id: 'name', label: 'A–Z' },
];

/** Up to two decimals, never rounded up. The nudge absorbs float error (0.29 * 100). */
function formatLoad(value: number): string {
  return (Math.floor(value * 100 + 1e-6) / 100).toLocaleString(undefined, {
    maximumFractionDigits: 2,
  });
}

/** Contents sheet for a base, warehouse or exchange store: room used, then materials. */
export function InventoryDetailView({ storeId }: { storeId: string }) {
  const store = useStorageStore((s) => s.entities.get(storeId));
  const fill = useInventories().find((row) => row.storeId === storeId)?.fill;
  const [sort, setSort] = useState<ContentsSort>('type');

  if (!store) return <p className="text-sm text-apxm-muted">Inventory data unavailable.</p>;

  const lines = listStoreContents(store, sort);
  const fullInDays = fill?.fullInDays ?? null;

  return (
    <div>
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
          <div className="mt-2 flex gap-4" role="group" aria-label="Sort by">
            {SORTS.map(({ id, label }) => (
              <button
                key={id}
                type="button"
                onClick={() => setSort(id)}
                aria-pressed={sort === id}
                className="min-h-touch min-w-touch text-left font-mono text-xs uppercase"
              >
                <span
                  className={`pb-1 ${
                    sort === id
                      ? 'text-prun-yellow border-b border-prun-yellow'
                      : 'text-apxm-text/70 hover:text-apxm-text'
                  }`}
                >
                  {label}
                </span>
              </button>
            ))}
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
              {lines.map((line) => (
                <ContentsRow key={line.id} line={line} />
              ))}
            </tbody>
          </table>
        </>
      )}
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
