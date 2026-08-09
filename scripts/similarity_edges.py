"""Build deterministic cosine similarity edge artifacts for one vector space."""

from __future__ import annotations

import hashlib
import json
import math
import re
from statistics import mean
from typing import Any


SHA256_PATTERN = re.compile(r"[a-f0-9]{64}")


def _cosine(left: list[float], right: list[float]) -> float:
    if len(left) != len(right) or not left:
        raise ValueError("cosine similarity requires equal non-empty vectors")
    left_norm = math.sqrt(sum(value * value for value in left))
    right_norm = math.sqrt(sum(value * value for value in right))
    if left_norm == 0 or right_norm == 0:
        raise ValueError("cosine similarity requires non-zero vectors")
    return sum(
        left_value * right_value
        for left_value, right_value in zip(left, right, strict=True)
    ) / (left_norm * right_norm)


def _id_text_set_hash(records: list[dict[str, Any]]) -> str:
    canonical = [
        {"id": record["id"], "text": record["text"]}
        for record in sorted(records, key=lambda item: item["id"])
    ]
    payload = json.dumps(
        canonical,
        ensure_ascii=False,
        separators=(",", ":"),
        sort_keys=True,
    ).encode("utf-8")
    return hashlib.sha256(payload).hexdigest()


def _distribution(scores: list[float]) -> dict[str, float | None]:
    ordered = sorted(scores)
    if not ordered:
        return {
            "min": None,
            "max": None,
            "mean": None,
            "p10": None,
            "p50": None,
            "p90": None,
        }
    return {
        "min": ordered[0],
        "max": ordered[-1],
        "mean": mean(ordered),
        "p10": ordered[min(len(ordered) - 1, int(len(ordered) * 0.10))],
        "p50": ordered[min(len(ordered) - 1, int(len(ordered) * 0.50))],
        "p90": ordered[min(len(ordered) - 1, int(len(ordered) * 0.90))],
    }


def build_similarity_edge_artifact(
    *,
    space: str,
    vector_space_version: str,
    source_manifest_sha256: str,
    records: list[dict[str, Any]],
) -> dict[str, Any]:
    if space not in {"video", "label"}:
        raise ValueError("similarity edge space must be video or label")
    if not isinstance(vector_space_version, str) or not vector_space_version:
        raise ValueError("vector-space version is required")
    if not SHA256_PATTERN.fullmatch(source_manifest_sha256):
        raise ValueError("source manifest hash must be a SHA-256 digest")
    if not records:
        raise ValueError("embedding records must not be empty")

    ordered = sorted(records, key=lambda record: record.get("id", ""))
    seen_ids: set[str] = set()
    vectors: list[tuple[str, list[float]]] = []
    for record in ordered:
        asset_id = record.get("id")
        if not isinstance(asset_id, str) or not asset_id:
            raise ValueError("embedding records require non-empty IDs")
        if asset_id in seen_ids:
            raise ValueError(f"duplicate embedding ID: {asset_id}")
        seen_ids.add(asset_id)
        embedding = record.get("embedding")
        if not isinstance(embedding, list) or not embedding:
            raise ValueError(f"invalid embedding for {asset_id}")
        try:
            vector = [float(value) for value in embedding]
        except (TypeError, ValueError) as error:
            raise ValueError(f"invalid embedding for {asset_id}") from error
        if any(not math.isfinite(value) for value in vector):
            raise ValueError(f"invalid embedding for {asset_id}")
        vectors.append((asset_id, vector))

    edges: list[dict[str, Any]] = []
    for index, (source_id, source_vector) in enumerate(vectors):
        for target_id, target_vector in vectors[index + 1 :]:
            similarity = _cosine(source_vector, target_vector)
            if not math.isfinite(similarity) or not -1 <= similarity <= 1:
                raise ValueError("embedding produced an invalid cosine score")
            edges.append({
                "sourceId": source_id,
                "targetId": target_id,
                "similarity": float(similarity),
            })

    distribution = _distribution([edge["similarity"] for edge in edges])
    artifact: dict[str, Any] = {
        "schemaVersion": 1,
        "edgeVersion": f"{space}-cosine-edges-v1",
        "vectorSpaceVersion": vector_space_version,
        "metric": "cosine",
        "sourceManifestSha256": source_manifest_sha256,
    }
    if space == "label":
        artifact["labelIdTextSetSha256"] = _id_text_set_hash(ordered)
        artifact["labelCount"] = len(ordered)
    else:
        artifact["space"] = space
        artifact["videoCount"] = len(ordered)
    artifact["edgeCount"] = len(edges)
    artifact["similarityDistribution"] = distribution
    artifact["edges"] = edges
    return artifact
