# Data card: RSNA Pneumonia Detection set, version 1 (training source)

Story `E2-03`. Built by `ml/pipeline/build_rsna.py` (pipeline 0.1.0). Role: train, validate and
internal test for pneumonia (TRD Appendix A). Licence entry: `E1-01`,
[`ml/manifests/licence-register.md`](../licence-register.md).

**Status: version 1 built 4 Dec 2026.** The first attempt was interrupted by memory pressure
on 2 Dec 2026 after staging 25,497 of 29,684 images. The second run completed and all 12 batch
checks passed. The manifest, version hash and run report are in this folder. The run logged
`code_commit` `558a34e+dirty`; the uncommitted changes were progress output only and do not
affect the dataset version hash.

## Source and licence

| Field | Value |
| --- | --- |
| Name | RSNA Pneumonia Detection Challenge 2018 |
| Provider | Radiological Society of North America (RSNA), with the Society of Thoracic Radiology and MD.ai |
| Images derived from | NIH Chest X-ray dataset (Wang et al., CVPR 2017). Acknowledge the NIH Clinical Center. |
| Citation for the labels | Shih et al., "Augmenting the National Institutes of Health Chest Radiograph Dataset with Expert Annotations of Possible Pneumonia", Radiology: Artificial Intelligence 2019. https://doi.org/10.1148/ryai.2019180041 |
| Our copy: images | MD.ai project export `mdai_rsna_project_x9N20BZa_images_2018-07-20-153330`, file `pneumonia-challenge-dataset-adjudicated-kaggle_2018.zip`, 3,978,753,654 bytes, SHA-256 `96b97d81eb042c6513196e01079a060a980d5e62502c3266527dd9c0b2a63b50`. 30,000 DICOM files nested `<study>/<series>/<SOPInstanceUID>.dcm`. |
| Our copy: labels | MD.ai annotation export `pneumonia-challenge-annotations-adjudicated-kaggle_2018.json` (project name "ChestX-ray14 subset: Pneumonia", private), 52,003,071 bytes, SHA-256 `f8f5c54bae158fc0e2f019af979471803151a5922463ff3a378d7734e01b18fb`. 83,809 annotation records. |
| Images | DICOM, 1024 by 1024, 8-bit, `MONOCHROME2`, modality `CR`, body part chest. Fields `PatientID` (de-identified UUID), `PatientAge`, `PatientSex` and `ViewPosition` are present. |
| Labels | The adjudicated "Calculated" label group only. `Lung Opacity` = 1. `Normal` and `No Lung Opacity / Not Normal` = 0. Reader and QA groups are not ground truth. |
| Our label | Image-level pneumonia-suspicious opacity: 1 for Lung Opacity, 0 otherwise. |
| Terms of use | RSNA Terms of Use and Attribution. Academic research and education, and other commercial or non-commercial use, provided the user does not try to identify or contact subjects and meets the attribution requirements when sharing. The project cites the source, acknowledges the NIH Clinical Center and **does not redistribute the data** (ML-DATA-07). The register row records the full wording (Micheal, 28 Nov 2026). |
| Access route to correct in the register | The register says "public download from RSNA S3, not yet downloaded". This copy arrived as an MD.ai project export of the same challenge data. Update the register's access status and note the export names and hashes above. Do not claim the RSNA S3 route was used. |
| Personal data | De-identified patient IDs only. No names, dates or contact details are read. Age and sex stay in git-ignored private metadata, never in the committed manifest. |
| Private storage | Git-ignored `ml/data/`. Staged PNGs in `ml/data/interim/rsna_v1/`. Private cloud storage is allowed for research; never share or redistribute. |
| Role (TRD Appendix A) | Train, validate, internal test (pneumonia). VinDr-CXR remains the locked external pneumonia test and is not in this set. |

## Adjudicated image counts (source, before policy checks)

| Final label | Images |
| --- | --- |
| Lung Opacity (label 1) | 7,106 |
| Normal (label 0) | 9,790 |
| No Lung Opacity / Not Normal (label 0) | 12,788 |
| Unlabelled in the Calculated group | 316 |
| DICOM files | 30,000 |

These counts are checked on every pipeline run; a mismatch stops the run. Multi-box images
count once. The pneumonia-positive share before policy checks is 23.9%.

## What the pipeline checks

