// Merges MedGemma's key points into the phone's own (E8-11, ADR-30). The word list always
// wins: an AI point is added only when the words it quotes were not already captured. The
// quote is found again in the transcript here, so a point from an older transcript, or one
// the server should have dropped, never shows. A point named like a word-list symptom gets
// that symptom's key, so the red-flag rules can see it; they can only raise the next step.
import type { AiPoint } from './consult';
import { extract, type Finding } from './extract';

// The same measurement filter as the server (keypoints.ts), checked again here (H1, H8).
const MEASURE = /\b(temperature|temp|blood pressure|pressure|bp|pulse|heart rate|breathing rate|respiratory rate|resp rate|oxygen|spo2|sats?|saturation|sugar|glucose|weight|kg|mmhg|degrees?)\b|°|%/i;
// A number said in words ("one eighty two over one twelve") counts as a number too, unless it is a duration.
const SPOKEN = /\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred)\b(?![\s-]*(?:(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety|hundred)[\s-]*)*(?:hours?|days?|weeks?|months?|years?)\b)/i;
const DURATION = /^(?:about |over |for )?\d{1,3}(?:\.\d)? ?(?:hours?|days?|weeks?|months?|years?)$/i;
const measurement = (p: AiPoint) => MEASURE.test(p.label) || MEASURE.test(p.value) || MEASURE.test(p.quote) || /\d/.test(p.label) || SPOKEN.test(p.label) || SPOKEN.test(p.value) || /\bover\b/i.test(p.quote) && SPOKEN.test(p.quote) || (/\d/.test(p.value) && !DURATION.test(p.value.trim()));

const slug = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '_').replace(/^_|_$/g, '').slice(0, 40);

/** Where the quote is in the transcript, ignoring case, commas and spacing; null if not said. */
export function findQuote(transcript: string, quote: string): [number, number] | null {
  const parts = quote.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
  if (parts.length === 0) return null;
  const esc = parts.map((p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
  const m = new RegExp(`(?<![\\p{L}\\p{N}])${esc.join('[^\\p{L}\\p{N}]+')}(?![\\p{L}\\p{N}])`, 'iu').exec(transcript);
  return m ? [m.index, m.index + m[0].length] : null;
}

export function mergeAiPoints(rules: Finding[], ai: AiPoint[], transcript: string): Finding[] {
  const out = [...rules];
  const ids = new Set(rules.map((f) => f.id));
  for (const p of ai) {
    if (measurement(p)) continue;
    const span = findQuote(transcript, p.quote);
    if (!span) continue;
    // Words the word list already turned into a key point: keep the word list's version.
    if (rules.some((f) => f.group === p.group && f.span[0] < span[1] && f.span[1] > span[0])) continue;
    const known = extract(p.label).findings.find((f) => f.group === p.group);
    // "Said no" for a word-list symptom is left to the word list, which reads negation itself:
    // a MedGemma "no" could hide a red flag that was really said (H28).
    if (known && !p.present) continue;
    const key = known?.key ?? `ai_${slug(p.label)}`;
    const id = `${p.group}:${key}`;
    if (ids.has(id)) continue;
    ids.add(id);
    out.push({ id, group: p.group, key, label: p.label, value: p.present ? p.value || 'Yes' : 'No', present: p.present, span, quote: transcript.slice(span[0], span[1]), source: 'medgemma' });
  }
  return out;
}
