# ADR-4. Chest X-ray outputs

- **Status:** Accepted (baseline)
- **Date:** 15 Oct 2026
- **Source:** [TRD section 10.3](../planning/01_TRD.md), row ADR-4. Copied from the baseline; wording not changed.

## Context

Chest X-ray outputs for TriageLens. See TRD section 10.3 for the full architecture.

## Options considered

One multi-task model, two models

## Decision

**Try multi-task with masked loss first.** One forward pass saves time and memory. Fallback to two models if worse by more than 0.02 AUROC.

## Consequences

Not stated separately in the baseline. Add consequences here as they are learned, through a pull request.

- 8 Dec 2026: **multi-task kept.** Three seeds on validation, mean (sd): TB 0.9188
  (0.0182), pneumonia 0.8808 (0.0046). Separate baselines: TB 0.922 (sd 0.005 over three
  seeds), pneumonia 0.8804 (one seed, 95% CI 0.8690 to 0.8916). TB is 0.0032 below its
  baseline and pneumonia 0.0004 above, so neither task is worse by more than 0.02 and the
  fallback to two models is not triggered. Validation only; the test splits were not read.
  Combined data hash `4ca0cd37b46e7fdd` (Shenzhen v2 `0445b087fed038c4` plus RSNA v1
  `174fd584284d944e`; the formula was corrected on 8 Dec 2026 to include the source-to-task
  mapping, so a re-combine gives a different hash for the same data and the three runs
  recorded the pre-fix value). Runs `/runs/multitask/efficientnet_lite0_multitask_seed1_20261208T001519Z`,
  `..._seed2_20261208T012008Z` and `..._seed3_20261208T012013Z`. The median seed by mean
  validation AUROC is seed 2 (0.9013), the freeze candidate. The TB comparison is noisy
  (94 validation images, 49 with TB), and the score still follows image shape (within-class
  correlations -0.21 to -0.43, aspect alone 0.697 AUROC). Report both limits.

## Revisit trigger

Label conflicts between datasets.
