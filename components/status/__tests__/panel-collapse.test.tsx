import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { StatusView } from '../../views/StatusView';
import { useSettingsStore } from '../../../stores/settings';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLDivElement;
let root: Root;

beforeEach(() => {
  useSettingsStore.getState().reset();
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root.render(<StatusView />));
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

const chevrons = () => [...host.querySelectorAll<HTMLButtonElement>('[aria-expanded][aria-label$="panel"]')];
const expanded = () =>
  Object.fromEntries(
    chevrons().map((b) => [b.nextElementSibling!.textContent, b.getAttribute('aria-expanded') === 'true'])
  );

describe('collapsing Status panels', () => {
  it('starts with every movable panel open except Empire', () => {
    expect(expanded()).toEqual({
      Bases: true,
      Fleet: true,
      Contracts: true,
      Empire: false,
      Inventories: true,
    });
  });

  it('toggles each panel by itself and remembers it after the tab is rebuilt', () => {
    const [, fleet, , empire] = chevrons();
    act(() => fleet.click());
    act(() => empire.click());
    act(() => root.render(<div />));
    act(() => root.render(<StatusView />));
    expect(expanded()).toEqual({
      Bases: true,
      Fleet: false,
      Contracts: true,
      Empire: true,
      Inventories: true,
    });
  });

  it('is saved with the settings', async () => {
    act(() => chevrons()[0].click());
    const { name, partialize } = useSettingsStore.persist.getOptions();
    expect(name).toBe('apxm-settings');
    const saved = partialize?.(useSettingsStore.getState()) ?? useSettingsStore.getState();
    expect(saved).toMatchObject({ collapsedStatusPanels: ['empire', 'bases'] });
  });
});
