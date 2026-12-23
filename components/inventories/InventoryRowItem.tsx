import type { InventoryRow } from '../../core/inventories';
import { CapacityBar, RocketIcon } from '../shared';
import { useGameState } from '../../stores/gameState';
import { STORE_LABELS } from './StoreBarButton';
import type { ShipsAtStore } from './useShipsAtStore';

interface InventoryRowItemProps {
  row: InventoryRow;
  /** For a base: its planet's warehouse, drawn as a second bar. */
  warehouse?: InventoryRow;
  /** Small print under the name. */
  note?: string;
  /** Ships there or on their way: marks the row with a rocket. */
  ships?: ShipsAtStore;
  /** Draws the row as its own box, like the Fleet tab's rows. */
  boxed?: boolean;
}

/**
 * One inventory: name, then its label and fill. Opens its contents, or the ship
 * sheet for a ship. A base's sheet can switch to its warehouse, so the whole
 * row is one tap target rather than two thin ones.
 */
export function InventoryRowItem({
  row,
  warehouse,
  note,
  ships,
  boxed = false,
}: InventoryRowItemProps) {
  const setDetailView = useGameState((s) => s.setDetailView);
  const { storeId, shipId, name, type, fill } = row;

  return (
    <button
      type="button"
      className={`grid w-full min-h-touch grid-cols-[minmax(0,1fr)_minmax(0,1.25fr)] items-center gap-3 text-left hover:bg-apxm-accent/30 active:bg-apxm-accent/50 ${
        boxed ? 'px-3 bg-apxm-surface border border-apxm-accent' : ''
      }`}
      onClick={() =>
        setDetailView(
          shipId
            ? { type: 'ship', shipId, shipName: name }
            : { type: 'inventory', storeId, storeName: name, storeType: type }
        )
      }
    >
      <span className="flex min-w-0 items-center gap-1">
        <span className="min-w-0 flex-1">
          <span className="block truncate text-sm text-apxm-text">{name}</span>
          {note && <span className="block truncate font-mono text-[10px] text-prun-yellow">{note}</span>}
        </span>
        {ships && <ShipMarker ships={ships} />}
      </span>
      <span className={warehouse ? 'space-y-2 py-2' : ''}>
        <CapacityBar label={STORE_LABELS[type]} fill={fill} />
        {warehouse && <CapacityBar label={STORE_LABELS.WAR} fill={warehouse.fill} />}
      </span>
    </button>
  );
}

/** Filled when a ship is docked, so can be loaded now; outlined when one is only on its way. */
function ShipMarker({ ships: { docked, inbound } }: { ships: ShipsAtStore }) {
  if (docked.length + inbound.length === 0) return null;
  const label = [
    docked.length > 0 && `${docked.length} docked`,
    inbound.length > 0 && `${inbound.length} inbound`,
  ]
    .filter(Boolean)
    .join(', ');
  return (
    <span role="img" aria-label={`Ships: ${label}`} className="shrink-0 text-apxm-text">
      <RocketIcon filled={docked.length > 0} />
    </span>
  );
}
