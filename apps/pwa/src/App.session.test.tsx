// @vitest-environment jsdom
// A screening waiting on the symptom question must not reach the next signed-in person.
import 'fake-indexeddb/auto';
import { act } from 'react';
import { afterEach, expect, it, vi } from 'vitest';
import { t } from './strings';
import { render } from './test/render';

const h = vi.hoisted(() => ({
  signOut: vi.fn(async () => ({ error: null })),
  auth: (_e: string, _s: unknown) => {}, save: vi.fn(async () => true), sha: 'ab'.repeat(32),
  passed: true, hold: null as null | Promise<void>,
}));
vi.mock('./lib/supabase', () => ({
  backendConfigured: true,
  backendReachable: async () => true,
  supabase: {
    auth: {
      signOut: h.signOut,
      getSession: async () => ({ data: { session: { user: { id: 'a' } } } }),
      onAuthStateChange: (cb: typeof h.auth) => { h.auth = cb; cb('INITIAL_SESSION', { user: { id: 'a' } }); return { data: { subscription: { unsubscribe() {} } } }; },
    },
    rpc: async () => ({ data: null, error: null }),
  },
}));
vi.mock('./lib/records', async (orig) => ({ ...(await orig<typeof import('./lib/records')>()), saveScreening: h.save }));
vi.mock('./lib/config', async (orig) => ({
  ...(await orig<typeof import('./lib/config')>()),
  loadMultiThresholds: async () => ({ ok: true, runId: 'x', modelSha256: h.sha, thresholds: { tb: { version: 'v', screenOut: 0.3, refer: 0.7 }, pneumonia: { version: 'v', screenOut: 0.3, refer: 0.7 } } }),
}));
vi.mock('./inference/client', () => ({
  ModelError: class extends Error {},
  InferenceClient: class {
    async init() { return { threads: 1, modelSha256: h.sha, crossOriginIsolated: false }; }
    async screen() {
      await h.hold;
      return { type: 'screened', preprocess: 'cxr-pre-2', threads: 1, timings: {}, stats: null, logit: -3, pneumoniaLogit: -3, quality: { passed: h.passed, reason: h.passed ? null : 'blank' } };
    }
    dispose() {}
  },
}));

let release = () => {};

async function scan() {
  vi.stubEnv('VITE_MODEL_URL', 'https://example.test/m.onnx');
  const { App } = await import('./App');
  location.hash = '#/scan';
  const r = await render(<App />);
  await r.flush();
  await r.click([...r.el.querySelectorAll('[role="radio"]')].find((b) => b.textContent === '25-34') ?? null);
  const input = r.el.querySelectorAll<HTMLInputElement>('input[type="file"]')[1];
  Object.defineProperty(input, 'files', { value: [new File(['x'], 's.jpg', { type: 'image/jpeg' })], configurable: true });
  await act(async () => { input.dispatchEvent(new Event('change', { bubbles: true })); });
  await r.flush();
  return r;
}

async function switchUser(r: Awaited<ReturnType<typeof scan>>) {
  await act(async () => { h.auth('SIGNED_OUT', null); });
  await act(async () => { h.auth('SIGNED_IN', { user: { id: 'b' } }); });
  await r.flush();
}

/** The next person starts clean: Home, no age chosen, nothing saved. */
function expectCleanHome(r: Awaited<ReturnType<typeof scan>>) {
  expect(r.text()).not.toContain(t('symptoms_title'));
  const shutter = [...r.el.querySelectorAll('button')].find((b) => b.textContent === t('take_photo')) as HTMLButtonElement | undefined;
  expect(shutter).toBeDefined();
  expect(shutter!.disabled).toBe(true);
  expect(h.save).not.toHaveBeenCalled();
}

afterEach(() => {
  h.hold = null;
  h.passed = true;
  h.save.mockClear();
  h.auth('SIGNED_IN', { user: { id: 'a' } });
});

it('signing in as someone else drops the pending question and saves nothing', async () => {
  const r = await scan();
  expect(r.text()).toContain(t('symptoms_title'));
  await switchUser(r);
  expectCleanHome(r);
  r.unmount();
});

it.each([true, false])('a user change while the model runs (quality passed: %s) shows and saves nothing', async (passed) => {
  h.passed = passed;
  h.hold = new Promise<void>((done) => { release = done; });
  const r = await scan();
  await switchUser(r);
  await act(async () => { release(); });
  await r.flush();
  expectCleanHome(r);
  r.unmount();
});

it('Sign out clears this phone without needing the network', async () => {
  vi.stubEnv('VITE_MODEL_URL', 'https://example.test/m.onnx');
  const { App } = await import('./App');
  location.hash = '#/scan';
  const r = await render(<App />);
  await r.flush();
  await r.click([...r.el.querySelectorAll('button')].find((b) => b.textContent === t('sign_out')) ?? null);
  expect(h.signOut).toHaveBeenCalledWith({ scope: 'local' });
  r.unmount();
});

it('The first screen has Sign out, and asks first when offline', async () => {
  vi.stubEnv('VITE_MODEL_URL', 'https://example.test/m.onnx');
  const { App } = await import('./App');
  location.hash = '#/';
  h.signOut.mockClear();
  const online = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
  const ask = vi.spyOn(window, 'confirm').mockReturnValue(false);
  const r = await render(<App />);
  await r.flush();
  const button = () => [...r.el.querySelectorAll('button')].find((b) => b.textContent === t('sign_out')) ?? null;
  await r.click(button());
  expect(ask).toHaveBeenCalledWith(t('sign_out_offline'));
  expect(h.signOut).not.toHaveBeenCalled();
  ask.mockReturnValue(true);
  await r.click(button());
  expect(h.signOut).toHaveBeenCalledWith({ scope: 'local' });
  r.unmount();
  online.mockRestore();
  ask.mockRestore();
});

it('A phone left unused for 15 minutes is signed out when the app opens', async () => {
  vi.stubEnv('VITE_MODEL_URL', 'https://example.test/m.onnx');
  const { App } = await import('./App');
  location.hash = '#/';
  h.signOut.mockClear();
  localStorage.setItem('triagelens.lastActive', String(Date.now() - 16 * 60_000));
  const r = await render(<App />);
  await r.flush();
  expect(h.signOut).toHaveBeenCalledWith({ scope: 'local' });
  r.unmount();
  localStorage.clear();
});
