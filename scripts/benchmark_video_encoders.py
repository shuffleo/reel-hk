#!/usr/bin/env python3
"""Record a bounded, review-only benchmark plan for Video encoders."""

from __future__ import annotations

import argparse
import hashlib
import importlib.metadata
import importlib.util
import json
from pathlib import Path
from typing import Any


ROOT = Path(__file__).resolve().parent.parent
SOURCE_PATH = Path("data/manifests/video-embeddings-v2.json")
OUTPUT_PATH = Path("data/manifests/staging/video-encoder-benchmark-v1.json")

ENCODER_CANDIDATES = (
    {
        "candidateKey": "openclip-vit-large-patch14",
        "adapter": "open_clip.create_model_and_transforms + encode_image",
        "package": "open_clip_torch",
        "packageImport": "open_clip",
        "modelId": "ViT-L-14",
        "pretrained": "openai",
        "licenseReview": "required-per-weight",
    },
    {
        "candidateKey": "siglip2-base-patch16-224",
        "adapter": "transformers.Siglip2VisionModel + pixel_values",
        "package": "transformers",
        "packageImport": "transformers",
        "modelId": "google/siglip2-base-patch16-224",
        "pretrained": "huggingface-revision-required",
        "licenseReview": "required-per-weight",
    },
)

FRAME_CANDIDATES = (
    {
        "strategy": "existing-single-frame",
        "status": "baseline",
        "description": "Use the committed thumbnail/frame already consumed by Video v2.",
    },
    {
        "strategy": "uniform-eight-frame-mean",
        "status": "not-run",
        "description": "Encode eight uniform frames and L2-normalize their mean.",
    },
    {
        "strategy": "uniform-eight-frame-attention-free-mean",
        "status": "not-run",
        "description": "Same frame set with mean pooling; compare against max/median pooling.",
    },
    {
        "strategy": "portrait-safe-letterbox",
        "status": "not-run",
        "description": "Preserve portrait content with letterbox preprocessing.",
    },
)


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


def package_status(candidate: dict[str, str]) -> dict[str, Any]:
    package_import = candidate["packageImport"]
    available = importlib.util.find_spec(package_import) is not None
    version = None
    if available:
        try:
            version = importlib.metadata.version(candidate["package"])
        except importlib.metadata.PackageNotFoundError:
            version = "unversioned-import"
    return {
        **candidate,
        "status": "adapter-available-not-run" if available else "adapter-unavailable",
        "installedVersion": version,
        "weightsDownloaded": False,
        "selectionEligible": False,
        "reason": (
            "weight download and inference are opt-in; no candidate can become canonical "
            "without a full semantic/reproducibility benchmark"
        ),
    }


def build_video_encoder_benchmark(root: Path) -> dict[str, Any]:
    source_path = root / SOURCE_PATH
    source_manifest = read_json(source_path)
    baseline = source_manifest.get("model", {})
    return {
        "schemaVersion": 1,
        "benchmarkVersion": "video-encoder-benchmark-v1",
        "sourceManifestPath": SOURCE_PATH.as_posix(),
        "sourceManifestSha256": sha256_file(source_path),
        "sourceVectorSpaceVersion": source_manifest.get("vectorSpaceVersion"),
        "inputCount": source_manifest.get("assetCount"),
        "baseline": {
            "candidateKey": "openai-clip-vit-l14",
            "status": "active-baseline",
            "model": baseline,
            "framePolicy": sorted(
                {
                    record.get("framePolicy")
                    for record in source_manifest.get("records", [])
                }
            ),
            "comparisonMetrics": {
                "sameInputKnnOverlap": 1.0,
                "repeatEncodingMaxAbsDelta": "not-measured-from-saved-manifest",
                "runtimeSeconds": "not-measured-from-saved-manifest",
            },
        },
        "encoderCandidates": [
            package_status(candidate) for candidate in ENCODER_CANDIDATES
        ],
        "frameAggregationCandidates": [*FRAME_CANDIDATES],
        "requiredMetrics": [
            "curated-semantic-pair-score",
            "original-space-knn-preservation",
            "repeat-encoding-delta",
            "runtime-and-peak-memory",
            "license-and-weight-reproducibility",
        ],
        "selection": None,
        "selectionStatus": "pending-user-review",
    }


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", type=Path, default=ROOT)
    args = parser.parse_args()
    report = build_video_encoder_benchmark(args.root.resolve())
    output_path = args.root.resolve() / OUTPUT_PATH
    write_json(output_path, report)
    print(f"Wrote review-only Video encoder benchmark to {output_path}.")


if __name__ == "__main__":
    main()
