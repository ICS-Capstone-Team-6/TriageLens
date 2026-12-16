// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest';
import { t } from '@/strings';
import { getPrefs, setPrefs } from '@/lib/prefs';
import { render } from '../test/render';
import { SettingsScreen } from './SettingsScreen';

afterEach(() => setPrefs({ textSize: 'normal', contrast: false, lessMotion: false, readAloud: false }));

describe('Profile and settings', () => {
  it('applies each setting to the page and keeps it on the phone', async () => {
    const r = await render(<SettingsScreen email="fake@example.org" role="worker" onBack={() => {}} />);
    await r.click(r.el.querySelectorAll('input[name="text-size"]')[2]);
    const contrast = [...r.el.querySelectorAll('[role="switch"]')][0];
    await r.click(contrast);
    expect(document.documentElement.dataset.text).toBe('larger');
    expect(document.documentElement.dataset.contrast).toBe('high');
    expect(contrast.getAttribute('aria-checked')).toBe('true');
    expect(JSON.parse(localStorage.getItem('triagelens-prefs')!)).toMatchObject({ textSize: 'larger', contrast: true });
    r.unmount();
  });

  it('turns read aloud off where the phone has no voice of its own', async () => {
    const r = await render(<SettingsScreen email="fake@example.org" role="admin" onBack={() => {}} />);
    const speak = [...r.el.querySelectorAll<HTMLButtonElement>('[role="switch"]')][2];
    expect(speak.disabled).toBe(true);
    expect(r.text()).toContain(t('settings_speak_none'));
    expect(getPrefs().readAloud).toBe(false);
    r.unmount();
  });
});
