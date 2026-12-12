import { describe, expect, it } from 'vitest';
import {
  caseZone, sigmoid, validThresholds, withSymptoms, zoneFor, zonesForCase,
  type ConditionThresholds, type Thresholds,
} from './triage';

// Test thresholds only. Real values come from public/config/thresholds.json (ADR-20).
const t: Thresholds = { version: 'test', screenOut: 0.2, refer: 0.7 };

describe('zoneFor (TRD 7.2)', () => {
  it('failed quality check gives retake, whatever the score', () => {
    expect(zoneFor(0.01, t, false)).toBe('retake');
    expect(zoneFor(0.99, t, false)).toBe('retake');
  });

  it('at or above the refer threshold is refer_now', () => {
    expect(zoneFor(0.7, t, true)).toBe('refer_now');
    expect(zoneFor(0.95, t, true)).toBe('refer_now');
  });

  it('strictly below the screen-out threshold is low_risk', () => {
    expect(zoneFor(0.19, t, true)).toBe('low_risk');
  });

  it('a tie at the screen-out threshold goes to unsure, never toward reassurance', () => {
    expect(zoneFor(0.2, t, true)).toBe('unsure');
  });

  it('between the thresholds is unsure', () => {
    expect(zoneFor(0.5, t, true)).toBe('unsure');
  });

  it('invalid scores never give low_risk', () => {
    for (const p of [Number.NaN, -0.1, 1.1, Number.POSITIVE_INFINITY]) expect(zoneFor(p, t, true)).toBe('unsure');
  });

  it('invalid or crossed thresholds never give low_risk', () => {
    expect(zoneFor(0.01, { version: 'x', screenOut: 0.8, refer: 0.3 }, true)).toBe('unsure');
    expect(zoneFor(0.01, { version: 'x', screenOut: Number.NaN, refer: 0.3 }, true)).toBe('unsure');
  });

  it('low_risk is reachable only from a valid score below a valid screen-out', () => {
    for (let p = 0; p <= 1; p += 0.01) {
      if (zoneFor(p, t, true) === 'low_risk') expect(p).toBeLessThan(t.screenOut);
    }
  });
});

describe('helpers', () => {
  it('non-finite model logits stay unknown and cannot give low risk', () => {
    for (const logit of [Number.NaN, Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY]) {
      const probability = sigmoid(logit);
      expect(Number.isNaN(probability)).toBe(true);
      expect(zoneFor(probability, t, true)).toBe('unsure');
    }
  });

  it('sigmoid matches the logistic function', () => {
    expect(sigmoid(0)).toBeCloseTo(0.5, 12);
    expect(sigmoid(Math.log(0.184 / 0.816))).toBeCloseTo(0.184, 12);
  });

  it('validThresholds requires 0 < screenOut <= refer < 1', () => {
    expect(validThresholds({ screenOut: 0.2, refer: 0.7 })).toBe(true);
    expect(validThresholds({ screenOut: 0.7, refer: 0.2 })).toBe(false);
    expect(validThresholds({ screenOut: 0, refer: 0.7 })).toBe(false);
  });
});

describe('withSymptoms (FR-05: raise, never lower)', () => {
  it('a symptom against a low score gives unsure', () => {
    expect(withSymptoms('low_risk', 1)).toBe('unsure');
    expect(withSymptoms('low_risk', 4)).toBe('unsure');
  });

  it('no symptoms leaves the zone as it is', () => {
    for (const z of ['low_risk', 'unsure', 'refer_now', 'retake'] as const) expect(withSymptoms(z, 0)).toBe(z);
  });

  it('never lowers refer_now or unsure, and never turns a retake into a zone', () => {
    expect(withSymptoms('refer_now', 3)).toBe('refer_now');
    expect(withSymptoms('unsure', 2)).toBe('unsure');
    expect(withSymptoms('retake', 2)).toBe('retake');
  });

  it('property: for every zone and symptom count, the zone never moves toward low risk', () => {
    // Order of caution for a zone: low_risk < unsure < refer_now. A retake has no zone and must stay one.
    const rank = { low_risk: 0, unsure: 1, refer_now: 2 } as const;
    for (const z of ['low_risk', 'unsure', 'refer_now'] as const) {
      for (let n = 0; n <= 4; n++) expect(rank[withSymptoms(z, n) as keyof typeof rank]).toBeGreaterThanOrEqual(rank[z]);
    }
    for (let n = 0; n <= 4; n++) expect(withSymptoms('retake', n)).toBe('retake');
  });

  it('an invalid count is treated as symptoms present, toward refer', () => {
    expect(withSymptoms('low_risk', Number.NaN)).toBe('unsure');
    expect(withSymptoms('low_risk', -1)).toBe('unsure');
  });
});

