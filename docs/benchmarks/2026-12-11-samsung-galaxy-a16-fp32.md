# Device benchmark: fp32 multi-task model on the reference phone

Date 11 Dec 2026. Story E5-01 (model-only benchmark of the E5-02 artifact). The capture-to-result,
quality-gate, peak app memory and main-thread budgets need the E8-05 integration and are not
covered here.

## Device and build

| Field | Value |
| --- | --- |
| Phone | Samsung Galaxy A16, Android 16, 8 cores (`deviceMemory` not exposed). This is the device that was available, not the designated low-end reference phone (D2). The browser user agent reports Android 10, a reduced UA. |
| Browser | Chrome 156.0.0.0, Mobile |
| Benchmark page | `apps/pwa/bench.html` (dev-only), served over the LAN on HTTP |
| Threads | 1. `crossOriginIsolated` was false because a plain HTTP LAN address is not a secure context. The app's production deploy uses HTTPS with COOP and COEP, so threads should be available there; this is the conservative number. |
| Warm-up / timed runs | 5 / 40 |
| Input | One fixed synthetic 320 by 320 input; no images and no patient data |

## Model

| Field | Value |
| --- | --- |
| File | `onnx_multitask/fp32.onnx` |
| Size | 12.83 MB (13,449,428 bytes) |
| SHA-256 | `6fd94291e26d98189b9d83568889dc4ffd505fc0411db9b622a51a07ba3fe8c1` |
| Outputs | `tb_logit`, `pneumonia_logit`, `features` |
| Opset | 17 |
| Preprocess | `cxr-pre-2`, fixed 320 by 320 input |

## Results

| Metric | Value |
| --- | --- |
| Download, fetch and body read | 4,666 ms (12.8 MB over the LAN; ONNX Runtime session creation is not included; not the inference budget) |
| p50 | 287.6 ms |
| p95 | **295.6 ms** |
| Min / max / mean | 282.9 / 375.3 / 289.4 ms |
| JS heap after the run | 35.6 MB used, 37.8 MB total (not the WASM heap) |

## Budget

| Check | Budget | Result |
| --- | --- | --- |
| p95 inference per model | at most 2,500 ms (floor 4,000 ms) | **PASS**, 295.6 ms |
| Model size | at most 15 MB | **PASS**, 12.83 MB |

The p95 is about 8.5 times under the target, measured single-threaded and with the feature
map requested, which is the heatmap path and the worst case. The multithreaded number should
be lower. The single-thread number is the one to quote until a secure-context run is done.

## Limits

- Model-only. Capture to result (5 s), quality gate (300 ms), peak app memory (350 MB),
  main-thread tasks (50 ms), offline core flow and the install footprint are measured after
  E8-05.
- The page could not compute the model SHA-256 over HTTP because `crypto.subtle` needs a
  secure context. The hash above comes from `Get-FileHash` on the downloaded file.
- The phone model and Android version come from the device settings; Chrome 156 is from the
  user agent.
- The device is not the target reference phone. The p95 has about 8.5 times headroom, so a
  slower low-end phone is likely to pass, but rerun this on the reference phone when the
  team chooses it.
- Download time includes the LAN fetch of 12.8 MB and ends when the body has been read. It
  does not include ONNX Runtime session creation, so it is a lower bound on the full load.
  The app caches the model after first use, so this is not the warm-start cost.
- The JS heap does not include the WebAssembly memory. The full app memory needs the
  integrated measure.
