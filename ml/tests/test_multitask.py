"""Tests for the two-task chest X-ray path (story E2-03). Synthetic data only.

The training tests are skipped when torch or timm is not installed, as in the light CI job.
"""

import contextlib
import importlib.util
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path

import numpy as np
import pandas as pd

HAS_TORCH = all(importlib.util.find_spec(m) for m in ("torch", "timm", "torchvision", "matplotlib"))

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "train"))
sys.path.insert(0, str(Path(__file__).resolve().parent))

import combine_data  # noqa: E402
import prepare_data  # noqa: E402
from test_train_core import make_raw  # noqa: E402


def prepared_pair(root):
    """Two single-task prepared sources: Shenzhen-style TB and RSNA-style pneumonia."""
    sz = make_raw(root / "sz_raw", n=40, seed=1)
    pn = make_raw(root / "pneu_raw", n=40, seed=2)
    prepare_data.prepare(root / "sz_raw", sz, root / "sz", workers=1)
    prepare_data.prepare(root / "pneu_raw", pn, root / "pneu", workers=1)
    return {"shenzhen": ("tb", root / "sz"), "rsna": ("pneumonia", root / "pneu")}


class TestCombineTasks(unittest.TestCase):
    def test_each_source_fills_only_its_own_column(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            sources = prepared_pair(root)
            report = combine_data.combine_tasks(sources, root / "combined")
            self.assertEqual(report["tasks"], ["tb", "pneumonia"])
            for split in prepare_data.SPLITS:
                with np.load(root / "combined" / f"{split}.npz") as z:
                    src, y, mask = z["source"], z["y"], z["mask"]
                    self.assertEqual(y.shape, (len(src), 2))
                    self.assertEqual(mask.shape, y.shape)
                    tb, pn = src == "shenzhen", src == "rsna"
                    self.assertTrue((mask[tb, 0] == 1).all())
                    self.assertTrue((mask[tb, 1] == 0).all())
                    self.assertTrue((mask[pn, 1] == 1).all())
                    self.assertTrue((mask[pn, 0] == 0).all())
                    # the label sits in the column its source owns
                    with np.load(root / "sz" / f"{split}.npz") as s:
                        self.assertTrue(np.array_equal(y[tb, 0], s["y"]))
                    with np.load(root / "pneu" / f"{split}.npz") as p:
                        self.assertTrue(np.array_equal(y[pn, 1], p["y"]))
                self.assertIn("by_task", report["splits"][split])

    def test_cli_builds_the_two_task_layout(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            sources = prepared_pair(root)
            out = root / "out"
            with contextlib.redirect_stdout(io.StringIO()):  # main prints the report
                code = combine_data.main([
                    "--multitask", "--out", str(out),
                    f"shenzhen=tb:{sources['shenzhen'][1]}",
                    f"rsna=pneumonia:{sources['rsna'][1]}",
                ])
            self.assertEqual(code, 0)
            saved = json.loads((out / "prepare_report.json").read_text())
            self.assertEqual(saved["tasks"], ["tb", "pneumonia"])
            with np.load(out / "train.npz") as z:
                self.assertEqual(z["mask"].shape[1], 2)

    def test_task_mapping_changes_the_version_hash(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            sources = prepared_pair(root)
            a = combine_data.combine_tasks(sources, root / "a")
            swapped = {"shenzhen": ("pneumonia", sources["shenzhen"][1]),
                       "rsna": ("tb", sources["rsna"][1])}
            b = combine_data.combine_tasks(swapped, root / "b")
            self.assertNotEqual(a["dataset_version_hash"], b["dataset_version_hash"])

    def test_unknown_task_is_refused(self):
        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            sources = prepared_pair(root)
            sources["rsna"] = ("dr", root / "pneu")
            with self.assertRaisesRegex(ValueError, "expected one of"):
                combine_data.combine_tasks(sources, root / "combined")


@unittest.skipUnless(HAS_TORCH, "ml/requirements-train.txt not installed")
class TestTwoTaskModel(unittest.TestCase):
    def test_two_logits_and_a_cam_per_condition(self):
        import torch

        from models import TASKS, ChestNet

        model = ChestNet("mobilenetv3_large", pretrained=False).eval()
        with torch.no_grad():
            logits, fmap = model(torch.zeros(2, 3, 320, 320), return_features=True)
            self.assertEqual(tuple(logits.shape), (2, len(TASKS)))
            for i in range(len(TASKS)):
                cam = model.cam(fmap, task=i)
                self.assertEqual(tuple(cam.shape), (2, fmap.shape[2], fmap.shape[3]))
                self.assertTrue(torch.allclose(logits[:, i], cam.mean(dim=(1, 2)) + model.fc.bias[i],
                                               atol=1e-4))

    def test_frozen_tb_row_is_copied(self):
        import torch

        from models import TB_INDEX, ChestNet, TBNet, load_tb_row

        tb = TBNet("mobilenetv3_large", pretrained=False)
        chest = ChestNet("mobilenetv3_large", pretrained=False)
        load_tb_row(chest, tb.state_dict())
        self.assertTrue(torch.allclose(chest.fc.weight[TB_INDEX], tb.fc.weight[0]))
        self.assertTrue(torch.allclose(chest.fc.bias[TB_INDEX], tb.fc.bias[0]))
        self.assertFalse(torch.equal(chest.fc.weight[1], tb.fc.weight[0]))

    def test_masked_loss_ignores_unknown_labels(self):
        import torch

        from train_multitask import masked_bce

        logits = torch.zeros(2, 2)
        target = torch.tensor([[1.0, 0.0], [0.0, 1.0]])
        mask = torch.tensor([[1.0, 0.0], [1.0, 0.0]])
        before = masked_bce(logits, target, mask)
        logits[:, 1] = 10.0  # every value in the masked-out column changes
        after = masked_bce(logits, target, mask)
        self.assertAlmostEqual(float(before), float(after), places=6)


@unittest.skipUnless(HAS_TORCH, "ml/requirements-train.txt not installed")
class TestMultiTaskRun(unittest.TestCase):
    def test_short_run_writes_every_record(self):
        from train_multitask import Config, run

        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            combine_data.combine_tasks(prepared_pair(root), root / "combined")
            cfg = Config(pretrained=False, epochs_head=1, epochs_max=1, patience=5,
                         batch_size=8, num_workers=0)
            run_dir, m = run(cfg, root / "combined", root / "runs", git_commit="test",
                             log=lambda *_: None)
            for name in ("config.json", "history.csv", "metrics.json", "best.pt", "curves.png",
                         "val_predictions_tb.csv", "val_predictions_pneumonia.csv"):
                self.assertTrue((run_dir / name).exists(), name)
            self.assertEqual(m["tasks"], ["tb", "pneumonia"])
            self.assertEqual(set(m["val"]), {"tb", "pneumonia"})
            self.assertEqual(m["selection_metric"], "mean_per_task_val_auroc")
            history = pd.read_csv(run_dir / "history.csv")
            for col in ("val_auroc_tb", "val_auroc_pneumonia",
                        "train_auroc_tb", "train_auroc_pneumonia"):
                self.assertIn(col, history.columns)
            config = json.loads((run_dir / "config.json").read_text())
            for key in ("seed", "git_commit", "dataset_version_hash", "preprocess_spec", "tasks"):
                self.assertIn(key, config)  # Team Rules 7: every run logs these
            self.assertEqual(set(config["dataset_components"]), {"shenzhen", "rsna"})

    def test_training_path_rejects_a_mismatched_checkpoint(self):
        from load_frozen import CheckpointError
        from train_multitask import Config, run

        with tempfile.TemporaryDirectory() as d:
            root = Path(d)
            combine_data.combine_tasks(prepared_pair(root), root / "combined")
            bad = root / "bad_init"
            bad.mkdir()
            (bad / "best.pt").write_bytes(b"not the frozen checkpoint")
            (bad / "config.json").write_text("{}")
            cfg = Config(pretrained=False, epochs_head=1, epochs_max=1, num_workers=0,
                         init_from=str(bad))
            with self.assertRaises(CheckpointError):
                run(cfg, root / "combined", root / "runs", log=lambda *_: None)


if __name__ == "__main__":
    unittest.main()
