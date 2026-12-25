#!/usr/bin/env python3
"""Benchmark multilingual text encoders and build the public label index."""

from __future__ import annotations

import argparse
import hashlib
import json
import math
import re
import time
from pathlib import Path
from statistics import mean
from typing import Any, Callable

try:
    from scripts.build_video_index import effective_public_tag, reduce_embeddings
    from scripts.similarity_edges import build_similarity_edge_artifact
except ModuleNotFoundError:
    from build_video_index import effective_public_tag, reduce_embeddings
    from similarity_edges import build_similarity_edge_artifact

ROOT = Path(__file__).resolve().parent.parent
LABEL_VECTOR_SPACE_VERSION = "label-v1"
TRANSLATIONS_PATH = Path("data/archive-label-translations.en.json")
PUBLIC_LABEL_PATH = Path("site/assets/data/label-index.v1.json")
RUNTIME_MANIFEST_PATH = Path("site/assets/data/index-manifest.json")
MODEL_CANDIDATES = {
    "bge-m3": {
        "modelId": "BAAI/bge-m3",
        "revision": "5617a9f61b028005a4858fdac845db406aefb181",
        "license": "mit",
        "languages": "100+",
        "backend": "FlagEmbedding",
        "maxTokens": 8192,
    },
    "gte-multilingual-base": {
        "modelId": "Alibaba-NLP/gte-multilingual-base",
        "revision": "9bbca17d9273fd0d03d5725c7a4b0f6b45142062",
        "license": "apache-2.0",
        "languages": "70+",
        "backend": "SentenceTransformers",
        "maxTokens": 8192,
        "trustRemoteCode": True,
    },
    "multilingual-e5-large-instruct": {
        "modelId": "intfloat/multilingual-e5-large-instruct",
        "revision": "274baa43b0e13e37fafa6428dbc7938e62e5c439",
        "license": "mit",
        "languages": "approximately 100",
        "backend": "SentenceTransformers",
        "maxTokens": 512,
    },
}
MODEL_SELECTION_ORDER = [
    "bge-m3",
    "gte-multilingual-base",
    "multilingual-e5-large-instruct",
]
BENCHMARK_FIXTURES = [
    {
        "anchor": "唐樓",
        "positive": "老字號",
        "negative": "雕塑",
    },
    {
        "anchor": "記憶",
        "positive": "Memories",
        "negative": "Belief and Value",
    },
    {
        "anchor": "混合-script",
        "positive": "混合-script",
        "negative": "Everyday Lifestyle",
    },
]


def read_json(path: Path) -> Any:
    return json.loads(path.read_text(encoding="utf-8"))


