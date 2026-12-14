// Dev-only model benchmark (E5-01). One fixed synthetic 320x320 input, no images and no
// patient data. It measures one ONNX file, not the app flow; see docs/benchmarks/README.md.
//
// Open /bench.html on the phone after `npm run dev -- --host`. Query parameters:
//   model=/models/fp32.onnx  runs=40  warmup=5  features=0  sha=<expected sha256>
import * as ort from 'onnxruntime-web/wasm';

const BUDGET_P95_MS = 2500;
const FLOOR_P95_MS = 4000;
const BUDGET_SIZE_MB = 15;

interface Result {
  model: string;
  outputs: string[];
  sizeMb: number;
  downloadMs: number;
  sha256: string | null;
  shaMatch: boolean | null;
  runs: number;
  warmup: number;
  p50Ms: number;
  p95Ms: number;
  minMs: number;
  maxMs: number;
  meanMs: number;
  threads: number;
  crossOriginIsolated: boolean;
  hardwareConcurrency: number | null;
  deviceMemoryGb: number | null;
  usedHeapMb: number | null;
  totalHeapMb: number | null;
  userAgent: string;
}

const params = new URLSearchParams(location.search);
const modelUrl = params.get('model') ?? '/models/fp32.onnx';
const runs = clamp(Number(params.get('runs') ?? 40), 1, 200);
const warmup = clamp(Number(params.get('warmup') ?? 5), 0, 50);
const withFeatures = params.get('features') !== '0';
const expectedSha = params.get('sha')?.toLowerCase() ?? null;

function clamp(n: number, lo: number, hi: number): number {
  return Number.isFinite(n) ? Math.min(hi, Math.max(lo, Math.round(n))) : lo;
}

function el(tag: string, text?: string): HTMLElement {
  const node = document.createElement(tag);
  if (text !== undefined) node.textContent = text;
  return node;
}

const root = document.querySelector<HTMLElement>('#bench');
if (!root) throw new Error('bench root missing');

const title = el('h1', 'TriageLens model benchmark');
const note = el('p', 'Dev-only. One fixed synthetic 320x320 input. No images and no patient data.');
note.className = 'muted';
const status = el('p', 'Ready.');
const button = document.createElement('button');
button.textContent = 'Run benchmark';
const table = document.createElement('table');
const json = el('pre');
json.style.display = 'none';
root.append(title, note, button, status, table, json);

async function sha256Hex(buf: ArrayBuffer): Promise<string | null> {
  if (!crypto.subtle) return null; // unavailable outside a secure context
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function percentile(sorted: number[], p: number): number {
  return sorted[Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length))];
}

function row(label: string, value: string, cls = ''): HTMLTableRowElement {
  const tr = document.createElement('tr');
  const th = el('th', label);
  const td = el('td', value);
  if (cls) td.className = cls;
  tr.append(th, td);
  return tr;
}

function render(r: Result): void {
  table.replaceChildren();
  const heap = r.usedHeapMb === null ? 'not exposed' : `${r.usedHeapMb.toFixed(1)} MB used, ${r.totalHeapMb?.toFixed(1)} MB total`;
  const p95Class = r.p95Ms <= BUDGET_P95_MS ? 'pass' : r.p95Ms <= FLOOR_P95_MS ? 'warn' : 'fail';
  const p95Note = r.p95Ms <= BUDGET_P95_MS ? 'within target' : r.p95Ms <= FLOOR_P95_MS ? 'above target, within floor' : 'above floor';
  table.append(
    row('Model', r.model),
    row('Outputs', r.outputs.join(', ')),
    row('Size', `${r.sizeMb.toFixed(2)} MB (budget ${BUDGET_SIZE_MB} MB)`, r.sizeMb <= BUDGET_SIZE_MB ? 'pass' : 'fail'),
    row('SHA-256', r.sha256 === null ? 'unavailable (needs HTTPS or localhost)' : r.sha256),
    row('SHA match', r.shaMatch === null ? 'not checked' : String(r.shaMatch), r.shaMatch === false ? 'fail' : r.shaMatch === true ? 'pass' : ''),
    row('Download', `${r.downloadMs.toFixed(0)} ms (fetch and body read; session creation not included)`),
    row('Runs', `${r.runs} timed, ${r.warmup} warm-up`),
    row('p50', `${r.p50Ms.toFixed(1)} ms`),
    row('p95', `${r.p95Ms.toFixed(1)} ms, ${p95Note} (target ${BUDGET_P95_MS} ms, floor ${FLOOR_P95_MS} ms)`, p95Class),
    row('Min / max / mean', `${r.minMs.toFixed(1)} / ${r.maxMs.toFixed(1)} / ${r.meanMs.toFixed(1)} ms`),
    row('Threads', `${r.threads}${r.crossOriginIsolated ? ' (cross-origin isolated)' : ' (single thread: not a secure context)'}`),
    row('CPU cores / device memory', `${r.hardwareConcurrency ?? 'unknown'} / ${r.deviceMemoryGb === null ? 'not exposed' : `${r.deviceMemoryGb} GB`}`),
    row('JS heap', heap),
    row('User agent', r.userAgent),
  );
  json.textContent = JSON.stringify(r, null, 2);
  json.style.display = 'block';
}

