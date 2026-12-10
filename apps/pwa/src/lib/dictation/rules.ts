// Offline next step from the extracted notes (E8-11, ADR-29). Reads a versioned rules file
// (rules.v0.json), never values in code, like the thresholds and referral rules. Red flags
// suggest a referral and the services it needs; the TB symptom screen suggests a TB test.
// With no flag it never says "all clear": uncertainty moves toward refer (TRD 7.2), and a
// clinician decides. Tests: rules.test.ts.
import { SERVICE_TAGS, type ServiceTag } from '../referral/rules';
import type { Finding, VitalKey } from './extract';
import { draftRulesOn } from './flags';
import file from './rules.v0.json';

export type Level = 'red' | 'watch';

interface VitalRule { vital: VitalKey; index: number; below?: number; atLeast?: number; level: Level; label: string; needs: ServiceTag[] }
interface SymptomRule { any: string[]; all: boolean; level: Level; label: string; needs: ServiceTag[] }

export interface DictationRules {
  version: string;
  status: 'demo_draft' | 'signed_off';
  vitals: VitalRule[];
  symptoms: SymptomRule[];
  tbScreen: { any: string[]; label: string; needs: ServiceTag[]; basis: string };
}

const isTags = (v: unknown): v is ServiceTag[] => Array.isArray(v) && v.every((t) => (SERVICE_TAGS as readonly unknown[]).includes(t));
const VITAL_KEYS = ['bp', 'pulse', 'temp', 'rr', 'spo2', 'weight', 'glucose'];

/** Null for a malformed file: then no flags are shown and the screen says the rules are missing. */
export function parseDictationRules(raw: unknown): DictationRules | null {
  const f = raw as Record<string, unknown> | null;
  if (!f || typeof f.version !== 'string' || (f.status !== 'demo_draft' && f.status !== 'signed_off')) return null;
  if (f.status === 'signed_off' && (!f.signed_off_by || !f.signed_off_on)) return null;
  if (!Array.isArray(f.vitals) || !Array.isArray(f.symptoms)) return null;
  const vitals: VitalRule[] = [];
  for (const v of f.vitals as Record<string, unknown>[]) {
    const below = v.below === undefined ? undefined : Number(v.below);
    const atLeast = v.at_least === undefined ? undefined : Number(v.at_least);
    if (!VITAL_KEYS.includes(v.vital as string) || (below === undefined) === (atLeast === undefined)) return null;
    if ((below !== undefined && !Number.isFinite(below)) || (atLeast !== undefined && !Number.isFinite(atLeast))) return null;
    if ((v.level !== 'red' && v.level !== 'watch') || typeof v.label !== 'string' || !isTags(v.needs)) return null;
    if (v.level === 'red' && v.needs.length === 0) return null; // a referral must say what it needs
    vitals.push({ vital: v.vital as VitalKey, index: Number(v.index ?? 0), below, atLeast, level: v.level, label: v.label, needs: v.needs });
  }
  const symptoms: SymptomRule[] = [];
  for (const s of f.symptoms as Record<string, unknown>[]) {
    if (!Array.isArray(s.any) || !s.any.length || (s.level !== 'red' && s.level !== 'watch') || typeof s.label !== 'string' || !isTags(s.needs)) return null;
    symptoms.push({ any: s.any as string[], all: s.all === true, level: s.level, label: s.label, needs: s.needs });
  }
  const tb = f.tb_screen as Record<string, unknown> | undefined;
  if (!tb || !Array.isArray(tb.any) || typeof tb.label !== 'string' || !isTags(tb.needs) || typeof tb.basis !== 'string') return null;
  return { version: f.version, status: f.status, vitals, symptoms, tbScreen: { any: tb.any as string[], label: tb.label, needs: tb.needs, basis: tb.basis } };
}

/** An unsigned demo draft is only used where demo features are on; elsewhere the screen says the rules are missing. */
export function usableRules(r: DictationRules | null, draftsAllowed: boolean): DictationRules | null {
  return r && (r.status === 'signed_off' || draftsAllowed) ? r : null;
}
const PARSED = parseDictationRules(file);
export const DICTATION_RULES = usableRules(PARSED, draftRulesOn);
/** Why there are no rules: 'off' is a good demo draft held back until a clinician signs it off; 'broken' is a bad file. */
export function rulesState(parsed: DictationRules | null, usable: DictationRules | null): 'ok' | 'off' | 'broken' {
  return usable ? 'ok' : parsed ? 'off' : 'broken';
}
export const RULES_STATE = rulesState(PARSED, DICTATION_RULES);

export interface Flag { findingId: string | null; label: string; level: Level; needs: ServiceTag[] }

export type NextStep =
  | { kind: 'refer'; reasons: Flag[]; needs: ServiceTag[] }
  | { kind: 'tb_test'; reasons: Flag[]; needs: ServiceTag[] }
  | { kind: 'none_found' }
  | { kind: 'no_rules' };

/** Flags on vitals and symptoms. Only present findings count; "no fever" never raises a flag. */
export function flagsFor(findings: Finding[], rules: DictationRules | null): Flag[] {
  if (!rules) return [];
  const flags: Flag[] = [];
  for (const f of findings) {
    if (f.group !== 'vital' || !f.present) continue;
    // A number heard but outside what a reading can be: never silently dropped (H22).
    const check: Flag = { findingId: f.id, label: `${f.label}: check the reading`, level: 'watch', needs: [] };
    if (!f.nums) { if (f.check) flags.push(check); continue; }
    // Every reading said counts, so "85 over 50 ... repeated 120 over 80" still flags the 85 (H23).
    // The worst level per vital: a red flag hides the matching watch flag.
    const readings = f.readings?.length ? f.readings.map((r) => r.nums) : [f.nums];
    const hits = rules.vitals.filter((r) => r.vital === f.key).filter((r) => readings.some((nums) => {
      const n = nums[r.index];
      if (n === undefined) return false;
      return r.below !== undefined ? n < r.below : n >= (r.atLeast as number);
    }));
    const red = hits.filter((h) => h.level === 'red');
    for (const h of red.length ? red : hits.slice(0, 1)) flags.push({ findingId: f.id, label: h.label, level: h.level, needs: h.needs });
    if (f.check && !red.length) flags.push(check);
  }
  const has = (k: string) => findings.find((f) => f.group === 'symptom' && f.key === k && f.present);
  for (const r of rules.symptoms) {
    const found = r.any.map(has).filter((x): x is Finding => Boolean(x));
    if (r.all ? found.length === r.any.length : found.length > 0) flags.push({ findingId: found[0].id, label: r.label, level: r.level, needs: r.needs });
  }
  return flags;
}

export function nextStep(findings: Finding[], rules: DictationRules | null): NextStep {
  if (!rules) return { kind: 'no_rules' };
  const flags = flagsFor(findings, rules);
  const red = flags.filter((f) => f.level === 'red');
  const tb = rules.tbScreen.any.filter((k) => findings.some((f) => f.group === 'symptom' && f.key === k && f.present));
  const tbFlag: Flag | null = tb.length ? { findingId: `symptom:${tb[0]}`, label: rules.tbScreen.label, level: 'watch', needs: rules.tbScreen.needs } : null;
  const union = (fs: Flag[]) => [...new Set(fs.flatMap((f) => f.needs))];
  if (red.length) {
    const reasons = tbFlag ? [...red, tbFlag] : red;
    return { kind: 'refer', reasons, needs: union(reasons) };
  }
  if (tbFlag) return { kind: 'tb_test', reasons: [tbFlag], needs: tbFlag.needs };
  return { kind: 'none_found' };
}
