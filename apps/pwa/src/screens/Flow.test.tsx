// @vitest-environment jsdom
// Result screen per zone (E8-05, TRD 7.2-7.3, hazards H1, H2, H8): exact wording, colour plus
// icon plus words, the reminder and versions on every result, the right next actions, and no
// raw score or forbidden word on a real screen.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { t, type StringKey } from '../strings';
import { FORBIDDEN, render, type Rendered } from '../test/render';
import { Blocked, Result, Retake } from './Flow';

const versions = { model: 'cxr-tb-test', thresholds: 'thr-test', preprocess: 'cxr-pre-2' };
const ZONES = ['refer_now', 'unsure', 'low_risk'] as const;
let r: Rendered | undefined;
afterEach(() => { r?.unmount(); r = undefined; vi.useRealTimers(); });

const buttons = (el: HTMLElement) => [...el.querySelectorAll('button')].map((b) => b.textContent?.trim());

describe.each(ZONES)('Result: %s', (zone) => {
  it('shows the zone as colour, icon and words with the exact message', async () => {
    r = await render(<Result zone={zone} versions={versions} saved={null} onDone={() => {}} onRetake={() => {}} />);
    const band = r.el.querySelector(`[data-zone-field="${zone}"]`);
    expect(band, 'zone colour block').not.toBeNull();
    expect(band!.querySelector('#zone-name')?.textContent).toBe(t(`zone_${zone}` as StringKey));
    expect(band!.querySelector('svg'), 'zone icon').not.toBeNull();
    expect(band!.querySelector('p')?.textContent).toBe(t(`message_${zone}` as StringKey));
    // Only this zone's colour appears; no other zone leaks onto the screen.
    for (const other of ZONES.filter((z) => z !== zone)) {
      expect(r.el.querySelector(`[data-zone-field="${other}"]`)).toBeNull();
      expect(r.el.querySelector(`[data-zone-mark="${other}"]`)).toBeNull();
    }
  });

  it('carries the reminder, the three versions and no forbidden word or raw score', async () => {
    r = await render(<Result zone={zone} ageBand="35-44" caseCode="TL-7K3MPQ" versions={versions} saved onDone={() => {}} onRetake={() => {}} />);
    const text = r.text();
    expect(text).toContain(t('reminder'));
    expect(text).toContain(t('versions', versions));
    expect(text).toContain('TL-7K3MPQ');
    expect(text).toContain('35-44');
    expect(text).not.toMatch(FORBIDDEN);
    expect(text).not.toMatch(/\d\.\d{3}/); // no probability on a real result (TRD 7.3)
  });

  it('warns when the phone could not save the case', async () => {
    r = await render(<Result zone={zone} caseCode={null} versions={versions} saved={null} onDone={() => {}} onRetake={() => {}} />);
    expect(r.text()).toContain(t('result_case_failed'));
  });
});

describe('Result actions per zone', () => {
  it('Not sure offers retake and refer, never only "next person" (uncertainty moves toward refer or retake)', async () => {
    const onRetake = vi.fn();
    r = await render(<Result zone="unsure" versions={versions} saved={null} onDone={() => {}} onRetake={onRetake} onRefer={() => {}} />);
    expect(buttons(r.el)).toEqual([t('retake'), t('refer')]);
    await r.click([...r.el.querySelectorAll('button')].find((b) => b.textContent === t('retake'))!);
    expect(onRetake).toHaveBeenCalledOnce();
  });

  it('Refer now puts refer first, and it waits while the case is saving', async () => {
    const onRefer = vi.fn();
    r = await render(<Result zone="refer_now" versions={versions} saved={null} onDone={() => {}} onRetake={() => {}} onRefer={onRefer} referBusy />);
    const first = [...r.el.querySelectorAll('button')].find((b) => b.textContent === t('refer_saving')) as HTMLButtonElement;
    expect(first.textContent).toBe(t('refer_saving'));
    expect(first.disabled).toBe(true);
  });

  it('Low risk keeps the "does not rule out disease" advice and moves to the next person', async () => {
    r = await render(<Result zone="low_risk" versions={versions} saved={null} onDone={() => {}} onRetake={() => {}} />);
    expect(r.text()).toContain('This does not rule out disease');
    expect(r.text()).toContain(t('action_low_risk'));
    expect(buttons(r.el)).toEqual([t('next_person')]);
  });

  it('shows the raw score only when a development build passes it', async () => {
    r = await render(<Result zone="unsure" versions={versions} saved={null} onDone={() => {}} onRetake={() => {}}
      devScore={{ tb: { probability: 0.4321, screenOut: 0.1, refer: 0.8 } }} />);
    expect(r.text()).toContain('0.432');
  });
});