| Stage | Check | Failure means | Action |
| --- | --- | --- | --- |
| Source | 30,000 DICOM files and the per-label image counts match the export | Source changed or incomplete | Hard fail |
| Ingest | DICOM decodes | Corrupt file | Quarantine |
| Ingest | Modality is `CR` or `DX` | Not a chest X-ray | Quarantine |
| Ingest | Smallest side at least 512 px | Below the quality floor | Quarantine |
| Label | A final label exists in the Calculated group | No adjudicated label | Quarantine |
| Label | One final label per image | Two adjudicated labels disagree | Quarantine |
| Policy | `PatientID` present | Patient split cannot be guaranteed | Quarantine |
| Policy | Age readable | Cannot confirm intended use (TRD 9.1) | Quarantine |
| Policy | Age 15 or over | Outside intended use (TRD 9.1) | Quarantine |
| Dedup | No copy with the other label | Label cannot be trusted | Quarantine every copy for review |
| Dedup | Unique staged SHA-256 | Exact copy | Keep the first |
| Dedup | dHash within 12 of 256 bits, or same `PatientID` | Related records | Same group, same split |
| Dedup | dHash match to Shenzhen, TBX11K, Montgomery, India DA/DB | Cross-source copy | Quarantine |
| Batch | No patient, group or identical image in two splits | Leakage | Hard fail |
| Batch | Label rate per split within 5 points of overall | Biased split | Hard fail |
| Batch | At least 300 records kept | Too little data | Hard fail |

No record is dropped silently. Every removed record goes to `quarantine.csv` with the stage and
check that removed it.

## Version 1 contents

Built 4 Dec 2026. The source of these values is `run_report.json`.

| Item | Value |
| --- | --- |
| Images found | 30,000 |
| Kept | 28,671 |
| Quarantined | 1,329: 932 under 15, 316 unlabelled, 76 TBX11K overlap, 4 label conflicts, 1 exact duplicate |
| Near-duplicate pairs | 1 |
| Overlap with other sources | 76, all TBX11K |
| Dataset version hash | `174fd584284d944e` |

| Split | Label 0 | Label 1 | Total | Positive rate |
| --- | --- | --- | --- | --- |
| train (70%) | 15,326 | 4,744 | 20,070 | 23.6% |
| val (15%) | 3,284 | 1,017 | 4,301 | 23.6% |
| test (15%) | 3,284 | 1,016 | 4,300 | 23.6% |

All 12 batch checks passed: no patient, patient group or byte-identical image crosses a split,
each split's positive rate is within 5 points of the overall 23.6%, both classes are present
and every split is non-empty.

## How the split works

- Patients are split 70/15/15 with seed 591, stratified by label. A patient group (same
  `PatientID`, or a near-identical image) sits wholly in one split.
- The challenge's test labels were not public, so there is no official split to reuse. These
  numbers are not comparable with the Kaggle leaderboard.
- Unreadable files, non chest X-rays, images under 512 px, missing patient IDs, unknown ages
  and ages under 15 are quarantined before the split.
- Images matching Shenzhen, TBX11K, Montgomery or India DA/DB (SHA-256 or dHash) are
  quarantined, because Montgomery and India are locked external TB sets and a copy could cross
  splits when sources are combined.
- Each kept image is staged once as an 8-bit PNG at 512 px in git-ignored
  `ml/data/interim/rsna_v1/images/`. `prepare_data.py` resizes to the 320 px model input.
  The original DICOM is named by `source_sha256` in the manifest.

## Known limits

- **Lung opacity is not pneumonia.** The challenge's label marks pneumonia-suspicious opacity
  annotated by experts. Fluid, mass and other causes can produce the same opacity. It is not a
  clinical or laboratory diagnosis.
- **"No Lung Opacity / Not Normal" counts as 0.** These films have no pneumonia-suspicious
  opacity but may show another abnormality. That is right for a pneumonia label and wrong for a
  "normal film" claim.
- **Image-level labels only.** No patient history, symptoms or lab results. The app's symptom
  rules (FR-05) exist for this reason.
- **Source and population.** The images are from the US NIH dataset. No African patients are
  known (hazard H4). Report this as a missing group.
- **Source shortcut risk.** DICOM processing, 1024 px originals and view mix differ from
  Shenzhen and TBX11K. The TBX11K lesson (ADR-23) applies: track per-source validation AUROC and
  run the shortcut check when sources are combined. Internal numbers did not predict the
  external drop before.
- **No official split.** The seeded split is ours. Do not compare internal test numbers with
  published challenge results.
- **Hash-based overlap check.** It finds copies and resized copies, not crops or re-processed
  versions of the same film.
- **The 316 unlabelled DICOMs are unused.** They are quarantined and never staged.
- **External pneumonia validation is not available for this freeze.** VinDr-CXR and BRAX both
  need PhysioNet credentialing, CITI training and a data use agreement, and neither was
  requested in time. Record external pneumonia as a gap in the model card. The internal test
  split in this set is not external validation.

## Revision history

| Date | By | Change |
| --- | --- | --- |
| 2 Dec 2026 | Micheal | Source facts, licence and policy recorded; split counts pending the first complete pipeline run. |
| 4 Dec 2026 | Micheal | First complete run. 28,671 kept, version hash `174fd584284d944e`; split counts filled from `run_report.json`. |
| 7 Dec 2026 | Micheal | Recorded that external pneumonia validation (VinDr-CXR or BRAX) is deferred, and that the internal test split is not external validation. |
