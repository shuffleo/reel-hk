#!/usr/bin/env python3
"""Precompute 8x8 JPEG blur-up placeholders for explorer video meshes.

Reads committed site thumbnails and copies RGB means from the public ImagePlot
sidecar (IP_RMean / IP_GMean / IP_BMean). Does not re-run the 77-feature
extractor. Missing thumbnails fail hard.
"""

from __future__ import annotations

import argparse
import base64
import hashlib
import io
import json
import math
from pathlib import Path
from typing import Any

from PIL import Image

try:
    from imageplot_features import thumbnail_inputs_from_video_index
except ModuleNotFoundError:
    from scripts.imageplot_features import thumbnail_inputs_from_video_index

ROOT = Path(__file__).resolve().parents[1]
PLACEHOLDER_SIZE = 8
JPEG_QUALITY = 42
SCHEMA_VERSION = 1
PLACEHOLDER_VERSION = "thumbnail-placeholders-v1"
PUBLIC_PATH = Path("site/assets/data/thumbnail-placeholders.v1.json")
IMAGEPLOT_PATH = Path("site/assets/data/imageplot-features.v1.json")
VIDEO_INDEX_PATH = Path("site/assets/data/video-index.v2.json")
MANIFEST_PATH = Path("site/assets/data/index-manifest.json")
MEAN_NAMES = ("IP_RMean", "IP_GMean", "IP_BMean")


def sha256_bytes(payload: bytes) -> str:
    return hashlib.sha256(payload).hexdigest()


def encode_placeholder_jpeg(image_path: Path, size: int = PLACEHOLDER_SIZE) -> str:
    if not image_path.is_file():
        raise FileNotFoundError(f"missing thumbnail {image_path}")
    with Image.open(image_path) as image:
        rgb = image.convert("RGB")
        tiny = rgb.resize((size, size), Image.Resampling.BILINEAR)
    buffer = io.BytesIO()
    tiny.save(buffer, format="JPEG", quality=JPEG_QUALITY, optimize=True)
    jpeg = buffer.getvalue()
    if not jpeg:
        raise ValueError(f"{image_path}: empty JPEG placeholder")
    return base64.b64encode(jpeg).decode("ascii")


def rgb_means_by_id(imageplot: dict[str, Any]) -> dict[str, dict[str, float]]:
    records = imageplot.get("records")
    if not isinstance(records, list):
        raise ValueError("imageplot sidecar records must be a list")
    means: dict[str, dict[str, float]] = {}
    for record in records:
        video_id = record.get("id")
        if not isinstance(video_id, str) or not video_id:
            raise ValueError("imageplot sidecar record missing id")
        values: dict[str, float] = {}
        for name in MEAN_NAMES:
            value = record.get(name)
            if (
                not isinstance(value, (int, float))
                or isinstance(value, bool)
                or not math.isfinite(value)
            ):
                raise ValueError(f"{video_id}: {name} missing from ImagePlot sidecar")
            values[name] = float(value)
        means[video_id] = values
    return means


def build_placeholder_sidecar(
    *,
    video_records: list[dict[str, Any]],
    imageplot: dict[str, Any],
    root: Path,
    size: int = PLACEHOLDER_SIZE,
) -> dict[str, Any]:
    inputs = thumbnail_inputs_from_video_index(root, video_records)
    means = rgb_means_by_id(imageplot)
    expected_ids = {record["id"] for record in video_records}
    if set(means) != expected_ids:
        missing = sorted(expected_ids - set(means))
        extra = sorted(set(means) - expected_ids)
        raise ValueError(
            f"ImagePlot RGB means ID join failed missing={missing[:5]} extra={extra[:5]}"
        )
    records = []
    for item in inputs:
        jpeg_b64 = encode_placeholder_jpeg(Path(item["imagePath"]), size=size)
        record = {
            "id": item["id"],
            "jpegBase64": jpeg_b64,
            **means[item["id"]],
        }
        records.append(record)
    return {
        "schemaVersion": SCHEMA_VERSION,
        "placeholderVersion": PLACEHOLDER_VERSION,
        "size": size,
        "assetCount": len(records),
        "records": records,
    }


