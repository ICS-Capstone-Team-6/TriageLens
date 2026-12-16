// @vitest-environment jsdom
// Saved cases (E8-06, H8, TRD 7.2): a case with no result (retake, error, unfinished) never
// shows a zone, in the list or when opened; a finished case shows its zone as colour, icon
// and words; raw scores never appear.
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { afterEach, describe, expect, it } from 'vitest';
import { addReview, countCases, createCase, finishCase, openCaseDb, type CaseResult } from '../lib/caseStore';
import { t, type StringKey } from '../strings';
import { FORBIDDEN, render, type Rendered } from '../test/render';
import { Cases } from './Cases';

const ZONES = ['refer_now', 'unsure', 'low_risk'] as const;
const zoneWords = ZONES.map((z) => t(`zone_${z}` as StringKey));
const result = (zone: CaseResult['zone'], passed = true): CaseResult => ({
  zone, modelVersion: 'm-test', modelSha256: 'ab'.repeat(32), thresholdsVersion: 't-test', preprocessVersion: 'cxr-pre-2',
  quality: {
    version: 'quality-2', passed, reason: passed ? null : 'blurred', width: 1200, height: 1400, mean: 120, std: 50,
    colourfulness: 2, sharpness: passed ? 30 : 2, glare_fraction: 0.01, border_flat: 0.2, interior_std: 40,
  },
});

let r: Rendered | undefined;
afterEach(() => { r?.unmount(); r = undefined; });

async function dbWith(...cases: [status: 'result' | 'retake' | 'error' | null, zone?: CaseResult['zone']][]) {
  const db = await openCaseDb(new IDBFactory());
  const made = [];
  for (const [status, zone] of cases) {
    const c = await createCase(db, '35-44');
    if (status) await finishCase(db, c.id, status, status === 'error' ? null : result(zone ?? 'unsure', status !== 'retake'));
    made.push(c);
  }
  return { db, made };
}

const rowOf = (el: HTMLElement, code: string) =>
  [...el.querySelectorAll('ul[aria-label] button')].find((b) => b.textContent?.includes(code)) as HTMLButtonElement;

describe('Cases: no zone without a result', () => {
  it.each([
    ['retake', 'status_retake'],
    ['error', 'status_error'],
    [null, 'status_captured'],
  ] as const)('a %s case shows its status, never a zone, in the list', async (status, key) => {
    // A retake still stores the model's zone input as "retake"; even an "unsure" passed in is replaced.
    const { db, made } = await dbWith([status, 'unsure']);
    r = await render(<Cases db={db} onScreen={() => {}} />);
    await r.flush();
    const row = rowOf(document.body, made[0].code);
    expect(row.textContent).toContain(t(key));
    for (const w of zoneWords) expect(row.textContent).not.toContain(w);
    expect(row.querySelector('[data-zone-mark]')).toBeNull();
  });

  it('an opened retake case shows "no result" and the retake reason, with no zone block', async () => {
    const { db, made } = await dbWith(['retake', 'refer_now']);
    r = await render(<Cases db={db} onScreen={() => {}} />);
    await r.flush();
    await r.click(rowOf(document.body, made[0].code));
    expect((document.body.textContent ?? '')).toContain(t('case_no_result_retake'));
    expect((document.body.textContent ?? '')).toContain(t('retake_title_blurred'));
    expect(document.body.querySelector('[data-zone-mark]')).toBeNull();
    for (const w of zoneWords) expect((document.body.textContent ?? '')).not.toContain(w);
    expect((document.body.textContent ?? '')).toContain(t('reminder'));
  });

  it('an opened error case shows "not checked" and no zone', async () => {
    const { db, made } = await dbWith(['error']);
    r = await render(<Cases db={db} onScreen={() => {}} />);
    await r.flush();
    await r.click(rowOf(document.body, made[0].code));
    expect((document.body.textContent ?? '')).toContain(t('case_no_result_error'));
    expect(document.body.querySelector('[data-zone-mark]')).toBeNull();
  });
});

describe.each(ZONES)('Cases: a finished %s case', (zone) => {
  it('shows the zone as colour, icon and words in the list and when opened', async () => {
    const { db, made } = await dbWith(['result', zone]);
    r = await render(<Cases db={db} onScreen={() => {}} />);
    await r.flush();
    const row = rowOf(document.body, made[0].code);
    const state = row.querySelector(`[data-zone-mark="${zone}"]`);
    expect(state?.textContent).toBe(t(`zone_${zone}` as StringKey));
    expect(state?.querySelector('svg')).not.toBeNull();
    await r.click(row);
    const block = [...document.body.querySelectorAll(`[data-zone-mark="${zone}"]`)].find((m) => m.classList.contains('text-2xl'));
    expect(block?.textContent).toContain(t(`zone_${zone}` as StringKey));
    expect(block?.querySelector('svg')).not.toBeNull();
    expect((document.body.textContent ?? '')).toContain(t(`message_${zone}` as StringKey));
    expect((document.body.textContent ?? '')).toContain(t('reminder'));
    expect((document.body.textContent ?? '')).toContain(t('versions', { model: 'm-test', thresholds: 't-test', preprocess: 'cxr-pre-2' }));
    expect((document.body.textContent ?? '')).not.toMatch(FORBIDDEN);
  });
});

