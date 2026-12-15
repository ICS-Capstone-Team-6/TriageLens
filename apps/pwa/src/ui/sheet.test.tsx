// @vitest-environment jsdom
// Typing in a sheet must not lose focus when the screen re-renders (sign-in sheet on phones).
import { act, useState } from 'react';
import { expect, it } from 'vitest';
import { render } from '../test/render';
import { Sheet } from './kit';

let rerender = () => {};

function Host() {
  const [n, setN] = useState(0);
  rerender = () => setN((v) => v + 1);
  // A new onClose each render, as the screens pass it.
  return <Sheet label="x" onClose={() => {}}><input data-n={n} /></Sheet>;
}

it('keeps focus on the field across re-renders', async () => {
  const r = await render(<Host />);
  const input = r.el.querySelector('input')!;
  input.focus();
  await act(async () => { rerender(); });
  expect(input.getAttribute('data-n')).toBe('1');
  expect(document.activeElement).toBe(input);
  r.unmount();
});
