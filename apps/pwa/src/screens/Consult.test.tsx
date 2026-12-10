// @vitest-environment jsdom
// Dictated consult (E8-11, ADR-29): consent before recording, live key points, the rules'
// next step (never an all-clear), and AI suggestions only for clinicians, each medicine
// decided before saving, nothing of the transcript in what is saved.
import { act } from 'react';
import { clearDraft } from '../lib/dictation/draft';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ConsultDeps, Decision, SuggestResult } from '../lib/dictation/consult';
import type { Engine, EngineEvents } from '../lib/dictation/speech';
import { t } from '../strings';
import { FORBIDDEN, render, type Rendered } from '../test/render';
import { Consult } from './Consult';

let r: Rendered | undefined;
afterEach(() => { r?.unmount(); r = undefined; clearDraft(); });

const TALK = '34-year-old man, coughing for three weeks with night sweats. Oxygen 86%, pulse 104.';

function fakeEngine() {
  const box: { ev: EngineEvents | null; started: number } = { ev: null, started: 0 };
  const make = (_id: unknown, ev: EngineEvents): Engine => {
    box.ev = ev;
    return { id: 'moonshine-tiny-int8', start: async () => { box.started++; }, pause() {}, resume() {}, stop: async () => {} };
  };
  return { box, make };
}

const answer: SuggestResult = {
  ok: true, modelVersion: 'google/medgemma-2-E4B-it', promptVersion: 'consult-prompt-v1',
  suggestion: {
    runs: 5, asked: 5, notes: null, redFlags: [], missing: [], wordingFlag: false,
    conditions: [{ item: { name: 'Pulmonary tuberculosis', reasons: ['cough'], against: [] }, agree: 4 }],
    nextStep: { action: 'manage_here', agree: 3, reason: 'r', services: [], tests: [] },
    medicines: [{ item: { name: 'Paracetamol', dose: '1 g', route: 'by mouth', frequency: '8 hourly', duration: '3 days', for: 'fever', cautions: [] }, agree: 4 }],
  },
};

function deps(clinician: boolean, save = vi.fn(async (_d: Decision) => true)): ConsultDeps & { save: typeof save } {
  return { isClinician: async () => clinician, warm: async () => {}, suggest: async () => answer, save };
}
const directory = { load: async () => ({ savedAt: '', facilities: [] }), ownFacilityId: async () => null };
const button = (el: HTMLElement, name: string) => [...el.querySelectorAll('button')].find((b) => b.textContent === name || b.getAttribute('aria-label') === name) as HTMLButtonElement;

async function talk(d: ConsultDeps, words = TALK) {
  const { box, make } = fakeEngine();
  r = await render(<Consult deps={d} directory={directory} onLeave={() => {}} makeEngine={make} />);
  const start = button(r.el, t('dx_start'));
  expect(start.disabled).toBe(true); // consent first
  await r.click(r.el.querySelector('.check input'));
  expect(start.disabled).toBe(false);
  await r.click(start);
  expect(box.started).toBe(1);
  await act(async () => { box.ev!.onFinal(words); box.ev!.onDraft('and he says'); });
  return box;
}

