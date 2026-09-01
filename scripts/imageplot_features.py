#!/usr/bin/env python3
"""Independently reimplemented ImagePlot 2.2 still-image feature extractor.

Behavioral parity with ImagePlot 2.2 formulas (not a copy of its UI/source).
Reads committed site thumbnails only. Writes analysis CSV/JSON and a public
compact sidecar with id + IP_* fields.
"""

from __future__ import annotations

import argparse
import csv
import hashlib
import json
import math
from pathlib import Path
from typing import Any

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parents[1]
EXTRACTOR_VERSION = "imageplot-behavioral-parity-2.2.v1"
SCHEMA_VERSION = 1
FEATURE_COUNT = 77
MAX_DIM = 256

# ImagePlot source keys in ALL_FEATURE_NAMES order.
IMAGEPLOT_KEYS: list[str] = [
    "brightness_median",
    "brightness_stdev",
    "saturation_median",
    "saturation_stdev",
    "hue_median",
    "hue_stdev",
    *[
        f"grid_{cell}_{channel}"
        for cell in ("TL", "TC", "TR", "ML", "MC", "MR", "BL", "BC", "BR")
        for channel in ("brightness", "saturation", "hue")
    ],
    "brightness_entropy",
    "hue_entropy",
    "edge_density",
    "pct_horizontal",
    "pct_vertical",
    "pct_diagonal",
    "dominant_angle",
    *[f"gray_hist_{i:02d}" for i in range(16)],
    *[f"sat_hist_{i:02d}" for i in range(16)],
    "local_contrast",
    "aspect_ratio",
    "red_mean",
    "green_mean",
    "blue_mean",
]

IP_NAMES: list[str] = [
    "IP_BrtMed",
    "IP_BrtStd",
    "IP_SatMed",
    "IP_SatStd",
    "IP_HueMean",  # circular mean; ImagePlot key is hue_median
    "IP_HueStd",
    *[
        f"IP_G{cell}_{suffix}"
        for cell in ("TL", "TC", "TR", "ML", "MC", "MR", "BL", "BC", "BR")
        for suffix in ("Brt", "Sat", "Hue")
    ],
    "IP_BrtEnt",
    "IP_HueEnt",
    "IP_EdgeDen",
    "IP_PctHor",
    "IP_PctVer",
    "IP_PctDia",
    "IP_DomAng",
    *[f"IP_GryH{i:02d}" for i in range(16)],
    *[f"IP_SatH{i:02d}" for i in range(16)],
    "IP_LocCon",
    "IP_AspRat",
    "IP_RMean",
    "IP_GMean",
    "IP_BMean",
]

assert len(IMAGEPLOT_KEYS) == FEATURE_COUNT
assert len(IP_NAMES) == FEATURE_COUNT
IP_BY_IMAGEPLOT = dict(zip(IMAGEPLOT_KEYS, IP_NAMES, strict=True))


def round4(value: float) -> float:
    return round(float(value) * 1e4) / 1e4


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def load_rgb(path: Path) -> np.ndarray:
    with Image.open(path) as image:
        rgb = image.convert("RGB")
        return np.asarray(rgb, dtype=np.uint8)


def resize_imageplot(rgb: np.ndarray) -> np.ndarray:
    height, width = rgb.shape[:2]
    if width <= MAX_DIM and height <= MAX_DIM:
        return rgb
    scale = min(MAX_DIM / width, MAX_DIM / height)
    cw = int(round(width * scale))
    ch = int(round(height * scale))
    image = Image.fromarray(rgb, mode="RGB")
    resized = image.resize((cw, ch), resample=Image.Resampling.BILINEAR)
    return np.asarray(resized, dtype=np.uint8)


