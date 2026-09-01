#!/usr/bin/env python3
"""Validate and atomically promote an explicit staged runtime selection."""

from __future__ import annotations

import argparse
import hashlib
import json
import shutil
import tempfile
import uuid
from pathlib import Path
from typing import Any

try:
    from scripts.validate_committed_data import (
        validate_index_manifest,
        validate_projection_artifact,
        validate_runtime_selection,
        validate_similarity_edge_artifact,
    )
except ModuleNotFoundError:
    from validate_committed_data import (
        validate_index_manifest,
        validate_projection_artifact,
        validate_runtime_selection,
        validate_similarity_edge_artifact,
    )


ROOT = Path(__file__).resolve().parent.parent
VIDEO_SOURCE = Path("data/manifests/video-embeddings-v2.json")
LABEL_SOURCE = Path("data/manifests/label-embeddings-v1.json")
EDGE_STAGING = Path("data/manifests/staging/label-similarity-edges-v1.json")
VIDEO_EDGE_STAGING = Path("data/manifests/staging/video-similarity-edges-v1.json")
SELECTION_PATH = Path("data/manifests/staging/runtime-selection-v1.json")
ACTIVE_DATA = Path("site/assets/data")
METHOD_SLUGS = {"t-SNE": "t-sne", "UMAP": "umap", "PCA": "pca"}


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


def candidate_path(root: Path, space: str, method: str) -> Path:
    if method not in METHOD_SLUGS:
        raise ValueError(f"unsupported {space} reducer: {method}")
    return (
        root
        / "data/manifests/staging/projections"
        / f"{space}-{METHOD_SLUGS[method]}-2d-v1.json"
    )


def _source_info(root: Path, space: str) -> tuple[Path, dict[str, Any], str]:
    source_path = root / (VIDEO_SOURCE if space == "video" else LABEL_SOURCE)
    source = read_json(source_path)
    return source_path, source, sha256_file(source_path)


def build_selection(
    root: Path,
    video_method: str,
    label_method: str,
) -> tuple[dict[str, Any], dict[str, Path]]:
    selected_paths = {
        "video2d": candidate_path(root, "video", video_method),
        "label2d": candidate_path(root, "label", label_method),
        "labelEdges": root / EDGE_STAGING,
        "videoEdges": root / VIDEO_EDGE_STAGING,
    }
    source_hashes: dict[str, str] = {}
    source_manifests: dict[str, dict[str, Any]] = {}
    for space in ("video", "label"):
        source_path, source, source_hash = _source_info(root, space)
        source_hashes[space] = source_hash
        source_manifests[space] = source

    video_artifact = read_json(selected_paths["video2d"])
    label_artifact = read_json(selected_paths["label2d"])
    edge_artifact = read_json(selected_paths["labelEdges"])
    video_edge_artifact = read_json(selected_paths["videoEdges"])
    video_ids = {record["id"] for record in source_manifests["video"]["records"]}
    label_ids = {record["id"] for record in source_manifests["label"]["records"]}
    video_ids = {record["id"] for record in source_manifests["video"]["records"]}
    errors = []
    errors.extend(
        validate_projection_artifact(
            video_artifact,
            video_ids,
            source_manifests["video"]["vectorSpaceVersion"],
            source_hashes["video"],
        )
    )
    errors.extend(
        validate_projection_artifact(
            label_artifact,
            label_ids,
            source_manifests["label"]["vectorSpaceVersion"],
            source_hashes["label"],
        )
    )
    errors.extend(
        validate_similarity_edge_artifact(
            edge_artifact,
            label_ids,
            source_hashes["label"],
        )
    )
    errors.extend(
        validate_similarity_edge_artifact(
            video_edge_artifact,
            video_ids,
            source_hashes["video"],
            expected_space="video",
            expected_vector_space_version="video-v2",
        )
    )
    if errors:
        raise ValueError("\n".join(errors))

    runtime_paths = {
        "video2d": "assets/data/projections/video-2d-v1.json",
        "label2d": "assets/data/projections/label-2d-v1.json",
        "labelEdges": "assets/data/label-similarity-edges.v1.json",
        "videoEdges": "assets/data/video-similarity-edges.v1.json",
    }
    artifact_hashes = {
        runtime_paths[name]: sha256_file(path)
        for name, path in selected_paths.items()
    }
    selection = {
        "schemaVersion": 1,
        "selectionVersion": "runtime-selection-v1",
        "status": "approved",
        "sourceManifests": source_hashes,
        "artifacts": {
            name: {
                "path": runtime_paths[name],
                "sha256": artifact_hashes[runtime_paths[name]],
                "sourceManifestSha256": source_hashes[
                    "video" if name in {"video2d", "videoEdges"} else "label"
                ],
            }
            for name in ("video2d", "label2d", "labelEdges", "videoEdges")
        },
        "review": {
            "videoMethod": video_artifact["method"],
            "labelMethod": label_artifact["method"],
            "edgeMetric": edge_artifact["metric"],
        },
    }
    selection_errors = validate_runtime_selection(
        selection,
        source_hashes,
        artifact_hashes,
    )
    if selection_errors:
        raise ValueError("\n".join(selection_errors))
    return selection, selected_paths


