// Offline key-point extraction from a consultation transcript (E8-11, ADR-29). Pure and
// fast, so it runs again on every live transcript update. It finds bio data, complaints,
// symptoms (with duration, and "no fever" kept as absent, never present), history, medicines
// the person takes, allergies and vitals. Every finding keeps the words it came from, so the
// worker can check it. Online, MedGemma reads the whole conversation again and adds what the
// rules missed; nothing here is a clinical judgement. Tests: extract.test.ts.
import { HISTORY, MEDICINES, SYMPTOMS, type Term } from './lexicon';
import { normaliseNumbers } from './numbers';

export type Group = 'bio' | 'complaint' | 'symptom' | 'history' | 'medicine' | 'allergy' | 'vital';
export const GROUPS: Group[] = ['bio', 'complaint', 'symptom', 'vital', 'history', 'medicine', 'allergy'];

export type VitalKey = 'bp' | 'pulse' | 'temp' | 'rr' | 'spo2' | 'weight' | 'glucose';

export interface Finding {
  id: string; // group:key, one per thing
  group: Group;
  key: string;
  label: string;
  value: string;
  present: boolean; // false for "no fever", "no known allergies"
  span: [number, number]; // in the original transcript
  quote: string;
  nums?: number[]; // vitals: the numbers read, e.g. [118, 76]
  readings?: { nums: number[]; span: [number, number]; quote: string }[]; // vitals: every reading said, in order
  check?: boolean; // vitals: a number was heard but cannot be a reading ("temperature 102"): ask the clinician
  source: 'rules' | 'medgemma' | 'edited';
}

export interface Extracted {
  findings: Finding[];
  missing: { key: string; label: string }[];
}

const NEGATION = /\b(?:no|not|denies|denied|deny|without|never|nor|free of|negative for|doesn't have|does not have|didn't have|hasn't had|has not had|no history of|no known)\b/g;
// A word like these between the negation and the term ends the negation: "no fever, has a cough".
const BREAKS = /\b(?:has|have|had|is|are|was|were|with|complains?|reports?|presents?|says|said|but|however|also|then|now)\b/;

const UNIT_WORDS: Record<string, number> = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, few: 3, several: 3, couple: 2 };

function words(list: string[]) {
  return new RegExp(`\\b(?:${list.join('|')})\\b`, 'g');
}

interface Ctx { raw: string; low: string; map: number[] }

function at(ctx: Ctx, s: number, e: number): { span: [number, number]; quote: string } {
  const a = ctx.map[s] ?? 0;
  const b = (ctx.map[Math.max(s, e - 1)] ?? a) + 1;
  return { span: [a, b], quote: ctx.raw.slice(a, b) };
}

function clauseStart(low: string, i: number): number {
  let s = 0;
  for (const m of low.slice(0, i).matchAll(/[.;!?]|\bbut\b|\bhowever\b/g)) s = (m.index ?? 0) + m[0].length;
  return s;
}

function negated(low: string, i: number): boolean {
  const from = Math.max(clauseStart(low, i), i - 70);
  const before = low.slice(from, i);
  let last = -1, end = -1;
  for (const m of before.matchAll(NEGATION)) { last = m.index ?? 0; end = last + m[0].length; }
  if (last < 0) return false;
  return !BREAKS.test(before.slice(end));
}

function durationAfter(low: string, i: number): string | null {
  const tail = low.slice(i, i + 60).split(/[.;!?]/)[0];
  const m = /^(?:\W+\w+){0,4}?\W*(?:for|since|x|over)\s+(?:about\s+|almost\s+|nearly\s+|more than\s+|the\s+)?(?:past\s+|last\s+)?(\d+(?:\.\d+)?|an?|one|two|three|four|five|six|seven|few|several|couple(?: of)?)\s*(day|week|month|year)s?\b/.exec(tail)
    ?? /^(?:\W+\w+){0,4}?\W*(\d+|an?|one|two|three|few)\s*(day|week|month|year)s?\s+ago\b/.exec(tail);
  if (m) {
    const n = /^\d/.test(m[1]) ? Number(m[1]) : UNIT_WORDS[m[1].replace(' of', '')] ?? 1;
    return `${n} ${m[2]}${n === 1 ? '' : 's'}`;
  }
  if (/^(?:\W+\w+){0,4}?\W*since (?:yesterday|last night)\b/.test(tail)) return '1 day';
  if (/^(?:\W+\w+){0,4}?\W*since last week\b/.test(tail)) return '1 week';
  return null;
}

