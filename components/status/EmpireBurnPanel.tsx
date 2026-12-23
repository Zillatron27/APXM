import { useMemo, useState, type ReactNode } from 'react';
import { FilterBar, Panel, type FilterOption } from '../shared';
import { EmpireBurnList } from '../burn/EmpireBurnList';
import { useEmpireBurn, type BurnFilter } from '../views/hooks';
import { compareByCategory } from '../../lib/material-sort';
import type { BurnRate } from '../../core/burn';
import { usePanelCollapse } from './usePanelCollapse';

// The Status-tab rollup shows the whole empire, unfiltered.
const ALL_FILTER: ReadonlySet<BurnFilter> = new Set(['all']);

type SortMode = 'category' | 'status' | 'az' | 'za';

const SORT_MODES: FilterOption<SortMode>[] = [
  { id: 'category', label: 'CAT' },
  { id: 'status', label: 'STATUS' },
  { id: 'az', label: 'A–Z' },
  { id: 'za', label: 'Z–A' },
];

/**
 * Re-sorts the (already active-filtered) empire rows. 'status' keeps the hook's
 * order (consuming-first by days remaining); 'category' groups by material
 * category; A–Z / Z–A are by ticker.
 */
function sortRows(rows: BurnRate[], mode: SortMode): BurnRate[] {
  switch (mode) {
    case 'status':
      return rows;
    case 'az':
      return [...rows].sort((a, b) => a.materialTicker.localeCompare(b.materialTicker));
    case 'za':
      return [...rows].sort((a, b) => b.materialTicker.localeCompare(a.materialTicker));
    case 'category':
      return [...rows].sort((a, b) => compareByCategory(a.materialTicker, b.materialTicker));
  }
}

/**
 * Empire-wide burn rollup as a collapsible Status-tab panel. Starts
 * collapsed — a drill-when-needed overview, not a primary
 * glance — and is drag-reorderable like the other Status panels. A sort row
 * switches between by-category (default), by-status, and ticker A–Z / Z–A.
 * Migrated here from the BASE tab's SITES/EMPIRE toggle.
 */
export function EmpireBurnPanel({ handle }: { handle?: ReactNode }) {
  const collapse = usePanelCollapse('empire');
  const [sortMode, setSortMode] = useState<SortMode>('category');
  const empire = useEmpireBurn(ALL_FILTER);
  const rows = useMemo(() => sortRows(empire.rows, sortMode), [empire.rows, sortMode]);

  return (
    <Panel
      title="Empire"
      code="Burn"
      {...collapse}
      summary={`${empire.rows.length} mats`}
      handle={handle}
    >
      {empire.rows.length > 0 && (
        <FilterBar options={SORT_MODES} activeFilters={new Set([sortMode])} onChange={setSortMode} />
      )}
      <EmpireBurnList rows={rows} />
    </Panel>
  );
}
