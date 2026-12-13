"""Tests for the DR model head and loss (story E3-02).

Skipped when torch or timm is not installed, as in the light CI job. Run them where
ml/requirements-train.txt is installed. Random weights and synthetic data only.
"""

import importlib.util
import sys
import unittest
from pathlib import Path

import numpy as np

HAS_TORCH = all(importlib.util.find_spec(m) for m in ("torch", "timm"))

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "train"))
import ordinal  # noqa: E402


@unittest.skipUnless(HAS_TORCH, "ml/requirements-train.txt not installed")
class TestDRNet(unittest.TestCase):
    def test_both_backbones_give_four_step_logits_and_a_feature_map(self):
        import torch

        from dr_model import DRNet
        from models import BACKBONES

        for name in BACKBONES:
            model = DRNet(name, pretrained=False).eval()
            with torch.no_grad():
                logits, fmap = model(torch.zeros(2, 3, 384, 384), return_features=True)  # TRD 10.6 input
                cam = model.cam(fmap)
            self.assertEqual(tuple(logits.shape), (2, ordinal.N_STEPS), name)
            self.assertEqual(tuple(cam.shape), (2, fmap.shape[2], fmap.shape[3]), name)

    def test_cam_mean_plus_bias_gives_every_step_logit(self):
        # ADR-9: one map for all steps, because the weight is shared
        import torch

        from dr_model import DRNet

        torch.manual_seed(0)
        model = DRNet("efficientnet_lite0", pretrained=False).eval()
        with torch.no_grad():
            logits, fmap = model(torch.randn(2, 3, 128, 128), return_features=True)
            from_cam = model.cam(fmap).mean(dim=(1, 2))[:, None] + model.head.biases()[None, :]
        torch.testing.assert_close(from_cam, logits, rtol=1e-4, atol=1e-4)

    def test_unknown_backbone_refused(self):
        from dr_model import DRNet

        with self.assertRaises(ValueError):
            DRNet("resnet50", pretrained=False)


@unittest.skipUnless(HAS_TORCH, "ml/requirements-train.txt not installed")
class TestCoralHead(unittest.TestCase):
    def test_biases_never_increase_whatever_the_raw_values(self):
        import torch

        from dr_model import CoralHead

        head = CoralHead(8)
        for seed in range(20):
            torch.manual_seed(seed)
            with torch.no_grad():
                head.first_bias.normal_(0, 5)
                head.raw_gaps.normal_(0, 10)  # includes large negative raw values
            b = head.biases()
            self.assertTrue(torch.all(b[1:] <= b[:-1]), seed)

    def test_grade_probabilities_never_negative(self):
        import torch

        from dr_model import CoralHead

        torch.manual_seed(1)
        head = CoralHead(16)
        with torch.no_grad():
            head.raw_gaps.normal_(0, 10)
            z = head(torch.randn(500, 16) * 10).numpy()
        self.assertTrue(np.all(ordinal.grade_probabilities(z) >= -1e-9))

    def test_set_priors_starts_at_the_training_grade_mix(self):
        import torch

        from dr_model import CoralHead

        grades = np.array([0] * 70 + [1] * 10 + [2] * 12 + [3] * 5 + [4] * 3)
        priors = ordinal.step_priors(grades)
        head = CoralHead(4)
        head.set_priors(priors)
        with torch.no_grad():
            head.fc.weight.zero_()  # no image information: the output is the prior alone
            p = torch.sigmoid(head(torch.randn(3, 4))).numpy()
        np.testing.assert_allclose(p, np.tile(priors, (3, 1)), atol=1e-4)

    def test_set_priors_refuses_rising_or_wrong_length(self):
        from dr_model import CoralHead

        head = CoralHead(4)
        for bad in ([0.2, 0.5, 0.1, 0.05], [0.5, 0.3, 0.1]):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                head.set_priors(bad)

    def test_head_learns_an_ordinal_signal(self):
        # one informative feature; the head alone must recover the grade order
        import torch

        from dr_model import CoralHead, coral_loss

        torch.manual_seed(0)
        rng = np.random.default_rng(0)
        g = rng.integers(0, 5, 400)
        x = torch.tensor(np.c_[g + rng.normal(0, 0.3, 400), rng.normal(0, 1, (400, 3))], dtype=torch.float32)
        y = torch.tensor(g)
        head = CoralHead(4)
        opt = torch.optim.Adam(head.parameters(), lr=0.05)
        for _ in range(300):
            opt.zero_grad()
            coral_loss(head(x), y).backward()
            opt.step()
        with torch.no_grad():
            pred = ordinal.predicted_grade(head(x).numpy())
        self.assertGreater(ordinal.quadratic_weighted_kappa(g, pred), 0.9)