function terms(ctx: Ctx, list: Term[], group: Group, out: Map<string, Finding>, withDuration: boolean) {
  const taken: [number, number][] = [];
  for (const term of list) {
    const re = words(term.says);
    for (const m of ctx.low.matchAll(re)) {
      const s = m.index ?? 0, e = s + m[0].length;
      if (taken.some(([a, b]) => s < b && e > a)) continue; // "cough blood" is not also "cough"
      taken.push([s, e]);
      const neg = negated(ctx.low, s);
      const dur = withDuration && !neg ? durationAfter(ctx.low, e) : null;
      const prev = out.get(`${group}:${term.key}`);
      const knownNot = /\bno known\s*$/.test(ctx.low.slice(Math.max(0, s - 12), s));
      const value = neg ? (knownNot ? 'None known' : 'No') : dur ?? 'Yes';
      // A present mention wins over an absent one, and one with a duration over one without.
      if (prev?.present && (neg || (prev.value !== 'Yes' && !dur))) continue;
      out.set(`${group}:${term.key}`, { id: `${group}:${term.key}`, group, key: term.key, label: term.label, value, present: !neg, ...at(ctx, s, e), source: 'rules' });
    }
  }
}

interface VitalRule { key: VitalKey; label: string; re: RegExp; unit: string; ok: (n: number[]) => boolean; show: (n: number[]) => string }

const N = '(\\d{1,3}(?:\\.\\d+)?)';
const GAP = "(?:\\s*(?:is|was|of|at|about|around|reading|reads|came|comes|to|be|'s|=|:|-|,)\\s*){0,4}\\s*";
const VITALS: VitalRule[] = [
  { key: 'bp', label: 'Blood pressure', unit: 'mmHg',
    re: new RegExp(`\\b(?:blood pressure|b\\.?\\s?p\\.?|pressure)${GAP}(\\d{2,3})\\s*(?:/|over|on|by)\\s*(\\d{2,3})\\b`, 'g'),
    ok: ([s, d]) => s >= 50 && s <= 260 && d >= 30 && d <= 160 && s > d, show: ([s, d]) => `${s}/${d}` },
  { key: 'pulse', label: 'Pulse', unit: 'per min',
    re: new RegExp(`\\b(?:pulse(?: rate)?|heart rate|hr|heart (?:is )?(?:beating|racing)(?: at)?)${GAP}${N}\\b`, 'g'),
    ok: ([n]) => n >= 20 && n <= 250, show: ([n]) => `${n}` },
  { key: 'temp', label: 'Temperature', unit: '°C',
    re: new RegExp(`\\b(?:temperature|temp)${GAP}${N}\\s*(?:°|degrees?|deg)?\\s*(?:c\\b|celsius\\b)?`, 'g'),
    ok: ([n]) => n >= 30 && n <= 45, show: ([n]) => `${n}` },
  { key: 'rr', label: 'Breathing rate', unit: 'per min',
    re: new RegExp(`\\b(?:respiratory rate|resp(?:iration)?s?(?: rate)?|rr|breathing(?: rate)?|breaths?)${GAP}${N}\\b|\\b${N}\\s*breaths? (?:per|a|in a) minute\\b`, 'g'),
    ok: ([n]) => n >= 4 && n <= 80, show: ([n]) => `${n}` },
  { key: 'spo2', label: 'Oxygen', unit: '%',
    re: new RegExp(`\\b(?:oxygen(?: saturation| level| sat(?:uration)?s?)?|o2(?: sat(?:uration)?s?)?|sp ?o2|sats?|saturation|saturating)${GAP}${N}\\s*(?:%|percent)?`, 'g'),
    ok: ([n]) => n >= 50 && n <= 100, show: ([n]) => `${n}` },
  { key: 'weight', label: 'Weight', unit: 'kg',
    re: new RegExp(`\\b(?:weight|weighs|weighing)${GAP}${N}\\s*(?:kg|kgs|kilos?|kilograms?)?|\\b${N}\\s*(?:kg|kgs|kilos?|kilograms?)\\b`, 'g'),
    ok: ([n]) => n >= 20 && n <= 300, show: ([n]) => `${n}` },
  { key: 'glucose', label: 'Blood sugar', unit: 'mmol/L',
    re: new RegExp(`\\b(?:blood sugar|blood glucose|glucose|sugar(?: level)?|rbs|fbs)${GAP}${N}\\s*(?:mmol(?:s| per litre| per liter|/l)?)?`, 'g'),
    ok: ([n]) => n >= 1 && n <= 40, show: ([n]) => `${n}` },
];