describe('Result with two conditions (E2-03)', () => {
  it('shows a chip per condition and the worse condition message', async () => {
    r = await render(<Result zone="refer_now" zones={{ tb: 'low_risk', pneumonia: 'refer_now' }} versions={versions} saved={null} onDone={() => {}} onRetake={() => {}} />);
    const chips = [...r.el.querySelectorAll('[data-zone-mark]')];
    expect(chips).toHaveLength(2);
    expect(chips[0].getAttribute('data-zone-mark')).toBe('low_risk');
    expect(chips[1].getAttribute('data-zone-mark')).toBe('refer_now');
    for (const chip of chips) expect(chip.querySelector('svg')).not.toBeNull();
    expect(r.el.querySelector('#zone-name')?.textContent).toBe(t('zone_refer_now'));
    expect(r.el.querySelector('[data-zone-field] p')?.textContent).toBe(t('message_refer_now_pneumonia'));
    expect(r.text()).toContain(t('case_zone_note'));
  });

  it('both conditions refer: both referral messages show', async () => {
    r = await render(<Result zone="refer_now" zones={{ tb: 'refer_now', pneumonia: 'refer_now' }} versions={versions} saved={null} onDone={() => {}} onRetake={() => {}} />);
    expect(r.text()).toContain(t('message_refer_now'));
    expect(r.text()).toContain(t('message_refer_now_pneumonia'));
  });

  it('keeps the reminder, versions and no raw probability', async () => {
    r = await render(<Result zone="unsure" zones={{ tb: 'unsure', pneumonia: 'low_risk' }} versions={versions} saved={null} onDone={() => {}} onRetake={() => {}} />);
    const text = r.text();
    expect(text).toContain(t('reminder'));
    expect(text).toContain(t('versions', versions));
    expect(text).not.toMatch(FORBIDDEN);
    expect(text).not.toMatch(/\d\.\d{3}/);
  });

  it('shows the worker timings line in a development build', async () => {
    const timings = { decode_ms: 120, quality_ms: 41.4, preprocess_ms: 60, model_ms: 950.6 };
    r = await render(<Result zone="unsure" versions={versions} saved={null} onDone={() => {}} onRetake={() => {}} timings={timings} totalMs={1172.4} threads={1} />);
    expect(r.text()).toContain(t('dev_timings', { total: 1172, decode: 120, quality: 41, preprocess: 60, model: 951, threads: 1 }));
    expect(r.text()).toContain('5000 ms');
  });
});

describe('Retake', () => {
  it('shows the reason, says there is no result, and shows no zone', async () => {
    r = await render(<Retake reason="blurred" onRetake={() => {}} onCancel={() => {}} />);
    expect(r.text()).toContain(t('retake_title_blurred'));
    expect(r.text()).toContain(t('retake_no_result'));
    expect(r.el.querySelector('[data-zone-field], [data-zone-mark]')).toBeNull();
    for (const z of ZONES) expect(r.text()).not.toContain(t(`zone_${z}` as StringKey));
  });
});

describe('Blocked', () => {
  it('shows the technical detail and a Try again button', async () => {
    const again = vi.fn();
    r = await render(<Blocked title="T" body="B" detail="Technical detail: no backend" action="Try again" onAction={again} />);
    expect(r.text()).toContain('Technical detail: no backend'); // kept behind "More information"
    expect(r.el.querySelector('details summary')?.textContent).toBe(t('more_info'));
    await r.click([...r.el.querySelectorAll('button')].find((b) => b.textContent === 'Try again') ?? null);
    expect(again).toHaveBeenCalledOnce();
  });
});

describe('Result: headline and conditions agree (FR-05)', () => {
  it('a symptom-raised case shows Not sure as the headline, never Low risk, and says why', async () => {
    r = await render(<Result zone="unsure" zones={{ tb: 'low_risk', pneumonia: 'low_risk' }} symptoms={['cough']} raised versions={versions} saved={null} onDone={() => {}} onRetake={() => {}} onRefer={() => {}} />);
    expect(r.el.querySelector('#zone-name')?.textContent).toBe(t('zone_unsure'));
    expect(r.el.querySelector('[data-zone-field]')?.getAttribute('data-zone-field')).toBe('unsure');
    expect(r.text()).toContain(t('symptoms_raised'));
    expect(r.el.querySelector('[data-zone-field="low_risk"]')).toBeNull();
  });

  it('keeps the three versions in a closed "About this result" section', async () => {
    r = await render(<Result zone="unsure" versions={versions} saved={null} onDone={() => {}} onRetake={() => {}} />);
    const details = [...r.el.querySelectorAll('details')].find((d) => d.querySelector('summary')?.textContent === t('result_details'))!;
    expect(details, 'the section exists').toBeDefined();
    expect(details.open).toBe(false);
    expect(details.textContent).toContain(t('versions', versions));
  });
});
