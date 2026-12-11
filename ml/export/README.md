# ONNX export and int8 quantization

Turns a trained run into the files the app runs with ONNX Runtime Web (story `E5-02`; TRD 9.5; ADR-2, ADR-5). It also measures ADR-15 rule 2, the AUROC drop after static int8, which decides the backbone bake-off when rule 1 is a tie.

**Owner:** Chelsea. Second: Nana Yaw.

## What it makes

For each run folder, `export_onnx.py` writes `<run>/onnx/`:

| File | What it is |
| --- | --- |
| `fp32.onnx` | Full precision, fixed input `(1, 3, 320, 320)`, opset 17 |
| `int8_qdq.onnx` | Static int8, QDQ format |
| `int8_qop.onnx` | Static int8, QOperator format |
| `export_report.json` | Parity, AUROC per format, int8 drop with a 95% interval, size, CAM agreement, operations left in float, CPU latency |

Every file has two outputs: `tb_logit` and `features` (the feature map the app turns into the heatmap, ADR-9). Model files are git-ignored and stay in the `triagelens-runs` volume.

## Two-task model (E2-03)

`export_multitask` writes `<run>/onnx_multitask/` with the same three formats and report, with outputs `tb_logit`, `pneumonia_logit` and `features`. The int8 drop is checked per task. Seed 2, checkpoint `cb581468...`, validation split:

| Format | Size | TB AUROC (drop) | Pneumonia AUROC (drop) | Pass |
| --- | --- | --- | --- | --- |
| fp32 | 12.83 MB | 0.9270 | 0.8756 | size pass |
| int8 QDQ / QOperator | 3.42 to 3.63 MB | 0.8923 (0.0347 [0.0004, 0.0718]) | 0.8675 (0.0081 [0.0040, 0.0120]) | TB fails 0.015 and 0.03; pneumonia passes |

**Decision: ship fp32.** The TB int8 drop is above the 0.03 floor. One model has one precision, so shipping int8 to help pneumonia would take TB below the floor. ADR-5 and ADR-18 keep the model at full precision until int8 passes. The fp32 file is 12.83 MB, within the 15 MB per-model limit, Record the SHA-256 from an individual `fp32.onnx` download; a runs-volume folder download can produce a concatenated file.

## Run on Modal

```sh
modal run ml/modal/train_app.py::export                 # every run in the latest bake-off summary
modal run ml/modal/train_app.py::export --summary ml/runs/bakeoff_summary_<stamp>.json
modal volume get --force triagelens-runs /bakeoff ml/runs/
```

It prints one row per run and a pass or fail per backbone for rule 2 (drop at most 0.015 on every seed) and rule 3 (at most 15 MB), and saves `ml/runs/export_summary_<stamp>.json`.

## Choices and why

| Choice | Why |
| --- | --- |
| Calibration images from the **train** split (300, fixed seed) | Validation has only 95 images. Setting the int8 ranges on the images that then measure the drop would flatter int8. These are activation ranges, not probability calibration, so the validation-only rule for calibration does not apply. |
| Per-channel int8 weights, uint8 activations, MinMax ranges | ONNX Runtime defaults for CNNs; the simplest static int8 (ADR-5) |
| Both QDQ and QOperator | TRD 9.5 asks to compare them for speed in the browser. Their accuracy is usually the same; speed is decided on the phone (`E5-01`). |
| Parity check before anything else | If fp32 ONNX differs from PyTorch, the int8 drop means nothing |
| CAM agreement | The heatmap comes from `features`, so int8 must keep it, not only the score |
| Count of float operations | MobileNetV3's HardSigmoid has no int8 kernel in ONNX Runtime, so each one converts int8 data to float and back. That costs time on the phone even when accuracy holds. |

## When the int8 drop is too big: the settings sweep

The first export (20 Oct 2026) failed rule 2 on both backbones: mean drops of 0.075 (MobileNetV3) and 0.053 (EfficientNet), far more than these networks usually lose. `quant_sweep` tries the usual remedies on every run, in QDQ format: MinMax (the first export), 7-bit weights (`reduce_range`, avoids an int8 saturation problem on x86 CPUs), Percentile and Entropy ranges (ignore extreme activations), and per-tensor weights.

```sh
modal run ml/modal/train_app.py::quant_sweep
```

**Choosing rule, fixed before the results:** per backbone, the setting with the lowest mean logit RMSE between int8 and fp32 on the 144 training images not used for calibration. This needs no labels and does not touch validation. The validation drop is printed beside it as the rule 2 number, but does not choose, so the drop is not tuned on validation.

CPU latency in the report is ONNX Runtime on the build machine, one thread. It only ranks formats and backbones; the phone numbers come from `E5-01`.

## Tests

```sh
pip install -r ml/requirements-train.txt
python3 -m unittest ml.tests.test_export -v     # skipped in the light CI job
```
