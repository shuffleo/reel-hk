#!/usr/bin/env python3
"""Validate committed metadata without requiring ignored local media."""

import json
import hashlib
import math
import re
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
SAFE_ID = re.compile(r"^[a-z0-9]+$")
SAFE_R2_KEY = re.compile(
    r"^(?:ai|participants/[a-z0-9-]+)/[a-z0-9]+\.webm$"
)
SAFE_THUMBNAIL = re.compile(
    r"^assets/images/thumbnails(?:/[a-z0-9-]+)?/[a-z0-9]+\.jpg$"
)
SAFE_FIRST_FRAME_OUTPUT = re.compile(
    r"^media/participant-videos/[a-z0-9-]+/first-frame/[a-z0-9]+\.jpg$"
)
SAFE_PUBLIC_FIRST_FRAME = re.compile(
    r"^site/assets/images/thumbnails/participants/[a-z0-9]+\.jpg$"
)
BEAMS_CODES = {"A", "B", "E", "M", "S"}
PUBLIC_SOURCES = {"AI", "Human"}
CONVERSION_SETTINGS = {
    "container",
    "videoCodec",
    "audioCodec",
    "videoCrf",
    "audioBitrate",
    "maxLongEdge",
    "fps",
    "pixelFormat",
}


def load(path: str, root: Path = ROOT) -> Any:
    return json.loads((root / path).read_text(encoding="utf-8"))


def validate_public_video_records(
    records: list[dict[str, Any]],
    root: Path = ROOT,
    require_thumbnail_files: bool = False,
) -> list[str]:
    errors: list[str] = []
    for index, record in enumerate(records):
        prefix = f"public video record {index}"
        asset_id = record.get("id")
        if not isinstance(asset_id, str) or not SAFE_ID.fullmatch(asset_id):
            errors.append(f"{prefix}: id must be lowercase alphanumeric")
        for key in ("title", "category", "label", "source", "thumbnail", "r2Key"):
            if not isinstance(record.get(key), str) or not record[key]:
                errors.append(f"{prefix}: {key} must be a non-empty string")
        source = record.get("source")
        if source not in PUBLIC_SOURCES:
            errors.append(f"{prefix}: source must be AI or Human")
        is_public_runtime = (
            record.get("schemaVersion") == 2
            or isinstance(record.get("vectorSpaceVersion"), str)
        )
        if source == "AI":
            if not isinstance(record.get("legacyId"), int):
                errors.append(f"{prefix}: AI records require an integer legacyId")
            if not isinstance(record.get("generatorPipeline"), str) or not record[
                "generatorPipeline"
            ]:
                errors.append(
                    f"{prefix}: AI records require generatorPipeline"
                )
            if is_public_runtime:
                for key in ("imageModel", "videoModel", "pipelineSlug", "pipelineLabel"):
                    if not isinstance(record.get(key), str) or not record[key]:
                        errors.append(f"{prefix}: AI records require {key}")
            else:
                for key in ("imageModel", "videoModel"):
                    if not isinstance(record.get(key), str) or not record[key]:
                        errors.append(f"{prefix}: AI source records require {key}")
        else:
            if is_public_runtime:
                for key in (
                    "imageModel",
                    "videoModel",
                    "pipelineSlug",
                    "pipelineLabel",
                    "generatorPipeline",
                ):
                    if key in record:
                        errors.append(
                            f"{prefix}: {key} must be omitted for Human records"
                        )
            if "legacyId" in record and not isinstance(record["legacyId"], int):
                errors.append(f"{prefix}: legacyId must be an integer when provided")

        if is_public_runtime:
            duration = record.get("durationSeconds")
            if (
                isinstance(duration, bool)
                or not isinstance(duration, (int, float))
                or not math.isfinite(duration)
                or duration < 0
            ):
                errors.append(
                    f"{prefix}: durationSeconds must be a finite non-negative number"
                )

        schema_version = record.get("schemaVersion")
        if schema_version is not None and (
            not isinstance(schema_version, int) or schema_version < 1
        ):
            errors.append(f"{prefix}: schemaVersion must be a positive integer")
        vector_version = record.get("vectorSpaceVersion")
        if vector_version is not None and (
            not isinstance(vector_version, str) or not vector_version
        ):
            errors.append(
                f"{prefix}: vectorSpaceVersion must be a non-empty string"
            )

        category_code = record.get("categoryCode")
        if category_code is not None and category_code not in BEAMS_CODES:
            errors.append(f"{prefix}: invalid categoryCode {category_code!r}")
        category_codes = record.get("categoryCodes")
        if category_codes is not None:
            if not isinstance(category_codes, list) or not category_codes:
                errors.append(f"{prefix}: categoryCodes must be a non-empty list")
            elif any(code not in BEAMS_CODES for code in category_codes):
                errors.append(f"{prefix}: categoryCodes contain an invalid code")
        for key in ("labels", "categories"):
            values = record.get(key)
            if values is not None and (
                not isinstance(values, list)
                or not values
                or any(not isinstance(value, str) or not value for value in values)
            ):
                errors.append(f"{prefix}: {key} must contain non-empty strings")

        coordinates = record.get("coordinates")
        if (
            not isinstance(coordinates, list)
            or len(coordinates) != 3
            or any(
                isinstance(value, bool)
                or not isinstance(value, (int, float))
                or not math.isfinite(value)
                for value in coordinates
            )
        ):
            errors.append(f"{prefix}: coordinates must contain three finite numbers")

        thumbnail = record.get("thumbnail", "")
        if not isinstance(thumbnail, str) or not SAFE_THUMBNAIL.fullmatch(thumbnail):
            errors.append(f"{prefix}: unsafe thumbnail path")
        elif require_thumbnail_files and not (root / "site" / thumbnail).is_file():
            errors.append(f"{prefix}: missing thumbnail {thumbnail}")

        r2_key = record.get("r2Key", "")
        if not isinstance(r2_key, str) or not SAFE_R2_KEY.fullmatch(r2_key):
            errors.append(f"{prefix}: unsafe R2 key")
    return errors


