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

const button = (panel: string, label: string) =>
  [...host.querySelectorAll<HTMLButtonElement>(`[aria-label="${panel} panel"] button`)].find(
    (b) => b.textContent === label
  )!;
const tap = (panel: string, label: string) => act(() => button(panel, label).click());
const status = () => host.querySelector('#status')!.textContent!;

describe('StatusPanelsSetting', () => {
  it('has a selector for every movable panel, all shown to start', () => {
    const pressed = [...host.querySelectorAll('[role=group] [aria-pressed=true]')];
    expect(pressed.map((b) => b.textContent)).toEqual(STATUS_PANEL_IDS.map(() => 'Show'));
    expect(status()).toContain('Inventories');
  });

  it('hides a panel on the Status tab and brings it back', () => {
    tap('Inventories', 'Hide');
    expect(status()).not.toContain('Inventories');
    expect(status()).toContain('Fleet');
    expect(button('Inventories', 'Hide').getAttribute('aria-pressed')).toBe('true');
    tap('Inventories', 'Show');
    expect(status()).toContain('Inventories');
  });

  it('does nothing when the chosen option is tapped again', () => {
    tap('Inventories', 'Show');
    expect(status()).toContain('Inventories');
  });
});
