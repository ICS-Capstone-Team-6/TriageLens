/// <reference lib="webworker" />
// Offline speech to text (E8-11, ADR-29): Moonshine tiny on ONNX Runtime Web, off the main
// thread. Greedy decoding with the key/value cache of the merged decoder. Model files are
// checked against their SHA-256 and kept in the Cache API (lib/modelCache.ts, H7).
import * as ort from 'onnxruntime-web/wasm';
import { ASR_FILES, SAMPLE_RATE } from '../lib/dictation/asrConfig';
import { decodeIds, vocabFrom, type Vocab } from '../lib/dictation/tokenizer';
import { loadModelBytes } from '../lib/modelCache';
import { MODEL_CACHE } from '../sw/routes';

declare const self: DedicatedWorkerGlobalScope;

export type AsrRequest = { type: 'init' } | { type: 'transcribe'; id: number; audio: Float32Array };
export type AsrResponse =
  | { type: 'progress'; loaded: number; total: number }
  | { type: 'ready'; threads: number }
  | { type: 'text'; id: number; text: string; ms: number; seconds: number }
  | { type: 'error'; code: 'asr_unreachable' | 'asr_checksum' | 'asr_load' | 'asr_run'; id?: number; detail?: string };

const post = (m: AsrResponse) => self.postMessage(m);

let encoder: ort.InferenceSession | null = null;
let decoder: ort.InferenceSession | null = null;
let vocab: Vocab | null = null;
const BOS = 1, EOS = 2;

async function sha256Hex(buf: ArrayBuffer): Promise<string> {
  const d = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join(''); // hex digest: taste-skill-ignore
}

async function init() {
  try {
    ort.env.wasm.wasmPaths = new URL('/ort/', self.location.href).href;
    // Two threads at most: the TB model's worker may be alive too on a 2 GB phone.
    const threads = self.crossOriginIsolated ? Math.min(2, navigator.hardwareConcurrency || 1) : 1;
    ort.env.wasm.numThreads = threads;
    let cache: Cache | null = null;
    try { cache = 'caches' in self ? await caches.open(MODEL_CACHE) : null; } catch { cache = null; }
    const files = [ASR_FILES.encoder, ASR_FILES.decoder, ASR_FILES.tokenizer];
    const total = files.reduce((s, f) => s + f.bytes, 0);
    let loaded = 0;
    const out: ArrayBuffer[] = [];
    for (const f of files) {
      const m = await loadModelBytes(f.url, f.sha256, sha256Hex, (u) => fetch(u), cache);
      if (!m.ok) return post({ type: 'error', code: m.code === 'model_checksum' ? 'asr_checksum' : 'asr_unreachable' });
      out.push(m.bytes);
      loaded += f.bytes;
      post({ type: 'progress', loaded, total });
    }
    const opts: ort.InferenceSession.SessionOptions = { executionProviders: ['wasm'], graphOptimizationLevel: 'all' };
    encoder = await ort.InferenceSession.create(new Uint8Array(out[0]), opts);
    decoder = await ort.InferenceSession.create(new Uint8Array(out[1]), opts);
    vocab = vocabFrom(JSON.parse(new TextDecoder().decode(out[2])));
    post({ type: 'ready', threads });
  } catch (e) {
    post({ type: 'error', code: 'asr_load', detail: String((e as { message?: string })?.message ?? e).slice(0, 140) });
  }
}

async function transcribe(id: number, audio: Float32Array) {
  if (!encoder || !decoder || !vocab) return post({ type: 'error', code: 'asr_load', id });
  const t0 = performance.now();
  const seconds = audio.length / SAMPLE_RATE;
  try {
    const enc = await encoder.run({ input_values: new ort.Tensor('float32', audio, [1, audio.length]) });
    const hidden = enc.last_hidden_state;
    const pastNames = decoder.inputNames.filter((n) => n.startsWith('past_key_values.'));
    const heads = 8, dim = 36;
    let past: Record<string, ort.Tensor> = Object.fromEntries(pastNames.map((n) => [n, new ort.Tensor('float32', new Float32Array(0), [1, heads, 0, dim])]));
    const ids: number[] = [BOS];
    // About 6.5 tokens a second of speech is the most Moonshine needs (its own guidance).
    const max = Math.min(440, Math.ceil(seconds * 6.5) + 4);
    for (let step = 0; step < max; step++) {
      const feeds: Record<string, ort.Tensor> = {
        input_ids: new ort.Tensor('int64', BigInt64Array.from([BigInt(ids[ids.length - 1])]), [1, 1]),
        encoder_hidden_states: hidden,
        use_cache_branch: new ort.Tensor('bool', [step > 0], [1]),
        ...past,
      };
      const r = await decoder.run(feeds);
      const logits = r.logits.data as Float32Array;
      const vocabSize = r.logits.dims[2];
      let best = 0, bestV = -Infinity;
      for (let k = logits.length - vocabSize; k < logits.length; k++) if (logits[k] > bestV) { bestV = logits[k]; best = k - (logits.length - vocabSize); }
      const next: Record<string, ort.Tensor> = {};
      for (const n of pastNames) {
        const pres = r[n.replace('past_key_values', 'present')];
        // The encoder keys and values are made once, on the first step, and reused after.
        next[n] = n.includes('.encoder.') && step > 0 ? past[n] : pres;
      }
      past = next;
      if (best === EOS) break;
      ids.push(best);
    }
    post({ type: 'text', id, text: decodeIds(ids.slice(1), vocab), ms: Math.round(performance.now() - t0), seconds });
  } catch (e) {
    post({ type: 'error', code: 'asr_run', id, detail: String((e as { message?: string })?.message ?? e).slice(0, 140) });
  }
}

let queue = Promise.resolve();
self.onmessage = (e: MessageEvent<AsrRequest>) => {
  const m = e.data;
  // One job at a time, in order, so phrases come back in the order they were said.
  queue = queue.then(() => (m.type === 'init' ? init() : transcribe(m.id, m.audio)));
};
