# PWA app

The installable React + TypeScript + Vite progressive web app (TRD 10.2, 10.4, 14.1; ADR-1, ADR-12). Today it holds the **M2 thin slice** ([ADR-19](../../docs/adr/0019-m2-thin-slice-pulled-forward.md)): one path from a chest X-ray to a TB screening result, with the model running on the phone and a numbers-only record for monitoring.

**Owner:** Kweku (app and UX lead). Micheal owns the inference worker and the capture overlay. Nana Yaw deploys.

## The slice

1. Sign in with a team account (Nana Yaw's Supabase backend, [`supabase/TEAM_HANDOFF.md`](../../supabase/TEAM_HANDOFF.md)).
2. Choose the person's age band. Under 15 stops the flow (TRD 3.2). The age band is cleared after every screening.
3. Photograph the film or upload the image.
4. In a Web Worker: decode, quality v2 (size, blank, exposure, colour, glare, blur, framing; one retake reason on failure), `cxr-pre-2`, then the frozen TB model `efficientnet_lite0_seed1_20261021T114608Z` (fp32 ONNX) through ONNX Runtime Web.
5. Zone from the versioned thresholds file ([ADR-20](../../docs/adr/0020-interim-slice-thresholds.md)): Refer now, Not sure or Low risk, with the exact TRD 7.2 wording, icon and the reminder "Screening support only. A clinician decides."
Before the zone shows, the worker is asked about the four WHO TB symptoms ([ADR-33](../../docs/adr/0033-four-symptom-checklist.md)).
6. Save through `save_case` and `append_inference`: versions, input statistics, score, zone, timings. Never the image.
7. `#/monitor`: the monitoring page for the signed-in team.

Not in the slice: pneumonia, the eye check, roles and admin, offline queue and sync, case log, heatmaps, the learned modality gate.

## Commands

```bash
cd apps/pwa
npm ci                 # Node 24 or newer
npm run dev            # http://localhost:5173 (copies ONNX Runtime's wasm into public/ort first)
npx vitest run         # unit tests
npx tsc --noEmit       # type-check
npm run build          # production build into dist/
```

Two development-only tools, both left out of production builds:

- **Clickable demo:** `?demo` runs the real screens, age check and zone logic with a stand-in for the model. Pick the next outcome in the demo bar; every screen says the result is made up, nothing is saved, and the monitoring page (`?demo#/monitor`) shows the demo screenings.
- **Score line:** in development builds, each result shows the raw TB score and both thresholds, so the team can see why a zone was chosen. Production never renders it (raw scores stay off health-worker screens, TRD 7.3).
- **Single screens:** `?preview=signin|home|checking|retake|result-refer|result-unsure|result-low|under15` for the UI checkers.

## Configuration

Copy the values into `apps/pwa/.env.local` (git-ignored) for development, and into the Vercel project settings for deploys. Names are in [`.env.example`](../../.env.example).

| Variable | What it is |
|----------|------------|
| `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY` | Browser-safe Supabase values from Nana Yaw. Never a secret or service-role key. |
| `VITE_MODEL_URL` | Where the fp32 ONNX file is served. The model is never committed. |
| `VITE_MODEL_SHA256` | SHA-256 of that file. The app refuses a file with a different hash. |
| `VITE_APP_BUILD` | Optional build label shown on the monitoring page. |

Two reviewed files in `public/config/` control results:

- `thresholds.json`: the two thresholds, the run ID and the model SHA-256 (ADR-20). Until Chelsea sets `status` to `set` with all values, **the app shows no results**. If the loaded model's hash differs from the file's, the app shows no results.
  Fill it with `python3 scripts/set_thresholds.py --val val_logits.csv --model <fp32.onnx>`: the validation split's `label,logit` CSV and the exact model file. It applies the ADR-20 rules, reports sensitivity and specificity with 95% CIs, and refuses to write if the thresholds cross.
- `reference.json`: the validation score histogram and training input-statistic histograms for drift (PSI). Made with `scripts/make_reference.py`. Until it is set, the monitoring page shows live numbers only.

## Test on a phone (secure context)

WebCrypto (`crypto.subtle`, `crypto.randomUUID`) exists only in a secure context. A phone opening `http://<PC-IP>:5173` is not one: the model file check cannot run and the app stops with "the phone could not start the model". Use one of these instead:

- **USB (recommended):** enable USB debugging, plug the phone in, run `adb reverse tcp:5173 tcp:5173`, then open `http://localhost:5173` on the phone. Chrome treats localhost as secure, so the model check, case IDs and image encryption work. Keep `npm run dev` running; `--host` is not needed.
- **Chrome flag:** open `chrome://flags`, enable "Insecure origins treated as secure", add `http://<PC-IP>:5173`, relaunch Chrome, then open the LAN address. Development only.
- **HTTPS deploy:** the Vercel preview or production URL is HTTPS and is the closest to the real install.

The Android app serves bundled files over `https` ([capacitor.config.ts](capacitor.config.ts)), so it is a secure context already.

## Case log on the phone (E8-06)

- `src/lib/caseStore.ts` keeps cases in IndexedDB. A case is written when the photo is taken, before the model runs, so a crash cannot lose it (FR-07, H9). Its UUID is also the server case ID, so a later sync (E9-02) can repeat safely.
- Each case has a random code like `TL-7K3MPQ`, the age band, the result with model, threshold and preprocessing versions and the quality check, and notes. No names or phone numbers.
- A finished result is never changed. A retake keeps its quality reason but never a zone.
- **Saved cases on this phone** (Home) lists cases newest first, 30 at a time, with search by code. 500 cases open the first page in under 200 ms (unit test).
- Images: `src/lib/imageCrypto.ts` encrypts with AES-GCM 256 and a PBKDF2 key from the PIN (600,000 iterations). The PIN comes with offline unlock (E9-03). Until then **no image is stored on the phone at all**.
- Demo mode (`?demo`) uses a separate database, `triagelens-demo`.

## Offline (E8-02)

After one online load, the app opens and screens with no network.

- `src/sw/sw.ts` is built to `/sw.js`. It pre-caches the app shell, the ONNX Runtime files, fonts and config (about 15.5 MB). Pages are network first with the cached shell as the fallback; config is network first; other own files are cache first. Other origins (Supabase, the model host) are never touched.
- The inference worker keeps the model in the Cache API (`src/lib/modelCache.ts`), only after its SHA-256 matches. A copy that no longer matches is deleted and fetched again (H7).
- Production web builds only. Dev builds and the Android app do not register it.
- Not offline yet: sign-in and saving the monitoring record still need the network. That is E9-03 (offline PIN) and E9-02 (outbox).
- Still to check on a real phone: install to home screen and the Lighthouse PWA audit.

## Deploy on Vercel (Nana Yaw)

1. New project from this repo, **Root Directory `apps/pwa`**. `vercel.json` sets the framework (Vite), the build, and the headers (COOP and COEP for ONNX Runtime threads, `noindex`).
2. Set the environment variables above.
3. Host the model file where the app can fetch it with CORS and a `Cross-Origin-Resource-Policy: cross-origin` header (or on the same origin), because the page is cross-origin isolated. Keep the address private until the Shenzhen licence terms are confirmed (PR #78).
4. Add the deployed address to Supabase Authentication > URL Configuration.

## Checks this code has passed

- `cxr-pre-2` parity: grayscale conversion and the bilinear resize match Pillow 11.3 byte for byte (`src/lib/preprocess.test.ts`, fixture from `scripts/make_preprocess_fixture.py`, synthetic images only).
- Safety rules: zones, ties, invalid input, crossed or missing thresholds, the age band reset (`src/lib/*.test.ts`); `safety-reviewer` agent review.
- UI: taste-skill lint and inspector at 390 px on every screen, impeccable detect, ui-ux-pro-max guidance (touch targets, contrast, viewport, overscroll). The result screens keep one deliberate "colour sprawl" warning: the coloured card is the result.

## What must not go here

- Model binaries (served from a URL and checked by hash).
- Third-party scripts (NFR-SEC-05). ONNX Runtime and the Manrope font are self-hosted.
- Hard-coded user-facing strings (NFR-LOC-01). They live in `src/strings/en.json`, which the wording lint checks.

## Android test APK

The [Android runbook](../../docs/runbook/android-apk.md) covers the bundled Capacitor app and the APK artifact built on each main update. Relevant PRs build a separate preview app. Full offline model loading, login and queued saving are not implemented by the wrapper.