def rgb_to_hsl_channels(rgb: np.ndarray) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Match ImagePlot rgbToHsl: returns L, S, H (H in degrees)."""
    r = rgb[..., 0].astype(np.float64) / 255.0
    g = rgb[..., 1].astype(np.float64) / 255.0
    b = rgb[..., 2].astype(np.float64) / 255.0
    max_c = np.maximum(np.maximum(r, g), b)
    min_c = np.minimum(np.minimum(r, g), b)
    l = (max_c + min_c) / 2.0
    d = max_c - min_c
    s = np.zeros_like(l)
    nonzero = d > 0
    denom = np.where(l > 0.5, 2.0 - max_c - min_c, max_c + min_c)
    s[nonzero] = d[nonzero] / denom[nonzero]

    h = np.zeros_like(l)
    mask_r = nonzero & (max_c == r)
    mask_g = nonzero & (max_c == g) & ~mask_r
    mask_b = nonzero & ~(mask_r | mask_g)
    # ImagePlot: if max===r: ((g-b)/d + (g<b ? 6 : 0)) / 6
    h[mask_r] = (
        (g[mask_r] - b[mask_r]) / d[mask_r]
        + np.where(g[mask_r] < b[mask_r], 6.0, 0.0)
    ) / 6.0
    h[mask_g] = ((b[mask_g] - r[mask_g]) / d[mask_g] + 2.0) / 6.0
    h[mask_b] = ((r[mask_b] - g[mask_b]) / d[mask_b] + 4.0) / 6.0
    return l, s, h * 360.0


def _median_sorted(sorted_values: np.ndarray) -> float:
    n = sorted_values.size
    if n == 0:
        return 0.0
    mid = n // 2
    if n % 2:
        return float(sorted_values[mid])
    return float((sorted_values[mid - 1] + sorted_values[mid]) / 2.0)


def _population_std(values: np.ndarray, mean_val: float) -> float:
    if values.size == 0:
        return 0.0
    return float(math.sqrt(float(np.sum((values - mean_val) ** 2) / values.size)))


def _circular_mean(angles: np.ndarray) -> float:
    if angles.size == 0:
        return 0.0
    rad = angles * (math.pi / 180.0)
    mean = math.atan2(float(np.mean(np.sin(rad))), float(np.mean(np.cos(rad)))) * (
        180.0 / math.pi
    )
    if mean < 0:
        mean += 360.0
    return float(mean)


def _circular_std(angles: np.ndarray, mean_angle: float) -> float:
    if angles.size == 0:
        return 0.0
    r = float(np.mean(np.cos((angles - mean_angle) * (math.pi / 180.0))))
    return float(math.sqrt(-2.0 * math.log(max(r, 1e-10))) * (180.0 / math.pi))


def _shannon_entropy(
    values: np.ndarray, num_bins: int, min_val: float, max_val: float
) -> float:
    if values.size == 0:
        return 0.0
    value_range = max_val - min_val or 1.0
    idx = np.floor((values - min_val) / value_range * num_bins).astype(np.int64)
    idx = np.clip(idx, 0, num_bins - 1)
    counts = np.bincount(idx, minlength=num_bins)
    n = values.size
    entropy = 0.0
    for count in counts:
        if count > 0:
            p = count / n
            entropy -= p * math.log2(p)
    return float(entropy)


def extract_all_features(rgb: np.ndarray) -> dict[str, float]:
    """Extract all 77 ImagePlot-keyed features from an already-resized RGB array."""
    ch, cw = rgb.shape[:2]
    n = cw * ch
    brightness, saturation, hue = rgb_to_hsl_channels(rgb)
    brightness_flat = brightness.reshape(-1)
    saturation_flat = saturation.reshape(-1)
    hue_flat = hue.reshape(-1)
    red = rgb[..., 0].reshape(-1).astype(np.float64)
    green = rgb[..., 1].reshape(-1).astype(np.float64)
    blue = rgb[..., 2].reshape(-1).astype(np.float64)

    b_sorted = np.sort(brightness_flat)
    s_sorted = np.sort(saturation_flat)
    b_median = _median_sorted(b_sorted)
    s_median = _median_sorted(s_sorted)
    b_mean = float(np.mean(brightness_flat))
    s_mean = float(np.mean(saturation_flat))
    h_mean = _circular_mean(hue_flat)

    features: dict[str, float] = {
        "brightness_median": b_median,
        "brightness_stdev": _population_std(brightness_flat, b_mean),
        "saturation_median": s_median,
        "saturation_stdev": _population_std(saturation_flat, s_mean),
        "hue_median": h_mean,
        "hue_stdev": _circular_std(hue_flat, h_mean),
    }

    cell_w = cw // 3
    cell_h = ch // 3
    grid_labels = ["TL", "TC", "TR", "ML", "MC", "MR", "BL", "BC", "BR"]
    for gr in range(3):
        for gc in range(3):
            label = grid_labels[gr * 3 + gc]
            y0 = gr * cell_h
            y1 = ch if gr == 2 else (gr + 1) * cell_h
            x0 = gc * cell_w
            x1 = cw if gc == 2 else (gc + 1) * cell_w
            cell_b = brightness[y0:y1, x0:x1].reshape(-1)
            cell_s = saturation[y0:y1, x0:x1].reshape(-1)
            cell_hue = hue[y0:y1, x0:x1].reshape(-1)
            count = cell_b.size
            if count == 0:
                features[f"grid_{label}_brightness"] = 0.0
                features[f"grid_{label}_saturation"] = 0.0
                features[f"grid_{label}_hue"] = 0.0
                continue
            features[f"grid_{label}_brightness"] = float(np.mean(cell_b))
            features[f"grid_{label}_saturation"] = float(np.mean(cell_s))
            features[f"grid_{label}_hue"] = _circular_mean(cell_hue)

    features["brightness_entropy"] = _shannon_entropy(brightness_flat, 32, 0.0, 1.0)
    features["hue_entropy"] = _shannon_entropy(hue_flat, 36, 0.0, 360.0)

    gray = brightness
    grad_mag = np.zeros((ch, cw), dtype=np.float64)
    grad_x = np.zeros((ch, cw), dtype=np.float64)
    grad_y = np.zeros((ch, cw), dtype=np.float64)
    if ch >= 3 and cw >= 3:
        # Sobel on interior pixels, matching ImagePlot's explicit 3x3 stencil.
        gx = (
            -gray[0 : ch - 2, 0 : cw - 2]
            - 2 * gray[1 : ch - 1, 0 : cw - 2]
            - gray[2:ch, 0 : cw - 2]
            + gray[0 : ch - 2, 2:cw]
            + 2 * gray[1 : ch - 1, 2:cw]
            + gray[2:ch, 2:cw]
        )
        gy = (
            -gray[0 : ch - 2, 0 : cw - 2]
            - 2 * gray[0 : ch - 2, 1 : cw - 1]
            - gray[0 : ch - 2, 2:cw]
            + gray[2:ch, 0 : cw - 2]
            + 2 * gray[2:ch, 1 : cw - 1]
            + gray[2:ch, 2:cw]
        )
        mag = np.sqrt(gx * gx + gy * gy)
        grad_x[1 : ch - 1, 1 : cw - 1] = gx
        grad_y[1 : ch - 1, 1 : cw - 1] = gy
        grad_mag[1 : ch - 1, 1 : cw - 1] = mag
        edge_mask = mag > 0.15
        edge_pixels = int(np.count_nonzero(edge_mask))
    else:
        edge_pixels = 0
        edge_mask = np.zeros((0, 0), dtype=bool)
        gx = gy = mag = np.zeros((0, 0), dtype=np.float64)
    interior = max(1, (cw - 2) * (ch - 2))
    features["edge_density"] = edge_pixels / interior

    angle_bins = np.zeros(180, dtype=np.float64)
    if edge_pixels > 0:
        edge_gx = gx[edge_mask]
        edge_gy = gy[edge_mask]
        angle = np.arctan2(np.abs(edge_gy), np.abs(edge_gx)) * 180.0 / math.pi
        full_angle = np.arctan2(edge_gy, edge_gx) * 180.0 / math.pi
        full_angle = np.where(full_angle < 0, full_angle + 180.0, full_angle)
        bins = np.minimum(179, np.floor(full_angle).astype(np.int64))
        angle_bins = np.bincount(bins, minlength=180).astype(np.float64)
        horiz = int(np.count_nonzero(angle < 20))
        vert = int(np.count_nonzero(angle > 70))
        diag = edge_pixels - horiz - vert
        total_edge = edge_pixels
    else:
        horiz = vert = diag = total_edge = 0
    te = max(1, total_edge)
    features["pct_horizontal"] = horiz / te
    features["pct_vertical"] = vert / te
    features["pct_diagonal"] = diag / te
    features["dominant_angle"] = float(int(np.argmax(angle_bins)))

    gray_hist = np.bincount(
        np.minimum(15, np.floor(brightness_flat * 16).astype(np.int64)),
        minlength=16,
    )
    sat_hist = np.bincount(
        np.minimum(15, np.floor(saturation_flat * 16).astype(np.int64)),
        minlength=16,
    )
    for b in range(16):
        features[f"gray_hist_{b:02d}"] = float(gray_hist[b] / n)
        features[f"sat_hist_{b:02d}"] = float(sat_hist[b] / n)

    if cw >= 2 and ch >= 2:
        right = np.abs(brightness[0 : ch - 1, 0 : cw - 1] - brightness[0 : ch - 1, 1:cw])
        below = np.abs(brightness[0 : ch - 1, 0 : cw - 1] - brightness[1:ch, 0 : cw - 1])
        features["local_contrast"] = float(
            (np.sum(right) + np.sum(below)) / (2 * (cw - 1) * (ch - 1))
        )
    else:
        features["local_contrast"] = 0.0

    features["aspect_ratio"] = cw / max(1, ch)
    features["red_mean"] = float(np.sum(red) / n / 255.0)
    features["green_mean"] = float(np.sum(green) / n / 255.0)
    features["blue_mean"] = float(np.sum(blue) / n / 255.0)

    missing = [key for key in IMAGEPLOT_KEYS if key not in features]
    if missing:
        raise ValueError(f"missing features: {missing}")
    return {key: float(features[key]) for key in IMAGEPLOT_KEYS}


def extract_ip_features(path: Path, *, round_values: bool = True) -> dict[str, float]:
    rgb = load_rgb(path)
    resized = resize_imageplot(rgb)
    raw = extract_all_features(resized)
    mapped = {IP_BY_IMAGEPLOT[key]: raw[key] for key in IMAGEPLOT_KEYS}
    if round_values:
        return {name: round4(value) for name, value in mapped.items()}
    return mapped


def thumbnail_inputs_from_video_index(
    root: Path,
    video_records: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    inputs: list[dict[str, Any]] = []
    for record in video_records:
        video_id = record["id"]
        thumbnail = record["thumbnail"]
        if not isinstance(thumbnail, str) or not thumbnail.startswith(
            "assets/images/thumbnails/"
        ):
            raise ValueError(f"{video_id}: invalid thumbnail path {thumbnail!r}")
        if "media/" in thumbnail:
            raise ValueError(f"{video_id}: refused media/ path {thumbnail!r}")
        image_path = root / "site" / thumbnail
        if not image_path.is_file():
            raise FileNotFoundError(f"{video_id}: missing thumbnail {image_path}")
        source = record.get("source")
        if source == "AI":
            frame_policy = "existing-ai-thumbnail-at-00:00:01"
        elif source == "Human":
            frame_policy = "participant-first-decodable-frame-at-zero"
        else:
            raise ValueError(f"{video_id}: unsupported source {source!r}")
        inputs.append(
            {
                "id": video_id,
                "source": source,
                "imagePath": str(image_path),
                "imagePathRelative": f"site/{thumbnail}",
                "framePolicy": frame_policy,
                "imageHash": sha256_file(image_path),
            }
        )
    inputs.sort(key=lambda item: item["id"])
    ids = [item["id"] for item in inputs]
    if len(ids) != len(set(ids)):
        raise ValueError("duplicate video IDs in imageplot inputs")
    return inputs


def build_feature_rows(inputs: list[dict[str, Any]]) -> list[dict[str, Any]]:
    rows: list[dict[str, Any]] = []
    for item in inputs:
        features = extract_ip_features(Path(item["imagePath"]), round_values=True)
        if len(features) != FEATURE_COUNT:
            raise ValueError(f"{item['id']}: expected {FEATURE_COUNT} features")
        if any(not math.isfinite(value) for value in features.values()):
            raise ValueError(f"{item['id']}: non-finite feature value")
        row = {
            "V_Id": item["id"],
            "V_Source": item["source"],
            "V_Thumb": item["imagePathRelative"],
            "V_FramePolicy": item["framePolicy"],
            "V_ImgHash": item["imageHash"],
            **features,
        }
        rows.append(row)
    return rows


def write_csv(path: Path, rows: list[dict[str, Any]]) -> None:
    fieldnames = ["V_Id", "V_Source", "V_Thumb", "V_FramePolicy", "V_ImgHash", *IP_NAMES]
    path.parent.mkdir(parents=True, exist_ok=True)
    with path.open("w", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=fieldnames)
        writer.writeheader()
        for row in rows:
            writer.writerow({key: row[key] for key in fieldnames})


def build_analysis_manifest(
    rows: list[dict[str, Any]],
    inputs: list[dict[str, Any]],
    *,
    csv_path: Path,
) -> dict[str, Any]:
    source_counts: dict[str, int] = {}
    for row in rows:
        source_counts[row["V_Source"]] = source_counts.get(row["V_Source"], 0) + 1
    degree_names = ["IP_HueMean", "IP_HueStd", *[n for n in IP_NAMES if n.endswith("_Hue")]]
    zero_to_one = [
        name
        for name in IP_NAMES
        if name
        not in {
            "IP_HueMean",
            "IP_HueStd",
            "IP_BrtEnt",
            "IP_HueEnt",
            "IP_DomAng",
            "IP_AspRat",
            *degree_names,
        }
    ]
    return {
        "schemaVersion": SCHEMA_VERSION,
        "extractorVersion": EXTRACTOR_VERSION,
        "featureCount": FEATURE_COUNT,
        "assetCount": len(rows),
        "sourceCounts": source_counts,
        "resizePolicy": {
            "maxDim": MAX_DIM,
            "upscale": False,
            "resample": "Pillow.Image.Resampling.BILINEAR",
            "note": (
                "Closest practical default to browser canvas.drawImage; "
                "small photo drift expected."
            ),
        },
        "rounding": "round(value * 1e4) / 1e4",
        "framePolicies": sorted({item["framePolicy"] for item in inputs}),
        "quirks": [
            "ImagePlot hue_median is a circular mean; exported as IP_HueMean.",
            "Guide omits RGB means; they are included to reach 77 features.",
            "Brightness uses HSL lightness, not BT.601 luma.",
            "Population standard deviation (/n), not sample (/n-1).",
            "Aspect ratio uses resized canvas size.",
        ],
        "imageplotKeys": IMAGEPLOT_KEYS,
        "featureNames": IP_NAMES,
        "featureMap": IP_BY_IMAGEPLOT,
        "units": {
            "0to1": zero_to_one,
            "degrees": degree_names,
            "bits": ["IP_BrtEnt", "IP_HueEnt"],
            "integerDegrees": ["IP_DomAng"],
            "ratio": ["IP_AspRat"],
        },
        "inputs": [
            {
                "id": item["id"],
                "source": item["source"],
                "imagePathRelative": item["imagePathRelative"],
                "imageHash": item["imageHash"],
                "framePolicy": item["framePolicy"],
            }
            for item in inputs
        ],
        "csv": {
            "path": str(csv_path.relative_to(ROOT)),
            "sha256": sha256_file(csv_path),
        },
    }


def build_public_sidecar(
    rows: list[dict[str, Any]], analysis_manifest: dict[str, Any]
) -> dict[str, Any]:
    return {
        "schemaVersion": SCHEMA_VERSION,
        "extractorVersion": EXTRACTOR_VERSION,
        "featureCount": FEATURE_COUNT,
        "assetCount": len(rows),
        "sourceCounts": analysis_manifest["sourceCounts"],
        "featureNames": IP_NAMES,
        "records": [
            {"id": row["V_Id"], **{name: row[name] for name in IP_NAMES}} for row in rows
        ],
    }


def write_json(path: Path, payload: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps(payload, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )


def update_index_manifest(root: Path, sidecar_bytes: bytes) -> None:
    manifest_path = root / "site/assets/data/index-manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    artifacts = manifest.setdefault("artifacts", {})
    artifacts["imageplotFeatures"] = {
        "path": "assets/data/imageplot-features.v1.json",
        "sha256": hashlib.sha256(sidecar_bytes).hexdigest(),
    }
    manifest_path.write_text(
        json.dumps(manifest, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )


def validate_public_sidecar(
    sidecar: dict[str, Any],
    expected_ids: set[str],
) -> list[str]:
    errors: list[str] = []
    if sidecar.get("schemaVersion") != SCHEMA_VERSION:
        errors.append("imageplot sidecar schemaVersion mismatch")
    if sidecar.get("extractorVersion") != EXTRACTOR_VERSION:
        errors.append("imageplot sidecar extractorVersion mismatch")
    if sidecar.get("featureCount") != FEATURE_COUNT:
        errors.append("imageplot sidecar featureCount mismatch")
    if sidecar.get("featureNames") != IP_NAMES:
        errors.append("imageplot sidecar featureNames mismatch")
    records = sidecar.get("records")
    if not isinstance(records, list):
        return [*errors, "imageplot sidecar records must be a list"]
    if len(records) != len(expected_ids):
        errors.append(
            f"imageplot sidecar assetCount {len(records)} != expected {len(expected_ids)}"
        )
    seen: set[str] = set()
    allowed = {"id", *IP_NAMES}
    for index, record in enumerate(records):
        if not isinstance(record, dict):
            errors.append(f"imageplot record[{index}] must be an object")
            continue
        extra = set(record) - allowed
        if extra:
            errors.append(
                f"imageplot record[{index}] has forbidden keys: {sorted(extra)}"
            )
        video_id = record.get("id")
        if not isinstance(video_id, str) or not video_id:
            errors.append(f"imageplot record[{index}] missing id")
            continue
        if video_id in seen:
            errors.append(f"duplicate imageplot id {video_id}")
        seen.add(video_id)
        for name in IP_NAMES:
            value = record.get(name)
            if (
                not isinstance(value, (int, float))
                or isinstance(value, bool)
                or not math.isfinite(value)
            ):
                errors.append(f"{video_id}: {name} must be a finite number")
    if seen != expected_ids:
        missing = sorted(expected_ids - seen)
        unexpected = sorted(seen - expected_ids)
        if missing:
            errors.append(f"imageplot sidecar missing ids: {missing[:5]}")
        if unexpected:
            errors.append(f"imageplot sidecar unexpected ids: {unexpected[:5]}")
    return errors


def run_extraction(root: Path = ROOT) -> dict[str, Path]:
    video_path = root / "site/assets/data/video-index.v2.json"
    video_records = json.loads(video_path.read_text(encoding="utf-8"))
    inputs = thumbnail_inputs_from_video_index(root, video_records)
    rows = build_feature_rows(inputs)

    csv_path = root / "data/analysis/imageplot-features.v1.csv"
    analysis_path = root / "data/analysis/imageplot-features.v1.json"
    public_path = root / "site/assets/data/imageplot-features.v1.json"

    write_csv(csv_path, rows)
    analysis_manifest = build_analysis_manifest(rows, inputs, csv_path=csv_path)
    write_json(analysis_path, analysis_manifest)
    sidecar = build_public_sidecar(rows, analysis_manifest)
    write_json(public_path, sidecar)

    expected_ids = {record["id"] for record in video_records}
    errors = validate_public_sidecar(sidecar, expected_ids)
    if errors:
        raise ValueError("\n".join(errors))
    update_index_manifest(root, public_path.read_bytes())
    return {
        "csv": csv_path,
        "analysis": analysis_path,
        "public": public_path,
    }


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--root",
        type=Path,
        default=ROOT,
        help="Repository root (default: detected from script location)",
    )
    args = parser.parse_args(argv)
    paths = run_extraction(args.root.resolve())
    print(
        "Wrote "
        f"{paths['csv'].relative_to(args.root)} "
        f"{paths['analysis'].relative_to(args.root)} "
        f"{paths['public'].relative_to(args.root)}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
