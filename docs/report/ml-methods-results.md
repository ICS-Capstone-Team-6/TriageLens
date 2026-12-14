# Report: ML methods and results (outline)

Story `E14-01`. Owner: Chelsea. Support: Kweku. Due: G4, Fri 18 Dec 2026.
Done when the methods, results, limits and reproducibility sections are complete (Product Backlog `E14-01`).

**Status: outline, updated 14 Dec 2026.** Each section lists what goes in, where the evidence is, and its state:

- **Ready:** the evidence exists; write it up.
- **Waiting:** blocked on another story, PR or decision (named).
- **Not measured:** say so in the report. Do not leave it out (TRD 12.5).

Rules for every section (TRD 12.5, Team Rules 7):

- Report only what was measured, on which data, at which threshold, with a 95% CI.
- Put weak and negative results next to strong ones.
- Never say the app diagnoses. It suggests a screening result; a clinician decides (TRD 3.3).

## Where each condition stands (14 Dec 2026)

| Condition | Model | Results so far | State |
|-----------|-------|----------------|-------|
| TB | To freeze for G4: two-task run `efficientnet_lite0_multitask_seed2_20261208T012008Z` (ADR-4). Previous: single-task run `efficientnet_lite0_seed1_20261021T114608Z` (ADR-18) | Two-task: validation and internal test only. Single-task: external Montgomery, India DA, India DB | Waiting: two-task external TB score (`E11-01`) and freeze (`E2-05`) |
| Pneumonia | Two-task model (same run) | Validation and internal test (RSNA) | Ready for internal results. External: Not measured |
| DR | Model core only (`ml/train/dr_model.py`). Not trained | None | Waiting: DDR download, reader and training ([ADR-30](../adr/0030-dr-training-data-ddr.md), proposed) |

**Decision (14 Dec 2026, Chelsea, Kweku and Michael):** the two-task model is the chest X-ray model frozen for G4 (`E2-05`).

- Its TB results on Montgomery and India DA/DB do not exist yet. Each locked set is scored once for this frozen candidate, with the date recorded (ML-DATA-04, `E11-01`).
- The external figures in 5.1 belong to the previous single-task model. The report keeps them as the earlier result and does not present them as the frozen model's.

If DR is not trained by G4, the report says so and explains why. It does not drop the condition silently.

## 1. Summary

Write last. One paragraph per condition: what was built, the headline result with its CI and the set it was measured on, and the biggest limit.

## 2. Intended use and claims

- Research prototype for trained health workers. Screening support only (TRD 3.2, 3.3).
- Adults 15 and over for chest X-rays. Not for children.
- The three zones and the fail-safe rules (TRD 7.2): worst condition zone wins; uncertainty moves toward refer or retake; symptoms never lower a zone.
- State: Ready (TRD text).

## 3. Data

### 3.1 Datasets and roles

One table: dataset, condition, role (train, validate, internal test, locked external test, robustness), size, source country, licence status.

- Sources: TRD Appendix A, [licence register](../../ml/manifests/licence-register.md), data cards in `ml/manifests/*/`.
- RSNA: [data card](../../ml/manifests/rsna_v1/DATA_CARD.md). 28,671 images kept of 30,000, split by patient 70/15/15, version hash `174fd584284d944e`. Terms checked by Micheal (28 Nov 2026).
- DDR and IDRiD: rows confirmed by Micheal (7 Dec 2026). IDRiD access (free account or subscription) is still to be settled by signing in.
- **Say plainly which rows are still "Not checked".** Montgomery and India DA/DB are among them, even though they carry the TB external results.
- State: Ready for TB and pneumonia; Waiting for DR.

### 3.2 Splits and leakage checks

- Splits by patient, fixed seed, committed manifests (ML-DATA-02): `shenzhen_v2`, `rsna_v1`.
- Exact and near-duplicate removal with dHash; source overlap checks (ML-DATA-03).
- Exceptions, each with its ADR:
  - TBX11K has no patient IDs or ages (ADR-23).
  - India DA/DB have no ages, so they are scored locally only (ADR-24).
  - DR sources (ADR-26, ADR-30). If DDR has no patient IDs, training waits for a team-approved ML-DATA-02 exception.
- Exclusions: the Kermany paediatric set (ML-DATA-05).
- State: Ready for TB and pneumonia.

### 3.3 Missing information