/** False when typed or heard numbers cannot be a reading of this vital ("pulse 960"). */
export function plausible(key: string, nums: number[]): boolean {
  const v = VITALS.find((x) => x.key === key);
  return !v || (nums.length > 0 && v.ok(nums));
}

function vitals(ctx: Ctx, out: Map<string, Finding>) {
  for (const v of VITALS) {
    const said: { nums: number[]; span: [number, number]; quote: string }[] = [];
    let odd: { raw: string; s: number; e: number } | null = null;
    for (const m of ctx.low.matchAll(v.re)) {
      const nums = m.slice(1).filter((x) => x !== undefined).map(Number);
      const s = m.index ?? 0;
      const e = s + m[0].trimEnd().length;
      if (!nums.length) continue;
      if (!v.ok(nums)) { odd ??= { raw: nums.join('/'), s, e }; continue; }
      const p = at(ctx, s, e);
      said.push({ nums, span: p.span, quote: p.quote });
    }
    if (said.length) {
      // Every reading is kept and shown; the rules flag on the worst one (H23).
      const last = said[said.length - 1];
      const shown = [...new Set(said.map((r) => v.show(r.nums)))];
      // A number that cannot be a reading is never dropped, even beside good ones ("temperature 37 ... 102"):
      // it stays in the value and asks for a check (H22).
      const value = `${shown.join(', then ')} ${v.unit}${odd ? `; also heard ${odd.raw}? check` : ''}`;
      out.set(`vital:${v.key}`, { id: `vital:${v.key}`, group: 'vital', key: v.key, label: v.label, value, present: true, nums: last.nums, readings: said, span: last.span, quote: last.quote, ...(odd ? { check: true } : {}), source: 'rules' });
    } else if (odd) {
      out.set(`vital:${v.key}`, { id: `vital:${v.key}`, group: 'vital', key: v.key, label: v.label, value: `${odd.raw}? check`, present: true, check: true, ...at(ctx, odd.s, odd.e), source: 'rules' });
    }
  }
  // A bare "118 over 76" with no word before it is still a blood pressure.
  if (!out.has('vital:bp')) {
    const m = /\b(\d{2,3})\s*(?:\/|over)\s*(\d{2,3})\b/.exec(ctx.low);
    if (m) {
      const nums = [Number(m[1]), Number(m[2])];
      if (VITALS[0].ok(nums)) out.set('vital:bp', { id: 'vital:bp', group: 'vital', key: 'bp', label: 'Blood pressure', value: `${nums[0]}/${nums[1]} mmHg`, present: true, nums, ...at(ctx, m.index, m.index + m[0].length), source: 'rules' });
      // "20 over 300" is not a blood pressure, but it may be a misheard one: ask (H22).
      else if (/\bover\b/.test(m[0])) out.set('vital:bp', { id: 'vital:bp', group: 'vital', key: 'bp', label: 'Blood pressure', value: `${nums[0]}/${nums[1]}? check`, present: true, check: true, ...at(ctx, m.index, m.index + m[0].length), source: 'rules' });
    }
  }
}

function bio(ctx: Ctx, out: Map<string, Finding>) {
  const age = /\b(\d{1,3})\s*-?\s*(?:years?|yrs?|year)\s*-?\s*old\b|\baged?\s+(\d{1,3})\b|\bage (?:is |of )?(\d{1,3})\b/.exec(ctx.low);
  if (age) {
    const n = Number(age[1] ?? age[2] ?? age[3]);
    if (n > 0 && n < 120) out.set('bio:age', { id: 'bio:age', group: 'bio', key: 'age', label: 'Age', value: `${n} years`, present: true, nums: [n], ...at(ctx, age.index, age.index + age[0].length), source: 'rules' });
  }
  const sex = /\b(man|male|gentleman|boy|husband|father|woman|female|lady|girl|wife|mother)\b/.exec(ctx.low);
  if (sex) {
    const male = /^(?:man|male|gentleman|boy|husband|father)$/.test(sex[1]);
    out.set('bio:sex', { id: 'bio:sex', group: 'bio', key: 'sex', label: 'Sex', value: male ? 'Male' : 'Female', present: true, ...at(ctx, sex.index, sex.index + sex[0].length), source: 'rules' });
  }
}

