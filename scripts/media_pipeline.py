#!/usr/bin/env python3
"""Index, migrate, convert, validate, upload, and smoke-test Réel media."""

from __future__ import annotations

import argparse
import hashlib
import json
import mimetypes
import os
import re
import shutil
import ssl
import subprocess
import sys
import tempfile
import unicodedata
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
VIDEO_EXTENSIONS = {".mp4", ".mov"}
PARTICIPANT_CONFIG = {
    "Eva Ng": ("eva", "pev"),
    "HY": ("hy", "phy"),
    "Joseph Lin": ("joseph", "pjo"),
    "Leo": ("leo", "ple"),
}
CONVERSION_SETTINGS = {
    "container": "webm",
    "videoCodec": "libvpx-vp9",
    "audioCodec": "libopus",
    "videoCrf": 34,
    "audioBitrate": "96k",
    "maxLongEdge": 1080,
    "fps": 30,
    "pixelFormat": "yuv420p",
}
FIRST_FRAME_SETTINGS = {
    "frameIndex": 0,
    "timestampSeconds": 0,
    "width": 256,
    "height": 455,
    "filter": (
        "scale=256:455:force_original_aspect_ratio=decrease,"
        "format=rgb24"
    ),
    "jpegQuality": 2,
}
SAFE_PARTICIPANT_SLUG = re.compile(r"^[a-z0-9-]+$")

BEAMS_TAXONOMY = {
    "B": {
        "nameZh": "信念和價值觀",
        "nameEn": "Belief and Value",
        "labels": ["同鄉", "種族", "祠堂", "信仰", "妖魔鬼怪", "反面教材", "校園"],
    },
    "E": {
        "nameZh": "日常生活風格",
        "nameEn": "Everyday Lifestyle",
        "labels": ["甜品", "廢水", "公園", "泳池", "檔口", "花紋", "吉祥物"],
    },
    "A": {
        "nameZh": "藝術和創造",
        "nameEn": "Arts and Creation",
        "labels": ["雕塑", "壁畫", "娛樂", "手工藝", "書法", "屎橋", "排練"],
    },
    "M": {
        "nameZh": "記憶",
        "nameEn": "Memories",
        "labels": ["殖民色彩", "地標", "老字號", "生招牌", "唐樓", "褪色", "路牌"],
    },
    "S": {
        "nameZh": "主觀體驗概念",
        "nameEn": "Subjective exp. & ideas",
        "labels": ["落場時間", "前世今生", "天空", "時間觀", "滴水", "相聚", "呼吸"],
    },
}
BEAMS_BY_LABEL = {
    label: category
    for category, details in BEAMS_TAXONOMY.items()
    for label in details["labels"]
}

# Curatorial suggestions for participant vocabulary outside the canonical 35 labels.
# These remain review-required and preserve the participant's original term.
NONCANONICAL_MAP: dict[str, tuple[str, str | None, float]] = {
    "密集": ("E", None, 0.55),
    "建築": ("M", "唐樓", 0.75),
    "住屋": ("M", "唐樓", 0.75),
    "馬賽克": ("A", "壁畫", 0.8),
    "色彩": ("A", "壁畫", 0.6),
    "天后廟": ("B", "祠堂", 0.9),
    "空間": ("S", None, 0.5),
    "街坊": ("B", "同鄉", 0.75),
    "老樹": ("E", "公園", 0.75),
    "樹木": ("E", "公園", 0.8),
    "樹林": ("E", "公園", 0.8),
    "樹根": ("E", "公園", 0.75),
    "小巴": ("E", None, 0.65),
    "貨車": ("E", None, 0.65),
    "居住": ("E", None, 0.7),
    "工具": ("E", None, 0.65),
    "日常": ("E", None, 0.8),
    "街邊": ("E", None, 0.7),
    "工藝": ("A", "手工藝", 0.95),
    "老店": ("M", "老字號", 0.95),
    "招牌": ("M", "生招牌", 0.9),
    "果欄": ("E", "檔口", 0.85),
    "生果批發": ("E", "檔口", 0.85),
    "白底紅字": ("A", "書法", 0.7),
    "字體": ("A", "書法", 0.85),
    "質感": ("A", "手工藝", 0.55),
    "鐵皮": ("M", "褪色", 0.6),
    "生鏽": ("M", "褪色", 0.8),
    "鐵閘": ("E", "檔口", 0.7),
    "堆疊": ("A", None, 0.5),
    "生活": ("E", None, 0.8),
    "時間流動": ("S", "時間觀", 0.95),
    "生存": ("B", None, 0.55),
    "價值": ("B", None, 0.8),
    "社區": ("B", "同鄉", 0.75),
    "家庭": ("B", "同鄉", 0.65),
    "竹棚": ("A", "手工藝", 0.8),
    "維修": ("A", "手工藝", 0.6),
    "粗獷建築": ("M", "唐樓", 0.7),
    "廚具": ("E", None, 0.7),
    "貓": ("E", "吉祥物", 0.7),
    "寄託": ("S", None, 0.7),
    "情感": ("S", None, 0.75),
    "毛孩": ("E", "吉祥物", 0.75),
    "街道": ("E", None, 0.65),
    "陳枝記": ("M", "老字號", 0.9),
    "葫蘆": ("A", "手工藝", 0.65),
    "信鄰里關係": ("B", "同鄉", 0.85),
    "信互助網絡": ("B", "同鄉", 0.85),
    "基道小學": ("B", "校園", 0.95),
    "百老匯電影中心": ("A", "娛樂", 0.9),
    "單車": ("E", None, 0.7),
    "古蹟": ("M", "地標", 0.9),
    "導賞團": ("S", "相聚", 0.65),
    "利和秤號": ("M", "老字號", 0.9),
    "秤": ("E", None, 0.55),
    "大自然": ("E", "公園", 0.85),
    "道路": ("E", None, 0.7),
    "交通": ("E", None, 0.8),
    "黃昏": ("S", "天空", 0.8),
}


