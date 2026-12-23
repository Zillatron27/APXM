import { useState } from 'react';
import { listStoreContents, type ContentsSort, type StoreContentsLine } from '../../core/store-contents';
import type { StoreFill } from '../../core/storage-fill';
import { groupByPlace, type InventoryRow } from '../../core/inventories';
import { useGameState } from '../../stores/gameState';
import { useStorageStore } from '../../stores/entities/storage';
import { LoadCargoPicker } from '../fleet/LoadCargoPicker';
import type { ShipDetail } from '../views/hooks';
import { isConsumable } from '../../lib/material-lookup';
import { btnSegment, FilterBar, MaterialTile } from '../shared';
import { STORE_LABELS } from './StoreBarButton';
import { MoveButton, MovePicker } from './StoreMove';
import { StorageAge } from './StorageAge';
import { StoreShips } from './StoreShips';
import { useInventories } from './useInventories';

interface FillWarning {
  text: string;
  color: string;
}

type ContentsFilter = 'all' | 'consumables';

const FILTER_MATCHES: Record<ContentsFilter, (line: StoreContentsLine) => boolean> = {
  all: () => true,
  consumables: ({ material }) => material !== null && isConsumable(material.ticker),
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
  const [loadingShip, setLoadingShip] = useState<ShipDetail | null>(null);
  const [moving, setMoving] = useState(false);
  const [sort, setSort] = useState<ContentsSort>('name');
  const [filter, setFilter] = useState<ContentsFilter>('all');

  if (!store) return <p className="text-sm text-apxm-muted">Inventory data unavailable.</p>;

  // Same sub-mode the ship sheet uses, so Back returns here.
  if (loadingShip) {
    return (
      <LoadCargoPicker
        shipId={loadingShip.id}
        heading={`Loading ${loadingShip.name}`}
        initialFilter={store.type === 'STORE' ? 'inv' : 'war'}
        onClose={() => setLoadingShip(null)}
      />
    );
  }

  const isWarehouse = storeId === place?.warehouse?.storeId;
  const move = place?.warehouse && {
    source: isWarehouse ? place.warehouse : place.main,
    target: isWarehouse ? place.main : place.warehouse,
  };
  if (moving && move) return <MovePicker {...move} onClose={() => setMoving(false)} />;

  const lines = listStoreContents(store, sort);
  const visible = lines.filter(FILTER_MATCHES[filter]);
  const warning = fill && fillWarning(fill);

  return (
    // Fills the sheet, so the move button stays put however long the list is.
    <div className="flex min-h-full flex-col">
      <div className="flex-1">
        {/* Pinned on all but very short screens, so scrolling a long list and
            then filtering it can't move the controls either. */}
        <div className="-mx-4 -mt-4 bg-apxm-bg px-4 pt-4 [@media(min-height:560px)]:sticky [@media(min-height:560px)]:-top-4 [@media(min-height:560px)]:z-10">
          {place?.warehouse && (
            <StoreSwitch stores={[place.main, place.warehouse]} activeStoreId={storeId} />
          )}
          <StorageAge />
          <div className="space-y-1.5">
            <LoadBar
              label="Weight"
              load={store.weightLoad}
              capacity={store.weightCapacity}
              unit="t"
              warning={fill?.unit === 't' ? warning : undefined}
            />
            <LoadBar
              label="Volume"
              load={store.volumeLoad}
              capacity={store.volumeCapacity}
              unit="m³"
              warning={fill?.unit === 'm³' ? warning : undefined}
            />
          </div>
          <StoreShips
            storeId={storeId}
            canLoad={lines.some((line) => line.material && !line.isShipment)}
            onLoad={setLoadingShip}
          />
          {/* What to show on the left, what order on the right. */}
          <div className="flex justify-between pt-4">
            <FilterBar<ContentsFilter>
              options={[
                { id: 'all', label: 'ALL' },
                { id: 'consumables', label: 'CONS' },
              ]}
              activeFilters={new Set([filter])}
              onChange={setFilter}
            />
            <FilterBar<'amount' | 'name' | 'category'>
              options={[
                { id: 'amount', label: `AMOUNT ${sort === 'least' ? '▲' : '▼'}` },
                { id: 'name', label: 'A–Z' },
                { id: 'category', label: 'CAT' },
              ]}
              activeFilters={new Set([sort === 'most' || sort === 'least' ? 'amount' : sort])}
              onChange={(id) => setSort(id !== 'amount' ? id : sort === 'most' ? 'least' : 'most')}
            />
          </div>
        </div>

        {visible.length === 0 ? (
          <p className="py-4 text-center text-sm text-apxm-muted">
            {lines.length === 0 ? 'Empty' : 'No materials match the selected filter'}
          </p>
        ) : (
          <table className="w-full table-fixed text-right font-mono text-xs tabular-nums text-apxm-text">
            <thead className="text-[10px] text-apxm-text/70">
              <tr>
                <th scope="col" className="w-[34%] pb-1 text-left font-normal uppercase">Material</th>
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
        )}
      </div>
      {move && <MoveButton {...move} onOpen={() => setMoving(true)} />}
    </div>
  );
}

function fillWarning({ isFull, fullInDays }: StoreFill): FillWarning | undefined {
  if (isFull) return { text: 'FULL', color: 'text-status-critical' };
  if (fullInDays === null) return undefined;
  return {
    text: `FULL IN ${fullInDays < 1 ? '<1' : Math.floor(fullInDays)}D`,
    color: 'text-status-warning',
  };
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

interface LoadBarProps {
  label: string;
  load: number;
  capacity: number;
  unit: string;
  warning?: FillWarning;
}

function LoadBar({ label, load, capacity, unit, warning }: LoadBarProps) {
  const percent = capacity > 0 ? Math.min((load / capacity) * 100, 100) : 0;
  return (
    <div className="font-mono text-xs">
      <div className="mb-1 flex justify-between">
        <span className="text-apxm-text/70">
          {label}
          {warning && <span className={`ml-2 ${warning.color}`}>{warning.text}</span>}
        </span>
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
