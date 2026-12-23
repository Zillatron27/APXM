import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { EmpireBurnPanel } from '../EmpireBurnPanel';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('../usePanelCollapse', () => ({ usePanelCollapse: () => ({}) }));
vi.mock('../../views/hooks', () => ({
  // In the hook's own order, which STATUS keeps.
  useEmpireBurn: () => ({ rows: ['ZZZ', 'RAT', 'FE', 'DW'].map((t) => ({ materialTicker: t })) }),
}));
vi.mock('../../burn/EmpireBurnList', () => ({
  EmpireBurnList: ({ rows }: { rows: { materialTicker: string }[] }) => (
    <output>{rows.map((r) => r.materialTicker).join(' ')}</output>
  ),
}));

let host: HTMLDivElement;
let root: Root;
beforeEach(() => {
  host = document.createElement('div');
  document.body.appendChild(host);
  root = createRoot(host);
  act(() => root.render(<EmpireBurnPanel />));
});
afterEach(() => {
  act(() => root.unmount());
  host.remove();
});

it('opens sorted by CAT, unknown materials last, and offers the other orders', () => {
  const order = () => host.querySelector('output')!.textContent;
  const tap = (label: string) =>
    act(() => [...host.querySelectorAll('button')].find((b) => b.textContent === label)!.click());

  expect(order()).toBe('DW RAT FE ZZZ');
  tap('STATUS');
  expect(order()).toBe('ZZZ RAT FE DW');
  tap('A–Z');
  expect(order()).toBe('DW FE RAT ZZZ');
  tap('Z–A');
  expect(order()).toBe('ZZZ RAT FE DW');
  tap('CAT');
  expect(order()).toBe('DW RAT FE ZZZ');
});
