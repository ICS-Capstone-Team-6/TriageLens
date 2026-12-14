"""Calibrate the frozen two-task model and propose per-condition thresholds (E6-01, E2-03).

Reads only the combined validation split (TRD 9.6, ML-CALIB-01/02). Fits one temperature
per task, sets two cuts per task by the 95% rules (ADR-20), and reports per-task ECE and
reliability. It writes:

- <out>/calibration_multitask_report.json, reliability_<task>.png (git-ignored run folder)
- a proposed per-condition thresholds file under <out> by default
  (<out>/thresholds-multitask.json), version v2-multitask. Pass --thresholds
  apps/pwa/public/config/thresholds-multitask.json only when publishing it to the app.

The app still reads the single-condition `thresholds.json`; E8-05 switches it to this
schema and E5-02 fills `model_sha256` after the ONNX export. Zone cuts stay on the raw
sigmoid scale the app uses, with the temperature and calibrated cuts stored beside them
(ADR-27). The rule is the same per task: screen-out keeps at least 95% of validation
positives out of low risk, and refer keeps at least 95% of validation normals below it.

Usage (from the repo root, with ml/requirements-train.txt installed):
    python3 ml/train/calibrate_multitask.py --run-dir <run> --check   # print only
    python3 ml/train/calibrate_multitask.py --run-dir <run>           # write report + file
"""

import argparse
import datetime
import hashlib
import json
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
import calibration as cal  # noqa: E402
from calibrate import ECE_TARGET, SENS, SPEC, build  # noqa: E402
from models import TASKS  # noqa: E402

VERSION = "v2-multitask"


def val_logits(run_dir, data_dir):
    """Per-task validation labels and logits, from the combined folder's val split."""
    import torch

    from data import load_split
    from models import ChestNet
    from preprocess import check_preprocessing, load_spec, normalize

    run_dir, data_dir = Path(run_dir), Path(data_dir)
    cfg = json.loads((run_dir / "config.json").read_text())
    check_preprocessing(cfg, [data_dir])
    model = ChestNet(cfg["backbone"], pretrained=False)
    model.load_state_dict(torch.load(run_dir / "best.pt", map_location="cpu", weights_only=True))
    model.eval()
    val = load_split(data_dir, "val")
    if "mask" not in val or val["y"].ndim != 2:
        raise ValueError(f"{data_dir}/val.npz has no two-task y/mask; "
                         "build it with combine_data.combine_tasks")
    spec = load_spec()
    out = []
    with torch.no_grad():
        for i in range(0, len(val["x"]), 32):
            out.append(model(torch.from_numpy(normalize(val["x"][i:i + 32], spec))).numpy())
    logits = np.concatenate(out).astype(np.float64)
    tasks = {}
    for i, task in enumerate(TASKS):
        m = val["mask"][:, i] > 0
        tasks[task] = {"y": val["y"][m, i].astype(int), "logit": logits[m, i],
                       "n": int(m.sum()), "n_positive": int(val["y"][m, i].sum())}
    return tasks, cfg


def thresholds_file(results, run_name, checkpoint_sha, counts):
    """The proposed v2 file: one set of cuts and calibration data per condition."""
    if not checkpoint_sha:
        raise ValueError("a checkpoint SHA-256 is required")
    conditions = {}
    for task, r in results.items():
        c, z = r["cuts"], r["zones"]
        conditions[task] = {
            "rule": {
                "screen_out": (f"halfway below the lowest score that keeps sensitivity >= {SENS} "
                               "on validation (E6-01, ADR-20 rule)"),
                "refer": (f"halfway above the highest score that keeps specificity >= {SPEC} "
                          "on validation (E6-01, ADR-20 rule)"),
            },
            "screen_out_probability": round(c["screen_out_probability"], 6),
            "refer_probability": round(c["refer_probability"], 6),
            "calibration": {
                "method": "temperature scaling on validation logits (ADR-8)",
                "temperature": round(r["temperature"], 4),
                "calibrated_screen_out_probability": round(c["calibrated_screen_out_probability"], 6),
                "calibrated_refer_probability": round(c["calibrated_refer_probability"], 6),
                "ece_10_bins": {
                    "before": round(r["ece"]["10_bins"]["raw"], 4),
                    "after": round(r["ece"]["10_bins"]["calibrated"], 4),
                    "after_ci95": [round(v, 4) for v in r["ece"]["10_bins"]["calibrated_ci95"]],
                },
                "ece_target": ECE_TARGET,
                "ece_target_met": r["ece"]["10_bins"]["calibrated"] <= ECE_TARGET,
                "for_display": False,
                "note": ("Zones use the raw cuts; the calibrated values are the same cuts on the "
                         "calibrated scale. Not for display to health workers until the ECE target "
                         "is met on more validation data (ADR-27)."),
            },
            "validation": {
                "n": counts[task]["n"], "n_positive": counts[task]["n_positive"],
                "screen_out": z["screen_out"], "refer": z["refer"], "counts": z["counts"],
                "not_sure_share": round(z["unsure_share"], 3),
            },
        }
    return {
        "version": VERSION,
        "status": "set",
        "run_id": run_name,
        "split": "combined validation (Shenzhen TB and RSNA pneumonia)",
        "probability_space": "raw_sigmoid",
        "conditions": conditions,
        "model_sha256": None,
        "checkpoint_sha256": checkpoint_sha,
        "signature": None,
        "signature_note": ("Signing (ADR-11) is deferred to E2-05. The file is bound to the "
                           "checkpoint by checkpoint_sha256; model_sha256 is filled by E5-02."),
        "created_utc": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
    }


