import { expect, it } from 'vitest';
import { alerts } from './alerts';
import type { Summary } from './monitor';

const base: Summary = {
  total: 40, qualityFailed: 4, latencyP95: 900, mismatches: 0, last: null, scoreHist: [], refHist: null,
  zones: { refer_now: 10, unsure: 12, low_risk: 14, retake: 4 }, drift: [{ stat: 'width', psi: 0.1, median: 1 }],
  conditions: { tb: { refer_now: 0, unsure: 0, low_risk: 0 }, pneumonia: { refer_now: 0, unsure: 0, low_risk: 0 } },
  symptoms: { answered: 0, notAsked: 0, anyTicked: 0, ticked: { cough: 0, fever: 0, night_sweats: 0, weight_loss: 0 } },
  versions: { model: [], thresholds: [], preprocess: [], build: [] },
};
const review = { reviewed: 20, agreed: 18, missed: 0, own_case: 0 };

it('is quiet inside every line', () => {
  expect(alerts(base, review)).toEqual([]);
  expect(alerts(base, null)).toEqual([]);
});

it('raises each signal past its line, most serious first', () => {
  const bad: Summary = {
    ...base, qualityFailed: 13, latencyP95: 4100, mismatches: 1, drift: [{ stat: 'width', psi: 0.2, median: 1 }],
    zones: { refer_now: 0, unsure: 40, low_risk: 0, retake: 0 }, total: 70,
  };
  expect(alerts(bad, { ...review, agreed: 15, missed: 1 })).toEqual(['missed', 'preprocess', 'latency_rollback', 'agreement', 'drift', 'not_sure']);
  expect(alerts({ ...base, qualityFailed: 13 }, null)).toContain('quality');
  expect(alerts({ ...base, latencyP95: 2600 }, null)).toEqual(['latency']);
});

it('still raises review signals when the records cannot be read', () => {
  expect(alerts(null, { ...review, missed: 1 })).toEqual(['missed']);
});

it('waits for enough records before judging shares', () => {
  const few = { ...base, total: 10, qualityFailed: 9, latencyP95: 9000, drift: [{ stat: 'width' as const, psi: 3, median: 1 }] };
  expect(alerts(few, { reviewed: 5, agreed: 0, missed: 0, own_case: 0 })).toEqual([]);
});