describe('Cases: empty and unavailable', () => {
  it('invites a first screening when there are no cases', async () => {
    const db = await openCaseDb(new IDBFactory());
    r = await render(<Cases db={db} onScreen={() => {}} />);
    await r.flush();
    expect((document.body.textContent ?? '')).toContain(t('cases_empty_title'));
    expect((document.body.textContent ?? '')).toContain(t('cases_start'));
  });

  it('says plainly when the phone cannot store cases', async () => {
    r = await render(<Cases db="unavailable" onScreen={() => {}} />);
    expect(document.body.querySelector('[role="alert"]')?.textContent).toContain(t('cases_unavailable_title'));
  });
});

it('a Low risk still waiting on the symptom question shows no zone, in the list or opened', async () => {
  const db = await openCaseDb(new IDBFactory());
  const c = await createCase(db, '35-44');
  await finishCase(db, c.id, 'result', { ...result('low_risk'), symptoms: null, awaitingSymptoms: true });
  r = await render(<Cases db={db} onScreen={() => {}} />);
  await r.flush();
  expect((document.body.textContent ?? '')).toContain(t('status_unanswered'));
  expect((document.body.textContent ?? '')).not.toContain(t('zone_low_risk'));
  await r.click(document.body.querySelector('ul[aria-label] button'));
  expect((document.body.textContent ?? '')).toContain(t('case_no_result_unanswered'));
  expect((document.body.textContent ?? '')).not.toContain(t('message_low_risk'));
  expect((document.body.textContent ?? '')).not.toContain(t('symptoms_not_asked'));
});


describe('Cases: storage note (H9)', () => {
  const setStorage = (storage: unknown) => Object.defineProperty(navigator, 'storage', { value: storage, configurable: true });
  afterEach(() => { Reflect.deleteProperty(navigator, 'storage'); });

  it('tells the worker that saved cases are only on this phone', async () => {
    const { db } = await dbWith(['result', 'unsure']);
    r = await render(<Cases db={db} onScreen={() => {}} />);
    await r.flush();
    expect((document.body.textContent ?? '')).toContain(t('storage_only_phone'));
    expect((document.body.textContent ?? '')).not.toContain(t('storage_low'));
  });

  it('warns when the phone is nearly out of space', async () => {
    setStorage({ persisted: async () => true, estimate: async () => ({ usage: 990, quota: 1000 }) });
    const { db } = await dbWith(['result', 'unsure']);
    r = await render(<Cases db={db} onScreen={() => {}} />);
    await r.flush();
    expect((document.body.textContent ?? '')).toContain(t('storage_low'));
  });

  it('warns when the browser may clear the data', async () => {
    setStorage({ persisted: async () => false, estimate: async () => ({ usage: 1, quota: 10 ** 12 }) });
    const { db } = await dbWith(['result', 'unsure']);
    r = await render(<Cases db={db} onScreen={() => {}} />);
    await r.flush();
    expect((document.body.textContent ?? '')).toContain(t('storage_not_kept'));
  });

  it('warns about space even before the first case is saved', async () => {
    setStorage({ persisted: async () => true, estimate: async () => ({ usage: 995, quota: 1000 }) });
    const { db } = await dbWith();
    r = await render(<Cases db={db} onScreen={() => {}} />);
    await r.flush();
    expect((document.body.textContent ?? '')).toContain(t('storage_low'));
  });

  it('shows no note when there are no cases', async () => {
    const { db } = await dbWith();
    r = await render(<Cases db={db} onScreen={() => {}} />);
    await r.flush();
    expect((document.body.textContent ?? '')).not.toContain(t('storage_only_phone'));
  });
});

