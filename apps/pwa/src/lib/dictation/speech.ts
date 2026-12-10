// Speech engines for dictation (E8-11, ADR-29).
//  - web-speech: the browser's recogniser. Live word by word, but Chrome sends the audio to
//    Google, so it is used only online and only after the person agrees to that.
//  - moonshine-tiny-int8: on the phone, offline. Text appears phrase by phrase, a second or
//    two after each pause, with a greyed draft of the phrase while someone is still talking.
import { ASR_TOTAL_BYTES, SAMPLE_RATE } from './asrConfig';
import { Segmenter } from './segmenter';
import type { AsrRequest, AsrResponse } from '../../inference/asrWorker';

export type EngineId = 'web-speech' | 'moonshine-tiny-int8';

export interface EngineEvents {
  /** A finished piece of text to add to the transcript. */
  onFinal: (text: string) => void;
  /** The words still being heard (replaced on each call, cleared with ''). */
  onDraft: (text: string) => void;
  onLevel?: (level: number) => void; // 0..1, for the waveform
  onError: (code: SpeechError) => void;
}

export type SpeechError = 'mic_denied' | 'mic_missing' | 'network' | 'model_unreachable' | 'model_checksum' | 'model_load' | 'engine';

export interface Engine {
  id: EngineId;
  start(): Promise<void>;
  pause(): void;
  resume(): void;
  stop(): Promise<void>;
}

type Recognition = {
  continuous: boolean; interimResults: boolean; lang: string; maxAlternatives: number;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void; stop(): void; abort(): void;
};

export function webSpeechAvailable(): boolean {
  const w = globalThis as unknown as { SpeechRecognition?: unknown; webkitSpeechRecognition?: unknown };
  return Boolean(w.SpeechRecognition || w.webkitSpeechRecognition);
}

/**
 * The new words in `next` that are not already at the end of `said`. Chrome on Android often
 * sends the whole sentence again as each final result ("they have a" then "they have a
 * hemorrhage"), so appending every result repeats it. An overlap counts only when it is at
 * least 2 words, so a real "no" before "no fever" is never dropped.
 */
export function newWords(said: string, next: string): string {
  const norm = (w: string) => w.toLowerCase().replace(/[^\p{L}\p{N}%]/gu, '');
  const a = said.split(/\s+/).filter(Boolean).slice(-60).map(norm);
  const raw = next.split(/\s+/).filter(Boolean);
  const b = raw.map(norm);
  // `next` is already wholly inside the end of what was said: nothing new.
  for (let k = Math.min(a.length, b.length); k >= 2; k--) {
    if (a.slice(-k).join(' ') === b.slice(0, k).join(' ')) return raw.slice(k).join(' ');
  }
  if (b.length >= 2 && a.join(' ').includes(b.join(' '))) return '';
  return raw.join(' ');
}

export class WebSpeechEngine implements Engine {
  id: EngineId = 'web-speech';
  private rec: Recognition | null = null;
  private wanted = false;
  private said = ''; // the last words sent on, to drop the repeats Chrome on Android sends
  constructor(private ev: EngineEvents) {}

  async start() {
    this.said = '';
    const w = globalThis as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
    const R = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!R) return this.ev.onError('engine');
    const rec = new R();
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    rec.lang = navigator.language?.startsWith('en') ? navigator.language : 'en-GH';
    rec.onresult = (e) => {
      let draft = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i];
        if (r.isFinal) {
          const fresh = newWords(this.said, r[0].transcript.trim());
          if (fresh) { this.said = `${this.said} ${fresh}`.split(' ').slice(-60).join(' '); this.ev.onFinal(fresh); }
        }
        else draft += r[0].transcript;
      }
      this.ev.onDraft(draft.trim());
    };
    rec.onerror = (e) => {
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      this.wanted = false;
      this.ev.onError(e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'mic_denied' : e.error === 'network' ? 'network' : e.error === 'audio-capture' ? 'mic_missing' : 'engine');
    };
    // Chrome ends a session after a silence or about a minute; start again while recording.
    rec.onend = () => { if (this.wanted) { try { rec.start(); } catch { /* already started */ } } };
    this.rec = rec;
    this.wanted = true;
    rec.start();
  }
  pause() { this.wanted = false; this.rec?.stop(); this.ev.onDraft(''); }
  resume() { if (this.rec) { this.wanted = true; try { this.rec.start(); } catch { /* already started */ } } }
  async stop() { this.wanted = false; this.rec?.stop(); this.ev.onDraft(''); }
}

/** One speech worker for the whole app: the model loads once (about 32 MB, cached after). */
class AsrWorker {
  private w: Worker | null = null;
  private ready: Promise<void> | null = null;
  private next = 1;
  private waiting = new Map<number, (r: AsrResponse) => void>();
  onProgress: ((loaded: number, total: number) => void) | null = null;