def validate_video_index(
    records: list[dict[str, Any]],
    expected_ids: set[str],
    expected_source_counts: dict[str, int],
    root: Path = ROOT,
    require_thumbnail_files: bool = False,
) -> list[str]:
    errors = validate_public_video_records(
        records,
        root,
        require_thumbnail_files=require_thumbnail_files,
    )
    ids = [record.get("id") for record in records]
    if len(ids) != len(set(ids)):
        errors.append("video index contains duplicate IDs")
    actual_ids = set(ids)
    errors.extend(
        f"video index missing asset {asset_id}"
        for asset_id in sorted(expected_ids - actual_ids)
    )
    errors.extend(
        f"video index contains unknown asset {asset_id}"
        for asset_id in sorted(actual_ids - expected_ids)
    )
    actual_source_counts = {
        source: sum(1 for record in records if record.get("source") == source)
        for source in expected_source_counts
    }
    if actual_source_counts != expected_source_counts:
        errors.append(
            f"video index source counts mismatch: "
            f"expected {expected_source_counts}, found {actual_source_counts}"
        )
    return errors


def validate_public_tag_projection(
    records: list[dict[str, Any]],
    participants: list[dict[str, Any]],
) -> list[str]:
    errors: list[str] = []
    records_by_id = {
        record.get("id"): record
        for record in records
        if isinstance(record, dict)
    }
    for participant in participants:
        asset_id = participant.get("id")
        public_record = records_by_id.get(asset_id)
        if public_record is None:
            continue
        expected_labels: list[str] = []
        for mapping in participant.get("tagMappings", []):
            raw_tag = mapping.get("rawTag")
            public_tag = mapping.get("beamsLabel") or raw_tag
            if isinstance(public_tag, str) and public_tag:
                if public_tag not in expected_labels:
                    expected_labels.append(public_tag)
        if public_record.get("labels") != expected_labels:
            errors.append(
                f"{asset_id}: public labels do not use approved tag remaps"
            )
        if public_record.get("tags") != expected_labels:
            errors.append(
                f"{asset_id}: public tags do not use approved tag remaps"
            )
        if public_record.get("label") != (expected_labels[0] if expected_labels else None):
            errors.append(f"{asset_id}: public primary label is not remapped")
    return errors


def validate_video_vector_manifest(
    manifest: dict[str, Any],
    expected_ids: set[str],
    expected_source_counts: dict[str, int],
) -> list[str]:
    errors: list[str] = []
    if manifest.get("schemaVersion") != 2:
        errors.append("video vector manifest must use schemaVersion 2")
    if manifest.get("vectorSpaceVersion") != "video-v2":
        errors.append("video vector manifest must use video-v2")
    if manifest.get("assetCount") != len(expected_ids):
        errors.append("video vector manifest asset count mismatch")
    if manifest.get("sourceCounts") != expected_source_counts:
        errors.append("video vector manifest source counts mismatch")
    coordinates = manifest.get("coordinates")
    if not isinstance(coordinates, list):
        return errors + ["video vector manifest coordinates must be a list"]
    seen: set[str] = set()
    for index, item in enumerate(coordinates):
        asset_id = item.get("id") if isinstance(item, dict) else None
        if not isinstance(asset_id, str) or not SAFE_ID.fullmatch(asset_id):
            errors.append(f"vector coordinate {index}: unsafe id")
            continue
        if asset_id in seen:
            errors.append(f"vector coordinate {index}: duplicate id {asset_id}")
        seen.add(asset_id)
        values = item.get("coordinates")
        if (
            not isinstance(values, list)
            or len(values) != 3
            or any(
                isinstance(value, bool)
                or not isinstance(value, (int, float))
                or not math.isfinite(value)
                for value in values
            )
        ):
            errors.append(f"vector coordinate {index}: must contain three finite values")
    errors.extend(
        f"missing coordinate for {asset_id}"
        for asset_id in sorted(expected_ids - seen)
    )
    errors.extend(
        f"unknown coordinate for {asset_id}"
        for asset_id in sorted(seen - expected_ids)
    )
    return errors


def validate_video_embedding_manifest(
    manifest: dict[str, Any],
    expected_ids: set[str],
) -> list[str]:
    errors: list[str] = []
    dimensions = manifest.get("embeddingDimensions")
    if not isinstance(dimensions, int) or dimensions <= 0:
        return ["embedding manifest must declare positive dimensions"]
    records = manifest.get("records")
    if not isinstance(records, list):
        return ["embedding manifest records must be a list"]
    seen: set[str] = set()
    for index, item in enumerate(records):
        asset_id = item.get("id") if isinstance(item, dict) else None
        if not isinstance(asset_id, str) or not SAFE_ID.fullmatch(asset_id):
            errors.append(f"embedding manifest record {index}: unsafe id")
            continue
        if asset_id in seen:
            errors.append(f"embedding manifest record {index}: duplicate id")
        seen.add(asset_id)
        vector = item.get("embedding")
        if not isinstance(vector, list) or len(vector) != dimensions:
            errors.append(f"embedding manifest record {index}: wrong dimensions")
        elif any(
            isinstance(value, bool)
            or not isinstance(value, (int, float))
            or not math.isfinite(value)
            for value in vector
        ):
            errors.append(f"embedding manifest record {index}: values must be finite")
        elif all(value == 0 for value in vector):
            errors.append(f"embedding manifest record {index}: vector is zero")
    if manifest.get("assetCount") != len(expected_ids):
        errors.append("embedding manifest asset count mismatch")
    errors.extend(
        f"missing embedding for {asset_id}"
        for asset_id in sorted(expected_ids - seen)
    )
    errors.extend(
        f"unknown embedding for {asset_id}"
        for asset_id in sorted(seen - expected_ids)
    )
    return errors


