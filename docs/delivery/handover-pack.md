# Handover pack (E0-06)

Owner: Micheal (project manager). Support: Kweku. Status: skeleton, fill at the sprint review (18 Dec 2026).

**How to use this file:** replace every `TODO` with a link, date or name. Never put passwords, keys, tokens or real patient data in this file or in the repo (Team Rules 6).

## 1. What is delivered

**TriageLens v1.0** is a research prototype for trained health workers. Screening runs on an Android phone with no internet (sign-in, records and referrals need internet). It screens a chest X-ray photo for TB and pneumonia and gives a screening zone only. It is not a medical device and it does not replace a clinician or a lab test. Version 1.0 is for demonstration with public or fake data only: TriageLens is not fit to screen patients ([intended-use.md](../safety/intended-use.md), [safety-case.md](../safety/safety-case.md)).

| Item | Where it is | Status |
|------|-------------|--------|
| Live web app (HTTPS) | https://triagelens-korantengnator.vercel.app/ | Live, checked 14 Dec 2026 on Samsung Galaxy A16, Android 16, Chrome (not the reference phone). Re-check on the current build after the 15 Dec app changes |
| Android test APK | GitHub Actions `Android APK` artifact from main ([android-apk.md](../runbook/android-apk.md)) | Builds on each main push. Offline use in the APK is NOT verified; use the HTTPS web app for offline demos |
| Source code | This repository, tag `v1.0` | TODO: tag and release notes |
| Two-task model artifact | Hosted: https://triagelens-model-host.vercel.app/efficientnet_lite0_multitask_seed2_20261208T012008Z_fp32.onnx | Live. SHA-256 `6fd94291e26d98189b9d83568889dc4ffd505fc0411db9b622a51a07ba3fe8c1`, 12.83 MB |
| Thresholds file | [thresholds-multitask.json](../../apps/pwa/public/config/thresholds-multitask.json) | v2-multitask, `status` set, model SHA matches the hosted model |
| Backend | Supabase project; see [TEAM_HANDOFF.md](../../supabase/TEAM_HANDOFF.md) | Live |
| Report: ML methods and results (E14-01) | [ml-methods-results.md](../report/ml-methods-results.md) | Merged (PR #173) |
| Report: system design, HCI and safety (E14-03) | [system-design-hci-safety.md](../report/system-design-hci-safety.md) | Draft merged (PR #182). Owner to read and edit; usability numbers not available (no IRB approval) |
| Model card (E11-03) | [cxr-tb-pneu-multitask-seed2.md](../model-cards/cxr-tb-pneu-multitask-seed2.md) | Merged (PR #174) |
| Safety case and hazard log (E12-04) | [safety-case.md](../safety/safety-case.md) (draft, unsigned), [hazard-log.md](../safety/hazard-log.md) | Dispositions chosen 15 Dec 2026: 2 mitigated, 16 accepted for demonstration only, 12 open (safety case section 4). TODO: owner signs section 5 |
| Demo video and script (E14-04) | [demo-script.md](demo-script.md); video TODO (link) | Script drafted. Video, two rehearsals and backup recording TODO |
| User guide and developer docs (E14-05) | [health-worker-quick-guide.md](health-worker-quick-guide.md), [apps/pwa/README.md](../../apps/pwa/README.md) | Guide drafted. TODO: newcomer test |
| Operations runbook (E14-02) | [runbook/README.md](../runbook/README.md) | TODO: fill deploy, rollback, keys, backup |
| Device benchmarks (E5-01, E11-02) | [benchmarks/README.md](../benchmarks/README.md), [Samsung Galaxy A16 report](../benchmarks/2026-12-11-samsung-galaxy-a16-fp32.md) | A16 only. TODO: report on the target reference phone |
| Licence and data register (E1-01) | [licence-register.md](../../ml/manifests/licence-register.md) | TODO: confirm every row is signed off |
| Ethics documents (E12-01) | [ethics/](../ethics/) | TODO: status at handover |

## 2. System at a glance

- **App:** React, TypeScript and Vite PWA in `apps/pwa/`. React runs the screens; a Web Worker runs decoding, the quality check, preprocessing, the ONNX model and SHA-256 checks; the case log is IndexedDB on the phone; Supabase auth and RPCs handle sign-in and records.
- **Model:** EfficientNet-Lite0, two heads (TB and pneumonia), fp32 ONNX, input `image` `[1, 3, 320, 320]`, outputs `tb_logit`, `pneumonia_logit`, `features` (ADR-4, ADR-18; run `efficientnet_lite0_multitask_seed2_20261208T012008Z`, checkpoint `cb581468c65b58cc76608a824b0386cb917db36f371f6db9abedc0b3a89c699d`).
- **Triage rule:** per-condition zones; the case zone is the worse condition; a missing condition is treated as not sure; the four-symptom question is asked after the model and before any zone, and symptoms can only raise a zone; a failed quality check gives no zone ([triage.ts](../../apps/pwa/src/lib/triage.ts), [ADR-31](../adr/0031-multitask-thresholds-v1.md), [ADR-33](../adr/0033-four-symptom-checklist.md)).
- **Scope of v1.0:** chest X-ray for TB and pneumonia, ages 15 and over. Eye screening (DR) was planned and is not delivered ([ADR-32](../adr/0032-drop-dr-from-v1.md)).
- **Where the code lives:** `apps/pwa/` (app), `packages/triage/` and `packages/quality/` (rules), `ml/` (data, training, export, evaluation), `supabase/` (schema, RLS, tests), `docs/` (this documentation).

## 3. Model, data and thresholds

| Item | Value |
|------|-------|
| Training data | Combined Shenzhen v2 (TB) and RSNA v1 (pneumonia), data hash `4ca0cd37b46e7fdd` |
| Calibration data | Validation split only: Shenzhen TB 94 images (49 TB), RSNA 4,301 images (1,017 pneumonia) |
| Thresholds (raw sigmoid) | TB screen-out 0.06057, refer 0.624419; pneumonia screen-out 0.056074, refer 0.477053 |
| Precision shipped | fp32. int8 TB AUROC drop 0.0347 is above the 0.03 floor; pneumonia passes (0.0081). One model ships at one precision |
| One-time internal test | TB AUROC 0.9847 [0.9604, 0.9991], n=93; pneumonia 0.8744 [0.8627, 0.8859], n=4,300 |
| Calibration result | Pneumonia ECE 0.032 (meets target); TB ECE 0.139 (misses the 0.05 target) |
| Provenance | Run folder on the `triagelens-runs` Modal volume: `/multitask/efficientnet_lite0_multitask_seed2_20261208T012008Z/onnx_multitask`. Datasets and binaries are not in git |

Neither TB nor pneumonia has an external result for this two-task candidate. No Ghanaian images were used. Report that limit plainly in the report and the demo.

## 4. Run, test and deploy

Commands (from the repo root unless shown):

```bash
cd apps/pwa && npm ci          # Node 24 or newer
npm run dev                    # http://localhost:5173 (use adb reverse on a phone)
npm test                       # unit tests
npm run typecheck
npm run build
cd ../.. && py -3 -m unittest discover -s ml/tests
py -3 scripts/check_wording.py
py -3 scripts/check_links.py
```

- Public app settings (never secrets): `VITE_MODEL_URL`, `VITE_MODEL_SHA256`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`. They are set in the Vercel project (Preview and Production) and in the GitHub repository variables used by the APK build. Current values: model URL is the hosted `fp32.onnx` above, SHA `6fd94291e26d98189b9d83568889dc4ffd505fc0411db9b622a51a07ba3fe8c1`.
- Secrets (never in git): Vercel and Supabase credentials, Android signing secrets in GitHub Actions. Custody and rotation: TODO.
- Deployment, rollback and backup runbook: [runbook/README.md](../runbook/README.md) (TODO when E14-02 lands).
- Phone testing needs a secure context: HTTPS or `localhost` (see [apps/pwa/README.md](../../apps/pwa/README.md), Test on a phone).

## 5. Known limitations and open hazards

| Area | Limit or gap | Where to read | Next step |
|------|--------------|---------------|-----------|
| Calibration | TB ECE 0.139 misses the 0.05 target | ADR-31, model card | Report honestly; revisit with more TB validation films |
| External validation | No external result for TB or pneumonia for this two-task candidate; no external pneumonia set; no Ghanaian images used | hazard log H4, H11 | TODO: name owner |
| Image gate | No learned modality gate. Quality heuristics can pass a grey non-X-ray image (observed 14 Dec in live testing: a non-X-ray grey image passed quality and gave Not sure for both) | hazard log H3; E4-03 | Report as a limit; keep access limited |
| Phone photos | Photo test set (E1-05) and photo robustness (E7-01, E7-02) not done | model card | Report as not measured |
| Shape shortcut | The two-task TB score still follows image shape (aspect ratio alone AUROC 0.697 on validation) | model card (PR #174), ADR-16 | Report as a limit |
| Symptoms | The symptom list (WHO four: cough, fever, night sweats, weight loss) is not confirmed by a clinician | ADR-33 | Get clinician confirmation |
| Monitoring | Per-condition zone counts (TB and pneumonia) and the symptom question are shown; the score chart and CSV stay TB-only, so pneumonia probability drift is not charted. The H4 hazard evidence and the monitoring runbook now say so | `apps/pwa/src/lib/monitor.ts`, [monitoring.md](../runbook/monitoring.md) | Optional: add a pneumonia score chart |
| Thresholds signature | `signature` is null; signing deferred to E2-05 | ADR-27, ADR-31, hazard H7 | TODO |
| Offline | Checked in Chrome on the HTTPS web app (reload and airplane mode, 14 Dec; re-check after the 15 Dec changes). Not verified in the APK; a screening done offline is not sent to the server later; sync outbox (E9-02) and offline PIN (E9-03) are not delivered | [android-apk.md](../runbook/android-apk.md) | Demo on the web app; state the gap |
| Scope | Eye screening (DR) not delivered | ADR-32 | State in report and demo |
| Device | Benchmarks are on a Samsung Galaxy A16, not the target reference phone | benchmarks | TODO: report on reference phone |

## 6. Handover checklist

- [ ] Tag `v1.0` on main with release notes.
- [ ] Final report sections merged (E14-01, E14-03) and model card merged (E11-03).
- [ ] Demo video link, backup recording link and two rehearsal sign-offs in [demo-script.md](demo-script.md).
- [ ] Quick guide reviewed; developer README walked through by a newcomer (E14-05).
- [ ] Operations runbook filled and followed once by a teammate (E14-02).
- [ ] Hazard log closed or accepted; safety case section merged (E12-04).
- [ ] Credentials rotated or custody transferred; confirm no secrets in the repo.
- [ ] GitHub board issues and PR references updated to their final state.
- [ ] Sprint 4 review, retro, workload and velocity filled in [sprint-04.md](../sprints/sprint-04.md).

## 7. Sign-off

| Name | Role | Item handed over | Date | Signature or approval |
|------|------|------------------|------|-----------------------|
| Kweku | Team lead and product owner | Safety, scope, intended use | | |
| Chelsea | ML lead | Model card, calibration, results | | |
| Nana Yaw | DevOps and QA lead | Deployment, runbook, backups | | |
| Micheal | Project manager | Demo, guide, handover pack | | |

## 8. Contacts and roles

See [ai-context.md](../ai-context.md) for roles and ownership. Do not put personal phone numbers or emails in this file; use the team channel.
