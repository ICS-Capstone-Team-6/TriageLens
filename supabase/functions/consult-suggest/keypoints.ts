// Key points from MedGemma when the phone is online (E8-11, ADR-30). The phone's word list
// still runs first and works offline; this only adds what it missed. Every point must quote
// words that are really in the transcript, or it is dropped: the model may name a thing in
// its own words, but it cannot add something nobody said. No vital signs: numbers stay with
// the phone's word list and range checks, so a dangerous reading is never shown as fine.
import { parseJsonObject } from './aggregate.ts';

export const KEYPOINTS_PROMPT_VERSION = 'keypoints-prompt-v1';
export const KP_GROUPS = ['complaint', 'symptom', 'history', 'medicine', 'allergy'] as const;
export type KpGroup = typeof KP_GROUPS[number];
export interface KeyPoint { group: KpGroup; label: string; value: string; present: boolean; quote: string }

export const KEYPOINTS_SYSTEM = `You help a health worker at a district clinic in Ghana write notes from a consultation transcript. The words came from speech recognition and may have mistakes or repeats.

List the key points that were said. Reply with one line of minified JSON only, with exactly this shape:
{"points":[{"group":"complaint"|"symptom"|"history"|"medicine"|"allergy","label":string,"value":string,"present":boolean,"quote":string}]}

Rules:
- Use only what is in the transcript. Never add anything that was not said.
- "quote" is the exact words from the transcript (3 to 12 words) that show the point. Copy them letter for letter.
- "label" is a short plain name, 1 to 4 words, for example "Bleeding in the eye", "Severe headache", "Internal bleeding".
- "value" is how long or how much if said (for example "3 days", "heavy"), otherwise "Yes".
- "present" is false when the person does not have it ("no fever").
- complaint: why they came. symptom: what they feel or what was seen. history: past illness, pregnancy, surgery. medicine: what they take now. allergy: what they react to.
- Do not list measurements such as temperature, blood pressure, pulse, breathing rate, oxygen or blood sugar.
- At most 25 points. Plain English. Do not use the words "diagnosis", "positive", "negative" or "healthy".`;

export function keypointMessages(transcript: string) {
  return [
    { role: 'system', content: KEYPOINTS_SYSTEM },
    { role: 'user', content: `Transcript:\n"""\n${transcript}\n"""` },
  ];
}

const FORBIDDEN = /\b(diagnos\w*|positive|negative|healthy)\b|you do not have/i;
const MEASURE = /\b(temperature|temp|blood pressure|pressure|bp|pulse|heart rate|breathing rate|respiratory rate|resp rate|oxygen|spo2|sats?|saturation|sugar|glucose|weight|kg|mmhg|degrees?)\b|°|%/i;
// A number said in words ("one eighty two over one twelve") counts as a number too, unless it is a duration.
const SPOKEN = /\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred)\b(?![\s-]*(?:(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred)[\s-]*)*(?:hours?|days?|weeks?|months?|years?)\b)/i;
/** A number is allowed only as a duration ("3 days"); any other number is a measurement. */
const DURATION = /^(?:about |over |for )?\d{1,3}(?:\.\d)? ?(?:hours?|days?|weeks?|months?|years?)$/i;
/** True when a point carries a measurement in any field: those stay with the phone's word list (H1, H8). */
export function isMeasurement(label: string, value: string, quote: string): boolean {
  return MEASURE.test(label) || MEASURE.test(value) || MEASURE.test(quote) || /\d/.test(label) || SPOKEN.test(label) || SPOKEN.test(value) || /\bover\b/i.test(quote) && SPOKEN.test(quote) || (/\d/.test(value) && !DURATION.test(value.trim()));
}
/** Lower case, letters and digits only, one space: so a quote matches despite commas or case. */
export const flat = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

/** Checks one model answer against the transcript; returns only the points that pass. */
export function checkPoints(raw: unknown, transcript: string): KeyPoint[] {
  const obj = parseJsonObject(raw) as { points?: unknown } | null;
  if (!obj || !Array.isArray(obj.points)) return [];
  const said = ` ${flat(transcript)} `;
  const seen = new Set<string>();
  const out: KeyPoint[] = [];
  for (const p of obj.points.slice(0, 40) as Record<string, unknown>[]) {
    if (!p || typeof p !== 'object') continue;
    const group = p.group as KpGroup;
    const label = typeof p.label === 'string' ? p.label.trim().replace(/\s+/g, ' ') : '';
    const value = typeof p.value === 'string' && p.value.trim() ? p.value.trim().slice(0, 40) : 'Yes';
    const quote = typeof p.quote === 'string' ? p.quote.trim() : '';
    const q = flat(quote);
    if (!KP_GROUPS.includes(group) || !label || label.length > 40 || !q || quote.length > 160) continue;
    if (!said.includes(` ${q} `)) continue; // not said: dropped
    if (FORBIDDEN.test(label) || FORBIDDEN.test(value)) continue;
    if (isMeasurement(label, value, quote)) continue; // measurements stay with the word list, any group
    const key = `${group}:${flat(label)}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({ group, label, value: p.present === false ? 'No' : value, present: p.present !== false, quote });
    if (out.length >= 25) break;
  }
  return out;
}
