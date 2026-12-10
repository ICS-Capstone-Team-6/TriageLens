// MedGemma key points merged with the word list (ADR-30). Made-up consultations only.
import { describe, expect, it } from 'vitest';
import { findQuote, mergeAiPoints } from './aiPoints';
import type { AiPoint } from './consult';
import { extract } from './extract';
import { DICTATION_RULES, flagsFor } from './rules';

const said = 'Patient says, the right eye is bleeding a lot since morning and she has a severe headache. She takes no medicines.';
const pt = (group: AiPoint['group'], label: string, quote: string, present = true): AiPoint => ({ group, label, value: present ? 'Yes' : 'No', present, quote });

describe('MedGemma key points', () => {
  it('finds a quote despite case, commas and spacing', () => {
    expect(findQuote(said, 'Patient says the RIGHT eye')).toEqual([0, 27]);
    expect(findQuote(said, 'left eye is bleeding')).toBeNull();
    expect(findQuote(said, 'eye is bleed')).toBeNull(); // whole words only
  });

  it('adds what the word list missed, marked as MedGemma', () => {
    const rules = extract(said).findings;
    const got = mergeAiPoints(rules, [pt('symptom', 'Morning onset', 'since morning')], said);
    const ai = got.find((f) => f.source === 'medgemma')!;
    expect(ai.label).toBe('Morning onset');
    expect(said.slice(...ai.span)).toBe('since morning');
  });

  it('never replaces or repeats a point the word list already has', () => {
    const rules = extract(said).findings;
    expect(rules.some((f) => f.key === 'headache')).toBe(true);
    const got = mergeAiPoints(rules, [pt('symptom', 'Severe headache', 'a severe headache'), pt('symptom', 'Headache', 'she has a severe', false)], said);
    expect(got.filter((f) => f.key === 'headache')).toHaveLength(1);
    expect(got.find((f) => f.key === 'headache')!.source).toBe('rules');
  });

  it('drops a point whose words are not in the transcript', () => {
    expect(mergeAiPoints([], [pt('history', 'Diabetes', 'she is diabetic')], said)).toEqual([]);
  });

  it('never takes a number, and leaves "said no" on a known symptom to the word list', () => {
    const t = 'Pressure was one eighty two over one twelve. He had a fit this morning.';
    const got = mergeAiPoints([], [
      { group: 'history', label: 'BP 182/112', value: 'Yes', present: true, quote: 'one eighty two over one twelve' },
      { group: 'complaint', label: 'High pressure', value: '182 over 112', present: true, quote: 'Pressure was one eighty two' },
      pt('symptom', 'Convulsions', 'had a fit this morning', false),
    ], t);
    expect(got).toEqual([]);
  });

  it('gives a word-list key to a point named like a known symptom, so rules can see it', () => {
    const t = 'He had a fit this morning and has not woken properly.';
    const got = mergeAiPoints(extract(t).findings, [pt('symptom', 'Convulsions', 'had a fit this morning')], t);
    expect(got.find((f) => f.source === 'medgemma')!.id).toBe('symptom:convulsions');
    // Whatever the draft rules make of it, an AI point can only add flags, never take one away.
    expect(flagsFor(got, DICTATION_RULES).length).toBeGreaterThanOrEqual(flagsFor(extract(t).findings, DICTATION_RULES).length);
  });
});
