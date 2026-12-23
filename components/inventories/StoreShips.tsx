import { useState, type ReactNode } from 'react';
import { calculateHoldFill } from '../../core/storage-fill';
import { formatEta } from '../../lib/fleet-utils';
import { runShipUnload } from '../../lib/ship-actions';
import { useGameState } from '../../stores/gameState';
import { useLoadableMaterials } from '../fleet/useLoadableMaterials';
import { btnSecondary, CapacityBar } from '../shared';
import type { ShipDetail } from '../views/hooks';
import { STORE_LABELS } from './StoreBarButton';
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
  const [open, setOpen] = useState(false);

  const hasShips = docked.length + inbound.length > 0;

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
        <span className="ml-auto">
          {docked.length} docked
          {inbound.length > 0 && ` · ${inbound.length} inbound`}
        </span>
      </button>
      {hasShips && open && (
        <ul className="max-h-36 overflow-y-auto">
          {docked.map((ship) => (
            <DockedShip key={ship.id} ship={ship} canLoad={canLoad} onLoad={onLoad} />
          ))}
          {inbound.map((ship) => (
            <li key={ship.id} className="border-t border-apxm-surface">
              <ShipName ship={ship}>
                {ship.etaMs === null ? 'inbound' : formatEta(ship.etaMs)}
              </ShipName>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Name over a line of detail; opens the ship sheet. */
function ShipName({ ship, children }: { ship: ShipDetail; children: ReactNode }) {
  const setDetailView = useGameState((s) => s.setDetailView);
  return (
    <button
      type="button"
      className="block w-full min-h-touch min-w-0 flex-1 text-left hover:bg-apxm-accent/30"
      onClick={() => setDetailView({ type: 'ship', shipId: ship.id, shipName: ship.name })}
    >
      <span className="block truncate text-sm text-apxm-text">{ship.name}</span>
      <span className="block font-mono text-[10px] text-apxm-text/70">{children}</span>
    </button>
  );
}

interface DockedShipProps {
  ship: ShipDetail;
  canLoad: boolean;
  onLoad: (ship: ShipDetail) => void;
}

/** A docked ship with the ship sheet's UNLOAD and LOAD, under the same rules. */
function DockedShip({ ship, canLoad, onLoad }: DockedShipProps) {
  const loadable = useLoadableMaterials(ship.id);
  const actionInFlight = useGameState((s) => s.actionInFlight);
  const [unloading, setUnloading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // APEX refused for a reason the data doesn't show. Reopening the sheet retries.
  const [refusedByApex, setRefusedByApex] = useState(false);

  const unload = async () => {
    setUnloading(true);
    setError(null);
    const result = await runShipUnload(ship.registration);
    setUnloading(false);
    if (result.ok) return; // STORAGE_CHANGE updates the hold and the contents
    setRefusedByApex(result.disabledInApex === true);
    setError(result.error);
  };

  const button = `w-20 min-h-touch shrink-0 ${btnSecondary} disabled:opacity-30 disabled:shadow-none disabled:cursor-not-allowed`;
  return (
    <li className="border-t border-apxm-surface py-1.5">
      <div className="flex items-center gap-2">
        <ShipName ship={ship}>{unloading ? 'Unloading...' : <HoldBar ship={ship} />}</ShipName>
        <button
          type="button"
          aria-label={`Unload ${ship.name}`}
          className={button}
          disabled={actionInFlight || unloading || refusedByApex || ship.cargo.current === 0}
          onClick={unload}
        >
          Unload
        </button>
        <button
          type="button"
          aria-label={`Load ${ship.name}`}
          className={button}
          disabled={actionInFlight || unloading || !canLoad || !loadable.available}
          onClick={() => onLoad(ship)}
        >
          Load
        </button>
      </div>
      {error && <p className="pb-1 text-xs text-status-critical">{error}</p>}
    </li>
  );
}

/** The same bar the INV tab gives a ship: the fuller of weight and volume. */
function HoldBar({ ship: { cargo, cargoVolume } }: { ship: ShipDetail }) {
  if (cargo.max === 0) return 'Hold data unavailable';
  const fill = calculateHoldFill({
    weightLoad: cargo.current,
    weightCapacity: cargo.max,
    volumeLoad: cargoVolume.current,
    volumeCapacity: cargoVolume.max,
  });
  return <CapacityBar label={STORE_LABELS.SHP} fill={fill} onBackground />;
}