def write_json(path: Path, value: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps(value, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
        newline="\n",
    )


def _sha256_file(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as handle:
        for chunk in iter(lambda: handle.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def build_runtime_index_manifest(
    root: Path,
    benchmark_manifest: dict[str, Any],
) -> dict[str, Any]:
    video_path = root / "site/assets/data/video-index.v2.json"
    label_path = root / "site/assets/data/label-index.v1.json"
    if not video_path.is_file() or not label_path.is_file():
        raise FileNotFoundError("both public runtime indexes are required")
    artifacts = {
        "video": {
            "path": "assets/data/video-index.v2.json",
            "sha256": _sha256_file(video_path),
        },
        "label": {
            "path": "assets/data/label-index.v1.json",
            "sha256": _sha256_file(label_path),
        },
    }
    edge_path = root / "site/assets/data/label-similarity-edges.v1.json"
    embedding_path = root / "data/manifests/label-embeddings-v1.json"
    edge_matches_source = False
    if edge_path.is_file() and embedding_path.is_file():
        edge_data = read_json(edge_path)
        edge_matches_source = (
            edge_data.get("sourceManifestSha256")
            == _sha256_file(embedding_path)
        )
    if edge_matches_source:
        artifacts["labelEdges"] = {
            "path": "assets/data/label-similarity-edges.v1.json",
            "sha256": _sha256_file(edge_path),
            "sourceManifestSha256": _sha256_file(embedding_path),
        }
    runtime_manifest = {
        "schemaVersion": 1,
        "videoIndex": "video-index.v2.json",
        "labelIndex": "label-index.v1.json",
        "videoVectorSpaceVersion": "video-v2",
        "labelVectorSpaceVersion": LABEL_VECTOR_SPACE_VERSION,
        "selectedTextModel": benchmark_manifest["selectedModel"],
        "artifacts": artifacts,
    }
    if edge_matches_source:
        runtime_manifest["sourceManifests"] = {
            "label": _sha256_file(embedding_path),
        }
    return runtime_manifest


def _label_id(text: str) -> str:
    return f"lbl{hashlib.sha256(text.encode('utf-8')).hexdigest()[:12]}"


def _category_name(code: str, taxonomy: dict[str, Any]) -> str:
    details = taxonomy.get(code)
    if not details:
        raise ValueError(f"unknown BEAM(S) category: {code}")
    return f"{code} {details['nameZh']}"


def _unique(values: list[str]) -> list[str]:
    return list(dict.fromkeys(values))


def build_label_records(
    taxonomy: dict[str, Any],
    participant_records: list[dict[str, Any]],
    video_records: list[dict[str, Any]],
) -> list[dict[str, Any]]:
    nodes: dict[str, dict[str, Any]] = {}
    canonical_codes: dict[str, str] = {}
    for code, details in taxonomy.items():
        for text in details.get("labels", []):
            if text in canonical_codes and canonical_codes[text] != code:
                raise ValueError(f"canonical label has conflicting category: {text}")
            canonical_codes[text] = code
            nodes.setdefault(
                text,
                {
                    "text": text,
                    "categoryCodes": set(),
                    "provenance": [],
                    "matchingVideoIds": set(),
                },
            )
            nodes[text]["categoryCodes"].add(code)
            if "taxonomy" not in nodes[text]["provenance"]:
                nodes[text]["provenance"].append("taxonomy")

    for record in participant_records:
        mappings = record.get("tagMappings", [])
        for mapping in mappings:
            if mapping.get("reviewStatus") != "approved":
                raise ValueError(f"{record['id']}: mapping is not approved")
            category = mapping.get("beamsCategory")
            if not isinstance(category, str) or not category:
                raise ValueError(f"{record['id']}: mapping has no category")
            remapped_tag = mapping.get("beamsLabel")
            if remapped_tag is not None and remapped_tag not in canonical_codes:
                raise ValueError(
                    f"{record['id']}: mapping has unknown BEAM(S) label"
                )
            public_tag = effective_public_tag(mapping)
            node = nodes.setdefault(
                public_tag,
                {
                    "text": public_tag,
                    "categoryCodes": set(),
                    "provenance": [],
                    "matchingVideoIds": set(),
                },
            )
            existing_categories = node["categoryCodes"]
            if existing_categories and category not in existing_categories:
                raise ValueError(
                    f"public tag has conflicting categories: {public_tag}"
                )
            existing_categories.add(category)
            if "human" not in node["provenance"]:
                node["provenance"].append("human")
            node["matchingVideoIds"].add(record["id"])

    for record in video_records:
        labels = record.get("labels", [record.get("label")])
        for text in labels:
            if text in nodes:
                nodes[text]["matchingVideoIds"].add(record["id"])

    output: list[dict[str, Any]] = []
    for text in sorted(nodes):
        node = nodes[text]
        category_codes = sorted(node["categoryCodes"])
        if len(category_codes) != 1:
            raise ValueError(f"label has conflicting categories: {text}")
        category_code = category_codes[0]
        matching_ids = sorted(node["matchingVideoIds"])
        output.append(
            {
                "schemaVersion": 1,
                "vectorSpaceVersion": LABEL_VECTOR_SPACE_VERSION,
                "id": _label_id(text),
                "text": text,
                "category": _category_name(category_code, taxonomy),
                "categoryCode": category_code,
                "provenance": node["provenance"],
                "matchingVideoIds": matching_ids,
                "matchingVideoCount": len(matching_ids),
            }
        )
    return output


def validate_text_embedding_rows(
    rows: list[dict[str, Any]],
    expected_texts: set[str],
    dimensions: int,
) -> list[str]:
    errors: list[str] = []
    seen: set[str] = set()
    for index, row in enumerate(rows):
        text = row.get("text")
        if not isinstance(text, str) or not text:
            errors.append(f"text embedding row {index}: empty text")
            continue
        if text in seen:
            errors.append(f"text embedding row {index}: duplicate text")
        seen.add(text)
        vector = row.get("embedding")
        if not isinstance(vector, list) or len(vector) != dimensions:
            errors.append(f"text embedding row {index}: wrong dimensions")
            continue
        if any(
            isinstance(value, bool)
            or not isinstance(value, (int, float))
            or not math.isfinite(value)
            for value in vector
        ):
            errors.append(f"text embedding row {index}: values must be finite")
        elif all(value == 0 for value in vector):
            errors.append(f"text embedding row {index}: vector is zero")
    errors.extend(
        f"missing text embedding for {text}"
        for text in sorted(expected_texts - seen)
    )
    errors.extend(
        f"unknown text embedding for {text}"
        for text in sorted(seen - expected_texts)
    )
    return errors


def build_label_embedding_manifest(
    labels: list[dict[str, Any]],
    embedding_rows: list[dict[str, Any]],
    model_info: dict[str, Any],
    benchmark: dict[str, Any],
) -> dict[str, Any]:
    dimensions = model_info["embeddingDimensions"]
    errors = validate_text_embedding_rows(
        embedding_rows,
        {label["text"] for label in labels},
        dimensions,
    )
    if errors:
        raise ValueError("\n".join(errors))
    by_text = {row["text"]: row for row in embedding_rows}
    return {
        "schemaVersion": 1,
        "vectorSpaceVersion": LABEL_VECTOR_SPACE_VERSION,
        "assetCount": len(labels),
        "embeddingDimensions": dimensions,
        "model": model_info,
        "benchmark": benchmark,
        "records": [
            {
                "id": label["id"],
                "text": label["text"],
                "embedding": by_text[label["text"]]["embedding"],
            }
            for label in labels
        ],
    }


def _normalize_vectors(vectors: Any) -> list[list[float]]:
    rows = vectors.tolist() if hasattr(vectors, "tolist") else vectors
    normalized: list[list[float]] = []
    for row in rows:
        values = [float(value) for value in row]
        norm = math.sqrt(sum(value * value for value in values))
        if norm == 0 or not math.isfinite(norm):
            raise RuntimeError("text encoder produced an invalid vector")
        normalized.append([value / norm for value in values])
    return normalized


def _load_sentence_transformer(candidate: dict[str, Any]) -> Callable[[list[str]], list[list[float]]]:
    try:
        from sentence_transformers import SentenceTransformer  # type: ignore
    except ImportError as error:
        raise RuntimeError(
            "text embedding generation requires sentence-transformers"
        ) from error
    model = SentenceTransformer(
        candidate["_modelPath"],
        revision=candidate["revision"],
        trust_remote_code=candidate.get("trustRemoteCode", False),
    )
    prefix = candidate.get("prefix", "")

    def encode(texts: list[str]) -> list[list[float]]:
        inputs = [f"{prefix}{text}" for text in texts]
        return _normalize_vectors(
            model.encode(
                inputs,
                convert_to_numpy=True,
                normalize_embeddings=False,
                show_progress_bar=False,
            )
        )

    return encode


def _load_bge(candidate: dict[str, Any]) -> Callable[[list[str]], list[list[float]]]:
    try:
        from FlagEmbedding import BGEM3FlagModel  # type: ignore

        model = BGEM3FlagModel(candidate["_modelPath"], use_fp16=False)

        def encode(texts: list[str]) -> list[list[float]]:
            result = model.encode(texts, batch_size=8, max_length=8192)
            return _normalize_vectors(result["dense_vecs"])

        return encode
    except ImportError:
        return _load_sentence_transformer(candidate)


def load_text_encoder(model_key: str) -> tuple[Callable[[list[str]], list[list[float]]], dict[str, Any]]:
    try:
        from huggingface_hub import snapshot_download  # type: ignore
    except ImportError as error:
        raise RuntimeError(
            "text embedding generation requires huggingface-hub"
        ) from error

    candidate = dict(MODEL_CANDIDATES[model_key])
    candidate["_modelPath"] = snapshot_download(
        candidate["modelId"],
        revision=candidate["revision"],
    )
    if model_key == "multilingual-e5-large-instruct":
        candidate["prefix"] = (
            "Instruct: Represent this label for semantic clustering\nQuery: "
        )
    started = time.monotonic()
    encoder = _load_bge(candidate) if model_key == "bge-m3" else _load_sentence_transformer(candidate)
    candidate["loadSeconds"] = round(time.monotonic() - started, 3)
    candidate.pop("_modelPath", None)
    return encoder, candidate


def _cosine(left: list[float], right: list[float]) -> float:
    left_norm = math.sqrt(sum(value * value for value in left))
    right_norm = math.sqrt(sum(value * value for value in right))
    if left_norm == 0 or right_norm == 0:
        raise ValueError("cosine similarity requires non-zero vectors")
    return sum(a * b for a, b in zip(left, right, strict=True)) / (
        left_norm * right_norm
    )


def _label_id_text_set_hash(records: list[dict[str, Any]]) -> str:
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


def build_label_similarity_edges(
    embedding_manifest: dict[str, Any],
    source_manifest_sha256: str,
) -> dict[str, Any]:
    """Build the complete undirected cosine graph for one Label vector space."""
    if embedding_manifest.get("vectorSpaceVersion") != LABEL_VECTOR_SPACE_VERSION:
        raise ValueError("similarity edges require the selected label vector space")
    records = embedding_manifest.get("records")
    if not isinstance(records, list) or not records:
        raise ValueError("label embedding manifest must contain records")
    return build_similarity_edge_artifact(
        space="label",
        vector_space_version=LABEL_VECTOR_SPACE_VERSION,
        source_manifest_sha256=source_manifest_sha256,
        records=records,
    )


def benchmark_encoder(
    model_key: str,
    encoder: Callable[[list[str]], list[list[float]]],
    labels: list[dict[str, Any]],
) -> tuple[dict[str, Any], list[list[float]]]:
    texts = [label["text"] for label in labels]
    fixture_texts = sorted(
        {
            text
            for fixture in BENCHMARK_FIXTURES
            for text in (fixture["anchor"], fixture["positive"], fixture["negative"])
        }
    )
    all_texts = list(dict.fromkeys(texts + fixture_texts))
    started = time.monotonic()
    vectors = encoder(all_texts)
    elapsed = time.monotonic() - started
    dimensions = len(vectors[0])
    by_text = dict(zip(all_texts, vectors, strict=True))
    positive_scores = []
    negative_scores = []
    for fixture in BENCHMARK_FIXTURES:
        anchor = by_text[fixture["anchor"]]
        positive_scores.append(_cosine(anchor, by_text[fixture["positive"]]))
        negative_scores.append(_cosine(anchor, by_text[fixture["negative"]]))
    repeated = encoder([BENCHMARK_FIXTURES[0]["anchor"]])[0]
    repeat_delta = max(
        abs(left - right)
        for left, right in zip(repeated, by_text[BENCHMARK_FIXTURES[0]["anchor"]], strict=True)
    )
    margin = mean(positive_scores) - mean(negative_scores)
    passed = (
        dimensions > 0
        and min(positive_scores) >= 0.2
        and margin > 0
        and repeat_delta <= 1e-4
    )
    result = {
        "modelKey": model_key,
        "status": "passed" if passed else "failed-quality-gate",
        "embeddingDimensions": dimensions,
        "meanPositiveSimilarity": mean(positive_scores),
        "meanNegativeSimilarity": mean(negative_scores),
        "sameRelationMargin": margin,
        "repeatMaxAbsDelta": repeat_delta,
        "encodeSeconds": round(elapsed, 3),
        "fixtureCount": len(BENCHMARK_FIXTURES),
    }
    return result, vectors[: len(labels)]


def build_public_label_records(
    labels: list[dict[str, Any]],
    coordinates: dict[str, list[float]],
) -> list[dict[str, Any]]:
    output = []
    for label in labels:
        if label["id"] not in coordinates:
            raise ValueError(f"missing label coordinate: {label['text']}")
        output.append(
            {
                **label,
                "coordinates": [float(value) for value in coordinates[label["id"]]],
            }
        )
    return output


def choose_model(results: list[dict[str, Any]]) -> str:
    by_key = {result["modelKey"]: result for result in results}
    for model_key in MODEL_SELECTION_ORDER:
        if by_key.get(model_key, {}).get("status") == "passed":
            return model_key
    raise RuntimeError("no text embedding model passed the quality gate")


def with_label_translations(
    labels: list[dict[str, Any]], translations: dict[str, str],
) -> list[dict[str, Any]]:
    # Match the original indexed text, which also determines the stable label ID.
    texts = {label["text"] for label in labels}
    missing = texts - translations.keys()
    extra = translations.keys() - texts
    invalid = {
        text for text, value in translations.items()
        if not isinstance(value, str) or value != value.strip() or not re.search(r"[A-Za-z]", value)
    }
    if missing or extra or invalid:
        raise ValueError(
            "English label translations: "
            f"missing={sorted(missing)}, unknown={sorted(extra)}, invalid={sorted(invalid)}"
        )
    return [{**label, "textEn": translations[label["text"]]} for label in labels]


def publish_label_translations(root: Path) -> None:
    """Republish label metadata without changing embedding or projection artifacts."""
    label_path = root / PUBLIC_LABEL_PATH
    manifest_path = root / RUNTIME_MANIFEST_PATH
    manifest = read_json(manifest_path)
    artifact = manifest["artifacts"]["label"]
    if artifact["path"] != PUBLIC_LABEL_PATH.relative_to("site").as_posix():
        raise ValueError("unexpected label index path in runtime manifest")
    labels = with_label_translations(read_json(label_path), read_json(root / TRANSLATIONS_PATH))
    write_json(label_path, labels)
    artifact["sha256"] = _sha256_file(label_path)
    write_json(manifest_path, manifest)


def build_label_artifacts(root: Path) -> None:
    taxonomy = read_json(root / "data/beams-taxonomy.json")
    participants = read_json(root / "data/participant-media.json")
    video_records = read_json(root / "site/assets/data/video-index.v2.json")
    labels = build_label_records(taxonomy, participants, video_records)
    translated_labels = with_label_translations(labels, read_json(root / TRANSLATIONS_PATH))

    benchmark_results: list[dict[str, Any]] = []
    encoded_by_model: dict[str, list[list[float]]] = {}
    model_info_by_key: dict[str, dict[str, Any]] = {}
    for model_key in MODEL_SELECTION_ORDER:
        try:
            encoder, model_info = load_text_encoder(model_key)
            result, actual_vectors = benchmark_encoder(model_key, encoder, labels)
            benchmark_results.append({**model_info, **result})
            encoded_by_model[model_key] = actual_vectors
            model_info_by_key[model_key] = model_info
        except Exception as error:
            benchmark_results.append(
                {
                    **MODEL_CANDIDATES[model_key],
                    "modelKey": model_key,
                    "status": "unavailable",
                    "error": str(error),
                }
            )

    selected_key = choose_model(benchmark_results)
    selected_result = next(
        result for result in benchmark_results if result["modelKey"] == selected_key
    )
    selected_info = {
        **model_info_by_key[selected_key],
        "modelKey": selected_key,
        "embeddingDimensions": selected_result["embeddingDimensions"],
    }
    selected_rows = [
        {
            "id": label["id"],
            "text": label["text"],
            "embedding": vector,
        }
        for label, vector in zip(labels, encoded_by_model[selected_key], strict=True)
    ]
    coordinates, reducer = reduce_embeddings(
        [
            {"id": row["id"], "embedding": row["embedding"]}
            for row in selected_rows
        ]
    )
    public_labels = build_public_label_records(translated_labels, coordinates)
    benchmark_manifest = {
        "schemaVersion": 1,
        "labelCount": len(labels),
        "candidates": benchmark_results,
        "selectedModel": selected_key,
        "selectionRule": "first passing model in BGE-M3, GTE, E5 order",
        "qualityGate": {
            "minPositiveSimilarity": 0.2,
            "positiveMustOutrankNegative": True,
            "maxRepeatAbsDelta": 1e-4,
        },
    }
    embedding_manifest = build_label_embedding_manifest(
        labels,
        selected_rows,
        selected_info,
        benchmark_manifest,
    )
    embedding_manifest["reducer"] = reducer
    write_json(
        root / "data/manifests/text-embedding-benchmark.json",
        benchmark_manifest,
    )
    embedding_manifest_path = root / "data/manifests/label-embeddings-v1.json"
    write_json(embedding_manifest_path, embedding_manifest)
    write_json(
        root / "data/manifests/staging/label-similarity-edges-v1.json",
        build_label_similarity_edges(
            embedding_manifest,
            _sha256_file(embedding_manifest_path),
        ),
    )
    write_json(root / PUBLIC_LABEL_PATH, public_labels)
    write_json(
        root / RUNTIME_MANIFEST_PATH,
        build_runtime_index_manifest(root, benchmark_manifest),
    )
    print(
        f"Built label index with {len(public_labels)} labels using {selected_key}."
    )


def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--root", type=Path, default=ROOT)
    parser.add_argument("--publish-translations-only", action="store_true")
    args = parser.parse_args()
    root = args.root.resolve()
    if args.publish_translations_only:
        publish_label_translations(root)
    else:
        build_label_artifacts(root)


if __name__ == "__main__":
    main()
