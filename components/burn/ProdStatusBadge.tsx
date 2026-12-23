import { classifyProdUrgency, prodStatusLabel } from '../../core/prod';
import { keycapClasses } from '../shared';
import type { ProdStatus } from './useProdStatus';

const tierClasses = {
  ok: 'bg-status-ok/20 text-status-ok',
  warning: 'bg-status-warning/20 text-status-warning',
  critical: 'bg-status-critical/20 text-status-critical-badge',
} as const;

/**
 * Production status badge: buildings running out of the total (e.g. 21/24),
 * ∅ stopped, ? unknown, so the state never rests on colour alone. Pass `interactive` when the badge drills into the
 * production sheet — it gains the keycap affordance (tap handler lives on the
 * wrapper).
 */
export function ProdStatusBadge({
  status,
  interactive = false,
}: {
  status: ProdStatus;
  interactive?: boolean;
}) {
  const keycap = interactive ? ` ${keycapClasses}` : '';
  if (status === null) {
    return (
      <span className={`block w-full text-center py-0.5 text-xs font-medium bg-apxm-bg text-apxm-muted${keycap}`}>
        ?
      </span>
    );
  }
  return (
    <span
      className={`block w-full text-center py-0.5 text-xs font-medium whitespace-nowrap ${tierClasses[classifyProdUrgency(status.tier)]}${keycap}`}
    >
      {prodStatusLabel(status)}
    </span>
  );
}
