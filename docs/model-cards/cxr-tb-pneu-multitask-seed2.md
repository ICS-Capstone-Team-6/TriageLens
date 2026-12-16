# Model card: cxr-tb-pneu, two-task (run efficientnet_lite0_multitask_seed2_20261208T012008Z)

- **Model:** `cxr-tb-pneu`: one chest X-ray model with a TB output and a pneumonia output (ADR-4, `E2-03`)
- **Version:** no semantic version yet. Run ID `efficientnet_lite0_multitask_seed2_20261208T012008Z`. The version is set when the model is frozen and signed (`E2-05`).
- **Status:** Candidate. The team chose it as the chest X-ray model to freeze for G4 (14 Dec 2026). Not frozen or signed yet. **Deployed:** the production app has run this model (fp32) with the `v2-multitask` thresholds since [PR #172](https://github.com/ICS-Capstone-Team-6/TriageLens/pull/172) merged on 14 Dec 2026 (`E8-05`). The TB-only model ([cxr-tb-m2-slice.md](cxr-tb-m2-slice.md)) was the earlier deployment. Deployment is not the freeze: this model is still not frozen or signed (`E2-05`), and its external TB results were scored on 16 Dec 2026 (`E11-01`).
- **Owner:** Chelsea (ML lead). Training and export: Michael (`E2-03`, `E5-02`).
- **Date frozen:** Not frozen yet.

**Card status: draft, 15 Dec 2026.** Three parts are still open and are marked in the text:

- External TB results (`E11-01`): Montgomery, India DA and DB scored once each, 16 Dec 2026.
- Freeze and signature (`E2-05`): the deployed thresholds file records the model SHA-256 but has no signature yet.
- Device measurements: model-only inference is measured on one phone; the reference phone, end-to-end and peak app memory are pending (`E5-01`).

The calibration and thresholds come from [PR #159](https://github.com/ICS-Capstone-Team-6/TriageLens/pull/159) and [ADR-31](../adr/0031-multitask-thresholds-v1.md), merged 14 Dec 2026. The export and int8 results come from [PR #165](https://github.com/ICS-Capstone-Team-6/TriageLens/pull/165), merged 14 Dec 2026 ([ml/export/README.md](../../ml/export/README.md), "Two-task model").

The earlier TB-only model has its own card: [cxr-tb-m2-slice.md](cxr-tb-m2-slice.md).

## Intended use

Same as [docs/safety/intended-use.md](../safety/intended-use.md) (TRD 3.3). A research prototype for trained health workers. For a chest X-ray of a person aged 15 or over, it suggests one screening zone per condition (Refer now, Unsure, Low risk) for TB and for pneumonia. The case zone is the worst of the two (TRD 7.2). It does not diagnose, does not replace a TB confirmation test, a clinician or a radiologist, and must not be used for emergencies or as the only basis for a decision.

Not for children's X-rays. Not validated on any Ghanaian images. Pneumonia has no external validation (see Limits).

## Data

Each film trains only the condition its source labels, through a masked loss: Shenzhen carries TB, RSNA carries pneumonia ([ml/train/README.md](../../ml/train/README.md), "Multi-task TB and pneumonia").

| Split | Datasets | Images | Patients | Manifest file and hash |
|-------|----------|--------|----------|------------------------|
| Train | Shenzhen v2 (TB); RSNA v1 (pneumonia) | 431; 20,070 | Split by patient in both | [shenzhen_v2](../../ml/manifests/shenzhen_v2/DATA_CARD.md) `0445b087fed038c4`; [rsna_v1](../../ml/manifests/rsna_v1/DATA_CARD.md) `174fd584284d944e`. Combined training data hash `4ca0cd37b46e7fdd` (see note) |
| Validation | Shenzhen v2 validation (TB); RSNA v1 validation (pneumonia) | 94 (49 TB); 4,301 (1,017 pneumonia) | Split by patient | Same manifests |
| Internal test | Shenzhen v2 held-out validation (TB); RSNA v1 test (pneumonia) | 93 (47 TB); 4,300 (1,016 pneumonia) | Split by patient | Same manifests. Each scored once for this run (9 Dec 2026) |
| External test (locked) | TB: Montgomery, India DA, India DB. Pneumonia: none | 127, 156, 114 | | Each scored once, 16 Dec 2026 (`E11-01`). The pneumonia external sets (VinDr-CXR, BRAX) were never obtained |
| Phone-photo test | None | | | Not measured |

- **Data hash note:** the three runs recorded `4ca0cd37b46e7fdd`. The hash formula later started to include the source-to-task mapping, so rebuilding the same combined data gives a different value. ADR-4 records both.
- **RSNA:** adults only. 932 films under age 15 were removed, as well as 316 with no label, 76 that overlap TBX11K, 4 with conflicting labels and 1 exact duplicate. The pneumonia label is the adjudicated "lung opacity" label (Shih et al. 2019), a radiologist reading with no clinical confirmation. Images come from the NIH Chest X-ray dataset (United States).
- **Shenzhen:** the 15% split named `test` is a second held-out validation set, locked like a test set (Shenzhen v2 data card).
- **Excluded:**
  - The Kermany paediatric set (ML-DATA-05).
  - TBX11K: adding it to TB training lowered Montgomery AUROC (ADR-23).
- **Licences:** Shenzhen and RSNA rows are checked in the [licence register](../../ml/manifests/licence-register.md). Montgomery and India DA/DB are still "Not checked".

## Metrics (95% confidence intervals)

AUROC intervals: percentile bootstrap, 1,000 resamples (ML-EVAL-02). Count intervals: Wilson. Weak results are listed next to strong ones (Team Rules 7).

### Validation (used to choose the run and the cuts)

| Task | Three seeds, mean (sd) | Seed 2 | Separate single-task model | Three-seed mean minus single-task baseline |
|------|------------------------|--------|----------------------------|------------|
| TB (94 films) | 0.9188 (0.0182) | 0.927 | 0.922 (sd 0.005) | -0.0032 |
| Pneumonia (4,301 films) | 0.8808 (0.0046) | 0.876 | 0.8804 | +0.0004 |

Both tasks are within the ADR-4 tolerance of 0.02, so one two-task model is kept. With only 94 TB validation films, a 0.02 difference is below what this set can resolve, so the TB comparison is inconclusive at that precision. Seed 2 is the median seed by mean validation AUROC (0.9013), not the best seed.

### Internal test (one-shot, 9 Dec 2026)

AUROC is threshold-free. Source: [ml/train/README.md](../../ml/train/README.md), "Internal test".

| Test set | AUROC (95% CI) | AUPRC | Notes |
|----------|----------------|-------|-------|
| TB, Shenzhen held-out (93, 47 TB) | 0.9847 (0.9604 to 0.9991) | Not measured | Same hospital as training. Small set: do not read 0.985 as a precise number |
| Pneumonia, RSNA test (4,300, 1,016 pneumonia) | 0.8744 (0.8627 to 0.8859) | Not measured | Same source as training. Internal, not external |
| TB external, Montgomery (127, 57 TB) | 0.9168 (0.8627 to 0.9645) | Not measured | Scored once, 16 Dec 2026. See "External test" |
| TB external, India DA (156, 78 TB) | 0.9009 (0.8466 to 0.9465) | Not measured | Scored once, 16 Dec 2026 |
| TB external, India DB (114, 45 TB) | 0.9272 (0.8758 to 0.9671) | Not measured | Scored once, 16 Dec 2026 |
| Pneumonia, external | Not measured | | No external set obtained |
| Phone photos | Not measured | | |
| On-device int8 | Not measured | | The app runs fp32 |

**At the ADR-31 cuts** (95/95, chosen on validation only, applied once to the saved internal-test predictions; counts from [PR #159](https://github.com/ICS-Capstone-Team-6/TriageLens/pull/159) (merged), recomputable with `zone_report.py`):

| Task | Zones, positives (Low, Unsure, Refer) | Zones, normals (Low, Unsure, Refer) | Not Low risk sensitivity | Refer-cut sensitivity | Specificity below refer | Normals in Low risk | Unsure share |
|------|---------------------------------------|-------------------------------------|--------------------------|-----------------------|-------------------------|---------------------|--------------|
| TB | 0, 11, 36 | 24, 22, 0 | 47/47 = 1.000 (0.924 to 1.000) | 36/47 = 0.766 (0.628 to 0.864) | 46/46 = 1.000 (0.923 to 1.000) | 24/46 = 0.522 | 35.5% |
| Pneumonia | 52, 514, 450 | 1,720, 1,403, 161 | 964/1,016 = 0.949 (0.933 to 0.961) | 450/1,016 = 0.443 (0.413 to 0.474) | 3,123/3,284 = 0.951 (0.943 to 0.958) | 1,720/3,284 = 0.524 | 44.6% |

- **Pneumonia screen-out on the internal test is 94.9%**, just below the 95% rule it met on validation (95.1%). 52 pneumonia films were in Low risk.
- **TB:** no TB film was in Low risk on this small, same-hospital set. This does not show the same will hold on other sites.
- **Pneumonia at the refer cut** catches 44.3% of pneumonia films. Most of the rest land in Unsure, not Low risk.

**Against TRD 3.4** (no target is claimed as met: every external AUROC interval reaches below 0.90, and the sensitivity target is not shown):

| Metric | Target | Floor | Result |
|--------|--------|-------|--------|
| TB external AUROC | 0.90 | 0.80 | Montgomery 0.917, India DA 0.901, India DB 0.927. Every interval reaches below 0.90 |
| TB sensitivity (specificity at least 70%) | 90% | 85% | External: 93.0% to 100% sensitivity, but only 32% to 64% specificity at the pre-fixed 90% cut, so not shown. Internal, at the refer cut: 76.6% (specificity 100%) |
| Pneumonia external AUROC | 0.85 | 0.75 | Not measured. Internal 0.874 |
| int8 AUROC drop | 0.015 | 0.03 | TB 0.035: fails. Pneumonia 0.008: passes. See Robustness |
| ECE after calibration | 0.05 | 0.10 | TB 0.139: fails the floor. Pneumonia 0.032: meets the target. See Calibration |

### External test (one-shot, 16 Dec 2026)

Montgomery County set (US, 127 films, 57 TB, dataset hash `6faf25d05645dcb0`), scored once (ML-DATA-04). The scored file is the shipped `fp32.onnx` (SHA-256 as in the Version table) in ONNX Runtime on a CPU, not the PyTorch checkpoint. Before the locked set was read, the same code reproduced the recorded validation result (AUROC 0.927 and all six zone counts). Cuts are the deployed `v2-multitask` cuts and a 90% sensitivity cut, both fixed on validation.

| Measure | Result (95% CI) |
|---|---|
| AUROC | 0.9168 (0.8627 to 0.9645) |
| Zones, TB films (Low, Unsure, Refer) | 3, 19, 35 |
| Zones, normal films (Low, Unsure, Refer) | 28, 41, 1 |
| Not Low risk sensitivity | 54/57 = 0.947 (0.856 to 0.982) |
| Specificity below refer | 69/70 = 0.986 (0.923 to 0.997) |
| Unsure share | 47.2% |
| At the 90% validation cut | sensitivity 0.930 (0.833 to 0.972), specificity 0.643 (0.526 to 0.745) |
| Border-masked AUROC | 0.894 |

- The AUROC point estimate is above the 0.90 target, but the interval reaches below it. It is above the 0.80 floor.
- The TRD 3.4 sensitivity target asks for specificity of at least 70%. At the pre-fixed cut specificity is 64.3%, so this is not shown. No cut was moved after seeing the result.
- **Not an untouched set for this model family:** Montgomery results had already informed the choice to leave TBX11K out of training (ADR-23).
- The licence register still lists Montgomery as "Not checked".
- The lock and results are on the Modal volume `triagelens-runs`, under `eval_multitask/<run ID>/`.

#### India DA and DB (16 Dec 2026)

Same model file, cuts and method as Montgomery. The locks and results are on the Modal volume with Montgomery's. Scored on a team machine; images and predictions were not uploaded ([data card](../../ml/manifests/india_tb_v1/DATA_CARD.md)).

| Measure (95% CI) | DA (156, 78 TB) | DB (114, 45 TB) |
|---|---|---|
| Dataset version hash | `f88389fc343acd0b` | `08001611a9957f92` (see below) |
| AUROC | 0.901 (0.847 to 0.947) | 0.927 (0.876 to 0.967) |
| TB films (Low, Unsure, Refer) | 0, 13, 65 | 0, 9, 36 |
| Normal films (Low, Unsure, Refer) | 9, 59, 10 | 16, 45, 8 |
| Not Low risk sensitivity | 1.000 (0.953 to 1.000) | 1.000 (0.921 to 1.000) |
| Specificity below refer | 0.872 (0.780 to 0.929) | 0.884 (0.788 to 0.940) |
| Unsure share | 46.2% | 47.4% |
| At the 90% validation cut: sensitivity, specificity | 0.974, 0.321 | 1.000, 0.362 |
| Border-masked AUROC | 0.897 | 0.918 |

- DA matches the data card exactly. DB was rebuilt from source files that are identical to the card's (all 114 SHA-256, labels, sizes and image fingerprints match), but the converted PNG bytes differ, so the hash differs from `ba67e200edb7bc51`. The conversion rule is unchanged; byte-equal pixels could not be checked against the original PNGs.

### PPV and NPV at assumed prevalence (ML-EVAL-01)

From the internal-test zone counts above. "Low risk NPV" is the share of Low risk results without the condition. "Refer PPV" is the share of Refer results with it. Ranges combine the Wilson bounds of the two rates, so they are wide where the counts are small.

| Task | Prevalence | Low risk NPV [range] | Missed per 1,000 Low risk results [range] | Refer PPV [range] |
|------|------------|----------------------|-------------------------------------------|-------------------|
| TB | 1% | 1.000 [0.9988 to 1.000] | 0 [0 to 1.2] | 1.000 [0.076 to 1.000] |
| | 5% | 1.000 [0.9940 to 1.000] | 0 [0 to 6.0] | 1.000 [0.300 to 1.000] |
| | 10% | 1.000 [0.9874 to 1.000] | 0 [0 to 12.6] | 1.000 [0.475 to 1.000] |
| Pneumonia | 1% | 0.9990 [0.9988 to 0.9992] | 1.0 [0.8 to 1.2] | 0.084 [0.068 to 0.102] |
| | 5% | 0.9949 [0.9936 to 0.9959] | 5.1 [4.1 to 6.4] | 0.322 [0.276 to 0.372] |
| | 10% | 0.9893 [0.9865 to 0.9915] | 10.7 [8.5 to 13.5] | 0.501 [0.446 to 0.555] |

The TB point estimates of 1.000 only mean no TB film was in Low risk and no normal film was in Refer on 93 films. The ranges are the honest reading. At 1% prevalence, fewer than 1 in 10 pneumonia Refer results would have pneumonia.

## Calibration

From [PR #159](https://github.com/ICS-Capstone-Team-6/TriageLens/pull/159) and [ADR-31](../adr/0031-multitask-thresholds-v1.md), both merged 14 Dec 2026. Fitted on the validation split only (ML-CALIB-01, ML-CALIB-02).

| Task | Temperature | Screen-out cut | Refer cut | ECE (10 bins), raw to calibrated | Unsure share (validation) |
|------|-------------|----------------|-----------|----------------------------------|---------------------------|
| TB | 1.3119 | 0.06057 | 0.624419 | 0.1087 to 0.1394 (95% CI 0.1034 to 0.2145) | 35.1% |
| Pneumonia | 1.0975 | 0.056074 | 0.477053 | 0.0347 to 0.0322 (95% CI 0.0239 to 0.0425) | 42.9% |

- **Thresholds version:** `v2-multitask`, file `apps/pwa/public/config/thresholds-multitask.json`, used by the production app since PR #172. The deployed cuts match the table above. The cuts are on the raw sigmoid scale the app uses. Temperatures are recorded but not displayed (ADR-27).
- **Rule:** 95/95. Screen-out keeps at least 95% of validation positives out of Low risk; refer keeps at least 95% of validation normals below it. Kept by Kweku (10 Dec 2026) and Chelsea (14 Dec 2026).
- **TB calibration is not claimed.** Calibrated ECE is worse than raw and above the 0.10 floor, on 94 films. Pneumonia meets the 0.05 target.
- In the deployed thresholds file, `model_sha256` is filled (the same SHA-256 as the Version table) and `signature` is still empty. The signature is added at the freeze (`E2-05`, ADR-11).
- Reliability plots: in the calibration run folder (`ml/runs/calibration/<run>/`), not committed. Selective-prediction curve: Not measured.

## Subgroups

Not measured for this model. RSNA has age and sex in private metadata, and Shenzhen has them in its readings, so sex and age-band results are possible. Montgomery and India would add source site from the `E11-01` scores. `E6-03` (subgroup analysis) is 5th on the cut list (Backlog 2.3). The TB-only card has the earlier subgroup results.

## Robustness

- **Phone photos (clean against simulated against real):** Not measured. The simulation library exists (`E7-01`); the photo set (`E1-05`) and the ablation (`E7-02`) are not done.
- **CheXphoto:** Not measured. Licence not checked.
- **int8 against fp32** (validation, [PR #165](https://github.com/ICS-Capstone-Team-6/TriageLens/pull/165), static int8, 300 train images for calibration):

| Format | Size | TB AUROC (drop, 95% CI) | Pneumonia AUROC (drop, 95% CI) | CPU latency, 1 thread |
|--------|------|-------------------------|--------------------------------|-----------------------|
| fp32 | 12.83 MB | 0.9270 | 0.8756 | 28.0 ms |
| int8 QDQ | 3.63 MB | 0.8923 (0.0347, 0.0004 to 0.0718) | 0.8675 (0.0081, 0.0040 to 0.0120) | 15.1 ms |
| int8 QOperator | 3.42 MB | Same as QDQ | Same as QDQ | 15.1 ms |

TB fails the 0.03 floor; pneumonia passes. One model has one precision, so the production app runs **fp32** (ADR-5, ADR-18; deployed with PR #172 on 14 Dec 2026). The CPU latency column is from a cloud CPU. ONNX against PyTorch parity: largest logit difference 1.4e-5 (TB) and 1.2e-5 (pneumonia) (PR #165 description; not in the merged README).

**On a phone** (11 Dec 2026, [PR #166](https://github.com/ICS-Capstone-Team-6/TriageLens/pull/166), [benchmark](../benchmarks/2026-12-11-samsung-galaxy-a16-fp32.md)): fp32 model-only inference on a Samsung Galaxy A16 (Android 16, Chrome, one thread) took **p95 295.6 ms**, against the 2.5 s budget (TRD 8). This was the phone available, not the designated low-end reference phone (D2).

- **Border masking (internal test):** TB AUROC 0.9713 (drop 0.0134), pneumonia 0.8746 (no change). The film border is not driving the score.

## Limits and known failure modes

- **No external pneumonia result.** VinDr-CXR and BRAX need PhysioNet credentialing, CITI training and a data use agreement, and none was requested in time. Every pneumonia number here comes from the same source as training.
- **The cuts do not transfer well to India.** No TB film was in Low risk (78 and 45 TB films), but only 9 of 78 and 16 of 69 normal films reached Low risk, and 46% to 47% of films were Unsure. The earlier TB-only model showed the same pattern ([cxr-tb-m2-slice.md](cxr-tb-m2-slice.md)).
- **Shape shortcut in the TB score.** Aspect ratio alone predicts TB with AUROC 0.697 on validation (within-class correlations -0.21 to -0.43) and 0.716 on the internal test (-0.090 normal, -0.123 TB). The TB-only model had removed this (ADR-16, 0.51 and 0.50 on India). Every RSNA film is square, so the pneumonia shape check is undefined.
- **High Unsure share:** 35.5% TB and 44.6% pneumonia on the internal test. This means more retakes and referrals. Usability round 1 monitors it (ADR-31).
- **Pneumonia screen-out on the internal test (94.9%)** is just below the 95% rule set on validation.
- **TB calibration fails** (ECE 0.139). Probabilities are not shown to health workers.
- **Small TB sets:** 94 validation and 93 internal-test films, from one hospital in China.
- **Labels:** TB labels come from Shenzhen readings; pneumonia labels are radiologist opacity readings with no clinical confirmation.
- **No Ghanaian images** in any split.
- **Worst-20 failure review (ML-EVAL-04):** Not done for this model. No clinical review: no radiologist available.
- **Device measurements are partial.** Model-only inference is measured on a Samsung Galaxy A16 (p95 295.6 ms, see Robustness). Still pending: the designated reference phone, capture to result, quality gate, peak app memory (`E5-01`), and parity in ONNX Runtime Web near the cuts (`E5-03`).
- **Training note:** `train.py` logs a harmless `lr_scheduler.step()` warning at the start of full fine-tuning, so the first schedule value is skipped. The recipe was not changed during the freeze.

## Version and hash

| Item | Value |
|------|-------|
| File | `fp32.onnx` from the two-task export ([PR #165](https://github.com/ICS-Capstone-Team-6/TriageLens/pull/165)). Outputs `tb_logit`, `pneumonia_logit`, `features` |
| SHA-256 | `6fd94291e26d98189b9d83568889dc4ffd505fc0411db9b622a51a07ba3fe8c1` (ONNX, from the PR #165 description; confirm from a single-file `fp32.onnx` download at the freeze, as `ml/export/README.md` advises). Checkpoint `cb581468c65b58cc76608a824b0386cb917db36f371f6db9abedc0b3a89c699d` |
| Size (MB) | 12.83 (fp32). int8 is 3.4 to 3.6 MB and is not selected |
| Input shape and normalization | [1, 3, 320, 320] float32, `cxr-pre-2`: stretched to 320 by 320, not padded (ADR-16) |
| Thresholds version | `v2-multitask` (ADR-31, PR #159, merged 14 Dec 2026) |
| Minimum app version | The app build that includes `E8-05` ([PR #172](https://github.com/ICS-Capstone-Team-6/TriageLens/pull/172), merged 14 Dec 2026) |
| Signature (ECDSA P-256) | Not signed yet (`E2-05`, ADR-11) |
| Training code commit | `31e7fc02db3cff8f6cba535d856e9201b615f3f1` (from the run config, as recorded by the export) |
| Data manifest hash | Combined `4ca0cd37b46e7fdd` (old formula); Shenzhen v2 `0445b087fed038c4`; RSNA v1 `174fd584284d944e` |
| Seeds | Seed 2 of 3, the median by mean validation AUROC (runs `..._seed1_20261208T001519Z`, `..._seed2_20261208T012008Z`, `..._seed3_20261208T012013Z`) |
| Backbone and recipe | EfficientNet-Lite0, masked two-task loss, checkpoint chosen on the mean of the two validation AUROCs (`ml/train/train_multitask.py`). Starting weights: **to confirm from the run's `config.json`** (`--init-from` the frozen TB-only checkpoint is optional; the repo does not record which start these runs used) |

### Locked sets used by this run

| Set | Date | Use |
|-----|------|-----|
| Shenzhen held-out validation | 9 Dec 2026 | One-shot internal TB score |
| RSNA v1 test | 9 Dec 2026 | One-shot internal pneumonia score; ADR-31 zone counts from the same saved predictions |
| Montgomery | 16 Dec 2026 | One-shot external TB score |
| India DA, India DB | 16 Dec 2026 | One-shot external TB score |
