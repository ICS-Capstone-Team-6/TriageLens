# ADR-31. Multi-task thresholds v1: per-condition 95/95 cuts, TB ECE missed

- **Status:** Accepted
- **Date:** 10 Dec 2026 (proposed 9 Dec 2026)
- **Decided by:** Kweku (safety and ethics) with Chelsea (E6-01 owner since 24 Nov 2026). Needs team agreement; the team lead decides if there is no agreement (Team Rules 2).
- **Related:** E6-01, E2-03, E11-01, E8-05, TRD 7.2, TRD 9.6, ADR-8, ADR-20, ADR-27, hazard H1, H7

## Summary for review

The multi-task model is calibrated per condition on validation. Pneumonia meets the ECE
target (0.032, 95% CI 0.024 to 0.043). TB does not (0.139, 95% CI 0.103 to 0.215 on 94
images), and the calibrated value is worse than the raw 0.109. Both conditions meet the
95/95 ADR-20 rules on validation, but the cost is a high unsure share: 35.1% for TB and
42.9% for pneumonia. The internal test confirms it at 35.5% and 44.6%, so the workload is
not a validation artifact. The app applies the raw cuts, so the zones are unaffected by the
temperature. Kweku approved keeping 95/95 for both conditions on 10 Dec 2026. The unsure
workload is accepted for the freeze and monitored in E8-05 usability.

## Context

The frozen candidate is seed 2 of the multi-task chest X-ray model (`E2-03`, ADR-4), the
median seed by mean validation AUROC. Its one-shot internal test is in PR #158: TB 0.9847
[0.9604, 0.9991] on 93 images, pneumonia 0.8744 [0.8627, 0.8859] on 4,300 images. The model
has two head rows, TB and pneumonia. The existing thresholds file is single-condition and
bound to the frozen TB-only model, so it cannot describe this model.

E6-01 needs two cuts per condition, fitted on validation only (TRD 9.6, ML-CALIB-01/02).
The ADR-20 rule is used unchanged: screen-out is placed so at least 95% of validation
positives are not low risk, and refer so at least 95% of validation normals are below it.
Cuts stay on the raw sigmoid scale the app uses, and temperature scaling is recorded
information only (ADR-27).

Calibration run: 9 Dec 2026, checkpoint
`cb581468c65b58cc76608a824b0386cb917db36f371f6db9abedc0b3a89c699d`, trained on combined
data `4ca0cd37b46e7fdd`. Validation counts: Shenzhen TB 94 images (49 TB), RSNA pneumonia
4,301 images (1,017 pneumonia). The proposed file is `thresholds-multitask.json`
(version `v2-multitask`). The app still reads the single-condition `thresholds.json`; E8-05
switches it.

| Task | n (positives) | Temperature | screen-out | refer | ECE raw to calibrated | Not-sure share |
| --- | --- | --- | --- | --- | --- | --- |
| TB | 94 (49) | 1.3119 | 0.06057 | 0.624419 | 0.1087 to 0.1394 [0.1034, 0.2145] | 35.1% |
| Pneumonia | 4,301 (1,017) | 1.0975 | 0.056074 | 0.477053 | 0.0347 to 0.0322 [0.0239, 0.0425] | 42.9% |

Validation zones and rule results:

| Task | Low risk (pos / normal) | Unsure (pos / normal) | Refer (pos / normal) | Screen-out sensitivity | Refer specificity |
| --- | --- | --- | --- | --- | --- |
| TB | 2 / 25 | 15 / 18 | 32 / 2 | 47 of 49 = 95.9% [86.3, 98.9] | 43 of 45 = 95.6% [85.2, 98.8] |
| Pneumonia | 50 / 1,773 | 496 / 1,347 | 471 / 164 | 967 of 1,017 = 95.1% | 3,120 of 3,284 = 95.0% |

The 2 TB and 50 pneumonia in low risk are the 5% missed by the 95% rule. The screen-out cut
also leaves 25 of 45 normals (55.6%) in low risk for TB, and 1,773 of 3,284 (54.0%) for
pneumonia. The refer cut sends 32 of 49 TB (65.3%) and 471 of 1,017 pneumonia (46.3%) to
refer.

The internal test, scored once in PR #158, gives the same picture. This applies the saved
cuts to the saved test predictions; the locked images were not read again.

