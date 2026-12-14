"""Tests for the zone report from saved predictions (E6-01). Synthetic rows only."""

import io
import json
import sys
import tempfile
import unittest
from contextlib import redirect_stdout
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "train"))

import zone_report as zr  # noqa: E402


def thresholds(version="v2-multitask", space="raw_sigmoid"):
    return {
        "version": version, "run_id": "run-test", "probability_space": space,
        "conditions": {
            "tb": {"screen_out_probability": 0.05, "refer_probability": 0.40},
            "pneumonia": {"screen_out_probability": 0.10, "refer_probability": 0.80},
        },
    }


class TestZoneReport(unittest.TestCase):
    def test_counts_zones_and_safety_numbers(self):
        # TB: refer 1/1, unsure 1/0, low 0/1 -> caught 2 of 2, not referred 1 of 1.
        r = zr.table_for([(1, 0.50), (1, 0.10), (0, 0.01)], 0.05, 0.40)
        self.assertEqual(r["counts"]["low_risk"], {"pos": 0, "normal": 1})
        self.assertEqual(r["counts"]["unsure"], {"pos": 1, "normal": 0})
        self.assertEqual(r["counts"]["refer"], {"pos": 1, "normal": 0})
        self.assertEqual(r["sensitivity"], 1.0)
        self.assertEqual(r["specificity"], 1.0)
        self.assertAlmostEqual(r["unsure_share"], 1 / 3)

    def test_edges_are_unsure_at_screen_out_and_refer_at_cut(self):
        # Same rule as the app: refer at or above refer, low risk strictly below screen-out,
        # so a score exactly on the screen-out cut is unsure, never low risk.
        self.assertEqual(zr.zone(0.06057, 0.06057, 0.624419), "unsure")
        self.assertEqual(zr.zone(0.624419, 0.06057, 0.624419), "refer")
        self.assertEqual(zr.zone(0.060569, 0.06057, 0.624419), "low_risk")
        r = zr.table_for([(0, 0.05), (1, 0.40)], 0.05, 0.40)
        self.assertEqual(r["counts"]["low_risk"], {"pos": 0, "normal": 0})
        self.assertEqual(r["counts"]["unsure"], {"pos": 0, "normal": 1})
        self.assertEqual(r["counts"]["refer"], {"pos": 1, "normal": 0})

    def test_cli_prints_the_table_from_files(self):
        with tempfile.TemporaryDirectory() as d:
            pred = Path(d, "pred.csv")
            pred.write_text(
                "file,task,label,prob_fp32,aspect\n"
                "a,tb,1,0.50,1.0\n"
                "b,tb,0,0.01,1.0\n"
                "c,pneumonia,1,0.90,1.0\n"
                "d,pneumonia,0,0.60,1.0\n")
            thr = Path(d, "thr.json")
            thr.write_text(json.dumps(thresholds()))
            buf = io.StringIO()
            with redirect_stdout(buf):
                self.assertEqual(zr.main(["--predictions", str(pred), "--thresholds", str(thr)]), 0)
        out = buf.getvalue()
        self.assertIn("| tb | 0 / 1 | 0 / 0 | 1 / 0 |", out)
        self.assertIn("| pneumonia | 0 / 0 | 0 / 1 | 1 / 0 |", out)
        self.assertIn("100.0%", out)

    def test_refuses_the_wrong_file_version_or_scale(self):
        with tempfile.TemporaryDirectory() as d:
            for bad in (thresholds(version="v1"), thresholds(space="calibrated")):
                p = Path(d, "bad.json")
                p.write_text(json.dumps(bad))
                with self.assertRaises(ValueError):
                    zr.load_cuts(p)

    def test_refuses_missing_columns(self):
        with tempfile.TemporaryDirectory() as d:
            p = Path(d, "pred.csv")
            p.write_text("file,task,prob_fp32\n")
            with self.assertRaises(ValueError):
                zr.load_predictions(p)

    def test_refuses_non_finite_probabilities(self):
        # The app gives no zone for a non-finite score, so the report must not put it in a zone.
        with tempfile.TemporaryDirectory() as d:
            for bad in ("nan", "inf", "-inf"):
                p = Path(d, "pred.csv")
                p.write_text(f"file,task,label,prob_fp32\na,tb,1,{bad}\n")
                with self.assertRaises(ValueError):
                    zr.load_predictions(p)


if __name__ == "__main__":
    unittest.main()