def validate_label_records(
    records: list[dict[str, Any]],
    video_ids: set[str] | None = None,
) -> list[str]:
    errors: list[str] = []
    for index, record in enumerate(records):
        prefix = f"label record {index}"
        label_id = record.get("id")
        if not isinstance(label_id, str) or not SAFE_ID.fullmatch(label_id):
            errors.append(f"{prefix}: id must be lowercase alphanumeric")
        if not isinstance(record.get("schemaVersion"), int) or record["schemaVersion"] < 1:
            errors.append(f"{prefix}: schemaVersion must be a positive integer")
        if not isinstance(record.get("vectorSpaceVersion"), str) or not record[
            "vectorSpaceVersion"
        ]:
            errors.append(f"{prefix}: vectorSpaceVersion must be a non-empty string")
        if not isinstance(record.get("text"), str) or not record["text"]:
            errors.append(f"{prefix}: text must be a non-empty string")
        if record.get("categoryCode") not in BEAMS_CODES:
            errors.append(f"{prefix}: invalid categoryCode")

        coordinates = record.get("coordinates")
        if (
            not isinstance(coordinates, list)
            or len(coordinates) != 3
            or any(
                isinstance(value, bool)
                or not isinstance(value, (int, float))
                or not math.isfinite(value)
                for value in coordinates
            )
        ):
            errors.append(f"{prefix}: coordinates must contain three finite numbers")

        matching_ids = record.get("matchingVideoIds")
        if not isinstance(matching_ids, list):
            errors.append(f"{prefix}: matchingVideoIds must be a list")
            matching_ids = []
        if any(
            not isinstance(asset_id, str) or not SAFE_ID.fullmatch(asset_id)
            for asset_id in matching_ids
        ):
            errors.append(f"{prefix}: matchingVideoIds contain an unsafe ID")
        if len(set(matching_ids)) != len(matching_ids):
            errors.append(f"{prefix}: matchingVideoIds must not contain duplicates")
        if video_ids is not None:
            errors.extend(
                f"{prefix}: unknown matching video {asset_id}"
                for asset_id in matching_ids
                if asset_id not in video_ids
            )
        if record.get("matchingVideoCount") != len(matching_ids):
            errors.append(f"{prefix}: matchingVideoCount must match matchingVideoIds")

        provenance = record.get("provenance")
        if not isinstance(provenance, list) or not provenance:
            errors.append(f"{prefix}: provenance must contain a source")
        elif any(source not in {"taxonomy", "human"} for source in provenance):
            errors.append(f"{prefix}: provenance contains an unsupported source")
    return errors


def validate_public_label_index(
    records: list[dict[str, Any]],
    video_ids: set[str],
) -> list[str]:
    errors = validate_label_records(records, video_ids)
    label_ids = [record.get("id") for record in records]
    label_texts = [record.get("text") for record in records]
    if len(label_ids) != len(set(label_ids)):
        errors.append("label index contains duplicate IDs")
    if len(label_texts) != len(set(label_texts)):
        errors.append("label index contains duplicate text")
    return errors


def validate_label_embedding_manifest(
    manifest: dict[str, Any],
    expected_label_ids: set[str],
) -> list[str]:
    errors: list[str] = []
    if manifest.get("schemaVersion") != 1:
        errors.append("label embedding manifest must use schemaVersion 1")
    if manifest.get("vectorSpaceVersion") != "label-v1":
        errors.append("label embedding manifest must use label-v1")
    dimensions = manifest.get("embeddingDimensions")
    if not isinstance(dimensions, int) or dimensions <= 0:
        return errors + ["label embedding manifest must declare dimensions"]
    records = manifest.get("records")
    if not isinstance(records, list):
        return errors + ["label embedding manifest records must be a list"]
    seen: set[str] = set()
    for index, item in enumerate(records):
        label_id = item.get("id") if isinstance(item, dict) else None
        if not isinstance(label_id, str) or not SAFE_ID.fullmatch(label_id):
            errors.append(f"label embedding record {index}: unsafe id")
            continue
        if label_id in seen:
            errors.append(f"label embedding record {index}: duplicate id")
        seen.add(label_id)
        vector = item.get("embedding")
        if not isinstance(vector, list) or len(vector) != dimensions:
            errors.append(f"label embedding record {index}: wrong dimensions")
        elif any(
            isinstance(value, bool)
            or not isinstance(value, (int, float))
            or not math.isfinite(value)
            for value in vector
        ):
            errors.append(f"label embedding record {index}: values must be finite")
        elif all(value == 0 for value in vector):
            errors.append(f"label embedding record {index}: vector is zero")
    if manifest.get("assetCount") != len(expected_label_ids):
        errors.append("label embedding manifest asset count mismatch")
    errors.extend(
        f"missing label embedding for {label_id}"
        for label_id in sorted(expected_label_ids - seen)
    )
    errors.extend(
        f"unknown label embedding for {label_id}"
        for label_id in sorted(seen - expected_label_ids)
    )
    return errors


def validate_projection_artifact(
    artifact: dict[str, Any],
    expected_ids: set[str],
    expected_vector_space_version: str,
    source_manifest_sha256: str | None = None,
    *,
    expected_projection_version: str = "projection-2d-v1",
    expected_space: str | None = None,
    expected_coordinate_dimensions: int = 2,
) -> list[str]:
    errors: list[str] = []
    if artifact.get("schemaVersion") != 1:
        errors.append("projection artifact must use schemaVersion 1")
    if artifact.get("projectionVersion") != expected_projection_version:
        errors.append(f"projection artifact must use {expected_projection_version}")
    if expected_space is not None and artifact.get("space") != expected_space:
        errors.append("projection space mismatch")
    if artifact.get("vectorSpaceVersion") != expected_vector_space_version:
        errors.append("projection vector-space version mismatch")
    if source_manifest_sha256 is not None and artifact.get(
        "sourceManifestSha256"
    ) != source_manifest_sha256:
        errors.append("projection source manifest hash mismatch")
    source_hash = artifact.get("sourceManifestSha256")
    if not isinstance(source_hash, str) or not re.fullmatch(r"[a-f0-9]{64}", source_hash):
        errors.append("projection source manifest hash is invalid")
    if artifact.get("assetCount") != len(expected_ids):
        errors.append("projection asset count mismatch")
    if artifact.get("embeddingDimensions") is not None and (
        not isinstance(artifact["embeddingDimensions"], int)
        or artifact["embeddingDimensions"] <= 0
    ):
        errors.append("projection embedding dimensions must be positive")

    if not isinstance(expected_coordinate_dimensions, int) or expected_coordinate_dimensions <= 0:
        errors.append("projection coordinate dimensions must be positive")
        expected_coordinate_dimensions = 2

    coordinates = artifact.get("coordinates")
    if not isinstance(coordinates, list):
        return errors + ["projection coordinates must be a list"]
    seen: set[str] = set()
    for index, item in enumerate(coordinates):
        prefix = f"projection coordinate {index}"
        if not isinstance(item, dict):
            errors.append(f"{prefix}: must be an object")
            continue
        asset_id = item.get("id")
        if not isinstance(asset_id, str) or not SAFE_ID.fullmatch(asset_id):
            errors.append(f"{prefix}: unsafe id")
            continue
        if asset_id in seen:
            errors.append(f"{prefix}: duplicate id")
        seen.add(asset_id)
        values = item.get("coordinates")
        if (
            not isinstance(values, list)
            or len(values) != expected_coordinate_dimensions
            or any(
                isinstance(value, bool)
                or not isinstance(value, (int, float))
                or not math.isfinite(value)
                for value in values
            )
        ):
            errors.append(
                f"{prefix}: must contain {expected_coordinate_dimensions} finite values"
            )
    errors.extend(
        f"projection missing coordinate for {asset_id}"
        for asset_id in sorted(expected_ids - seen)
    )
    errors.extend(
        f"projection contains unknown coordinate for {asset_id}"
        for asset_id in sorted(seen - expected_ids)
    )
    return errors


