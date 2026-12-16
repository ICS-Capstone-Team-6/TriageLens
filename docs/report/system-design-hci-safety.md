# Report: system design, HCI and safety

**Story:** E14-03. **Owner:** Kweku. **Support:** Micheal. **Status:** DRAFT for the owner to check, 15 Dec 2026. Nothing here is signed off.

This is the second half of the G4 report. The ML methods and results are written separately: the report in [ml-methods-results.md](ml-methods-results.md) (E14-01) and the two-task [model card](../model-cards/cxr-tb-pneu-multitask-seed2.md) (E11-03). Both are drafts. Every claim names its evidence. Each section carries one of these tags:

- **Ready:** checked against the code, a test or a merged document.
- **To confirm:** true as far as the repository shows; a person must check it on the live system or a phone.
- **Not measured** or **Not delivered:** stated plainly, not hidden.

Wording rules apply to this report too ([TRD 7.3](../planning/01_TRD.md)). TriageLens is a research prototype for screening support. It never gives a diagnosis.

## 1. Summary

TriageLens is an installable web app (a PWA) that a trained health worker uses on a low-end Android phone to screen a photo of a chest X-ray film. It checks the image quality, runs one model on the phone with no internet, and shows Refer now, Not sure or Low risk for TB and for pneumonia. The case result follows the worse of the two. It is for people aged 15 and over.

What the team can claim:

- The core flow runs on the phone after one online set-up (**Ready**, [README](../../apps/pwa/README.md); phone check **To confirm** for the latest build).
- The model is 12.83 MB and took 295.6 ms at the 95th percentile on a Samsung Galaxy A16, against a 2.5 s budget (**Ready**, [benchmark](../benchmarks/2026-12-11-samsung-galaxy-a16-fp32.md)). The A16 is not the designated low-end reference phone.
- The safety rules are built into the code and covered by automated tests: uncertainty moves toward refer or retake, symptoms never lower a zone, under-15s are refused, and the forbidden words are linted in CI (**Ready**, [safety case](../safety/safety-case.md) section 2).

What the team cannot claim:

- **It is not fit to screen patients.** It is fit to demonstrate with public or fake data ([safety case](../safety/safety-case.md) section 1).
- **No usability evidence exists.** No ethics approval was received, so no sessions with health workers were run (section 3.5).
- **No clinician has reviewed it in practice.** The review feature exists but has not been used by a clinician (section 4.4).
- Eye screening was planned and is **Not delivered** ([ADR-32](../adr/0032-drop-dr-from-v1.md)).

## 2. System design

### 2.1 Scope of v1.0

Chest X-ray photographs, for TB and pneumonia, ages 15 and over, in English, for trained health workers ([intended-use.md](../safety/intended-use.md)). Out of scope: children, emergencies, treatment advice, retinal images, hospital system integration.

### 2.2 Architecture

![TriageLens v1.0 as built](../figures/architecture-v1.png)

The diagram is v1.0 as built, checked against the code on 16 Dec 2026 ([source](../figures/make_architecture_v1.py)). Red dashed boxes are the four learned components. Only numbers cross the boundary of the screening model: a float32 image tensor goes in, and a TB logit, a pneumonia logit and a feature map come out. The zone is set outside it, by plain code. The feature map becomes the heatmap, which leaves the phone only with a referral, with consent and encrypted for the receiving facility. The other three serve only clinician dictation and are not in the screening path: Moonshine tiny turns speech into text on the phone, browser speech recognition does it online (the audio goes to Google), and MedGemma suggests key points from the text when switched on. The earlier diagrams show the planned design and are kept as a record: [architecture.png](../figures/architecture.png) (TRD 10.1) and [architecture-boundary.png](../figures/architecture-boundary.png) (Prosit 1). They include a gate model, an eye model and int8 models that v1.0 does not have.

