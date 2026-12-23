import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { CapacityBar } from '../CapacityBar';
import type { StoreFill } from '../../../core/storage-fill';

function render(fill: Partial<StoreFill>): HTMLElement {
  const host = document.createElement('div');
  host.innerHTML = renderToString(
    <CapacityBar
      label="INV"
      fill={{ ratio: 0.5, inboundRatio: 0, unit: 't', isFull: false, fullInDays: null, ...fill }}
    />
  );
  return host;
}
const segments = (host: HTMLElement) =>
  [...host.querySelectorAll<HTMLElement>('[style]')].map((e) => e.style.width);

describe('CapacityBar', () => {
  it.each([
    [{ ratio: 0.829 }, 'INV82% t'],
    [{ ratio: 0.989, unit: 'm³' as const }, 'INV98% m³'],
    [{ ratio: 0.995, isFull: true }, 'INVFULL t'],
    [{ fullInDays: 2.7 }, 'INVFULL IN 2D'],
    [{ fullInDays: 0.4 }, 'INVFULL IN <1D'],
  ])('%o reads %s', (fill, text) => {
    expect(render(fill).textContent).toBe(text);
  });

  it('adds inbound cargo after the current load without running past the end', () => {
    expect(segments(render({ ratio: 0.5, inboundRatio: 0.2 }))).toEqual(['50%', '20%']);
    expect(segments(render({ ratio: 0.8, inboundRatio: 0.6 }))).toEqual(['80%', '20%']);
  });

  it('describes the bar in words', () => {
    const label = render({ inboundRatio: 0.2, fullInDays: 2 }).firstElementChild!.getAttribute('aria-label');
    expect(label).toBe('INV 50% full by weight, full in 2d, inbound cargo adds 20%');
  });
});