| Task | Set | Low risk (pos / normal) | Unsure (pos / normal) | Refer (pos / normal) | Not-sure share | Screen-out sensitivity | Refer specificity |
| --- | --- | --- | --- | --- | --- | --- | --- |
| TB | Validation | 2 / 25 | 15 / 18 | 32 / 2 | 35.1% | 95.9% | 95.6% |
| TB | Internal test | 0 / 24 | 11 / 22 | 36 / 0 | 35.5% | 100% [92.4, 100] | 100% [92.3, 100] |
| Pneumonia | Validation | 50 / 1,773 | 496 / 1,347 | 471 / 164 | 42.9% | 95.1% | 95.0% |
| Pneumonia | Internal test | 52 / 1,720 | 514 / 1,403 | 450 / 161 | 44.6% | 94.9% [93.4, 96.1] | 95.1% [94.3, 95.8] |

The unsure share is stable between validation and test, so the workload is not a validation
artefact. Pneumonia stays near 43% to 45% in both. The pneumonia screen-out sensitivity is
94.9% on test, just below the 95% rule; its interval includes 95%, and a small drop from
validation is expected because the cuts were fitted there. The TB test has no missed
positives and no false referrals, but 93 films give an interval lower bound near 92%, so
100% is not a certainty. The test is internal, not external validation.

## Options considered

1. **Keep 95/95 for both conditions.** Safest for missed positives; the current calibration
   already meets both rules on validation. Cost: 35.1% TB and 42.9% pneumonia unsure, which
   is a workload and usability risk for a screening tool.
2. **Relax the screen-out to the TRD 90% sensitivity target for TB, and optionally for
   pneumonia.** Fewer unsure and fewer referrals, but more missed positives (up to 10%).
   This needs a recalibration run to produce exact cuts, zone counts and intervals. The TRD
   sets a 90% sensitivity target for TB and no sensitivity target for pneumonia.
3. **Do not ship the multi-task thresholds this sprint.** Keep the app on the frozen TB-only
   `thresholds.json` and leave the pneumonia condition out until usability data exists. This
   is the lowest clinical risk for the app, but it does not deliver the two-condition G4
   goal and leaves the pneumonia model unused.

## Decision

Option 1. The team keeps the 95/95 cuts for both conditions. Kweku approved this on
10 Dec 2026. Write the `v2-multitask` file. Record the TB ECE as missed and do not claim TB
calibration. Record the pneumonia ECE as met. The app applies the raw cuts; the calibrated
values stay information only (ADR-27). The high unsure share is accepted for the freeze and
monitored in E8-05 usability rather than tuned away on 94 TB images. Option 2 is not taken.

No baseline requirement changes, so no change-log entry is needed. A change to the ADR-20
95/95 rule itself would be a separate decision.

## Consequences

- **App (E8-05):** the thresholds schema becomes per condition. `triage.ts` must produce a
  zone per condition, and the case zone is the worst condition (TRD 7.2). The result screen
  and referral must handle two conditions. The current single-condition file stays for the
  frozen TB-only model until the switch.
- **Model card (E11-03):** record the calibration table, the TB ECE miss and its interval,
  the pneumonia ECE, both unsure shares, the internal test, the TB shape limit and the
  missing external pneumonia validation.
- **Export (E5-02):** `model_sha256` in the thresholds file is filled after the two-task
  ONNX export.
- **Usability:** 42.9% validation and 44.6% internal-test pneumonia unsure is the main
  workload risk. Usability round 1 should test how often a health worker retakes versus
  refers, and whether the unsure text is clear.
- **Safety:** the TB and pneumonia missed-positive shares are inside the 5% allowance of the
  rule, but the clinical team should see the numbers. The hazard log entry for missed
  positives stays open.

## Revisit trigger

Any one of: usability round 1 shows the unsure workload is unacceptable; TB validation
reaches 300 or more films, enough to judge ECE properly; external pneumonia data arrives;
the ADR-20 rule changes; or a new model version replaces this checkpoint.

## Decision notes (Kweku, 10 Dec 2026)

1. Keep 95/95 for both TB and pneumonia.
2. The 42.9% validation and 44.6% internal-test pneumonia unsure share is accepted for the
   freeze. Usability round 1 monitors it, and the rule is revisited if the workload is
   unacceptable.
3. The TB ECE miss does not block the app. The app uses raw cuts and does not display
   probabilities to health workers.
4. The per-condition zone design stays as TRD 7.2 says: one zone per condition, and the case
   zone is the worst condition.
