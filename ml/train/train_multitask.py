"""Train one multi-task chest X-ray model: TB and pneumonia (story E2-03, ADR-4).

One backbone, one two-row head. TB is row 0 (ADR-14 and
docs/runbook/frozen-tb-checkpoint.md); pneumonia is row 1. Each film trains only the
condition its source provides, through a masked loss: Shenzhen v2 carries TB, RSNA v1
carries pneumonia.

The checkpoint is chosen on the mean of the per-task validation AUROCs, so the easier task
cannot carry the run. Per-task, per-source and pooled numbers are logged. ADR-4's decision
(multi-task unless it is more than 0.02 AUROC worse than two separate models) is made from
these validation numbers. The test split stays locked (ML-DATA-04).

Data is built by `combine_data.combine_tasks`, which writes `y` and `mask` of shape
(N, 2). Only train and val are read here.

Each run writes to <runs>/<backbone>_multitask_seed<seed>_<time>/:
  config.json                 recipe, seed, commit, both dataset hashes, library versions
  history.csv                 per-epoch loss and per-task AUROC, train (clean) and validation
  metrics.json                best per-task AUROC with 95% CI, fit gap, shape and shortcut checks
  val_predictions_tb.csv      one row per validation film known for TB
  val_predictions_pneumonia.csv
  best.pt                     two-row head; row 0 is TB
  curves.png                  learning curves

Usage (from the repo root):
    python3 ml/train/train_multitask.py \
        --data ml/data/processed/cxr_multitask_v1_cxr-pre-2 --seed 1 \
        [--init-from ml/runs/frozen/efficientnet_lite0_seed1_20261021T114608Z]
"""

import argparse
import dataclasses
import datetime
import json
import sys
from pathlib import Path

import numpy as np
import pandas as pd
import torch
from torch import nn
from torch.utils.data import DataLoader, WeightedRandomSampler

sys.path.insert(0, str(Path(__file__).resolve().parent))
from combine_data import source_balanced_weights  # noqa: E402
from data import Augment, MultiTaskDataset, load_split  # noqa: E402
from load_frozen import sha256_of, verify  # noqa: E402
from metrics import auroc, bootstrap_ci, shape_check  # noqa: E402
from models import BACKBONES, TASKS, ChestNet, load_tb_row  # noqa: E402
from train import SAMPLERS, mask_border, set_seed  # noqa: E402


@dataclasses.dataclass
class Config:
    backbone: str = "efficientnet_lite0"
    seed: int = 1
    pretrained: bool = True
    epochs_head: int = 3  # head-only warm-up (TRD 9.4)
    epochs_max: int = 40  # full fine-tuning, before early stopping
    patience: int = 8  # epochs without a better mean validation AUROC
    batch_size: int = 32
    lr_head: float = 1e-3
    lr_backbone: float = 2e-4
    weight_decay: float = 1e-4
    label_smoothing: float = 0.05
    num_workers: int = 4
    border_mask: float = 0.12  # share of each side hidden in the shortcut check
    shape_jitter: float = 0.15  # random width/height stretch, 0 = off (data.Augment)
    sampler: str = "natural"  # "natural" or "source_balanced"
    init_from: str = ""  # frozen TBNet run folder; copies the backbone and TB row


def masked_bce(logits, target, mask, smoothing=0.0):
    """Mean BCE over known labels only. Masked-out entries do not contribute."""
    if smoothing:
        target = target * (1 - smoothing) + 0.5 * smoothing
    loss = nn.functional.binary_cross_entropy_with_logits(logits, target, reduction="none")
    return (loss * mask).sum() / mask.sum().clamp_min(1.0)


@torch.no_grad()
def predict(model, loader, device, border=0.0):
    model.eval()
    probs, ys, masks = [], [], []
    loss_sum, known = 0.0, 0.0
    for x, y, mask in loader:
        x, y, mask = x.to(device), y.to(device), mask.to(device)
        if border:
            x = mask_border(x, border)
        logits = model(x).float()
        loss_sum += masked_bce(logits, y, mask, 0.0).item() * mask.sum().item()
        known += mask.sum().item()
        probs.append(torch.sigmoid(logits).cpu().numpy())
        ys.append(y.cpu().numpy())
        masks.append(mask.cpu().numpy())
    return (np.concatenate(probs), np.concatenate(ys), np.concatenate(masks),
            loss_sum / max(known, 1.0))


