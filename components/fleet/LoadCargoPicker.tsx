import { useMemo, useState } from 'react';
import { FilterBar, MaterialTile, ProgressBar } from '../shared';
import { btnPrimary, btnSecondary } from '../shared/button';
import { runShipLoadCargo } from '../../lib/ship-actions';
import { useLoadableMaterials, LOADABLE_REASON_TEXT } from './useLoadableMaterials';
import { useMaterialsStore } from '../../stores/reference';
import { isConsumable } from '../../lib/material-lookup';
import { compareByCategory } from '../../lib/material-sort';
import type { LoadableMaterial, LoadPick } from '../../core/load-cargo';

export type CargoFilter = 'all' | 'inv' | 'war' | 'consumables';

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

interface LoadCargoPickerProps {
  shipId: string;
  /** Filter to start on; all stock by default. */
  initialFilter?: CargoFilter;
  /** Names the ship when the sheet's own title does not. */
  heading?: string;
  /** Back to the sheet's own body (the picker is a sub-mode of the sheet). */
  onClose: () => void;
}

/**
 * Load-cargo picker: every material available at the ship's location, one row
 * per store holding it, with an amount input + MAX per row, a live capacity
 * header, and one LOAD tap that commits the whole batch (drives one transfer wizard per material, grouped
 * by source buffer). Amount rules mirror the engine: per-row cap is the
 * material's own fit; the combined batch must also fit — the footer shows the
 * remaining hold space as amounts change and LOAD gates on it.
 */
export function LoadCargoPicker({
  shipId,
  initialFilter = 'all',
  heading,
  onClose,
}: LoadCargoPickerProps) {
  const list = useLoadableMaterials(shipId);
  const [filter, setFilter] = useState<CargoFilter>(initialFilter);
  const [sort, setSort] = useState<'name' | 'category'>('name');
  const [picks, setPicks] = useState<Record<string, LoadPick>>({});
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadedReport, setLoadedReport] = useState<string | null>(null);

  const amountOf = (row: LoadableMaterial) => picks[rowKey(row)]?.amount ?? 0;

  const totals = useMemo(() => {
    if (!list.available) return { weight: 0, volume: 0, any: false };
    let weight = 0;
    let volume = 0;
    let any = false;
    for (const m of list.materials) {
      const amount = picks[rowKey(m)]?.amount ?? 0;
      if (amount <= 0) continue;
      const mat = useMaterialsStore.getState().getById(m.ticker);
      if (!mat) continue;
      any = true;
      weight += amount * mat.weight;
      volume += amount * mat.volume;
    }
    return { weight, volume, any };
  }, [list, picks]);

  if (!list.available) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-apxm-muted">{LOADABLE_REASON_TEXT[list.reason] ?? list.reason}</p>
        <button type="button" className={`${btnSecondary} w-full min-h-touch px-4 py-2`} onClick={onClose}>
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

  const handleLoad = async () => {
    if (running || !totals.any || overCapacity) return;
    setRunning(true);
    setError(null);
    setLoadedReport(null);
    const result = await runShipLoadCargo(shipId, Object.values(picks));
    setRunning(false);
    if (result.ok) {
      setPicks({});
      setLoadedReport(`Loaded ${result.loaded.join(', ')}`);
      return;
    }
    setError(
      result.loaded.length > 0
        ? `Loaded ${result.loaded.join(', ')} — then failed: ${result.error}`
        : result.error
    );
  };

  // Dynamic per-row cap: the row's own fit, shrunk by the space the REST of
  // the selection already claims. Every control clamps to this, so the
  // selection can never exceed the hold — no warning state to undo.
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
    <div className="space-y-3">
      {/* Capacity header, pinned while the list scrolls: selection vs the
          hold's free space, same bar idiom as the ship card. -m/p-4 counters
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
          options={[
            { id: 'all', label: 'ALL' },
            { id: 'inv', label: 'INV' },
            { id: 'war', label: 'WAR' },
            { id: 'consumables', label: 'CONS' },
          ]}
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
          Nothing to load under this filter
        </p>
      )}
      <div className="space-y-1">
        {visible.map((m) => {
          const chips = quickAmounts(m.maxUnits);
          const cap = effectiveCap(m);
          const atCap = amountOf(m) >= cap;
          return (
            <div key={rowKey(m)} className="flex items-center gap-2">
              {/* Tile + stock stacked, same idiom as the hold preview */}
              <div className="flex w-12 shrink-0 flex-col items-center">
                <MaterialTile ticker={m.ticker} size="sm" />
                <span className="text-[10px] font-mono text-apxm-text/70 tabular-nums">
                  {m.stock.toLocaleString()}
                </span>
              </div>
              <span className="flex-1 text-center font-mono text-xs text-apxm-text/70">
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

      {/* Action footer, pinned opposite the capacity header so LOAD is
          always in view while amounts are being set. */}
      <div className="sticky -bottom-4 z-10 -mx-4 -mb-4 space-y-2 border-t border-apxm-surface bg-apxm-bg px-4 py-3">
        <div className="flex gap-2">
          <button type="button" className={`${btnSecondary} min-h-touch px-4 py-2`} onClick={onClose} disabled={running}>
            Back
          </button>
          <button
            type="button"
            className={`${btnPrimary} flex-1 min-h-touch px-4 py-2 disabled:opacity-30 disabled:shadow-none disabled:cursor-not-allowed`}
            disabled={running || !totals.any || overCapacity}
            onClick={handleLoad}
          >
            Load selected
          </button>
        </div>
        {running && (
          <p className="text-xs text-apxm-muted animate-pulse">Working in APEX buffer...</p>
        )}
        {loadedReport && <p className="text-xs text-apxm-text/70">{loadedReport}</p>}
        {error && <p className="text-xs text-status-critical">{error}</p>}
      </div>
    </div>
  );
}
