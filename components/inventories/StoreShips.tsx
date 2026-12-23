import { useState } from 'react';
import { formatEta } from '../../lib/fleet-utils';
import { useGameState } from '../../stores/gameState';
import { btnSecondary } from '../shared';
import type { ShipDetail } from '../views/hooks';
import { useShipsAtStore } from './useShipsAtStore';

interface StoreShipsProps {
  storeId: string;
  /** Whether the store has free stock to load. */
  canLoad: boolean;
  onLoad: (ship: ShipDetail) => void;
}

/**
 * Ships docked at a store's place or on their way, folded to one line. The
 * line is there even with no ships, so the sheet below it never shifts.
 */
export function StoreShips({ storeId, canLoad, onLoad }: StoreShipsProps) {
  const { docked, inbound } = useShipsAtStore(storeId);
  const setDetailView = useGameState((s) => s.setDetailView);
  const [open, setOpen] = useState(false);

  const counts = [
    docked.length > 0 && `${docked.length} docked`,
    inbound.length > 0 && `${inbound.length} inbound`,
  ].filter(Boolean);
  const hasShips = counts.length > 0;

  return (
    <div className="mt-3 border-y border-apxm-surface">
      <button
        type="button"
        disabled={!hasShips}
        aria-expanded={hasShips && open}
        onClick={() => setOpen(!open)}
        className="flex w-full min-h-touch items-center gap-2 font-mono text-xs text-apxm-text/70 enabled:hover:text-apxm-text"
      >
        {hasShips && <span aria-hidden>{open ? '▼' : '▶'}</span>}
        <span>SHIPS</span>
        <span className="ml-auto">{hasShips ? counts.join(' · ') : 'none here'}</span>
      </button>
      {hasShips && open && (
        <ul className="max-h-36 overflow-y-auto">
          {[...docked, ...inbound].map((ship) => (
            <li key={ship.id} className="flex items-center gap-2 border-t border-apxm-surface">
              <button
                type="button"
                className="flex min-h-touch min-w-0 flex-1 items-center justify-between gap-2 text-left hover:bg-apxm-accent/30"
                onClick={() =>
                  setDetailView({ type: 'ship', shipId: ship.id, shipName: ship.name })
                }
              >
                <span className="truncate text-sm text-apxm-text">{ship.name}</span>
                <span className="shrink-0 font-mono text-xs text-apxm-text/70">
                  {ship.stationary
                    ? 'docked'
                    : ship.etaMs === null
                      ? 'inbound'
                      : formatEta(ship.etaMs)}
                </span>
              </button>
              {ship.stationary && canLoad && (
                <button
                  type="button"
                  aria-label={`Load ${ship.name}`}
                  className={`min-h-touch shrink-0 px-4 ${btnSecondary}`}
                  onClick={() => onLoad(ship)}
                >
                  Load
                </button>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
