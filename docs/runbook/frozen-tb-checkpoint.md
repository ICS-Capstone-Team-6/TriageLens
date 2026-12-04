# Frozen TB checkpoint: where it is and how to start from it

For anyone who builds on the frozen chest X-ray TB model, for example the pneumonia work in `E2-03`. Owner: Chelsea (ML lead). Source of truth for the values below: the run's own `config.json`, the checkpoint file, and the code at the run's commit.

The weights are **never in git** (CLAUDE.md rule 3, Team Rules 6). This page and `ml/train/load_frozen.py` are in git; `best.pt` is not.

## The run

| Item | Value |
| --- | --- |
| Run ID | `efficientnet_lite0_seed1_20261021T114608Z` ([ADR-18](../adr/0018-efficientnet-lite0-full-precision.md)) |
| Files | `best.pt` (13.7 MB, weights only) and `config.json` |
| `best.pt` SHA-256 | `014f51ef1bbba998f090143581e3cda421be6a076d3dee6e8c6e7cc6e3b330bb` |
| Stored at | Modal volume `triagelens-runs`, path `/bakeoff/efficientnet_lite0_seed1_20261021T114608Z/` (Chelsea's Modal workspace) |
| Local path expected by the tools | `ml/runs/frozen/efficientnet_lite0_seed1_20261021T114608Z/` (ignored by git) |
| Code commit of the run | `524933123889f2a149d188e49d060abbf75983d4` (clean tree). `models.py` on main is unchanged since then |
| Training data | Shenzhen v2, `ml/manifests/shenzhen_v2/manifest.csv`, dataset hash `0445b087fed038c4` |
| Trained with | torch 2.5.1 (CUDA 12.4), torchvision 0.20.1, timm 1.0.11. It loads under the current pins in `ml/requirements-train.txt` (torch 2.14.0, timm 1.0.11) |

## Get the files

- **If you are a member of Chelsea's Modal workspace:**

  ```sh
  modal volume get triagelens-runs /bakeoff/efficientnet_lite0_seed1_20261021T114608Z ml/runs/frozen/
  ```

- **Otherwise:** ask Chelsea for the run folder (`best.pt` and `config.json`) and put both files in `ml/runs/frozen/efficientnet_lite0_seed1_20261021T114608Z/`.

Then check and load it. This reads no images:

```sh
pip install -r ml/requirements-train.txt
python3 ml/train/load_frozen.py
```

It refuses the file if the SHA-256, the preprocessing version or the backbone does not match. In code:

```python
import sys; sys.path.insert(0, "ml/train")
from load_frozen import load_frozen
model, cfg = load_frozen("ml/runs/frozen/efficientnet_lite0_seed1_20261021T114608Z")
logit, fmap = model(x, return_features=True)   # x: float32 [N, 3, 320, 320]
```

## The model

- Class `TBNet` in `ml/train/models.py`.
- Backbone: timm `efficientnet_lite0.ra_in1k`, built with `num_classes=0, global_pool=""`, so it returns the last feature map, `[N, 1280, 10, 10]` at 320 px.
- Head: global average pooling, then `fc = nn.Linear(1280, 1)`. One output, the TB logit ([ADR-14](../adr/0014-tb-only-output-m2.md)).
- `best.pt` is a plain state dict: keys `backbone.*`, `fc.weight` `[1, 1280]`, `fc.bias` `[1]`. No optimizer state.
- The class activation map is the feature map weighted by `fc.weight` (ADR-9), so the app's heatmap depends on this head shape.

## Training settings (from `config.json`)

| Setting | Value |
| --- | --- |
| Seed | 1 (median seed of three, ADR-18) |
| Start | ImageNet pretrained |
| Phase 1, head only | 3 epochs, AdamW, learning rate 1e-3 |
| Phase 2, all layers | up to 40 epochs, AdamW, backbone learning rate 2e-4, cosine schedule, early stop after 8 epochs without a better validation AUROC |
| Weight decay | 1e-4 |
| Batch size | 32 |
| Loss | `BCEWithLogitsLoss`, label smoothing 0.05 |
| Checkpoint kept | best validation AUROC |
| Augmentation | width and height stretch up to 15% (`shape_jitter` 0.15, ADR-16); rotate up to 10 degrees and scale 0.9 to 1.1; brightness and contrast 0.2; JPEG quality 50 to 95 (half the time); noise with standard deviation 4 (half the time). **No horizontal flip** (TRD 9.4) |
| `border_mask` 0.12 | Used only in the shortcut check, not in training |

## Preprocessing `cxr-pre-2`

Defined in `ml/train/preprocess_spec.json`; reference code in `ml/train/preprocess.py` ([ADR-16](../adr/0016-stretch-not-pad-preprocessing.md)).

1. Decode and convert to 8-bit grayscale (PIL mode `L`).
2. Resize straight to 320 x 320, bilinear. Stretch; do not pad.
3. Copy the gray channel to 3 channels.
4. Divide by 255, then subtract mean `[0.485, 0.456, 0.406]` and divide by std `[0.229, 0.224, 0.225]`.
5. Input: float32 NCHW `[1, 3, 320, 320]`.

`check_preprocessing` in `preprocess.py` refuses a checkpoint or prepared data made for another version.

## Rules when you build on it

- **A fine-tuned model is a new model.** Frozen models are never changed. Give the new run its own ID, log config, seed, commit and manifest hash, and re-validate it fully, TB included.
- **New thresholds.** The shipped thresholds ([ADR-27](../adr/0027-calibration-v1-thresholds.md)) are bound to this checkpoint's SHA-256; `evaluate_external.py` refuses another checkpoint. A new model needs cuts from validation data only.
- **Adding pneumonia:** follow [ADR-4](../adr/0004-multi-task-chest-xray.md). One model with two outputs and a masked loss, so each film only trains the label it has. If TB AUROC drops by more than 0.02, use two models. Keep the TB logit as output 0 so the app's interface still holds.
- **Data:** no Kermany children's films. Each new set needs a data card and a licence-register entry first. Split by patient. Montgomery, India DA and India DB are locked and already used once for this run: no training, tuning or early stopping on them.
- **Lesson from TBX11K ([ADR-23](../adr/0023-tbx11k-without-age-or-patient-ids.md)):** adding a second source cut Montgomery AUROC from 0.887 to 0.734 because the model learned the sources apart. Track per-source validation AUROC (`combine_data.py`) and keep an external TB check.
