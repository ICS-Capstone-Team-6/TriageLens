"""Turn the committed manifest plus raw images into training arrays (story E2-01).

For every manifest row this checks the raw file's SHA-256 against the manifest before
using it. A missing or changed file stops the run: the manifest is the provenance record
(Section B4) and training must not see bytes it does not describe. Images are then
resized to the model input size once (preprocess_spec.json) and saved per split.

Output in <out>: train.npz, val.npz, test.npz and prepare_report.json.
The test split is written but only loaded by evaluation of a frozen model (ML-DATA-04).

Usage:
    python3 ml/train/prepare_data.py --raw ml/data/raw/shenzhen \
        --manifest ml/manifests/shenzhen_v2/manifest.csv --out ml/data/processed/shenzhen_v2_320
"""

import argparse
import hashlib
import json
import sys
import time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import pandas as pd
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from preprocess import load_spec, to_model_size  # noqa: E402

SPLITS = ("train", "val", "test")


def _fmt_duration(seconds):
    seconds = int(max(seconds, 0))
    if seconds < 60:
        return f"{seconds}s"
    minutes, seconds = divmod(seconds, 60)
    if minutes < 60:
        return f"{minutes}m {seconds:02d}s"
    hours, minutes = divmod(minutes, 60)
    return f"{hours}h {minutes:02d}m"


def _log(message):
    """Progress goes to stderr, so stdout stays machine-readable JSON."""
    print(message, file=sys.stderr, flush=True)


class _Progress:
    """One line at most every `every` seconds, plus a final line."""

    def __init__(self, label, total, enabled=False, every=5.0):
        self.label, self.total, self.enabled, self.every = label, total, enabled, every
        self.started = self.last = time.monotonic()
        self.last_done = None
        if enabled:
            _log(f"{label}: 0 / {total:,}")

    def step(self, done):
        if not self.enabled:
            return
        now = time.monotonic()
        if done < self.total and now - self.last < self.every:
            return
        self.last = now
        self.last_done = done
        elapsed = now - self.started
        rate = done / elapsed if elapsed else 0.0
        pct = 100.0 * done / self.total if self.total else 100.0
        left = (self.total - done) / rate if rate else 0.0
        _log(f"{self.label}: {done:,} / {self.total:,} ({pct:5.1f}%)  "
             f"{_fmt_duration(elapsed)} elapsed, {rate:,.1f}/s, "
             f"{_fmt_duration(left)} left")

    def finish(self):
        if self.enabled and self.last_done != self.total:
            elapsed = time.monotonic() - self.started
            _log(f"{self.label}: {self.total:,} / {self.total:,} (100.0%)  "
                 f"done in {_fmt_duration(elapsed)}")


class ProvenanceError(Exception):
    """A raw file is missing or does not match the manifest."""


def sha256_file(path):
    h = hashlib.sha256()
    with open(path, "rb") as f:
        for block in iter(lambda: f.read(1 << 20), b""):
            h.update(block)
    return h.hexdigest()


def dataset_version_hash(manifest):
    """Same formula as ml/pipeline/build_dataset.py, so the two can be compared."""
    m = manifest.sort_values("file")
    text = "\n".join(m["file"] + ":" + m["sha256"] + ":" + m["split"])
    return hashlib.sha256(text.encode()).hexdigest()[:16]


def _process(args):
    """Key is the manifest's file value. TBX11K files sit in class folders
    ('tb/tb0003.png'), so the bare file name is not a safe key."""
    path, key, expected_sha, spec = args
    if not path.exists():
        return ("missing", key, None)
    actual = sha256_file(path)
    if actual != expected_sha:
        return ("changed", key, None)
    with Image.open(path) as im:
        return ("ok", key, to_model_size(im, spec))


