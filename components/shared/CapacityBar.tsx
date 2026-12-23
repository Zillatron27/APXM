import type { StoreFill } from '../../core/storage-fill';

interface CapacityBarProps {
  /** Which store this is, in the game's terms, e.g. "INV" or "WAR". */
  label: string;
  fill: StoreFill;
  /** Set where the bar sits on the plain background, which would hide its track. */
  onBackground?: boolean;
}

/** "FULL", "FULL IN 2D", or how full the store is now. Never rounds up to 100%. */
function statusText({ ratio, unit, isFull, fullInDays }: StoreFill): string {
  if (isFull) return `FULL ${unit}`;
  if (fullInDays !== null) {
    return `FULL IN ${fullInDays < 1 ? '<1' : Math.floor(fullInDays)}D`;
  }
  return `${Math.floor(ratio * 100)}% ${unit}`;
}

function describe(label: string, fill: StoreFill): string {
  const dimension = fill.unit === 't' ? 'weight' : 'volume';
  const parts = [`${label} ${Math.floor(fill.ratio * 100)}% full by ${dimension}`];
  if (fill.fullInDays !== null) parts.push(statusText(fill).toLowerCase());
  if (fill.inboundRatio > 0) {
    parts.push(`inbound cargo adds ${Math.ceil(fill.inboundRatio * 100)}%`);
  }
  return parts.join(', ');
}

/**
 * Thin bar for how full a store is: solid for what is there now, faint for
 * inbound cargo, with the state always spelled out so colour is never alone.
 * Label and status have fixed widths so bars line up down a list.
 */
export function CapacityBar({ label, fill, onBackground = false }: CapacityBarProps) {
  const now = Math.min(fill.ratio, 1) * 100;
  const inbound = Math.min(fill.inboundRatio * 100, 100 - now);
  const [barColor, textColor] = fill.isFull
    ? ['bg-status-critical', 'text-status-critical']
    : fill.fullInDays !== null
      ? ['bg-status-warning', 'text-status-warning']
      : ['bg-bar-cargo', 'text-apxm-text/70'];

  return (
    <div
      role="img"
      aria-label={describe(label, fill)}
      className="flex min-w-0 items-center gap-1.5 whitespace-nowrap font-mono text-[10px]"
    >
      <span className="w-[3ch] text-apxm-text/70">{label}</span>
      <div
        className={`flex h-2 min-w-0 flex-1 overflow-hidden rounded-sm ${
          onBackground ? 'bg-apxm-surface' : 'bg-apxm-bg'
        }`}
      >
        <div className={barColor} style={{ width: `${now}%` }} />
        <div className={`${barColor} opacity-40`} style={{ width: `${inbound}%` }} />
      </div>
      <span className={`min-w-[7ch] text-right tabular-nums ${textColor}`}>{statusText(fill)}</span>
    </div>
  );
}
