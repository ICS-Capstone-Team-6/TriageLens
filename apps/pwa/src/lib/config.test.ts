import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { parseMultiThresholds, parseThresholds } from './config';

const RUN = 'efficientnet_lite0_seed1_20261021T114608Z';
const base = {
  version: 'v0-uncalibrated', status: 'set', run_id: RUN, split: 'shenzhen_v2/validation',
  rule: { screen_out: 'sensitivity >= 0.95', refer: 'specificity >= 0.95' },
  screen_out_probability: 0.1, refer_probability: 0.6, model_sha256: 'ABC123',
};

describe('parseThresholds', () => {
  it('accepts a complete file for the frozen run', () => {
    const s = parseThresholds(base, RUN);
    expect(s.ok).toBe(true);
  });

  it('pending file gives no thresholds', () => {
    expect(parseThresholds({ ...base, status: 'pending', screen_out_probability: null }, RUN)).toEqual({ ok: false, reason: 'pending' });
  });

  it('a file for another run is rejected', () => {
    expect(parseThresholds({ ...base, run_id: 'other' }, RUN)).toEqual({ ok: false, reason: 'invalid' });
  });

  it('a file without the model hash is still pending', () => {
    expect(parseThresholds({ ...base, model_sha256: null }, RUN)).toEqual({ ok: false, reason: 'pending' });
  });

  it('returns the model hash in lower case for comparison', () => {
    const s = parseThresholds(base, RUN);
    expect(s.ok && s.modelSha256).toBe('abc123');
  });

  it('crossed thresholds are rejected', () => {
    expect(parseThresholds({ ...base, screen_out_probability: 0.7, refer_probability: 0.3 }, RUN)).toEqual({ ok: false, reason: 'invalid' });
  });

  const shipped = JSON.parse(readFileSync(join(__dirname, '..', '..', 'public', 'config', 'thresholds.json'), 'utf8'));

  it('the shipped file is for the frozen run', () => {
    expect(shipped.run_id).toBe(RUN);
    expect(shipped.version).toBe('v1-calibrated');
  });

  it('the shipped file parses and keeps its cuts on the raw scale the app compares against', () => {
    // triage.ts compares sigmoid(logit) with these cuts and applies no temperature (ADR-27).
    // Calibrated cuts on this scale would let more TB films into low risk.
    expect(shipped.probability_space).toBe('raw_sigmoid');
    const s = parseThresholds(shipped, RUN);
    expect(s.ok).toBe(true);
    if (s.ok) {
      expect(s.thresholds.screenOut).toBe(shipped.screen_out_probability);
      expect(s.thresholds.refer).toBe(shipped.refer_probability);
    }
  });

  it('calibrated values in the shipped file are not marked for display', () => {
    expect(shipped.calibration.for_display).toBe(false);
  });
});

const RUN2 = 'efficientnet_lite0_multitask_seed2_20261208T012008Z';
const multi = {
  version: 'v2-multitask', status: 'set', run_id: RUN2,
  probability_space: 'raw_sigmoid', model_sha256: '6FD9ABC',
  conditions: {
    tb: { screen_out_probability: 0.06057, refer_probability: 0.624419 },
    pneumonia: { screen_out_probability: 0.056074, refer_probability: 0.477053 },
  },
};

describe('parseMultiThresholds (ADR-31)', () => {
  it('accepts both conditions and returns their cuts', () => {
    const s = parseMultiThresholds(multi, RUN2);
    expect(s.ok).toBe(true);
    if (s.ok) {
      expect(s.thresholds.tb).toEqual({ version: 'v2-multitask', screenOut: 0.06057, refer: 0.624419 });
      expect(s.thresholds.pneumonia).toEqual({ version: 'v2-multitask', screenOut: 0.056074, refer: 0.477053 });
      expect(s.modelSha256).toBe('6fd9abc');
    }
  });

  it('a pending file or one without a model hash gives no thresholds', () => {
    expect(parseMultiThresholds({ ...multi, status: 'pending' }, RUN2)).toEqual({ ok: false, reason: 'pending' });
    expect(parseMultiThresholds({ ...multi, model_sha256: null }, RUN2)).toEqual({ ok: false, reason: 'pending' });
  });

  it('a file for another run is rejected', () => {
    expect(parseMultiThresholds({ ...multi, run_id: 'other' }, RUN2)).toEqual({ ok: false, reason: 'invalid' });
  });

  it('a missing condition is rejected', () => {
    const { pneumonia: _dropped, ...conditions } = multi.conditions;
    expect(parseMultiThresholds({ ...multi, conditions }, RUN2)).toEqual({ ok: false, reason: 'invalid' });
  });

  it('crossed cuts in either condition are rejected', () => {
    const bad = { ...multi, conditions: { ...multi.conditions, pneumonia: { screen_out_probability: 0.8, refer_probability: 0.4 } } };
    expect(parseMultiThresholds(bad, RUN2)).toEqual({ ok: false, reason: 'invalid' });
  });

  it('a calibrated file is refused because the app compares raw scores', () => {
    expect(parseMultiThresholds({ ...multi, probability_space: 'calibrated' }, RUN2)).toEqual({ ok: false, reason: 'invalid' });
  });

  const shipped2 = JSON.parse(readFileSync(join(__dirname, '..', '..', 'public', 'config', 'thresholds-multitask.json'), 'utf8'));

  it('the shipped v2 file parses for its run and keeps the raw cuts', () => {
    expect(shipped2.probability_space).toBe('raw_sigmoid');
    const s = parseMultiThresholds(shipped2, shipped2.run_id);
    expect(s.ok).toBe(true);
    if (s.ok) {
      expect(s.thresholds.tb.screenOut).toBe(shipped2.conditions.tb.screen_out_probability);
      expect(s.thresholds.pneumonia.refer).toBe(shipped2.conditions.pneumonia.refer_probability);
      expect(s.modelSha256).toHaveLength(64);
    }
  });
});
