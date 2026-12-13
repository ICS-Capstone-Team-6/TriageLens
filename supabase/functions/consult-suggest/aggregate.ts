// Merges several MedGemma answers into one view with agreement counts (E8-11, ADR-29).
// "Agreement" is how many of the runs named the same item. It is shown as "4 of 5 runs",
// never as a percentage, because it is not a tested probability. Pure: aggregate.test.ts.
import { SERVICE_TAGS } from './prompt.ts';

export interface Run {
  notes: {
    age: string | null; sex: string | null; complaints: string[];
    symptoms: { name: string; present: boolean; duration: string | null; evidence: string }[];
    history: { item: string; evidence: string }[];
    current_medicines: string[]; allergies: string[];
    vitals: { name: string; value: string; evidence: string }[];
  };
  possible_conditions: { name: string; reasons: string[]; against: string[] }[];
  next_step: { action: 'refer_urgently' | 'refer' | 'manage_here'; reason: string; services_needed: string[]; tests: string[] };
  medicines_to_consider: { name: string; dose: string; route: string; frequency: string; duration: string; for: string; cautions: string[] }[];
  red_flags: string[];
  missing_information: string[];
}

export interface Agreed<T> { item: T; agree: number }

export interface Suggestion {
  runs: number; // runs that gave a usable answer
  asked: number; // runs asked for
  notes: Run['notes'] | null;
  conditions: Agreed<{ name: string; reasons: string[]; against: string[] }>[];
  // The most urgent action any answer gave (TRD 7.2), with how many gave each action.
  nextStep: { action: Run['next_step']['action']; agree: number; split: Record<Run['next_step']['action'], number>; reason: string; services: string[]; tests: string[] } | null;
  medicines: Agreed<{ name: string; dose: string; route: string; frequency: string; duration: string; for: string; cautions: string[] }>[];
  redFlags: string[];
  missing: string[];
  wordingFlag: boolean; // the model used a TRD 7.3 word; that text was hidden
}

const QUALIFIERS = /^(?:(?:suspected|possible|probable|likely|presumptive|presumed|rule out|r\/o|acute)\s+)+/;
export function conditionKey(name: string): string {
  return name.toLowerCase().replace(/\([^)]*\)/g, '').replace(QUALIFIERS, '').replace(/[^a-z0-9 ]+/g, ' ').replace(/\s+/g, ' ').trim()
    .replace(/^pulmonary tuberculosis$|^tuberculosis$|^pulmonary tb$|^tb$/, 'tuberculosis');
}
export function medicineKey(name: string): string {
  return name.toLowerCase().replace(/\([^)]*\)/g, '').replace(/\b\d.*$/, '').replace(/[^a-z /+-]+/g, ' ').replace(/\s+/g, ' ').trim();
}

// TRD 7.3 wording. "Diagnosis" becomes the neutral "assessment". Any other forbidden word
// (positive, negative, healthy, "you do not have", "no disease") hides the whole text: a swap
// could turn it into reassurance or corrupt a clinical term, so it is never shown (H26).
const SWAP: [RegExp, string][] = [
  [/\bdiagnos(?:is|es)\b/gi, 'assessment'],
  [/\bdiagnosed\b/gi, 'found'],
];
const HIDE = /\b(?:positive|negative|healthy|you do not have|you don't have|no disease|disease[- ]free|all[- ]clear|ruled out|rules out)\b/i;
export function cleanWords(s: string): { text: string; fixed: boolean } {
  if (HIDE.test(s)) return { text: '', fixed: true };
  let fixed = false;
  let text = s;
  for (const [re, by] of SWAP) text = text.replace(re, () => { fixed = true; return by; });
  return { text, fixed };
}

/** Deep-cleans every string in a value. */
function clean<T>(v: T, flag: { fixed: boolean }): T {
  if (typeof v === 'string') { const c = cleanWords(v); if (c.fixed) flag.fixed = true; return c.text as T; }
  if (Array.isArray(v)) return v.map((x) => clean(x, flag)).filter((x) => x !== '') as T; // hidden text drops out of lists
  if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, clean(x, flag)])) as T;
  return v;
}