def validate_placeholder_sidecar(
    sidecar: dict[str, Any],
    expected_ids: set[str],
    imageplot: dict[str, Any] | None = None,
    *,
    size: int = PLACEHOLDER_SIZE,
) -> list[str]:
    errors: list[str] = []
    if sidecar.get("schemaVersion") != SCHEMA_VERSION:
        errors.append("placeholder sidecar schemaVersion must be 1")
    if sidecar.get("placeholderVersion") != PLACEHOLDER_VERSION:
        errors.append("placeholder sidecar placeholderVersion mismatch")
    if sidecar.get("size") != size:
        errors.append(f"placeholder sidecar size must be {size}")
    records = sidecar.get("records")
    if not isinstance(records, list):
        return errors + ["placeholder sidecar records must be a list"]
    if sidecar.get("assetCount") != len(records):
        errors.append("placeholder sidecar assetCount mismatch")
    seen: set[str] = set()
    means = rgb_means_by_id(imageplot) if imageplot is not None else None
    for record in records:
        video_id = record.get("id")
        prefix = f"placeholder {video_id!r}"
        if not isinstance(video_id, str) or not video_id:
            errors.append("placeholder record missing id")
            continue
        if video_id in seen:
            errors.append(f"{prefix}: duplicate id")
        seen.add(video_id)
        jpeg_b64 = record.get("jpegBase64")
        if not isinstance(jpeg_b64, str) or not jpeg_b64:
            errors.append(f"{prefix}: jpegBase64 must be a non-empty string")
        else:
            try:
                raw = base64.b64decode(jpeg_b64, validate=True)
                with Image.open(io.BytesIO(raw)) as image:
                    if image.size != (size, size):
                        errors.append(
                            f"{prefix}: JPEG is {image.size}, expected {(size, size)}"
                        )
            except Exception as exc:  # noqa: BLE001 — validation surface
                errors.append(f"{prefix}: invalid JPEG ({exc})")
        for name in MEAN_NAMES:
            value = record.get(name)
            if (
                not isinstance(value, (int, float))
                or isinstance(value, bool)
                or not math.isfinite(value)
            ):
                errors.append(f"{prefix}: {name} must be a finite number")
            elif means is not None:
                if video_id not in means:
                    errors.append(f"{prefix}: {name} missing from ImagePlot sidecar")
                elif abs(value - means[video_id][name]) > 1e-6:
                    errors.append(f"{prefix}: {name} does not match ImagePlot sidecar")
    if seen != expected_ids:
        missing = sorted(expected_ids - seen)
        extra = sorted(seen - expected_ids)
        if missing:
            errors.append(f"placeholder sidecar missing ids: {missing[:5]}")
        if extra:
            errors.append(f"placeholder sidecar unexpected ids: {extra[:5]}")
    return errors


def update_index_manifest(root: Path, sidecar_bytes: bytes) -> None:
    manifest_path = root / MANIFEST_PATH
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    artifacts = manifest.setdefault("artifacts", {})
    artifacts["thumbnailPlaceholders"] = {
        "path": "assets/data/thumbnail-placeholders.v1.json",
        "sha256": sha256_bytes(sidecar_bytes),
    }
    manifest_path.write_text(
        json.dumps(manifest, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )


def run(root: Path = ROOT) -> Path:
    video_records = json.loads((root / VIDEO_INDEX_PATH).read_text(encoding="utf-8"))
    imageplot = json.loads((root / IMAGEPLOT_PATH).read_text(encoding="utf-8"))
    sidecar = build_placeholder_sidecar(
        video_records=video_records,
        imageplot=imageplot,
        root=root,
    )
    expected_ids = {record["id"] for record in video_records}
    errors = validate_placeholder_sidecar(sidecar, expected_ids, imageplot)
    if errors:
        raise ValueError("\n".join(errors))
    output_path = root / PUBLIC_PATH
    payload = json.dumps(sidecar, indent=2, ensure_ascii=False) + "\n"
    output_path.write_text(payload, encoding="utf-8")
    update_index_manifest(root, payload.encode("utf-8"))
    return output_path


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--root",
        type=Path,
        default=ROOT,
        help="Repository root (default: detected from script location)",
    )
    args = parser.parse_args(argv)
    path = run(args.root.resolve())
    print(f"Wrote {path.relative_to(args.root.resolve())}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
