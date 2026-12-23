import { useMemo, useState } from 'react';
import { FilterBar } from './FilterBar';
import { MaterialTile } from './MaterialTile';
import { ProgressBar } from './ProgressBar';
import { btnPrimary, btnSecondary } from './button';
import { useMaterialsStore } from '../../stores/reference';
import { isConsumable } from '../../lib/material-lookup';
import { compareByCategory } from '../../lib/material-sort';
import type { TransferBatchResult } from '../../lib/ship-actions';
import type { LoadableList, LoadableMaterial, LoadPick } from '../../core/load-cargo';

export type CargoFilter = 'all' | 'inv' | 'war' | 'consumables';

const FILTER_LABELS: Record<CargoFilter, string> = {
  all: 'ALL',
  inv: 'INV',
  war: 'WAR',
  consumables: 'CONS',
};

const FILTER_MATCHES: Record<CargoFilter, (row: LoadableMaterial) => boolean> = {
  all: () => true,
  inv: (row) => row.source === 'INV',
  war: (row) => row.source === 'WAR',
  consumables: (row) => isConsumable(row.ticker),
};

/** Quick-add denominations, scaled to the row's cap like the desktop drop
 *  dialog: the two largest powers of ten that fit, e.g. cap 5110 → +100/+1000,
 *  cap 186 → +10/+100. Taps are additive (repeated drops), clamped to cap. */
function quickAmounts(maxUnits: number): number[] {
  const fitting = [1, 10, 100, 1000].filter((n) => n < maxUnits);
  return fitting.slice(-2);
}

/** One row per material per store: the same ticker can be in both. */
const rowKey = (row: { ticker: string; sourceStoreId: string }) =>
  `${row.sourceStoreId}:${row.ticker}`;

interface TransferPickerProps {
  list: LoadableList;
  /** Shown instead of the list when nothing can be transferred. */
  unavailableText: string;
  filters: CargoFilter[];
  /** Filter to start on; all stock by default. */
  initialFilter?: CargoFilter;
  /** What is being transferred where, when the sheet's own title does not say. */
  heading?: string;
  verb: { present: 'Load' | 'Move'; past: 'Loaded' | 'Moved' };
  onCommit: (picks: LoadPick[]) => Promise<TransferBatchResult>;
  /** Back to the sheet's own body (the picker is a sub-mode of the sheet). */
  onClose: () => void;
}

/**
 * Picks materials and amounts to transfer into one store: a row per material
 * per store holding it, with an amount input + MAX, a live capacity header, and
 * one tap that commits the whole batch. Each row is capped to what still fits,
 * so the selection can never exceed the target store.
 */