describe('caseZone (TRD 7.2: case zone is the worst condition)', () => {
  it('refer_now beats unsure and low_risk', () => {
    expect(caseZone({ tb: 'refer_now', pneumonia: 'unsure' })).toBe('refer_now');
    expect(caseZone({ tb: 'low_risk', pneumonia: 'refer_now' })).toBe('refer_now');
  });

  it('unsure beats low_risk', () => {
    expect(caseZone({ tb: 'unsure', pneumonia: 'low_risk' })).toBe('unsure');
    expect(caseZone({ tb: 'low_risk', pneumonia: 'unsure' })).toBe('unsure');
  });

  it('both low_risk gives low_risk', () => {
    expect(caseZone({ tb: 'low_risk', pneumonia: 'low_risk' })).toBe('low_risk');
  });

  it('a retake gives no case zone', () => {
    expect(caseZone({ tb: 'retake', pneumonia: 'refer_now' })).toBe('retake');
    expect(caseZone({})).toBe('retake');
  });

  it('a missing condition is at least unsure, never low risk', () => {
    expect(caseZone({ tb: 'low_risk' })).toBe('unsure');
    expect(caseZone({ pneumonia: 'low_risk' })).toBe('unsure');
    expect(caseZone({ tb: 'refer_now' })).toBe('refer_now');
    expect(caseZone({ pneumonia: 'refer_now' })).toBe('refer_now');
  });

  it('takes the worst of every pair', () => {
    const order = { low_risk: 0, unsure: 1, refer_now: 2 } as const;
    const values = ['low_risk', 'unsure', 'refer_now'] as const;
    for (const tb of values) for (const pneumonia of values) {
      const expected = order[tb] >= order[pneumonia] ? tb : pneumonia;
      expect(caseZone({ tb, pneumonia })).toBe(expected);
    }
  });
});

describe('zonesForCase', () => {
  const both: ConditionThresholds = { tb: t, pneumonia: { version: 'test', screenOut: 0.3, refer: 0.8 } };

  it('scores each condition and takes the worst', () => {
    const z = zonesForCase({ tb: 0.1, pneumonia: 0.9 }, both, true);
    expect(z.conditions).toEqual({ tb: 'low_risk', pneumonia: 'refer_now' });
    expect(z.case).toBe('refer_now');
  });

  it('a symptom raises a low-risk condition and the case zone', () => {
    const z = zonesForCase({ tb: 0.1, pneumonia: 0.1 }, both, true, 1);
    expect(z.conditions).toEqual({ tb: 'unsure', pneumonia: 'unsure' });
    expect(z.case).toBe('unsure');
  });

  it('a failed quality check gives no zone for either condition', () => {
    const z = zonesForCase({ tb: 0.99, pneumonia: 0.99 }, both, false);
    expect(z.conditions).toEqual({ tb: 'retake', pneumonia: 'retake' });
    expect(z.case).toBe('retake');
  });

  it('pneumonia can be the worse condition', () => {
    const z = zonesForCase({ tb: 0.1, pneumonia: 0.5 }, both, true);
    expect(z.case).toBe('unsure');
  });

  it('never gives low risk for invalid input, a failed quality check or any symptom', () => {
    const scores = [Number.NaN, Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY, -0.1, 1.1, 0, 0.1, 0.5, 0.9];
    for (const tb of scores) for (const pneumonia of scores) {
      for (const quality of [true, false]) for (const symptoms of [0, 1]) {
        const z = zonesForCase({ tb, pneumonia }, both, quality, symptoms);
        if (z.case === 'low_risk') {
          expect(Number.isFinite(tb) && tb >= 0 && tb <= 1).toBe(true);
          expect(Number.isFinite(pneumonia) && pneumonia >= 0 && pneumonia <= 1).toBe(true);
          expect(tb).toBeLessThan(both.tb.screenOut);
          expect(pneumonia).toBeLessThan(both.pneumonia.screenOut);
          expect(quality).toBe(true);
          expect(symptoms).toBe(0);
        }
      }
    }
  });
});
