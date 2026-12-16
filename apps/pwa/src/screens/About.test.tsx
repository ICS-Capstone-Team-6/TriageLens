// @vitest-environment jsdom
// About and limits (H10): the page that keeps a demo from being read as more than it is.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { t, type StringKey } from '../strings';
import { FORBIDDEN, render, type Rendered } from '../test/render';
import { About } from './About';

let r: Rendered | undefined;
afterEach(() => { r?.unmount(); r = undefined; });

const LIMITS = [1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => t(`about_limit_${n}` as StringKey));

describe('About', () => {
  it('says plainly that it is for demonstration and not fit to screen patients', async () => {
    r = await render(<About onBack={() => {}} />);
    expect(r.text()).toContain('demonstration with public or fake data only');
    expect(r.text()).toContain('not fit to screen patients');
    expect(r.text()).toContain(t('reminder'));
  });

  it('lists every limit', async () => {
    r = await render(<About onBack={() => {}} />);
    for (const l of LIMITS) expect(r.text()).toContain(l);
  });

  it('names the intended-use limits and what is sent to the server', async () => {
    r = await render(<About onBack={() => {}} />);
    expect(r.text()).toContain('not for emergencies');
    expect(r.text()).toContain('not a certified medical device');
    expect(r.text()).toContain('aged 15 and over');
    expect(r.text()).toContain(t('about_data_3'));
  });

  it('uses no forbidden result wording', async () => {
    r = await render(<About onBack={() => {}} />);
    expect(r.text()).not.toMatch(FORBIDDEN);
  });

  it('goes back', async () => {
    const back = vi.fn();
    r = await render(<About onBack={back} />);
    await r.click([...r.el.querySelectorAll('button')].find((b) => b.textContent === t('back')) ?? null);
    expect(back).toHaveBeenCalled();
  });
});