def validate_similarity_edge_artifact(
    artifact: dict[str, Any],
    expected_ids: set[str],
    source_manifest_sha256: str | None = None,
    expected_space: str = "label",
    expected_vector_space_version: str | None = None,
) -> list[str]:
    errors: list[str] = []
    expected_version = expected_vector_space_version or (
        "label-v1" if expected_space == "label" else f"{expected_space}-v1"
    )
    if artifact.get("schemaVersion") != 1:
        errors.append("similarity edge artifact must use schemaVersion 1")
    if artifact.get("edgeVersion") != f"{expected_space}-cosine-edges-v1":
        errors.append(
            f"similarity edge artifact must use {expected_space}-cosine-edges-v1"
        )
    if expected_space != "label" and artifact.get("space") != expected_space:
        errors.append("similarity edge artifact space mismatch")
    if artifact.get("vectorSpaceVersion") != expected_version:
        errors.append("similarity edge vector-space version mismatch")
    if artifact.get("metric") != "cosine":
        errors.append("similarity edge metric must be cosine")
    if source_manifest_sha256 is not None and artifact.get(
        "sourceManifestSha256"
    ) != source_manifest_sha256:
        errors.append("similarity edge source manifest hash mismatch")
    source_hash = artifact.get("sourceManifestSha256")
    if not isinstance(source_hash, str) or not re.fullmatch(r"[a-f0-9]{64}", source_hash):
        errors.append("similarity edge source manifest hash is invalid")
    edges = artifact.get("edges")
    if not isinstance(edges, list):
        return errors + ["similarity edges must be a list"]
    seen: set[tuple[str, str]] = set()
    for index, edge in enumerate(edges):
        prefix = f"similarity edge {index}"
        if not isinstance(edge, dict):
            errors.append(f"{prefix}: must be an object")
            continue
        source_id = edge.get("sourceId")
        target_id = edge.get("targetId")
        if (
            not isinstance(source_id, str)
            or not isinstance(target_id, str)
            or not SAFE_ID.fullmatch(source_id or "")
            or not SAFE_ID.fullmatch(target_id or "")
        ):
            errors.append(f"{prefix}: endpoints must be safe IDs")
            continue
        if source_id >= target_id:
            errors.append(f"{prefix}: endpoints must be canonical and distinct")
        if source_id not in expected_ids or target_id not in expected_ids:
            errors.append(f"{prefix}: endpoint is not a known {expected_space} ID")
        pair = (source_id, target_id)
        if pair in seen:
            errors.append(f"{prefix}: duplicate pair")
        seen.add(pair)
        similarity = edge.get("similarity")
        if (
            isinstance(similarity, bool)
            or not isinstance(similarity, (int, float))
            or not math.isfinite(similarity)
            or not -1 <= similarity <= 1
        ):
            errors.append(f"{prefix}: similarity must be between -1 and 1")
    if artifact.get("edgeCount") != len(edges):
        errors.append("similarity edge count mismatch")
    return errors


def validate_runtime_selection(
    selection: dict[str, Any],
    source_manifest_hashes: dict[str, str],
    artifact_hashes: dict[str, str],
) -> list[str]:
    """Validate the reviewed, closed-over runtime selection before promotion."""
    errors: list[str] = []
    if selection.get("schemaVersion") != 1:
        errors.append("runtime selection must use schemaVersion 1")
    if selection.get("selectionVersion") != "runtime-selection-v1":
        errors.append("runtime selection must use runtime-selection-v1")
    if selection.get("status") != "approved":
        errors.append("runtime selection must be approved")

    expected_sources = {
        "video": source_manifest_hashes.get("video"),
        "label": source_manifest_hashes.get("label"),
    }
    if selection.get("sourceManifests") != expected_sources:
        errors.append("runtime selection source manifests are stale or incomplete")

    expected_paths = {
        "video2d": "assets/data/projections/video-2d-v1.json",
        "label2d": "assets/data/projections/label-2d-v1.json",
        "labelEdges": "assets/data/label-similarity-edges.v1.json",
        "videoEdges": "assets/data/video-similarity-edges.v1.json",
    }
    selected = selection.get("artifacts")
    if not isinstance(selected, dict):
        return errors + ["runtime selection artifacts must be an object"]
    for name, expected_path in expected_paths.items():
        item = selected.get(name)
        if not isinstance(item, dict):
            errors.append(f"runtime selection missing {name}")
            continue
        if item.get("path") != expected_path:
            errors.append(f"runtime selection has unsafe {name} path")
        expected_hash = artifact_hashes.get(expected_path)
        if item.get("sha256") != expected_hash:
            errors.append(f"runtime selection {name} is stale or hash-mismatched")
        if name in {"video2d", "label2d"} and item.get(
            "sourceManifestSha256"
        ) != expected_sources["video" if name == "video2d" else "label"]:
            errors.append(f"runtime selection {name} has stale source lineage")
        if name in {"labelEdges", "videoEdges"} and item.get(
            "sourceManifestSha256"
        ) != expected_sources["label" if name == "labelEdges" else "video"]:
            errors.append(f"runtime selection {name} has stale source lineage")
    return errors


