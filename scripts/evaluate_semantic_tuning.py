#!/usr/bin/env python3
"""Run review-only semantic, neighborhood, and reducer-stability diagnostics."""

from __future__ import annotations

import argparse
import hashlib
import json
import math
from pathlib import Path
from typing import Any

try:
    from scripts.build_projection_candidates import (
        _knn_overlap,
        _reduce_with_method,
        _trustworthiness,
    )
except ModuleNotFoundError:
    from build_projection_candidates import (
        _knn_overlap,
        _reduce_with_method,
        _trustworthiness,
    )


ROOT = Path(__file__).resolve().parent.parent
SEEDS = (13, 42, 97)
METHODS = ("t-SNE", "UMAP", "PCA")


def read_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def write_json(path: Path, value: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps(value, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )


def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def _cosine(left: list[float], right: list[float]) -> float:
    left_norm = math.sqrt(sum(value * value for value in left))
    right_norm = math.sqrt(sum(value * value for value in right))
    if left_norm == 0 or right_norm == 0:
        raise ValueError("semantic similarity requires non-zero vectors")
    return sum(a * b for a, b in zip(left, right, strict=True)) / (
        left_norm * right_norm
    )


def category_similarity_margin(
    embedding_rows: list[dict[str, Any]],
    records: list[dict[str, Any]],
) -> dict[str, Any]:
    by_id = {row["id"]: row["embedding"] for row in embedding_rows}
    categories = {
        record["id"]: record.get("categoryCode")
        for record in records
        if record.get("id") in by_id
    }
    within: list[float] = []
    across: list[float] = []
    ordered_ids = sorted(by_id)
    for index, left_id in enumerate(ordered_ids):
        for right_id in ordered_ids[index + 1 :]:
            score = _cosine(by_id[left_id], by_id[right_id])
            if categories.get(left_id) == categories.get(right_id):
                within.append(score)
            else:
                across.append(score)
    return {
        "withinCategoryPairs": len(within),
        "acrossCategoryPairs": len(across),
        "meanWithinCategoryCosine": (
            sum(within) / len(within) if within else None
        ),
        "meanAcrossCategoryCosine": (
            sum(across) / len(across) if across else None
        ),
        "withinMinusAcrossMargin": (
            sum(within) / len(within) - sum(across) / len(across)
            if within and across
            else None
        ),
        "interpretation": (
            "category separation is a diagnostic, not proof of human semantic quality"
        ),
    }


def _coordinates_as_rows(
    coordinates: dict[str, list[float]],
    ordered_ids: list[str],
) -> list[list[float]]:
    return [coordinates[asset_id] for asset_id in ordered_ids]


def reducer_tuning_report(
    embedding_rows: list[dict[str, Any]],
    space: str,
) -> dict[str, Any]:
    ordered_rows = sorted(embedding_rows, key=lambda row: row["id"])
    ordered_ids = [row["id"] for row in ordered_rows]
    try:
        import numpy as np  # type: ignore
    except ImportError as error:
        raise RuntimeError("semantic tuning requires numpy") from error
    values = np.asarray(
        [row["embedding"] for row in ordered_rows],
        dtype=np.float32,
    )
    output: dict[str, Any] = {}
    for method in METHODS:
        runs: list[dict[str, Any]] = []
        coordinate_runs: list[list[list[float]]] = []
        for seed in SEEDS:
            settings: dict[str, Any] = {"randomState": seed}
            if method == "t-SNE":
                settings.update({
                    "perplexity": 30 if space == "video" else 15,
                    "maxIter": 1000,
                    "learningRate": 200,
                    "init": "random",
                })
            elif method == "UMAP":
                settings.update({"nNeighbors": 15, "minDist": 0.1})
            coordinates, reducer = _reduce_with_method(
                [
                    {"id": row["id"], "embedding": row["embedding"]}
                    for row in ordered_rows
                ],
                method,
                settings,
            )
            coordinate_rows = _coordinates_as_rows(coordinates, ordered_ids)
            coordinate_runs.append(coordinate_rows)
            runs.append(
                {
                    "seed": seed,
                    "reducer": reducer,
                    "trustworthinessAt10": _trustworthiness(
                        values,
                        coordinate_rows,
                    ),
                    "knnOverlapAt10": _knn_overlap(values, coordinate_rows),
                }
            )
        stability_scores = []
        for left_index, left in enumerate(coordinate_runs):
            for right in coordinate_runs[left_index + 1 :]:
                stability_scores.append(
                    _knn_overlap(
                        np.asarray(left, dtype=np.float32),
                        right,
                    )
                )
        output[method] = {
            "runs": runs,
            "meanTrustworthinessAt10": sum(
                run["trustworthinessAt10"] for run in runs
            ) / len(runs),
            "meanKnnOverlapAt10": sum(
                run["knnOverlapAt10"] for run in runs
            ) / len(runs),
            "meanCrossSeedKnnStabilityAt10": sum(stability_scores) / len(
                stability_scores
            ),
        }
    return output


def build_semantic_tuning_report(root: Path) -> dict[str, Any]:
    video_embedding_path = root / "data/manifests/video-embeddings-v2.json"
    label_embedding_path = root / "data/manifests/label-embeddings-v1.json"
    video_index_path = root / "site/assets/data/video-index.v2.json"
    video_embeddings = read_json(video_embedding_path)
    label_embeddings = read_json(label_embedding_path)
    video_index = read_json(video_index_path)
    text_benchmark = read_json(root / "data/manifests/text-embedding-benchmark.json")
    return {
        "schemaVersion": 1,
        "tuningVersion": "semantic-tuning-v1",
        "sourceManifestSha256": {
            "video": sha256_file(video_embedding_path),
            "label": sha256_file(label_embedding_path),
        },
        "video": {
            "semanticDiagnostics": category_similarity_margin(
                video_embeddings["records"],
                video_index,
            ),
            "reducers": reducer_tuning_report(
                video_embeddings["records"],
                "video",
            ),
        },
        "label": {
            "textModelBenchmark": {
                "selectedModel": text_benchmark.get("selectedModel"),
                "candidates": text_benchmark.get("candidates", []),
            },
            "reducers": reducer_tuning_report(
                label_embeddings["records"],
                "label",
            ),
        },
        "selectionStatus": "review-only",
        "selection": None,
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", type=Path, default=ROOT)
    args = parser.parse_args()
    report = build_semantic_tuning_report(args.root.resolve())
    output_path = args.root.resolve() / (
        "data/manifests/staging/semantic-tuning-report-v1.json"
    )
    write_json(output_path, report)
    print(f"Wrote review-only semantic tuning report to {output_path}.")


if __name__ == "__main__":
    main()
