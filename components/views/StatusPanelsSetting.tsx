import { Panel, btnSegment } from '../shared';
import { STATUS_PANEL_IDS, useSettingsStore, type StatusPanelId } from '../../stores/settings';

const PANEL_LABELS: Record<StatusPanelId, string> = {
  bases: 'Bases',
  fleet: 'Fleet',
  contracts: 'Contracts',
  empire: 'Empire burn',
  inventories: 'Inventories',
};

/** Show/hide switches for the movable Status-tab panels. */
export function StatusPanelsSetting() {
  const hidden = useSettingsStore((s) => s.hiddenStatusPanels);
  const toggle = useSettingsStore((s) => s.toggleStatusPanel);

  return (
    <Panel title="Status Panels">
      <p className="mb-3 text-xs text-apxm-muted">
        Choose which panels the Status tab shows. Hidden panels keep their place.
      </p>
      <div className="space-y-2">
        {STATUS_PANEL_IDS.map((id) => {
          const shown = !hidden.includes(id);
          return (
            <div key={id} className="flex items-center justify-between gap-3">
              <span className="text-sm text-apxm-text">{PANEL_LABELS[id]}</span>
              <button
                type="button"
                role="switch"
                aria-checked={shown}
                aria-label={`Show ${PANEL_LABELS[id]} panel`}
                onClick={() => toggle(id)}
                className={`w-20 min-h-touch ${btnSegment(shown)}`}
              >
                {shown ? 'Shown' : 'Hidden'}
              </button>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}