/**
 * Small models sometimes slip on JSON structure: an object closed too early, or an extra
 * closing bracket. This only drops closing brackets that do not match, and adds missing ones
 * at the end. It never adds or changes content; the shape check below still decides.
 */
export function repairJson(s: string): string | null {
  const start = s.indexOf('{');
  if (start < 0) return null;
  const out: string[] = [];
  const stack: string[] = [];
  let inStr = false, esc = false;
  for (let i = start; i < s.length; i++) {
    const c = s[i];
    if (inStr) {
      out.push(c);
      if (esc) esc = false; else if (c === '\\') esc = true; else if (c === '"') inStr = false;
      continue;
    }
    if (c === '"') { inStr = true; out.push(c); continue; }
    if (c === '{' || c === '[') { stack.push(c === '{' ? '}' : ']'); out.push(c); continue; }
    if (c === '}' || c === ']') {
      if (stack[stack.length - 1] !== c) continue; // a stray closer: drop it
      if (stack.length === 1 && /^\s*,\s*"/.test(s.slice(i + 1))) continue; // closed too early, more keys follow
      stack.pop(); out.push(c);
      if (!stack.length) break;
      continue;
    }
    out.push(c);
  }
  if (inStr) return null;
  while (stack.length) out.push(stack.pop()!);
  return out.join('');
}

// Filler the model writes instead of leaving a list empty.
const FILLER = /^(?:none|nil|n\/a|na|not stated|not specified|none specified|none known|unknown|-|no known drug allergies|not applicable)\.?$/i;
const strings = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string' && x.trim() !== '' && !FILLER.test(x.trim())) : []);

/** The JSON object in a model answer. Models sometimes wrap it in a code fence or a sentence: take the outermost object. */
export function parseJsonObject(raw: unknown): unknown {
  if (typeof raw !== 'string') return raw;
  const a = raw.indexOf('{'), b = raw.lastIndexOf('}');
  if (a < 0 || b <= a) return null;
  try { return JSON.parse(raw.slice(a, b + 1)); } catch {
    const fixed = repairJson(raw);
    try { return fixed ? JSON.parse(fixed) : null; } catch { return null; }
  }
}

/** A run is usable only if it has the required shape; anything else is dropped, not guessed. */
export function parseRun(raw: unknown): Run | null {
  const o = parseJsonObject(raw) as Partial<Run> | null;
  if (!o || typeof o !== 'object' || !o.notes || !Array.isArray(o.possible_conditions) || !o.next_step || !Array.isArray(o.medicines_to_consider)) return null;
  if (!['refer_urgently', 'refer', 'manage_here'].includes(o.next_step.action as string)) return null;
  o.next_step.services_needed = strings(o.next_step.services_needed).filter((s) => (SERVICE_TAGS as readonly string[]).includes(s));
  o.next_step.tests = strings(o.next_step.tests);
  o.next_step.reason = typeof o.next_step.reason === 'string' ? o.next_step.reason : '';
  o.red_flags = strings(o.red_flags);
  o.missing_information = strings(o.missing_information);
  o.possible_conditions = o.possible_conditions.filter((c) => c && typeof c.name === 'string' && c.name.trim())
    .map((c) => ({ name: c.name, reasons: strings(c.reasons), against: strings(c.against) }));
  o.medicines_to_consider = o.medicines_to_consider.filter((m) => m && typeof m.name === 'string' && m.name.trim())
    .map((m) => ({ name: m.name, dose: String(m.dose ?? ''), route: String(m.route ?? ''), frequency: String(m.frequency ?? ''), duration: String(m.duration ?? ''), for: String(m.for ?? ''), cautions: strings(m.cautions) }));
  const n = o.notes as Partial<Run['notes']>;
  o.notes = {
    age: typeof n.age === 'string' ? n.age : null, sex: typeof n.sex === 'string' ? n.sex : null,
    complaints: strings(n.complaints), current_medicines: strings(n.current_medicines), allergies: strings(n.allergies),
    symptoms: Array.isArray(n.symptoms) ? n.symptoms.filter((x) => x && typeof x.name === 'string').map((x) => ({ name: x.name, present: x.present !== false, duration: typeof x.duration === 'string' ? x.duration : null, evidence: String(x.evidence ?? '') })) : [],
    history: Array.isArray(n.history) ? n.history.filter((x) => x && typeof x.item === 'string').map((x) => ({ item: x.item, evidence: String(x.evidence ?? '') })) : [],
    vitals: Array.isArray(n.vitals) ? n.vitals.filter((x) => x && typeof x.name === 'string' && x.value != null).map((x) => ({ name: x.name, value: String(x.value), evidence: String(x.evidence ?? '') })) : [],
  };
  return o as Run;
}

const ORDER: Run['next_step']['action'][] = ['refer_urgently', 'refer', 'manage_here'];

export function aggregate(raws: unknown[]): Suggestion {
  const flag = { fixed: false };
  const runs = raws.map(parseRun).filter((r): r is Run => r !== null).map((r) => clean(r, flag));
  const empty: Suggestion = { runs: 0, asked: raws.length, notes: null, conditions: [], nextStep: null, medicines: [], redFlags: [], missing: [], wordingFlag: flag.fixed };
  if (!runs.length) return empty;

  const conds = new Map<string, { item: Run['possible_conditions'][number]; agree: number; rankSum: number }>();
  runs.forEach((r) => {
    const seen = new Set<string>();
    r.possible_conditions.forEach((c, rank) => {
      const k = conditionKey(c.name);
      if (!k || seen.has(k)) return;
      seen.add(k);
      const cur = conds.get(k);
      if (cur) { cur.agree++; cur.rankSum += rank; } else conds.set(k, { item: c, agree: 1, rankSum: rank });
    });
  });
  // Items a run did not name count as ranked last, so a rarely named item never jumps ahead.
  const conditions = [...conds.values()]
    .map((c) => ({ ...c, mean: (c.rankSum + (runs.length - c.agree) * 5) / runs.length }))
    .sort((a, b) => b.agree - a.agree || a.mean - b.mean)
    .map(({ item, agree }) => ({ item, agree }));

  const meds = new Map<string, { item: Run['medicines_to_consider'][number]; agree: number }>();
  runs.forEach((r) => {
    const seen = new Set<string>();
    for (const m of r.medicines_to_consider) {
      const k = medicineKey(m.name);
      if (!k || seen.has(k)) continue;
      seen.add(k);
      const cur = meds.get(k);
      if (cur) { cur.agree++; for (const c of m.cautions) if (!cur.item.cautions.some((x) => x.toLowerCase() === c.toLowerCase())) cur.item.cautions.push(c); } else meds.set(k, { item: { ...m, cautions: [...m.cautions] }, agree: 1 });
    }
  });
  const medicines = [...meds.values()].sort((a, b) => b.agree - a.agree);

  // Next step: the most urgent action any answer gave, never a majority vote, so two
  // "refer urgently" answers are not outvoted by three "manage here" (TRD 7.2, H25).
  const counts = ORDER.map((a) => runs.filter((r) => r.next_step.action === a).length);
  const best = counts.findIndex((c) => c > 0);
  const action = ORDER[best];
  const split = Object.fromEntries(ORDER.map((a, i) => [a, counts[i]])) as Record<Run['next_step']['action'], number>;
  const withAction = runs.filter((r) => r.next_step.action === action);
  const svc = new Map<string, number>();
  withAction.forEach((r) => new Set(r.next_step.services_needed).forEach((s) => svc.set(s, (svc.get(s) ?? 0) + 1)));
  const services = [...svc.entries()].filter(([, n]) => n * 2 >= withAction.length).sort((a, b) => b[1] - a[1]).map(([s]) => s);
  const tests = [...new Set(withAction.flatMap((r) => r.next_step.tests))].slice(0, 6);

  const uniq = (xs: string[]) => {
    const seen = new Set<string>();
    return xs.filter((x) => { const k = x.toLowerCase().trim(); if (!k || seen.has(k)) return false; seen.add(k); return true; });
  };

  return {
    runs: runs.length,
    asked: raws.length,
    notes: runs[0].notes,
    conditions,
    nextStep: { action, agree: counts[best], split, reason: withAction[0].next_step.reason, services, tests },
    medicines,
    redFlags: uniq(runs.flatMap((r) => r.red_flags)).slice(0, 8),
    missing: uniq(runs.flatMap((r) => r.missing_information)).slice(0, 8),
    wordingFlag: flag.fixed,
  };
}