describe('Cases: delete a case', () => {
  const sheet = (el: HTMLElement) => el.querySelector('[role="alertdialog"]') as HTMLElement | null;
  const button = (el: ParentNode, text: string) => [...el.querySelectorAll('button')].find((b) => b.textContent === text) as HTMLButtonElement;

  async function open(db: IDBDatabase, code: string) {
    r = await render(<Cases db={db} onScreen={() => {}} />);
    await r.flush();
    await r.click(rowOf(document.body, code));
  }

  it('asks first, says only this phone is cleared, and keeping the case changes nothing', async () => {
    const { db, made } = await dbWith(['result', 'low_risk']);
    await open(db, made[0].code);
    await r!.click(button(document.body, t('case_delete')));
    expect(sheet(document.body)?.textContent).toContain(t('case_delete_body'));
    expect(sheet(document.body)?.textContent).toContain(made[0].code);
    await r!.click(button(sheet(document.body)!, t('case_delete_keep')));
    expect(sheet(document.body)).toBeNull();
    expect(await countCases(db)).toBe(1);
  });

  it('deletes only after the second tap, then the list no longer shows it', async () => {
    const { db, made } = await dbWith(['result', 'low_risk'], ['result', 'unsure']);
    await open(db, made[0].code);
    await r!.click(button(document.body, t('case_delete')));
    await r!.click(button(sheet(document.body)!, t('case_delete_confirm')));
    expect(await countCases(db)).toBe(1);
    expect((document.body.textContent ?? '')).toContain(t('case_deleted', { code: made[0].code }));
    expect(rowOf(document.body, made[0].code)).toBeUndefined();
    expect(rowOf(document.body, made[1].code)).toBeDefined();
  });

  it.each(['refer_now', 'unsure'] as const)('warns when the case was %s', async (zone) => {
    const { db, made } = await dbWith(['result', zone]);
    await open(db, made[0].code);
    await r!.click(button(document.body, t('case_delete')));
    expect(sheet(document.body)?.textContent).toContain(t('case_delete_open', { zone: t(`zone_${zone}` as StringKey) }));
  });

  it('never calls a case with an unanswered symptom question Low risk', async () => {
    const { db, made } = await dbWith(['result', 'low_risk']);
    const c = made[0];
    const tx = db.transaction('cases', 'readwrite');
    const store = tx.objectStore('cases');
    const row = await new Promise<{ result: CaseResult }>((ok) => { const g = store.get(c.id); g.onsuccess = () => ok(g.result); });
    store.put({ ...row, result: { ...row.result, awaitingSymptoms: true } });
    await new Promise((ok) => { tx.oncomplete = ok; });
    await open(db, c.code);
    await r!.click(button(document.body, t('case_delete')));
    expect(sheet(document.body)?.textContent).toContain(t('case_delete_unanswered'));
    expect(sheet(document.body)?.textContent).not.toContain(t('case_delete_open', { zone: t('zone_low_risk') }));
  });

  it('warns about the reviewer when a sent review raised the zone', async () => {
    const { db, made } = await dbWith(['result', 'low_risk']);
    await addReview(db, made[0].id, { id: 'rv2', zone: 'refer_now', note: '', at: new Date().toISOString(), state: 'sent' });
    await open(db, made[0].code);
    await r!.click(button(document.body, t('case_delete')));
    expect(sheet(document.body)?.textContent).toContain(t('case_delete_reviewed', { zone: t('zone_refer_now') }));
    expect(sheet(document.body)?.textContent).not.toContain(t('case_delete_review'));
  });

  it('warns about a review that is not on the server', async () => {
    const { db, made } = await dbWith(['result', 'unsure']);
    await addReview(db, made[0].id, { id: 'rv3', zone: 'low_risk', note: '', at: new Date().toISOString(), state: 'not_on_server' });
    await open(db, made[0].code);
    await r!.click(button(document.body, t('case_delete')));
    expect(sheet(document.body)?.textContent).toContain(t('case_delete_review'));
  });

  it('says a case that was never sent cannot be recovered', async () => {
    const { db, made } = await dbWith(['result', 'unsure']);
    await open(db, made[0].code);
    await r!.click(button(document.body, t('case_delete')));
    expect(sheet(document.body)?.textContent).toContain('cannot be recovered');
  });

  it('Escape keeps the case', async () => {
    const { db, made } = await dbWith(['result', 'unsure']);
    await open(db, made[0].code);
    await r!.click(button(document.body, t('case_delete')));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    await r!.flush();
    expect(sheet(document.body)).toBeNull();
    expect(await countCases(db)).toBe(1);
  });

  it('does not warn about a follow-up for a low risk case with the question answered', async () => {
    const { db, made } = await dbWith(['result', 'low_risk']);
    await open(db, made[0].code);
    await r!.click(button(document.body, t('case_delete')));
    expect(sheet(document.body)?.textContent).not.toContain(t('case_delete_open', { zone: t('zone_low_risk') }));
  });

  it('warns about a review that has not been sent', async () => {
    const { db, made } = await dbWith(['result', 'unsure']);
    await addReview(db, made[0].id, { id: 'rv1', zone: 'refer_now', note: '', at: new Date().toISOString(), state: 'unsent' });
    await open(db, made[0].code);
    await r!.click(button(document.body, t('case_delete')));
    expect(sheet(document.body)?.textContent).toContain(t('case_delete_review'));
  });

  it('keeps the confirm sheet free of forbidden wording', async () => {
    const { db, made } = await dbWith(['result', 'refer_now']);
    await open(db, made[0].code);
    await r!.click(button(document.body, t('case_delete')));
    expect(sheet(document.body)?.textContent).not.toMatch(FORBIDDEN);
  });
});
