#!/usr/bin/env python3
"""Build offline video-pixel-v1 projections and cosine edges from ImagePlot features."""

from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from sklearn.decomposition import PCA
from sklearn.preprocessing import StandardScaler

try:
    from build_video_index import REDUCER_SETTINGS, reduce_embeddings
except ModuleNotFoundError:
    from scripts.build_video_index import REDUCER_SETTINGS, reduce_embeddings

ROOT = Path(__file__).resolve().parents[1]
RANDOM_SEED = 42
VECTOR_SPACE_VERSION = "video-pixel-v1"
PROJECTION_VERSION = "video-pixel-2d-v1"
PROJECTION_3D_VERSION = "video-pixel-3d-v1"
EDGE_VERSION = "video-pixel-cosine-edges-v1"
CURATED_AXES = [
    "IP_SatMed",
    "IP_BrtEnt",
    "IP_HueMean",
    "IP_PctVer",
    "IP_BrtMed",
    "IP_EdgeDen",
    "IP_LocCon",
    "IP_RMean",
    "IP_GMean",
    "IP_BMean",
]


def sha256_file(path: Path) -> str:
    return hashlib.sha256(path.read_bytes()).hexdigest()


def build_pixel_artifacts(
    root: Path = ROOT,
    *,
    output_root: Path | None = None,
) -> dict[str, Path]:
    features_csv = root / "data/analysis/imageplot-features.v1.csv"
    features_manifest = root / "data/analysis/imageplot-features.v1.json"
    video_index = root / "site/assets/data/video-index.v2.json"
    if not features_csv.is_file() or not features_manifest.is_file():
        raise FileNotFoundError("imageplot feature artifacts are required")

    df = pd.read_csv(features_csv).sort_values("V_Id").reset_index(drop=True)
    videos = json.loads(video_index.read_text(encoding="utf-8"))
    expected_ids = sorted(record["id"] for record in videos)
    if df["V_Id"].tolist() != expected_ids:
        raise ValueError("imageplot CSV IDs must match video-index IDs in sorted order")
    missing = [name for name in CURATED_AXES if name not in df.columns]
    if missing:
        raise ValueError(f"missing curated axes: {missing}")

    matrix = df[CURATED_AXES].to_numpy(dtype=np.float64)
    if not np.isfinite(matrix).all():
        raise ValueError("non-finite ImagePlot features in curated axes")
    scaled = StandardScaler().fit_transform(matrix)
    pca_2d = PCA(n_components=2, random_state=RANDOM_SEED)
    coords_2d = pca_2d.fit_transform(scaled)
    embedding_rows = [
        {"id": video_id, "embedding": scaled[index].tolist()}
        for index, video_id in enumerate(df["V_Id"].tolist())
    ]
    coords_3d_by_id, reducer_3d = reduce_embeddings(
        embedding_rows,
        {**REDUCER_SETTINGS, "components": 3},
    )
    coords_3d = np.asarray(
        [coords_3d_by_id[video_id] for video_id in df["V_Id"].tolist()],
        dtype=np.float64,
    )

    source_hash = sha256_file(features_manifest)
    def build_pca_projection(
        projection_version: str,
        pca: PCA,
        coordinates: np.ndarray,
    ) -> dict[str, Any]:
        return {
            "schemaVersion": 1,
            "projectionVersion": projection_version,
            "space": "video-pixel",
            "vectorSpaceVersion": VECTOR_SPACE_VERSION,
            "sourceManifestPath": "data/analysis/imageplot-features.v1.json",
            "sourceManifestSha256": source_hash,
            "embeddingDimensions": len(CURATED_AXES),
            "method": "PCA",
            "reducer": {
                "method": "PCA",
                "components": int(pca.n_components_),
                "features": CURATED_AXES,
                "standardize": True,
                "randomState": RANDOM_SEED,
                "explainedVarianceRatio": pca.explained_variance_ratio_.tolist(),
                "dependencyVersion": "1.6.1",
            },
            "assetCount": len(df),
            "coordinates": [
                {
                    "id": video_id,
                    "coordinates": [float(value) for value in coordinates[index]],
                }
                for index, video_id in enumerate(df["V_Id"].tolist())
            ],
            "notes": [
                "Offline Image Features / Pixel layout from still-frame ImagePlot features.",
                "Separate from CLIP video-v2 and BGE-M3 label-v1 spaces.",
                "Not semantic similarity; visual still-frame structure only.",
            ],
        }

    projection_2d = build_pca_projection(PROJECTION_VERSION, pca_2d, coords_2d)
    projection_3d = {
        "schemaVersion": 1,
        "projectionVersion": PROJECTION_3D_VERSION,
        "space": "video-pixel",
        "vectorSpaceVersion": VECTOR_SPACE_VERSION,
        "sourceManifestPath": "data/analysis/imageplot-features.v1.json",
        "sourceManifestSha256": source_hash,
        "embeddingDimensions": len(CURATED_AXES),
        "method": "t-SNE",
        "reducer": {
            **reducer_3d,
            "features": CURATED_AXES,
            "standardize": True,
        },
        "assetCount": len(df),
        "coordinates": [
            {
                "id": video_id,
                "coordinates": [float(value) for value in coords_3d[index]],
            }
            for index, video_id in enumerate(df["V_Id"].tolist())
        ],
        "notes": [
            "Offline Image Features / Pixel 3D orbit from the same t-SNE helper as Video Embedding.",
            "2D Pixel scatter remains PCA; edges remain cosine on standardized ImagePlot features.",
            "Not semantic similarity; visual still-frame structure only.",
        ],
    }

    # Cosine similarity edges on standardized curated features (not CLIP).
    norms = np.linalg.norm(scaled, axis=1, keepdims=True)
    norms = np.maximum(norms, 1e-12)
    unit = scaled / norms
    sims = unit @ unit.T
    edges: list[dict[str, Any]] = []
    ids = df["V_Id"].tolist()
    for i in range(len(ids)):
        for j in range(i + 1, len(ids)):
            score = float(sims[i, j])
            if score < 0.85:
                continue
            source_id, target_id = sorted((ids[i], ids[j]))
            edges.append(
                {
                    "sourceId": source_id,
                    "targetId": target_id,
                    "similarity": round(score, 6),
                }
            )
    edges.sort(key=lambda edge: (-edge["similarity"], edge["sourceId"], edge["targetId"]))

    edge_artifact = {
        "schemaVersion": 1,
        "edgeVersion": EDGE_VERSION,
        "space": "video-pixel",
        "vectorSpaceVersion": VECTOR_SPACE_VERSION,
        "metric": "cosine",
        "sourceManifestPath": "data/analysis/imageplot-features.v1.json",
        "sourceManifestSha256": source_hash,
        "threshold": 0.85,
        "edgeCount": len(edges),
        "edges": edges,
        "notes": [
            "Pixel-space edges from curated ImagePlot features; not CLIP similarity.",
        ],
    }

    write_root = Path(output_root) if output_root is not None else Path(root)
    projection_path = write_root / "site/assets/data/projections/video-pixel-2d-v1.json"
    projection_3d_path = write_root / "site/assets/data/projections/video-pixel-3d-v1.json"
    edges_path = write_root / "site/assets/data/video-pixel-similarity-edges.v1.json"
    projection_path.parent.mkdir(parents=True, exist_ok=True)
    projection_path.write_text(
        json.dumps(projection_2d, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    projection_3d_path.write_text(
        json.dumps(projection_3d, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    edges_path.write_text(
        json.dumps(edge_artifact, ensure_ascii=False, indent=2) + "\n", encoding="utf-8"
    )
    paths = {
        "projection": projection_path,
        "projection3d": projection_3d_path,
        "edges": edges_path,
    }
    if output_root is None:
        update_index_manifest(root, paths, source_hash)
    return paths


def update_index_manifest(
    root: Path,
    paths: dict[str, Path],
    source_hash: str,
) -> None:
    manifest_path = root / "site/assets/data/index-manifest.json"
    manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
    source_manifests = manifest.setdefault("sourceManifests", {})
    source_manifests["videoPixel"] = source_hash
    artifacts = manifest.setdefault("artifacts", {})
    artifacts["videoPixelEdges"] = {
        "path": "assets/data/video-pixel-similarity-edges.v1.json",
        "sha256": sha256_file(paths["edges"]),
        "sourceManifestSha256": source_hash,
    }
    projections = manifest.setdefault("projections", {})
    projections["videoPixel2d"] = {
        "path": "assets/data/projections/video-pixel-2d-v1.json",
        "sha256": sha256_file(paths["projection"]),
        "sourceManifestSha256": source_hash,
    }
    projections["videoPixel3d"] = {
        "path": "assets/data/projections/video-pixel-3d-v1.json",
        "sha256": sha256_file(paths["projection3d"]),
        "sourceManifestSha256": source_hash,
    }
    manifest_path.write_text(
        json.dumps(manifest, indent=2, ensure_ascii=False) + "\n",
        encoding="utf-8",
    )


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=ROOT)
    args = parser.parse_args(argv)
    paths = build_pixel_artifacts(args.root.resolve())
    print(
        "Wrote "
        f"{paths['projection'].relative_to(args.root)} "
        f"{paths['projection3d'].relative_to(args.root)} "
        f"{paths['edges'].relative_to(args.root)}"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
