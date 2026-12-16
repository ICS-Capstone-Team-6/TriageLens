// @vitest-environment jsdom
import 'fake-indexeddb/auto';
import { act } from 'react';
import { expect, it, vi } from 'vitest';
import { createCase, finishCase, getCase, openCaseDb, type CaseResult } from '../lib/caseStore';
import { t } from '../strings';
import { render } from '../test/render';

const h = vi.hoisted(() => ({ user: 'a', rpc: vi.fn(async (_n: string, _a?: unknown): Promise<{ error: { code: string } | null }> => ({ error: null })) }));
vi.mock('../lib/supabase', () => ({ backendConfigured: true, supabase: { rpc: h.rpc, auth: { getSession: async () => ({ data: { session: { user: { id: h.user } } } }) } } }));

const result = { zone: 'low_risk', modelVersion: 'm', modelSha256: 's', thresholdsVersion: 't', preprocessVersion: 'p', quality: { passed: true, reason: null } } as unknown as CaseResult;

async function open(name: string, allowed: boolean) {
  const { Cases } = await import('./Cases');
  const db = await openCaseDb(indexedDB, name);
  const c = await createCase(db, '35-44');
  await finishCase(db, c.id, 'result', result);
  const r = await render(<Cases db={db} reviewer={allowed} onScreen={() => {}} />);
  await r.flush();
  await r.click(r.el.querySelector('ul[aria-label] button'));
  
  await r.flush();
  return { r, db, id: c.id };
}

async function review(r: Awaited<ReturnType<typeof open>>['r'], value: string) {
  await r.click(document.body.querySelector(`input[value="${value}"]`));
  await act(async () => { document.body.querySelector('form')!.requestSubmit(); });
  for (let i = 0; i < 3; i++) await r.flush();
}

it('a health worker who may not review sees no review form', async () => {
  const { r } = await open('rev-none', false);
  expect(document.body.querySelector('form')).toBeNull();
  r.unmount();
});

it('a reviewer who is more worried is shown first, and the app result is unchanged', async () => {
  const { r, db, id } = await open('rev-raise', true);
  await review(r, 'refer_now');
  expect(h.rpc).toHaveBeenCalledWith('save_case_review', { p: expect.objectContaining({ case_id: id, reviewer_zone: 'refer_now' }) });
  const text = document.body.textContent!;
  expect(text).toContain(t('review_follow'));
  expect(text.indexOf(t('review_banner', { zone: t('zone_refer_now') }))).toBeGreaterThan(-1);
  expect(text.indexOf(t('review_banner', { zone: t('zone_refer_now') }))).toBeLessThan(text.indexOf(t('message_low_risk')));
  const saved = (await getCase(db, id))!;
  expect(saved.result?.zone).toBe('low_risk');
  expect(saved.reviews).toMatchObject([{ zone: 'refer_now', state: 'sent' }]);
  expect(h.rpc).not.toHaveBeenCalledWith('save_case_review', { p: expect.objectContaining({ note: expect.anything() }) });

  // A later lower review is kept, but cannot hide the more urgent one.
  await r.click([...document.body.querySelectorAll('button')].find((b) => b.textContent === t('review_change')) ?? null);
  await review(r, 'low_risk');
  expect((await getCase(db, id))!.reviews?.map((x) => x.zone)).toEqual(['refer_now', 'low_risk']);
  expect(document.body.textContent).toContain(t('review_follow'));
  expect(document.body.textContent).toContain(t('review_row', { zone: t('zone_refer_now') }).split(':')[0]);
  r.unmount();
});

it('keeps the review on the phone when the case is not on the server', async () => {
  h.rpc.mockResolvedValueOnce({ error: { code: 'P0002' } });
  const { r, db, id } = await open('rev-offline', true);
  await review(r, 'low_risk');
  expect((await getCase(db, id))!.reviews?.[0].state).toBe('not_on_server');
  expect(document.body.textContent).toContain(t('review_state_not_on_server'));
  r.unmount();
});

it('only the author can send an unsent review again', async () => {
  h.rpc.mockResolvedValueOnce({ error: { code: 'offline' } });
  const first = await open('rev-author', true);
  await review(first.r, 'low_risk');
  const again = () => [...document.querySelectorAll('button')].find((b) => b.textContent === t('review_send'));
  expect(again()).toBeDefined();
  first.r.unmount();

  h.user = 'b';
  const { Cases } = await import('./Cases');
  const r = await render(<Cases db={first.db} reviewer onScreen={() => {}} />);
  await r.flush();
  await r.click(r.el.querySelector('ul[aria-label] button'));
  
  await r.flush();
  expect([...document.body.querySelectorAll('button')].some((b) => b.textContent === t('review_send'))).toBe(false);
  r.unmount();
  h.user = 'a';
});

