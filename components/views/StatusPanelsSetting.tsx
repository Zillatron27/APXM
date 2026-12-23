import { Panel, btnSegment } from '../shared';
import { STATUS_PANEL_IDS, useSettingsStore, type StatusPanelId } from '../../stores/settings';

const PANEL_LABELS: Record<StatusPanelId, string> = {
  bases: 'Bases',
  fleet: 'Fleet',
  contracts: 'Contracts',
  empire: 'Empire burn',
  inventories: 'Inventories',
};

/** Show/hide selectors for the movable Status-tab panels. */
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
              <div role="group" aria-label={`${PANEL_LABELS[id]} panel`} className="flex gap-2">
                {[true, false].map((show) => (
                  <button
                    key={String(show)}
                    type="button"
                    aria-pressed={shown === show}
                    onClick={() => shown !== show && toggle(id)}
                    className={`w-16 min-h-touch ${btnSegment(shown === show)}`}
                  >
                    {show ? 'Show' : 'Hide'}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </Panel>
  );
}
