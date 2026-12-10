// The consult in progress, kept while the worker leaves the dictation screen, for example to
// scan the person's chest X-ray, and brought back when they return (E8-11). Memory only: never
// IndexedDB, localStorage or sessionStorage, so the words still never reach the phone's
// storage (ADR-29). Gone when the app is closed, after a quiet spell, on sign-out, or when the
// worker clears the consult.
import type { EngineId } from './speech';

export interface ConsultDraft {
  text: string;
  phase: 'live' | 'review';
  typed: boolean;
  usedEngine: EngineId | 'typed';
  edits: Record<string, string>;
  removed: string[];
  at: number; // last change, ms
  since: number; // when these notes were first kept, shown on return so the worker can check the person
}

/** A draft no one has touched for this long is dropped, so the next person never sees it. */
export const DRAFT_TTL_MS = 2 * 60 * 60 * 1000;
let draft: ConsultDraft | null = null;

export function readDraft(now = Date.now()): ConsultDraft | null {
  if (draft && now - draft.at > DRAFT_TTL_MS) draft = null;
  return draft;
}
export function keepDraft(d: Omit<ConsultDraft, 'at' | 'since'>, now = Date.now()) {
  draft = d.text.trim() ? { ...d, at: now, since: draft?.since ?? now } : null;
}
export function clearDraft() { draft = null; }