No age or sex for India DA/DB or the DR sources, and no Ghanaian images at all. Say what this means for the claims.

## 4. Methods

### 4.1 Preprocessing

- Chest X-ray `cxr-pre-2`: stretch to 320 by 320, not pad. Image shape predicted TB in Shenzhen (ADR-16).
- Retinal `dr-pre-1`: crop the black border, pad to a square, resize to 384 (ADR-26).
- The same preprocessing runs in Python and the browser (TRD 9.3). Parity test: `E5-03`, Not measured.

### 4.2 Models

- Backbone bake-off: MobileNetV3-Large against EfficientNet-Lite0, judged on validation AUROC, then int8 drop, then size (ADR-15). EfficientNet-Lite0 won (ADR-18).
- Chest X-ray, M2: TB output only (ADR-14).
- Chest X-ray, two-task: one backbone, a TB row and a pneumonia row, masked loss so each image trains only the task it has labels for ([ADR-4](../adr/0004-multi-task-chest-xray.md), `E2-03`). Starts from the shipped TB weights.
- DR: rank-consistent ordinal head (CORAL, Cao et al. 2020) with 4 step logits. Referable score = P(grade 2 or higher). Two choices go beyond the paper: ordered biases by construction, and starting from the training grade mix (`ml/train/dr_model.py`, `E3-02`).
- Heatmap from the class activation map, no gradients needed (ADR-9).

### 4.3 Training

- Recipe: ImageNet start, 3-epoch head warm-up, then full fine-tuning for up to 40 epochs. Early stopping after 8 epochs with no better validation AUROC. Batch 32. Label smoothing (TRD 9.4). Code: `ml/train/train.py`, `ml/train/train_multitask.py`.
- Three seeds per final configuration, median seed frozen, never the best:
  - TB single-task: validation AUROC 0.917, 0.922 and 0.927; seed 1 frozen (ADR-18).
  - Two-task: TB 0.9188 (sd 0.0182), pneumonia 0.8808 (sd 0.0046), mean of three seeds; seed 2 is the median seed and the model to freeze.
- **ADR-4 check:** two-task against separate models on validation. TB -0.0032, pneumonia +0.0004. Both within 0.02, so one model. TB validation has only 94 images, so the 0.02 test is below the precision of its interval: report it as inconclusive at that precision.
- Compute on Modal (ADR-13). Give the GPU hours used, from the shared GPU log.
- **Negative result:** adding TBX11K lowered Montgomery AUROC from 0.887 to 0.734, so it is not used for training (ADR-23).

### 4.4 Calibration and thresholds

