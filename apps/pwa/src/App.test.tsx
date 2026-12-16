// @vitest-environment jsdom
// App-level gate routing (H3, H10, TRD 7.2, Team Rules 10). The worker reports null logits
// whenever it makes no result — including a failed quality check. The App must check quality
// first, so a retake still shows its reason and is stored as a retake; only a quality-passed
// image with no pneumonia head stops with no zone. The helper unit tests cannot see this order.
import 'fake-indexeddb/auto';
import { IDBFactory } from 'fake-indexeddb';
import { act } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App, type DemoHooks } from './App';
import type { Screened } from './inference/messages';
import { listCases, openCaseDb } from './lib/caseStore';
import { t } from './strings';
import { render, type Rendered } from './test/render';

const SHA = 'ab'.repeat(32);
let r: Rendered | undefined;

beforeEach(() => {
  (globalThis as { indexedDB: IDBFactory }).indexedDB = new IDBFactory();
  location.hash = '#/scan';
});
afterEach(() => {
  r?.unmount();
  r = undefined;
  location.hash = '';
});

const quality = (passed: boolean) => ({
  version: 'quality-v2', passed, reason: passed ? null : ('too_dark' as const), width: 1600, height: 1800,
  mean: 22, std: 30, colourfulness: 2, sharpness: 300, glare_fraction: 0, border_flat: 0.1, interior_std: 30,
});

const screened = (passed: boolean, pneumoniaLogit: number | null): Screened => ({
  type: 'screened', preprocess: 'cxr-pre-2', threads: 1,
  timings: { decode_ms: 1, quality_ms: 1, preprocess_ms: 1, model_ms: 1 },
  quality: quality(passed), stats: null, logit: passed ? 0.2 : null, pneumoniaLogit,
});

function hooks(result: Screened, record = vi.fn()): DemoHooks {
  return {
    client: { init: async () => ({ threads: 1, modelSha256: SHA, crossOriginIsolated: false }), screen: async () => result },
    thresholds: {
      tb: { version: 'test-tb', screenOut: 0.3, refer: 0.7 },
      pneumonia: { version: 'test-pn', screenOut: 0.35, refer: 0.8 },
    },
    sha: SHA,
    record,
    rows: [],
    banner: null,
    referral: {} as DemoHooks['referral'],
    inbox: {} as DemoHooks['inbox'],
    ambulance: { list: async () => [] } as unknown as DemoHooks['ambulance'],
    facility: { role: async () => 'worker' } as unknown as DemoHooks['facility'],
    cam: () => null,
    consult: { isClinician: async () => false } as unknown as DemoHooks['consult'],
  };
}

async function until(pred: () => boolean, ms = 2000) {
  const started = Date.now();
  while (Date.now() - started < ms) {
    if (pred()) return;
    await act(async () => { await new Promise((done) => setTimeout(done, 10)); });
  }
  throw new Error('timed out waiting for the screen');
}

/** Start on the scan tile, pick an eligible age band, then hand a file to the upload input. */
async function chooseAgeAndScan(demo: DemoHooks) {
  r = await render(<App demo={demo} />);
  await r.flush();
  const radio = [...r.el.querySelectorAll<HTMLButtonElement>('[role="radio"]')].find((b) => b.textContent === '25-34');
  await r.click(radio ?? null);
  const input = r.el.querySelectorAll<HTMLInputElement>('input[type="file"]')[1];
  Object.defineProperty(input, 'files', { value: [new File(['x'], 'scan.jpg', { type: 'image/jpeg' })], configurable: true });
  await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); });
}

const button = (label: string) => [...(r?.el.querySelectorAll('button') ?? [])].find((b) => b.textContent === label) ?? null;

