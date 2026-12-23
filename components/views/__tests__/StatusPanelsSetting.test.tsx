import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { StatusPanelsSetting } from '../StatusPanelsSetting';
import { StatusView } from '../StatusView';
import { STATUS_PANEL_IDS, useSettingsStore } from '../../../stores/settings';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  useSettingsStore.setState({ hiddenStatusPanels: [], statusPanelOrder: [...STATUS_PANEL_IDS] });
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root.render(<><StatusPanelsSetting /><div id="status"><StatusView /></div></>));
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const toggle = (label: string) =>
  act(() => host.querySelector<HTMLButtonElement>(`[aria-label="Show ${label} panel"]`)!.click());
const status = () => host.querySelector('#status')!.textContent!;

describe('StatusPanelsSetting', () => {
  it('has a switch for every movable panel, all on to start', () => {
    const switches = [...host.querySelectorAll('[role=switch]')];
    expect(switches).toHaveLength(STATUS_PANEL_IDS.length);
    expect(switches.every((s) => s.getAttribute('aria-checked') === 'true')).toBe(true);
    expect(status()).toContain('Inventories');
  });

  it('hides a panel on the Status tab and brings it back', () => {
    toggle('Inventories');
    expect(status()).not.toContain('Inventories');
    expect(status()).toContain('Fleet');
    toggle('Inventories');
    expect(status()).toContain('Inventories');
  });
});