def validate_index_manifest(
    manifest: dict[str, Any],
    root: Path = ROOT,
    site_root: Path | None = None,
) -> list[str]:
    errors: list[str] = []
    asset_root = site_root or (root / "site")
    if manifest.get("schemaVersion") != 1:
        errors.append("runtime index manifest must use schemaVersion 1")
    if manifest.get("videoIndex") != "video-index.v2.json":
        errors.append("runtime index manifest has an unsafe video index")
    if manifest.get("labelIndex") != "label-index.v1.json":
        errors.append("runtime index manifest has an unsafe label index")
    if manifest.get("videoVectorSpaceVersion") != "video-v2":
        errors.append("runtime index manifest must point to video-v2")
    if manifest.get("labelVectorSpaceVersion") != "label-v1":
        errors.append("runtime index manifest must point to label-v1")
    if not isinstance(manifest.get("selectedTextModel"), str) or not manifest[
        "selectedTextModel"
    ]:
        errors.append("runtime index manifest requires selectedTextModel")
    source_manifests = manifest.get("sourceManifests")
    if source_manifests is not None:
        if not isinstance(source_manifests, dict):
            errors.append("runtime index manifest sourceManifests must be an object")
        else:
            for name, source_hash in source_manifests.items():
                if name not in {"video", "label", "videoPixel"} or not isinstance(
                    source_hash, str
                ) or not re.fullmatch(r"[a-f0-9]{64}", source_hash):
                    errors.append(f"runtime index manifest has invalid {name} source hash")

    expected_paths = {
        "video": "assets/data/video-index.v2.json",
        "label": "assets/data/label-index.v1.json",
    }
    optional_paths = {
        "labelEdges": "assets/data/label-similarity-edges.v1.json",
        "videoEdges": "assets/data/video-similarity-edges.v1.json",
        "beamsTaxonomy": "assets/data/beams-taxonomy.v1.json",
        "imageplotFeatures": "assets/data/imageplot-features.v1.json",
        "thumbnailPlaceholders": "assets/data/thumbnail-placeholders.v1.json",
        "videoPixelEdges": "assets/data/video-pixel-similarity-edges.v1.json",
        "pixelAnalysis": "assets/data/pixel-analysis.v1.json",
    }
    artifacts = manifest.get("artifacts")
    if not isinstance(artifacts, dict):
        return errors + ["runtime index manifest artifacts must be an object"]
    for name, expected_path in expected_paths.items():
        artifact = artifacts.get(name)
        if not isinstance(artifact, dict):
            errors.append(f"runtime index manifest missing {name} artifact")
            continue
        if artifact.get("path") != expected_path:
            errors.append(f"runtime index manifest has unsafe {name} path")
            continue
        expected_hash = artifact.get("sha256")
        if not isinstance(expected_hash, str) or not re.fullmatch(
            r"[a-f0-9]{64}", expected_hash
        ):
            errors.append(f"runtime index manifest has invalid {name} hash")
            continue
        if name == "labelEdges" and artifact.get("sourceManifestSha256") != (
            source_manifests.get("label") if isinstance(source_manifests, dict) else None
        ):
            errors.append("runtime index manifest labelEdges source hash mismatch")
        path = asset_root / expected_path
        if not path.is_file():
            errors.append(f"runtime index manifest missing {name} file")
        else:
            actual_hash = hashlib.sha256(path.read_bytes()).hexdigest()
            if actual_hash != expected_hash:
                errors.append(f"runtime index manifest {name} hash mismatch")
    for name, expected_path in optional_paths.items():
        artifact = artifacts.get(name)
        if artifact is None:
            continue
        if not isinstance(artifact, dict):
            errors.append(f"runtime index manifest {name} artifact must be an object")
            continue
        if artifact.get("path") != expected_path:
            errors.append(f"runtime index manifest has unsafe {name} path")
            continue
        expected_hash = artifact.get("sha256")
        if not isinstance(expected_hash, str) or not re.fullmatch(
            r"[a-f0-9]{64}", expected_hash
        ):
            errors.append(f"runtime index manifest has invalid {name} hash")
            continue
        expected_source = None
        if name == "labelEdges":
            expected_source = source_manifests.get("label")
        elif name == "videoEdges":
            expected_source = source_manifests.get("video")
        elif name == "videoPixelEdges":
            expected_source = source_manifests.get("videoPixel")
        if name not in {"beamsTaxonomy", "imageplotFeatures", "thumbnailPlaceholders", "pixelAnalysis"} and artifact.get(
            "sourceManifestSha256"
        ) != expected_source:
            errors.append(
                f"runtime index manifest {name} source hash mismatch"
            )
        path = asset_root / expected_path
        if not path.is_file():
            errors.append(f"runtime index manifest missing {name} file")
        elif hashlib.sha256(path.read_bytes()).hexdigest() != expected_hash:
            errors.append(f"runtime index manifest {name} hash mismatch")
    projections = manifest.get("projections")
    if projections is not None:
        if not isinstance(projections, dict):
            return errors + ["runtime index manifest projections must be an object"]
        if not isinstance(source_manifests, dict) or not all(
            isinstance(source_manifests.get(name), str)
            for name in ("video", "label")
        ):
            errors.append("runtime projections require both source manifest hashes")
        projection_paths = {
            "video2d": "assets/data/projections/video-2d-v1.json",
            "label2d": "assets/data/projections/label-2d-v1.json",
        }
        for name, expected_path in projection_paths.items():
            item = projections.get(name)
            if not isinstance(item, dict):
                errors.append(f"runtime index manifest missing {name} projection")
                continue
            if item.get("path") != expected_path:
                errors.append(f"runtime index manifest has unsafe {name} projection path")
                continue
            expected_hash = item.get("sha256")
            if not isinstance(expected_hash, str) or not re.fullmatch(
                r"[a-f0-9]{64}", expected_hash
            ):
                errors.append(f"runtime index manifest has invalid {name} projection hash")
                continue
            path = asset_root / expected_path
            if not path.is_file():
                errors.append(f"runtime index manifest missing {name} projection file")
            elif hashlib.sha256(path.read_bytes()).hexdigest() != expected_hash:
                errors.append(f"runtime index manifest {name} projection hash mismatch")
        has_pixel_lineage = (
            isinstance(source_manifests, dict)
            and isinstance(source_manifests.get("videoPixel"), str)
        )
        pixel_projection_specs = {
            "videoPixel2d": (
                "assets/data/projections/video-pixel-2d-v1.json",
                has_pixel_lineage,
            ),
            "videoPixel3d": (
                "assets/data/projections/video-pixel-3d-v1.json",
                has_pixel_lineage,
            ),
        }
        for name, (expected_path, required) in pixel_projection_specs.items():
            pixel_item = projections.get(name)
            if pixel_item is None:
                if required:
                    errors.append(f"runtime index manifest missing {name} projection")
                continue
            if not isinstance(pixel_item, dict):
                errors.append(f"runtime index manifest {name} must be an object")
                continue
            if pixel_item.get("path") != expected_path:
                errors.append(f"runtime index manifest has unsafe {name} path")
                continue
            expected_hash = pixel_item.get("sha256")
            path = asset_root / expected_path
            if not isinstance(expected_hash, str) or not re.fullmatch(
                r"[a-f0-9]{64}", expected_hash
            ):
                errors.append(f"runtime index manifest has invalid {name} hash")
            elif not path.is_file():
                errors.append(f"runtime index manifest missing {name} file")
            elif hashlib.sha256(path.read_bytes()).hexdigest() != expected_hash:
                errors.append(f"runtime index manifest {name} hash mismatch")
            source_hash = (
                source_manifests.get("videoPixel")
                if isinstance(source_manifests, dict)
                else None
            )
            if pixel_item.get("sourceManifestSha256") != source_hash:
                errors.append(f"runtime index manifest {name} source hash mismatch")
    return errors


