# ADR-30. DR training data: DDR in place of APTOS and EyePACS until their terms are checked

- **Status:** Proposed
- **Date:** 7 Dec 2026
- **Decided by:** Kweku (owns DR data). Proposed by Chelsea. Needs team agreement.
- **Related:** E1-01, E3-01, E3-02, E11-01; TRD 9.2 (ML-DATA-01, ML-DATA-02, ML-DATA-04), Appendix A, risk R1; amends [ADR-26](0026-dr-data-aptos-eyepacs.md) (proposed)

## Context

ADR-26 picks APTOS 2019 and an EyePACS subsample for DR training. Its own consequences say the pipeline must not run on real data until the licence register allows it. On 7 Dec 2026 both rows in the [licence register](../../ml/manifests/licence-register.md) still say "To verify". Both sets sit behind Kaggle competition rules, and those pages did not render for an automated read, so someone signed in to Kaggle has to read them.

ML-DATA-01 needs a licence entry before use. Without one, E3-02 cannot train. TRD risk R1 already says to start with fully open sets when access is slow.

Two retinal sets in TRD Appendix A have terms on a public page (read 7 Dec 2026, to be confirmed by a person in the register):

- **DDR (OIA-DDR):** CC BY-NC-SA 4.0, public download, no registration stated. About 13,700 images from China (TRD Appendix A). Appendix A lists it only as an optional extra external test.
- **IDRiD:** IEEE DataPort lists CC BY 4.0. Free IEEE account; the page also mentions a subscription, which must be checked. 516 graded images from India. Appendix A already makes it a locked external test.

## Options considered

1. **Wait for the APTOS and EyePACS terms.** Keeps ADR-26 unchanged. Training waits on someone reading the Kaggle rules, and the result may still rule a source out.
2. **Train on DDR; keep IDRiD as the locked external test.** Both can be downloaded without an approval wait. Costs: DDR moves from an external role to training, so it can no longer be an external test; its non-commercial, share-alike terms need a check before any public model release; the pipeline needs a DDR reader.
3. **Train on DeepDRiD.** Public, CC BY-SA 4.0 by its repository label only. Not in TRD Appendix A, smaller, and its grading scale was not confirmed.

## Decision

Option 2.

- DDR becomes the DR training and validation source. APTOS and EyePACS are paused, not dropped: either can rejoin once its register row allows use, through a new ADR.
- IDRiD stays a locked external test (ML-DATA-04). All 516 graded images are used only for evaluation, including the 413 the release labels "train".
- Everything else in ADR-26 stays: split 70/15/15 by group, stratified by worst grade, seed 591; near-duplicate grouping with dHash; preprocessing `dr-pre-1` (crop the black border, pad to a square, resize); thresholds and calibration from the validation split only.
- **Patient IDs:** check on download. If DDR has them, split by patient. If it does not, **no training starts until the team approves an ML-DATA-02 exception** and records it in the change log. That exception would use the ADR-26 APTOS rule: each image is its own group, and near-identical images are grouped. Grouping only catches copies of the same image. Different photos of the same patient or eye can still land in different splits, so validation results would likely be optimistic. The approval must state this limit, and the report must repeat it.
- **Ungradable images:** if DDR has an ungradable class, those images are not used for grade training. They go to quarantine with their reason.

## Consequences

- `ml/pipeline/build_dr.py` needs a `read_ddr` reader and tests (E3-01). The APTOS and EyePACS readers stay for later.
- The training population changes from India plus the United States to China. Neither matches Ghana. External claims rest on IDRiD (India) until Messidor-2 and mBRSET access arrive.
- IDRiD alone is small (516 images). Report its wide intervals and make no strong claims (ML-EVAL-06).
- DDR is no longer available as an extra external test.
- **Licence question for Kweku:** CC BY-NC-SA says shared adaptations must use the same licence. It is not settled whether model weights trained on DDR count as an adaptation. The app serves the model to phones, so answer this before any public release. Datasets are never redistributed in any case (ML-DATA-07).
- Age and sex are probably missing, as in ADR-26. Report them as a missing subgroup (E6-03).
- Change-log entry in `docs/planning/04_Team_Rules_and_Requirements.md`: TRD Appendix A roles for DDR change.
- The licence rows for DDR and IDRiD are confirmed in a separate PR by the E1-01 owner (#156). This ADR does not edit the register.

## Revisit trigger

Any one of: the APTOS or EyePACS register row is filled and allows use; the DDR licence check (or the model-weights question) rules DDR out; DDR has no patient IDs and the team does not approve the ML-DATA-02 exception; or the IDRiD referable AUROC falls below the floor (0.85).