def normalize_tag(value: str) -> str:
    return unicodedata.normalize("NFC", value).strip()


def classify_tag(tag: str, category_hint: str | None = None) -> dict[str, Any]:
    raw = tag
    normalized = normalize_tag(tag)
    if normalized in BEAMS_BY_LABEL:
        category = BEAMS_BY_LABEL[normalized]
        return {
            "rawTag": raw,
            "normalizedTag": normalized,
            "beamsCategory": category,
            "beamsLabel": normalized,
            "confidence": 1.0,
            "reviewStatus": "approved",
        }
    category, label, confidence = NONCANONICAL_MAP.get(
        normalized, (category_hint, None, 0.35)
    )
    return {
        "rawTag": raw,
        "normalizedTag": normalized,
        "beamsCategory": category,
        "beamsLabel": label,
        "confidence": confidence,
        "reviewStatus": "review",
    }


def _hashtag_tokens(stem: str) -> list[str]:
    return [
        normalize_tag(match)
        for match in re.findall(r"#([^#]+?)(?=\s*#|$)", stem)
        if normalize_tag(match)
    ]


def parse_participant_filename(participant: str, filename: str) -> dict[str, Any]:
    stem = Path(filename).stem
    if participant == "HY":
        match = re.match(
            r"^(?P<category>[ABEMS])\s+最油麻地嘅\s+(?P<label>.+?)\s+"
            r"(?P<sequence>\d+)(?P<hashtags>(?:\s+#.*)?)$",
            stem,
        )
        if not match:
            raise ValueError(f"unrecognized HY filename: {filename}")
        tags = [normalize_tag(match.group("label"))]
        tags.extend(_hashtag_tokens(match.group("hashtags")))
        return {
            "categoryHint": match.group("category"),
            "primaryLabel": tags[0],
            "sequence": int(match.group("sequence")),
            "tags": tags,
        }
    if participant == "Eva Ng":
        sequence_match = re.search(r"\s+(\d+)$", stem)
        sequence = int(sequence_match.group(1)) if sequence_match else 1
        tag_stem = stem[: sequence_match.start()] if sequence_match else stem
        return {
            "categoryHint": None,
            "primaryLabel": None,
            "sequence": sequence,
            "tags": _hashtag_tokens(tag_stem),
        }
    if participant == "Joseph Lin":
        tags = [
            normalize_tag(token.removeprefix("最油麻地嘅"))
            for token in _hashtag_tokens(stem)
        ]
        return {
            "categoryHint": None,
            "primaryLabel": None,
            "sequence": 1,
            "tags": tags,
        }
    if participant == "Leo":
        tags = [normalize_tag(token) for token in stem.split() if normalize_tag(token)]
        return {
            "categoryHint": None,
            "primaryLabel": None,
            "sequence": 1,
            "tags": tags,
        }
    raise ValueError(f"unknown participant: {participant}")


def sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def first_frame_output_path(root: Path, record: dict[str, Any]) -> Path:
    participant_slug = record.get("participantSlug", "")
    asset_id = record.get("id", "")
    if not SAFE_PARTICIPANT_SLUG.fullmatch(participant_slug):
        raise ValueError(f"unsafe participant slug: {participant_slug}")
    if not SAFE_ASSET_NAME.fullmatch(asset_id):
        raise ValueError(f"unsafe participant asset ID: {asset_id}")
    return (
        root
        / f"media/participant-videos/{participant_slug}/first-frame/{asset_id}.jpg"
    )


def first_frame_public_path(root: Path, record: dict[str, Any]) -> Path:
    asset_id = record.get("id", "")
    if not SAFE_ASSET_NAME.fullmatch(asset_id):
        raise ValueError(f"unsafe participant asset ID: {asset_id}")
    return root / f"site/assets/images/thumbnails/participants/{asset_id}.jpg"


def first_frame_command(source: Path, output: Path) -> list[str]:
    return [
        "ffmpeg",
        "-hide_banner",
        "-loglevel",
        "error",
        "-i",
        str(source),
        "-map",
        "0:v:0",
        "-frames:v",
        "1",
        "-vf",
        FIRST_FRAME_SETTINGS["filter"],
        "-q:v",
        str(FIRST_FRAME_SETTINGS["jpegQuality"]),
        "-f",
        "image2",
        "-y",
        str(output),
    ]


def first_frame_fits_max_box(width: Any, height: Any) -> bool:
    return (
        isinstance(width, int)
        and isinstance(height, int)
        and 1 <= width <= FIRST_FRAME_SETTINGS["width"]
        and 1 <= height <= FIRST_FRAME_SETTINGS["height"]
    )


