import { afterEach, describe, expect, it, vi } from 'vitest';
import { asr, MoonshineEngine } from './speech';

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => { resolve = done; });
  return { promise, resolve };
}

const events = () => ({ onFinal: vi.fn(), onDraft: vi.fn(), onError: vi.fn() });

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Moonshine recording startup', () => {
  it('does not request the microphone after stopping during model download', async () => {
    const model = deferred<void>();
    vi.spyOn(asr, 'load').mockReturnValue(model.promise);
    const getUserMedia = vi.fn();
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
    const engine = new MoonshineEngine(events());

    const starting = engine.start();
    await engine.stop();
    model.resolve();
    await starting;

    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it('releases microphone tracks if permission finishes after stop', async () => {
    vi.spyOn(asr, 'load').mockResolvedValue(undefined);
    const permission = deferred<MediaStream>();
    const getUserMedia = vi.fn(() => permission.promise);
    const stopTrack = vi.fn();
    const stream = { getTracks: () => [{ stop: stopTrack }] } as unknown as MediaStream;
    const createContext = vi.fn();
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia } });
    vi.stubGlobal('AudioContext', createContext);
    const engine = new MoonshineEngine(events());

    const starting = engine.start();
    await Promise.resolve();
    expect(getUserMedia).toHaveBeenCalledOnce();
    await engine.stop();
    permission.resolve(stream);
    await starting;

    expect(stopTrack).toHaveBeenCalledOnce();
    expect(createContext).not.toHaveBeenCalled();
  });

  it('releases the stream and context if the worklet cannot load', async () => {
    vi.spyOn(asr, 'load').mockResolvedValue(undefined);
    const stopTrack = vi.fn();
    const close = vi.fn(async () => {});
    const ev = events();
    const stream = { getTracks: () => [{ stop: stopTrack }] };
    vi.stubGlobal('navigator', { mediaDevices: { getUserMedia: async () => stream } });
    vi.stubGlobal('AudioContext', class {
      close = close;
      audioWorklet = { addModule: vi.fn().mockRejectedValue(new Error('Worklet unavailable')) };
    });

    const engine = new MoonshineEngine(ev);
    await engine.start();
    await engine.stop();

    expect(stopTrack).toHaveBeenCalledOnce();
    expect(close).toHaveBeenCalledOnce();
    expect(ev.onError).toHaveBeenCalledWith('engine');
  });
});
