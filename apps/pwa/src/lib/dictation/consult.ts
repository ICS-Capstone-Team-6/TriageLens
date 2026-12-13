// Talks to the clinician-only suggestion function and saves the clinician's decision
// (E8-11, ADR-29). The shapes mirror supabase/functions/consult-suggest/aggregate.ts.
import { supabase } from '../supabase';
import { DICTATION_RULES } from './rules';
import type { EngineId } from './speech';

export type Action = 'refer_urgently' | 'refer' | 'manage_here';
export interface Condition { name: string; reasons: string[]; against: string[] }
export interface Medicine { name: string; dose: string; route: string; frequency: string; duration: string; for: string; cautions: string[] }
export interface AiNotes {
  age: string | null; sex: string | null; complaints: string[];
  symptoms: { name: string; present: boolean; duration: string | null; evidence: string }[];
  history: { item: string; evidence: string }[];
  current_medicines: string[]; allergies: string[];
  vitals: { name: string; value: string; evidence: string }[];
}
export interface Suggestion {
  runs: number; asked: number;
  notes: AiNotes | null;
  conditions: { item: Condition; agree: number }[];
  nextStep: { action: Action; agree: number; split?: Record<Action, number>; reason: string; services: string[]; tests: string[] } | null;
  medicines: { item: Medicine; agree: number }[];
  redFlags: string[]; missing: string[]; wordingFlag: boolean;
}

export type SuggestResult =
  | { ok: true; suggestion: Suggestion; modelVersion: string; promptVersion: string }
  | { ok: false; error: 'offline' | 'not_configured' | 'not_clinician' | 'no_answer' | 'failed' }
  | { ok: false; error: 'rate_limited'; retryAfter: number }; // seconds to wait (per-user limit)

export interface SuggestInput { transcript: string; notes: { label: string; value: string }[]; ageBand: string | null }

export interface MedDecision { name: string; agree: number; choice: 'approved' | 'rejected' | 'changed'; dose?: string; reason?: string }
export interface Decision {
  id: string;
  caseId: string | null;
  engine: EngineId | 'typed';
  modelVersion: string; promptVersion: string;
  runs: number; asked: number;
  nextStep: Action | 'none';
  conditions: { name: string; agree: number; choice: 'kept' | 'rejected' }[];
  medicines: MedDecision[];
  added: string[]; // medicines the clinician added
  note: string;
  // For the automation-bias audit (H25): what the phone's rules and the AI said before the clinician chose.
  rulesStep: 'refer' | 'tb_test' | 'none_found' | 'no_rules';
  aiStep: { action: Action; agree: number; split?: Record<Action, number> } | null;
}

/** A key point MedGemma heard (ADR-30). The quote was checked against the transcript on the server. */
export interface AiPoint { group: 'complaint' | 'symptom' | 'history' | 'medicine' | 'allergy'; label: string; value: string; present: boolean; quote: string }
export type ExtractResult =
  | { ok: true; points: AiPoint[]; modelVersion: string; promptVersion: string }
  | { ok: false; error: 'offline' | 'not_configured' | 'rate_limited' | 'failed' };

export interface ConsultDeps {
  /** Key points from MedGemma when online, for any signed-in worker (ADR-30). Missing in older tests. */
  extract?(transcript: string): Promise<ExtractResult>;
  isClinician(): Promise<boolean>;
  warm(): Promise<void>;
  suggest(i: SuggestInput): Promise<SuggestResult>;
  save(d: Decision): Promise<boolean>;
}

/** What is stored: names, doses and agreement only. Never the transcript (ADR-29). */
export function decisionRow(d: Decision) {
  return {
    id: d.id, case_id: d.caseId, model_version: d.modelVersion, prompt_version: d.promptVersion,
    rules_version: DICTATION_RULES?.version ?? 'none', asr_engine: d.engine, runs: d.runs, asked: d.asked, next_step: d.nextStep,
    suggested: {
      conditions: d.conditions.map(({ name, agree }) => ({ name, agree })), medicines: d.medicines.map(({ name, agree }) => ({ name, agree })),
      ai_step: d.aiStep, rules_step: d.rulesStep, rules_status: DICTATION_RULES?.status ?? 'none',
    },
    decision: {
      conditions: d.conditions.map(({ name, choice }) => ({ name, choice })),
      medicines: d.medicines.map(({ name, choice, dose, reason }) => ({ name, choice, ...(dose ? { dose } : {}), ...(reason ? { reason } : {}) })),
      added: d.added, note: d.note.slice(0, 500),
    },
  };
}

export const realConsult: ConsultDeps = {
  async isClinician() {
    if (!supabase) return false;
    const { data } = await supabase.rpc('my_role');
    return (data as { clinician?: boolean } | null)?.clinician === true;
  },
  async warm() {
    if (!supabase || !navigator.onLine) return;
    await supabase.functions.invoke('consult-suggest', { body: { action: 'warm' } }).catch(() => {});
  },
  async extract(transcript) {
    if (!navigator.onLine) return { ok: false, error: 'offline' };
    if (!supabase) return { ok: false, error: 'not_configured' };
    const { data, error } = await supabase.functions.invoke('consult-suggest', { body: { action: 'extract', transcript } });
    if (error) {
      const status = (error as { context?: { status?: number } }).context?.status;
      return { ok: false, error: status === 429 ? 'rate_limited' : status === 503 ? 'not_configured' : 'failed' };
    }
    const d = data as { points?: AiPoint[]; modelVersion?: string; promptVersion?: string };
    if (!Array.isArray(d?.points) || !d.modelVersion || !d.promptVersion) return { ok: false, error: 'failed' };
    return { ok: true, points: d.points, modelVersion: d.modelVersion, promptVersion: d.promptVersion };
  },
  async suggest(input) {
    if (!navigator.onLine) return { ok: false, error: 'offline' };
    if (!supabase) return { ok: false, error: 'not_configured' };
    const { data, error } = await supabase.functions.invoke('consult-suggest', { body: { action: 'suggest', ...input } });
    if (error) {
      const ctx = (error as { context?: { status?: number; headers?: Headers } }).context;
      const status = ctx?.status;
      if (status === 429) return { ok: false, error: 'rate_limited', retryAfter: Number(ctx?.headers?.get('retry-after')) || 3600 };
      return { ok: false, error: status === 403 ? 'not_clinician' : status === 503 ? 'not_configured' : status === 502 ? 'no_answer' : 'failed' };
    }
    const d = data as { suggestion?: Suggestion; modelVersion?: string; promptVersion?: string };
    if (!d?.suggestion || !d.modelVersion || !d.promptVersion) return { ok: false, error: 'failed' };
    return { ok: true, suggestion: d.suggestion, modelVersion: d.modelVersion, promptVersion: d.promptVersion };
  },
  async save(d) {
    if (!supabase) return false;
    const { error } = await supabase.rpc('save_consult_decision', { p: decisionRow(d) });
    return !error;
  },
};