def _black_run_rows(image: Any, *, from_top: bool, thresh: int = 12) -> int:
    gray = image.convert("L")
    width, height = gray.size
    pixels = gray.load()
    rows = range(height) if from_top else range(height - 1, -1, -1)
    run = 0
    step = max(1, width // 32)
    for y in rows:
        mean = sum(pixels[x, y] for x in range(0, width, step)) / (width // step)
        if mean < thresh:
            run += 1
        else:
            break
    return run


def _black_run_cols(image: Any, *, from_left: bool, thresh: int = 12) -> int:
    gray = image.convert("L")
    width, height = gray.size
    pixels = gray.load()
    cols = range(width) if from_left else range(width - 1, -1, -1)
    run = 0
    step = max(1, height // 32)
    for x in cols:
        mean = sum(pixels[x, y] for y in range(0, height, step)) / (height // step)
        if mean < thresh:
            run += 1
        else:
            break
    return run


def crop_letterbox_bands(image: Any, *, thresh: int = 12):
    """Crop uniform black rows/columns from a still. No fill."""
    top = _black_run_rows(image, from_top=True, thresh=thresh)
    bottom = _black_run_rows(image, from_top=False, thresh=thresh)
    left = _black_run_cols(image, from_left=True, thresh=thresh)
    right = _black_run_cols(image, from_left=False, thresh=thresh)
    if top == 0 and bottom == 0 and left == 0 and right == 0:
        return image, False
    remaining_width = image.width - left - right
    remaining_height = image.height - top - bottom
    if remaining_width < 1 or remaining_height < 1:
        return image, False
    cropped = image.crop((left, top, image.width - right, image.height - bottom))
    return cropped, True


def crop_committed_human_thumbnails(root: Path = ROOT, *, thresh: int = 12) -> list[str]:
    """Crop top/bottom black bands from committed Human JPEGs when media/ is absent."""
    from PIL import Image  # type: ignore

    thumbs = root / "site/assets/images/thumbnails/participants"
    changed: list[str] = []
    for path in sorted(thumbs.glob("*.jpg")):
        with Image.open(path) as image:
            rgb = image.convert("RGB")
            cropped, did_crop = crop_letterbox_bands(rgb, thresh=thresh)
            if not did_crop:
                continue
            payload = cropped.copy()
        payload.save(path, format="JPEG", quality=95, optimize=True)
        changed.append(path.name)
    return changed


def refresh_first_frame_manifest_from_public_thumbs(root: Path = ROOT) -> None:
    manifest_path = root / "data/manifests/participant-first-frames.json"
    manifest = read_json(manifest_path)
    manifest["frameSettings"] = dict(FIRST_FRAME_SETTINGS)
    for record in manifest["records"]:
        public_path = root / record["publicThumbnailPath"]
        image_info = validate_first_frame_image(public_path)
        record["settings"] = dict(FIRST_FRAME_SETTINGS)
        record["imageHash"] = sha256_file(public_path)
        record.update(image_info)
    write_json(manifest_path, manifest)


def validate_first_frame_image(path: Path) -> dict[str, Any]:
    try:
        from PIL import Image, ImageStat  # type: ignore
    except ImportError as error:
        raise RuntimeError("Pillow is required to validate first-frame JPGs") from error

    with Image.open(path) as image:
        image.load()
        if image.format != "JPEG":
            raise RuntimeError(f"first frame is not a JPEG: {path}")
        rgb = image.convert("RGB")
        grayscale = rgb.convert("L")
        extrema = grayscale.getextrema()
        mean_luma = round(ImageStat.Stat(grayscale).mean[0], 3)
        contrast_range = extrema[1] - extrema[0]
        return {
            "width": image.width,
            "height": image.height,
            "format": image.format,
            "meanLuma": mean_luma,
            "contrastRange": contrast_range,
            "isLikelyBlank": mean_luma <= 5 or contrast_range <= 2,
        }


def extract_first_frame(source: Path, output: Path) -> dict[str, Any]:
    if not source.is_file():
        raise FileNotFoundError(source)
    output.parent.mkdir(parents=True, exist_ok=True)
    temporary_path: Path | None = None
    try:
        with tempfile.NamedTemporaryFile(
            prefix=f".{output.stem}.",
            suffix=".partial.jpg",
            dir=output.parent,
            delete=False,
        ) as temporary:
            temporary_path = Path(temporary.name)
        subprocess.run(
            first_frame_command(source, temporary_path),
            check=True,
            capture_output=True,
        )
        if not temporary_path.is_file() or temporary_path.stat().st_size == 0:
            raise RuntimeError(f"ffmpeg produced no first frame: {source}")
        image_info = validate_first_frame_image(temporary_path)
        if not first_frame_fits_max_box(image_info["width"], image_info["height"]):
            raise RuntimeError(f"unexpected first-frame dimensions: {source}")
        temporary_path.replace(output)
        return image_info
    finally:
        if temporary_path is not None:
            temporary_path.unlink(missing_ok=True)


def publish_first_frame(source: Path, public_path: Path) -> None:
    if not source.is_file():
        raise FileNotFoundError(source)
    public_path.parent.mkdir(parents=True, exist_ok=True)
    temporary_path: Path | None = None
    try:
        with tempfile.NamedTemporaryFile(
            prefix=f".{public_path.stem}.",
            suffix=".partial.jpg",
            dir=public_path.parent,
            delete=False,
        ) as temporary:
            temporary_path = Path(temporary.name)
        shutil.copyfile(source, temporary_path)
        temporary_path.replace(public_path)
    finally:
        if temporary_path is not None:
            temporary_path.unlink(missing_ok=True)


def first_frame_manifest_entry(
    record: dict[str, Any],
    status: str,
    source_hash: str,
    output_path: str,
    public_path: str,
    image_info: dict[str, Any],
    image_hash: str,
) -> dict[str, Any]:
    return {
        "schemaVersion": 1,
        "assetId": record["id"],
        "participantSlug": record["participantSlug"],
        "status": status,
        "sourceHash": source_hash,
        "sourcePath": record["localSource"],
        "outputPath": output_path,
        "publicThumbnailPath": public_path,
        "frameIndex": FIRST_FRAME_SETTINGS["frameIndex"],
        "timestampSeconds": FIRST_FRAME_SETTINGS["timestampSeconds"],
        "settings": dict(FIRST_FRAME_SETTINGS),
        "imageHash": image_hash,
        **image_info,
    }


def build_first_frame_records(
    root: Path, records: list[dict[str, Any]]
) -> list[dict[str, Any]]:
    results: list[dict[str, Any]] = []
    for record in sorted(records, key=lambda item: item["id"]):
        source = root / record["localSource"]
        output = first_frame_output_path(root, record)
        public_path = first_frame_public_path(root, record)
        if not source.is_file():
            raise FileNotFoundError(source)
        source_hash = sha256_file(source)
        if source_hash != record["original"]["sha256"]:
            raise RuntimeError(f"{record['id']}: source hash changed")
        if output.exists():
            image_info = validate_first_frame_image(output)
            status = "existing"
        else:
            image_info = extract_first_frame(source, output)
            status = "generated"
        publish_first_frame(output, public_path)
        results.append(
            first_frame_manifest_entry(
                record,
                status=status,
                source_hash=source_hash,
                output_path=_relative(output, root),
                public_path=_relative(public_path, root),
                image_info=image_info,
                image_hash=sha256_file(output),
            )
        )
    return results


def _relative(path: Path, root: Path) -> str:
    return path.relative_to(root).as_posix()


def build_ai_migration(
    root: Path, records: list[dict[str, Any]]
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    migration = []
    assets = []
    for sequence, record in enumerate(records, start=1):
        asset_id = f"gai{sequence:04d}"
        original_path = root / "public" / record["path"]
        if not original_path.exists():
            # Allow validation after migration.
            candidates = sorted(
                (root / "media/genai/recraft-kling/source").glob(f"{asset_id}.*")
            )
            if not candidates:
                raise FileNotFoundError(original_path)
            source_path = candidates[0]
        else:
            source_path = original_path
        source_hash = sha256_file(source_path)
        extension = source_path.suffix.lower()
        destination = (
            root / "media/genai/recraft-kling/source" / f"{asset_id}{extension}"
        )
        webm_name = f"{asset_id}{source_hash[:8]}.webm"
        old_thumbnail = root / "public" / record["thumbnail"]
        thumbnail_destination = (
            root / "site/assets/images/thumbnails" / f"{asset_id}.jpg"
        )
        item = {
            "assetId": asset_id,
            "sourceHash": source_hash,
            "originalPath": _relative(original_path, root),
            "sourcePath": _relative(source_path, root),
            "destinationPath": _relative(destination, root),
            "thumbnailOriginalPath": _relative(old_thumbnail, root),
            "thumbnailDestinationPath": _relative(thumbnail_destination, root),
            "webmPath": f"media/genai/recraft-kling/webm/{webm_name}",
            "r2Key": f"ai/{webm_name}",
        }
        migration.append(item)
        assets.append(
            {
                "schemaVersion": 1,
                "id": asset_id,
                "legacyId": record["id"],
                "title": record["title"],
                "category": record["category"],
                "categoryCode": record["category"].split(" ", 1)[0],
                "label": record["label"],
                "tags": [record["label"]],
                "source": "AI",
                "generatorPipeline": "recraft-kling",
                "coordinates": record["coordinates"],
                "thumbnail": f"assets/images/thumbnails/{asset_id}.jpg",
                "r2Key": item["r2Key"],
                "localSource": item["destinationPath"],
                "localWebm": item["webmPath"],
                "original": {
                    "path": item["originalPath"],
                    "filename": Path(item["originalPath"]).name,
                    "sha256": source_hash,
                },
            }
        )
    return migration, assets


def _participant_files(root: Path) -> list[tuple[str, Path]]:
    legacy = root / "Participant videos"
    files: list[tuple[str, Path]] = []
    for participant in PARTICIPANT_CONFIG:
        legacy_dir = legacy / participant
        if legacy_dir.exists():
            files.extend(
                (participant, path)
                for path in legacy_dir.iterdir()
                if path.is_file() and path.suffix.lower() in VIDEO_EXTENSIONS
            )
            continue
        slug, _ = PARTICIPANT_CONFIG[participant]
        source_dir = root / f"media/participant-videos/{slug}/source"
        files.extend(
            (participant, path)
            for path in source_dir.glob("*")
            if path.is_file() and path.suffix.lower() in VIDEO_EXTENSIONS
        )
    return sorted(files, key=lambda item: (item[0], unicodedata.normalize("NFC", item[1].name)))


def build_participant_migration(root: Path) -> list[dict[str, Any]]:
    grouped: dict[str, list[Path]] = {name: [] for name in PARTICIPANT_CONFIG}
    for participant, path in _participant_files(root):
        grouped[participant].append(path)
    migration: list[dict[str, Any]] = []
    for participant, files in grouped.items():
        slug, prefix = PARTICIPANT_CONFIG[participant]
        for sequence, source_path in enumerate(files, start=1):
            asset_id = f"{prefix}{sequence:04d}"
            source_hash = sha256_file(source_path)
            extension = source_path.suffix.lower()
            destination = (
                root
                / f"media/participant-videos/{slug}/source/{asset_id}{extension}"
            )
            webm_name = f"{asset_id}{source_hash[:8]}.webm"
            original_name = source_path.name
            if source_path.parent.name == "source" and SAFE_ASSET_NAME.match(source_path.stem):
                existing = _load_existing_participant(root, asset_id)
                if existing:
                    original_name = existing["original"]["filename"]
            parsed = parse_participant_filename(participant, original_name)
            mappings = [
                classify_tag(tag, parsed["categoryHint"]) for tag in parsed["tags"]
            ]
            migration.append(
                {
                    "schemaVersion": 1,
                    "assetId": asset_id,
                    "participant": participant,
                    "participantSlug": slug,
                    "sequence": parsed["sequence"],
                    "sourceHash": source_hash,
                    "originalPath": _relative(source_path, root),
                    "originalFilename": original_name,
                    "sourcePath": _relative(source_path, root),
                    "destinationPath": _relative(destination, root),
                    "webmPath": (
                        f"media/participant-videos/{slug}/webm/{webm_name}"
                    ),
                    "r2Key": f"participants/{slug}/{webm_name}",
                    "tags": parsed["tags"],
                    "tagMappings": mappings,
                    "categoryHint": parsed["categoryHint"],
                    "primaryLabel": parsed["primaryLabel"],
                    "sourceFormat": extension.lstrip("."),
                }
            )
    return migration


SAFE_ASSET_NAME = re.compile(r"^[a-z0-9]+$")


def _load_existing_participant(root: Path, asset_id: str) -> dict[str, Any] | None:
    manifest = root / "data/participant-media.json"
    if not manifest.exists():
        return None
    for item in read_json(manifest):
        if item["id"] == asset_id:
            return item
    return None


def participant_asset_records(migration: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [
        {
            "schemaVersion": 1,
            "id": item["assetId"],
            "participant": item["participant"],
            "participantSlug": item["participantSlug"],
            "sequence": item["sequence"],
            "tags": item["tags"],
            "tagMappings": item["tagMappings"],
            "categoryHint": item["categoryHint"],
            "primaryLabel": item["primaryLabel"],
            "sourceFormat": item["sourceFormat"],
            "localSource": item["destinationPath"],
            "localWebm": item["webmPath"],
            "r2Key": item["r2Key"],
            "original": {
                "path": item["originalPath"],
                "filename": item["originalFilename"],
                "sha256": item["sourceHash"],
            },
        }
        for item in migration
    ]


def validate_manifest(records: list[dict[str, Any]]) -> list[str]:
    errors: list[str] = []
    ids: set[str] = set()
    hashes: set[str] = set()
    for index, record in enumerate(records):
        asset_id = record.get("id")
        source_hash = record.get("sourceHash") or record.get("original", {}).get("sha256")
        if not isinstance(asset_id, str) or not SAFE_ASSET_NAME.fullmatch(asset_id):
            errors.append(f"record {index}: unsafe id")
        elif asset_id in ids:
            errors.append(f"record {index}: duplicate id {asset_id}")
        ids.add(asset_id)
        if not isinstance(source_hash, str) or not re.fullmatch(r"[a-f0-9]{64}", source_hash):
            errors.append(f"record {index}: invalid source hash")
        elif source_hash in hashes:
            errors.append(f"record {index}: duplicate source hash {source_hash}")
        hashes.add(source_hash)
    return errors


def read_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def write_json(path: Path, value: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps(value, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )


def _apply_move(root: Path, item: dict[str, Any], source_key: str, dest_key: str) -> None:
    source = root / item[source_key]
    destination = root / item[dest_key]
    if destination.exists():
        if sha256_file(destination) != item["sourceHash"]:
            raise RuntimeError(f"destination hash mismatch: {destination}")
        return
    destination.parent.mkdir(parents=True, exist_ok=True)
    shutil.move(str(source), str(destination))


def command_migrate(args: argparse.Namespace) -> None:
    legacy_metadata = ROOT / "public/metadata.json"
    if legacy_metadata.exists():
        ai_migration, ai_assets = build_ai_migration(ROOT, read_json(legacy_metadata))
    else:
        ai_assets = read_json(ROOT / "site/assets/data/ai-videos.json")
        ai_migration = read_json(ROOT / "data/manifests/ai-migration.json")
    participant_migration = build_participant_migration(ROOT)
    participant_assets = participant_asset_records(participant_migration)
    if len(ai_migration) != 140 or len(participant_migration) != 60:
        raise RuntimeError(
            f"expected 140 AI and 60 participant videos; found "
            f"{len(ai_migration)} and {len(participant_migration)}"
        )
    errors = validate_manifest(ai_assets) + validate_manifest(participant_assets)
    if errors:
        raise RuntimeError("\n".join(errors))

    report = {
        "schemaVersion": 1,
        "status": "dry-run" if args.dry_run else "applied",
        "counts": {"ai": len(ai_migration), "participants": len(participant_migration)},
        "ai": ai_migration,
        "participants": participant_migration,
    }
    write_json(ROOT / "data/manifests/migration-dry-run.json", report)
    if args.dry_run:
        print("Dry run passed: 140 AI + 60 participant videos indexed.")
        return

    for item in ai_migration:
        _apply_move(ROOT, item, "sourcePath", "destinationPath")
        thumbnail_source = ROOT / item["thumbnailOriginalPath"]
        thumbnail_destination = ROOT / item["thumbnailDestinationPath"]
        if not thumbnail_destination.exists():
            thumbnail_destination.parent.mkdir(parents=True, exist_ok=True)
            shutil.move(str(thumbnail_source), str(thumbnail_destination))
    for item in participant_migration:
        _apply_move(ROOT, item, "sourcePath", "destinationPath")

    # Move the deployable app and non-site references into their durable homes.
    app_moves = {
        ROOT / "public/index.html": ROOT / "site/index.html",
        ROOT / "public/styles.css": ROOT / "site/assets/css/styles.css",
        ROOT / "public/main.js": ROOT / "site/assets/js/main.js",
    }
    for source, destination in app_moves.items():
        if source.exists() and not destination.exists():
            destination.parent.mkdir(parents=True, exist_ok=True)
            shutil.move(str(source), str(destination))
    reference_source = ROOT / "reference"
    reference_destination = ROOT / "planning/reference"
    if reference_source.exists() and not reference_destination.exists():
        reference_destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.move(str(reference_source), str(reference_destination))
    if args.beams_image:
        beams_source = Path(args.beams_image).expanduser().resolve()
        if not beams_source.exists():
            raise FileNotFoundError(beams_source)
        beams_destination = ROOT / "planning/beams-taxonomy.png"
        beams_destination.parent.mkdir(parents=True, exist_ok=True)
        shutil.copy2(beams_source, beams_destination)

    # Preserve explicitly excluded participant stills locally, outside Git.
    joseph_legacy = ROOT / "Participant videos/Joseph Lin"
    excluded_stills = ROOT / "media/participant-videos/joseph/excluded-stills"
    if joseph_legacy.exists():
        for still in joseph_legacy.iterdir():
            if still.is_file() and still.suffix.lower() in {".jpeg", ".jpg"}:
                excluded_stills.mkdir(parents=True, exist_ok=True)
                shutil.move(str(still), str(excluded_stills / still.name))
    for disposable in [ROOT / "Participant videos", ROOT / "public/video", ROOT / "public/thumbnails"]:
        if disposable.exists():
            shutil.rmtree(disposable)
    public_dir = ROOT / "public"
    if public_dir.exists() and not any(public_dir.iterdir()):
        public_dir.rmdir()

    report["status"] = "applied"
    write_json(ROOT / "data/manifests/ai-migration.json", ai_migration)
    write_json(ROOT / "data/manifests/participant-migration.json", participant_migration)
    write_json(ROOT / "data/manifests/migration-applied.json", report)
    write_json(ROOT / "site/assets/data/ai-videos.json", ai_assets)
    write_json(ROOT / "data/participant-media.json", participant_assets)
    mapping_audit = {
        record["id"]: record["tagMappings"] for record in participant_assets
    }
    write_json(ROOT / "data/beams-tag-mappings.json", mapping_audit)
    write_json(ROOT / "data/beams-taxonomy.json", BEAMS_TAXONOMY)
    print("Migration applied and JSON indexes written.")


def command_first_frames(args: argparse.Namespace) -> None:
    records = read_json(ROOT / "data/participant-media.json")
    entries = build_first_frame_records(ROOT, records)
    manifest = {
        "schemaVersion": 1,
        "framePolicy": "first-decodable-video-frame",
        "frameSettings": dict(FIRST_FRAME_SETTINGS),
        "assetCount": len(entries),
        "records": entries,
    }
    write_json(ROOT / "data/manifests/participant-first-frames.json", manifest)
    print(f"Extracted and verified {len(entries)} participant first frames.")


def _probe(path: Path) -> dict[str, Any]:
    result = subprocess.run(
        [
            "ffprobe",
            "-v",
            "error",
            "-show_streams",
            "-show_format",
            "-of",
            "json",
            str(path),
        ],
        check=True,
        capture_output=True,
        text=True,
    )
    return json.loads(result.stdout)


def _duration_from_probe(probe: dict[str, Any] | None) -> float | None:
    if not probe:
        return None
    value = probe.get("format", {}).get("duration")
    try:
        return round(float(value), 3)
    except (TypeError, ValueError):
        return None


def conversion_manifest_entry(
    record: dict[str, Any],
    status: str,
    source_hash: str | None = None,
    probe: dict[str, Any] | None = None,
    **details: Any,
) -> dict[str, Any]:
    """Build a resumable, self-describing conversion-manifest record."""
    result = {
        "id": record["id"],
        "status": status,
        "sourceHash": source_hash or record.get("original", {}).get("sha256"),
        "sourcePath": record.get("localSource"),
        "outputPath": record.get("localWebm"),
        "settings": dict(CONVERSION_SETTINGS),
        "duration": _duration_from_probe(probe),
        "probe": probe,
    }
    result.update(details)
    return result


def _rate_as_float(value: Any) -> float | None:
    if isinstance(value, (int, float)):
        return float(value)
    if isinstance(value, str) and "/" in value:
        numerator, denominator = value.split("/", 1)
        try:
            return float(numerator) / float(denominator)
        except (ValueError, ZeroDivisionError):
            return None
    try:
        return float(value)
    except (TypeError, ValueError):
        return None


def validate_webm_probe(probe: dict[str, Any]) -> list[str]:
    errors: list[str] = []
    streams = probe.get("streams", [])
    videos = [stream for stream in streams if stream.get("codec_type") == "video"]
    audios = [stream for stream in streams if stream.get("codec_type") == "audio"]
    if len(videos) != 1:
        errors.append("output must contain exactly one video stream")
        return errors
    video = videos[0]
    if video.get("codec_name") != "vp9":
        errors.append("output video must use VP9")
    if max(video.get("width", 0), video.get("height", 0)) > 1080:
        errors.append("output video exceeds 1080px longest edge")
    if video.get("pix_fmt") != "yuv420p":
        errors.append("output video must use yuv420p")
    frame_rate = _rate_as_float(video.get("avg_frame_rate"))
    if frame_rate is None or abs(frame_rate - 30) > 0.01:
        errors.append("output video must be normalized to 30 fps")
    if any(stream.get("codec_name") != "opus" for stream in audios):
        errors.append("output audio must use Opus")
    return errors


def _convert_one(record: dict[str, Any]) -> dict[str, Any]:
    source = ROOT / record["localSource"]
    output = ROOT / record["localWebm"]
    if source.suffix.lower() not in VIDEO_EXTENSIONS:
        return conversion_manifest_entry(
            record, "ignored", reason="not source video"
        )
    source_hash = sha256_file(source)
    if source_hash != record["original"]["sha256"]:
        raise RuntimeError(f"{record['id']}: source hash changed")
    if output.exists():
        probe = _probe(output)
        return conversion_manifest_entry(
            record,
            "existing",
            source_hash,
            probe,
            path=record["localWebm"],
            bytes=output.stat().st_size,
        )
    output.parent.mkdir(parents=True, exist_ok=True)
    temporary = output.with_suffix(".partial.webm")
    command = [
        "ffmpeg",
        "-hide_banner",
        "-loglevel",
        "error",
        "-i",
        str(source),
        "-map",
        "0:v:0",
        "-map",
        "0:a:0?",
        "-vf",
        (
            "scale='if(gte(iw,ih),min(iw,1080),-2)':"
            "'if(gte(iw,ih),-2,min(ih,1080))',fps=30,format=yuv420p"
        ),
        "-c:v",
        "libvpx-vp9",
        "-crf",
        "34",
        "-b:v",
        "0",
        "-deadline",
        "good",
        "-cpu-used",
        "4",
        "-row-mt",
        "1",
        "-c:a",
        "libopus",
        "-b:a",
        "96k",
        "-map_metadata",
        "-1",
        "-y",
        str(temporary),
    ]
    subprocess.run(command, check=True)
    probe = _probe(temporary)
    probe_errors = validate_webm_probe(probe)
    if probe_errors:
        temporary.unlink(missing_ok=True)
        raise RuntimeError(f"{record['id']}: {'; '.join(probe_errors)}")
    temporary.replace(output)
    return conversion_manifest_entry(
        record,
        "converted",
        source_hash,
        probe,
        path=record["localWebm"],
        bytes=output.stat().st_size,
    )


def command_convert(args: argparse.Namespace) -> None:
    records = read_json(ROOT / "site/assets/data/ai-videos.json")
    records += read_json(ROOT / "data/participant-media.json")
    workers = args.workers or max(1, min(4, (os.cpu_count() or 2) // 2))
    results: list[dict[str, Any]] = []
    with ThreadPoolExecutor(max_workers=workers) as executor:
        futures = {executor.submit(_convert_one, record): record for record in records}
        for index, future in enumerate(as_completed(futures), start=1):
            record = futures[future]
            try:
                result = future.result()
                results.append(result)
                print(f"[{index}/{len(records)}] {record['id']}: {result['status']}", flush=True)
            except Exception as error:
                results.append(
                    conversion_manifest_entry(
                        record, "failed", error=str(error)
                    )
                )
                print(f"[{index}/{len(records)}] {record['id']}: FAILED {error}", flush=True)
    results.sort(key=lambda result: result["id"])
    write_json(ROOT / "data/manifests/conversion.json", results)
    failures = [result for result in results if result["status"] == "failed"]
    if failures:
        raise RuntimeError(f"{len(failures)} conversions failed")
    print(f"Validated {len(results)} WebM derivatives.")


def _validate_record_files(record: dict[str, Any], require_webm: bool) -> list[str]:
    errors = []
    source = ROOT / record["localSource"]
    if not source.exists():
        errors.append(f"{record['id']}: missing source {record['localSource']}")
    elif sha256_file(source) != record["original"]["sha256"]:
        errors.append(f"{record['id']}: source hash mismatch")
    if require_webm:
        output = ROOT / record["localWebm"]
        if not output.exists():
            errors.append(f"{record['id']}: missing WebM")
        else:
            try:
                probe_errors = validate_webm_probe(_probe(output))
                errors.extend(
                    f"{record['id']}: {probe_error}" for probe_error in probe_errors
                )
            except (subprocess.CalledProcessError, json.JSONDecodeError):
                errors.append(f"{record['id']}: unreadable WebM")
    return errors


def command_validate(args: argparse.Namespace) -> None:
    ai = read_json(ROOT / "site/assets/data/ai-videos.json")
    participants = read_json(ROOT / "data/participant-media.json")
    errors = validate_manifest(ai) + validate_manifest(participants)
    for record in ai + participants:
        errors.extend(_validate_record_files(record, args.require_webm))
    for record in ai:
        thumbnail = ROOT / "site" / record["thumbnail"]
        if not thumbnail.exists():
            errors.append(f"{record['id']}: missing thumbnail")
    if len(ai) != 140 or len(participants) != 60:
        errors.append(f"wrong record counts: AI={len(ai)} participants={len(participants)}")
    if errors:
        raise RuntimeError("\n".join(errors))
    print(f"Validated {len(ai)} AI and {len(participants)} participant records.")


def _smoke_ssl_context() -> ssl.SSLContext | None:
    try:
        import certifi  # type: ignore

        return ssl.create_default_context(cafile=certifi.where())
    except (ImportError, OSError):
        return None


def _request(url: str, headers: dict[str, str] | None = None) -> tuple[int, Any]:
    request_headers = {
        "User-Agent": "reel-yau-ma-tei-smoke/1.0",
        **(headers or {}),
    }
    request = urllib.request.Request(url, headers=request_headers)
    options: dict[str, Any] = {"timeout": 30}
    context = _smoke_ssl_context()
    if context is not None:
        options["context"] = context
    with urllib.request.urlopen(request, **options) as response:
        return response.status, response.headers


def public_smoke_paths(
    root: Path = ROOT,
) -> tuple[list[str], list[dict[str, Any]]]:
    runtime_manifest_path = root / "site/assets/data/index-manifest.json"
    if runtime_manifest_path.exists():
        manifest = read_json(runtime_manifest_path)
        video_filename = manifest["videoIndex"]
        label_filename = manifest["labelIndex"]
        video_records = read_json(
            root / "site/assets/data" / video_filename
        )
        site_paths = [
            "/",
            "/assets/data/index-manifest.json",
            f"/assets/data/{video_filename}",
            f"/assets/data/{label_filename}",
            "/assets/css/styles.css",
            "/assets/js/main.js",
            "/assets/js/visualization-utils.js",
            "/assets/js/label-utils.js",
            *[f"/{record['thumbnail']}" for record in video_records],
        ]
        return sorted(set(site_paths)), video_records

    ai = read_json(root / "site/assets/data/ai-videos.json")
    participants = read_json(root / "data/participant-media.json")
    site_paths = [
        "/",
        "/assets/data/ai-videos.json",
        "/assets/css/styles.css",
        "/assets/js/main.js",
        *[f"/{record['thumbnail']}" for record in ai],
    ]
    return sorted(set(site_paths)), ai + participants


def expected_public_content_types(path: str) -> set[str]:
    if path.endswith(".json"):
        return {"application/json"}
    if path.endswith(".js"):
        return {"application/javascript", "text/javascript"}
    if path.endswith(".css"):
        return {"text/css"}
    if path.endswith(".jpg"):
        return {"image/jpeg"}
    return {"text/html"}


def command_smoke(args: argparse.Namespace) -> None:
    site_url = (args.site_url or os.environ.get("SITE_URL", "")).rstrip("/")
    r2_url = (args.r2_url or os.environ.get("R2_BASE_URL", "")).rstrip("/")
    if not site_url or not r2_url:
        raise RuntimeError("SITE_URL and R2_BASE_URL are required")
    failures = []
    site_paths, r2_records = public_smoke_paths(ROOT)
    checks = [f"{site_url}{path}" for path in site_paths]
    for url in checks:
        try:
            status, headers = _request(url)
            if status != 200:
                failures.append(f"{status} {url}")
            elif headers.get_content_type() not in expected_public_content_types(url):
                failures.append(
                    f"{url}: expected content type "
                    f"{expected_public_content_types(url)}, "
                    f"found {headers.get_content_type()}"
                )
        except (urllib.error.URLError, TimeoutError) as error:
            failures.append(f"{url}: {error}")
    for record in r2_records:
        url = f"{r2_url}/{record['r2Key']}"
        try:
            status, headers = _request(url, {"Range": "bytes=0-1"})
            if status != 206:
                failures.append(f"{record['id']}: range status {status}")
            if headers.get_content_type() != "video/webm":
                failures.append(f"{record['id']}: {headers.get_content_type()}")
        except (urllib.error.URLError, TimeoutError) as error:
            failures.append(f"{record['id']}: {error}")
    write_json(ROOT / "reports/smoke.json", {"failures": failures})
    if failures:
        raise RuntimeError("\n".join(failures[:20]))
    print(
        f"Smoke tests passed for {len(checks)} Pages assets and "
        f"{len(r2_records)} R2 videos."
    )


def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser()
    subparsers = parser.add_subparsers(dest="command", required=True)
    migrate = subparsers.add_parser("migrate")
    mode = migrate.add_mutually_exclusive_group(required=True)
    mode.add_argument("--dry-run", action="store_true")
    mode.add_argument("--apply", action="store_true")
    migrate.add_argument("--beams-image")
    migrate.set_defaults(func=command_migrate)
    first_frames = subparsers.add_parser("first-frames")
    first_frames.set_defaults(func=command_first_frames)
    convert = subparsers.add_parser("convert")
    convert.add_argument("--workers", type=int)
    convert.set_defaults(func=command_convert)
    validate = subparsers.add_parser("validate")
    validate.add_argument("--require-webm", action="store_true")
    validate.set_defaults(func=command_validate)
    smoke = subparsers.add_parser("smoke")
    smoke.add_argument("--site-url")
    smoke.add_argument("--r2-url")
    smoke.set_defaults(func=command_smoke)
    return parser


def main() -> None:
    args = build_parser().parse_args()
    args.func(args)


if __name__ == "__main__":
    main()
