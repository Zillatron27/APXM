import { runShipLoadCargo } from '../../lib/ship-actions';
import { TransferPicker, type CargoFilter } from '../shared/TransferPicker';
import { useLoadableMaterials, LOADABLE_REASON_TEXT } from './useLoadableMaterials';

interface LoadCargoPickerProps {
  shipId: string;
  /** Filter to start on; all stock by default. */
  initialFilter?: CargoFilter;
  /** Names the ship when the sheet's own title does not. */
  heading?: string;
  /** Back to the sheet's own body (the picker is a sub-mode of the sheet). */
  onClose: () => void;
}

/** Picks from every store at the ship's location to load its hold. */
export function LoadCargoPicker({ shipId, initialFilter, heading, onClose }: LoadCargoPickerProps) {
  const list = useLoadableMaterials(shipId);
  return (
    <TransferPicker
      list={list}
      unavailableText={list.available ? '' : LOADABLE_REASON_TEXT[list.reason]}
      filters={['all', 'inv', 'war', 'consumables']}
      initialFilter={initialFilter}
      heading={heading}
      verb={{ present: 'Load', past: 'Loaded' }}
      onCommit={(picks) => runShipLoadCargo(shipId, picks)}
      onClose={onClose}
    />
  );
}
