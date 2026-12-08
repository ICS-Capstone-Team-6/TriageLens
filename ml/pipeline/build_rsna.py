"""Build a validated, versioned, patient-level split of the RSNA pneumonia set (E2-03).

Rules: TRD 9.2 (ML-DATA-01 to 07), TRD Appendix A (RSNA Pneumonia Detection: train,
validate, internal test), Team Rules 7 and 8. Reuses the Shenzhen pipeline's helpers
(build_dataset.py) and the TBX11K vectorised duplicate search (build_tbx11k.py) without
changing them.

The copy this pipeline reads is the MD.ai project export used for the challenge:
- images: `pneumonia-challenge-dataset-adjudicated-kaggle_2018.zip`, 30,000 DICOM files
  (CR, chest, 1024 by 1024, 8-bit, MONOCHROME2), each named after its SOPInstanceUID and
  nested <study>/<series>/<SOP>.dcm.
- labels: `pneumonia-challenge-annotations-adjudicated-kaggle_2018.json`, the MD.ai
  annotation export. The final labels are the "Calculated" label group:
  Lung Opacity = 1; Normal and No Lung Opacity / Not Normal = 0.

What the data forces (all decisions recorded in ml/manifests/rsna_v1/DATA_CARD.md):
- Labels are image-level, from expert bounding boxes adjudicated for the challenge, not
  lab tests. "No Lung Opacity / Not Normal" counts as 0: no pneumonia, though the film may
  show something else.
- Each DICOM keeps PatientID (a de-identified UUID), PatientAge and PatientSex, so the
  age 15+ rule (TRD 9.1) and patient-level splits can run. Missing ages, ages below 15,
  missing patient IDs and non-chest modalities are quarantined.
- The challenge's own test labels were not public, so there is no official split to reuse.
  Patients are split 70/15/15 with seed 591, stratified by label.
- Images are staged once to 8-bit PNG at --stage-size (default 512) under <stage>/images/,
  so prepare_data.py can read them. 512 is the quality floor and keeps the staged copy to
  about 3 GB; training resizes to 320. The original DICOM bytes are named by source_sha256.
- Any file that is not 8-bit is windowed to 8-bit with the fixed rule in build_india.py.
  MONOCHROME1 files are inverted so bone is bright. Fixed before scoring, never tuned.
- Images matching Shenzhen, Montgomery, TBX11K or India DA/DB (dHash) are quarantined, so a
  copy cannot leak across splits when the sources are combined.

Outputs
- <out>/manifest.csv, quarantine.csv, near_duplicates.csv, run_report.json (committed):
  identifiers, labels, splits, hashes and counts only.
- <stage>/images/*.png (git-ignored): the files prepare_data.py reads:
      python3 ml/train/prepare_data.py --raw <stage> --img-subdir images \
          --manifest ml/manifests/rsna_v1/manifest.csv --splits train,val,test
- <stage>/metadata_full.csv and ingest_cache.json (git-ignored).

Usage (from the repo root; --raw may be the zip or a folder holding it):
    python3 ml/pipeline/build_rsna.py --raw ml/data/raw/rsna
"""

import argparse
import datetime
import hashlib
import io
import json
import platform
import re
import sys
import time
import zipfile
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path

import numpy as np
import pandas as pd
import PIL
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from build_dataset import (HASH_SIZE, MIN_SIDE, NEAR_DUP_BITS, SEED, SPLIT, HardFail,  # noqa: E402
                           assign_splits, batch_checks, code_commit, dhash, sha256_file)
from build_tbx11k import cross_matches, near_pairs  # noqa: E402

PIPELINE_VERSION = "0.1.0"
DATASET = ("RSNA Pneumonia Detection Challenge 2018 (MD.ai adjudicated export; "
           "images from NIH ChestX-ray14)")
