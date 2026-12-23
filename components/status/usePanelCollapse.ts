import { useSettingsStore, type StatusPanelId } from '../../stores/settings';

/** Panel props that make a Status panel collapsible and remember its state. */
export function usePanelCollapse(id: StatusPanelId) {
  const collapsed = useSettingsStore((s) => s.collapsedStatusPanels.includes(id));
  const toggle = useSettingsStore((s) => s.toggleStatusPanelCollapsed);
  return { collapsible: true, collapsed, onToggleCollapse: () => toggle(id) };
}
