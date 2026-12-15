# Safety case and limitations (v1.0)

**Story:** E12-04. **Owner:** Kweku. **Status:** Draft, 15 Dec 2026. The owner chose the dispositions in section 4 on 15 Dec 2026. Nothing here is final until the owner signs section 5.

TriageLens is a research prototype for screening support. It never gives a diagnosis. This page says what the team can and cannot claim about its safety, based on the [hazard log](hazard-log.md) and the measured results.

## 1. Claim

v1.0 is fit to **demonstrate with public or fake data**. It is **not** fit to screen patients. Section 3 gives the reasons.

## 2. What limits harm, with evidence

| Safeguard | Evidence |
|-----------|----------|
| The case zone is the worst condition zone, and a missing condition is never Low risk | [triage.test.ts](../../apps/pwa/src/lib/triage.test.ts) |
| A failed quality check gives a retake and no zone | [App.test.tsx](../../apps/pwa/src/App.test.tsx) |
| People under 15 are refused | [Home.test.tsx](../../apps/pwa/src/screens/Home.test.tsx), [session.test.ts](../../apps/pwa/src/lib/session.test.ts) |
| Results use colour, icon and words, with checked contrast | [design.test.ts](../../apps/pwa/src/ui/design.test.ts) |
| The model file is checked by SHA-256 and bound to its thresholds | [config.test.ts](../../apps/pwa/src/lib/config.test.ts) |
| Result wording is linted in CI | `scripts/check_wording.py` |
| A ticked symptom moves Low risk to Unsure and never lowers a zone | [App.test.tsx](../../apps/pwa/src/App.test.tsx) |
| Low risk says it does not rule out disease, and every result says a clinician decides | [en.json](../../apps/pwa/src/strings/en.json) |

## 3. Limitations

These must appear in the report. The app already says it is a research prototype and that a clinician decides; it does not yet say where the data comes from (Team Rules 9.5).

- **Not for patient care.** No clinical validation, no clinical review of errors, and not a certified medical device.
- **No Ghanaian images** were used in any split. The data comes from China, the United States and India.
- **TB sensitivity on other sites missed the floor.** The earlier TB-only model reached 0.70 to 0.78 at the referral point on Montgomery and two India sets (floor 85%).
- **The two-task model has no external result** for TB or pneumonia. Its internal results come from the same sources as training.
- **TB score follows image shape.** In the two-task model, aspect ratio alone predicts TB with AUROC 0.697 on validation.
- **Many Unsure results:** 35.5% (TB) and 44.6% (pneumonia) on the internal test.
- **Wrong image types can get a zone.** There is no learned gate, so a grey image that is not a chest X-ray, including a grey retinal image, may pass the quality checks.
- **Quality limits are not calibrated** against a labelled set of bad images.
- **The symptom list is not clinician-confirmed.** It is the WHO four-symptom TB screen ([ADR-33](../adr/0033-four-symptom-checklist.md)), and a worker can answer "Not asked".
- **No usability evidence.** No ethics approval was received, so no sessions were run.
- **Not measured:** phone photos, subgroups for the two-task model, the designated reference phone.
- **Not signed.** The model and thresholds files have no signature.
- **No children's X-rays, no retinal screening, not for emergencies.**

Sources for the numbers: the two model cards ([TB-only](../model-cards/cxr-tb-m2-slice.md); two-task in [PR #174](https://github.com/ICS-Capstone-Team-6/TriageLens/pull/174), not merged).

## 4. Hazard dispositions

Chosen by Kweku (safety and ethics lead) on 15 Dec 2026, from the proposals of 14 Dec. "Accept" means the remaining risk is tolerated **only for a demonstration with public or fake data**. "Keep open" means something must happen first. The hazard log changes only when section 5 is signed.

| ID | Decision | Reason or condition |
|----|----------|---------------------|
| H1 | Keep open | The symptom list is not clinician-confirmed, and external TB sensitivity is below the floor |
| H2 | Accept | Reminder and Unsure state exist; not tested with users |
| H3 | Accept | Quality gate only; no modality gate |
| H4 | Accept | External gaps stated in section 3 |
| H5 | Mitigated | Tested age gate; it relies on the age the worker enters |
| H6 | Keep open | Nana Yaw to confirm row-level security and access on the live project |
| H7 | Accept | Hash check only; signing not done. Change if `E2-05` lands |
| H8 | Mitigated | Automated contrast, icon and text checks |
| H9 | Accept | No sync; the storage warning shows only on the saved-cases screen |
| H10 | Keep open | Claims review of the report and demo (the demo script is under review in PR #176) |
| H11 | Accept | Shape shortcut stated in section 3 |
| H12 | Accept | No two-task subgroup results; say so in the report |
| H13 | Accept | Quality limits uncalibrated |
| H14 to H17, H20, H21 | Accept | Referral, map and bed features are always on in the app; the backend holds fake clinics and team accounts only; no clinician has signed off the rules |
| H18, H19 | Keep open | Nana Yaw to confirm the ambulance switch (`VITE_FEATURE_AMBULANCE`) is off in the production build, then mitigated |
| H22, H29 | Accept | Safeguards exist; not tested with users |
| H23 to H26, H28 | Keep open | Nana Yaw to confirm the dictation and AI switches (`VITE_FEATURE_CONSULT_AI`, `VITE_FEATURE_DRAFT_RULES`, `VITE_FEATURE_AI_KEYPOINTS`) are off in the production build |
| H27 | Keep open | Consent wording has had no ethics review, whatever the switches say |
| H30 | Keep open | A clinician review is visible only on its own phone; needs sync (`E9-02`) |

Counts: 2 mitigated (H5, H8), 16 accepted for demonstration only, 12 kept open.

## 5. Sign-off

| Name | Role | Decision | Date |
|------|------|----------|------|
| Kweku | Safety and ethics lead | | |
| Chelsea | Consulted | | |
