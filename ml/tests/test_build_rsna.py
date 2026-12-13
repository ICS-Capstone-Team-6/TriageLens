"""Tests for the RSNA pneumonia pipeline (story E2-03). Synthetic DICOMs and made-up
annotations only: no real data."""

import contextlib
import io
import json
import sys
import tempfile
import unittest
import zipfile
from pathlib import Path

import numpy as np
import pydicom
from pydicom.dataset import Dataset, FileMetaDataset
from pydicom.uid import ExplicitVRLittleEndian, generate_uid

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "pipeline"))
import build_rsna as br  # noqa: E402

CR_IMAGE = "1.2.840.10008.5.1.4.1.1.1"
SIZE = 512


def make_dicom(path, seed, patient_id="P01", age="050Y", sex="F", view="PA",
               modality="CR", size=SIZE):
    rng = np.random.default_rng(seed)
    arr = rng.integers(0, 256, (size, size), dtype=np.uint8)
    uid = path.stem
    ds = Dataset()
    ds.file_meta = FileMetaDataset()
    ds.file_meta.MediaStorageSOPClassUID = CR_IMAGE
    ds.file_meta.MediaStorageSOPInstanceUID = uid
    ds.file_meta.TransferSyntaxUID = ExplicitVRLittleEndian
    ds.SOPClassUID = CR_IMAGE
    ds.SOPInstanceUID = uid
    ds.StudyInstanceUID = generate_uid()
    ds.SeriesInstanceUID = generate_uid()
    ds.PatientID = patient_id
    if age is not None:
        ds.PatientAge = age
    ds.PatientSex = sex
    ds.Modality = modality
    ds.ViewPosition = view
    ds.Rows, ds.Columns = size, size
    ds.SamplesPerPixel = 1
    ds.PhotometricInterpretation = "MONOCHROME2"
    ds.BitsAllocated, ds.BitsStored, ds.HighBit = 8, 8, 7
    ds.PixelRepresentation = 0
    ds.PixelData = arr.tobytes()
    path.parent.mkdir(parents=True, exist_ok=True)
    ds.save_as(path, enforce_file_format=True)


def export(labels):
    """MD.ai-shaped export. labels: [(SOPInstanceUID, label name)]."""
    names = ["Lung Opacity", "Normal", "No Lung Opacity / Not Normal"]
    ids = {n: f"L_{i}" for i, n in enumerate(names)}
    anns = [{"SOPInstanceUID": sop, "labelId": ids[name]} for sop, name in labels]
    # A second group holds reader labels. Its "Normal" id is used on the unlabelled image;
    # the pipeline must ignore it.
    return {
        "labelGroups": [
            {"name": "Calculated", "labels": [{"id": ids[n], "name": n} for n in names]},
            {"name": "Team 1", "labels": [{"id": "L_reader", "name": "Normal"}]},
        ],
        "datasets": [{"annotations": anns + [{"SOPInstanceUID": "UNLABELLED", "labelId": "L_reader"}]}],
    }


def build_case(root):
    """321 DICOMs: 160 Lung Opacity, 80 Normal, 80 No Lung Opacity, 1 unlabelled.

    Kept after policy checks: 159 positive, 157 negative (2 under 15, 2 unknown age), above
    the 300-record batch minimum. Two positive images share a PatientID so the grouping
    can be checked.
    """
    images = []
    labels = []
    plan = []

    def add(name, patient, age):
        sop = generate_uid()
        rel = Path("study") / "series" / f"{sop}.dcm"
        make_dicom(root / rel, seed=len(images), patient_id=patient, age=age)
        images.append(rel.as_posix())
        labels.append((sop, name))
        plan.append((sop, name, patient, age))

    for i in range(160):
        patient = "P-DUP" if i < 2 else f"POS{i:03d}"
        add("Lung Opacity", patient, "" if i == 159 else "050Y")
    for i in range(80):
        add("Normal", f"NEG{i:03d}", "010Y" if i < 2 else "" if i == 2 else "050Y")
    for i in range(80):
        add("No Lung Opacity / Not Normal", f"NOOP{i:03d}", "050Y")
    make_dicom(root / "study" / "series" / f"{generate_uid()}.dcm", seed=999, age="050Y")
    return images, labels, plan