async function run(): Promise<void> {
  button.disabled = true;
  status.textContent = 'Loading model…';
  const started = performance.now();
  const response = await fetch(modelUrl, { cache: 'no-store' });
  if (!response.ok) {
    throw new Error(`model fetch ${response.status} from ${modelUrl}. Copy the fp32 ONNX to apps/pwa/public/models/fp32.onnx.`);
  }
  const bytes = await response.arrayBuffer();
  const head = new Uint8Array(bytes, 0, Math.min(4, bytes.byteLength));
  if (head[0] === 0x7b || head[0] === 0x3c) {
    throw new Error(`The file at ${modelUrl} is JSON or HTML, not an ONNX model. ` +
      'Download the individual fp32.onnx from the runs volume; see docs/benchmarks/README.md.');
  }
  const downloadMs = performance.now() - started;
  const sha256 = await sha256Hex(bytes);
  const shaMatch = expectedSha && sha256 ? sha256 === expectedSha : null;

  ort.env.wasm.wasmPaths = new URL('/ort/', location.href).href;
  const threads = crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
  ort.env.wasm.numThreads = threads;
  const session = await ort.InferenceSession.create(new Uint8Array(bytes), { executionProviders: ['wasm'] });
  const outputs = withFeatures ? ['tb_logit', 'pneumonia_logit', 'features'] : ['tb_logit', 'pneumonia_logit'];
  const input = new ort.Tensor('float32', new Float32Array(1 * 3 * 320 * 320).fill(0.5), [1, 3, 320, 320]);

  status.textContent = `Warm-up ${warmup}, then ${runs} timed runs…`;
  for (let i = 0; i < warmup; i += 1) await session.run({ image: input }, outputs);
  const times: number[] = [];
  for (let i = 0; i < runs; i += 1) {
    const t0 = performance.now();
    await session.run({ image: input }, outputs);
    times.push(performance.now() - t0);
  }
  const sorted = [...times].sort((a, b) => a - b);
  const heap = (performance as Performance & { memory?: { usedJSHeapSize: number; totalJSHeapSize: number } }).memory;
  const result: Result = {
    model: modelUrl,
    outputs,
    sizeMb: bytes.byteLength / 2 ** 20,
    downloadMs,
    sha256,
    shaMatch,
    runs,
    warmup,
    p50Ms: percentile(sorted, 50),
    p95Ms: percentile(sorted, 95),
    minMs: sorted[0],
    maxMs: sorted[sorted.length - 1],
    meanMs: times.reduce((a, b) => a + b, 0) / times.length,
    threads,
    crossOriginIsolated,
    hardwareConcurrency: navigator.hardwareConcurrency || null,
    deviceMemoryGb: (navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? null,
    usedHeapMb: heap ? heap.usedJSHeapSize / 2 ** 20 : null,
    totalHeapMb: heap ? heap.totalJSHeapSize / 2 ** 20 : null,
    userAgent: navigator.userAgent,
  };
  render(result);
  status.textContent = 'Done.';
  button.disabled = false;
  button.textContent = 'Run again';
}

button.addEventListener('click', () => {
  void run().catch((e: unknown) => {
    status.textContent = `Failed: ${e instanceof Error ? e.message : String(e)}`;
    button.disabled = false;
  });
});
