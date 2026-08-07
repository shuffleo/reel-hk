#!/usr/bin/env python3
"""Validate committed metadata without requiring ignored local media."""

import json
import re
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
SAFE_ID = re.compile(r"^[a-z0-9]+$")
SAFE_R2_KEY = re.compile(
    r"^(?:ai|participants/[a-z0-9-]+)/[a-z0-9]+\.webm$"
)
BEAMS_CODES = {"A", "B", "E", "M", "S"}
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
    for record in ai:
        if len(record.get("coordinates", [])) != 3:
            errors.append(f"{record.get('id')}: coordinates must contain three values")
        if not (root / "site" / record.get("thumbnail", "")).is_file():
            errors.append(f"missing thumbnail: {record.get('thumbnail')}")
    errors.extend(validate_participant_records(participants, taxonomy))
    errors.extend(validate_conversion_manifest(records, conversion))
    return errors


def collect_errors(root: Path = ROOT) -> list[str]:
    ai = load("site/assets/data/ai-videos.json", root)
    participants = load("data/participant-media.json", root)
    taxonomy = load("data/beams-taxonomy.json", root)
    conversion = load("data/manifests/conversion.json", root)
    return validate_data(ai, participants, taxonomy, conversion, root)


def main() -> None:
    errors = collect_errors()
    if errors:
        raise SystemExit("\n".join(errors))
    print("Committed JSON, taxonomy, mappings, conversion manifest, and thumbnails are valid.")


if __name__ == "__main__":
    main()
