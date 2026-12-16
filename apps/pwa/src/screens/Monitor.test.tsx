// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { t } from '../strings';
import { render } from '../test/render';
import type { InferenceRow } from '../lib/records';

vi.mock('../lib/records', async (orig) => ({ ...(await orig<typeof import('../lib/records')>()), loadInferences: async () => null }));
vi.mock('../lib/review', () => ({ loadReviewStats: async () => ({ reviewed: 1, agreed: 0, missed: 1, own_case: 0 }) }));

it('an admin who cannot read records still sees the review warning and counts', async () => {
  vi.stubGlobal('fetch', async () => ({ ok: false }));
  const { Monitor } = await import('./Monitor');
  const r = await render(<Monitor onBack={() => {}} />);
  await r.flush();
  expect(r.el.textContent).toContain(t('alert_missed'));
  expect(r.el.textContent).toContain(t('review_counts_title'));
  r.unmount();
  vi.unstubAllGlobals();
});

it('shows results by condition and the symptom question', async () => {
  vi.stubGlobal('fetch', async () => ({ ok: false }));
  const { Monitor } = await import('./Monitor');
  const row = (symptoms: Record<string, boolean>): InferenceRow => ({
    id: crypto.randomUUID(), created_at: '2026-12-15T10:00:00Z', model_version: 'm', thresholds_version: 'v', zone: 'unsure', latency_ms: 900,
    outputs: { tb_probability: 0.4, condition_zones: { tb: 'unsure', pneumonia: 'low_risk' } },
    quality_scores: { passed: true }, device_info: { preprocess: 'cxr-pre-2' }, symptoms,
  });
  const r = await render(<Monitor onBack={() => {}} rows={[row({ cough: true, fever: false, night_sweats: false, weight_loss: false }), row({})]} />);
  await r.flush();
  expect(r.el.textContent).toContain(t('cond_title'));
  expect(r.el.textContent).toContain(t('sym_title'));
  expect(r.el.textContent).toContain(t('sym_not_asked'));
  r.unmount();
  vi.unstubAllGlobals();
});

it('keeps the versions panel and the zone-mix note, so a model or threshold change can be told from an image change', async () => {
  vi.stubGlobal('fetch', async () => ({ ok: false }));
  const { Monitor } = await import('./Monitor');
  const row = (): InferenceRow => ({
    id: crypto.randomUUID(), created_at: '2026-12-15T10:00:00Z', model_version: 'model-seen-1', thresholds_version: 'thr-seen-1', zone: 'unsure', latency_ms: 900,
    outputs: { tb_probability: 0.4, condition_zones: { tb: 'unsure', pneumonia: 'low_risk' } },
    quality_scores: { passed: true }, device_info: { preprocess: 'pre-seen-1', app_build: 'build-seen-1' }, symptoms: {},
  });
  const r = await render(<Monitor onBack={() => {}} rows={[row()]} />);
  await r.flush();
  const text = r.el.textContent!;
  expect(text).toContain(t('versions_title'));
  for (const v of ['model-seen-1', 'thr-seen-1', 'pre-seen-1', 'build-seen-1']) expect(text).toContain(v);
  expect(text).toContain(t('zone_mix_note'));
  r.unmount();
  vi.unstubAllGlobals();
});