MIN_AGE = 15          # TRD 9.1
STAGE_SIZE = 512      # staged PNG side; the model input is 320 (TRD 10.6)
MODALITIES = {"CR", "DX"}
LABEL_GROUP = "Calculated"
POSITIVE_LABEL = "Lung Opacity"
NEGATIVE_LABELS = ("Normal", "No Lung Opacity / Not Normal")
# Image-level counts in the adjudicated export (one label per image), checked on every run.
EXPECTED = {
    "dicom_files": 30000,
    "labels": {"Lung Opacity": 7106, "Normal": 9790, "No Lung Opacity / Not Normal": 12788},
}
AGE_RE = re.compile(r"^(\d+)\s*([DWMY])?$")


# ---------- progress ----------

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

    def __init__(self, label, total, enabled=False, every=15.0):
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


# ---------- small, testable helpers ----------

def parse_age(value):
    """DICOM AS ('46', '046Y', '003M') -> whole years, or None when missing or unreadable.

    Months, weeks and days are 0 years: the person is under the 15+ threshold, so the
    intended-population check quarantines the record rather than guessing.
    """
    if value is None:
        return None
    text = str(value).strip().upper()
    m = AGE_RE.match(text)
    if not m:
        return None
    n, unit = int(m.group(1)), m.group(2) or "Y"
    return n if unit == "Y" else 0


def final_labels(export):
    """(SOPInstanceUID -> 0/1, SOPs with conflicting labels, {label name: image count}).

    Reads only the adjudicated "Calculated" label group. Other groups in the export hold
    per-reader and QA annotations and must not become ground truth. One image can carry
    several boxes of the same label; it is counted once.
    """
    groups = [g for g in export.get("labelGroups") or []
              if str(g.get("name", "")).strip().lower() == LABEL_GROUP.lower()]
    if len(groups) != 1:
        raise HardFail(f"expected one {LABEL_GROUP!r} label group, found {len(groups)}")
    names = {str(l["id"]): str(l["name"]).strip() for l in groups[0].get("labels") or []}
    datasets = export.get("datasets") or []
    if not datasets:
        raise HardFail("annotation export has no datasets")
    per_image = {}   # SOP -> set of final label names
    for a in datasets[0].get("annotations") or []:
        name = names.get(str(a.get("labelId")))
        if name is None:
            continue
        if name not in (POSITIVE_LABEL, *NEGATIVE_LABELS):
            raise HardFail(f"unexpected {LABEL_GROUP} label {name!r}")
        sop = a.get("SOPInstanceUID")
        if sop:
            per_image.setdefault(sop, set()).add(name)
    out, conflicts = {}, set()
    for sop, got in per_image.items():
        binary = {1 if n == POSITIVE_LABEL else 0 for n in got}
        if len(binary) > 1:
            conflicts.add(sop)
        out[sop] = 1 if 1 in binary else 0
    by_name = {}
    for got in per_image.values():
        for name in got:
            by_name[name] = by_name.get(name, 0) + 1
    return out, conflicts, by_name


def dicom_entries(raw):
    """DICOM entry names: 'a/b/<SOP>.dcm' inside a zip, or relative paths under a folder."""
    raw = Path(raw)
    if raw.is_file():
        if raw.suffix.lower() != ".zip":
            raise HardFail(f"raw file is not a zip: {raw}")
        with zipfile.ZipFile(raw) as z:
            return sorted(n for n in z.namelist() if n.lower().endswith(".dcm"))
    if not raw.is_dir():
        raise HardFail(f"raw folder or zip not found: {raw}")
    names = [p.relative_to(raw).as_posix() for p in raw.rglob("*") if p.suffix.lower() == ".dcm"]
    if not names:
        raise HardFail(f"no .dcm files under {raw}")
    return sorted(names)


def find_raw(raw):
    """Accept a zip, a folder that holds the zip, or a folder of DICOMs.

    A top-level pneumonia/RSNA zip wins over a recursive DICOM search: a parent folder can
    hold unrelated .dcm files (test fixtures, other raw sets) that are not this dataset.
    """
    raw = Path(raw)
    if raw.is_file():
        return raw
    if not raw.is_dir():
        raise HardFail(f"raw folder or zip not found: {raw}")
    zips = sorted(p for p in raw.glob("*.zip") if re.search(r"pneumonia|rsna", p.name, re.I))
    if len(zips) == 1:
        return zips[0]
    if len(zips) > 1:
        raise HardFail(f"several pneumonia/RSNA zips in {raw}; pass --raw with one zip")
    if next(raw.rglob("*.dcm"), None) is not None:
        return raw
    raise HardFail(f"no RSNA zip or DICOM folder found under {raw}")


