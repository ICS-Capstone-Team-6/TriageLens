# TriageLens: ML methods and results

Story `E14-01`. Owner: Chelsea. Support: Kweku. Due: G4, Fri 18 Dec 2026.

**Status: draft, 14 Dec 2026.** The methods, data, earlier TB results and the two-task internal results are written. The calibration ([PR #159](https://github.com/ICS-Capstone-Team-6/TriageLens/pull/159)), the export ([PR #165](https://github.com/ICS-Capstone-Team-6/TriageLens/pull/165)) and the two-task rollout ([PR #172](https://github.com/ICS-Capstone-Team-6/TriageLens/pull/172), `E8-05`) merged on 14 Dec 2026. Items marked **To come** wait on work this week:

- the two-task model's external TB score (`E11-01`)
- the G4 freeze, version and signature (`E2-05`)
- the reference-phone and end-to-end device measurements (`E5-01`)
- the GPU hours and the run's starting weights

Every number names its data set and, where it applies, its threshold and 95% confidence interval (TRD 12.5). Weak results and failed attempts sit next to strong ones (Team Rules 7).

## 1. Summary

TriageLens runs a chest X-ray model on a phone, offline, to suggest a screening zone. **The production app now screens for TB and pneumonia** with the two-task FP32 model and `v2-multitask` thresholds, after PR #172 merged on 14 Dec 2026. The earlier deployment ran the TB-only model. The G4 freeze and signature are a separate status and are still to come (`E2-05`). A diabetic retinopathy (DR) model was planned but not trained. The app suggests; a clinician decides.

- **Chest X-ray model (candidate).** One EfficientNet-Lite0 network with two outputs, TB and pneumonia, chosen for the G4 freeze and deployed in the production app since 14 Dec 2026 (PR #172). The freeze and signature are still to come (`E2-05`). Full precision (fp32, 12.8 MB) is the deployed format, because 8-bit compression lost too much TB accuracy. On a Samsung Galaxy A16, model inference took 295.6 ms at p95, well inside the 2.5 s budget (model only, not the designated reference phone). On its own sources' held-back test images it scores AUROC 0.985 for TB (93 films, wide interval) and 0.874 for pneumonia (4,300 films). Neither is an external result.
- **TB on other sites.** The earlier TB-only model kept its ranking on three external sets (AUROC 0.846 to 0.908). But at the referral cut it found only 70% to 78% of TB films, below the 85% floor. The two-task model's external TB result is **To come**.
- **Pneumonia** has no external result. The external sets needed credentialed access that was not requested in time.
- **Calibration.** Pneumonia probabilities are well calibrated (ECE 0.032). TB probabilities are not (0.139). The app shows zones, not probabilities.
- **Biggest limits:** no Ghanaian images, no external pneumonia data, a returned image-shape shortcut in the two-task TB score, and many Unsure results (35% to 45%).

## 2. Intended use and claims

TriageLens is a research prototype for trained health workers at district clinics (TRD 3.2, 3.3). For a chest X-ray of a person aged 15 or over, it suggests one of three zones per condition: **Refer now**, **Unsure** (retake or refer) or **Low risk**. It does not diagnose. It does not replace a TB confirmation test, a clinician or a radiologist. It is not for emergencies, not for children's X-rays, and not the only basis for a decision.

The zone rules are fail-safe (TRD 7.2):

- The case zone is the worst condition zone.
- A failed image-quality check gives no zone, only a retake.
- Uncertainty moves toward refer or retake, never toward reassurance. A score exactly on the screen-out cut counts as Unsure.
- Symptoms can raise a zone, never lower it.

## 3. Data

### 3.1 Data sets and roles

| Data set | Condition | Role | Images used | Source | Licence status |
|----------|-----------|------|-------------|--------|----------------|
| Shenzhen (v2) | TB | Train, validate, held-out validation | 431 / 94 / 93 | China, one hospital | Checked |
| RSNA Pneumonia (v1) | Pneumonia | Train, validate, internal test | 20,070 / 4,301 / 4,300 | United States (NIH images) | Checked |
| Montgomery | TB | Locked external test | 127 | United States | **Not checked** |
| India DA, India DB | TB | Locked external test, scored only on the team's machine (ADR-24) | 156, 114 | India | **Not checked** |
| TBX11K | TB | Tried for training, then dropped (ADR-23) | | China | Not checked |
| DDR, IDRiD | DR | Proposed train and external test (ADR-30); not used | | China, India | DDR checked (7 Dec 2026); IDRiD licence read, access unverified |

Sources: TRD Appendix A, the [licence register](../../ml/manifests/licence-register.md) and the data cards ([Shenzhen v2](../../ml/manifests/shenzhen_v2/DATA_CARD.md), [RSNA v1](../../ml/manifests/rsna_v1/DATA_CARD.md)).

The licence rows for Montgomery and India DA/DB are still unchecked, although they carry the TB external results. This is a gap in `E1-01`. No data set is copied into the repository or shared (ML-DATA-07).

### 3.2 Splits and leakage checks

- **By patient.** Every split keeps all images of one patient together, with a fixed seed (591) and a committed manifest (ML-DATA-02).
- **Duplicates.** Exact copies are found by SHA-256 and near-copies by a 256-bit image hash (dHash, 12 bits or fewer apart). Near-copies share a split (ML-DATA-03).
- **Cross-source overlap.** RSNA was checked against Shenzhen, TBX11K, Montgomery and India: 76 RSNA films matched TBX11K and were removed.
- **Age.** RSNA films under 15 were removed (932). India DA/DB have no ages, so the age rule cannot be checked there (ADR-24).
- **Excluded:** the Kermany paediatric set (ML-DATA-05).
- **Shenzhen's 15% "test" split** is a second held-out validation set, locked like a test set (decision 21 Oct 2026).

### 3.3 Missing information

- No Ghanaian images in any split.
- No age or sex for India DA/DB.
- Pneumonia labels are radiologist readings of lung opacity, with no clinical confirmation. India labels are radiologist readings only (ADR-24).

## 4. Methods

### 4.1 Preprocessing

Chest X-rays are stretched to 320 by 320 pixels (`cxr-pre-2`, ADR-16). The TRD asked for padding instead. We changed it because in Shenzhen the image shape itself predicted TB: a model using only width, height and file size reached validation AUROC 0.801 (95% CI 0.706 to 0.885). TB films had been cropped narrower. Stretching removes the black bars that made shape visible. Every run also logs a **shape check**: AUROC from aspect ratio alone, and how the model's score follows aspect ratio inside each class.

The same preprocessing must run in Python and in the browser (TRD 9.3). The browser parity test (`E5-03`) is Not measured.

### 4.2 Models

- **Backbone.** MobileNetV3-Large and EfficientNet-Lite0 were compared, judged on validation AUROC, then 8-bit drop, then size (ADR-15). Over three seeds, validation AUROC was 0.912 (sd 0.008) and 0.924 (sd 0.014): a tie. EfficientNet-Lite0 lost about half as much accuracy in 8-bit form and was chosen (ADR-18).
- **TB-only model (earlier deployment; superseded in production on 14 Dec 2026).** One TB output and the feature map (ADR-14). Frozen run `efficientnet_lite0_seed1_20261021T114608Z`.
- **Two-task model (chosen for the G4 freeze; deployed in the production app since 14 Dec 2026 after PR #172 merged; freeze and signature still to come, `E2-05`).** One backbone with a TB row and a pneumonia row. Each film trains only the condition its source labels, through a masked loss (ADR-4, `E2-03`).
- **Heatmap.** A class activation map from the last feature map and the output weights, with no gradients (ADR-9).
- **DR model (built, not trained).** A rank-consistent ordinal head (CORAL, Cao et al. 2020) with 4 grade-step outputs. The referable score is P(grade 2 or higher). The head keeps step probabilities in order by construction, and can start from the training grade mix (`ml/train/dr_model.py`).

### 4.3 Training

- **Recipe.** ImageNet start, 3 epochs training the head only, then full fine-tuning for up to 40 epochs. Early stopping after 8 epochs with no better validation AUROC. Batch 32, label smoothing 0.05 (TRD 9.4). Code: `ml/train/train.py`, `ml/train/train_multitask.py`. The two-task run's starting weights (ImageNet or the frozen TB model) are **To come**.
- **Seeds.** Three seeds per final configuration. The **median** seed is frozen, never the best, so results are not overstated.
  - TB-only: validation AUROC 0.917, 0.922, 0.927. Seed 1 frozen.
  - Two-task: mean TB 0.9188 (sd 0.0182), pneumonia 0.8808 (sd 0.0046). Seed 2 frozen (mean of the two, 0.9013).
- **One model or two?** ADR-4 keeps the two-task model if neither task is more than 0.02 AUROC worse than a separate model. TB was 0.0032 lower than the TB-only model (0.922, sd 0.005) and pneumonia 0.0004 higher than a pneumonia-only model (0.8804). Both pass. With 94 TB validation films, a 0.02 difference is smaller than this set can resolve, so the TB comparison is inconclusive at that precision.
- **Compute.** Modal cloud GPUs (ADR-13). GPU hours used: **To come**, from the Modal usage page (budget assumption A3: about 80 hours).
- **A failed attempt: more TB data made things worse.** Adding TBX11K (8,400 films) to Shenzhen improved internal results but lowered Montgomery AUROC from 0.887 to 0.734 (paired difference -0.153, 95% CI -0.252 to -0.061), below the floor. The model appeared to learn each source's look. TBX11K is not used for training (ADR-23).

### 4.4 Calibration and thresholds

- Temperature scaling is fitted on validation only (ML-CALIB-01). Temperatures are recorded but probabilities are not shown to health workers. Zones use cuts on the raw score (ADR-27).
- Two cuts per condition are chosen on validation only (ADR-8), by the **95/95 rule**:
  - the screen-out cut keeps at least 95% of positives out of Low risk;
  - the refer cut keeps at least 95% of normal films below Refer.
- TB-only model: cuts `v1-calibrated`, screen-out 0.088844 and refer 0.901772 (ADR-27).
- Two-task model: cuts `v2-multitask`, accepted in [ADR-31](../adr/0031-multitask-thresholds-v1.md) and merged in PR #159 on 14 Dec 2026. TB 0.06057 and 0.624419; pneumonia 0.056074 and 0.477053. Kept at 95/95 by Kweku (10 Dec 2026) and Chelsea (14 Dec 2026).
- A signed thresholds file (ML-CALIB-03): **To come** at the freeze (`E2-05`).

### 4.5 Export and 8-bit compression

Models are exported to ONNX (opset 17) and tested as static 8-bit (int8) versions, calibrated on 300 training images (ADR-5, ADR-17). The rule is an AUROC drop of at most 0.015 (floor 0.03). Both models failed it for TB, so fp32 (12.8 MB) is the selected format, within the 15 MB budget: the earlier TB-only deployment ran fp32, and the production app now runs the two-task model in fp32 (ADR-5, ADR-18, PR #165, merged 14 Dec 2026). The two-task export matched PyTorch to within 1.4e-5 on the logits (PR #165 description).

### 4.6 Phone-photo simulation

Health workers may photograph an X-ray film on a light box instead of loading the digital file. A library simulates this with seven effects: uneven light, glare, moiré, tilt, crop, blur and JPEG compression (`ml/train/photo_sim.py`, `E7-01`). Retraining with it and the clean-against-photo comparison (`E7-02`) were not done.

### 4.7 Evaluation protocol

- **Locked sets.** External sets are never used for training, tuning, early stopping or thresholds. Each is scored once per frozen model, and the date is recorded (ML-DATA-04).
- **Intervals.** AUROC: percentile bootstrap with 1,000 resamples (`bootstrap_ci` in `ml/train/metrics.py`). Counts: Wilson intervals. The TBX11K comparison used a paired bootstrap. A DeLong test was not used.
- **Prevalence.** PPV and NPV are reported at assumed prevalence of 1, 5 and 10% (ML-EVAL-01).
- **Shortcut checks.** Image shape (section 4.1) and border masking: blank the film border and score again.

## 5. Results

Full tables are in the model cards: [TB-only](../model-cards/cxr-tb-m2-slice.md) and two-task (draft, [PR #174](https://github.com/ICS-Capstone-Team-6/TriageLens/pull/174)).

### 5.1 TB-only model: internal and external

| Set | AUROC (95% CI) | Threshold | Sensitivity (95% CI) | Specificity (95% CI) |
|-----|----------------|-----------|----------------------|----------------------|
| Shenzhen validation (94) | 0.922 (0.862 to 0.970) | `v0` | 0.918 (0.808 to 0.968) | 0.800 (0.662 to 0.891) |
| Montgomery, external (127) | 0.887 (0.830 to 0.938) | `v0` | **0.702 (0.573 to 0.805)** | 0.900 (0.808 to 0.951) |
| India DA, external (156) | 0.846 (0.780 to 0.906) | `v1` refer cut | **0.705 (0.596 to 0.795)** | 0.885 (0.795 to 0.938) |
| India DB, external (114) | 0.908 (0.851 to 0.957) | `v1` refer cut | **0.778 (0.637 to 0.875)** | 0.870 (0.770 to 0.930) |

- **The ranking held up on new sites; the cut did not.** AUROC stayed above the 0.80 floor everywhere, and DB met the 0.90 target. But sensitivity at the referral point fell below the 85% floor on every external set.
- **Low risk on India.** No TB film reached Low risk in either India sample (0 of 78, 0 of 45). TB films below the refer cut landed in Unsure. The samples are small, so this does not show the same will hold elsewhere.
- **Cost:** more than half of India films were Unsure (57.1% and 55.3%), and only 4% and 10% of normal films reached Low risk. On these sets the model saves the clinic little work.
- **AUPRC:** Montgomery 0.888, India DA 0.834, India DB 0.887 (a no-skill model would score 0.45, 0.50 and 0.39).

### 5.2 Two-task model: internal results

Scored once on 9 Dec 2026, seed 2. These are held-back images from the training sources, **not external validation**.

| Task | Set | n (positives) | AUROC (95% CI) |
|------|-----|---------------|----------------|
| TB | Shenzhen held-out | 93 (47) | 0.9847 (0.9604 to 0.9991) |
| Pneumonia | RSNA test | 4,300 (1,016) | 0.8744 (0.8627 to 0.8859) |

At the ADR-31 cuts:

| Task | Not Low risk sensitivity | Refer-cut sensitivity | Specificity below refer | Unsure share |
|------|--------------------------|-----------------------|-------------------------|--------------|
| TB | 47/47 = 1.000 (0.924 to 1.000) | 36/47 = 0.766 (0.628 to 0.864) | 46/46 = 1.000 (0.923 to 1.000) | 35.5% |
| Pneumonia | 964/1,016 = 0.949 (0.933 to 0.961) | 450/1,016 = 0.443 (0.413 to 0.474) | 3,123/3,284 = 0.951 (0.943 to 0.958) | 44.6% |

- TB has only 93 films from the training hospital. Do not read 0.985 as a precise number.
- Pneumonia screen-out on the test (94.9%) is just below the 95% rule it met on validation (95.1%). 52 of 1,016 pneumonia films were in Low risk.
- At 1% pneumonia prevalence, fewer than 1 in 10 Refer results would have pneumonia (PPV 0.084, range 0.068 to 0.102). At 10%, about half would (0.501).

### 5.3 Two-task model: external TB

**To come** (`E11-01`). Montgomery, India DA and India DB, each scored once for this model, at the `v2-multitask` cuts, with the date recorded.

### 5.4 Calibration

| Model, task | ECE, 10 bins (95% CI) | Verdict against TRD 3.4 |
|-------------|-----------------------|-------------------------|
| TB-only, TB | 0.099 (0.075 to 0.181) | Target 0.05 missed; floor 0.10 met by the point estimate only |
| Two-task, TB | 0.139 (0.103 to 0.215), worse than raw 0.109 | Floor missed |
| Two-task, pneumonia | 0.032 (0.024 to 0.043) | Target met |

All on validation (94 TB films; 4,301 pneumonia films). TB calibration is not claimed. The app does not show probabilities, so the miss does not change any zone. Selective-prediction curves: Not measured.

### 5.5 Robustness

| Check | TB-only model | Two-task model |
|-------|---------------|----------------|
| int8 AUROC drop | India DA 0.040, DB 0.052: fails | Validation TB 0.035 (0.0004 to 0.072): fails. Pneumonia 0.008: passes |
| Border masked | India DA 0.866 vs 0.846; DB 0.898 vs 0.908 | Internal test: TB 0.971 vs 0.985; pneumonia 0.875 vs 0.874 |
| Aspect ratio alone (AUROC) | 0.51 and 0.50 on India | 0.697 validation, 0.716 internal test |
| Phone photos | Not measured | Not measured |
| CheXphoto | Not measured (licence not checked) | Not measured |

**The shape shortcut is back in the two-task TB score.** The TB-only model had removed it. Inside each class, the two-task TB score still follows aspect ratio (correlations -0.21 to -0.43 on validation). Every RSNA film is square, so the pneumonia check cannot be run.

### 5.6 Subgroups and failures

TB-only model (from its card):

- **Sex.** On Shenzhen held-out, women had more false alarms (specificity 0.733 against 0.968 for men; small groups). On Montgomery there was no gap by sex (sensitivity 0.700 and 0.703).
- **Age band.** On Montgomery every band was below the 85% floor, like the whole set, and none was more than 10 points below the overall 0.702.
- **Film type.** On Montgomery, landscape films scored AUROC 0.80 against 0.92 for portrait. On India DA, square films scored 0.806 against 0.945 for non-square (cause not tested).
- **Failure review.** The 20 worst errors were reviewed with heatmaps and border masking (PR #84): errors were not driven by the film edge. There was no clinical review, because no radiologist was available.

Two-task model: subgroups Not measured. RSNA and Shenzhen hold age and sex in private metadata, so this is possible but not done (`E6-03`, 5th on the cut list).

### 5.7 Pneumonia: external

Not measured. VinDr-CXR and BRAX need PhysioNet credentialing, CITI training and a data use agreement, and none was requested in time. The TRD 3.4 pneumonia target (external AUROC 0.85, floor 0.75) cannot be claimed. The RSNA internal test is not an external result.

### 5.8 DR

Not trained.

- **Built:** a DR data pipeline for APTOS and EyePACS (`E3-01`); the ordinal model, loss and kappa metric with tests (`E3-02`); a proposal to train on DDR and test on IDRiD (ADR-30).
- **Why it stopped:** the APTOS and EyePACS terms were never read, so ML-DATA-01 blocked training. DDR's licence was confirmed on 7 Dec 2026, but the download and training were put on hold. If DDR has no patient IDs, ADR-30 also needs a team-approved split exception first.
- **Not measured:** every DR target in TRD 3.4.

## 6. Targets against results (TRD 3.4)

| Metric | Target | Floor | Result | Verdict |
|--------|--------|-------|--------|---------|
| TB external AUROC | 0.90 | 0.80 | TB-only: Montgomery 0.887, DA 0.846, DB 0.908. Two-task: To come | Floor met on all; target met on DB only |
| TB sensitivity (specificity 70% or more) | 90% | 85% | TB-only: Montgomery 0.702, DA 0.705, DB 0.778 | **Missed** on every external set |
| Pneumonia external AUROC | 0.85 | 0.75 | Not measured (internal 0.874) | Not measured |
| DR referable sensitivity | 85% | 80% | Not measured | Not delivered |
| DR external AUROC | 0.93 | 0.85 | Not measured | Not delivered |
| AUROC drop on phone photos | 0.05 | 0.10 | Not measured | Not measured |
| AUROC drop int8 vs fp32 | 0.015 | 0.03 | TB 0.035 to 0.052; pneumonia 0.008 | **Missed** for TB; fp32 selected |
| p95 inference per model (TRD 8) | 2.5 s | 4 s | Two-task fp32, Galaxy A16, model only: 295.6 ms | Met on the phone tested; reference phone pending |
| ECE after calibration | 0.05 | 0.10 | TB 0.099 and 0.139; pneumonia 0.032 | **Missed** for TB; met for pneumonia |

What was decided for each miss:

- **TB sensitivity:** cautious 95/95 cuts send TB films to Unsure rather than Low risk (ADR-27, ADR-31). Per-site calibration is the open fix (hazard H4).
- **int8:** use fp32 within the size budget (ADR-18). Quantization-aware training is backlog work.
- **TB calibration:** probabilities are not shown; recheck when TB validation reaches 300 films (ADR-31).

## 7. Limits

- **No Ghanaian images.** Every result comes from China, the United States or India.
- **No external pneumonia result.**
- **Small TB sets.** 94 and 93 Shenzhen films and 114 to 156 per external set, so intervals are wide (ML-EVAL-06).
- **Cuts do not transfer between sites.** Sensitivity at the referral point fell on every new site.
- **Many Unsure results.** 35% to 57% depending on set, so more retakes and referrals.
- **Shape shortcut** in the two-task TB score.
- **Phone measurements are partial.** Model-only inference for the fp32 two-task model on a Samsung Galaxy A16 (Android 16, Chrome, one thread): **p95 295.6 ms**, against the 2.5 s budget (11 Dec 2026, [PR #166](https://github.com/ICS-Capstone-Team-6/TriageLens/pull/166), [benchmark](../benchmarks/2026-12-11-samsung-galaxy-a16-fp32.md)). This was the phone available, not the designated low-end reference phone (D2). Still pending: the reference phone, capture to result (5 s), quality gate (300 ms), peak app memory (350 MB), browser parity near the cuts and 8-bit accuracy on the device (`E5-01`, `E5-03`).
- **Labels** are readings, not confirmed outcomes.
- **No clinical review** of the errors.
- **Licences** for the TB external sets are not checked.
- **One seed** of each frozen model is scored on the external sets.

## 8. Reproducibility

| Item | TB-only model | Two-task model |
|------|---------------|----------------|
| Run | `efficientnet_lite0_seed1_20261021T114608Z` | `efficientnet_lite0_multitask_seed2_20261208T012008Z` |
| Training code commit | `524933123889f2a149d188e49d060abbf75983d4` | `31e7fc02db3cff8f6cba535d856e9201b615f3f1` |
| Data hash | Shenzhen v2 `0445b087fed038c4` | Combined `4ca0cd37b46e7fdd` (old formula; ADR-4); RSNA v1 `174fd584284d944e` |
| Preprocessing | `cxr-pre-2` | `cxr-pre-2` |
| Model file | fp32 ONNX, 12.8 MB | fp32 ONNX, 12.83 MB. SHA-256 `6fd94291e26d98189b9d83568889dc4ffd505fc0411db9b622a51a07ba3fe8c1` (PR #165 description; confirm from a single-file download at the freeze, as `ml/export/README.md` advises) |
| Thresholds | `v1-calibrated` | `v2-multitask` |
| Signature | Not signed | **To come** (`E2-05`) |

- **To rerun:** follow the commands in [ml/train/README.md](../../ml/train/README.md) and the Modal entries in `ml/modal/train_app.py`. Same configuration and seed should give validation AUROC within 0.01 (TRD 13.2).
- **Locked-set log:**
  - Montgomery: TB-only model, scored once.
  - India DA and DB: TB-only model, scored once on 25 Nov 2026.
  - Shenzhen held-out and RSNA test: two-task model, scored once on 9 Dec 2026.
  - Two-task external TB: **To come**.
- **Data access.** Data sets are not redistributed. Each data card says where to get the data.

## 9. Future work

- Local validation in Ghana with a partner clinic (`E15-02`), under ethics approval.
- External pneumonia validation once credentialed access to VinDr-CXR or BRAX exists.
- Remove the shape shortcut from the two-task TB score, for example with stronger shape augmentation.
- Photo-robust retraining and the clean-against-photo comparison (`E7-02`).
- An 8-bit model that passes the drop rule, through quantization-aware training.
- DR training on DDR and external tests on IDRiD, Messidor-2 and mBRSET.
- A clinical review of the worst errors with a radiologist.

## Appendix

- **A. Model cards:** [TB-only](../model-cards/cxr-tb-m2-slice.md); two-task (draft, [PR #174](https://github.com/ICS-Capstone-Team-6/TriageLens/pull/174)).
- **B. Decisions used:** ADR-4, 5, 8, 9, 13 to 18, 20, 23, 24, 26, 27, 30 (DR data), 31 (ADR-31, PR #159, merged 14 Dec 2026). Two ADRs on main share the number 30; this report means `0030-dr-training-data-ddr.md`.
- **C. Full subgroup tables:** in the TB-only model card.
- **D. Run log:** `ml/runs/` on the Modal runs volume (not committed).