def validate_first_frame_manifest(
    manifest: dict[str, Any],
    participants: list[dict[str, Any]],
    root: Path = ROOT,
    require_local: bool = False,
) -> list[str]:
    errors: list[str] = []
    records = manifest.get("records")
    if not isinstance(records, list):
        return ["first-frame manifest records must be a list"]

    participant_by_id = {record.get("id"): record for record in participants}
    seen: set[str] = set()
    for index, item in enumerate(records):
        prefix = f"first-frame record {index}"
        asset_id = item.get("assetId")
        if not isinstance(asset_id, str) or not SAFE_ID.fullmatch(asset_id):
            errors.append(f"{prefix}: unsafe assetId")
            continue
        if asset_id in seen:
            errors.append(f"{prefix}: duplicate assetId {asset_id}")
        seen.add(asset_id)
        participant = participant_by_id.get(asset_id)
        if participant is None:
            errors.append(f"{prefix}: unknown participant asset {asset_id}")
            continue

        participant_slug = participant.get("participantSlug")
        if item.get("participantSlug") != participant_slug:
            errors.append(f"{prefix}: participant slug mismatch")
        if item.get("sourceHash") != participant.get("original", {}).get("sha256"):
            errors.append(f"{prefix}: source hash mismatch")
        if item.get("sourcePath") != participant.get("localSource"):
            errors.append(f"{prefix}: source path mismatch")

        expected_output = (
            f"media/participant-videos/{participant_slug}/first-frame/{asset_id}.jpg"
        )
        if item.get("outputPath") != expected_output or not SAFE_FIRST_FRAME_OUTPUT.fullmatch(
            item.get("outputPath", "")
        ):
            errors.append(f"{prefix}: unsafe output path")
        expected_public = (
            f"site/assets/images/thumbnails/participants/{asset_id}.jpg"
        )
        public_path = item.get("publicThumbnailPath", "")
        if public_path != expected_public or not SAFE_PUBLIC_FIRST_FRAME.fullmatch(
            public_path
        ):
            errors.append(f"{prefix}: unsafe public thumbnail path")
        elif not (root / public_path).is_file():
            errors.append(f"{prefix}: missing public thumbnail")

        if item.get("status") not in {"generated", "existing"}:
            errors.append(f"{prefix}: invalid status")
        if item.get("frameIndex") != 0:
            errors.append(f"{prefix}: frameIndex must be zero")
        if item.get("timestampSeconds") != 0:
            errors.append(f"{prefix}: timestampSeconds must be zero")
        width = item.get("width")
        height = item.get("height")
        if (
            not isinstance(width, int)
            or not isinstance(height, int)
            or width < 1
            or height < 1
            or width > 256
            or height > 455
        ):
            errors.append(f"{prefix}: first-frame dimensions must fit within 256x455")
        if item.get("format") != "JPEG":
            errors.append(f"{prefix}: first-frame format must be JPEG")
        if not isinstance(item.get("imageHash"), str) or not re.fullmatch(
            r"[a-f0-9]{64}", item["imageHash"]
        ):
            errors.append(f"{prefix}: invalid image hash")
        elif (root / public_path).is_file():
            actual_hash = hashlib.sha256((root / public_path).read_bytes()).hexdigest()
            if actual_hash != item["imageHash"]:
                errors.append(f"{prefix}: image hash mismatch")
        if require_local and not (root / item.get("outputPath", "")).is_file():
            errors.append(f"{prefix}: missing authoritative first frame")

    missing = set(participant_by_id) - seen
    errors.extend(
        f"missing first-frame record: {asset_id}" for asset_id in sorted(missing)
    )
    return errors


def validate_participant_records(
    records: list[dict[str, Any]], taxonomy: dict[str, Any]
) -> list[str]:
    errors: list[str] = []
    official_labels = {
        category: set(details.get("labels", []))
        for category, details in taxonomy.items()
    }
    for index, record in enumerate(records):
        tags = record.get("tags")
        mappings = record.get("tagMappings")
        if not isinstance(tags, list) or not isinstance(mappings, list):
            errors.append(f"participant record {index}: tags and tagMappings must be lists")
            continue
        if len(tags) != len(mappings):
            errors.append(
                f"participant record {index}: tag/mapping count mismatch"
            )
        for mapping_index, mapping in enumerate(mappings):
            if not isinstance(mapping, dict):
                errors.append(
                    f"participant record {index} mapping {mapping_index}: must be an object"
                )
                continue
            category = mapping.get("beamsCategory")
            if category not in BEAMS_CODES:
                errors.append(
                    f"participant record {index} mapping {mapping_index}: "
                    f"invalid BEAM(S) category {category!r}"
                )
            label = mapping.get("beamsLabel")
            if label is not None and label not in official_labels.get(category, set()):
                errors.append(
                    f"participant record {index} mapping {mapping_index}: "
                    f"label is not official for category {category}"
                )
            if mapping.get("normalizedTag") != (
                tags[mapping_index] if mapping_index < len(tags) else None
            ):
                errors.append(
                    f"participant record {index} mapping {mapping_index}: "
                    "normalized tag does not match tags"
                )
            confidence = mapping.get("confidence")
            if not isinstance(confidence, (int, float)) or not 0 <= confidence <= 1:
                errors.append(
                    f"participant record {index} mapping {mapping_index}: "
                    "confidence must be between 0 and 1"
                )
            if mapping.get("reviewStatus") not in {"approved", "review"}:
                errors.append(
                    f"participant record {index} mapping {mapping_index}: "
                    "invalid review status"
                )
    return errors


