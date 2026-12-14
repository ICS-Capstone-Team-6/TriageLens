"""Tests for the two-task calibration schema (E6-01). Synthetic scores only."""

import importlib.util
import sys
import unittest
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "train"))

# The calibration module imports models, which imports timm. The light CI job installs
# ml/requirements.txt only, so skip here instead of failing the pipeline (same pattern as
# test_dr_model.py).
HAS_DEPS = all(importlib.util.find_spec(m) for m in ("torch", "timm"))
if not HAS_DEPS:
    raise unittest.SkipTest("ml/requirements-train.txt not installed")

import calibrate_multitask as cm  # noqa: E402
from calibrate import build  # noqa: E402


def fake_results():
    rng = np.random.default_rng(0)
    y = np.r_[np.ones(100, int), np.zeros(100, int)]
    # Overlapping distributions: the 95% tails must overlap for the two cuts not to cross.
    logit = np.r_[rng.normal(1, 2, 100), rng.normal(-1, 2, 100)]
    r = build(y, logit)
    return {"tb": {**r, "n": 200, "n_positive": 100},
            "pneumonia": {**r, "n": 200, "n_positive": 100}}


class TestThresholdsFile(unittest.TestCase):
    def test_one_condition_block_per_task(self):
        f = cm.thresholds_file(
            fake_results(), "run1", "abc123",
            {"tb": {"n": 200, "n_positive": 100}, "pneumonia": {"n": 200, "n_positive": 100}})
        self.assertEqual(f["version"], "v2-multitask")
        self.assertEqual(f["probability_space"], "raw_sigmoid")
        self.assertEqual(set(f["conditions"]), {"tb", "pneumonia"})
        self.assertEqual(f["checkpoint_sha256"], "abc123")
        self.assertIsNone(f["model_sha256"])
        for task in ("tb", "pneumonia"):
            c = f["conditions"][task]
            self.assertLess(c["screen_out_probability"], c["refer_probability"])
            self.assertGreater(c["calibration"]["temperature"], 0)
            self.assertIn("ece_10_bins", c["calibration"])
            self.assertEqual(c["validation"]["n"], 200)
            self.assertEqual(c["validation"]["n_positive"], 100)
            self.assertIn("counts", c["validation"])

    def test_checkpoint_hash_is_required(self):
        with self.assertRaises(ValueError):
            cm.thresholds_file(fake_results(), "run1", None,
                               {"tb": {"n": 1, "n_positive": 1}})


if __name__ == "__main__":
    unittest.main()
