// Clinician review (E10-01, FR-10). A clinician or reviewer records the zone they would give
// for a saved case. The review never changes the app's result. The server takes the app's zone
// from its own record, so a case screened offline is not there and its review stays on the phone.
import { supabase } from './supabase';

export type ReviewZone = 'refer_now' | 'unsure' | 'low_risk';
export const REVIEW_NOTE_MAX = 500;
export type SendOutcome = 'sent' | 'not_on_server' | 'unsent';

export interface ReviewStats { reviewed: number; agreed: number; missed: number; own_case: number }

const ALLOWED_KEY = 'triagelens.reviewer';

/** Forget the cached answer; called whenever the session ends. */
export function forgetReviewer() {
  try { localStorage.removeItem(ALLOWED_KEY); } catch { /* storage off */ }
}

/** Offline, the last answer for this session stands, so a review can still be kept on the phone.
 * The server checks the role again when a review is sent. */
export async function canReview(): Promise<boolean> {
  if (!supabase) return false;
  const { data, error } = await supabase.rpc('my_role');
  if (error) {
    try { return localStorage.getItem(ALLOWED_KEY) === '1'; } catch { return false; }
  }
  const me = data as { role?: string; clinician?: boolean; facility_id?: string | null } | null;
  const allowed = Boolean(me?.facility_id) && (me?.clinician === true || me?.role === 'reviewer');
  try { localStorage.setItem(ALLOWED_KEY, allowed ? '1' : '0'); } catch { /* storage off */ }
  return allowed;
}

/** Read from the stored session, so it works offline. */
export async function currentUserId(): Promise<string | undefined> {
  try { return (await supabase?.auth.getSession())?.data.session?.user.id; } catch { return undefined; }
}

/** The note is not sent: nothing on the server reads it, and a row there cannot be erased. */
export async function sendReview(r: { id: string; caseId: string; zone: ReviewZone }): Promise<SendOutcome> {
  if (!supabase) return 'unsent';
  try {
    const { error } = await supabase.rpc('save_case_review', { p: { id: r.id, case_id: r.caseId, reviewer_zone: r.zone } });
    if (!error) return 'sent';
    return error.code === 'P0002' ? 'not_on_server' : 'unsent';
  } catch {
    return 'unsent';
  }
}

/** Null when the caller may not see the counts, or they could not be loaded. */
export async function loadReviewStats(): Promise<ReviewStats | null> {
  if (!supabase) return null;
  const { data, error } = await supabase.rpc('review_stats');
  return error ? null : (data as ReviewStats);
}
