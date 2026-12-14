import type { QualityResult } from '../lib/quality';
import type { InputStats } from '../lib/stats';

export type WorkerRequest =
  | { type: 'init'; modelUrl: string; modelSha256: string }
  | { type: 'screen'; file: Blob };

export type ErrorCode = 'model_unreachable' | 'model_checksum' | 'model_load' | 'model_not_ready' | 'model_run' | 'decode';

export interface Timings { decode_ms: number; quality_ms: number; preprocess_ms: number; model_ms: number }

export interface Screened {
  type: 'screened';
  quality: QualityResult;
  stats: InputStats | null;
  logit: number | null;
  /** Pneumonia logit from the two-task model (E2-03). Null when the loaded model has no such output. */
  pneumoniaLogit: number | null;
  preprocess: string;
  timings: Timings;
  threads: number;
  /** The model's feature map [C, h, w], for the heatmap (ADR-9). Absent if the model has no such output. */
  features?: { data: Float32Array; dims: [number, number, number] };
}

export type WorkerResponse =
  | { type: 'progress'; step: 1 | 2 }
  | { type: 'ready'; threads: number; modelSha256: string; crossOriginIsolated: boolean }
  /** `detail` is a short technical reason (no patient data) so a failure on a phone can be traced. */
  | { type: 'error'; code: ErrorCode; detail?: string }
  | Screened;
