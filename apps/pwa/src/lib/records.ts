// Saves one screening as a case plus one inference through Nana Yaw's RPCs, and reads
// them back for the monitoring page. Numbers only: no image, no name, no patient ID
// (ADR-10, ADR-19). Every record keeps model, threshold and preprocessing versions (FR-12).
import type { Screened } from '../inference/messages';
import { supabase } from './supabase';
import { SYMPTOMS, type Condition, type Symptom, type Zone } from './triage';

export const MODEL_NAME = 'cxr-tb-pneu';
export const MODEL_RUN = 'efficientnet_lite0_multitask_seed2_20261208T012008Z';
export const APP_BUILD = (import.meta.env.VITE_APP_BUILD as string | undefined) ?? 'dev';

export type AgeBand = '15-24' | '25-34' | '35-44' | '45-54' | '55-64' | '65+';

export interface SaveInput {
  ageBand: AgeBand;
  screened: Screened;
  zone: Zone;
  probability: number | null;
  pneumoniaProbability: number | null;
  conditionZones: Record<Condition, Zone>;
  /** Ticked symptoms (ADR-33); null when the worker did not ask. */
  symptoms: Symptom[] | null;
  /** What the image alone gave, before symptoms could raise it. */
  imageZones: Record<Condition, Zone>;
  thresholdsVersion: string;
  modelSha256: string;
  totalMs: number;
}

/** `caseId` is chosen by the caller so a referral can point at the same case (E10-03). */
export async function saveScreening(s: SaveInput, caseId: string = crypto.randomUUID()): Promise<boolean> {
  if (!supabase) return false;
  // Not asked stays an empty object, so it is never read as "no symptoms".
  const symptoms = s.symptoms ? Object.fromEntries(SYMPTOMS.map((k) => [k, s.symptoms!.includes(k)])) : {};
  const { error: caseError } = await supabase.rpc('save_case', {
    p_case: { id: caseId, age_band: s.ageBand, symptoms, status: 'open', notes: 'M2 slice screening', client_version: 1 },
  });
  if (caseError) return false;
  const { error } = await supabase.rpc('append_inference', {
    p_inference: {
      id: crypto.randomUUID(),
      case_id: caseId,
      model_name: MODEL_NAME,
      model_version: MODEL_RUN,
      thresholds_version: s.thresholdsVersion,
      outputs: {
        tb_logit: s.screened.logit,
        tb_probability: s.probability,
        pneumonia_logit: s.screened.pneumoniaLogit,
        pneumonia_probability: s.pneumoniaProbability,
        condition_zones: s.conditionZones,
        image_zones: s.imageZones,
        input_stats: s.screened.stats,
      },
      zone: s.zone,
      quality_scores: s.screened.quality,
      latency_ms: Math.round(s.totalMs),
      device_info: {
        preprocess: s.screened.preprocess,
        app_build: APP_BUILD,
        model_sha256: s.modelSha256,
        threads: s.screened.threads,
        timings: s.screened.timings,
      },
    },
  });
  return !error;
}

export interface InferenceRow {
  id: string;
  created_at: string;
  model_version: string;
  thresholds_version: string;
  zone: Zone;
  latency_ms: number;
  outputs: {
    tb_logit?: number | null;
    tb_probability?: number | null;
    pneumonia_logit?: number | null;
    pneumonia_probability?: number | null;
    condition_zones?: Record<string, string>;
    input_stats?: Record<string, number> | null;
  };
  quality_scores: { passed?: boolean; reason?: string | null };
  /** The case's symptom answers (ADR-33). Missing or empty means the question was not asked. */
  symptoms?: Record<string, boolean> | null;
  device_info: { preprocess?: string; app_build?: string; timings?: { model_ms?: number } };
}

/** Latest inferences for the signed-in member's clinic (at most `limit` cases). */
export async function loadInferences(limit = 100): Promise<InferenceRow[] | null> {
  if (!supabase) return null;
  const { data: cases, error } = await supabase.rpc('list_cases', { p_limit: limit, p_offset: 0 });
  if (error || !Array.isArray(cases)) return null;
  const rows: InferenceRow[] = [];
  for (const c of cases as { id: string }[]) {
    const { data } = await supabase.rpc('get_case', { p_case_id: c.id });
    const got = data as { case?: { symptoms?: Record<string, boolean> | null }; inferences?: InferenceRow[] } | null;
    const inf = got?.inferences;
    if (Array.isArray(inf)) rows.push(...inf.map((i) => ({ ...i, symptoms: got?.case?.symptoms ?? null })));
  }
  return rows.sort((a, b) => b.created_at.localeCompare(a.created_at));
}
