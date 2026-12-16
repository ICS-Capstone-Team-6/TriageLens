// How a saved case is read for display, shared by the Start and Cases screens.
import type { LocalCase } from './caseStore';
import type { Zone } from './triage';

/** A Low risk whose symptom question was never answered is not a result yet (ADR-33): showing it
 *  could send the person home. Not sure and Refer now still show, since answering cannot lower them. */
export const unanswered = (c: LocalCase) => c.status === 'result' && c.result?.awaitingSymptoms === true && c.result.zone === 'low_risk';

/** The zone to show for a case, or null when it has no result to show (retake, error, unanswered). */
export const zoneOf = (c: LocalCase): Exclude<Zone, 'retake'> | null =>
  (c.status === 'result' && !unanswered(c) && c.result && c.result.zone !== 'retake' ? c.result.zone : null);

export const statusKey = (c: LocalCase) => (unanswered(c) ? 'unanswered' : c.status === 'result' ? 'error' : c.status);

const DAY = 24 * 60 * 60 * 1000;
const initial = new Intl.DateTimeFormat('en-GB', { weekday: 'narrow' });

/** Cases per day for the last `n` days, oldest first, ending today. */
export function lastDays(cases: LocalCase[], now = new Date(), n = 7): { label: string; n: number }[] {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  return Array.from({ length: n }, (_, i) => {
    const from = start - (n - 1 - i) * DAY;
    return {
      label: initial.format(new Date(from)),
      n: cases.filter((c) => { const at = new Date(c.createdAt).getTime(); return at >= from && at < from + DAY; }).length,
    };
  });
}