def validate_conversion_manifest(
    records: list[dict[str, Any]], conversion: list[dict[str, Any]]
) -> list[str]:
    errors: list[str] = []
    record_by_id = {record.get("id"): record for record in records}
    conversion_by_id: dict[str, dict[str, Any]] = {}
    for index, item in enumerate(conversion):
        asset_id = item.get("id")
        if asset_id in conversion_by_id:
            errors.append(f"conversion record {index}: duplicate id {asset_id}")
            continue
        conversion_by_id[asset_id] = item
        record = record_by_id.get(asset_id)
        if record is None:
            errors.append(f"conversion record {index}: unknown asset {asset_id}")
            continue
        if item.get("sourceHash") != record.get("original", {}).get("sha256"):
            errors.append(f"{asset_id}: source hash mismatch in conversion manifest")
        if item.get("sourcePath") != record.get("localSource"):
            errors.append(f"{asset_id}: source path mismatch in conversion manifest")
        if item.get("outputPath") != record.get("localWebm"):
            errors.append(f"{asset_id}: output path mismatch in conversion manifest")
        if set(item.get("settings", {})) != CONVERSION_SETTINGS:
            errors.append(f"{asset_id}: incomplete conversion settings")
        if item.get("status") not in {"existing", "converted", "ignored", "failed"}:
            errors.append(f"{asset_id}: invalid conversion status")
        duration = item.get("duration")
        if duration is not None and (
            not isinstance(duration, (int, float)) or duration < 0
        ):
            errors.append(f"{asset_id}: invalid conversion duration")
    missing = set(record_by_id) - set(conversion_by_id)
    errors.extend(f"missing conversion record: {asset_id}" for asset_id in sorted(missing))
    return errors


def validate_data(
    ai: list[dict[str, Any]],
    participants: list[dict[str, Any]],
    taxonomy: dict[str, Any],
    conversion: list[dict[str, Any]],
    root: Path = ROOT,
) -> list[str]:
    errors: list[str] = []
    if len(ai) != 140:
        errors.append(f"expected 140 AI records, found {len(ai)}")
    if len(participants) != 60:
        errors.append(f"expected 60 participant records, found {len(participants)}")
    if set(taxonomy) != BEAMS_CODES:
        errors.append("taxonomy must contain exactly A, B, E, M, and S")
    if sum(len(value.get("labels", [])) for value in taxonomy.values()) != 35:
        errors.append("taxonomy must contain 35 official labels")

    records = ai + participants
    ids = [record["id"] for record in records]
    if len(ids) != len(set(ids)):
        errors.append("duplicate asset IDs")
    hashes: set[str] = set()
    for record in records:
        asset_id = record.get("id", "")
        if not SAFE_ID.fullmatch(asset_id):
            errors.append(f"unsafe ID: {asset_id}")
        if not SAFE_R2_KEY.fullmatch(record.get("r2Key", "")):
            errors.append(f"unsafe R2 key: {record.get('r2Key')}")
        source_hash = record.get("original", {}).get("sha256")
        if not isinstance(source_hash, str) or not re.fullmatch(r"[a-f0-9]{64}", source_hash):
            errors.append(f"{asset_id}: invalid source hash")
        elif source_hash in hashes:
            errors.append(f"{asset_id}: duplicate source hash")
        hashes.add(source_hash)
    errors.extend(validate_public_video_records(ai, root, require_thumbnail_files=True))
    errors.extend(validate_participant_records(participants, taxonomy))
    errors.extend(validate_conversion_manifest(records, conversion))
    return errors


