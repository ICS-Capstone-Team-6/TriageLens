// @vitest-environment jsdom
// Age dial (H5): opens blank, taps and keys choose a band, a swipe counts only at rest.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { t } from '../strings';
import { render, type Rendered } from '../test/render';
import { AgeDial } from './AgeDial';

let r: Rendered | undefined;
afterEach(() => { r?.unmount(); r = undefined; vi.useRealTimers(); });

const radios = (el: HTMLElement) => [...el.querySelectorAll<HTMLButtonElement>('[role="radio"]')];
const checked = (el: HTMLElement) => radios(el).filter((b) => b.getAttribute('aria-checked') === 'true').map((b) => b.textContent);

describe('AgeDial', () => {
  it('opens on the blank stop with no band chosen', async () => {
    r = await render(<AgeDial value={null} onChange={() => {}} />);
    expect(r.el.querySelector('[role="radiogroup"]')?.getAttribute('aria-label')).toBe(t('age_question'));
    expect(checked(r.el)).toEqual([t('age_dial_blank')]);
    expect(radios(r.el).map((b) => b.textContent)).toEqual([t('age_dial_blank'), t('age_under_15'), '15-24', '25-34', '35-44', '45-54', '55-64', '65+']);
  });

  it('chooses a band on tap', async () => {
    const onChange = vi.fn();
    r = await render(<AgeDial value={null} onChange={onChange} />);
    await r.click(radios(r.el).find((b) => b.textContent === '45-54')!);
    expect(onChange).toHaveBeenCalledWith('45-54');
  });

  it('moves one stop per arrow key, from the current value', async () => {
    const onChange = vi.fn();
    r = await render(<AgeDial value="25-34" onChange={onChange} />);
    const group = r.el.querySelector('[role="radiogroup"]')!;
    await act(async () => { group.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true })); });
    expect(onChange).toHaveBeenLastCalledWith('35-44');
    await act(async () => { group.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true })); });
    expect(onChange).toHaveBeenLastCalledWith('15-24');
  });

  it('keeps one tab stop, on the chosen band', async () => {
    r = await render(<AgeDial value="65+" onChange={() => {}} />);
    expect(radios(r.el).filter((b) => b.tabIndex === 0).map((b) => b.textContent)).toEqual(['65+']);
  });

  it('does not choose while the strip is still moving (a fling past Under 15 never counts)', async () => {
    vi.useFakeTimers();
    const onChange = vi.fn();
    r = await render(<AgeDial value={null} onChange={onChange} />);
    await act(async () => { vi.advanceTimersByTime(100); }); // let the opening centring finish
    const strip = r.el.querySelector<HTMLElement>('.dial-strip')!;
    await act(async () => { strip.dispatchEvent(new Event('scroll')); });
    await act(async () => { vi.advanceTimersByTime(100); strip.dispatchEvent(new Event('scroll')); });
    expect(onChange).not.toHaveBeenCalled();
    await act(async () => { vi.advanceTimersByTime(200); });
    // jsdom has no layout, so the strip comes to rest on the first stop: the blank one, which is no change.
    expect(onChange).not.toHaveBeenCalled();
  });
});