def train_epoch(model, loader, opt, scaler, device, smoothing, sched=None, backbone_eval=False):
    """One pass over the training data. backbone_eval keeps the backbone's BatchNorm
    statistics fixed, for the head-only warm-up."""
    model.train()
    if backbone_eval:
        model.backbone.eval()
    total, known = 0.0, 0.0
    for x, y, mask in loader:
        x, y, mask = x.to(device), y.to(device), mask.to(device)
        opt.zero_grad(set_to_none=True)
        with torch.autocast(device_type=device.type, enabled=device.type == "cuda"):
            loss = masked_bce(model(x).float(), y, mask, smoothing)
        scaler.scale(loss).backward()
        scaler.step(opt)
        scaler.update()
        if sched is not None:
            sched.step()
        total += loss.item() * mask.sum().item()
        known += mask.sum().item()
    return total / max(known, 1.0)


def task_auroc(y, probs, mask, index):
    """AUROC for one task over the films that carry its label."""
    m = mask[:, index] > 0.5
    if not m.any():
        return float("nan")
    return auroc(y[m, index], probs[m, index])


def clean_summary(y, probs, seed=0):
    lo, hi = bootstrap_ci(y, probs, seed=seed)
    return {"auroc": auroc(y, probs), "ci95": [lo, hi], "n": int(len(y)),
            "n_positive": int(np.sum(y))}


def task_summary(y, probs, mask, index, seed=0):
    m = mask[:, index] > 0.5
    return clean_summary(y[m, index], probs[m, index], seed=seed)


def selection_score(y, probs, mask):
    """Checkpoint selection: mean of the per-task validation AUROCs that can be measured."""
    values = [task_auroc(y, probs, mask, i) for i in range(len(TASKS))]
    values = [v for v in values if np.isfinite(v)]
    return float(np.mean(values)) if values else float("nan")