class ParseTests(unittest.TestCase):
    def test_parse_age(self):
        self.assertEqual(br.parse_age("46"), 46)
        self.assertEqual(br.parse_age("046Y"), 46)
        self.assertEqual(br.parse_age("3M"), 0)
        self.assertEqual(br.parse_age("002W"), 0)
        self.assertIsNone(br.parse_age(""))
        self.assertIsNone(br.parse_age(None))
        self.assertIsNone(br.parse_age("abc"))

    def test_final_labels_reads_only_calculated_group(self):
        exp = export([("S1", "Lung Opacity"), ("S2", "Normal"), ("S3", "No Lung Opacity / Not Normal")])
        labels, conflicts, by_name = br.final_labels(exp)
        self.assertEqual(labels, {"S1": 1, "S2": 0, "S3": 0})
        self.assertEqual(conflicts, set())
        self.assertEqual(by_name, {"Lung Opacity": 1, "Normal": 1, "No Lung Opacity / Not Normal": 1})
        # "UNLABELLED" is annotated only in the reader group, so it has no final label.
        self.assertNotIn("UNLABELLED", labels)

    def test_final_labels_conflict(self):
        exp = export([("S1", "Lung Opacity"), ("S1", "Normal")])
        labels, conflicts, by_name = br.final_labels(exp)
        self.assertEqual(labels["S1"], 1)
        self.assertEqual(conflicts, {"S1"})
        self.assertEqual(by_name, {"Lung Opacity": 1, "Normal": 1})

    def test_final_labels_rejects_unknown_calculated_label(self):
        exp = export([])
        exp["labelGroups"][0]["labels"].append({"id": "L_x", "name": "Pneumonia"})
        exp["datasets"][0]["annotations"].append({"SOPInstanceUID": "S1", "labelId": "L_x"})
        with self.assertRaises(br.HardFail):
            br.final_labels(exp)


class PipelineTests(unittest.TestCase):
    def test_run(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            raw, out, stage = tmp / "raw", tmp / "out", tmp / "stage"
            images, labels, plan = build_case(raw)
            ann = tmp / "annotations.json"
            ann.write_text(json.dumps(export(labels)))
            expected = {"dicom_files": len(images) + 1,
                        "labels": {"Lung Opacity": 160, "Normal": 80,
                                   "No Lung Opacity / Not Normal": 80}}
            report = br.run(raw, ann, out, stage, {}, expected=expected, workers=1, stage_size=SIZE)

            self.assertEqual(report["records_kept"], 316)
            self.assertEqual(report["quarantine_by_check"],
                             {"no_final_label": 1, "intended_population": 2, "age_unknown": 2})
            self.assertEqual(report["label_counts"], {"1": 159, "0": 157})
            self.assertTrue(all(c["passed"] for c in report["batch_checks"]))
            self.assertEqual(report["overlap_manifests"], {})

            import pandas as pd
            m = pd.read_csv(out / "manifest.csv")
            self.assertEqual(len(m), 316)
            for col in ("age", "sex", "view_position"):
                self.assertNotIn(col, m.columns)
            dup = m[m["patient_id"] == "P-DUP"]
            self.assertEqual(len(dup), 2)
            self.assertEqual(dup["split"].nunique(), 1)
            self.assertTrue((stage / "images" / m.loc[0, "file"]).exists())

            meta = pd.read_csv(stage / "metadata_full.csv")
            self.assertEqual(len(meta), 316)
            self.assertTrue((meta["age_years"] >= 15).all())
            self.assertIn("view_position", meta.columns)

    def test_run_from_zip(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            raw = tmp / "raw"
            _, labels, _ = build_case(raw)
            zp = tmp / "pneumonia-images.zip"
            with zipfile.ZipFile(zp, "w") as z:
                for p in sorted(raw.rglob("*.dcm")):
                    z.write(p, p.relative_to(raw).as_posix())
            ann = tmp / "pneumonia-annotations.json"
            ann.write_text(json.dumps(export(labels)))
            report = br.run(zp, ann, tmp / "out", tmp / "stage", {}, workers=1,
                            expected={"dicom_files": 321,
                                      "labels": {"Lung Opacity": 160, "Normal": 80,
                                                 "No Lung Opacity / Not Normal": 80}})
            self.assertEqual(report["records_kept"], 316)

    def test_find_raw_prefers_the_zip_in_a_parent_folder(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            z = tmp / "pneumonia-images.zip"
            with zipfile.ZipFile(z, "w"):
                pass
            stray = tmp / "other" / "stray.dcm"
            stray.parent.mkdir()
            stray.write_bytes(b"not a real DICOM")
            self.assertEqual(br.find_raw(tmp), z)

    def test_source_count_mismatch_is_a_hard_fail(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            _, labels, _ = build_case(tmp / "raw")
            ann = tmp / "annotations.json"
            ann.write_text(json.dumps(export(labels)))
            bad = {"dicom_files": 1, "labels": {"Lung Opacity": 1}}
            with self.assertRaises(br.HardFail):
                br.run(tmp / "raw", ann, tmp / "out", tmp / "stage", {}, expected=bad, workers=1)

    def test_missing_overlap_manifest_is_a_hard_fail(self):
        with tempfile.TemporaryDirectory() as tmp:
            tmp = Path(tmp)
            err = io.StringIO()
            with contextlib.redirect_stderr(err):
                code = br.main(["--raw", str(tmp / "raw"),
                                "--annotations", str(tmp / "annotations.json"),
                                "--shenzhen-manifest", str(tmp / "missing.csv")])
            self.assertEqual(code, 1)
            self.assertIn("missing", err.getvalue().lower())


if __name__ == "__main__":
    unittest.main()
