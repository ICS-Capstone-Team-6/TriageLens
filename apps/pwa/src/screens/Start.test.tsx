// @vitest-environment jsdom
// Start (E8-11): two ways to begin, each a real link, chosen with one tap.
import { afterEach, describe, expect, it } from 'vitest';
import { t } from '../strings';
import { render, type Rendered } from '../test/render';
import { Start } from './Start';

let r: Rendered | undefined;
afterEach(() => { r?.unmount(); r = undefined; });

describe('Start', () => {
  it('offers scan and dictation as real links', async () => {
    r = await render(<Start online clinician={false} />);
    const hrefs = [...r.el.querySelectorAll('main a')].map((a) => a.getAttribute('href'));
    expect(hrefs).toContain('#/scan');
    expect(hrefs).toContain('#/consult');
    expect(r.el.querySelector('h1')?.textContent).toBe(t('start_title'));
    expect(r.text()).not.toContain(t('start_ai'));
  });

  it('links to About and limits', async () => {
    r = await render(<Start online clinician={false} />);
    const link = [...r.el.querySelectorAll('a')].find((a) => a.getAttribute('href') === '#/about') as HTMLAnchorElement;
    expect(link.textContent).toBe(t('about_link'));
  });

  it('says dictation works offline when there is no connection', async () => {
    r = await render(<Start online={false} clinician />);
    expect(r.text()).toContain(t('start_dictate_off'));
    expect(r.text()).toContain(t('start_ai'));
  });
});