def run(cfg, data_dir, runs_dir, git_commit="unknown", git_dirty=None, log=print):
    if cfg.sampler not in SAMPLERS:
        raise ValueError(f"unknown sampler {cfg.sampler!r}, expected one of {SAMPLERS}")
    set_seed(cfg.seed)
    device = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    data_dir = Path(data_dir)
    train_arr, val_arr = load_split(data_dir, "train"), load_split(data_dir, "val")
    for split, arr in (("train", train_arr), ("val", val_arr)):
        if "mask" not in arr or arr["y"].ndim != 2:
            raise ValueError(f"{split}.npz has no two-task y/mask; "
                             "build it with ml/train/combine_data.py combine_tasks")
    train_src, val_src = train_arr.get("source"), val_arr.get("source")
    if cfg.sampler == "source_balanced" and (train_src is None or len(set(train_src)) < 2):
        raise ValueError("sampler 'source_balanced' needs combined data with two or more sources")
    gen = torch.Generator().manual_seed(cfg.seed)
    sampler = None
    if cfg.sampler == "source_balanced":
        sampler = WeightedRandomSampler(torch.from_numpy(source_balanced_weights(train_src)),
                                        num_samples=len(train_arr["y"]), replacement=True, generator=gen)
    train_loader = DataLoader(MultiTaskDataset(train_arr, Augment(cfg.shape_jitter)),
                              batch_size=cfg.batch_size, shuffle=sampler is None, sampler=sampler,
                              generator=gen, num_workers=cfg.num_workers, drop_last=True,
                              persistent_workers=cfg.num_workers > 0)
    val_loader = DataLoader(MultiTaskDataset(val_arr), batch_size=64, num_workers=cfg.num_workers)
    train_eval_loader = DataLoader(MultiTaskDataset(train_arr), batch_size=64,
                                   num_workers=cfg.num_workers)

    model = ChestNet(cfg.backbone, pretrained=cfg.pretrained).to(device)
    init_checkpoint_sha256 = None
    if cfg.init_from:
        init_dir = Path(cfg.init_from)
        frozen_cfg = verify(init_dir)  # SHA-256, preprocessing and backbone checks
        if cfg.backbone != frozen_cfg["backbone"]:
            raise ValueError(f"--init-from is {frozen_cfg['backbone']!r}, "
                             f"but --backbone is {cfg.backbone!r}")
        init_checkpoint_sha256 = sha256_of(init_dir / "best.pt")
        state = torch.load(init_dir / "best.pt", map_location="cpu", weights_only=True)
        load_tb_row(model, state)
        log(f"initialised the backbone and the TB row from {init_dir} "
            f"(verified SHA-256 {init_checkpoint_sha256})")

    scaler = torch.amp.GradScaler(enabled=device.type == "cuda")
    stamp = datetime.datetime.now(datetime.timezone.utc).strftime("%Y%m%dT%H%M%SZ")
    run_dir = Path(runs_dir) / f"{cfg.backbone}_multitask_seed{cfg.seed}_{stamp}"
    run_dir.mkdir(parents=True, exist_ok=True)
    prep = json.loads((data_dir / "prepare_report.json").read_text())
    (run_dir / "config.json").write_text(json.dumps({
        **dataclasses.asdict(cfg),
        "tasks": list(TASKS),
        "init_checkpoint_sha256": init_checkpoint_sha256,
        "git_commit": git_commit, "git_dirty": git_dirty,
        "dataset_version_hash": prep["dataset_version_hash"],
        "dataset_components": prep.get("components"),
        "preprocess_spec": prep["preprocess_spec"],
        "data_dir": str(data_dir), "device": str(device),
        "torch": torch.__version__, "started_utc": stamp,
    }, indent=2))

    history, best_auc, best_epoch, stale = [], -1.0, -1, 0

    def evaluate(epoch, phase, train_loss):
        nonlocal best_auc, best_epoch, stale
        probs, y, mask, val_loss = predict(model, val_loader, device)
        tr_probs, tr_y, tr_mask, tr_loss = predict(model, train_eval_loader, device)
        val_auc = selection_score(y, probs, mask)
        tr_auc = selection_score(tr_y, tr_probs, tr_mask)
        row = {"epoch": epoch, "phase": phase, "train_loss_aug": train_loss,
               "train_loss_clean": tr_loss, "train_auroc_clean": tr_auc,
               "val_loss": val_loss, "val_auroc": val_auc}
        for i, task in enumerate(TASKS):
            row[f"val_auroc_{task}"] = task_auroc(y, probs, mask, i)
            row[f"train_auroc_{task}"] = task_auroc(tr_y, tr_probs, tr_mask, i)
        history.append(row)
        per_task = " ".join(f"{t} {row[f'val_auroc_{t}']:.4f}" for t in TASKS)
        log(f"epoch {epoch:2d} {phase:4s} train_loss {tr_loss:.4f} val_loss {val_loss:.4f} "
            f"val_auroc {val_auc:.4f} ({per_task}) gap {tr_auc - val_auc:+.4f}")
        if np.isfinite(val_auc) and val_auc > best_auc:
            best_auc, best_epoch, stale = val_auc, epoch, 0
            torch.save(model.state_dict(), run_dir / "best.pt")
        else:
            stale += 1

    # Phase 1: head only. The backbone stays in eval mode so its BatchNorm statistics
    # keep their ImageNet values while the new rows learn.
    model.freeze_backbone(True)
    opt = torch.optim.AdamW(model.head_parameters(), lr=cfg.lr_head, weight_decay=cfg.weight_decay)
    for epoch in range(1, cfg.epochs_head + 1):
        loss = train_epoch(model, train_loader, opt, scaler, device, cfg.label_smoothing,
                           backbone_eval=True)
        evaluate(epoch, "head", loss)

    # Phase 2: all layers, cosine schedule over the maximum length, early stopping.
    model.freeze_backbone(False)
    opt = torch.optim.AdamW([
        {"params": model.backbone.parameters(), "lr": cfg.lr_backbone},
        {"params": model.head_parameters(), "lr": cfg.lr_head},
    ], weight_decay=cfg.weight_decay)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, T_max=cfg.epochs_max * len(train_loader))
    stale = 0
    for i in range(1, cfg.epochs_max + 1):
        loss = train_epoch(model, train_loader, opt, scaler, device, cfg.label_smoothing, sched)
        evaluate(cfg.epochs_head + i, "full", loss)
        if stale >= cfg.patience:
            log(f"early stop: no better mean validation AUROC for {cfg.patience} epochs")
            break

    # Best checkpoint: final numbers and the shortcut check, per task.
    if best_epoch < 0:
        raise RuntimeError("no epoch produced a finite validation AUROC; the run is not usable")
    model.load_state_dict(torch.load(run_dir / "best.pt", map_location=device, weights_only=True))
    probs, y, mask, _ = predict(model, val_loader, device)
    masked_probs, _, _, _ = predict(model, val_loader, device, border=cfg.border_mask)
    pd.DataFrame(history).to_csv(run_dir / "history.csv", index=False)
    aspect = val_arr["meta"][:, 0] / val_arr["meta"][:, 1]
    val, shape, shortcut = {}, {}, {}
    for i, task in enumerate(TASKS):
        m = mask[:, i] > 0.5
        pd.DataFrame({"file": val_arr["files"][m], "label": y[m, i].astype(int),
                      "prob": probs[m, i]}).to_csv(run_dir / f"val_predictions_{task}.csv", index=False)
        val[task] = task_summary(y, probs, mask, i, seed=cfg.seed)
        shape[task] = shape_check(y[m, i], probs[m, i], aspect[m])
        shortcut[task] = {"border_masked": cfg.border_mask,
                          "val_auroc_masked": auroc(y[m, i], masked_probs[m, i]),
                          "drop": auroc(y[m, i], probs[m, i]) - auroc(y[m, i], masked_probs[m, i])}
    best_row = next(h for h in history if h["epoch"] == best_epoch)
    metrics = {
        "backbone": cfg.backbone, "seed": cfg.seed, "tasks": list(TASKS),
        "shape_jitter": cfg.shape_jitter, "sampler": cfg.sampler,
        "init_from": cfg.init_from or None,
        "selection_metric": "mean_per_task_val_auroc",
        "best_epoch": best_epoch, "epochs_run": len(history),
        "val": val,
        "fit": {
            "train_auroc_clean": best_row["train_auroc_clean"],
            "val_auroc": best_row["val_auroc"],
            "gap": best_row["train_auroc_clean"] - best_row["val_auroc"],
            "best_epoch_is_last": best_epoch == len(history),
        },
        "shape_check": shape,
        "shortcut_check": shortcut,
    }
    if val_src is not None and len(set(val_src)) > 1:
        metrics["val_by_source"] = {}
        for name in sorted(set(val_src)):
            for i, task in enumerate(TASKS):
                m = (val_src == name) & (mask[:, i] > 0.5)
                if m.sum() and 0 < y[m, i].sum() < m.sum():
                    metrics["val_by_source"].setdefault(name, {})[task] = clean_summary(
                        y[m, i], probs[m, i], seed=cfg.seed)
    (run_dir / "metrics.json").write_text(json.dumps(metrics, indent=2))
    try:
        from plot_curves import plot_run
        plot_run(run_dir)
    except ImportError:
        log("matplotlib not installed: curves.png skipped (run ml/train/plot_curves.py later)")
    log(json.dumps(metrics, indent=2))
    return run_dir, metrics


def main(argv=None):
    ap = argparse.ArgumentParser(description="Train one multi-task TB and pneumonia run.")
    ap.add_argument("--data", default="ml/data/processed/cxr_multitask_v1_cxr-pre-2")
    ap.add_argument("--runs", default="ml/runs")
    ap.add_argument("--backbone", default="efficientnet_lite0", choices=sorted(BACKBONES))
    ap.add_argument("--seed", type=int, default=1)
    ap.add_argument("--epochs-max", type=int, default=40)
    ap.add_argument("--no-pretrained", action="store_true")
    ap.add_argument("--init-from", default="", help="frozen TBNet run folder holding best.pt")
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--git-commit", default="unknown")
    ap.add_argument("--sampler", default="natural", choices=SAMPLERS)
    a = ap.parse_args(argv)
    cfg = Config(backbone=a.backbone, seed=a.seed, epochs_max=a.epochs_max,
                 pretrained=not a.no_pretrained, num_workers=a.workers, sampler=a.sampler,
                 init_from=a.init_from)
    run(cfg, a.data, a.runs, git_commit=a.git_commit)
    return 0


if __name__ == "__main__":
    sys.exit(main())