| Part | What it does | Where |
|------|--------------|-------|
| PWA screens | React, TypeScript and Vite. Age choice, capture or upload, symptom question, result, saved cases, review, monitoring | `apps/pwa/src/screens` |
| Inference worker | A Web Worker decodes the image, runs the quality check and preprocessing, runs the model through ONNX Runtime Web, and checks the model file's SHA-256 | `apps/pwa/src/inference`, `src/lib` |
| Model | One EfficientNet-Lite0 with a TB output and a pneumonia output, fp32 ONNX, 12.83 MB, input 320 by 320 | hosted separately, never in git |
| Thresholds | A versioned file bound to the model's SHA-256. Without a match, the app shows no result | `public/config/thresholds-multitask.json` |
| Triage rules | Pure functions: per-condition zone, worst-of-two case zone, symptoms raise only | `src/lib/triage.ts` |
| Case log | Cases kept in IndexedDB on the phone, written before the model runs | `src/lib/caseStore.ts` |
| Service worker | Caches the app shell and the verified model for offline use | `src/sw` |
| Backend | Supabase: Auth, Postgres with row-level security, and functions through which all reads and writes go | `supabase/` |
| Web host | Vercel serves the app over HTTPS with isolation headers | `apps/pwa/vercel.json` |
| Android test APK | A Capacitor wrapper built on each push to `main`; a fallback, not the demo route | [android-apk.md](../runbook/android-apk.md) |
| AI key points (clinicians, online) | A Supabase Edge Function calls a hosted model for the dictation feature | `supabase/functions/consult-suggest` |

**Ready.** Sources: the app README, the migrations and the files named above.

### 2.3 Main design decisions

Decisions are recorded as [ADRs](../adr/README.md). The ones that shape the system:

| Decision | Choice | Reason in one line |
|----------|--------|--------------------|
| Platform ([ADR-1](../adr/0001-pwa-first.md), [ADR-12](../adr/0012-react-typescript-vite.md)) | Web app first, one codebase | Installs from the browser; no app store |
| Where the model runs ([ADR-2](../adr/0002-onnx-runtime-web.md)) | On the phone, ONNX Runtime Web | Works with no internet; images stay on the phone |
| Backend ([ADR-6](../adr/0006-supabase-backend.md)) | Supabase with row-level security | Auth, database and access rules in one place |
| One model, two outputs ([ADR-4](../adr/0004-multi-task-chest-xray.md)) | Two-task network | One download, one run |
| Precision ([ADR-18](../adr/0018-efficientnet-lite0-full-precision.md)) | fp32, not int8 | int8 TB accuracy loss was above the floor |
| Thresholds ([ADR-31](../adr/0031-multitask-thresholds-v1.md)) | Two cuts per condition, set on validation data only | Fewer missed cases; cost is many Not sure results |
| Symptoms ([ADR-33](../adr/0033-four-symptom-checklist.md)) | WHO four-symptom screen, asked before the zone | A symptom can raise a zone, never lower it |
| Sign-out ([ADR-34](../adr/0034-idle-sign-out.md)) | Idle sign-out after 15 minutes, only when the server is reachable | Shared phones, without locking out offline work |
| Review ([ADR-35](../adr/0035-clinician-review-and-alert-lines.md)) | Per-phone clinician review, append-only on the server | Sync is not built |
| Scope ([ADR-32](../adr/0032-drop-dr-from-v1.md)) | Eye screening left out | Model not trained; no approval for data use |

**Governance gap (To confirm).** Of the ADRs, the baseline ones (ADR-1 to 12) are Accepted. Many later ones are still **Proposed** because the team agreement was never recorded: ADR-13 to 21 and 23 to 30. ADR-32 to 35 were accepted by the team lead alone. The report should say this, and the team should record agreement at the next sync.

### 2.3.1 Three trade-offs and what each cost

Each choice helped one of ML, engineering or security and cost another. The numbers come from the export report, the benchmark and ADR-31.

**1. The model runs on the phone, not on a server (engineering and privacy over oversight).** [ADR-2](../adr/0002-onnx-runtime-web.md), [ADR-10](../adr/0010-opt-in-image-upload.md).

- **Gained:** screening works with no internet, and the X-ray image never leaves the phone in the screening flow. Model time p95 is 295.6 ms on a Samsung Galaxy A16, single thread, against a 2.5 s budget ([benchmark](../benchmarks/2026-12-11-samsung-galaxy-a16-fp32.md)). That phone is not the reference phone.
- **Gave up:** the model must fit a phone (15 MB a model, TRD 8), so a larger, possibly more accurate backbone was never an option. The team cannot see the images, so an error can only be studied from numbers. There is no upload queue (`E9-02`), so a screening done offline never reaches the server and the monitoring page cannot see it. A new model only reaches a phone when that phone downloads it again.

