"""Shared model pipeline registry helpers."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parent.parent
REGISTRY_PATH = ROOT / "data/model-pipelines.json"


def load_model_pipelines(path: Path = REGISTRY_PATH) -> dict[str, Any]:
    registry = json.loads(path.read_text(encoding="utf-8"))
    if not isinstance(registry, dict):
        raise ValueError("model pipeline registry must be an object")
    models = registry.get("models")
    pipelines = registry.get("pipelines")
    if not isinstance(models, dict) or not models:
        raise ValueError("model pipeline registry requires models")
    if not isinstance(pipelines, dict) or not pipelines:
        raise ValueError("model pipeline registry requires pipelines")
    for slug, model in models.items():
        if not isinstance(model, dict):
            raise ValueError(f"model {slug}: must be an object")
        if model.get("slug") != slug:
            raise ValueError(f"model {slug}: slug mismatch")
        if model.get("role") not in {"image", "video"}:
            raise ValueError(f"model {slug}: role must be image or video")
        if not isinstance(model.get("label"), str) or not model["label"]:
            raise ValueError(f"model {slug}: label must be non-empty")
    for slug, pipeline in pipelines.items():
        if not isinstance(pipeline, dict):
            raise ValueError(f"pipeline {slug}: must be an object")
        if pipeline.get("slug") != slug:
            raise ValueError(f"pipeline {slug}: slug mismatch")
        image_model = pipeline.get("imageModel")
        video_model = pipeline.get("videoModel")
        if image_model not in models or models[image_model].get("role") != "image":
            raise ValueError(f"pipeline {slug}: invalid imageModel")
        if video_model not in models or models[video_model].get("role") != "video":
            raise ValueError(f"pipeline {slug}: invalid videoModel")
        if not isinstance(pipeline.get("label"), str) or not pipeline["label"]:
            raise ValueError(f"pipeline {slug}: label must be non-empty")
    return registry


def pipeline_fields_for_record(
    record: dict[str, Any],
    registry: dict[str, Any] | None = None,
) -> dict[str, str]:
    registry = registry or load_model_pipelines()
    image_model = record.get("imageModel")
    video_model = record.get("videoModel")
    if not isinstance(image_model, str) or not image_model:
        raise ValueError(f"{record.get('id')}: AI records require imageModel")
    if not isinstance(video_model, str) or not video_model:
        raise ValueError(f"{record.get('id')}: AI records require videoModel")
    models = registry["models"]
    if image_model not in models or models[image_model]["role"] != "image":
        raise ValueError(f"{record.get('id')}: unknown imageModel {image_model}")
    if video_model not in models or models[video_model]["role"] != "video":
        raise ValueError(f"{record.get('id')}: unknown videoModel {video_model}")

    pipeline_slug = None
    for slug, pipeline in registry["pipelines"].items():
        if (
            pipeline["imageModel"] == image_model
            and pipeline["videoModel"] == video_model
        ):
            pipeline_slug = slug
            break
    if pipeline_slug is None:
        raise ValueError(
            f"{record.get('id')}: no pipeline for {image_model}+{video_model}"
        )
    pipeline = registry["pipelines"][pipeline_slug]
    legacy = record.get("generatorPipeline")
    expected_legacy = pipeline.get("legacyGeneratorPipeline")
    if legacy is not None and expected_legacy is not None and legacy != expected_legacy:
        raise ValueError(
            f"{record.get('id')}: generatorPipeline {legacy} does not match "
            f"registry pipeline {pipeline_slug}"
        )
    return {
        "imageModel": image_model,
        "videoModel": video_model,
        "pipelineSlug": pipeline_slug,
        "pipelineLabel": pipeline["label"],
        "generatorPipeline": (
            legacy if isinstance(legacy, str) and legacy else expected_legacy or pipeline_slug
        ),
    }


def format_duration_ms(duration_seconds: float) -> str:
    if not isinstance(duration_seconds, (int, float)) or duration_seconds < 0:
        raise ValueError("durationSeconds must be a non-negative number")
    total_seconds = int(duration_seconds)
    minutes = total_seconds // 60
    seconds = total_seconds % 60
    return f"{minutes}:{seconds:02d}"
