// Offline next step (E8-11): red flags refer, the TB screen suggests a test, nothing reassures.
import { describe, expect, it } from 'vitest';
import { extract, plausible } from './extract';
import { DICTATION_RULES, flagsFor, nextStep, parseDictationRules, usableRules } from './rules';
import file from './rules.v0.json';

const step = (t: string) => nextStep(extract(t).findings, DICTATION_RULES);

describe('rules.v0.json (ADR-29)', () => {
  it('parses and is still a demo draft until a clinician signs it off', () => {
    expect(DICTATION_RULES?.status).toBe('demo_draft');
  });
  it('refuses a malformed file, a red rule with no services, or a sign-off with no name', () => {
    expect(parseDictationRules({ ...file, vitals: [{ vital: 'spo2', below: 90, level: 'red', label: 'x', needs: [] }] })).toBeNull();
    expect(parseDictationRules({ ...file, vitals: [{ vital: 'spo2', level: 'red', label: 'x', needs: ['oxygen'] }] })).toBeNull();
    expect(parseDictationRules({ ...file, status: 'signed_off' })).toBeNull();
    expect(parseDictationRules({ ...file, vitals: [{ vital: 'spo2', below: 90, level: 'red', label: 'x', needs: ['magic'] }] })).toBeNull();
    expect(parseDictationRules(null)).toBeNull();
  });
});

describe('next step', () => {
  it('low oxygen suggests a referral to a place with oxygen', () => {
    const s = step('Oxygen 86 percent, breathing 32 a minute.');
    expect(s.kind).toBe('refer');
    if (s.kind === 'refer') expect(s.needs).toEqual(expect.arrayContaining(['oxygen', 'inpatient']));
  });
  it('the TB symptom screen suggests a TB test', () => {
    const s = step('Cough for three weeks and night sweats. BP 120/80, pulse 80.');
    expect(s.kind).toBe('tb_test');
    if (s.kind === 'tb_test') expect(s.needs).toEqual(['tb_rapid_test']);
  });
  it('a red flag with TB symptoms refers and keeps the TB test in the needs', () => {
    const s = step('Coughing blood for a week. Oxygen 95%.');
    expect(s.kind).toBe('refer');
    if (s.kind === 'refer') expect(s.needs).toEqual(expect.arrayContaining(['chest_xray', 'tb_rapid_test']));
  });
  it('"no fever, no cough" raises nothing, and says only that no flag was found', () => {
    expect(step('No fever, no cough. BP 118/76.').kind).toBe('none_found');
  });
  it('a red flag hides the watch flag for the same vital', () => {
    const f = flagsFor(extract('oxygen 85%').findings, DICTATION_RULES);
    expect(f.map((x) => x.label)).toEqual(['Oxygen below 90%']);
  });
  it('a watch flag alone does not suggest a referral', () => {
    const f = flagsFor(extract('temperature 38.4').findings, DICTATION_RULES);
    expect(f.map((x) => x.level)).toEqual(['watch']);
    expect(step('temperature 38.4').kind).toBe('none_found');
  });
  it('with no rules file the app says so, and flags nothing', () => {
    expect(nextStep(extract('oxygen 80%').findings, null).kind).toBe('no_rules');
  });
});

describe('safety of the rules (H22, H23)', () => {
  it('a later normal reading never hides an earlier red one', () => {
    const s = step('BP 85 over 50, repeated, BP 120 over 80');
    expect(s.kind).toBe('refer');
  });

  it('a reading that cannot be real asks for a check', () => {
    const f = flagsFor(extract('temperature 102').findings, DICTATION_RULES);
    expect(f).toEqual([expect.objectContaining({ findingId: 'vital:temp', level: 'watch' })]);
  });

  it('a reading that cannot be real still asks for a check beside a good one', () => {
    const f = flagsFor(extract('temperature 37, recheck temperature 102').findings, DICTATION_RULES);
    expect(f).toEqual([expect.objectContaining({ findingId: 'vital:temp', level: 'watch' })]);
  });

  it('a typed reading that cannot be real asks for a check', () => {
    expect(plausible('pulse', [960])).toBe(false);
    expect(plausible('pulse', [96])).toBe(true);
    expect(plausible('spo2', [850])).toBe(false);
  });

  it('property: adding a later reading never lowers the step', () => {
    const rank = { refer: 0, tb_test: 1, none_found: 2, no_rules: 3 } as const;
    for (const first of ['oxygen 85%', 'pulse 140', 'BP 190 over 100', 'respiratory rate 34', 'cough for 3 weeks']) {
      for (const later of ['oxygen 98%', 'pulse 80', 'BP 120 over 80', 'respiratory rate 16', 'no cough']) {
        expect(rank[step(`${first}. ${later}.`).kind]).toBeLessThanOrEqual(rank[step(first).kind]);
      }
    }
  });

  it('an unsigned draft is used only where demo features are on', () => {
    const draft = parseDictationRules(file)!;
    expect(draft.status).toBe('demo_draft');
    expect(usableRules(draft, false)).toBeNull();
    expect(usableRules(draft, true)).toBe(draft);
  });
});

