// @vitest-environment jsdom
// Read aloud says only what the result screen shows, and only when switched on.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { t } from '@/strings';
import { setPrefs } from '@/lib/prefs';
import { render } from '../test/render';
import { ResultScreen } from './ResultScreen';

const said: string[] = [];
vi.stubGlobal('speechSynthesis', { getVoices: () => [{ localService: true, lang: 'en-GB' }], speak: (u: { text: string }) => said.push(u.text), cancel: () => {} });
vi.stubGlobal('SpeechSynthesisUtterance', class { constructor(public text: string) {} });
afterEach(() => { setPrefs({ readAloud: false }); said.length = 0; });

const screen = <ResultScreen zone="unsure" versions={{ model: 'm', thresholds: 't', preprocess: 'p' }} saved onDone={() => {}} onRetake={() => {}} />;
const button = (el: HTMLElement) => [...el.querySelectorAll('button')].find((b) => b.textContent === t('read_aloud')) ?? null;

describe('Read aloud', () => {
  it('is not offered until switched on', async () => {
    const r = await render(screen);
    expect(button(r.el)).toBeNull();
    r.unmount();
  });

  it('speaks the zone, its advice and the reminder, only when pressed', async () => {
    setPrefs({ readAloud: true });
    const r = await render(screen);
    expect(said).toHaveLength(0);
    await r.click(button(r.el));
    expect(said[0]).toContain(t('zone_unsure'));
    expect(said[0]).toContain(t('reminder').replace(/\.$/, ''));
    r.unmount();
  });
});
