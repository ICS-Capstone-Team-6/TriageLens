// @vitest-environment jsdom
import { act } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { render } from '../test/render';
import { holdActive, IDLE_LIMIT_MS, markActive, useIdleSignOut } from './idle';

function Host({ onIdle, reachable }: { onIdle: () => void; reachable: () => Promise<boolean> }) {
  useIdleSignOut(true, onIdle, reachable);
  return null;
}
const wait = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });
const touch = () => act(async () => { dispatchEvent(new Event('pointerdown')); await vi.advanceTimersByTimeAsync(0); });

beforeEach(() => { vi.useFakeTimers(); localStorage.clear(); });
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

async function start(online = true) {
  const onIdle = vi.fn();
  const reachable = vi.fn(async () => online);
  const r = await render(<Host onIdle={onIdle} reachable={reachable} />);
  return { onIdle, r };
}

it('signs out after 15 idle minutes, not before', async () => {
  const { onIdle, r } = await start();
  await wait(IDLE_LIMIT_MS - 60_000);
  expect(onIdle).not.toHaveBeenCalled();
  await wait(60_000);
  expect(onIdle).toHaveBeenCalled();
  r.unmount();
});

it('counts from the last touch', async () => {
  const { onIdle, r } = await start();
  await wait(IDLE_LIMIT_MS - 60_000);
  await touch();
  await wait(IDLE_LIMIT_MS - 60_000);
  expect(onIdle).not.toHaveBeenCalled();
  r.unmount();
});

it('never signs out while the server cannot be reached', async () => {
  const { onIdle, r } = await start(false);
  await wait(3 * IDLE_LIMIT_MS);
  expect(onIdle).not.toHaveBeenCalled();
  r.unmount();
});

it('signs out on opening the app after a long gap', async () => {
  markActive();
  vi.setSystemTime(Date.now() + IDLE_LIMIT_MS + 1);
  const { onIdle, r } = await start();
  await wait(0);
  expect(onIdle).toHaveBeenCalled();
  r.unmount();
});

it('a hold keeps a watched screen signed in but cannot revive an expired one', async () => {
  const { onIdle, r } = await start(false);
  await wait(IDLE_LIMIT_MS - 60_000);
  holdActive();
  const held = localStorage.getItem('triagelens.lastActive');
  await wait(IDLE_LIMIT_MS + 60_000);
  holdActive();
  expect(localStorage.getItem('triagelens.lastActive')).toBe(held);
  expect(onIdle).not.toHaveBeenCalled();
  r.unmount();
});