- Temperature scaling on validation only (ML-CALIB-01). Two thresholds per condition, chosen on validation (ADR-8).
- Shipped single-task model: interim `v0` (ADR-20), then `v1-calibrated`: screen-out 0.088844, refer 0.901772, raw scale (ADR-27). Temperature 1.34 recorded, not displayed.
- Two-task model: ADR-31 (`E6-01`, PR #159). 95/95 cuts per condition, chosen on validation only. Kept by Kweku (10 Dec 2026) and Chelsea (14 Dec 2026). TB temperature 1.3119, pneumonia 1.0975.
- Signed thresholds file (ML-CALIB-03): Waiting on `E2-05`.

### 4.5 Quantization and export

- Single-task: static int8 with calibration images from the train split (ADR-5, ADR-17). It failed the drop rule, so the app ships fp32 at 12.8 MB (ADR-18).
- Two-task: ONNX export with per-task int8 drop checks (`E5-02`, PR #165, open). State: Waiting.

### 4.6 Phone-photo simulation

The simulation library has 7 effects and input checks (`ml/train/photo_sim.py`, `E7-01`). Retraining with it and the ablation (`E7-02`) are not done.

### 4.7 Evaluation protocol

- Locked external sets, each scored once per frozen candidate, with the date recorded (ML-DATA-04).
- Percentile bootstrap, 1,000 resamples, for AUROC CIs (ML-EVAL-02, `bootstrap_ci` in `ml/train/metrics.py`). Wilson intervals for counts.
- DeLong for AUROC comparisons: say where it was used, or that it was not.
- PPV and NPV at 1, 5 and 10% prevalence (ML-EVAL-01).
- Two-task evaluator: `evaluate_multitask` in `ml/train/evaluate.py` (`E11-01`, PR #158).

## 5. Results

Main sources: the [TB model card](../model-cards/cxr-tb-m2-slice.md) for the shipped model, and [ml/train/README.md](../../ml/train/README.md) for the India score and the two-task runs.

### 5.1 TB, shipped single-task model: internal and external

| Set | AUROC (95% CI) | Threshold | Sensitivity (95% CI) | Specificity (95% CI) |
|-----|----------------|-----------|----------------------|----------------------|
| Shenzhen validation (94) | 0.922 (0.862 to 0.970) | `v0` | 0.918 (0.808 to 0.968) | 0.800 (0.662 to 0.891) |
| Montgomery (127) | 0.887 (0.830 to 0.938) | `v0` | **0.702 (0.573 to 0.805)** | 0.900 (0.808 to 0.951) |
| India DA (156) | 0.846 (0.780 to 0.906) | `v1` refer cut | **0.705 (0.596 to 0.795)** | 0.885 (0.795 to 0.938) |
| India DB (114) | 0.908 (0.851 to 0.957) | `v1` refer cut | **0.778 (0.637 to 0.875)** | 0.870 (0.770 to 0.930) |

- Key message: the ranking held up across sites, but sensitivity at the referral point is below the 85% floor on every external set.
- Separate result, not the TRD 3.4 metric: no TB film reached Low risk in the two India samples (0 of 78, 0 of 45). The TB films below the refer cut landed in Unsure. The samples are small, so this does not show it holds elsewhere.
- Also include the AUPRC, the Unsure share (43% to 57%) and the PPV and NPV tables from the card.
- State: Ready.

### 5.2 Two-task model: internal results

Internal test, seed 2, scored once (PR #158). Not external validation.

| Task | Set | n (positives) | AUROC (95% CI) |
|------|-----|---------------|----------------|
| TB | Shenzhen held-out | 93 (47) | 0.9847 (0.9604 to 0.9991) |
| Pneumonia | RSNA test | 4,300 (1,016) | 0.8744 (0.8627 to 0.8859) |

- TB has 93 images, so do not read 0.9847 as a precise number.
- Border-masked AUROC: TB 0.9713, pneumonia 0.8746.
- **Shape shortcut is back in the two-task TB score:** aspect ratio alone gives AUROC 0.697, with within-class correlations of -0.21 to -0.43 (PR #157). Report it next to the single-task result (0.51 and 0.50 on India).
- State: Ready.

### 5.3 Calibration

- Single-task: ECE 0.099 (95% CI 0.075 to 0.181). Misses the 0.05 target; the point estimate is inside the 0.10 floor, the interval is not.
- Two-task (ADR-31, proposed): TB ECE 0.1394 (0.1034 to 0.2145), worse than the raw 0.1087 and above the floor. Pneumonia 0.0322 (0.0239 to 0.0425), meets the target.
- Unsure share on validation: TB 35.1%, pneumonia 42.9%.
- Add the reliability plots. Selective-prediction curve: Not measured.
- State: Ready for single-task. Two-task: decided; waiting for PR #159 to merge.

### 5.4 Robustness

- Single-task int8 drop: 0.040 and 0.052 on India, failing the 0.015 target and the 0.03 floor.
- Two-task int8: Waiting on PR #165.
- Phone photos: Not measured (`E1-05`, `E7-02`). CheXphoto: Not measured; licence not checked.

### 5.5 Subgroups and failures

- Single-task subgroups by sex, age band, TB type, film orientation and film shape, from the card.
- Women have more false alarms on Shenzhen held-out. On Montgomery, landscape films score AUROC 0.80 against 0.92 for portrait.
- Shortcut checks: border masking barely changes AUROC; film shape (single-task) gives AUROC 0.51 and 0.50 on India.
- Worst-20 review: heatmap and border review done (PR #84). No clinical review: no radiologist was available.
- Two-task subgroups: Not measured unless done before G4.
- `E6-03` (full subgroup analysis) is 5th on the cut list. Say what is missing if it is cut.

### 5.6 Pneumonia: external

Not measured. VinDr-CXR and BRAX need PhysioNet credentialing, CITI training and a data use agreement, and none was requested in time. The TRD 3.4 pneumonia target (external AUROC 0.85, floor 0.75) cannot be claimed. Say this plainly, and do not present the RSNA internal test as external.

### 5.7 DR

- Built: the data pipeline for APTOS and EyePACS (`E3-01`), the DR model core and its tests (`E3-02`), the DDR proposal (ADR-30).
- Blocked: the APTOS and EyePACS terms were never read; DDR training needs the download, a reader and, if there are no patient IDs, a team-approved exception.
- If trained before G4: referable-DR AUROC with CI, sensitivity at 80% or higher specificity, and quadratic weighted kappa on validation, then one IDRiD external run.
- State: Waiting.

## 6. Targets against results (TRD 3.4)

| Metric | Target | Floor | Result | Verdict |
|--------|--------|-------|--------|---------|
| TB external AUROC | 0.90 | 0.80 | Single-task: Montgomery 0.887, DA 0.846, DB 0.908. Two-task: not scored | Floor met on all; target met on DB only |
| TB sensitivity (specificity 70% or more) | 90% | 85% | Montgomery 0.702 (`v0`); DA 0.705, DB 0.778 (`v1` refer cut) | Missed on every external set |
| Pneumonia external AUROC | 0.85 | 0.75 | Not measured (internal RSNA test 0.874) | Not measured |
| DR referable sensitivity | 85% | 80% | Not measured | Waiting |
| DR external AUROC | 0.93 | 0.85 | Not measured | Waiting |
| AUROC drop on phone photos | 0.05 | 0.10 | Not measured | Not measured |
| AUROC drop int8 vs fp32 | 0.015 | 0.03 | Single-task 0.040, 0.052 (India). Two-task: Waiting | Missed; ships fp32 |
| ECE after calibration | 0.05 | 0.10 | Single-task TB 0.099. Two-task TB 0.139, pneumonia 0.032 | TB missed (two-task above the floor); pneumonia met |

Every "Missed" needs a recorded decision and a fix plan (ml-experiment-protocol, Targets). Link the ADR or issue for each.

## 7. Limits

- No Ghanaian images. Every external set comes from another country.
- No external pneumonia result.
- Small external TB sets with wide intervals (ML-EVAL-06).
- Thresholds do not transfer between sites (Montgomery, India).
- High Unsure share, so more referrals and retakes.
- The two-task TB score follows image shape (aspect AUROC 0.697).
- Not measured on the phone: latency, parity and int8 on the device (`E5-01` PR #166, `E5-03`).
- No clinical review of the errors.
- Licences not fully checked (`E1-01`).
- One seed scored on the external sets.

## 8. Reproducibility

- For each model: run ID, training code commit (TB single-task: `524933123889f2a149d188e49d060abbf75983d4`), config, seed, data manifest hash, metrics file.
- Two-task: run `efficientnet_lite0_multitask_seed2_20261208T012008Z`, fp32 ONNX SHA-256 `6fd94291e26d98189b9d83568889dc4ffd505fc0411db9b622a51a07ba3fe8c1`. The three runs recorded the earlier dataset hash `4ca0cd37b46e7fdd`; the formula changed later, and ADR-4 records both.
- How to rerun: the commands in `ml/train/README.md` and the Modal entries, with the expected AUROC within 0.01 (TRD 13.2).
- Model and threshold hashes from the signed manifest: Waiting on `E2-05`.
- Locked-set log: each set, its date and the candidate it was scored for.
- Datasets are not redistributed. Say how a reader gets each one.

## 9. Future work

Local validation in Ghana (`E15-02`); external pneumonia validation once credentialed access exists; fixing the two-task shape shortcut; photo-robust retraining (`E7-02`); int8 that passes the drop rule; DR training and external tests on IDRiD, Messidor-2 and mBRSET; a clinical review of the errors.

## Appendix

- A. Model cards (one per frozen model). The two-task card does not exist yet (`E11-03`).
- B. ADR list used in this report: ADR-4, 5, 8, 9, 13 to 18, 20, 23, 24, 26, 27, 30 (DR data), 31 (proposed). Two ADRs on main share the number 30 (DR data and AI key points); cite by file name until one is renumbered.
- C. Full subgroup tables.
- D. Run log.

## Order of work (suggested)

1. Sections 2, 3 and 4, and results 5.1, 5.2, 5.4 and 5.6. The evidence exists.
2. The two-task external TB score (`E11-01`) and the freeze (`E2-05`), then 5.1 for the frozen model, 5.3 and section 8.
3. Section 5.7 once DR is trained or declared not delivered.
4. Sections 6, 7 and 1 last.
