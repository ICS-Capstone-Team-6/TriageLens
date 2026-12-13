// The offline speech model (ADR-29): Moonshine tiny, int8, MIT licence (Useful Sensors),
// from the onnx-community ONNX export. Pinned to one revision, and each file is checked
// against its SHA-256 before use and before it is cached (H7), like the TB model. Downloaded
// only when someone first uses dictation (about 32 MB), never in the app install.
export const ASR_MODEL = 'moonshine-tiny-int8';
const REVISION = 'a6da1241cd305dcd64eab1edbd615f2bb9aabb95';
const BASE = (import.meta.env.VITE_ASR_BASE as string | undefined) || `https://huggingface.co/onnx-community/moonshine-tiny-ONNX/resolve/${REVISION}`;

export interface AsrFile { url: string; sha256: string; bytes: number }

export const ASR_FILES: { encoder: AsrFile; decoder: AsrFile; tokenizer: AsrFile } = {
  encoder: { url: `${BASE}/onnx/encoder_model_quantized.onnx`, sha256: 'c6fc4b7bc5af75c0591fd157a1f3829b533d18e9769a888fd95a62e470dd4f4a', bytes: 7_937_661 },
  decoder: { url: `${BASE}/onnx/decoder_model_merged_quantized.onnx`, sha256: 'eed87831c3a6103534aae7d47a5d485025c659a1323901513961c39fe8a1a367', bytes: 20_243_286 },
  tokenizer: { url: `${BASE}/tokenizer.json`, sha256: '7b913404bdd039af4756783218af4440bc07fb7d6d8258d677e34f95b3ec416f', bytes: 3_761_754 },
};

export const ASR_TOTAL_BYTES = ASR_FILES.encoder.bytes + ASR_FILES.decoder.bytes + ASR_FILES.tokenizer.bytes;
export const SAMPLE_RATE = 16_000;