def _prepare_staged_data(
    root: Path,
    selection: dict[str, Any],
    selected_paths: dict[str, Path],
) -> Path:
    active_data = root / ACTIVE_DATA
    staged_site = Path(
        tempfile.mkdtemp(prefix=".runtime-site-", dir=active_data.parent.parent)
    )
    staged_data = staged_site / "assets/data"
    staged_data.mkdir(parents=True, exist_ok=True)
    shutil.copytree(active_data, staged_data, dirs_exist_ok=True)
    projection_dir = staged_data / "projections"
    projection_dir.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(
        selected_paths["video2d"],
        projection_dir / "video-2d-v1.json",
    )
    shutil.copyfile(
        selected_paths["label2d"],
        projection_dir / "label-2d-v1.json",
    )
    shutil.copyfile(
        selected_paths["labelEdges"],
        staged_data / "label-similarity-edges.v1.json",
    )
    shutil.copyfile(
        selected_paths["videoEdges"],
        staged_data / "video-similarity-edges.v1.json",
    )

    manifest_path = staged_data / "index-manifest.json"
    manifest = read_json(manifest_path)
    existing_source = manifest.get("sourceManifests") if isinstance(manifest.get("sourceManifests"), dict) else {}
    manifest["sourceManifests"] = {
        **({
            "videoPixel": existing_source["videoPixel"],
        } if isinstance(existing_source.get("videoPixel"), str) else {}),
        **selection["sourceManifests"],
    }
    existing_projections = manifest.get("projections") if isinstance(manifest.get("projections"), dict) else {}
    pixel_projections = {
        name: existing_projections[name]
        for name in ("videoPixel2d", "videoPixel3d")
        if isinstance(existing_projections.get(name), dict)
    }
    manifest["projections"] = {
        **pixel_projections,
        **{
            name: {
                "path": item["path"],
                "sha256": item["sha256"],
                "sourceManifestSha256": item["sourceManifestSha256"],
            }
            for name, item in selection["artifacts"].items()
            if name in {"video2d", "label2d"}
        },
    }
    manifest.setdefault("artifacts", {})["labelEdges"] = {
        "path": selection["artifacts"]["labelEdges"]["path"],
        "sha256": sha256_file(staged_data / "label-similarity-edges.v1.json"),
        "sourceManifestSha256": selection["artifacts"]["labelEdges"][
            "sourceManifestSha256"
        ],
    }
    manifest.setdefault("artifacts", {})["videoEdges"] = {
        "path": selection["artifacts"]["videoEdges"]["path"],
        "sha256": sha256_file(staged_data / "video-similarity-edges.v1.json"),
        "sourceManifestSha256": selection["artifacts"]["videoEdges"][
            "sourceManifestSha256"
        ],
    }
    write_json(manifest_path, manifest)
    errors = validate_index_manifest(
        manifest,
        root=root,
        site_root=staged_site,
    )
    if errors:
        shutil.rmtree(staged_site, ignore_errors=True)
        raise ValueError("\n".join(errors))
    return staged_data


def promote_selection(
    root: Path,
    selection: dict[str, Any],
    selected_paths: dict[str, Path],
) -> None:
    active_data = root / ACTIVE_DATA
    staged_data = _prepare_staged_data(root, selection, selected_paths)
    staged_site = staged_data.parent.parent
    selection_path = root / SELECTION_PATH
    write_json(selection_path, selection)
    backup_data = active_data.parent / f".runtime-backup-{uuid.uuid4().hex}"
    try:
        active_data.rename(backup_data)
        staged_data.rename(active_data)
    except Exception:
        if not active_data.exists() and backup_data.exists():
            backup_data.rename(active_data)
        shutil.rmtree(staged_site, ignore_errors=True)
        raise
    else:
        shutil.rmtree(backup_data, ignore_errors=True)
        shutil.rmtree(staged_site, ignore_errors=True)


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", type=Path, default=ROOT)
    parser.add_argument("--video-method", choices=sorted(METHOD_SLUGS), required=True)
    parser.add_argument("--label-method", choices=sorted(METHOD_SLUGS), required=True)
    parser.add_argument(
        "--promote",
        action="store_true",
        help="atomically replace the active site data bundle",
    )
    args = parser.parse_args()
    root = args.root.resolve()
    selection, selected_paths = build_selection(
        root,
        args.video_method,
        args.label_method,
    )
    if args.promote:
        promote_selection(root, selection, selected_paths)
        print("Validated and atomically promoted the selected runtime bundle.")
    else:
        selection_path = root / SELECTION_PATH
        write_json(selection_path, selection)
        print(f"Validated selection and wrote review record to {selection_path}.")


if __name__ == "__main__":
    main()
