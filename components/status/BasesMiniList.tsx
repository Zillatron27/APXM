import { useMemo, type ReactNode } from 'react';
import {
  useSiteBurns,
  sortByUrgency,
  useRepairStatus,
  useProdStatuses,
  RepairAgeBadge,
  ProdStatusBadge,
} from '../burn';
import { Panel, TimeBadge } from '../shared';
import { useGameState } from '../../stores/gameState';
import { useConnectionStore } from '../../stores/connection';
import { useSitesStore } from '../../stores/entities/sites';
import { useWorkforceStore } from '../../stores/entities/workforce';
import { useProductionStore } from '../../stores/entities/production';
import { useStorageStore } from '../../stores/entities/storage';
import { usePanelCollapse } from './usePanelCollapse';

export function BasesMiniList({ handle }: { handle?: ReactNode }) {
  const collapse = usePanelCollapse('bases');
  const { setActiveTab, setDetailView } = useGameState();
  const siteBurns = useSiteBurns();
  const repairStatuses = useRepairStatus();
  const prodStatuses = useProdStatuses();

  const repairBySite = useMemo(
    () => new Map(repairStatuses.map((r) => [r.siteId, r])),
    [repairStatuses]
  );

  const apexUnresponsive = useConnectionStore((s) => s.apexUnresponsive);
  const sitesFetched = useSitesStore((s) => s.fetched);
  const workforceFetched = useWorkforceStore((s) => s.fetched);
  const productionFetched = useProductionStore((s) => s.fetched);
  const storageFetched = useStorageStore((s) => s.fetched);

  const topBases = useMemo(() => {
    // Stopped production bubbles above burn urgency — it's the loudest alarm
    const sorted = [...sortByUrgency(siteBurns)].sort((a, b) => {
      const aStopped = prodStatuses.get(a.siteId)?.tier === 'stopped';
      const bStopped = prodStatuses.get(b.siteId)?.tier === 'stopped';
      if (aStopped !== bStopped) return aStopped ? -1 : 1;
      return 0; // stable: keep burn-urgency order within each group
    });
    return sorted.slice(0, 5);
  }, [siteBurns, prodStatuses]);

  // Determine loading state for empty-state message
  const emptyMessage = apexUnresponsive && !sitesFetched
    ? { text: 'APEX not responding', pulse: false }
    : !sitesFetched
      ? { text: 'Loading bases...', pulse: true }
      : !(workforceFetched && productionFetched && storageFetched)
        ? { text: 'Loading burn data...', pulse: true }
        : { text: 'No base data available', pulse: false };

  if (topBases.length === 0) {
    return (
      <Panel title="Bases" code="BS" onViewAll={() => setActiveTab('bases')} handle={handle} {...collapse}>
        <p className={`text-xs ${apexUnresponsive && !sitesFetched ? 'text-status-critical' : 'text-apxm-muted'} ${emptyMessage.pulse ? 'animate-pulse' : ''}`}>
          {emptyMessage.text}
        </p>
      </Panel>
    );
  }

  return (
    <Panel title="Bases" code="BS" onViewAll={() => setActiveTab('bases')} handle={handle} {...collapse}>
      {/* Three equal fixed columns keep the BURN/REPAIR/PROD chips a uniform
          width regardless of content (<1d vs 18/19 vs ✓), like material tiles. */}
      <div className="grid grid-cols-[minmax(0,1fr)_3.5rem_3.5rem_3.5rem] gap-x-2 gap-y-1 items-center">
        {/* Column headers */}
        <span />
        <span className="font-mono text-[10px] text-apxm-text/55 uppercase tracking-wide text-center">Burn</span>
        <span className="font-mono text-[10px] text-apxm-text/55 uppercase tracking-wide text-center">Repair</span>
        <span className="font-mono text-[10px] text-apxm-text/55 uppercase tracking-wide text-center">Prod</span>

        {topBases.map((site) => (
          <div key={site.siteId} className="contents">
            <span className="text-sm text-apxm-text truncate">{site.siteName}</span>
            {/* Each chip drills into its dimension's detail sheet. Chips are
                tappable only when there's something to show: an OK burn with no
                rates, or a site with no repairable buildings, render plain. */}
            {site.mostUrgent ? (
              <button
                onClick={() => setDetailView({ type: 'burn', siteId: site.siteId, siteName: site.siteName })}
                aria-label={`Burn detail for ${site.siteName}`}
                className="flex w-full items-center justify-center"
              >
                <TimeBadge
                  daysRemaining={site.mostUrgent.daysRemaining}
                  urgency={site.mostUrgent.urgency}
                  interactive
                />
              </button>
            ) : (
              <span className="block w-full text-center py-0.5 font-mono text-xs font-medium bg-apxm-bg text-apxm-muted">
                OK
              </span>
            )}
            {repairBySite.get(site.siteId)?.oldestBuildingAgeDays != null ? (
              <button
                onClick={() => setDetailView({ type: 'repair', siteId: site.siteId, siteName: site.siteName })}
                aria-label={`Repair detail for ${site.siteName}`}
                className="flex w-full items-center justify-center"
              >
                <RepairAgeBadge ageDays={repairBySite.get(site.siteId)!.oldestBuildingAgeDays} interactive />
              </button>
            ) : (
              <RepairAgeBadge ageDays={null} />
            )}
            <button
              onClick={() => setDetailView({ type: 'production', siteId: site.siteId, siteName: site.siteName })}
              aria-label={`Production detail for ${site.siteName}`}
              className="flex w-full items-center justify-center"
            >
              <ProdStatusBadge status={prodStatuses.get(site.siteId) ?? null} interactive />
            </button>
          </div>
        ))}
      </div>
    </Panel>
  );
}
