#!/usr/bin/env python3
"""Build the reviewable Label-only cosine similarity edge artifact."""

from __future__ import annotations

import argparse
import hashlib
import json
from pathlib import Path
from typing import Any

try:
    from scripts.build_label_index import build_label_similarity_edges
except ModuleNotFoundError:
    from build_label_index import build_label_similarity_edges


ROOT = Path(__file__).resolve().parent.parent
SOURCE_PATH = Path("data/manifests/label-embeddings-v1.json")
STAGING_PATH = Path("data/manifests/staging/label-similarity-edges-v1.json")
RUNTIME_PATH = Path("site/assets/data/label-similarity-edges.v1.json")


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


def build_label_edges(root: Path, promote: bool = False) -> Path:
    source_path = root / SOURCE_PATH
    artifact = build_label_similarity_edges(
        read_json(source_path),
        sha256_file(source_path),
    )
    staging_path = root / STAGING_PATH
    write_json(staging_path, artifact)
    if promote:
        runtime_path = root / RUNTIME_PATH
        write_json(runtime_path, artifact)
        manifest_path = root / "site/assets/data/index-manifest.json"
        runtime_manifest = read_json(manifest_path)
        runtime_manifest.setdefault("sourceManifests", {})["label"] = (
            sha256_file(source_path)
        )
        runtime_manifest.setdefault("artifacts", {})["labelEdges"] = {
            "path": "assets/data/label-similarity-edges.v1.json",
            "sha256": sha256_file(runtime_path),
            "sourceManifestSha256": sha256_file(source_path),
        }
        write_json(manifest_path, runtime_manifest)
        return runtime_path
    return staging_path


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", type=Path, default=ROOT)
    parser.add_argument(
        "--promote",
        action="store_true",
        help="also write the validated edge artifact to the public runtime path",
    )
    args = parser.parse_args()
    path = build_label_edges(args.root.resolve(), args.promote)
    print(f"Built Label cosine edges at {path}.")


if __name__ == "__main__":
    main()
