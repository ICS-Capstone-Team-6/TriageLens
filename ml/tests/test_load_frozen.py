"""Tests for the frozen-checkpoint loader (ADR-18; E2-03).

The checks run without torch. The load test uses random weights in a temp folder: no
download and no real data.
"""

import importlib.util
import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "train"))

import load_frozen  # noqa: E402
from load_frozen import CheckpointError, sha256_of, verify  # noqa: E402

HAS_DEPS = all(importlib.util.find_spec(m) for m in ("torch", "timm"))
GOOD_CFG = {"backbone": "efficientnet_lite0", "preprocess_spec": "cxr-pre-2", "seed": 1}


def make_run(d, cfg=GOOD_CFG, payload=b"not real weights"):
    d = Path(d)
    (d / "best.pt").write_bytes(payload)
    (d / "config.json").write_text(json.dumps(cfg))
    return d


class TestVerify(unittest.TestCase):
    def test_matching_hash_and_config_pass(self):
        with tempfile.TemporaryDirectory() as t:
            run = make_run(t)
            self.assertEqual(verify(run, sha256_of(run / "best.pt"))["seed"], 1)

    def test_wrong_hash_is_refused(self):
        with tempfile.TemporaryDirectory() as t:
            with self.assertRaisesRegex(CheckpointError, "SHA-256"):
                verify(make_run(t))  # default is the real frozen hash

    def test_other_preprocessing_is_refused(self):
        with tempfile.TemporaryDirectory() as t:
            run = make_run(t, {**GOOD_CFG, "preprocess_spec": "cxr-pre-1"})
            with self.assertRaisesRegex(CheckpointError, "preprocessing"):
                verify(run, sha256_of(run / "best.pt"))

    def test_other_backbone_is_refused(self):
        with tempfile.TemporaryDirectory() as t:
            run = make_run(t, {**GOOD_CFG, "backbone": "mobilenetv3_large"})
            with self.assertRaisesRegex(CheckpointError, "backbone"):
                verify(run, sha256_of(run / "best.pt"))

    def test_missing_config_is_refused(self):
        with tempfile.TemporaryDirectory() as t:
            (Path(t) / "best.pt").write_bytes(b"x")
            with self.assertRaisesRegex(CheckpointError, "missing"):
                verify(t, sha256_of(Path(t) / "best.pt"))

    def test_constants_match_the_thresholds_file(self):
        # The shipped thresholds are bound to this exact checkpoint (ADR-27).
        root = Path(__file__).resolve().parents[2]
        t = json.loads((root / "apps/pwa/public/config/thresholds.json").read_text())
        self.assertEqual(t["run_id"], load_frozen.FROZEN_RUN_ID)
        self.assertEqual(t["checkpoint_sha256"].lower(), load_frozen.FROZEN_SHA256)


@unittest.skipUnless(HAS_DEPS, "ml/requirements-train.txt not installed")
class TestLoad(unittest.TestCase):
    def test_loads_weights_strictly(self):
        import torch

        from models import TBNet

        src = TBNet("efficientnet_lite0", pretrained=False).eval()
        with tempfile.TemporaryDirectory() as t:
            run = make_run(t)
            torch.save(src.state_dict(), Path(t) / "best.pt")
            model, _ = load_frozen.load_frozen(run, sha256_of(Path(t) / "best.pt"))
            x = torch.randn(1, 3, 64, 64)
            with torch.no_grad():
                self.assertTrue(torch.allclose(model(x), src(x)))


if __name__ == "__main__":
    unittest.main()