def prepare(raw, manifest_path, out, workers=4, img_subdir="CXR_png", splits=SPLITS,
            progress=False):
    """img_subdir and splits differ by source: Montgomery keeps its images in
    images/images/ and has one split, "external" (ml/pipeline/build_external.py); TBX11K
    keeps them in TBX11K/imgs/ (image_root in its run_report.json)."""
    spec = load_spec()
    manifest = pd.read_csv(manifest_path, dtype={"patient_id": str, "group_id": str})
    img_dir = Path(raw) / img_subdir
    jobs = [(img_dir / f, f, s, spec) for f, s in zip(manifest["file"], manifest["sha256"])]
    if progress:
        _log(f"manifest: {len(jobs):,} rows from {manifest_path}")
        _log(f"images:   {img_dir}  ({workers} worker(s))")
    bar = _Progress("[1/3] checking hashes and resizing images", len(jobs), progress)
    results = []
    with ProcessPoolExecutor(max_workers=workers) as pool:
        for done, result in enumerate(pool.map(_process, jobs, chunksize=8), 1):
            results.append(result)
            bar.step(done)
    bar.finish()
    bad = [(status, name) for status, name, _ in results if status != "ok"]
    if bad:
        raise ProvenanceError(f"{len(bad)} raw files do not match the manifest, first: {bad[:5]}")
    if progress:
        _log(f"[1/3] all {len(results):,} files match the manifest")
    arrays = {name: arr for _, name, arr in results}

    out = Path(out)
    out.mkdir(parents=True, exist_ok=True)
    report = {
        "dataset_version_hash": dataset_version_hash(manifest),
        "manifest": str(manifest_path),
        "preprocess_spec": spec["version"],
        "input_size": spec["input_size"],
        "splits": {},
    }
    for split in splits:
        rows = manifest[manifest["split"] == split].sort_values("file")
        path = out / f"{split}.npz"
        if progress:
            _log(f"[2/3] writing {split}.npz ({len(rows):,} images)")
        np.savez_compressed(
            path,
            x=np.stack([arrays[f] for f in rows["file"]]),
            y=rows["label"].to_numpy(np.int64),
            files=rows["file"].to_numpy(str),
            # image metadata, used only by the shortcut baseline (rung 0)
            meta=rows[["width", "height", "bytes"]].to_numpy(np.float64),
        )
        if progress:
            _log(f"[2/3] wrote {path} ({path.stat().st_size / 1e6:,.0f} MB)")
        report["splits"][split] = {
            "n": int(len(rows)),
            # Generic name: the same script prepares TB, pneumonia and DR sources.
            "positive": int(rows["label"].sum()),
            "npz_sha256": sha256_file(path),
        }
    if progress:
        _log("[3/3] writing prepare_report.json")
    (out / "prepare_report.json").write_text(json.dumps(report, indent=2))
    if progress:
        _log(f"done: {len(manifest):,} images prepared in {out}")
    return report


def main(argv=None):
    ap = argparse.ArgumentParser(description="Build training arrays from the manifest.")
    ap.add_argument("--raw", default="ml/data/raw/shenzhen")
    ap.add_argument("--manifest", default="ml/manifests/shenzhen_v2/manifest.csv")
    ap.add_argument("--out", default="ml/data/processed/shenzhen_v2_320")
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--img-subdir", default="CXR_png",
                    help="image folder under --raw (TBX11K: TBX11K/imgs; India DA/DB: images)")
    ap.add_argument("--splits", default=",".join(SPLITS),
                    help="comma-separated splits to write (external sets: external)")
    ap.add_argument("--quiet", action="store_true", help="no progress lines")
    a = ap.parse_args(argv)
    try:
        report = prepare(a.raw, a.manifest, a.out, a.workers, img_subdir=a.img_subdir,
                         splits=tuple(x for x in a.splits.split(",") if x),
                         progress=not a.quiet)
    except ProvenanceError as e:
        print(f"HARD FAIL: {e}", file=sys.stderr)
        return 1
    print(json.dumps(report, indent=2))
    return 0


if __name__ == "__main__":
    sys.exit(main())