/** The checklist sits between the model and the result (ADR-33). */
async function answerSymptoms(ticked: string[] = [], then = ticked.length ? t('symptoms_show') : t('symptoms_none')) {
  await until(() => (r?.el.textContent ?? '').includes(t('symptoms_title')));
  expect(r!.el.querySelector('[data-zone-field]')).toBeNull();
  for (const label of ticked) {
    await r!.click([...r!.el.querySelectorAll('label')].find((l) => l.textContent === label)?.querySelector('[role="checkbox"]') ?? null);
  }
  await r!.click(button(then));
}

async function storedCases() {
  const db = await openCaseDb(indexedDB, 'triagelens-demo');
  return listCases(db);
}

describe('App: quality gate before the pneumonia-head check', () => {
  it('a failed quality check shows the Retake screen and stores a retake, even with null logits', async () => {
    const record = vi.fn();
    await chooseAgeAndScan(hooks(screened(false, null), record));
    await until(() => (r?.el.textContent ?? '').includes(t('retake_title_too_dark')));

    expect(r!.el.textContent).toContain(t('retake_body_too_dark'));
    expect(r!.el.querySelector('[data-zone-mark]')).toBeNull();
    expect(record).toHaveBeenCalledTimes(1);
    expect(record.mock.calls[0][1]).toBe('retake');

    const cases = await storedCases();
    expect(cases).toHaveLength(1);
    expect(cases[0].status).toBe('retake');
    expect(cases[0].result?.zone).toBe('retake');
    expect(cases[0].result?.quality.reason).toBe('too_dark');
  });

  it.each([null, Number.NaN, Number.POSITIVE_INFINITY])(
    'a quality-passed image with pneumoniaLogit %s stops with no zone and stores an error',
    async (bad) => {
      const record = vi.fn();
      await chooseAgeAndScan(hooks(screened(true, bad), record));
      await until(() => (r?.el.textContent ?? '').includes(t('error_title')));

      expect(r!.el.querySelector('[data-zone-mark]')).toBeNull();
      expect(r!.el.textContent).not.toContain(t('zone_refer_now'));
      expect(record).not.toHaveBeenCalled();

      const cases = await storedCases();
      expect(cases).toHaveLength(1);
      expect(cases[0].status).toBe('error');
      expect(cases[0].result).toBeNull();
    },
  );

  it('a two-task result shows both condition chips and the dev timings', async () => {
    const record = vi.fn();
    await chooseAgeAndScan(hooks(screened(true, 0.1), record));
    await answerSymptoms();
    await until(() => (r?.el.textContent ?? '').includes(t('case_zone_note')));

    expect(record).toHaveBeenCalledTimes(1);
    expect(r!.el.querySelectorAll('[data-zone-mark]')).toHaveLength(2);
    expect(r!.el.textContent).toContain('ms from image to result');
    expect(r!.el.textContent).toContain(t('reminder'));
  });
});

