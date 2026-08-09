#!/usr/bin/env python3
"""Build the reviewable Video cosine similarity edge artifact."""

from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
from typing import Any

try:
    from scripts.similarity_edges import build_similarity_edge_artifact
except ModuleNotFoundError:
    from similarity_edges import build_similarity_edge_artifact


ROOT = Path(__file__).resolve().parent.parent
SOURCE_PATH = Path("data/manifests/video-embeddings-v2.json")
STAGING_PATH = Path("data/manifests/staging/video-similarity-edges-v1.json")
RUNTIME_PATH = Path("site/assets/data/video-similarity-edges.v1.json")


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


def build_video_edges(root: Path, promote: bool = False) -> Path:
    source_path = root / SOURCE_PATH
    source_manifest = read_json(source_path)
    source_hash = sha256_file(source_path)
    artifact = build_similarity_edge_artifact(
        space="video",
        vector_space_version="video-v2",
        source_manifest_sha256=source_hash,
        records=source_manifest["records"],
    )
    staging_path = root / STAGING_PATH
    write_json(staging_path, artifact)
    if not promote:
        return staging_path

    runtime_path = root / RUNTIME_PATH
    write_json(runtime_path, artifact)
    manifest_path = root / "site/assets/data/index-manifest.json"
    runtime_manifest = read_json(manifest_path)
    runtime_manifest.setdefault("sourceManifests", {})["video"] = source_hash
    runtime_manifest.setdefault("artifacts", {})["videoEdges"] = {
        "path": "assets/data/video-similarity-edges.v1.json",
        "sha256": sha256_file(runtime_path),
        "sourceManifestSha256": source_hash,
    }
    write_json(manifest_path, runtime_manifest)
    return runtime_path


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", type=Path, default=ROOT)
    parser.add_argument(
        "--promote",
        action="store_true",
        help="also write the validated edge artifact to the public runtime path",
    )
    args = parser.parse_args()
    path = build_video_edges(args.root.resolve(), args.promote)
    print(f"Built Video cosine edges at {path}.")


if __name__ == "__main__":
    main()