def find_annotations(raw, explicit=None):
    """The MD.ai annotation export: --annotations, or the only *annotation*.json near raw."""
    if explicit:
        p = Path(explicit)
        if not p.is_file():
            raise HardFail(f"annotation file not found: {p}")
        return p
    raw = Path(raw)
    roots = [raw] if raw.is_dir() else [raw.parent]
    found = sorted({p for r in roots for p in r.glob("*.json")
                    if re.search(r"annotation|pneumonia", p.name, re.I)})
    if len(found) != 1:
        raise HardFail(f"expected one annotation json near {raw}, found {[p.name for p in found]}")
    return found[0]


def pixels_to_image(ds):
    """DICOM pixel data -> 8-bit grayscale PIL image. Fixed rule, never label-tuned."""
    arr = np.asarray(ds.pixel_array)
    photometric = str(ds.get("PhotometricInterpretation", "")).strip().upper()
    if arr.dtype == np.uint8:
        if photometric == "MONOCHROME1":   # high values are dark: flip so bone is bright
            arr = 255 - arr
        return Image.fromarray(arr)
    from build_india import dicom_to_u8   # 16-bit files: the India DB windowing rule
    return Image.fromarray(dicom_to_u8(arr, photometric))


def header_value(ds, name):
    value = ds.get(name)
    return None if value is None or str(value).strip() == "" else str(value).strip()


def _process_chunk(job):
    """Decode and stage one chunk of DICOMs. Runs in a worker process.

    job = (raw, chunk, cache_path, stage_img, stage_size); chunk = [(entry, label), ...].
    Returns (records, cache_updates). A failed file becomes a record with 'error'.
    """
    import pydicom

    raw, chunk, cache_path, stage_img, stage_size = job
    stage_img, cache_path = Path(stage_img), Path(cache_path)
    try:
        cache = json.loads(cache_path.read_text()) if cache_path.exists() else {}
    except ValueError:
        cache = {}
    zf = zipfile.ZipFile(raw) if Path(raw).is_file() else None
    recs, updates = [], {}
    try:
        for entry, label in chunk:
            sop = Path(entry).stem
            rec = {"file": f"{sop}.png", "source_file": entry, "source_label_id": label}
            try:
                data = zf.read(entry) if zf is not None else (Path(raw) / entry).read_bytes()
            except Exception as e:
                rec["error"] = f"cannot read ({type(e).__name__})"
                recs.append(rec)
                continue
            source_sha = hashlib.sha256(data).hexdigest()
            rec["source_sha256"] = source_sha
            key = f"{entry}:{source_sha}:s{stage_size}:pil{PIL.__version__}:pydicom{pydicom.__version__}"
            hit = cache.get(key)
            dst = stage_img / rec["file"]
            if hit is not None and (not dst.exists() or sha256_file(dst) != hit.get("sha256")):
                hit = None
            if hit is None:
                try:
                    ds = pydicom.dcmread(io.BytesIO(data))
                    im = pixels_to_image(ds)
                    meta = {
                        "patient_id": header_value(ds, "PatientID"),
                        "age": header_value(ds, "PatientAge"),
                        "sex": header_value(ds, "PatientSex"),
                        "view_position": header_value(ds, "ViewPosition"),
                        "modality": header_value(ds, "Modality"),
                        "width": im.width, "height": im.height,
                    }
                    if stage_size and im.size != (stage_size, stage_size):
                        im = im.resize((stage_size, stage_size), Image.LANCZOS)
                    stage_img.mkdir(parents=True, exist_ok=True)
                    im.save(dst, format="PNG")
                    with Image.open(dst) as staged:
                        staged.load()
                        hit = {**meta, "stage_width": staged.width, "stage_height": staged.height,
                               "mode": staged.mode, "dhash": dhash(staged),
                               "sha256": sha256_file(dst), "bytes": dst.stat().st_size}
                except Exception as e:   # any decode failure quarantines the file
                    hit = {"error": f"{type(e).__name__}: {str(e)[:120]}"}
                updates[key] = hit
            if "error" in hit:
                rec["error"] = hit["error"]
            else:
                rec.update(hit)
            recs.append(rec)
    finally:
        if zf is not None:
            zf.close()
    return recs, updates


