import { VERDICT, DECISION } from '../../lib/format.js';
import { cn } from '../../lib/utils.js';

const TONE = {
  ok: 'bg-ok-bg text-ok border-ok-line',
  warn: 'bg-warn-bg text-warn border-warn-line',
  stop: 'bg-stop-bg text-stop border-stop-line',
};
const DOT = { ok: 'bg-ok', warn: 'bg-warn', stop: 'bg-stop' };

export function VerdictTag({ verdict, short = false, className }) {
  const v = VERDICT[verdict] || VERDICT.review;
  return (
    <span className={cn('inline-flex items-center gap-1.5 border px-2 py-0.5 text-[12px] font-semibold whitespace-nowrap', TONE[v.tone], className)}>
      <span className={cn('h-1.5 w-1.5', DOT[v.tone])} />
      {short ? v.short : v.label}
    </span>
  );
}

export function DecisionTag({ decision, className }) {
  const styles = {
    pending: 'text-lilac border-lilac/40',
    approved: 'text-paper bg-ok border-ok',
    rejected: 'text-paper bg-stop border-stop',
    escalated: 'text-grape bg-mist border-sage',
  };
  return (
    <span className={cn('inline-flex items-center border px-2 py-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] whitespace-nowrap', styles[decision] || styles.pending, className)}>
      {DECISION[decision]?.label || decision}
    </span>
  );
}

export const toneOf = (verdict) => (VERDICT[verdict] || VERDICT.review).tone;
