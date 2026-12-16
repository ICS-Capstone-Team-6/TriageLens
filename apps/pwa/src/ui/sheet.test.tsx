// @vitest-environment jsdom
// Sheet: closes with Escape, and typing in it must not lose focus when the screen re-renders.
import { act, useState } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { render, type Rendered } from '../test/render';
import { Sheet } from './kit';

let r: Rendered | undefined;
afterEach(() => { r?.unmount(); r = undefined; });
let rerender = () => {};

function Host() {
  const [n, setN] = useState(0);
  rerender = () => setN((v) => v + 1);
  // A new onClose each render, as the screens pass it.
  return <Sheet label="x" onClose={() => {}}><input data-n={n} /></Sheet>;
}

it('keeps focus on the field across re-renders', async () => {
  r = await render(<Host />);
  const input = document.querySelector('input')!;
  input.focus();
  await act(async () => { rerender(); });
  expect(input.getAttribute('data-n')).toBe('1');
  expect(document.activeElement).toBe(input);
});

it('is a named dialog that Escape closes', async () => {
  const close = vi.fn();
  r = await render(<Sheet label="Sign in" onClose={close}><p>body</p></Sheet>);
  const dialog = document.querySelector('[role="dialog"]')!;
  expect(dialog.getAttribute('aria-labelledby')).toBeTruthy();
  await act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
  expect(close).toHaveBeenCalled();
});