def group_records(ids, pairs):
    """Union-find over duplicate patient IDs and near-identical images.

    Unlike TBX11K, several images can share one PatientID, so identity must be unioned
    before image similarity. Returns a group id per record (the root record's patient id).
    """
    parent = list(range(len(ids)))

    def find(i):
        while parent[i] != i:
            parent[i] = parent[parent[i]]
            i = parent[i]
        return i

    first = {}
    for i, patient in enumerate(ids):
        if patient in first:
            parent[find(i)] = find(first[patient])
        else:
            first[patient] = i
    for i, j, _ in pairs:
        parent[find(i)] = find(j)
    return [ids[find(i)] for i in range(len(ids))]


def load_other(manifest):
    """(sha256 set, dHash ints) of a committed manifest from another source."""
    m = pd.read_csv(manifest, dtype=str)
    return set(m["sha256"]), [int(h, 16) for h in m["dhash"]]


# ---------- pipeline ----------

def run(raw, annotations, out, stage, other_manifests, expected=EXPECTED,
        seed=SEED, stage_size=STAGE_SIZE, workers=4, progress=False):
    raw = find_raw(raw)
    annotations = Path(annotations)
    out, stage = Path(out), Path(stage)
    quarantine = []

    def q(rec, stage_name, check, reason):
        quarantine.append({"file": rec.get("file"), "source_file": rec.get("source_file"),
                           "patient_id": rec.get("patient_id"), "label": rec.get("source_label_id"),
                           "stage": stage_name, "check": check, "reason": reason})

    # Stage 1: labels and source counts
    try:
        export = json.loads(annotations.read_text())
    except ValueError as e:
        raise HardFail(f"annotation export is not JSON: {e}") from e
    sop_labels, conflicting, label_by_name = final_labels(export)
    all_entries = dicom_entries(raw)
    found = {"dicom_files": len(all_entries), "labels": label_by_name}
    source_check = {
        "check": "source_matches_export_counts",
        "passed": label_by_name == expected["labels"] and found["dicom_files"] == expected["dicom_files"],
        "detail": f"found {found}, export {expected}",
    }
    if not source_check["passed"]:
        raise HardFail(f"counts differ from the adjudicated export: {source_check['detail']}")

    labelled = []
    for entry in all_entries:
        sop = Path(entry).stem
        if sop not in sop_labels:
            q({"file": f"{sop}.png", "source_file": entry}, "label", "no_final_label",
              "no adjudicated label in the Calculated group")
            continue
        labelled.append((entry, sop_labels[sop]))
    missing = sorted(set(sop_labels) - {Path(e).stem for e in all_entries})
    if missing:
        raise HardFail(f"{len(missing)} labelled images are not in the archive, first: {missing[:3]}")
    if progress:
        _log(f"[1/6] source counts match the export: {len(sop_labels):,} labelled images "
             f"of {found['dicom_files']:,} DICOMs, {len(conflicting):,} conflicting")

    # Stage 2: ingest, decode, stage to PNG, record checks (cache as in build_india.py)
    stage_img = stage / "images"
    cache_path = stage / "ingest_cache.json"
    stage.mkdir(parents=True, exist_ok=True)
    chunks = [labelled[i:i + 250] for i in range(0, len(labelled), 250)]
    jobs = [(raw, c, cache_path, stage_img, stage_size) for c in chunks]
    recs, cache_updates = [], {}
    if progress:
        _log(f"[2/6] staging {len(labelled):,} DICOMs to PNG at {stage_size} px "
             f"({workers} worker(s), {len(chunks)} chunks)")
    bar = _Progress("[2/6] staging images", len(labelled), progress)
    staged = 0
    if workers > 1:
        with ProcessPoolExecutor(max_workers=workers) as pool:
            for got, updates in pool.map(_process_chunk, jobs, chunksize=1):
                recs.extend(got)
                cache_updates.update(updates)
                staged += len(got)
                bar.step(staged)
    else:
        for job in jobs:
            got, updates = _process_chunk(job)
            recs.extend(got)
            cache_updates.update(updates)
            staged += len(got)
            bar.step(staged)
    bar.finish()
    if cache_updates:
        try:
            cache = json.loads(cache_path.read_text()) if cache_path.exists() else {}
        except ValueError:
            cache = {}
        cache.update(cache_updates)
        cache_path.write_text(json.dumps(cache))

    kept = []
    for rec in recs:
        if Path(rec["source_file"]).stem in conflicting:
            q(rec, "label", "conflicting_final_labels", "two different adjudicated labels on one image")
            continue
        if "error" in rec:
            q(rec, "ingest", "decodable", rec["error"])
            continue
        if rec.get("modality") not in MODALITIES:
            q(rec, "ingest", "modality", f"modality {rec.get('modality')!r} is not a chest X-ray")
            continue
        if min(rec["width"], rec["height"]) < MIN_SIDE:
            q(rec, "ingest", "min_resolution", f"smallest side below the {MIN_SIDE} px quality floor")
            continue
        if not rec.get("patient_id"):
            q(rec, "ingest", "patient_id_present", "no PatientID, so a patient split cannot be guaranteed")
            continue
        rec["age_years"] = parse_age(rec.get("age"))
        if rec["age_years"] is None:
            q(rec, "policy", "age_unknown", "age not readable, cannot confirm intended population")
            continue
        if rec["age_years"] < MIN_AGE:
            q(rec, "policy", "intended_population", f"below minimum age {MIN_AGE} (TRD 9.1)")
            continue
        kept.append(rec)
    if not kept:
        raise HardFail("no image passed the ingest checks")
    df = pd.DataFrame(kept).reset_index(drop=True)

    # Stage 3: overlap with the other sources (locked external sets and training sets)
    overlap = {}
    if progress:
        _log(f"[3/6] checking overlap against {len(other_manifests)} other source(s)")
    for name, manifest in other_manifests.items():
        shas, hashes = load_other(manifest)
        near = cross_matches(df["dhash"].tolist(), hashes)
        for i, r in df.iterrows():
            if r["file"] in overlap:
                continue
            if r["sha256"] in shas:
                overlap[r["file"]] = (name, f"byte-identical to a {name} image")
            elif near[i] is not None:
                overlap[r["file"]] = (name, f"within {near[i]} dHash bits of a {name} image")
    hit = df["file"].isin(overlap)
    for _, r in df[hit].iterrows():
        q(r, "dedup", "other_source_overlap", overlap[r["file"]][1])
    df = df[~hit].reset_index(drop=True)
    if progress:
        _log(f"[3/6] overlap: {len(overlap):,} image(s) matched another source")

    # Stage 4: duplicates. Copies with different labels all go to review.
    if progress:
        _log(f"[4/6] duplicate search over {len(df):,} images")
    pairs = near_pairs(df["dhash"].tolist())
    labels = df["source_label_id"].to_numpy()
    clash = sorted({k for i, j, _ in pairs if labels[i] != labels[j] for k in (i, j)})
    for i in clash:
        q(df.loc[i], "dedup", "duplicate_label_conflict",
          "an identical or near-identical image has the other label")
    df = df.drop(index=clash).reset_index(drop=True)
    dup = df.duplicated("sha256", keep="first")
    for _, r in df[dup].iterrows():
        q(r, "dedup", "exact_duplicate", "byte-identical to an earlier staged file")
    removed_dupes = int(dup.sum())
    df = df[~dup].reset_index(drop=True)
    if progress:
        _log(f"[4/6] removed {len(clash):,} label-clash image(s) and "
             f"{removed_dupes:,} exact duplicate(s)")
    pairs = near_pairs(df["dhash"].tolist())
    ids = df["patient_id"].tolist()
    df["group_id"] = group_records(ids, pairs)
    near_rows = [(ids[i], ids[j], d) for i, j, d in pairs]

    # Stage 5: patient-level split, stratified by label with a fixed seed
    if progress:
        _log(f"[5/6] splitting {df['group_id'].nunique():,} patient groups 70/15/15 "
             f"(seed {seed})")
    df["label"] = df["source_label_id"]
    groups = df.groupby("group_id")["label"].max().reset_index()
    df["split"] = df["group_id"].map(assign_splits(groups, seed=seed))

    # Stage 6: batch checks
    if progress:
        _log("[6/6] batch checks and writing outputs")
    checks = [source_check] + batch_checks(df)
    checks += [
        {"check": "both_classes_present", "passed": df["label"].nunique() == 2,
         "detail": f"label counts {df['label'].value_counts().to_dict()}"},
        {"check": "each_split_nonempty", "passed": set(df["split"]) == set(SPLIT),
         "detail": f"splits {df['split'].value_counts().to_dict()}"},
        {"check": "no_under_15_kept", "passed": bool((df["age_years"] >= MIN_AGE).all()),
         "detail": f"minimum age kept {int(df['age_years'].min())}"},
        {"check": "no_other_source_overlap", "passed": not df["file"].isin(overlap).any(),
         "detail": f"{len(overlap)} image(s) matched another source and were quarantined"},
    ]
    out.mkdir(parents=True, exist_ok=True)
    if not all(c["passed"] for c in checks):
        (out / "batch_checks_failed.json").write_text(json.dumps(checks, indent=2))
        raise HardFail("batch checks failed, see batch_checks_failed.json")
    (out / "batch_checks_failed.json").unlink(missing_ok=True)

    # Outputs: the manifest holds identifiers, labels, splits and hashes only.
    df = df.sort_values("file")
    df["dhash"] = df["dhash"].map(lambda h: f"{h:0{HASH_SIZE * HASH_SIZE // 4}x}")
    cols = ["file", "patient_id", "group_id", "label", "split", "width", "height", "bytes",
            "sha256", "dhash", "source_sha256", "source_label_id"]
    df[cols].to_csv(out / "manifest.csv", index=False)
    qdf = pd.DataFrame(quarantine, columns=["file", "source_file", "patient_id", "label",
                                            "stage", "check", "reason"])
    qdf.to_csv(out / "quarantine.csv", index=False)
    pd.DataFrame(near_rows, columns=["patient_a", "patient_b", "hamming_bits"]).to_csv(
        out / "near_duplicates.csv", index=False)

    # Age, sex and view are demographics: private metadata, never in the committed manifest.
    df[["file", "patient_id", "label", "split", "age", "age_years", "sex", "view_position",
        "source_file"]].to_csv(stage / "metadata_full.csv", index=False)

    version = hashlib.sha256("\n".join(df["file"] + ":" + df["sha256"] + ":" + df["split"]).encode()).hexdigest()[:16]
    age_bands = pd.cut(df["age_years"], [14, 24, 34, 44, 54, 64, 200],
                       labels=["15-24", "25-34", "35-44", "45-54", "55-64", "65+"])
    report = {
        "dataset": DATASET,
        "dataset_version_hash": version,
        "pipeline_version": PIPELINE_VERSION,
        "role": "train, validate, internal test (TRD Appendix A)",
        "seed": seed,
        "run_utc": datetime.datetime.now(datetime.timezone.utc).isoformat(timespec="seconds"),
        "python": platform.python_version(),
        "numpy": np.__version__,
        "pandas": pd.__version__,
        "pillow": PIL.__version__,
        "code_commit": code_commit(),
        "source": {
            "images": str(raw),
            "images_sha256": sha256_file(raw) if Path(raw).is_file() else None,
            "annotations": str(annotations),
            "annotations_sha256": sha256_file(annotations),
            "label_group": LABEL_GROUP,
        },
        "overlap_manifests": {name: str(path) for name, path in other_manifests.items()},
        "staging": {"stage_size": stage_size, "format": "PNG, 8-bit grayscale",
                    "source_modes": df["mode"].value_counts().to_dict()},
        "images_found": found["dicom_files"],
        "records_kept": int(len(df)),
        "records_quarantined": int(len(qdf)),
        "quarantine_by_check": qdf["check"].value_counts().to_dict(),
        "quarantine_by_check_and_label": {f"{c} (label {lab})": int(n) for (c, lab), n in
                                          qdf.groupby(["check", "label"], dropna=False).size().items()},
        "other_source_overlap": pd.Series([s for s, _ in overlap.values()], dtype=str).value_counts().to_dict(),
        "near_duplicate_pairs": len(near_rows),
        "label_counts": {str(k): int(v) for k, v in df["label"].value_counts().items()},
        "source_label_counts": df["source_label_id"].value_counts().to_dict(),
        "split_counts": {s: {str(k): int(v) for k, v in g["label"].value_counts().items()}
                         for s, g in df.groupby("split")},
        "age_band_counts": age_bands.value_counts().sort_index().astype(int).to_dict(),
        "sex_counts": df["sex"].fillna("unknown").value_counts().to_dict(),
        "view_counts": df["view_position"].fillna("unknown").value_counts().to_dict(),
        "resolution_px": {"smallest_side_min": int(df[["width", "height"]].min(axis=1).min()),
                          "largest_side_max": int(df[["width", "height"]].max(axis=1).max())},
        "batch_checks": checks,
    }
    (out / "run_report.json").write_text(json.dumps(report, indent=2, default=str))
    if progress:
        _log(f"done: {len(df):,} kept, {len(qdf):,} quarantined, "
             f"{len(near_rows):,} near-duplicate pair(s), version {version}")
    return report


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--raw", default="ml/data/raw/rsna",
                    help="zip, or folder holding the RSNA zip or the unzipped DICOM tree")
    ap.add_argument("--annotations", default=None, help="MD.ai annotation export (.json)")
    ap.add_argument("--out", default="ml/manifests/rsna_v1")
    ap.add_argument("--stage", default="ml/data/interim/rsna_v1")
    ap.add_argument("--stage-size", type=int, default=STAGE_SIZE)
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--quiet", action="store_true", help="no progress lines")
    ap.add_argument("--shenzhen-manifest", default="ml/manifests/shenzhen_v2/manifest.csv")
    ap.add_argument("--montgomery-manifest", default="ml/manifests/montgomery_v1/manifest.csv")
    ap.add_argument("--tbx11k-manifest", default="ml/manifests/tbx11k_v1/manifest.csv")
    ap.add_argument("--india-da-manifest", default="ml/manifests/india_tb_v1/da/manifest.csv")
    ap.add_argument("--india-db-manifest", default="ml/manifests/india_tb_v1/db/manifest.csv")
    a = ap.parse_args(argv)
    others = {"Shenzhen": Path(a.shenzhen_manifest), "Montgomery": Path(a.montgomery_manifest),
              "TBX11K": Path(a.tbx11k_manifest), "India DA": Path(a.india_da_manifest),
              "India DB": Path(a.india_db_manifest)}
    try:
        # A missing reference set must stop the run, not quietly shrink the overlap check.
        missing = [f"{name} ({path})" for name, path in others.items() if not path.exists()]
        if missing:
            raise HardFail("expected overlap manifest(s) missing: " + ", ".join(missing))
        annotations = find_annotations(Path(a.raw), a.annotations)
        report = run(Path(a.raw), annotations, Path(a.out), Path(a.stage), others,
                     workers=a.workers, stage_size=a.stage_size, progress=not a.quiet)
    except HardFail as e:
        print(f"HARD FAIL: {e}", file=sys.stderr)
        return 1
    keys = ["dataset_version_hash", "images_found", "records_kept", "records_quarantined",
            "quarantine_by_check", "other_source_overlap", "near_duplicate_pairs",
            "label_counts", "split_counts", "age_band_counts", "view_counts"]
    print(json.dumps({k: report[k] for k in keys}, indent=2, default=str))
    return 0


if __name__ == "__main__":
    sys.exit(main())
