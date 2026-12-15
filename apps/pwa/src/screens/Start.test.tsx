// @vitest-environment jsdom
// Start (E8-11): two ways to begin, each a real link, chosen with one tap.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { t } from '../strings';
import { render, type Rendered } from '../test/render';
import { Start } from './Start';

let r: Rendered | undefined;
afterEach(() => { r?.unmount(); r = undefined; });

describe('Start', () => {
  it('offers scan and dictation as links and reports the choice', async () => {
    const pick = vi.fn();
    r = await render(<Start onSignOut={null} tabs={[]} online clinician={false} onPick={pick} />);
    const links = [...r.el.querySelectorAll('a.mode')] as HTMLAnchorElement[];
    expect(links.map((a) => a.getAttribute('href'))).toEqual(['#/scan', '#/consult']);
    expect(r.el.querySelector('h1')?.textContent).toBe(t('start_title'));
    await r.click(links[1]);
    expect(pick).toHaveBeenCalledWith('#/consult');
    expect(r.text()).not.toContain(t('start_ai'));
  });

  it('says dictation works offline when there is no connection', async () => {
    r = await render(<Start onSignOut={null} tabs={[]} online={false} clinician onPick={() => {}} />);
    expect(r.text()).toContain(t('start_dictate_off'));
    expect(r.text()).toContain(t('start_ai'));
  });
});
