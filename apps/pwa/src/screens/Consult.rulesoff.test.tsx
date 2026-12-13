// @vitest-environment jsdom
// When the draft rules are switched off (a real build before clinician sign-off), the review
// says so plainly, never "broken", never an all-clear, and points a clinician to MedGemma (ADR-29).
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Engine, EngineEvents } from '../lib/dictation/speech';
import { t } from '../strings';
import { FORBIDDEN, render, type Rendered } from '../test/render';
import { clearDraft } from '../lib/dictation/draft';

vi.mock('../lib/dictation/rules', async (orig) => {
  const real = await orig<typeof import('../lib/dictation/rules')>();
  return { ...real, DICTATION_RULES: null, RULES_STATE: 'off' };
});
const { Consult } = await import('./Consult');

let r: Rendered | undefined;
afterEach(() => { r?.unmount(); r = undefined; clearDraft(); }); // kept notes must not carry into the next test

it('rulesState tells a held-back draft from a broken file', async () => {
  const { rulesState, parseDictationRules } = await vi.importActual<typeof import('../lib/dictation/rules')>('../lib/dictation/rules');
  const file = (await import('../lib/dictation/rules.v0.json')).default;
  const draft = parseDictationRules(file);
  expect(rulesState(draft, null)).toBe('off');
  expect(rulesState(null, null)).toBe('broken');
  expect(rulesState(draft, draft)).toBe('ok');
});

describe('review with the rules switched off', () => {
  it('says the rules are off, not missing, and points a clinician to MedGemma', async () => {
    let ev: EngineEvents | null = null;
    const make = (_id: unknown, e: EngineEvents): Engine => { ev = e; return { id: 'moonshine-tiny-int8', start: async () => {}, pause() {}, resume() {}, stop: async () => {} }; };
    const deps = { isClinician: async () => true, warm: async () => {}, suggest: vi.fn(), save: vi.fn() };
    const directory = { load: async () => ({ savedAt: '', facilities: [] }), ownFacilityId: async () => null };
    r = await render(<Consult deps={deps} directory={directory} onLeave={() => {}} makeEngine={make} />);
    await r.click(r.el.querySelector('.check input'));
    await r.click([...r.el.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === t('dx_start') || b.textContent === t('dx_start'))!);
    await act(async () => { ev!.onFinal('Oxygen 86 percent, cough for three weeks.'); });
    await r.click([...r.el.querySelectorAll('button')].find((b) => b.textContent === t('dx_finish'))!);
    const step = r.el.querySelector('.dx-step')!.textContent!;
    expect(step).toContain(t('dx_rules_off'));
    expect(step).toContain(t('dx_rules_off_sub'));
    expect(step).toContain(t('reminder'));
    expect(step).not.toContain(t('dx_no_rules'));
    const card = r.el.querySelector('.dx-step')!;
    expect(card.className).toContain('zone-unsure'); // never the grey "no red flags" card (H23)
    expect(card.className).not.toContain('dx-step-none');
    expect(step).toContain(t('dx_rules_off_ai')); // clinician, AI on in dev, online
    expect(r.text()).not.toMatch(FORBIDDEN);
  });

  it('AI "manage here" with the rules off still heads at refer and starts the step at refer', async () => {
    let ev: EngineEvents | null = null;
    const make = (_id: unknown, e: EngineEvents): Engine => { ev = e; return { id: 'moonshine-tiny-int8', start: async () => {}, pause() {}, resume() {}, stop: async () => {} }; };
    const calm = { ok: true, modelVersion: 'm', promptVersion: 'p', suggestion: { runs: 5, asked: 5, notes: null, redFlags: [], missing: [], wordingFlag: false, conditions: [], medicines: [],
      nextStep: { action: 'manage_here', agree: 5, split: { refer_urgently: 0, refer: 0, manage_here: 5 }, reason: 'r', services: [], tests: [] } } };
    const deps = { isClinician: async () => true, warm: async () => {}, suggest: async () => calm, save: vi.fn() };
    const directory = { load: async () => ({ savedAt: '', facilities: [] }), ownFacilityId: async () => null };
    r = await render(<Consult deps={deps as never} directory={directory} onLeave={() => {}} makeEngine={make} />);
    const btn = (name: string) => [...r!.el.querySelectorAll('button')].find((b) => b.textContent === name || b.getAttribute('aria-label') === name)!;
    await r.click(r.el.querySelector('.check input'));
    await r.click(btn(t('dx_start')));
    await act(async () => { ev!.onFinal('40 year old woman with a headache since yesterday, blood pressure 120 over 80.'); });
    await r.click(btn(t('dx_finish')));
    await r.click(btn(t('ai_ask')));
    const head = r.el.querySelector('.ai .dx-step')!;
    expect(head.textContent).toContain(t('ai_serious_refer'));
    expect(btn(t('ai_act_refer')).getAttribute('aria-pressed')).toBe('true');
    expect(r.el.querySelector('.ai')!.textContent).toContain(t('ai_no_rules_floor'));
  });
});