export function TransferPicker({
  list,
  unavailableText,
  filters,
  initialFilter = 'all',
  heading,
  verb,
  onCommit,
  onClose,
}: TransferPickerProps) {
  const [filter, setFilter] = useState<CargoFilter>(initialFilter);
  const [sort, setSort] = useState<'name' | 'category'>('name');
  const [picks, setPicks] = useState<Record<string, LoadPick>>({});
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [report, setReport] = useState<string | null>(null);

  const amountOf = (row: LoadableMaterial) => picks[rowKey(row)]?.amount ?? 0;

  const totals = useMemo(() => {
    if (!list.available) return { weight: 0, volume: 0, count: 0 };
    let weight = 0;
    let volume = 0;
    let count = 0;
    for (const m of list.materials) {
      const amount = picks[rowKey(m)]?.amount ?? 0;
      if (amount <= 0) continue;
      const mat = useMaterialsStore.getState().getById(m.ticker);
      if (!mat) continue;
      count += 1;
      weight += amount * mat.weight;
      volume += amount * mat.volume;
    }
    return { weight, volume, count };
  }, [list, picks]);

  // Also shown once nothing is left to transfer, or the result would vanish
  // with the list whenever a batch empties the source or fills the target.
  const status = (
    <>
      {running && (
        <p className="text-xs text-apxm-muted animate-pulse">Working in APEX buffer...</p>
      )}
      {report && <p className="text-xs text-apxm-text/70">{report}</p>}
      {error && <p className="text-xs text-status-critical">{error}</p>}
    </>
  );

  if (!list.available) {
    return (
      <div className="space-y-3">
        {status}
        <p className="text-sm text-apxm-muted">{unavailableText}</p>
        <button type="button" className={`${btnSecondary} w-full min-h-touch px-4 py-2 disabled:opacity-30`} onClick={onClose} disabled={running}>
          Back
        </button>
      </div>
    );
  }

  const overCapacity = totals.weight > list.freeWeight || totals.volume > list.freeVolume;

  const setPick = (row: LoadableMaterial, amount: number) =>
    setPicks((prev) => ({
      ...prev,
      [rowKey(row)]: { ticker: row.ticker, sourceStoreId: row.sourceStoreId, amount },
    }));

  const setAmount = (row: LoadableMaterial, raw: string, maxUnits: number) => {
    const n = Math.floor(Number(raw));
    // NaN (empty/garbage input) is handled at the boundary: treated as 0.
    const clamped = Number.isFinite(n) ? Math.max(0, Math.min(n, maxUnits)) : 0;
    setPick(row, clamped);
  };

  const handleCommit = async () => {
    if (running || totals.count === 0 || overCapacity) return;
    setRunning(true);
    setError(null);
    setReport(null);
    const result = await onCommit(Object.values(picks));
    setRunning(false);
    if (result.ok) {
      setPicks({});
      setReport(`${verb.past} ${result.transferred.join(', ')}`);
      return;
    }
    setError(
      result.transferred.length > 0
        ? `${verb.past} ${result.transferred.join(', ')} — then failed: ${result.error}`
        : result.error
    );
  };

  // Dynamic per-row cap: the row's own fit, shrunk by the space the REST of
  // the selection already claims. Every control clamps to this, so the
  // selection can never exceed the space — no warning state to undo.
  const effectiveCap = (row: LoadableMaterial): number => {
    const mat = useMaterialsStore.getState().getById(row.ticker);
    if (!mat) return row.maxUnits;
    const current = amountOf(row);
    // Space left with this row's own contribution excluded.
    const remWeight = list.freeWeight - totals.weight + current * mat.weight;
    const remVolume = list.freeVolume - totals.volume + current * mat.volume;
    const fits = Math.floor(
      Math.min(
        mat.weight > 0 ? remWeight / mat.weight : Infinity,
        mat.volume > 0 ? remVolume / mat.volume : Infinity
      )
    );
    return Math.max(0, Math.min(row.maxUnits, fits));
  };

  // Already listed A–Z.
  const visible = list.materials.filter(FILTER_MATCHES[filter]);
  if (sort === 'category') visible.sort((a, b) => compareByCategory(a.ticker, b.ticker));
  // Rows for one material look the same, so say where each is from. Another
  // ship's stock has no filter of its own, so it always says so.
  const needsSourceTag = (row: LoadableMaterial) =>
    row.source === 'SHIP' || visible.filter((m) => m.ticker === row.ticker).length > 1;

  return (
    // Fills the sheet, so the footer stays put however long the list is.
    <div className="flex min-h-full flex-col">
      <div className="flex-1 space-y-3">
        {/* Capacity header, pinned while the list scrolls: selection vs the
            target's free space, same bar idiom as the ship card. -m/p-4 counters
            the sheet's padding so the pinned strip spans edge to edge. */}
        <div className="sticky -top-4 z-10 -mx-4 space-y-1 border-b border-apxm-surface bg-apxm-bg px-4 pb-2 pt-4 -mt-4">
          {heading && <p className="pb-1 text-sm text-apxm-text">{heading}</p>}
          <ProgressBar label="Weight" current={totals.weight} max={list.freeWeight} color="cargo" unit="t" />
          <ProgressBar label="Vol" current={totals.volume} max={list.freeVolume} color="cargo" unit="m³" />
        </div>
        {/* What to show on the left, what order on the right. No counts: they
            would not fit beside the sorts on a narrow phone. The bars drop
            their own margin, as this column already spaces its rows. */}
        <div className="flex justify-between [&>*]:mb-0">
          <FilterBar<CargoFilter>
            options={filters.map((id) => ({ id, label: FILTER_LABELS[id] }))}
            activeFilters={new Set([filter])}
            onChange={setFilter}
          />
          <FilterBar<'name' | 'category'>
            options={[
              { id: 'name', label: 'A–Z' },
              { id: 'category', label: 'CAT' },
            ]}
            activeFilters={new Set([sort])}
            onChange={setSort}
          />
        </div>
        {visible.length === 0 && (
          <p className="py-4 text-center text-sm text-apxm-muted">
            Nothing to {verb.present.toLowerCase()} under this filter
          </p>
        )}
        <div className="space-y-1">
          {visible.map((m) => {
            const chips = quickAmounts(m.maxUnits);
            const cap = effectiveCap(m);
            const atCap = amountOf(m) >= cap;
            return (
              <div key={rowKey(m)} className="flex items-center gap-1">
                {/* Tile + stock stacked, same idiom as the hold preview */}
                <div className="flex w-12 shrink-0 flex-col items-center">
                  <MaterialTile ticker={m.ticker} size="sm" />
                  <span className="text-[10px] font-mono text-apxm-text/70 tabular-nums">
                    {m.stock.toLocaleString()}
                  </span>
                </div>
                <span className="flex-1 text-center font-mono text-[10px] text-apxm-text/70">
                  {needsSourceTag(m) && m.source}
                </span>
                {/* Fixed 4-column control grid so every row's buttons align;
                    rows with fewer chips leave leading cells empty. */}
                <div className="grid w-52 shrink-0 grid-cols-4 gap-1">
                  {Array.from({ length: 2 - chips.length }, (_, i) => (
                    <span key={`pad-${i}`} aria-hidden />
                  ))}
                  {chips.map((n) => (
                    <button
                      key={n}
                      type="button"
                      className={`${btnSecondary} min-h-touch px-1 text-xs tabular-nums disabled:opacity-30 disabled:shadow-none`}
                      disabled={atCap}
                      onClick={() => setPick(m, Math.min(amountOf(m) + n, cap))}
                    >
                      +{n}
                    </button>
                  ))}
                  <button
                    type="button"
                    className={`${btnSecondary} min-h-touch px-1 text-xs disabled:opacity-30 disabled:shadow-none`}
                    disabled={atCap}
                    onClick={() => setPick(m, cap)}
                  >
                    MAX
                  </button>
                  <input
                    type="number"
                    inputMode="numeric"
                    min={0}
                    max={cap}
                    value={amountOf(m) || ''}
                    placeholder="0"
                    onChange={(e) => setAmount(m, e.target.value, cap)}
                    className="min-h-touch w-full bg-transparent border border-apxm-accent px-1 font-mono tabular-nums text-right text-apxm-text"
                    aria-label={`${m.ticker} amount from ${m.source}`}
                  />
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Action footer, pinned opposite the capacity header so the commit is
          always in view while amounts are being set. */}
      <div className="sticky -bottom-4 z-10 -mx-4 -mb-4 mt-3 space-y-2 border-t border-apxm-surface bg-apxm-bg px-4 py-3">
        <div className="flex gap-2">
          <button type="button" className={`${btnSecondary} min-h-touch px-4 py-2`} onClick={onClose} disabled={running}>
            Back
          </button>
          <button
            type="button"
            className={`${btnPrimary} flex-1 min-h-touch px-4 py-2 disabled:opacity-30 disabled:shadow-none disabled:cursor-not-allowed`}
            disabled={running || totals.count === 0 || overCapacity}
            onClick={handleCommit}
          >
            {/* The count includes rows the current filter hides. */}
            {verb.present} {totals.count > 0 && `${totals.count} `}selected
          </button>
        </div>
        {status}
      </div>
    </div>
  );
}
