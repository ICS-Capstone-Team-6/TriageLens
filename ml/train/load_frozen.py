"""Load the frozen TB checkpoint as a starting point for new work (ADR-18; story E2-03).

The weights are never in git (Team Rules 6). Get best.pt and config.json from the team
(see docs/runbook/frozen-tb-checkpoint.md), then:

    python3 ml/train/load_frozen.py --run-dir ml/runs/frozen/efficientnet_lite0_seed1_20261021T114608Z

This checks the SHA-256, the preprocessing version and the backbone, loads the weights
into TBNet and runs one blank input to show the output shapes. It reads no images.

A model fine-tuned from these weights is a new model: new run ID, full re-validation,
and new thresholds from validation data (the v1 thresholds file is bound to this hash).
"""

import argparse
import hashlib
import json
from pathlib import Path

FROZEN_RUN_ID = "efficientnet_lite0_seed1_20261021T114608Z"
FROZEN_SHA256 = "014f51ef1bbba998f090143581e3cda421be6a076d3dee6e8c6e7cc6e3b330bb"
FROZEN_BACKBONE = "efficientnet_lite0"
MODAL_PATH = f"triagelens-runs:/bakeoff/{FROZEN_RUN_ID}/"  # Chelsea's Modal workspace only


class CheckpointError(Exception):
    """The file is not the frozen checkpoint, or its config does not match this code."""


def sha256_of(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def verify(run_dir, expected_sha256=FROZEN_SHA256):
    """Check best.pt and config.json in run_dir. Returns the config. No torch needed."""
    run_dir = Path(run_dir)
    ckpt, cfg_path = run_dir / "best.pt", run_dir / "config.json"
    for p in (ckpt, cfg_path):
        if not p.exists():
            raise CheckpointError(f"missing {p}")
    got = sha256_of(ckpt)
    if got != expected_sha256.lower():
        raise CheckpointError(f"{ckpt} has SHA-256 {got[:12]}..., expected {expected_sha256[:12]}...")
    cfg = json.loads(cfg_path.read_text())
    from preprocess import check_preprocessing  # refuses a run made for another input contract
    try:
        check_preprocessing(cfg)
    except ValueError as e:
        raise CheckpointError(str(e)) from e
    if cfg.get("backbone") != FROZEN_BACKBONE:
        raise CheckpointError(f"config backbone is {cfg.get('backbone')!r}, expected {FROZEN_BACKBONE!r}")
    return cfg


def load_frozen(run_dir, expected_sha256=FROZEN_SHA256, device="cpu"):
    """Verify, then return (TBNet in eval mode with the frozen weights, config)."""
    import torch

    from models import TBNet

    cfg = verify(run_dir, expected_sha256)
    model = TBNet(cfg["backbone"], pretrained=False)
    state = torch.load(Path(run_dir) / "best.pt", map_location=device, weights_only=True)
    model.load_state_dict(state, strict=True)
    return model.to(device).eval(), cfg


def main():
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--run-dir", default=f"ml/runs/frozen/{FROZEN_RUN_ID}")
    args = ap.parse_args()

    import torch

    from preprocess import load_spec

    model, cfg = load_frozen(args.run_dir)
    size = load_spec()["input_size"]
    with torch.no_grad():
        logit, fmap = model(torch.zeros(1, 3, size, size), return_features=True)
    print(json.dumps({
        "run_id": FROZEN_RUN_ID, "sha256_ok": True, "preprocess_spec": cfg["preprocess_spec"],
        "backbone": cfg["backbone"], "code_commit_of_run": cfg.get("git_commit"),
        "input": [1, 3, size, size], "logit_shape": list(logit.shape), "feature_map_shape": list(fmap.shape),
        "head": {"fc.weight": list(model.fc.weight.shape), "fc.bias": list(model.fc.bias.shape)},
    }, indent=2))


if __name__ == "__main__":
    main()
