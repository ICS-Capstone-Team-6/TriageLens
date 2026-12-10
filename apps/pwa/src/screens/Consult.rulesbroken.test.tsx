// @vitest-environment jsdom
// A broken rules file is a red alert, never the calm "no red flags" card (TRD 7.2, H23).
import { act } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Engine, EngineEvents } from '../lib/dictation/speech';
import { t } from '../strings';
import { FORBIDDEN, render, type Rendered } from '../test/render';
import { clearDraft } from '../lib/dictation/draft';

vi.mock('../lib/dictation/rules', async (orig) => {
  const real = await orig<typeof import('../lib/dictation/rules')>();
  return { ...real, DICTATION_RULES: null, RULES_STATE: 'broken' };
});
const { Consult } = await import('./Consult');

let r: Rendered | undefined;
afterEach(() => { r?.unmount(); r = undefined; clearDraft(); }); // kept notes must not carry into the next test

describe('review with a broken rules file', () => {
  it('shows a red alert, never a calm card', async () => {
    let ev: EngineEvents | null = null;
    const make = (_id: unknown, e: EngineEvents): Engine => { ev = e; return { id: 'moonshine-tiny-int8', start: async () => {}, pause() {}, resume() {}, stop: async () => {} }; };
    const deps = { isClinician: async () => true, warm: async () => {}, suggest: vi.fn(), save: vi.fn() };
    const directory = { load: async () => ({ savedAt: '', facilities: [] }), ownFacilityId: async () => null };
    r = await render(<Consult deps={deps} directory={directory} onLeave={() => {}} makeEngine={make} />);
    await r.click(r.el.querySelector('.check input'));
    await r.click([...r.el.querySelectorAll('button')].find((b) => b.getAttribute('aria-label') === t('dx_start') || b.textContent === t('dx_start'))!);
    await act(async () => { ev!.onFinal('Oxygen 86 percent, cough for three weeks.'); });
    await r.click([...r.el.querySelectorAll('button')].find((b) => b.textContent === t('dx_finish'))!);
    const card = r.el.querySelector('.dx-step')!;
    expect(card.textContent).toContain(t('dx_no_rules'));
    expect(card.className).toContain('zone-refer_now');
    expect(card.getAttribute('role')).toBe('alert');
    expect(r.text()).not.toMatch(FORBIDDEN);
  });
});