def collect_errors(root: Path = ROOT) -> list[str]:
    ai = load("site/assets/data/ai-videos.json", root)
    participants = load("data/participant-media.json", root)
    taxonomy = load("data/beams-taxonomy.json", root)
    conversion = load("data/manifests/conversion.json", root)
    errors = validate_data(ai, participants, taxonomy, conversion, root)
    expected_ids = {record["id"] for record in ai + participants}
    expected_source_counts = {"AI": len(ai), "Human": len(participants)}
    video_index_path = root / "site/assets/data/video-index.v2.json"
    if video_index_path.exists():
        video_records = load("site/assets/data/video-index.v2.json", root)
        errors.extend(
            validate_video_index(
                video_records,
                expected_ids,
                expected_source_counts,
                root,
                require_thumbnail_files=True,
            )
        )
        errors.extend(validate_public_tag_projection(video_records, participants))
    vector_manifest_path = root / "data/manifests/video-vector-space-v2.json"
    if vector_manifest_path.exists():
        errors.extend(
            validate_video_vector_manifest(
                load("data/manifests/video-vector-space-v2.json", root),
                expected_ids,
                expected_source_counts,
            )
        )
    embedding_manifest_path = root / "data/manifests/video-embeddings-v2.json"
    if embedding_manifest_path.exists():
        errors.extend(
            validate_video_embedding_manifest(
                load("data/manifests/video-embeddings-v2.json", root),
                expected_ids,
            )
        )
        video_edges_path = root / "site/assets/data/video-similarity-edges.v1.json"
        if video_edges_path.exists():
            video_embedding_manifest = load(
                "data/manifests/video-embeddings-v2.json",
                root,
            )
            video_source_hash = hashlib.sha256(
                embedding_manifest_path.read_bytes()
            ).hexdigest()
            errors.extend(
                validate_similarity_edge_artifact(
                    load(
                        "site/assets/data/video-similarity-edges.v1.json",
                        root,
                    ),
                    {
                        record["id"]
                        for record in video_embedding_manifest["records"]
                    },
                    video_source_hash,
                    expected_space="video",
                    expected_vector_space_version="video-v2",
                )
            )
    label_index_path = root / "site/assets/data/label-index.v1.json"
    if label_index_path.exists():
        label_records = load("site/assets/data/label-index.v1.json", root)
        errors.extend(validate_public_label_index(label_records, expected_ids))
        label_ids = {record.get("id") for record in label_records}
        label_embedding_path = root / "data/manifests/label-embeddings-v1.json"
        if label_embedding_path.exists():
            errors.extend(
                validate_label_embedding_manifest(
                    load("data/manifests/label-embeddings-v1.json", root),
                    label_ids,
                )
            )
        label_edges_path = root / "site/assets/data/label-similarity-edges.v1.json"
        if label_edges_path.exists() and label_embedding_path.exists():
            source_hash = hashlib.sha256(label_embedding_path.read_bytes()).hexdigest()
            errors.extend(
                validate_similarity_edge_artifact(
                    load("site/assets/data/label-similarity-edges.v1.json", root),
                    label_ids,
                    source_hash,
                )
            )
    index_manifest_path = root / "site/assets/data/index-manifest.json"
    if index_manifest_path.exists():
        runtime_manifest = load("site/assets/data/index-manifest.json", root)
        errors.extend(
            validate_index_manifest(
                runtime_manifest,
                root,
            )
        )
        projections = runtime_manifest.get("projections")
        if projections and embedding_manifest_path.exists():
            label_embedding_path = root / "data/manifests/label-embeddings-v1.json"
            video_source_hash = hashlib.sha256(
                embedding_manifest_path.read_bytes()
            ).hexdigest()
            label_source_hash = (
                hashlib.sha256(label_embedding_path.read_bytes()).hexdigest()
                if label_embedding_path.exists()
                else None
            )
            video_source = load("data/manifests/video-embeddings-v2.json", root)
            label_source = (
                load("data/manifests/label-embeddings-v1.json", root)
                if label_embedding_path.exists()
                else None
            )
            projection_sources = {
                "video2d": (
                    video_source,
                    video_source_hash,
                ),
                "label2d": (
                    label_source,
                    label_source_hash,
                ),
            }
            for name, (source, source_hash) in projection_sources.items():
                spec = projections.get(name)
                if not isinstance(spec, dict) or source is None or source_hash is None:
                    continue
                projection_path_value = spec.get("path")
                if not isinstance(projection_path_value, str):
                    continue
                projection_path = root / "site" / projection_path_value
                if projection_path.is_file():
                    errors.extend(
                        validate_projection_artifact(
                            load(projection_path.relative_to(root), root),
                            {record["id"] for record in source["records"]},
                            source["vectorSpaceVersion"],
                            source_hash,
                        )
                    )
    first_frame_manifest = root / "data/manifests/participant-first-frames.json"
    if first_frame_manifest.exists():
        errors.extend(
            validate_first_frame_manifest(
                load("data/manifests/participant-first-frames.json", root),
                participants,
                root,
            )
        )
    imageplot_path = root / "site/assets/data/imageplot-features.v1.json"
    if imageplot_path.exists():
        from imageplot_features import validate_public_sidecar

        errors.extend(
            validate_public_sidecar(
                load("site/assets/data/imageplot-features.v1.json", root),
                expected_ids,
            )
        )
    placeholder_path = root / "site/assets/data/thumbnail-placeholders.v1.json"
    if placeholder_path.exists():
        try:
            from build_thumbnail_placeholders import validate_placeholder_sidecar
        except ModuleNotFoundError:
            from scripts.build_thumbnail_placeholders import validate_placeholder_sidecar

        imageplot = (
            load("site/assets/data/imageplot-features.v1.json", root)
            if imageplot_path.exists()
            else None
        )
        errors.extend(
            validate_placeholder_sidecar(
                load("site/assets/data/thumbnail-placeholders.v1.json", root),
                expected_ids,
                imageplot,
            )
        )
    pixel_projection_path = root / "site/assets/data/projections/video-pixel-2d-v1.json"
    if pixel_projection_path.exists():
        analysis_hash = hashlib.sha256(
            (root / "data/analysis/imageplot-features.v1.json").read_bytes()
        ).hexdigest()
        errors.extend(
            validate_projection_artifact(
                load("site/assets/data/projections/video-pixel-2d-v1.json", root),
                expected_ids,
                "video-pixel-v1",
                analysis_hash,
                expected_projection_version="video-pixel-2d-v1",
                expected_space="video-pixel",
            )
        )
    pixel_projection_3d_path = root / "site/assets/data/projections/video-pixel-3d-v1.json"
    if pixel_projection_3d_path.exists():
        analysis_hash = hashlib.sha256(
            (root / "data/analysis/imageplot-features.v1.json").read_bytes()
        ).hexdigest()
        errors.extend(
            validate_projection_artifact(
                load("site/assets/data/projections/video-pixel-3d-v1.json", root),
                expected_ids,
                "video-pixel-v1",
                analysis_hash,
                expected_projection_version="video-pixel-3d-v1",
                expected_space="video-pixel",
                expected_coordinate_dimensions=3,
            )
        )
    pixel_edges_path = root / "site/assets/data/video-pixel-similarity-edges.v1.json"
    if pixel_edges_path.exists():
        analysis_hash = hashlib.sha256(
            (root / "data/analysis/imageplot-features.v1.json").read_bytes()
        ).hexdigest()
        errors.extend(
            validate_similarity_edge_artifact(
                load("site/assets/data/video-pixel-similarity-edges.v1.json", root),
                expected_ids,
                analysis_hash,
                expected_space="video-pixel",
                expected_vector_space_version="video-pixel-v1",
            )
        )
    return errors


def main() -> None:
    errors = collect_errors()
    if errors:
        raise SystemExit("\n".join(errors))
    print("Committed JSON, taxonomy, mappings, conversion manifest, and thumbnails are valid.")


if __name__ == "__main__":
    main()
