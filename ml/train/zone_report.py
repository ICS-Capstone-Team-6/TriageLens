"""Zone counts from saved test predictions (E6-01, E11-01).

Reads a predictions CSV with columns `file,task,label,prob_fp32,aspect` (made by
`evaluate.py`) and a v2 per-condition thresholds file, applies the raw sigmoid cuts
exactly as the app does (low risk strictly below screen-out, refer at or above refer,
so a tie at the screen-out cut is unsure), and prints the zone table with Wilson 95%
intervals.

    python ml/train/zone_report.py \
        --predictions ml/runs/eval_multitask/predictions_combined_test.csv \
        --thresholds ml/runs/calibration/thresholds-multitask.json

The point of this script is reproducibility: the internal-test zone table recorded in
`ml/train/README.md` can be recomputed from the saved predictions and the frozen cuts.
The cuts themselves are chosen on validation only. Any number produced after a later
change to the cuts is post hoc.
"""

import argparse
import csv
import hashlib
import json
import math
import sys
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parent))
from zones import wilson  # noqa: E402

ZONES = ("low_risk", "unsure", "refer")


def load_predictions(path):
    with open(path, newline="", encoding="utf-8") as f:
        rows = list(csv.DictReader(f))
    need = {"task", "label", "prob_fp32"}
    missing = need - set(rows[0].keys() if rows else ())
    if missing:
        raise ValueError(f"{path}: missing columns {sorted(missing)}")
    out = {}
    for i, r in enumerate(rows, start=2):
        label, p = int(r["label"]), float(r["prob_fp32"])
        if label not in (0, 1):
            raise ValueError(f"{path}:{i}: label must be 0 or 1, got {label}")
        if not math.isfinite(p):
            raise ValueError(f"{path}:{i}: probability is not finite ({r['prob_fp32']!r}); "
                             "the app gives no zone for a non-finite score")
        out.setdefault(r["task"], []).append((label, p))
    return out


def load_cuts(path):
    t = json.loads(Path(path).read_text())
    if t.get("version") != "v2-multitask":
        raise ValueError(f"{path}: expected a v2-multitask file, got {t.get('version')!r}")
    if t.get("probability_space", "raw_sigmoid") != "raw_sigmoid":
        raise ValueError(f"{path}: the app applies raw sigmoid cuts; file says {t.get('probability_space')!r}")
    cuts = {}
    for task, c in t["conditions"].items():
        lo, hi = float(c["screen_out_probability"]), float(c["refer_probability"])
        if not 0 < lo < hi < 1:
            raise ValueError(f"{path}: {task} needs 0 < screen-out < refer < 1")
        cuts[task] = (lo, hi)
    return t, cuts


def zone(p, lo, hi):
    # Same as apps/pwa/src/lib/triage.ts: refer at or above refer, low risk strictly
    # below screen-out; a score exactly on the screen-out cut is unsure (a tie goes
    # toward refer, never toward reassurance).
    return "refer" if p >= hi else ("low_risk" if p < lo else "unsure")


def table_for(rows, lo, hi):
    counts = {z: {"pos": 0, "normal": 0} for z in ZONES}
    for label, p in rows:
        counts[zone(p, lo, hi)]["pos" if label == 1 else "normal"] += 1
    n_pos = sum(c["pos"] for c in counts.values())
    n_normal = sum(c["normal"] for c in counts.values())
    caught = n_pos - counts["low_risk"]["pos"]
    not_referred = n_normal - counts["refer"]["normal"]
    unsure = sum(counts["unsure"].values())
    return {
        "counts": counts,
        "n_pos": n_pos,
        "n_normal": n_normal,
        "unsure_share": unsure / max(n_pos + n_normal, 1),
        "sensitivity": caught / max(n_pos, 1),
        "sensitivity_ci95": wilson(caught, n_pos),
        "specificity": not_referred / max(n_normal, 1),
        "specificity_ci95": wilson(not_referred, n_normal),
    }


def fmt_pair(ci):
    return f"[{ci[0]:.3f}, {ci[1]:.3f}]"


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--predictions", required=True)
    ap.add_argument("--thresholds", required=True)
    args = ap.parse_args(argv)

    preds = load_predictions(args.predictions)
    thr, cuts = load_cuts(args.thresholds)
    sha = hashlib.sha256(Path(args.thresholds).read_bytes()).hexdigest()
    print(f"Predictions: {args.predictions}")
    print(f"Thresholds: {args.thresholds} version {thr.get('version')} run {thr.get('run_id')}")
    print(f"Thresholds SHA-256: {sha}")
    print()
    print("| Task | Low risk (pos / normal) | Unsure (pos / normal) | Refer (pos / normal) | Not-sure share | Screen-out sensitivity | Refer specificity |")
    print("| --- | --- | --- | --- | --- | --- | --- |")
    for task, (lo, hi) in cuts.items():
        if task not in preds:
            raise ValueError(f"no predictions for task {task!r}")
        r = table_for(preds[task], lo, hi)
        c = r["counts"]
        print(f"| {task} | {c['low_risk']['pos']} / {c['low_risk']['normal']} | "
              f"{c['unsure']['pos']} / {c['unsure']['normal']} | "
              f"{c['refer']['pos']} / {c['refer']['normal']} | "
              f"{r['unsure_share'] * 100:.1f}% | "
              f"{r['sensitivity'] * 100:.1f}% {fmt_pair(r['sensitivity_ci95'])} | "
              f"{r['specificity'] * 100:.1f}% {fmt_pair(r['specificity_ci95'])} |")
    extra = set(preds) - set(cuts)
    if extra:
        raise ValueError(f"predictions for tasks with no cuts: {sorted(extra)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
