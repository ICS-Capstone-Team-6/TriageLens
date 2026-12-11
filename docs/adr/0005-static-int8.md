# ADR-5. Compression

- **Status:** Accepted (baseline)
- **Date:** 15 Oct 2026
- **Source:** [TRD section 10.3](../planning/01_TRD.md), row ADR-5. Copied from the baseline; wording not changed.

## Context

Compression for TriageLens. See TRD section 10.3 for the full architecture.

## Options considered

Static int8, dynamic int8, float16, pruning

## Decision

**Static int8 with a calibration set.** CPU-friendly.

## Consequences

Not stated separately in the baseline. Add consequences here as they are learned, through a pull request.

- 18 Oct 2026: calibration images come from the train split, not validation ([ADR-17](0017-int8-calibration-from-train.md)).
- 18 Oct 2026: MobileNetV3's HardSigmoid has no int8 kernel in ONNX Runtime and stays in float, adding int8 to float conversions; EfficientNet-Lite0 quantizes almost fully (ADR-17, `ml/export/README.md`).
- 20 Oct 2026: revisit trigger fired. Best int8 drop on validation 0.023 mean (EfficientNet-Lite0) and 0.061 (MobileNetV3); the M2 model ships at full precision until int8 passes ([ADR-18](0018-efficientnet-lite0-full-precision.md)).
- 10 Dec 2026: two-task model (E2-03). The TB int8 drop is 0.0347 [0.0004, 0.0718] on validation, above the 0.03 floor. Pneumonia is 0.0081 [0.0040, 0.0120], inside the 0.015 target. One model has one precision, so int8 would take TB below the floor to help pneumonia. The model ships fp32 at 12.83 MB until int8 passes.

## Revisit trigger

Accuracy drop over 0.03.
