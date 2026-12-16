// @vitest-environment jsdom
// Dictated consult (E8-11, ADR-29): consent before recording, live key points, the rules'
// next step (never an all-clear), and AI suggestions only for clinicians, each medicine
// decided before saving, nothing of the transcript in what is saved.
import { act } from 'react';
import { clearDraft } from '../lib/dictation/draft';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ConsultDeps, Decision, SuggestResult } from '../lib/dictation/consult';
import type { Engine, EngineEvents, EngineId } from '../lib/dictation/speech';
import { t } from '../strings';
import { FORBIDDEN, render, type Rendered } from '../test/render';
import { Consult } from './Consult';

let r: Rendered | undefined;
afterEach(() => { r?.unmount(); r = undefined; clearDraft(); });

const TALK = '34-year-old man, coughing for three weeks with night sweats. Oxygen 86%, pulse 104.';

function fakeEngine(id: EngineId = 'moonshine-tiny-int8') {
  const box: { ev: EngineEvents | null; started: number } = { ev: null, started: 0 };
  const make = (_id: unknown, ev: EngineEvents): Engine => {
    box.ev = ev;
    return { id, start: async () => { box.started++; }, pause() {}, resume() {}, stop: async () => {} };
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

async function talk(d: ConsultDeps, words = TALK, engineId?: EngineId) {
  const { box, make } = fakeEngine(engineId);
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

  it('online, adds the key points MedGemma heard that the word list missed, marked and removable (ADR-30)', async () => {
    const extract = vi.fn(async () => ({ ok: true as const, modelVersion: 'm', promptVersion: 'keypoints-prompt-v1', points: [
      { group: 'symptom' as const, label: 'Gums oozing', value: 'Yes', present: true, quote: 'gums oozing since Sunday' },
      { group: 'history' as const, label: 'Invented thing', value: 'Yes', present: true, quote: 'words nobody said at all' },
    ] }));
    await talk({ ...deps(false), extract }, `${TALK} Her gums oozing since Sunday.`, 'web-speech');
    await r!.click(button(r!.el, t('dx_finish')));
    await act(async () => { await new Promise((res) => setTimeout(res, 800)); });
    expect(extract).toHaveBeenCalledTimes(1);
    const list = () => r!.el.querySelector('[aria-labelledby="dx-points"]')!.textContent!;
    expect(list()).not.toContain('Invented thing'); // its words are not in the transcript
    expect(list()).toContain('Gums oozing');
    expect(list()).toContain(t('dx_heard_ai', { q: 'gums oozing since Sunday' }));
    expect(list()).toContain(t('dx_ai_added', { n: 1 }));
    await r!.click(button(r!.el, t('dx_remove', { label: 'Gums oozing' })));
    expect(list()).not.toContain('Gums oozing');
  });

  it('recorded "on this phone": the notes never go to MedGemma, even with signal (H27)', async () => {
    const extract = vi.fn();
    await talk({ ...deps(false), extract });
    await r!.click(button(r!.el, t('dx_finish')));
    await act(async () => { await new Promise((res) => setTimeout(res, 800)); });
    expect(extract).not.toHaveBeenCalled();
    expect(r!.el.textContent).toContain(t('dx_ai_on_phone'));
  });

  it('offline, says the key points come from the word list only and does not call MedGemma', async () => {
    const extract = vi.fn();
    Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => false });
    try {
      await talk({ ...deps(false), extract }, TALK, 'web-speech');
      await r!.click(button(r!.el, t('dx_finish')));
      await act(async () => { await new Promise((res) => setTimeout(res, 800)); });
      expect(extract).not.toHaveBeenCalled();
      expect(r!.el.textContent).toContain(t('dx_ai_offline'));
    } finally {
      Object.defineProperty(navigator, 'onLine', { configurable: true, get: () => true });
    }
  });

  it('AI answer says how serious it is and lists the nearest facilities with the services it named', async () => {
    const own = { id: 'own', name: 'FAKE Own Clinic', district: 'Demo', region: 'Demo', lat: 5.6, lng: -0.19, phone: '+233000000001', openingHours: null, services: [], servicesConfirmedAt: null };
    const far = { ...own, id: 'far', name: 'FAKE Far Hospital', lat: 6.7, lng: -1.6, services: ['oxygen', 'inpatient'] };
    const near = { ...own, id: 'near', name: 'FAKE Near Hospital', lat: 5.65, lng: -0.2, services: ['oxygen', 'inpatient'] };
    const dir = { load: async () => ({ savedAt: '', facilities: [own, far, near] }), ownFacilityId: async () => 'own' };
    const urgent = { ...answer, suggestion: { ...answer.suggestion!, nextStep: { action: 'refer_urgently', agree: 2, split: { refer_urgently: 2, refer: 0, manage_here: 3 }, reason: 'r', services: ['oxygen', 'teleport'], tests: [] }, redFlags: ['low oxygen'] } } as SuggestResult;
    const { box, make } = fakeEngine();
    r = await render(<Consult deps={{ ...deps(true), suggest: async () => urgent }} directory={dir} onLeave={() => {}} makeEngine={make} />);
    await r.click(r.el.querySelector('.check input'));
    await r.click(button(r.el, t('dx_start')));
    await act(async () => { box.ev!.onFinal(TALK); });
    await r.click(button(r.el, t('dx_finish')));
    await r.click(button(r.el, t('ai_ask')));
    await act(async () => { await new Promise((res) => setTimeout(res, 0)); });
    const head = r.el.querySelector('.ai .dx-step')!;
    expect(head.className).toContain('zone-refer_now');
    expect(head.textContent).toContain(t('ai_serious_refer_urgently'));
    expect(head.textContent).toContain('low oxygen');
    const places = [...r.el.querySelectorAll('.ai .place-list b')].map((b) => b.textContent);
    expect(places).toEqual(['FAKE Near Hospital', 'FAKE Far Hospital']); // nearest first; the clinic itself is left out
    await r.click(button(r.el, t('ai_act_manage_here')));
    expect(r.el.querySelector('.ai .place-list')).toBeNull(); // only a referral lists facilities
  });

  it('AI "manage here" is never shown as low risk', async () => {
    const calm = { ...answer, suggestion: { ...answer.suggestion!, nextStep: { action: 'manage_here', agree: 5, split: { refer_urgently: 0, refer: 0, manage_here: 5 }, reason: 'r', services: [], tests: [] } } } as SuggestResult;
    await talk({ ...deps(true), suggest: async () => calm }, '40 year old woman with a headache since yesterday, blood pressure 120 over 80.');
    await r!.click(button(r!.el, t('dx_finish')));
    await r!.click(button(r!.el, t('ai_ask')));
    const head = r!.el.querySelector('.ai .dx-step')!;
    expect(head.textContent).toContain(t('ai_serious_manage_here'));
    expect(head.className).not.toContain('zone-low');
  });

  it('AI heading follows the rules up: rules say refer, AI says manage here', async () => {
    const calm = { ...answer, suggestion: { ...answer.suggestion!, nextStep: { action: 'manage_here', agree: 5, split: { refer_urgently: 0, refer: 0, manage_here: 5 }, reason: 'r', services: ['herbalist'], tests: [] } } } as SuggestResult;
    await talk({ ...deps(true), suggest: async () => calm }); // TALK has oxygen 86%: the rules refer
    await r!.click(button(r!.el, t('dx_finish')));
    await r!.click(button(r!.el, t('ai_ask')));
    const head = r!.el.querySelector('.ai .dx-step')!;
    expect(head.textContent).toContain(t('ai_serious_refer'));
    expect(head.className).toContain('zone-unsure');
    expect(r!.el.querySelector('.ai')!.textContent).toContain('herbalist'); // unknown services still shown
    expect(r!.el.querySelector('.ai')!.textContent).toContain(t('ai_places_unknown'));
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
    await r.click(button(document.body, t('dx_leave_yes')));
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
