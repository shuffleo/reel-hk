#!/usr/bin/env python3
"""Build the reproducible joint AI/participant visual index."""

from __future__ import annotations

import argparse
import hashlib
import importlib.metadata
import json
import math
import os
import subprocess
from pathlib import Path
from typing import Any

try:
    from scripts.media_pipeline import sha256_file
    from scripts.model_pipelines import load_model_pipelines, pipeline_fields_for_record
except ModuleNotFoundError:
    from media_pipeline import sha256_file
    from model_pipelines import load_model_pipelines, pipeline_fields_for_record

ROOT = Path(__file__).resolve().parent.parent
VIDEO_VECTOR_SPACE_VERSION = "video-v2"
SAFE_ID = r"^[a-z0-9]+$"
REDUCER_SETTINGS = {
    "method": "t-SNE",
    "components": 3,
    "metric": "euclidean",
    "randomState": 42,
    "perplexity": 30,
    "maxIter": 1000,
    "learningRate": 200,
    "init": "random",
}


def read_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def write_json(path: Path, value: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps(value, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )


def _safe_id(value: Any) -> bool:
    import re

    return isinstance(value, str) and re.fullmatch(SAFE_ID, value) is not None


def _record_source_hash(record: dict[str, Any]) -> str:
    source_hash = record.get("original", {}).get("sha256")
    if not isinstance(source_hash, str) or len(source_hash) != 64:
        raise ValueError(f"{record.get('id')}: missing source hash")
    return source_hash


def _directory_sha256(directory: Path) -> str:
    digest = hashlib.sha256()
    for path in sorted(path for path in directory.rglob("*") if path.is_file()):
        digest.update(path.relative_to(directory).as_posix().encode("utf-8"))
        digest.update(path.read_bytes())
    return digest.hexdigest()


def build_embedding_inputs(
    root: Path,
    ai_records: list[dict[str, Any]],
    participant_records: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    inputs: list[dict[str, Any]] = []
    for record in ai_records:
        image_path = root / "site" / record["thumbnail"]
        inputs.append(
            {
                "id": record["id"],
                "source": "AI",
                "imagePath": str(image_path),
                "imagePathRelative": f"site/{record['thumbnail']}",
                "sourceHash": _record_source_hash(record),
                "framePolicy": "existing-ai-thumbnail-at-00:00:01",
            }
        )
    for record in participant_records:
        image_path = (
            root
            / "site/assets/images/thumbnails/participants"
            / f"{record['id']}.jpg"
        )
        inputs.append(
            {
                "id": record["id"],
                "source": "Human",
                "imagePath": str(image_path),
                "imagePathRelative": (
                    f"site/assets/images/thumbnails/participants/{record['id']}.jpg"
                ),
                "sourceHash": _record_source_hash(record),
                "framePolicy": "participant-first-decodable-frame-at-zero",
            }
        )
    inputs.sort(key=lambda item: item["id"])
    ids = [item["id"] for item in inputs]
    if len(ids) != len(set(ids)):
        raise ValueError("duplicate asset IDs in embedding inputs")
    return inputs


def _category_name(code: str, taxonomy: dict[str, Any]) -> str:
    details = taxonomy.get(code)
    if not details:
        raise ValueError(f"unknown BEAM(S) category: {code}")
    return f"{code} {details['nameZh']}"


def _unique(values: list[str]) -> list[str]:
    return list(dict.fromkeys(values))


def effective_public_tag(mapping: dict[str, Any]) -> str:
    """Return the curator-approved public tag while retaining rawTag privately."""
    raw_tag = mapping.get("rawTag")
    if not isinstance(raw_tag, str) or not raw_tag:
        raise ValueError("participant mapping has an empty rawTag")
    remapped_tag = mapping.get("beamsLabel")
    if remapped_tag is None:
        return raw_tag
    if not isinstance(remapped_tag, str) or not remapped_tag:
        raise ValueError(f"{raw_tag}: remapped public tag must be non-empty")
    return remapped_tag


def _participant_public_record(
    record: dict[str, Any],
    coordinates: list[float],
    taxonomy: dict[str, Any],
    vector_space_version: str,
    duration_seconds: float,
) -> dict[str, Any]:
    mappings = record.get("tagMappings", [])
    if not mappings:
        raise ValueError(f"{record['id']}: participant has no tag mappings")
    if any(mapping.get("reviewStatus") != "approved" for mapping in mappings):
        raise ValueError(f"{record['id']}: participant mapping is not approved")
    labels = _unique([effective_public_tag(mapping) for mapping in mappings])
    category_codes = _unique([mapping.get("beamsCategory") for mapping in mappings])
    if any(not isinstance(code, str) or not code for code in category_codes):
        raise ValueError(f"{record['id']}: participant mapping has no category")
    categories = [_category_name(code, taxonomy) for code in category_codes]
    return {
        "schemaVersion": 2,
        "vectorSpaceVersion": vector_space_version,
        "id": record["id"],
        "title": f"Human {record['id']}",
        "participantSlug": record["participantSlug"],
        "sequence": record["sequence"],
        "category": categories[0],
        "categoryCode": category_codes[0],
        "categories": categories,
        "categoryCodes": category_codes,
        "label": labels[0],
        "labels": labels,
        "tags": labels,
        "source": "Human",
        "durationSeconds": float(duration_seconds),
        "coordinates": [float(value) for value in coordinates],
        "thumbnail": (
            f"assets/images/thumbnails/participants/{record['id']}.jpg"
        ),
        "r2Key": record["r2Key"],
    }


def _ai_public_record(
    record: dict[str, Any],
    coordinates: list[float],
    vector_space_version: str,
    duration_seconds: float,
    registry: dict[str, Any],
) -> dict[str, Any]:
    label = record["label"]
    category = record["category"]
    category_code = record["categoryCode"]
    pipeline = pipeline_fields_for_record(record, registry)
    return {
        "schemaVersion": 2,
        "vectorSpaceVersion": vector_space_version,
        "id": record["id"],
        "legacyId": record["legacyId"],
        "title": record["title"],
        "category": category,
        "categoryCode": category_code,
        "categories": [category],
        "categoryCodes": [category_code],
        "label": label,
        "labels": [label],
        "tags": [label],
        "source": "AI",
        "generatorPipeline": pipeline["generatorPipeline"],
        "imageModel": pipeline["imageModel"],
        "videoModel": pipeline["videoModel"],
        "pipelineSlug": pipeline["pipelineSlug"],
        "pipelineLabel": pipeline["pipelineLabel"],
        "durationSeconds": float(duration_seconds),
        "coordinates": [float(value) for value in coordinates],
        "thumbnail": record["thumbnail"],
        "r2Key": record["r2Key"],
    }


def _duration_by_id(
    conversion_records: list[dict[str, Any]],
    source_records: list[dict[str, Any]],
) -> dict[str, float]:
    conversion_by_id = {
        record["id"]: record
        for record in conversion_records
        if isinstance(record, dict) and isinstance(record.get("id"), str)
    }
    durations: dict[str, float] = {}
    for record in source_records:
        asset_id = record["id"]
        conversion = conversion_by_id.get(asset_id)
        if conversion is None:
            raise ValueError(f"{asset_id}: missing conversion duration")
        source_hash = record.get("original", {}).get("sha256")
        if conversion.get("sourceHash") != source_hash:
            raise ValueError(f"{asset_id}: conversion source hash mismatch")
        duration = conversion.get("duration")
        if (
            isinstance(duration, bool)
            or not isinstance(duration, (int, float))
            or not math.isfinite(duration)
            or duration < 0
        ):
            raise ValueError(f"{asset_id}: invalid conversion duration")
        durations[asset_id] = float(duration)
    return durations


def build_public_video_records(
    ai_records: list[dict[str, Any]],
    participant_records: list[dict[str, Any]],
    coordinates: dict[str, list[float]],
    taxonomy: dict[str, Any],
    vector_space_version: str = VIDEO_VECTOR_SPACE_VERSION,
    conversion_records: list[dict[str, Any]] | None = None,
    registry: dict[str, Any] | None = None,
) -> list[dict[str, Any]]:
    source_records = ai_records + participant_records
    expected_ids = {record["id"] for record in source_records}
    coordinate_ids = set(coordinates)
    missing = expected_ids - coordinate_ids
    extra = coordinate_ids - expected_ids
    if missing:
        raise ValueError(f"missing coordinate for {sorted(missing)[0]}")
    if extra:
        raise ValueError(f"coordinate has unknown asset {sorted(extra)[0]}")
    if conversion_records is None:
        raise ValueError("conversion_records are required for public video records")
    registry = registry or load_model_pipelines()
    durations = _duration_by_id(conversion_records, source_records)

    public_records = [
        _ai_public_record(
            record,
            coordinates[record["id"]],
            vector_space_version,
            durations[record["id"]],
            registry,
        )
        for record in ai_records
    ]
    public_records.extend(
        _participant_public_record(
            record,
            coordinates[record["id"]],
            taxonomy,
            vector_space_version,
            durations[record["id"]],
        )
        for record in participant_records
    )
    return sorted(public_records, key=lambda record: record["id"])


def validate_embedding_rows(
    rows: list[dict[str, Any]],
    expected_ids: set[str],
    dimensions: int,
) -> list[str]:
    errors: list[str] = []
    seen: set[str] = set()
    for index, row in enumerate(rows):
        asset_id = row.get("id")
        if not _safe_id(asset_id):
            errors.append(f"embedding row {index}: unsafe id")
        if asset_id in seen:
            errors.append(f"embedding row {index}: duplicate id {asset_id}")
        seen.add(asset_id)
        vector = row.get("embedding")
        if not isinstance(vector, list) or len(vector) != dimensions:
            errors.append(f"embedding row {index}: wrong dimensions")
            continue
        if any(
            isinstance(value, bool)
            or not isinstance(value, (int, float))
            or not math.isfinite(value)
            for value in vector
        ):
            errors.append(f"embedding row {index}: values must be finite")
        elif all(value == 0 for value in vector):
            errors.append(f"embedding row {index}: vector is zero")
    missing = expected_ids - seen
    unknown = seen - expected_ids
    errors.extend(f"missing embedding for {asset_id}" for asset_id in sorted(missing))
    errors.extend(f"unknown embedding for {asset_id}" for asset_id in sorted(unknown))
    return errors


def build_embedding_manifest(
    inputs: list[dict[str, Any]],
    embedding_rows: list[dict[str, Any]],
    model_info: dict[str, Any],
    reducer_info: dict[str, Any],
) -> dict[str, Any]:
    by_id = {row["id"]: row for row in embedding_rows}
    dimensions = model_info["embeddingDimensions"]
    validate_errors = validate_embedding_rows(
        embedding_rows,
        {item["id"] for item in inputs},
        dimensions,
    )
    if validate_errors:
        raise ValueError("\n".join(validate_errors))
    return {
        "schemaVersion": 1,
        "vectorSpaceVersion": VIDEO_VECTOR_SPACE_VERSION,
        "assetCount": len(inputs),
        "embeddingDimensions": dimensions,
        "model": model_info,
        "reducer": reducer_info,
        "records": [
            {
                **item,
                "embedding": by_id[item["id"]]["embedding"],
            }
            for item in inputs
        ],
    }


def load_clip_model() -> tuple[Any, Any, str, dict[str, Any]]:
    try:
        import clip  # type: ignore
        import torch  # type: ignore
    except ImportError as error:
        raise RuntimeError(
            "visual index generation requires scripts/requirements.txt"
        ) from error

    device = "cuda" if torch.cuda.is_available() else "cpu"
    model, preprocess = clip.load("ViT-L/14", device=device)
    model.eval()
    dimensions = int(model.visual.output_dim)
    weights_path = Path.home() / ".cache/clip/ViT-L-14.pt"
    package_version = importlib.metadata.version("clip")
    model_info = {
        "name": "ViT-L/14",
        "package": "clip",
        "packageVersion": package_version,
        "packageRevision": os.environ.get("CLIP_PACKAGE_REVISION", "unavailable"),
        "packageSourceSha256": _directory_sha256(Path(clip.__file__).parent),
        "weightsPath": str(weights_path),
        "weightsSha256": sha256_file(weights_path) if weights_path.is_file() else None,
        "embeddingDimensions": dimensions,
        "device": device,
        "dtype": str(next(model.parameters()).dtype),
        "preprocessing": "OpenAI CLIP ViT-L/14 preprocess",
    }
    return model, preprocess, device, model_info


def compute_image_embeddings(
    inputs: list[dict[str, Any]],
    model: Any,
    preprocess: Any,
    device: str,
    batch_size: int = 16,
) -> list[dict[str, Any]]:
    try:
        import torch  # type: ignore
        from PIL import Image  # type: ignore
    except ImportError as error:
        raise RuntimeError(
            "visual index generation requires torch and Pillow"
        ) from error

    results: list[dict[str, Any]] = []
    for start in range(0, len(inputs), batch_size):
        batch_inputs = inputs[start : start + batch_size]
        images = []
        for item in batch_inputs:
            image_path = Path(item["imagePath"])
            if not image_path.is_file():
                raise FileNotFoundError(image_path)
            with Image.open(image_path) as image:
                images.append(preprocess(image.convert("RGB")))
        image_tensor = torch.stack(images).to(device)
        with torch.inference_mode():
            encoded = model.encode_image(image_tensor).float()
            norms = encoded.norm(dim=-1, keepdim=True)
            if torch.any(norms == 0) or not torch.isfinite(encoded).all():
                raise RuntimeError("CLIP produced an invalid image embedding")
            encoded = encoded / norms
        results.extend(
            {
                "id": item["id"],
                "embedding": vector.cpu().tolist(),
            }
            for item, vector in zip(batch_inputs, encoded, strict=True)
        )
    return results


def reduce_embeddings(
    embedding_rows: list[dict[str, Any]],
    settings: dict[str, Any] | None = None,
) -> tuple[dict[str, list[float]], dict[str, Any]]:
    try:
        import numpy as np  # type: ignore
        from sklearn.manifold import TSNE  # type: ignore
    except ImportError as error:
        raise RuntimeError(
            "visual index generation requires numpy and scikit-learn"
        ) from error

    reducer_settings = {**REDUCER_SETTINGS, **(settings or {})}
    if reducer_settings.get("method") != "t-SNE":
        raise ValueError("reduce_embeddings only supports t-SNE")
    components = reducer_settings["components"]
    if not isinstance(components, int) or components not in {2, 3}:
        raise ValueError("t-SNE components must be 2 or 3")
    metric = reducer_settings.get("metric", "euclidean")
    if not isinstance(metric, str) or not metric:
        raise ValueError("t-SNE metric must be a non-empty string")

    ordered = sorted(embedding_rows, key=lambda row: row["id"])
    values = np.asarray([row["embedding"] for row in ordered], dtype=np.float32)
    perplexity = min(reducer_settings["perplexity"], len(ordered) - 1)
    reducer = TSNE(
        n_components=components,
        random_state=reducer_settings["randomState"],
        perplexity=perplexity,
        max_iter=reducer_settings["maxIter"],
        learning_rate=reducer_settings["learningRate"],
        init=reducer_settings["init"],
        metric=metric,
    )
    reduced = reducer.fit_transform(values)
    coordinates = {
        row["id"]: [float(value) for value in point]
        for row, point in zip(ordered, reduced, strict=True)
    }
    reducer_info = {
        **reducer_settings,
        "perplexity": perplexity,
        "dependencyVersion": importlib.metadata.version("scikit-learn"),
    }
    return coordinates, reducer_info


def build_video_artifacts(root: Path) -> None:
    ai_records = read_json(root / "site/assets/data/ai-videos.json")
    participant_records = read_json(root / "data/participant-media.json")
    taxonomy = read_json(root / "data/beams-taxonomy.json")
    conversion_records = read_json(root / "data/manifests/conversion.json")
    registry = load_model_pipelines(root / "data/model-pipelines.json")
    inputs = build_embedding_inputs(root, ai_records, participant_records)
    model, preprocess, device, model_info = load_clip_model()
    embedding_rows = compute_image_embeddings(inputs, model, preprocess, device)
    validate_errors = validate_embedding_rows(
        embedding_rows,
        {item["id"] for item in inputs},
        model_info["embeddingDimensions"],
    )
    if validate_errors:
        raise RuntimeError("\n".join(validate_errors))
    coordinates, reducer_info = reduce_embeddings(embedding_rows)
    public_records = build_public_video_records(
        ai_records,
        participant_records,
        coordinates,
        taxonomy,
        conversion_records=conversion_records,
        registry=registry,
    )
    embedding_manifest = build_embedding_manifest(
        inputs,
        embedding_rows,
        model_info,
        reducer_info,
    )
    vector_manifest = {
        "schemaVersion": 2,
        "vectorSpaceVersion": VIDEO_VECTOR_SPACE_VERSION,
        "assetCount": len(public_records),
        "sourceCounts": {
            "AI": len(ai_records),
            "Human": len(participant_records),
        },
        "imageFramePolicies": sorted(
            {item["framePolicy"] for item in inputs}
        ),
        "model": model_info,
        "reducer": reducer_info,
        "coordinates": [
            {"id": asset_id, "coordinates": coordinates[asset_id]}
            for asset_id in sorted(coordinates)
        ],
    }
    write_json(root / "data/manifests/video-embeddings-v2.json", embedding_manifest)
    write_json(root / "data/manifests/video-vector-space-v2.json", vector_manifest)
    video_index_path = root / "site/assets/data/video-index.v2.json"
    write_json(video_index_path, public_records)
    manifest_path = root / "site/assets/data/index-manifest.json"
    manifest = read_json(manifest_path)
    manifest.setdefault("artifacts", {})["video"] = {
        "path": "assets/data/video-index.v2.json",
        "sha256": sha256_file(video_index_path),
    }
    write_json(manifest_path, manifest)
    print(f"Built joint visual index for {len(public_records)} assets.")


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", type=Path, default=ROOT)
    args = parser.parse_args()
    build_video_artifacts(args.root.resolve())


if __name__ == "__main__":
    main()
