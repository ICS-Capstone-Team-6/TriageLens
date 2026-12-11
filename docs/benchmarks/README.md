# Device benchmarks

On-device benchmark reports for the reference phone and one mid-range phone (TRD 13.3, E5-01, E11-02).

**Owner:** Nana Yaw (DevOps and QA lead)

## What goes here

- `YYYY-MM-DD-<device>-<model-version>.md` reports with phone model, Android version, Chrome version, RAM and storage

## What must not go here

- Raw trace dumps over about 1 MB. Summarise them and link to team storage.

## Run the model-only benchmark on the phone (E5-01)

`apps/pwa/bench.html` measures one ONNX file on the phone, not the app flow. It reports the
model size, load time, p50 and p95 per inference, the thread count and, when the browser
exposes it, the JS heap. It sends one fixed synthetic 320 by 320 input, so there are no
images and no patient data. It is a development page and is not part of the production build.

### 1. Put the model where the app serves it

The model is git-ignored. Put the fp32 file at `apps/pwa/public/models/fp32.onnx`. Always
download the individual file. A folder download from the runs volume can save a
concatenated file that is not a valid ONNX model, and ONNX Runtime then fails with
`protobuf parsing failed`.

```powershell
New-Item -ItemType Directory -Force apps\pwa\public\models | Out-Null
.venv\Scripts\modal.exe volume get --force triagelens-runs /multitask/efficientnet_lite0_multitask_seed2_20261208T012008Z/onnx_multitask/fp32.onnx apps\pwa\public\models\fp32.onnx
Get-FileHash apps\pwa\public\models\fp32.onnx -Algorithm SHA256
```

Record the SHA-256 the page or `Get-FileHash` reports. It differs from the hash of a
concatenated folder download. A valid file also passes this check:

```powershell
.venv\Scripts\python.exe -c "import onnx; m=onnx.load('apps/pwa/public/models/fp32.onnx'); onnx.checker.check_model(m); print([o.name for o in m.graph.output])"
```

Expected outputs: `['tb_logit', 'pneumonia_logit', 'features']`.

### 2. Start the dev server on the LAN

```powershell
cd apps\pwa
npm run dev -- --host
```

Vite prints a `Local` URL and a `Network` URL such as `http://192.168.1.23:5173/`. Use the
`Network` address, not localhost. Allow Node.js on private networks in Windows Firewall if
Windows asks.

### 3. Open it on the phone

The phone and the laptop must be on the same Wi-Fi. Open:

```text
http://192.168.1.23:5173/bench.html
```

Replace the IP with the one Vite prints. Tap **Run benchmark** and leave the page open until
it says `Done`. Guest Wi-Fi with client isolation will block the connection.

### 4. Threads and HTTPS

The app serves COOP and COEP headers, and the page reports `crossOriginIsolated`. On a plain
HTTP LAN address the page is not a secure context, so `crossOriginIsolated` is false and
ONNX Runtime Web uses one thread. That number is a conservative upper bound. For the
multithreaded number, either:

- On the phone's Chrome, open `chrome://flags/#unsafely-treat-insecure-origin-as-secure`,
  add `http://192.168.1.23:5173`, set it to Enabled and relaunch Chrome. This is a development
  setting; revert it afterwards.
- Serve the page over HTTPS, for example a Vite HTTPS dev server or a Vercel preview. Both
  keep the COOP and COEP headers.

### 5. Record the result

The page shows the model size, SHA-256, load time, p50, p95, thread count, CPU cores, device
memory and JS heap. Write a report here as `YYYY-MM-DD-<device>-<model>.md` with the phone
model, Android version, Chrome version, whether `crossOriginIsolated` was true, and the
numbers. The per-model budget is p95 at most 2500 ms (floor 4000 ms) and size at most 15 MB.

The capture-to-result p95 (5 s), quality gate (300 ms), peak app memory (350 MB) and
main-thread (50 ms) budgets need the E8-05 integration. This page only covers the per-model
budget.