**2. Ship fp32, not int8 (ML accuracy over size).** [ADR-5](../adr/0005-static-int8.md), [ADR-18](../adr/0018-efficientnet-lite0-full-precision.md), [export report](../../ml/export/README.md).

- **Gained:** TB accuracy kept. On the validation split, int8 lowered TB AUROC by 0.0347 (95% CI 0.0004 to 0.0718), above the 0.03 floor. Pneumonia passed (drop 0.0081, 95% CI 0.0040 to 0.0120), but one model ships at one precision.
- **Gave up:** the file is 12.83 MB instead of 3.42 to 3.63 MB, about 3.5 times more data to download on an expensive connection, and more memory on a 2 GB phone. Model time still has about 8.5 times headroom, so speed was not the cost.

**3. Check the model by hash, not by signature (time over security).** [ADR-11](../adr/0011-ecdsa-p256-signing.md) not built; hazard [H7](../safety/hazard-log.md).

- **Gained:** the app refuses any model file whose SHA-256 differs from the one named in the thresholds file, so a wrong or damaged file gives no result ([config.test.ts](../../apps/pwa/src/lib/config.test.ts)). It took days, not the signing and key work ECDSA needs.
- **Gave up:** the expected hash and the thresholds come from the same web deploy. Anyone who can change that deploy can swap the model, the hash and the cuts together, and the phone cannot tell. Nothing proves who published a model. The safety case accepts this for a demonstration with public or fake data only.

**Backup: 95/95 thresholds (safety over workload).** [ADR-31](../adr/0031-multitask-thresholds-v1.md). On validation, 47 of 49 TB films stay out of Low risk (95.9%, 95% CI 86.3 to 98.9), and 967 of 1,017 pneumonia films (95.1%). The cost is many Not sure results: 35.1% for TB and 42.9% for pneumonia on validation. That means more referrals and retakes for busy staff, and TB calibration missed its target (ECE 0.139, 95% CI 0.103 to 0.215, target 0.05).

### 2.4 What leaves the phone

| Data | Leaves the phone? | Detail |
|------|-------------------|--------|
| The chest X-ray image | No, in the screening flow | The worker decodes it on the phone; only numbers are saved |
| Result record | Yes, when online | Zone, model and threshold versions, quality scores, timings, input statistics; no name or image |
| Symptoms and age band | Yes, with the record | No birth date; a random case code, not a name |
| Review zone | Yes, when online and the case is on the server | The review note stays on the phone |
| Dictation text | Only if the clinician asks for AI key points | A notice says the text goes to the team's server; no names should be typed |
| Referral photos | **To confirm** | A separate feature ([ADR-28](../adr/0028-referral-routing-and-transfer.md)); confirm it holds fake data only |

**Ready** for the screening flow ([records.ts](../../apps/pwa/src/lib/records.ts), [App.test.tsx](../../apps/pwa/src/App.test.tsx)).

### 2.5 Offline behaviour

Works with no internet after one online load: opening the app, the age choice, capture, the quality check, the model, the result, the symptom question, the saved case log, and a clinician review kept on the phone. Needs internet: first install and model download, sign-in, saving the record to the server, monitoring, referrals, dictation AI and review sending. **A screening done offline is never sent later.** There is no upload queue (`E9-02`), so offline cases stay on the phone only. **Ready** ([README](../../apps/pwa/README.md); airplane-mode check on 14 Dec on the A16, **To confirm** on the latest build).

### 2.6 Security design and the external review

Design: row-level security on every table; all access through audited functions; append-only inference, audit and review tables; no secrets in the repo (a secret scan runs in CI); the model file is checked by SHA-256 before use; accounts are created by the project owner; an idle sign-out ([ADR-34](../adr/0034-idle-sign-out.md)). Evidence: [supabase/tests](../../supabase/tests) (12 SQL test files run in CI).