describe('App: symptoms raise a zone and never lower it (FR-05, ADR-33)', () => {
  // Low logits: both conditions are Low risk from the image alone.
  const low = (): Screened => ({ ...screened(true, -3), logit: -3 });
  const zoneShown = () => r!.el.querySelector('[data-zone-field]')?.getAttribute('data-zone-field') ?? '';

  it('no symptoms leaves Low risk and records an empty list', async () => {
    await chooseAgeAndScan(hooks(low()));
    await answerSymptoms();
    await until(() => zoneShown() !== '');
    expect(zoneShown()).toBe('low_risk');
    expect((await storedCases())[0].result?.symptoms).toEqual([]);
  });

  it('a ticked symptom turns Low risk into Not sure, on screen and in the record', async () => {
    const record = vi.fn();
    await chooseAgeAndScan(hooks(low(), record));
    await answerSymptoms([t('symptom_cough')]);
    await until(() => zoneShown() !== '');
    expect(zoneShown()).toBe('unsure');
    expect(r!.el.textContent).toContain(t('symptoms_raised'));
    expect(record.mock.calls[0][1]).toBe('unsure');
    const [saved] = await storedCases();
    expect(saved.result?.zone).toBe('unsure');
    expect(saved.result?.symptoms).toEqual(['cough']);
  });

  it('Refer now is not lowered by answering no symptoms', async () => {
    await chooseAgeAndScan(hooks({ ...screened(true, 3), logit: 3 }));
    await answerSymptoms();
    await until(() => zoneShown() !== '');
    expect(zoneShown()).toBe('refer_now');
  });

  it('Not asked records null, not "none"', async () => {
    await chooseAgeAndScan(hooks(low()));
    await answerSymptoms([], t('symptoms_not_asked'));
    await until(() => zoneShown() !== '');
    expect((await storedCases())[0].result?.symptoms).toBeNull();
  });

  it('ticks carry over to a retake, where "Not asked" is not offered', async () => {
    await chooseAgeAndScan(hooks(low()));
    await answerSymptoms([t('symptom_fever')]);
    await until(() => zoneShown() !== '');
    await r!.click(button(t('retake')));
    const input = r!.el.querySelectorAll<HTMLInputElement>('input[type="file"]')[1];
    Object.defineProperty(input, 'files', { value: [new File(['x'], 'b.jpg', { type: 'image/jpeg' })], configurable: true });
    await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); });
    await until(() => (r?.el.textContent ?? '').includes(t('symptoms_title')));
    expect(r!.el.querySelectorAll('[role="checkbox"][aria-checked="true"]')).toHaveLength(1);
    expect(button(t('symptoms_not_asked'))).toBeNull();
  });

  const rescan = async () => {
    const input = r!.el.querySelectorAll<HTMLInputElement>('input[type="file"]')[1];
    Object.defineProperty(input, 'files', { value: [new File(['x'], 'c.jpg', { type: 'image/jpeg' })], configurable: true });
    await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); });
    await until(() => (r?.el.textContent ?? '').includes(t('symptoms_title')));
  };
  const goTo = async (hash: string) => {
    await act(async () => { location.hash = hash; window.dispatchEvent(new HashChangeEvent('hashchange')); });
    await r!.flush();
  };

  it('the screening is already saved while the question is open', async () => {
    await chooseAgeAndScan(hooks(low()));
    await until(() => (r?.el.textContent ?? '').includes(t('symptoms_title')));
    const [saved] = await storedCases();
    expect(saved.status).toBe('result');
    expect(saved.result).toMatchObject({ zone: 'low_risk', symptoms: null, awaitingSymptoms: true });
  });

  it('ticks survive leaving the question and coming back', async () => {
    await chooseAgeAndScan(hooks(low()));
    await until(() => (r?.el.textContent ?? '').includes(t('symptoms_title')));
    await r!.click(r!.el.querySelector('label [role="checkbox"]'));
    await goTo('#/cases');
    await goTo('#/scan');
    expect(r!.el.querySelectorAll('[role="checkbox"][aria-checked="true"]')).toHaveLength(1);
  });

  it('carried ticks can be cleared for a new person, and are not carried to another age', async () => {
    await chooseAgeAndScan(hooks(low()));
    await answerSymptoms([t('symptom_cough')]);
    await until(() => zoneShown() !== '');
    await r!.click(button(t('retake')));
    await rescan();
    await r!.click(button(t('symptoms_new_person')));
    expect(r!.el.querySelectorAll('[role="checkbox"][aria-checked="true"]')).toHaveLength(0);
    expect(button(t('symptoms_not_asked'))).not.toBeNull();
  });

  it('another age band after a retake starts with no ticks', async () => {
    await chooseAgeAndScan(hooks(low()));
    await answerSymptoms([t('symptom_cough')]);
    await until(() => zoneShown() !== '');
    await r!.click(button(t('retake')));
    await r!.click([...r!.el.querySelectorAll('[role="radio"]')].find((b) => b.textContent === '45-54') ?? null);
    await rescan();
    expect(r!.el.querySelectorAll('[role="checkbox"][aria-checked="true"]')).toHaveLength(0);
  });
});