function complaint(ctx: Ctx, out: Map<string, Finding>) {
  const m = /\b(?:complain(?:s|ing|ed)? (?:of|about)|came (?:in )?(?:with|because of)|presents? with|presenting with|(?:main |chief )?complaint (?:is|was)|here (?:for|because of))\s+([^.;!?]{3,90})/.exec(ctx.low);
  if (!m) return;
  const s = (m.index ?? 0) + m[0].length - m[1].length;
  const text = ctx.raw.slice(ctx.map[s] ?? 0, (ctx.map[s + m[1].length - 1] ?? 0) + 1).trim();
  out.set('complaint:main', { id: 'complaint:main', group: 'complaint', key: 'main', label: 'Main complaint', value: text.charAt(0).toUpperCase() + text.slice(1), present: true, ...at(ctx, s, s + m[1].length), source: 'rules' });
}

function medicines(ctx: Ctx, out: Map<string, Finding>) {
  const none = /\b(?:not (?:on|taking) any (?:medicines?|medications?|drugs?|tablets?)|no (?:current |regular )?(?:medicines?|medications?|drugs?))\b/.exec(ctx.low);
  if (none) out.set('medicine:none', { id: 'medicine:none', group: 'medicine', key: 'none', label: 'Current medicines', value: 'None', present: false, ...at(ctx, none.index, none.index + none[0].length), source: 'rules' });
  for (const m of ctx.low.matchAll(words(MEDICINES))) {
    const s = m.index ?? 0;
    const name = m[0].replace(/\b\w/g, (c) => c.toUpperCase());
    const neg = negated(ctx.low, s);
    if (/allerg\w*\s+to\s+$/.test(ctx.low.slice(Math.max(0, s - 20), s))) continue; // an allergy, not a medicine taken
    out.set(`medicine:${m[0]}`, { id: `medicine:${m[0]}`, group: 'medicine', key: m[0], label: name, value: neg ? 'Not taking' : 'Mentioned', present: !neg, ...at(ctx, s, s + m[0].length), source: 'rules' });
  }
}

function allergies(ctx: Ctx, out: Map<string, Finding>) {
  const none = /\bno (?:known )?(?:drug )?allerg(?:y|ies)\b|\bnot allergic to anything\b|\bnkda\b/.exec(ctx.low);
  if (none) out.set('allergy:none', { id: 'allergy:none', group: 'allergy', key: 'none', label: 'Allergies', value: 'None known', present: false, ...at(ctx, none.index, none.index + none[0].length), source: 'rules' });
  for (const m of ctx.low.matchAll(/\ballerg(?:ic|y|ies) to ([a-z][a-z-]*(?: [a-z][a-z-]*)?)/g)) {
    const s = m.index ?? 0;
    const what = m[1].replace(/\s+(?:and|but|or|with)$/, '').replace(/\s+(?:and|but|or|with)\s.*$/, '');
    out.set(`allergy:${what}`, { id: `allergy:${what}`, group: 'allergy', key: what, label: 'Allergic to', value: what.charAt(0).toUpperCase() + what.slice(1), present: true, ...at(ctx, s, s + m[0].length), source: 'rules' });
  }
}

const EXPECTED: { id: string; key: string; label: string }[] = [
  { id: 'bio:age', key: 'age', label: 'Age' },
  { id: 'bio:sex', key: 'sex', label: 'Sex' },
  { id: 'vital:bp', key: 'bp', label: 'Blood pressure' },
  { id: 'vital:pulse', key: 'pulse', label: 'Pulse' },
  { id: 'vital:temp', key: 'temp', label: 'Temperature' },
  { id: 'vital:spo2', key: 'spo2', label: 'Oxygen' },
  { id: 'medicine:', key: 'medicines', label: 'Current medicines' },
  { id: 'allergy:', key: 'allergies', label: 'Allergies' },
];

export function extract(transcript: string): Extracted {
  const n = normaliseNumbers(transcript);
  const ctx: Ctx = { raw: transcript, low: n.text.toLowerCase(), map: n.map };
  const out = new Map<string, Finding>();
  bio(ctx, out);
  complaint(ctx, out);
  terms(ctx, SYMPTOMS, 'symptom', out, true);
  vitals(ctx, out);
  terms(ctx, HISTORY, 'history', out, false);
  medicines(ctx, out);
  allergies(ctx, out);
  const findings = [...out.values()].sort((a, b) => GROUPS.indexOf(a.group) - GROUPS.indexOf(b.group) || a.span[0] - b.span[0]);
  const missing = EXPECTED.filter((x) => !findings.some((f) => (x.id.endsWith(':') ? f.id.startsWith(x.id) : f.id === x.id))).map(({ key, label }) => ({ key, label }));
  return { findings, missing };
}