**Not delivered:** signed models and thresholds (the file's `signature` is empty), a strict content security policy (`vercel.json` sets isolation and `noindex` headers only), the offline PIN and image encryption in use (no image is stored, so there is nothing to encrypt yet), and adversarial-image testing.

Team 1 reviewed the staging app from 18 Nov to 9 Dec by manual testing only, under an agreed scope ([interim feedback](#evidence-index)). What they found and what we did:

| Finding | Response | Status |
|---------|----------|--------|
| No session timeout | Idle sign-out after 15 minutes when the server is reachable ([PR #179](https://github.com/ICS-Capstone-Team-6/TriageLens/pull/179)) | Fixed; an offline phone stays signed in |
| No sign-out control | It existed only on the camera screen. Added to the first screen; it also works offline, with a confirmation | Fixed |
| Sign-in sheet reloads on each key press | Focus was lost on every keystroke; fixed with a test | Fixed, **To confirm** on a phone |
| Age guidance unclear ("under 15" and brackets from 15) | Hint now says "15 and over" | Fixed |
| No file upload option | The button was an unlabelled icon; it now says Upload | Fixed |
| Camera not working in the mobile app | Not reproduced. Camera permission was added to the Android app on 26 Nov, during their window | **To confirm** on the latest APK |
| Strict capture requirements | By design: the quality check asks for a retake rather than guess ([H13](../safety/hazard-log.md)) | No change |

They marked these as not tested: open storage, metadata, denial of service, parser bugs, supply chain and model inversion. Those stay **Not measured**. Their final report should replace the interim one in the evidence list.

### 2.7 Performance and requirement coverage

| Requirement | Target | Result | Tag |
|-------------|--------|--------|-----|
| p95 inference per model | at most 2.5 s | 295.6 ms, Galaxy A16, single thread, model only | Ready |
| Model size | at most 15 MB | 12.83 MB | Ready |
| Capture to result p95 | at most 5 s | Not measured | Not measured |
| Quality gate time | at most 300 ms | Not measured | Not measured |
| Peak memory | at most 350 MB | Not measured | Not measured |
| App shell | at most 300 KB gzip | Not measured (CI check is switched off) | Not measured |
| Total install | at most 45 MB | Not measured | Not measured |
| Offline core flow | 100% | Airplane-mode run on 14 Dec | To confirm |
| Local queue | at least 500 cases | 500 cases open the first page under 200 ms (unit test) | Ready |
| Reference phone | cheapest owned Android phone | Not chosen; the A16 was used | Not delivered |
| Touch targets 48 px, text contrast 4.5:1 | NFR-USAB-02 | Automatic checks on every screen ([design.test.ts](../../apps/pwa/src/ui/design.test.ts)) | Ready |
| English only | NFR-LOC-01 | Strings are externalized; no second language | Not delivered |

### 2.8 Testing and delivery

The app has over 640 automated tests (Node 24), plus the database access tests, type-checking, a production build, a wording lint, a link check, a markdown lint and a secret scan, all required on every pull request ([ci.yml](../../.github/workflows/ci.yml)). **Switched off, with a TODO:** lint, bundle budget, dependency scan, ONNX parity, and offline end-to-end tests (`E0-02`, `E13-02`, `E13-03`, `E5-03`). Every merge to `main` deploys to Vercel and builds the APK. The deploy, roll back and incident steps are drafted in the [runbook](../runbook/README.md); the roll back steps have **not been tried**. **Still TODO in the runbook:** Rotate keys (`E14-02`), Publish a model version (`E9-04`, `E2-05`, `E14-02`) and Backups (`E13-04`).

### 2.9 Planned and not built

Offline queue and sync (`E9-02`), offline PIN unlock (`E9-03`), model signing (`E2-05`), over-the-air model registry (`E9-04`), learned image-type gate (`E4-03`), admin dashboard (`E10-02`), localization (`E8-09`), eye screening (ADR-32). The first three are the main gaps: they affect safety and the offline-first promise.

## 3. Usability and HCI

### 3.1 Users and setting

Trained health workers at district clinics in Ghana, often busy, using a low-end Android phone, sometimes in bright light and with poor signal ([TRD 6.1, 6.2](../planning/01_TRD.md)). The journeys are in [user-journeys.md](../usability/ux-plan/user-journeys.md): screening, a poor image, an Unsure result. They were **drafted from the TRD, not from interviews**.

### 3.2 Design approach

The interface is one visual style, light and open, with plain words and large targets. The team applied published UX principles and design skills during the build, checked each screen at a phone width of 390 px, and added automatic checks for contrast and touch size. This is expert review, not user testing. **Ready** ([app README](../../apps/pwa/README.md), [design.test.ts](../../apps/pwa/src/ui/design.test.ts)).

### 3.3 Design choices made for safety

| Choice | Why | Evidence |
|--------|-----|----------|
| The result shows colour, an icon and words together | A colour alone can be misread, especially in sunlight (H8) | [design.test.ts](../../apps/pwa/src/ui/design.test.ts) |
| Age is chosen first, and cleared after every screening | The tool must not be used on children, and one person's age must not carry to the next (H5) | [session.test.ts](../../apps/pwa/src/lib/session.test.ts) |
| A failed quality check shows one retake reason and no result | A poor image must not produce a confident zone | [App.test.tsx](../../apps/pwa/src/App.test.tsx) |
| The symptom question comes before the zone | A worker never sees Low risk and then a change | [ADR-33](../adr/0033-four-symptom-checklist.md) |
| "Not asked" is separate from "None of these" | A skipped question must not look like a "no" answer | [ADR-33](../adr/0033-four-symptom-checklist.md) |
| Low risk says it does not rule out disease; every result says a clinician decides | Over-trust (H2) | [en.json](../../apps/pwa/src/strings/en.json) |
| An About and limits screen is one tap from the first screen: not fit to screen patients, demonstration with public or fake data only, nine limits | A demo must not be read as more than it is (H10) | [About.test.tsx](../../apps/pwa/src/screens/About.test.tsx) |
| The saved-cases screen says the list is only on this phone, and warns when space is low or the browser may clear it | Lost cases (H9) | [storage.test.ts](../../apps/pwa/src/lib/storage.test.ts) |
| Allowed words only; forbidden words linted | The tool must not sound like a diagnosis (TRD 7.3) | `scripts/check_wording.py` in CI |
| A more urgent clinician review is shown first and on the list; a lower one never hides the app result | Uncertainty must not become reassurance (H30) | [Review.test.tsx](../../apps/pwa/src/screens/Review.test.tsx) |
| The phone signs out after 15 idle minutes while online | Shared clinic phones (Team 1 finding) | [idle.test.tsx](../../apps/pwa/src/lib/idle.test.tsx) |

### 3.4 Accessibility

Checked automatically: contrast and 48 px touch targets on every screen. **Not measured:** a WCAG 2.2 AA audit, a reading-level check (target: grade 8), screen-reader use, and use in bright sunlight. There is no second language.

### 3.5 Usability evidence

**None.** The test plan ([test-plan.md](../usability/test-plan.md)) needs ethics approval or an exemption before any session, and none was received. So no interviews and no usability rounds took place, and no System Usability Scale (SUS) score exists.

| Measure | Target | Floor | Result |
|---------|--------|-------|--------|
| SUS | 75 | 68 | Not measured |
| Task success, first screening | 90% | 80% | Not measured |
| Median time to first result | 90 s | 150 s | Not measured |
| Taps from home to capture | at most 5 | | 4 by design ([low-fi-flows.md](../usability/ux-plan/low-fi-flows.md)); not tested with users |
| What people say the zones mean | | | Not measured |

The only outside observation is Team 1's manual testing (section 2.6), which found four usability faults in an earlier build: three are fixed, the camera fault is unconfirmed, and the strict framing is by design. They used a test account and synthetic data, not health workers.

**What would be done with approval:** five or more nurses or nursing students, the six tasks in the plan, SUS, and the questions on the three zones. The two earliest tasks to test are the symptom question and reading an Unsure result, because both were added after the plan was written.

## 4. Safety

### 4.1 Claim

v1.0 is fit to **demonstrate with public or fake data**. It is **not** fit to screen patients. The intended use is frozen ([intended-use.md](../safety/intended-use.md)): a research prototype for trained health workers that suggests a screening result and referral advice, does not diagnose, and is not a certified medical device.

### 4.2 Layers that limit harm

| Layer | What it does | Evidence |
|-------|--------------|----------|
| Image quality check | Refuses poor images with one reason | [quality.test.ts](../../apps/pwa/src/lib/quality.test.ts) |
| Fail-safe zones | Between the cuts, or with a missing condition output, the zone is Not sure, never Low risk | [triage.test.ts](../../apps/pwa/src/lib/triage.test.ts) |
| Worst-of-two case zone | A case is as urgent as its worst condition | [triage.test.ts](../../apps/pwa/src/lib/triage.test.ts) |
| Symptoms raise only | A tick moves Low risk to Not sure | [App.test.tsx](../../apps/pwa/src/App.test.tsx) |
| Age gate | Under 15 is refused | [Home.test.tsx](../../apps/pwa/src/screens/Home.test.tsx) |
| Model and thresholds bound | A different model file gives no result | [config.test.ts](../../apps/pwa/src/lib/config.test.ts) |
| Traceability | Every result stores model version, threshold version and quality scores | [records.ts](../../apps/pwa/src/lib/records.ts) |
| Wording | Linted in CI; the reminder is on every result | `scripts/check_wording.py` |
| Clinician review | A reviewer can raise a result on the phone | [ADR-35](../adr/0035-clinician-review-and-alert-lines.md) |
| Monitoring | Warnings at set lines | [monitoring.md](../runbook/monitoring.md) |

### 4.3 Hazard log

The [hazard log](../safety/hazard-log.md) holds 30 hazards (H1 to H30). **None is closed in the log yet.** 20 are Open and 10 are Mitigation in progress (H11, H22 to H30). On 15 Dec 2026 the safety lead chose a disposition for each in the [safety case](../safety/safety-case.md): **2 mitigated** (H5, H8), **16 accepted for demonstration with public or fake data only**, and **12 kept open**. The log changes when the safety case is signed. The main ones:

| Hazard | Decision | What it rests on, or what stops it closing |
|--------|----------|--------------------------------------------|
| H1 Missed TB (false reassurance) | Keep open | The symptom list has no clinician confirmation; the earlier TB-only model's external sensitivity (0.70 to 0.78) missed the 85% floor; the two-task model has no external result |
| H2 Over-reliance | Accept | Reminder and Not sure state exist; not tested with users |
| H3 Wrong image type | Accept | No learned gate: a grey image that is not a chest X-ray can pass |
| H4 Different machines, patients, film | Accept | No Ghanaian images; no phone-photo test |
| H5 Used on children | Mitigated | Tested age gate; relies on the age the worker enters |
| H6 Data breach | Keep open | Nana Yaw to confirm access rules on the live project |
| H7 Tampered model | Accept | Hash check only; no signature |
| H10 Misuse as a diagnostic tool | Keep open | The claims review of the report and demo is not finished |
| H14 to H17, H20, H21 Referral, map, beds | Accept | Always on, but the backend holds fake clinics and team accounts only; no clinician has signed off the rules |
| H18, H19 Ambulance | Keep open | Nana Yaw to confirm the ambulance switch is off in production |
| H23 to H28 Dictation and AI | Keep open | Nana Yaw to confirm the three AI switches are off in production; the consent wording has had no ethics review (H27) |
| H30 Review missed | Keep open | A review is visible only on its own phone; needs sync |

**Sign-off is open.** The decisions are chosen but the safety case's section 5 is unsigned.

### 4.4 Human oversight

Every result says "Screening support only. A clinician decides." The worker decides the referral. A clinician or reviewer can record a different zone on the phone, and a more urgent one is shown first. The dictation features are limited to accounts marked as clinicians, show where each suggestion came from, and hide any text that breaks the wording rules ([ADR-29](../adr/0029-dictation-and-clinician-ai-suggestions.md), [ADR-30](../adr/0030-ai-key-points-online.md)). **Not delivered as evidence:** no clinician has used the review or the AI suggestions in practice, and no clinician has checked the symptom list or the triage wording.

### 4.5 Monitoring and response

The monitoring page shows screenings, quality failures, model time on phones, image preparation mismatches, the score distribution, the zone mix, versions in use, drift against the training images, and reviewer agreement. A warning shows at set lines, and the [signal table](../runbook/monitoring.md) says what the team does about each. Only model time (TRD) and drift (PSI 0.2) come from our documents; the others are team choices made on 15 Dec, not clinical standards. **Nothing is automatic:** the warning reaches whoever opens the page. **Drift reference:** set on 15 Dec 2026 from the two-task run and the training split for aspect ratio, edge energy and mean brightness, with the TB validation score histogram; width is left out on purpose because 98% of training images are 1024 wide. **Not yet working:** the review counts need a database change applied to the live project ([issue #181](https://github.com/ICS-Capstone-Team-6/TriageLens/issues/181)); and there is no real-use data, so the lines are untuned. Phone photos of film are expected to cross the drift line because the training images are digital files.

### 4.6 Limitations

These are the limits the report must state, with their sources in [safety-case.md](../safety/safety-case.md) section 3:

- Not for patient care: no clinical validation, not a medical device.
- No Ghanaian images in any split; the data comes from China, the United States and India.
- TB sensitivity on other sites missed the floor for the earlier TB-only model, and the two-task model has no external result.
- The TB score follows image shape (aspect ratio alone: AUROC 0.697 on validation).
- Many Not sure results on the internal test (35.5% TB, 44.6% pneumonia).
- A grey image that is not a chest X-ray can get a zone.
- Quality limits are not calibrated on a labelled set of bad images.
- The symptom list is not confirmed by a clinician.
- No usability evidence; phone photos, subgroups and the reference phone are not measured.
- Models and thresholds are not signed; offline cases are never sent; no offline PIN.

### 4.7 Ethics, privacy and claims

- **Ethics.** No approval or exemption was received, so no human-subject work was done. The pathway is in [ethics-pathway.md](../ethics/ethics-pathway.md) and [irb-checklist.md](../ethics/irb-checklist.md). **To confirm:** the supervisor has been told.
- **Data.** Public, de-identified datasets only; no real patient data in the repo, chat, dev or preview. Dataset licences are in the [register](../../ml/manifests/licence-register.md); **To confirm** that every row used is signed off.
- **Privacy design.** No names, phone numbers or birth dates; an age band and a random case code; the image is not sent. A worker can delete a saved case from the phone, with a confirmation and warnings ([PR #184](https://github.com/ICS-Capstone-Team-6/TriageLens/pull/184)). The server's record stays, because inference records there are append-only, so retention and deletion on the server is a procedure, not a feature. A deleted case leaves no trace on the phone, so one could be removed to hide a missed result; this is a known gap in hazard H9.
- **Law.** Ghana's data protection requirements (TRD 11.4) were **not assessed** beyond the design above.
- **Claims.** The report, video and demo must follow the [claims discipline](../planning/01_TRD.md) (TRD 12.5): public or fake data stated on screen, no number that is not in the model card or the report. The demo script review is open ([PR #176](https://github.com/ICS-Capstone-Team-6/TriageLens/pull/176)).

### 4.8 Open items before G4

| Item | Owner | By |
|------|-------|-----|
| Sign the safety case (dispositions chosen on 15 Dec) | Kweku | G4, Fri 18 Dec |
| Record team agreement on the Proposed ADRs | Team | Next sync |
| Apply the review migration and mark a reviewer | Nana Yaw | [#181](https://github.com/ICS-Capstone-Team-6/TriageLens/issues/181) |
| Confirm access rules and which features are off in production (H6, H14 to H21, H23 to H28) | Nana Yaw | Before G4 |
| Make `reference.json` for the two-task model | Micheal | Done 15 Dec 2026 (two-task Modal run) |
| Rerun the camera, sign-in and offline checks on the latest build, on a phone | Kweku | Before G4 |
| Fix the demo script and guide for the symptom question and the limits | Micheal | [#176](https://github.com/ICS-Capstone-Team-6/TriageLens/pull/176) |
| Say plainly that no usability sessions took place, and tell the supervisor | Kweku | Before G4 |
| Obtain Team 1's final report | Kweku | Before G4 |

## Evidence index

| Evidence | Where |
|----------|-------|
| Intended use | [intended-use.md](../safety/intended-use.md) |
| Safety case (draft) and hazard log | [safety-case.md](../safety/safety-case.md), [hazard-log.md](../safety/hazard-log.md) |
| Device benchmark | [2026-12-11-samsung-galaxy-a16-fp32.md](../benchmarks/2026-12-11-samsung-galaxy-a16-fp32.md) |
| Usability plan and UX documents | [test-plan.md](../usability/test-plan.md), [ux-plan](../usability/ux-plan/README.md) |
| Ethics pathway | [ethics](../ethics/README.md) |
| Monitoring signals and runbook | [monitoring.md](../runbook/monitoring.md), [runbook](../runbook/README.md) |
| Decisions | [docs/adr](../adr/README.md) |
| Team 1 interim security feedback | A PDF received on 15 Dec 2026, not in the repository. **To confirm:** ask Team 1 whether it may be added with names removed |
| ML methods and results | [ml-methods-results.md](ml-methods-results.md) (draft), [two-task model card](../model-cards/cxr-tb-pneu-multitask-seed2.md) (draft) |