def plot_task(result, path, task):
    try:
        import matplotlib
        matplotlib.use("Agg")
        import matplotlib.pyplot as plt
    except ImportError:
        return None
    fig, ax = plt.subplots(figsize=(5, 5))
    ax.plot([0, 1], [0, 1], color="0.6", lw=1, label="perfectly calibrated")
    for key, style in (("raw", "o--"), ("calibrated", "s-")):
        rows = [r for r in result["reliability_10_bins"][key] if r[2]]
        ax.plot([r[3] for r in rows], [r[4] for r in rows], style,
                label=f"{key} (ECE {result['ece']['10_bins'][key]:.3f})")
    ax.set_xlabel("mean predicted probability (bin)")
    ax.set_ylabel(f"share of {task} films (bin)")
    ax.set_title(f"Reliability, {task} validation (T = {result['temperature']:.2f})")
    ax.legend(loc="upper left", fontsize=8)
    fig.tight_layout()
    fig.savefig(path, dpi=120)
    plt.close(fig)
    return path


def calibrate(run_dir, data_dir):
    """Fit both tasks. Returns (per-task results with counts, checkpoint SHA, config)."""
    tasks, cfg = val_logits(run_dir, data_dir)
    results = {}
    for task in TASKS:
        if task not in tasks:
            raise ValueError(f"no validation rows for task {task!r}")
        t = tasks[task]
        results[task] = {**build(t["y"], t["logit"]),
                         "n": t["n"], "n_positive": t["n_positive"]}
    checkpoint_sha = hashlib.sha256((Path(run_dir) / "best.pt").read_bytes()).hexdigest()
    return results, checkpoint_sha, cfg


def run(run_dir, data_dir, out_dir, thresholds_path=None, write_thresholds=True):
    """Compute, write the report and plots, and optionally the proposed thresholds file."""
    run_dir, out = Path(run_dir), Path(out_dir)
    results, checkpoint_sha, cfg = calibrate(run_dir, data_dir)
    counts = {task: {"n": r["n"], "n_positive": r["n_positive"]} for task, r in results.items()}
    tfile = thresholds_file(results, run_dir.name, checkpoint_sha, counts)
    out.mkdir(parents=True, exist_ok=True)
    report = {"run": run_dir.name, "checkpoint_sha256": checkpoint_sha,
              "dataset_version_hash": cfg.get("dataset_version_hash"), "split": "val",
              "tasks": {task: {k: v for k, v in r.items() if k not in ("y", "logit")}
                        for task, r in results.items()}}
    (out / "calibration_multitask_report.json").write_text(json.dumps(report, indent=2))
    for task, r in results.items():
        plot_task(r, out / f"reliability_{task}.png", task)
    if write_thresholds:
        path = Path(thresholds_path) if thresholds_path else out / "thresholds-multitask.json"
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(tfile, indent=2) + "\n")
        report["thresholds_file"] = str(path)
    return report, tfile


def _summary(results):
    return {task: {"temperature": r["temperature"], "cuts": r["cuts"],
                   "zones": r["zones"]["counts"], "ece": r["ece"]} for task, r in results.items()}


def main(argv=None):
    ap = argparse.ArgumentParser(description="Calibrate the frozen two-task model; propose per-condition thresholds.")
    ap.add_argument("--run-dir", required=True)
    ap.add_argument("--data", default="ml/data/processed/cxr_multitask_v1_cxr-pre-2")
    ap.add_argument("--out", default=None, help="default: ml/runs/calibration/<run>")
    ap.add_argument("--thresholds", default=None,
                    help="default: <out>/thresholds-multitask.json; pass "
                         "apps/pwa/public/config/thresholds-multitask.json only when publishing")
    ap.add_argument("--check", action="store_true", help="compute and print only; write nothing")
    a = ap.parse_args(argv)
    if a.check:
        results, _, _ = calibrate(Path(a.run_dir), Path(a.data))
        print(json.dumps(_summary(results), indent=2))
        return 0
    out = a.out or f"ml/runs/calibration/{Path(a.run_dir).name}"
    report, _ = run(a.run_dir, a.data, out, a.thresholds)
    print(json.dumps(_summary(report["tasks"]), indent=2))
    print(f"\nWrote {a.thresholds} ({VERSION}) and {out}/calibration_multitask_report.json")
    return 0


if __name__ == "__main__":
    sys.exit(main())
