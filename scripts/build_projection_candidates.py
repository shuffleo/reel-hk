#!/usr/bin/env python3
"""Build review-only 2D projection candidates from saved embeddings."""

from __future__ import annotations

import argparse
import hashlib
import json
import math
from pathlib import Path
from typing import Any

try:
    from scripts.build_video_index import reduce_embeddings
except ModuleNotFoundError:
    from build_video_index import reduce_embeddings


ROOT = Path(__file__).resolve().parent.parent
PROJECTION_SCHEMA_VERSION = 1
PROJECTION_VERSION = "projection-2d-v1"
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


def _finite_vector_rows(rows: list[dict[str, Any]]) -> tuple[list[str], Any]:
    try:
        import numpy as np  # type: ignore
    except ImportError as error:
        raise RuntimeError("projection candidates require numpy") from error

    ids: list[str] = []
    vectors: list[list[float]] = []
    for index, row in enumerate(rows):
        asset_id = row.get("id")
        vector = row.get("embedding")
        if not isinstance(asset_id, str) or not asset_id:
            raise ValueError(f"embedding row {index}: missing id")
        if (
            not isinstance(vector, list)
            or not vector
            or any(
                isinstance(value, bool)
                or not isinstance(value, (int, float))
                or not math.isfinite(value)
                for value in vector
            )
        ):
            raise ValueError(f"embedding row {index}: vector must be finite")
        ids.append(asset_id)
        vectors.append([float(value) for value in vector])
    if len(ids) != len(set(ids)):
        raise ValueError("embedding rows contain duplicate IDs")
    return ids, np.asarray(vectors, dtype=np.float32)


def _reduce_with_method(
    rows: list[dict[str, Any]],
    method: str,
    settings: dict[str, Any],
) -> tuple[dict[str, list[float]], dict[str, Any]]:
    ids, values = _finite_vector_rows(rows)
    if len(ids) < 3:
        raise ValueError("at least three embeddings are required")
    if method == "t-SNE":
        return reduce_embeddings(
            rows,
            {
                "method": "t-SNE",
                "components": 2,
                "metric": "cosine",
                "randomState": settings.get("randomState", 42),
                "perplexity": min(settings.get("perplexity", 15), len(ids) - 1),
                "maxIter": settings.get("maxIter", 1000),
                "learningRate": settings.get("learningRate", 200),
                "init": settings.get("init", "random"),
            },
        )

    try:
        from sklearn.decomposition import PCA  # type: ignore
    except ImportError as error:
        raise RuntimeError("projection candidates require scikit-learn") from error

    if method == "PCA":
        reduced = PCA(n_components=2).fit_transform(values)
        return (
            {
                asset_id: [float(value) for value in point]
                for asset_id, point in zip(ids, reduced, strict=True)
            },
            {
                "method": "PCA",
                "components": 2,
                "randomState": None,
                "metric": "euclidean",
                "dependencyVersion": _package_version("scikit-learn"),
            },
        )

    if method == "UMAP":
        try:
            import umap  # type: ignore
        except ImportError as error:
            raise RuntimeError("UMAP candidates require umap-learn") from error
        neighbors = min(settings.get("nNeighbors", 15), len(ids) - 1)
        reducer = umap.UMAP(
            n_components=2,
            metric="cosine",
            n_neighbors=neighbors,
            min_dist=settings.get("minDist", 0.1),
            random_state=settings.get("randomState", 42),
        )
        reduced = reducer.fit_transform(values)
        return (
            {
                asset_id: [float(value) for value in point]
                for asset_id, point in zip(ids, reduced, strict=True)
            },
            {
                "method": "UMAP",
                "components": 2,
                "metric": "cosine",
                "nNeighbors": neighbors,
                "minDist": settings.get("minDist", 0.1),
                "randomState": settings.get("randomState", 42),
                "dependencyVersion": _package_version("umap-learn"),
            },
        )

    raise ValueError(f"unsupported projection method: {method}")


def _package_version(package: str) -> str:
    from importlib import metadata

    return metadata.version(package)