describe('Consult', () => {
  it('shows the words and fills the key points while talking', async () => {
    await talk(deps(false));
    expect(r!.el.querySelector('.dx-transcript')?.textContent).toContain('night sweats');
    expect(r!.el.querySelector('.dx-transcript .draft')?.textContent).toContain('and he says');
    const points = r!.el.querySelector('.dx-points')!.textContent!;
    expect(points).toContain('Oxygen');
    expect(points).toContain('86 %');
    expect(r!.el.querySelectorAll('mark.hit').length).toBeGreaterThan(2);
  });

  it('colours heard vital signs: green when captured, never green when a rule flags them', async () => {
    const box = await talk(deps(false));
    const marks = [...r!.el.querySelectorAll('mark.vital')] as HTMLElement[];
    const tone = (word: string) => marks.find((m) => m.textContent!.includes(word))?.className;
    expect(tone('86')).toContain('red'); // oxygen below 90 is a red flag
    expect(marks.find((m) => m.textContent!.includes('86'))!.textContent).toContain(t('dx_flag_red')); // words, not colour alone
    expect(r!.el.querySelector('.dx-points')!.textContent).toContain(t('dx_flag_watch'));
    expect(tone('104')).toContain('watch'); // pulse 100 or more is a watch flag
    await act(async () => { box.ev!.onDraft(''); box.ev!.onFinal('Temperature 36.8.'); });
    const temp = ([...r!.el.querySelectorAll('mark.vital')] as HTMLElement[]).find((m) => m.textContent!.includes('36.8'))!;
    expect(temp.className).toBe('hit vital');
  });

  it('suggests a referral from the rules on review, with no forbidden words', async () => {
    await talk(deps(false));
    await r!.click(button(r!.el, t('dx_finish')));
    expect(r!.el.querySelector('.dx-step')?.textContent).toContain(t('dx_refer'));
    expect(r!.text()).toContain('Oxygen below 90%');
    expect(r!.text()).not.toMatch(FORBIDDEN);
    expect(r!.el.querySelector('.ai')).toBeNull(); // a health worker never sees the AI panel
  });

  it('shows the reminder with the next step on review', async () => {
    await talk(deps(false));
    await r!.click(button(r!.el, t('dx_finish')));
    expect(r!.el.querySelector('.dx-step')?.textContent).toContain(t('reminder'));
  });

  it('asks twice before an edit takes away a red flag', async () => {
    await talk(deps(false));
    await r!.click(button(r!.el, t('dx_finish')));
    await r!.click(button(r!.el, t('dx_change', { label: 'Oxygen' })));
    const input = r!.el.querySelector('.rv-edit input') as HTMLInputElement;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '97');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await r!.click(button(r!.el, t('dx_edit_done')));
    expect(r!.el.querySelector('.rv-warn')?.textContent).toBe(t('dx_edit_red'));
    expect(r!.el.querySelector('.dx-step')?.textContent).toContain(t('dx_refer')); // not changed yet
    await r!.click(button(r!.el, t('dx_edit_done')));
    expect(r!.el.querySelector('.rv-warn')).toBeNull();
  });

  it('never reads as an all-clear when no red flag is heard', async () => {
    await talk(deps(false), 'She has a headache since yesterday, blood pressure 120 over 80.');
    await r!.click(button(r!.el, t('dx_finish')));
    expect(r!.text()).toContain(t('dx_none'));
    expect(r!.text()).toContain(t('dx_none_sub'));
  });

  it('shows a speech error with a way to keep going', async () => {
    const box = await talk(deps(false));
    await act(async () => box.ev!.onError('mic_denied'));
    expect(r!.el.querySelector('[role="alert"]')?.textContent).toBe(t('dx_err_mic_denied'));
    expect(button(r!.el, t('dx_type'))).toBeTruthy();
  });

  it('lets a clinician decide each medicine, starts the step at refer, and saves no transcript', async () => {
    const d = deps(true);
    await talk(d);
    await r!.click(button(r!.el, t('dx_finish')));
    await r!.click(button(r!.el, t('ai_ask')));
    expect(r!.text()).toContain('Pulmonary tuberculosis');
    expect(r!.text()).toContain(t('ai_agree', { k: 4, n: 5 }));
    expect(r!.text()).toContain(t('ai_conflict')); // rules say refer, AI says manage here
    expect(button(r!.el, t('ai_act_refer')).getAttribute('aria-pressed')).toBe('true');
    const saveBtn = button(r!.el, t('ai_save'));
    expect(saveBtn.disabled).toBe(true);
    await r!.click(button(r!.el, t('ai_approve')));
    expect(saveBtn.disabled).toBe(false);
    await r!.click(saveBtn);
    expect(d.save).toHaveBeenCalledTimes(1);
    const saved = d.save.mock.calls[0][0];
    expect(saved).toMatchObject({ nextStep: 'refer', medicines: [{ name: 'Paracetamol', choice: 'approved' }], modelVersion: 'google/medgemma-2-E4B-it' });
    expect(JSON.stringify(saved)).not.toContain('night sweats');
    expect(r!.text()).toContain(t('ai_saved'));
  });

  it('AI panel: fake-cases banner and reminder; a rules TB test still starts at refer, with the split shown', async () => {
    const split: SuggestResult = { ...answer, suggestion: { ...answer.suggestion!, nextStep: { action: 'manage_here', agree: 3, split: { refer_urgently: 0, refer: 2, manage_here: 3 }, reason: 'r', services: [], tests: [] } } } as SuggestResult;
    const d = { ...deps(true), suggest: async () => split };
    await talk(d, '40 year old woman, cough for three weeks and night sweats, pulse 80.');
    await r!.click(button(r!.el, t('dx_finish')));
    expect(r!.el.querySelector('.dx-step')?.textContent).toContain(t('dx_tb'));
    await r!.click(button(r!.el, t('ai_ask')));
    const ai = r!.el.querySelector('.ai')!.textContent!;
    expect(ai).toContain(t('ai_fake_only'));
    expect(ai).toContain(t('reminder'));
    expect(ai).toContain('Answers split');
    expect(button(r!.el, t('ai_act_refer')).getAttribute('aria-pressed')).toBe('true');
  });

  it('requires a new AI request after editing a reviewed finding', async () => {
    const d = deps(true);
    await talk(d);
    await r!.click(button(r!.el, t('dx_finish')));
    await r!.click(button(r!.el, t('ai_ask')));
    expect(button(r!.el, t('ai_save'))).toBeTruthy();

    await r!.click(button(r!.el, t('dx_change', { label: 'Oxygen' })));
    const input = r!.el.querySelector('.rv-edit input') as HTMLInputElement;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, '97');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await r!.click(button(r!.el, t('dx_edit_done')));
    await r!.click(button(r!.el, t('dx_edit_done')));

    expect(button(r!.el, t('ai_ask'))).toBeTruthy();
    expect(button(r!.el, t('ai_save'))).toBeUndefined();
    expect(r!.el.querySelector('.ai')?.textContent).not.toContain('Pulmonary tuberculosis');
    expect(d.save).not.toHaveBeenCalled();
  });

  it('discards a late AI answer after the transcript changes', async () => {
    let deliver!: (result: SuggestResult) => void;
    const oldAnswer = new Promise<SuggestResult>((resolve) => { deliver = resolve; });
    const suggest = vi.fn<ConsultDeps['suggest']>().mockResolvedValue(answer).mockReturnValueOnce(oldAnswer);
    const d = { ...deps(true), suggest };
    await talk(d);
    await r!.click(button(r!.el, t('dx_finish')));
    await r!.click(button(r!.el, t('ai_ask')));
    expect(suggest).toHaveBeenCalledOnce();

    const edit = r!.el.querySelector('textarea.dx-text') as HTMLTextAreaElement;
    const revised = '34-year-old man, headache since yesterday. Oxygen 97%, pulse 80.';
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(edit, revised);
      edit.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => { deliver(answer); });

    expect(button(r!.el, t('ai_save'))).toBeUndefined();
    expect(r!.el.querySelector('.ai')?.textContent).not.toContain('Pulmonary tuberculosis');
    await r!.click(button(r!.el, t('ai_ask')));
    expect(suggest).toHaveBeenLastCalledWith(expect.objectContaining({ transcript: revised }));
    expect(button(r!.el, t('ai_save'))).toBeTruthy();
  });

  it('AI panel says how long to wait when the per-user limit is reached', async () => {
    const d = { ...deps(true), suggest: async (): Promise<SuggestResult> => ({ ok: false, error: 'rate_limited', retryAfter: 600 }) };
    await talk(d);
    await r!.click(button(r!.el, t('dx_finish')));
    await r!.click(button(r!.el, t('ai_ask')));
    expect(r!.el.querySelector('.ai [role="alert"]')?.textContent).toBe(t('ai_err_rate_limited', { m: 10 }));
    expect(r!.el.querySelector('.dx-step')?.textContent).toContain(t('dx_refer')); // the phone's step still stands
  });

  it('AI panel hides medicines when no age was heard (H24)', async () => {
    await talk(deps(true), 'Cough for three weeks with night sweats. Oxygen 86%.');
    await r!.click(button(r!.el, t('dx_finish')));
    await r!.click(button(r!.el, t('ai_ask')));
    expect(r!.text()).toContain(t('ai_meds_hidden_age'));
    expect(r!.text()).not.toContain('Paracetamol');
    expect(button(r!.el, t('ai_save')).disabled).toBe(false);
  });

  it('keeps the notes when the worker leaves to scan, and brings them back (memory only)', async () => {
    const { box, make } = fakeEngine();
    const onScan = vi.fn();
    r = await render(<Consult deps={deps(false)} directory={directory} onLeave={() => {}} onScan={onScan} makeEngine={make} />);
    await r.click(r.el.querySelector('.check input'));
    await r.click(button(r.el, t('dx_start')));
    await act(async () => { box.ev!.onFinal(TALK); });
    await r.click(button(r.el, t('dx_finish')));
    await r.click(button(r.el, t('dx_scan')));
    expect(onScan).toHaveBeenCalledTimes(1);
    r.unmount();
    expect(localStorage.length + sessionStorage.length).toBe(0);
    // Back again: first asked whether this is the same person; nothing else shows until then (H29).
    r = await render(<Consult deps={deps(false)} directory={directory} onLeave={() => {}} onScan={onScan} makeEngine={make} />);
    expect(r.el.textContent).toContain(t('dx_back_body'));
    expect(r.el.querySelector('[aria-labelledby="dx-points"]')).toBeNull();
    expect(r.el.textContent).not.toContain('Oxygen');
    await r.click(button(r.el, t('dx_back_yes')));
    expect(r.el.querySelector('[aria-labelledby="dx-points"]')!.textContent).toContain('Oxygen');
    expect(r.el.querySelector('textarea')!.value).toContain('night sweats');
  });

  it('leaving asks: keep the notes, clear them, or stay; clearing drops them', async () => {
    const { box, make } = fakeEngine();
    const onLeave = vi.fn();
    r = await render(<Consult deps={deps(false)} directory={directory} onLeave={onLeave} makeEngine={make} />);
    await r.click(r.el.querySelector('.check input'));
    await r.click(button(r.el, t('dx_start')));
    await act(async () => { box.ev!.onFinal(TALK); });
    await r.click(button(r.el, t('dx_finish')));
    await r.click(button(r.el, t('dx_finish_consult')));
    await r.click(button(r.el, t('dx_leave_yes')));
    expect(onLeave).toHaveBeenCalledTimes(1);
    r.unmount();
    r = await render(<Consult deps={deps(false)} directory={directory} onLeave={onLeave} makeEngine={make} />);
    expect(r.el.querySelector('textarea')).toBeNull(); // a fresh consult
  });

  it('a removed red flag stays removed after leaving and coming back', async () => {
    const { box, make } = fakeEngine();
    r = await render(<Consult deps={deps(false)} directory={directory} onLeave={() => {}} onScan={() => {}} makeEngine={make} />);
    await r.click(r.el.querySelector('.check input'));
    await r.click(button(r.el, t('dx_start')));
    await act(async () => { box.ev!.onFinal(TALK); });
    await r.click(button(r.el, t('dx_finish')));
    const x = button(r.el, t('dx_remove', { label: 'Pulse' }));
    await r.click(x);
    expect(r.el.querySelector('[aria-labelledby="dx-points"]')!.textContent).not.toContain('Pulse');
    await r.click(button(r.el, t('dx_scan')));
    r.unmount();
    r = await render(<Consult deps={deps(false)} directory={directory} onLeave={() => {}} makeEngine={make} />);
    await r.click(button(r.el, t('dx_back_yes')));
    expect(r.el.querySelector('[aria-labelledby="dx-points"]')!.textContent).not.toContain('Pulse');
    expect(r.el.querySelector('[aria-labelledby="dx-points"]')!.textContent).toContain('Oxygen');
  });

  it('not the same person: clears the notes and asks for consent again', async () => {
    const { box, make } = fakeEngine();
    r = await render(<Consult deps={deps(false)} directory={directory} onLeave={() => {}} onScan={() => {}} makeEngine={make} />);
    await r.click(r.el.querySelector('.check input'));
    await r.click(button(r.el, t('dx_start')));
    await act(async () => { box.ev!.onFinal(TALK); });
    await r.click(button(r.el, t('dx_finish')));
    await r.click(button(r.el, t('dx_scan')));
    r.unmount();
    r = await render(<Consult deps={deps(false)} directory={directory} onLeave={() => {}} makeEngine={make} />);
    await r.click(button(r.el, t('dx_back_no')));
    expect(button(r.el, t('dx_start')).disabled).toBe(true); // consent first, again
    expect(r.el.textContent).not.toContain('night sweats');
  });
});