  load(): Promise<void> {
    if (this.ready) return this.ready;
    this.ready = new Promise<void>((resolve, reject) => {
      const w = new Worker(new URL('../../inference/asrWorker.ts', import.meta.url), { type: 'module' });
      this.w = w;
      w.onmessage = (e: MessageEvent<AsrResponse>) => {
        const m = e.data;
        if (m.type === 'progress') return this.onProgress?.(m.loaded, m.total);
        if (m.type === 'ready') return resolve();
        if (m.type === 'error' && m.id === undefined) { this.ready = null; w.terminate(); return reject(m.code); }
        const id = (m as { id?: number }).id;
        if (id !== undefined) { this.waiting.get(id)?.(m); this.waiting.delete(id); }
      };
      w.onerror = () => { this.ready = null; reject('asr_load'); };
      w.postMessage({ type: 'init' } satisfies AsrRequest);
    });
    return this.ready;
  }

  transcribe(audio: Float32Array): Promise<string> {
    const id = this.next++;
    return new Promise((resolve) => {
      this.waiting.set(id, (r) => resolve(r.type === 'text' ? r.text.trim() : ''));
      this.w?.postMessage({ type: 'transcribe', id, audio } satisfies AsrRequest, [audio.buffer]);
    });
  }
}
export const asr = new AsrWorker();
export const ASR_DOWNLOAD_MB = Math.round(ASR_TOTAL_BYTES / 1_000_000);

export class MoonshineEngine implements Engine {
  id: EngineId = 'moonshine-tiny-int8';
  private ctx: AudioContext | null = null;
  private stream: MediaStream | null = null;
  private node: AudioWorkletNode | null = null;
  private seg: Segmenter;
  private paused = false;
  private draftBusy = false;
  private stopped = false;
  private pending = Promise.resolve();
  constructor(private ev: EngineEvents) {
    this.seg = new Segmenter(
      (a) => this.draft(a),
      (a) => this.phrase(a),
    );
  }

  private draft(a: Float32Array) {
    // Drafts are skipped while the model is busy: the finished phrase matters more.
    if (this.draftBusy) return;
    this.draftBusy = true;
    void asr.transcribe(a).then((t) => {
      this.draftBusy = false;
      if (!this.paused) this.ev.onDraft(t);
    });
  }

  private phrase(a: Float32Array) {
    this.pending = this.pending.then(() => asr.transcribe(a)).then((t) => { this.ev.onDraft(''); if (t) this.ev.onFinal(t); });
  }

  async start() {
    if (this.stopped) return;
    try {
      await asr.load();
    } catch (code) {
      if (!this.stopped) this.ev.onError(code === 'asr_checksum' ? 'model_checksum' : code === 'asr_unreachable' ? 'model_unreachable' : 'model_load');
      return;
    }
    if (this.stopped) return;

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
    } catch (e) {
      if (!this.stopped) this.ev.onError((e as { name?: string })?.name === 'NotFoundError' ? 'mic_missing' : 'mic_denied');
      return;
    }
    // The browser may grant permission after the worker has left or switched to typing.
    if (this.stopped) {
      stream.getTracks().forEach((track) => track.stop());
      return;
    }
    this.stream = stream;
    try {
      const ctx = new AudioContext({ sampleRate: SAMPLE_RATE });
      this.ctx = ctx;
      await ctx.audioWorklet.addModule('/audio/capture-worklet.js');
      if (this.stopped) return;

      const src = ctx.createMediaStreamSource(stream);
      const node = new AudioWorkletNode(ctx, 'capture', { numberOfInputs: 1, numberOfOutputs: 0 });
      this.node = node;
      node.port.onmessage = (e: MessageEvent<Float32Array>) => {
        if (this.paused) return;
        this.seg.push(e.data);
        this.ev.onLevel?.(this.seg.level);
      };
      src.connect(node);
    } catch {
      await this.releaseCapture();
      if (!this.stopped) this.ev.onError('engine');
    }
  }

  private async releaseCapture() {
    const { node, stream, ctx } = this;
    this.node = null;
    this.stream = null;
    this.ctx = null;
    if (node) {
      node.port.onmessage = null;
      node.disconnect();
    }
    stream?.getTracks().forEach((track) => track.stop());
    await ctx?.close().catch(() => {});
  }

  pause() { this.paused = true; this.seg.end(); this.ev.onLevel?.(0); }
  resume() { if (!this.stopped) this.paused = false; }
  async stop() {
    this.stopped = true;
    this.paused = true;
    this.seg.end();
    await this.releaseCapture();
    await this.pending; // the last phrase is in the transcript before stop returns
    this.ev.onLevel?.(0);
  }
}