def _knn_overlap(values: Any, coordinates: list[list[float]], k: int = 10) -> float:
    from sklearn.neighbors import NearestNeighbors  # type: ignore

    neighbor_count = min(k, len(coordinates) - 1)
    if neighbor_count <= 0:
        return 1.0
    original = NearestNeighbors(
        n_neighbors=neighbor_count + 1,
        metric="cosine",
    ).fit(values).kneighbors(values, return_distance=False)[:, 1:]
    projected = NearestNeighbors(
        n_neighbors=neighbor_count + 1,
        metric="euclidean",
    ).fit(coordinates).kneighbors(
        coordinates,
        return_distance=False,
    )[:, 1:]
    return float(
        sum(
            len(set(left).intersection(right)) / neighbor_count
            for left, right in zip(original, projected, strict=True)
        )
        / len(original)
    )


def _trustworthiness(values: Any, coordinates: list[list[float]], k: int = 10) -> float:
    from sklearn.manifold import trustworthiness  # type: ignore

    neighbor_count = min(k, (len(coordinates) - 1) // 2)
    if neighbor_count <= 0:
        return 1.0
    return float(
        trustworthiness(
            values,
            coordinates,
            n_neighbors=neighbor_count,
            metric="cosine",
        )
    )


def build_projection_artifact(
    *,
    space: str,
    source_manifest_path: Path,
    source_manifest: dict[str, Any],
    method: str,
    settings: dict[str, Any] | None = None,
) -> dict[str, Any]:
    if method not in METHODS:
        raise ValueError(f"unsupported projection method: {method}")
    rows = source_manifest.get("records")
    if not isinstance(rows, list) or not rows:
        raise ValueError("source embedding manifest must contain records")

    coordinates, reducer = _reduce_with_method(rows, method, settings or {})
    ordered_rows = sorted(rows, key=lambda row: row["id"])
    ordered_coordinates = [coordinates[row["id"]] for row in ordered_rows]
    _, values = _finite_vector_rows(ordered_rows)
    return {
        "schemaVersion": PROJECTION_SCHEMA_VERSION,
        "projectionVersion": PROJECTION_VERSION,
        "space": space,
        "vectorSpaceVersion": source_manifest.get("vectorSpaceVersion"),
        "sourceManifestPath": source_manifest_path.as_posix(),
        "sourceManifestSha256": sha256_file(source_manifest_path),
        "embeddingDimensions": source_manifest.get("embeddingDimensions"),
        "method": method,
        "reducer": reducer,
        "assetCount": len(ordered_rows),
        "coordinates": [
            {"id": row["id"], "coordinates": coordinates[row["id"]]}
            for row in ordered_rows
        ],
        "metrics": {
            "trustworthinessAt10": _trustworthiness(values, ordered_coordinates),
            "knnOverlapAt10": _knn_overlap(values, ordered_coordinates),
        },
    }


def default_candidate_settings(space: str, method: str) -> dict[str, Any]:
    if method == "t-SNE":
        return {
            "perplexity": 30 if space == "video" else 15,
            "randomState": 42,
            "maxIter": 1000,
            "learningRate": 200,
            "init": "random",
        }
    if method == "UMAP":
        return {"nNeighbors": 15, "minDist": 0.1, "randomState": 42}
    return {}


def build_projection_candidates(root: Path) -> dict[str, Any]:
    staging = root / "data/manifests/staging/projections"
    sources = {
        "video": root / "data/manifests/video-embeddings-v2.json",
        "label": root / "data/manifests/label-embeddings-v1.json",
    }
    candidates: list[dict[str, Any]] = []
    for space, path in sources.items():
        manifest = read_json(path)
        for method in METHODS:
            artifact = build_projection_artifact(
                space=space,
                source_manifest_path=path.relative_to(root),
                source_manifest=manifest,
                method=method,
                settings=default_candidate_settings(space, method),
            )
            artifact_path = staging / f"{space}-{method.lower()}-2d-v1.json"
            write_json(artifact_path, artifact)
            candidates.append(
                {
                    "space": space,
                    "method": method,
                    "path": artifact_path.relative_to(root).as_posix(),
                    "sha256": sha256_file(artifact_path),
                    "metrics": artifact["metrics"],
                    "sourceManifestSha256": artifact["sourceManifestSha256"],
                }
            )
    report = {
        "schemaVersion": 1,
        "projectionVersion": PROJECTION_VERSION,
        "candidates": candidates,
        "selectionStatus": "pending-user-review",
    }
    report_path = root / "data/manifests/staging/projection-benchmark-v1.json"
    write_json(report_path, report)
    return report


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", type=Path, default=ROOT)
    args = parser.parse_args()
    report = build_projection_candidates(args.root.resolve())
    print(f"Built {len(report['candidates'])} staged 2D projection candidates.")


if __name__ == "__main__":
    main()
