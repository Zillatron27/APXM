import type { InventoryRow } from '../../core/inventories';
import { CapacityBar } from '../shared';
import { useGameState } from '../../stores/gameState';

interface InventoryRowItemProps {
  row: InventoryRow;
  /** Draws the row as its own box, like the Fleet tab's rows. */
  boxed?: boolean;
}

/** One inventory: name, then its type and fill. Ship rows open the ship sheet. */
export function InventoryRowItem({ row, boxed = false }: InventoryRowItemProps) {
  const setDetailView = useGameState((s) => s.setDetailView);
  const { shipId, name, type, fill } = row;
  const layout = `grid w-full min-h-touch grid-cols-2 items-center gap-4 text-left ${
    boxed ? 'px-3 bg-apxm-surface border border-apxm-accent' : ''
  }`;
  const content = (
    <>
      <span className="truncate text-sm text-apxm-text">{name}</span>
      <CapacityBar label={type} fill={fill} />
    </>
  );

  if (!shipId) return <div className={layout}>{content}</div>;
  return (
    <button
      type="button"
      className={`${layout} hover:bg-apxm-accent/30 active:bg-apxm-accent/50`}
      onClick={() => setDetailView({ type: 'ship', shipId, shipName: name })}
    >
      {content}
    </button>
  );
}
