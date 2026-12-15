"""Partial monitoring reference from the dataset manifests alone (no images, no Modal).

The two-task model trained on the train splits of shenzhen_v2 and rsna_v1 (combine_tasks joins
every train image of both). The manifests record each image's width and height, which is what
the prepared data's `meta` holds, so the aspect-ratio numbers match the Modal job exactly.

Written: aspect_ratio only. Width is left out on purpose: nearly every training image is
1024 wide, so a width PSI would read as steady for any phone photo.
Not written, because they need the images and the run: edge_energy, mean_brightness and the
TB validation score histogram. `ml/modal/train_app.py::reference_multitask` fills those in.

  uvx --with numpy python3 apps/pwa/scripts/make_reference_from_manifests.py
"""
import csv
import json
import sys
from pathlib import Path

import numpy as np

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from make_reference import decile_bins  # noqa: E402

REPO = HERE.parents[2]
SOURCES = ("shenzhen_v2", "rsna_v1")
RUN_ID = "efficientnet_lite0_multitask_seed2_20261208T012008Z"


def main():
    width, height, per = [], [], {}
    for name in SOURCES:
        n = 0
        with open(REPO / "ml" / "manifests" / name / "manifest.csv", newline="") as f:
            for r in csv.DictReader(f):
                if r["split"] != "train":  # train only: validation and test are never used here
                    continue
                width.append(float(r["width"]))
                height.append(float(r["height"]))
                n += 1
        per[name] = n
    w, h = np.array(width), np.array(height)
    ref = {
        "status": "set",
        "run_id": RUN_ID,
        "note": (
            f"Partial. Aspect ratio from {len(w)} training images ({per['shenzhen_v2']} Shenzhen v2, "
            f"{per['rsna_v1']} RSNA v1), taken from the dataset manifests. Width is left out: "
            f"{round(100 * float((w == 1024).mean()))}% of training images are 1024 wide, so it could not show drift. "
            "Edge energy, brightness and the TB validation score histogram are not set yet; they need the images and the run. Numbers only."
        ),
        "score_hist_validation": None,
        "inputs": {"aspect_ratio": decile_bins(w / h)},
    }
    out = REPO / "apps" / "pwa" / "public" / "config" / "reference.json"
    out.write_text(json.dumps(ref, indent=2) + "\n")
    print(f"wrote {out}")


if __name__ == "__main__":
    main()
