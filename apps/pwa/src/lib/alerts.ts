// Monitoring signals with a line and what to do when it is crossed. The same table is in
// docs/runbook/monitoring.md. Model time comes from the TRD (2.5 s budget, 4 s floor) and
// drift from the PSI 0.2 line already on the page; the others are team choices, not clinical
// standards. A warning on the page is all that happens by itself: every action is a person's.
import type { Summary } from './monitor';
import type { ReviewStats } from './review';

export const LINES = {
  psi: 0.2,
  latencyWarnMs: 2500,
  latencyRollbackMs: 4000,
  qualityFailShare: 0.3,
  notSureShare: 0.6,
  agreement: 0.8,
  minScreenings: 30,
  minReviews: 20,
} as const;

export type AlertId = 'missed' | 'preprocess' | 'latency_rollback' | 'latency' | 'agreement' | 'drift' | 'quality' | 'not_sure';

/** Crossed lines, most serious first. */
export function alerts(s: Summary | null, review: ReviewStats | null): AlertId[] {
  const out: AlertId[] = [];
  const scored = s ? s.total - s.qualityFailed : 0;
  const enough = scored >= LINES.minScreenings;
  if (review && review.missed > 0) out.push('missed');
  if (s && s.mismatches > 0) out.push('preprocess');
  const p95 = s && enough ? s.latencyP95 : null;
  if (p95 != null && p95 > LINES.latencyRollbackMs) out.push('latency_rollback');
  else if (p95 != null && p95 > LINES.latencyWarnMs) out.push('latency');
  if (review && review.reviewed >= LINES.minReviews && review.agreed / review.reviewed < LINES.agreement) out.push('agreement');
  if (!s) return out;
  if (enough && s.drift.some((d) => d.psi != null && d.psi >= LINES.psi)) out.push('drift');
  if (s.total >= LINES.minScreenings && s.qualityFailed / s.total > LINES.qualityFailShare) out.push('quality');
  if (enough && s.zones.unsure / scored > LINES.notSureShare) out.push('not_sure');
  return out;
}
