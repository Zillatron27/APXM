import { useEffect, useRef, useState } from 'react';
import { useGameState, type DetailView } from '../../stores/gameState';
import type { InventoryType } from '../../core/inventories';
import { ProductionView } from '../production';
import { BurnDetailView, RepairDetailView } from '../burn';
import { ShipDetailView } from '../fleet';
import { InventoryDetailView } from '../inventories';
import { ContractDetailView, ContractTerminateButton } from '../contracts';

const storeLabels: Record<InventoryType, string> = {
  CX: 'Exchange',
  BS: 'Base',
  WAR: 'Warehouse',
  SHP: 'Ship',
};

const detailLabels: Record<Exclude<DetailView['type'], 'inventory'>, string> = {
  production: 'Production',
  burn: 'Burn',
  repair: 'Repair',
  ship: 'Ship',
  contract: 'Contract',
};

/** What the sheet shows, above its title. A base and its warehouse share a name. */
function detailLabel(detailView: DetailView): string {
  return detailView.type === 'inventory'
    ? `${storeLabels[detailView.storeType]} inventory`
    : detailLabels[detailView.type];
}

/** Sheet title: the entity name carried in the detail payload. */
function detailTitle(detailView: DetailView): string {
  switch (detailView.type) {
    case 'ship':
      return detailView.shipName;
    case 'contract':
      return detailView.contractName;
    case 'inventory':
      return detailView.storeName;
    default:
      return detailView.siteName;
  }
}

/**
 * Slide-up sheet for base drill-down detail, presented over the current tab.
 * Driven by gameState.detailView — the single source of truth for which
 * detail (if any) is open. A peek you pull up to check status and flick away,
 * not a place you navigate to; the tab bar stays put underneath.
 *
 * The height is fixed, so nothing the user is tapping moves when a filter or
 * switch changes how much there is to show.
 *
 * Animation: `shown` drives an enter/exit transition. Closing animates the
 * panel down, then clears detailView after the transition. An external clear
 * (e.g. reconnect wiping state) unmounts instantly — acceptable, since there's
 * nothing to animate away from.
 */
export function DetailSheet() {
  const detailView = useGameState((s) => s.detailView);
  const setDetailView = useGameState((s) => s.setDetailView);
  const [shown, setShown] = useState(false);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // A close timer left running would clear whichever detail opened since.
  const cancelCloseTimer = () => {
    if (closeTimerRef.current !== null) clearTimeout(closeTimerRef.current);
    closeTimerRef.current = null;
  };

  useEffect(() => cancelCloseTimer, []);

  useEffect(() => {
    if (!detailView) {
      setShown(false);
      return;
    }
    cancelCloseTimer();
    // Next frame so the enter transition runs from the off-screen start state.
    const id = requestAnimationFrame(() => setShown(true));
    return () => cancelAnimationFrame(id);
  }, [detailView]);

  if (!detailView) return null;

  function close() {
    setShown(false);
    // Match the panel transition duration before unmounting.
    cancelCloseTimer();
    closeTimerRef.current = setTimeout(() => setDetailView(null), 200);
  }

  return (
    <div className="absolute inset-0 z-40 flex flex-col justify-end">
      {/* Backdrop — tap to dismiss */}
      <button
        aria-label="Close"
        onClick={close}
        className={`absolute inset-0 bg-black/60 transition-opacity duration-200 motion-reduce:transition-none ${
          shown ? 'opacity-100' : 'opacity-0'
        }`}
      />

      {/* Panel */}
      <div
        className={`relative h-[85%] flex flex-col bg-apxm-bg border-t border-apxm-surface transition-transform duration-200 ease-out motion-reduce:transition-none ${
          shown ? 'translate-y-0' : 'translate-y-full'
        }`}
      >
        {/* Header: dimension + base name + close */}
        <div className="flex items-center justify-between gap-2 px-4 h-12 border-b border-apxm-surface shrink-0">
          <div className="min-w-0">
            <p className="text-[10px] uppercase tracking-wide text-apxm-text/55">
              {detailLabel(detailView)}
            </p>
            <h2 className="font-semibold text-apxm-text truncate">{detailTitle(detailView)}</h2>
          </div>
          {detailView.type === 'contract' && (
            <ContractTerminateButton contractId={detailView.contractId} />
          )}
          <button
            onClick={close}
            aria-label={`Close ${detailLabel(detailView).toLowerCase()} view`}
            className="min-h-touch px-3 flex items-center text-apxm-text/60 hover:text-prun-yellow text-lg"
          >
            ✕
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4">
          {detailView.type === 'production' && (
            <ProductionView siteId={detailView.siteId} siteName={detailView.siteName} />
          )}
          {detailView.type === 'burn' && <BurnDetailView siteId={detailView.siteId} />}
          {detailView.type === 'repair' && <RepairDetailView siteId={detailView.siteId} />}
          {detailView.type === 'ship' && <ShipDetailView shipId={detailView.shipId} />}
          {detailView.type === 'inventory' && <InventoryDetailView storeId={detailView.storeId} />}
          {detailView.type === 'contract' && <ContractDetailView contractId={detailView.contractId} />}
        </div>
      </div>
    </div>
  );
}
