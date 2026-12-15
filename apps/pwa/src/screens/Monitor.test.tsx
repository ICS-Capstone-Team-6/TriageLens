// @vitest-environment jsdom
import { expect, it, vi } from 'vitest';
import { t } from '../strings';
import { render } from '../test/render';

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