@unittest.skipUnless(HAS_TORCH, "ml/requirements-train.txt not installed")
class TestCoralLoss(unittest.TestCase):
    def test_matches_binary_cross_entropy_by_hand(self):
        import torch

        from dr_model import coral_loss

        z = torch.tensor([[2.0, 0.5, -1.0, -3.0], [-1.0, -2.0, -2.5, -4.0]])
        g = torch.tensor([2, 0])
        t = torch.tensor(ordinal.step_targets(g.numpy()))
        p = torch.sigmoid(z)
        by_hand = -(t * torch.log(p) + (1 - t) * torch.log(1 - p)).mean()
        torch.testing.assert_close(coral_loss(z, g), by_hand)

    def test_confident_right_answers_cost_almost_nothing(self):
        import torch

        from dr_model import coral_loss

        g = torch.tensor([0, 1, 2, 3, 4])
        z = torch.tensor((ordinal.step_targets(g.numpy()) * 2 - 1) * 20)
        self.assertLess(coral_loss(z, g).item(), 1e-6)
        self.assertGreater(coral_loss(-z, g).item(), 10)

    def test_smoothing_raises_the_floor(self):
        import torch

        from dr_model import coral_loss

        g = torch.tensor([0, 4])
        z = torch.tensor((ordinal.step_targets(g.numpy()) * 2 - 1) * 20)
        self.assertGreater(coral_loss(z, g, smoothing=0.1).item(), coral_loss(z, g).item())

    def test_step_weights_stress_one_step(self):
        import torch

        from dr_model import coral_loss

        g = torch.tensor([2])
        z = torch.tensor([[5.0, -5.0, -5.0, -5.0]])  # wrong only at the referable step
        plain = coral_loss(z, g).item()
        stressed = coral_loss(z, g, step_weights=[1, 3, 1, 1]).item()
        self.assertGreater(stressed, plain)

    def test_bad_inputs_refused(self):
        import torch

        from dr_model import coral_loss

        with self.assertRaises(ValueError):
            coral_loss(torch.zeros(2, 5), torch.tensor([0, 1]))
        with self.assertRaises(ValueError):
            coral_loss(torch.zeros(2, 4), torch.tensor([0, 5]))

    def test_empty_batch_is_rejected_before_reduction(self):
        import torch

        from dr_model import coral_loss

        with self.assertRaisesRegex(ValueError, "non-empty batch"):
            coral_loss(torch.empty(0, 4), torch.empty(0, dtype=torch.long))

    def test_grades_must_be_one_integer_per_row(self):
        # PR #155 review: fractional grades and NaN used to become 0/1 targets silently
        import torch

        from dr_model import coral_loss

        z = torch.zeros(2, 4)
        bad = {
            "fractional": torch.tensor([1.5, 2.0]),
            "nan": torch.tensor([float("nan"), 1.0]),
            "whole floats": torch.tensor([1.0, 2.0]),
            "boolean": torch.tensor([True, False]),
            "too few": torch.tensor([1]),
            "too many": torch.tensor([1, 2, 3]),
            "2-D": torch.tensor([[1], [2]]),
            "negative": torch.tensor([-1, 2]),
        }
        for name, g in bad.items():
            with self.subTest(name), self.assertRaises(ValueError):
                coral_loss(z, g)
        for dtype in (torch.int64, torch.int32, torch.uint8):
            with self.subTest(dtype=dtype):
                self.assertTrue(torch.isfinite(coral_loss(z, torch.tensor([0, 4], dtype=dtype))))

    def test_step_weights_must_be_four_finite_non_negative_with_positive_sum(self):
        # PR #155 review: all-zero weights used to give a NaN loss
        import torch

        from dr_model import coral_loss

        z, g = torch.zeros(1, 4), torch.tensor([2])
        for bad in ([0, 0, 0, 0], [1, -1, 1, 1], [1, float("nan"), 1, 1], [1, float("inf"), 1, 1], [1, 1, 1], [[1, 1, 1, 1]]):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                coral_loss(z, g, step_weights=bad)
        # a zero on some steps is fine while the sum stays positive
        self.assertTrue(torch.isfinite(coral_loss(z, g, step_weights=[0, 1, 0, 0])))


if __name__ == "__main__":
    unittest.main()
