#!/usr/bin/env python3
"""CLIP / Pixel / BGE pattern summaries. Spaces stay separate; IDs join only."""

from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from scipy import stats
from sklearn.preprocessing import StandardScaler

try:
    from imageplot_eda_lib import ROOT, RANDOM_SEED, cliffs_delta, load_frames
except ModuleNotFoundError:
    from scripts.imageplot_eda_lib import ROOT, RANDOM_SEED, cliffs_delta, load_frames

# Must match scripts/build_pixel_projection.py CURATED_AXES (the public Pixel space).
PIXEL_CURATED_AXES = [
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
KNN_KS = (5, 10)


def l2_normalize(matrix: np.ndarray) -> np.ndarray:
    matrix = np.asarray(matrix, dtype=np.float64)
    if matrix.ndim != 2 or matrix.shape[0] == 0:
        raise ValueError("matrix must be a non-empty 2D array")
    norms = np.linalg.norm(matrix, axis=1, keepdims=True)
    if np.any(norms == 0):
        raise ValueError("cosine similarity requires non-zero vectors")
    return matrix / norms


def cosine_matrix(matrix: np.ndarray) -> np.ndarray:
    """Row-wise cosine similarities. Diagonal is 1."""
    normalized = l2_normalize(matrix)
    return normalized @ normalized.T


def upper_pair_mask(n: int) -> tuple[np.ndarray, np.ndarray]:
    return np.triu_indices(n, k=1)


def pair_summary(sim: np.ndarray, keep: np.ndarray) -> dict[str, float]:
    n = sim.shape[0]
    rows, cols = upper_pair_mask(n)
    selected = keep[rows, cols]
    values = sim[rows, cols][selected]
    if values.size == 0:
        return {"n_pairs": 0, "mean": float("nan")}
    return {"n_pairs": int(values.size), "mean": float(values.mean())}


def knn_indices(sim: np.ndarray, k: int) -> np.ndarray:
    if k < 1:
        raise ValueError("k must be >= 1")
    n = sim.shape[0]
    if k >= n:
        raise ValueError("k must be smaller than the number of items")
    masked = np.array(sim, copy=True)
    np.fill_diagonal(masked, -np.inf)
    top = np.argpartition(masked, -k, axis=1)[:, -k:]
    row = np.arange(n)[:, None]
    order = np.argsort(masked[row, top], axis=1)[:, ::-1]
    return np.take_along_axis(top, order, axis=1)


def knn_overlap(left: np.ndarray, right: np.ndarray) -> float:
    if left.shape != right.shape:
        raise ValueError("kNN index arrays must have the same shape")
    k = left.shape[1]
    scores = [
        len(set(left[i].tolist()) & set(right[i].tolist())) / k
        for i in range(left.shape[0])
    ]
    return float(np.mean(scores))


def knn_source_purity(neighbors: np.ndarray, sources: np.ndarray) -> np.ndarray:
    neighbor_sources = sources[neighbors]
    return (neighbor_sources == sources[:, None]).mean(axis=1)


def source_pair_keep(sources: np.ndarray, left: str, right: str) -> np.ndarray:
    if left == right:
        return (sources[:, None] == left) & (sources[None, :] == left)
    return (
        ((sources[:, None] == left) & (sources[None, :] == right))
        | ((sources[:, None] == right) & (sources[None, :] == left))
    )


def share_any_keep(membership: list[set[str]]) -> np.ndarray:
    n = len(membership)
    keep = np.zeros((n, n), dtype=bool)
    for i in range(n):
        left = membership[i]
        if not left:
            continue
        for j in range(i + 1, n):
            if left & membership[j]:
                keep[i, j] = True
                keep[j, i] = True
    return keep


def same_value_keep(values: np.ndarray) -> np.ndarray:
    return values[:, None] == values[None, :]


def load_embedding_matrix(
    path: Path,
    ordered_ids: list[str],
    *,
    id_field: str = "id",
) -> np.ndarray:
    payload = json.loads(path.read_text(encoding="utf-8"))
    records = payload.get("records")
    if not isinstance(records, list) or not records:
        raise ValueError(f"missing embedding records in {path}")
    by_id = {}
    for record in records:
        asset_id = record.get(id_field)
        embedding = record.get("embedding")
        if not isinstance(asset_id, str) or not isinstance(embedding, list):
            raise ValueError(f"invalid embedding record in {path}")
        by_id[asset_id] = np.asarray(embedding, dtype=np.float64)
    missing = [asset_id for asset_id in ordered_ids if asset_id not in by_id]
    if missing:
        raise ValueError(f"missing embeddings for {missing[:5]}")
    matrix = np.vstack([by_id[asset_id] for asset_id in ordered_ids])
    if not np.isfinite(matrix).all():
        raise ValueError(f"non-finite embeddings in {path}")
    return matrix


def pixel_matrix(video: pd.DataFrame) -> np.ndarray:
    missing = [name for name in PIXEL_CURATED_AXES if name not in video.columns]
    if missing:
        raise ValueError(f"missing Pixel axes: {missing}")
    raw = video[PIXEL_CURATED_AXES].to_numpy(dtype=np.float64)
    if not np.isfinite(raw).all():
        raise ValueError("non-finite Pixel features")
    return StandardScaler().fit_transform(raw)


def official_label_sets(
    video: pd.DataFrame,
    official: set[str],
) -> list[set[str]]:
    sets: list[set[str]] = []
    for labels in video["V_Labels"]:
        sets.append({text for text in labels if text in official})
    return sets


def mean_to_others(sim: np.ndarray, keep_row: np.ndarray) -> np.ndarray:
    """Per-item mean similarity to other items selected by keep_row (n x n)."""
    masked = np.where(keep_row, sim, np.nan)
    np.fill_diagonal(masked, np.nan)
    return np.nanmean(masked, axis=1)


def _row(
    *,
    family: str,
    contrast: str,
    n_pairs: int,
    mean: float,
    extra: dict[str, Any] | None = None,
) -> dict[str, Any]:
    payload = {
        "family": family,
        "contrast": contrast,
        "n_pairs": n_pairs,
        "mean_cosine": mean,
    }
    if extra:
        payload.update(extra)
    return payload


def clip_source_rows(sim: np.ndarray, sources: np.ndarray) -> list[dict[str, Any]]:
    rows = []
    for left, right, name in (
        ("AI", "AI", "AI-AI"),
        ("Human", "Human", "Human-Human"),
        ("AI", "Human", "AI-Human"),
    ):
        summary = pair_summary(sim, source_pair_keep(sources, left, right))
        rows.append(_row(family="source", contrast=name, **summary))
    return rows


def clip_keyword_rows(
    sim: np.ndarray,
    sources: np.ndarray,
    label_sets: list[set[str]],
) -> list[dict[str, Any]]:
    shared = share_any_keep(label_sets)
    none_shared = ~shared
    np.fill_diagonal(none_shared, False)
    rows = []
    for source in ("AI", "Human", "all"):
        if source == "all":
            source_keep = np.ones(sim.shape, dtype=bool)
        else:
            source_keep = source_pair_keep(sources, source, source)
        within = pair_summary(sim, shared & source_keep)
        across = pair_summary(sim, none_shared & source_keep)
        prefix = source
        rows.append(
            _row(
                family="keyword",
                contrast=f"{prefix}-within",
                **within,
                extra={"source": source},
            )
        )
        rows.append(
            _row(
                family="keyword",
                contrast=f"{prefix}-across",
                **across,
                extra={
                    "source": source,
                    "margin": (
                        within["mean"] - across["mean"]
                        if np.isfinite(within["mean"]) and np.isfinite(across["mean"])
                        else float("nan")
                    ),
                },
            )
        )
    return rows


def clip_same_keyword_ai_human_rows(
    sim: np.ndarray,
    video: pd.DataFrame,
    official: set[str],
) -> list[dict[str, Any]]:
    ids = video["V_Id"].tolist()
    index = {asset_id: i for i, asset_id in enumerate(ids)}
    rows = []
    for text in sorted(official):
        ai = video[
            (video["V_Source"] == "AI")
            & video["V_Labels"].map(lambda labels, needle=text: needle in labels)
        ]
        human = video[
            (video["V_Source"] == "Human")
            & video["V_Labels"].map(lambda labels, needle=text: needle in labels)
        ]
        n_ai = int(len(ai))
        n_human = int(len(human))
        values = []
        for ai_id in ai["V_Id"]:
            for human_id in human["V_Id"]:
                values.append(float(sim[index[ai_id], index[human_id]]))
        mean = float(np.mean(values)) if values else float("nan")
        rows.append(
            {
                "L_Text": text,
                "n_ai": n_ai,
                "n_human": n_human,
                "n_pairs": len(values),
                "mean_cosine": mean,
                "formal": n_ai >= 5 and n_human >= 5,
            }
        )
    return rows


def clip_beams_rows(sim: np.ndarray, sources: np.ndarray, categories: np.ndarray) -> list[dict[str, Any]]:
    same = same_value_keep(categories)
    np.fill_diagonal(same, False)
    different = ~same
    np.fill_diagonal(different, False)
    rows = []
    for source in ("AI", "Human", "all"):
        if source == "all":
            source_keep = np.ones(sim.shape, dtype=bool)
        else:
            source_keep = source_pair_keep(sources, source, source)
        within = pair_summary(sim, same & source_keep)
        across = pair_summary(sim, different & source_keep)
        rows.append(
            _row(family="beams", contrast=f"{source}-within", **within, extra={"source": source})
        )
        rows.append(
            _row(
                family="beams",
                contrast=f"{source}-across",
                **across,
                extra={
                    "source": source,
                    "margin": (
                        within["mean"] - across["mean"]
                        if np.isfinite(within["mean"]) and np.isfinite(across["mean"])
                        else float("nan")
                    ),
                },
            )
        )
    return rows


def homogeneity_test(sim: np.ndarray, sources: np.ndarray) -> dict[str, Any]:
    ai = sources == "AI"
    human = sources == "Human"
    ai_sim = sim[np.ix_(ai, ai)]
    human_sim = sim[np.ix_(human, human)]
    ai_keep = np.ones(ai_sim.shape, dtype=bool)
    human_keep = np.ones(human_sim.shape, dtype=bool)
    ai_means = mean_to_others(ai_sim, ai_keep)
    human_means = mean_to_others(human_sim, human_keep)
    if ai_means.size >= 5 and human_means.size >= 5:
        result = stats.mannwhitneyu(ai_means, human_means, alternative="two-sided")
        p_value = float(result.pvalue)
        delta = cliffs_delta(ai_means, human_means)
        formal = True
    else:
        p_value = float("nan")
        delta = float("nan")
        formal = False
    return {
        "n_ai": int(ai_means.size),
        "n_human": int(human_means.size),
        "mean_ai_to_ai": float(np.mean(ai_means)),
        "mean_human_to_human": float(np.mean(human_means)),
        "cliffs_delta": delta,
        "p_value": p_value,
        "formal": formal,
    }


def knn_purity_rows(sim: np.ndarray, sources: np.ndarray) -> list[dict[str, Any]]:
    rows = []
    for k in KNN_KS:
        neighbors = knn_indices(sim, k)
        purity = knn_source_purity(neighbors, sources)
        for source in ("AI", "Human"):
            part = purity[sources == source]
            rows.append(
                {
                    "k": k,
                    "source": source,
                    "n": int(part.size),
                    "mean_purity": float(part.mean()) if part.size else float("nan"),
                }
            )
        rows.append(
            {
                "k": k,
                "source": "all",
                "n": int(purity.size),
                "mean_purity": float(purity.mean()),
            }
        )
    return rows


def knn_overlap_rows(clip_sim: np.ndarray, pixel_sim: np.ndarray) -> list[dict[str, Any]]:
    rows = []
    for k in KNN_KS:
        overlap = knn_overlap(knn_indices(clip_sim, k), knn_indices(pixel_sim, k))
        rows.append({"k": k, "mean_overlap": overlap, "chance": k / (clip_sim.shape[0] - 1)})
    return rows


def label_beams_rows(
    sim: np.ndarray,
    categories: np.ndarray,
    official_mask: np.ndarray,
) -> list[dict[str, Any]]:
    rows = []
    for name, mask in (("all", np.ones(sim.shape[0], dtype=bool)), ("official", official_mask)):
        idx = np.where(mask)[0]
        if idx.size < 2:
            continue
        sub = sim[np.ix_(idx, idx)]
        cats = categories[idx]
        same = same_value_keep(cats)
        np.fill_diagonal(same, False)
        different = ~same
        np.fill_diagonal(different, False)
        within = pair_summary(sub, same)
        across = pair_summary(sub, different)
        rows.append(_row(family="label-beams", contrast=f"{name}-within", **within, extra={"subset": name}))
        rows.append(
            _row(
                family="label-beams",
                contrast=f"{name}-across",
                **across,
                extra={
                    "subset": name,
                    "margin": (
                        within["mean"] - across["mean"]
                        if np.isfinite(within["mean"]) and np.isfinite(across["mean"])
                        else float("nan")
                    ),
                },
            )
        )
    return rows


def extra_neighbor_rows(
    sim: np.ndarray,
    texts: list[str],
    categories: np.ndarray,
    official_mask: np.ndarray,
    provenance: list[list[str]],
) -> list[dict[str, Any]]:
    official_idx = np.where(official_mask)[0]
    rows = []
    for i, text in enumerate(texts):
        if official_mask[i]:
            continue
        if official_idx.size == 0:
            continue
        scores = sim[i, official_idx]
        best = int(np.argmax(scores))
        official_i = int(official_idx[best])
        rows.append(
            {
                "L_Text": text,
                "L_CatCode": categories[i],
                "L_Provenance": ",".join(provenance[i]),
                "nearest_official": texts[official_i],
                "nearest_official_cat": categories[official_i],
                "cosine": float(scores[best]),
                "same_category": bool(categories[i] == categories[official_i]),
            }
        )
    return rows


def cross_box_neighbor_count(sim: np.ndarray, categories: np.ndarray) -> int:
    neighbors = knn_indices(sim, 1).reshape(-1)
    return int(np.sum(categories != categories[neighbors]))


def run_patterns(root: Path = ROOT) -> dict[str, Any]:
    video, video_label, meta = load_frames(root)
    video = video.sort_values("V_Id").reset_index(drop=True)
    official = set(meta["officialLabels"])
    ordered_ids = video["V_Id"].tolist()
    sources = video["V_Source"].to_numpy()
    categories = video["B_CatCode"].to_numpy()
    label_sets = official_label_sets(video, official)

    clip_sim = cosine_matrix(
        load_embedding_matrix(
            root / "data/manifests/video-embeddings-v2.json",
            ordered_ids,
        )
    )
    pixel_sim = cosine_matrix(pixel_matrix(video))

    labels = json.loads((root / "site/assets/data/label-index.v1.json").read_text(encoding="utf-8"))
    labels_by_id = {record["id"]: record for record in labels}
    label_ids = [record["id"] for record in sorted(labels, key=lambda item: item["id"])]
    label_matrix = load_embedding_matrix(
        root / "data/manifests/label-embeddings-v1.json",
        label_ids,
    )
    label_sim = cosine_matrix(label_matrix)
    label_texts = [labels_by_id[label_id]["text"] for label_id in label_ids]
    label_cats = np.array([labels_by_id[label_id].get("categoryCode") or "" for label_id in label_ids])
    label_official = np.array([text in official for text in label_texts])
    label_prov = [
        list(labels_by_id[label_id].get("provenance") or []) for label_id in label_ids
    ]

    source_rows = clip_source_rows(clip_sim, sources)
    keyword_rows = clip_keyword_rows(clip_sim, sources, label_sets)
    keyword_ai_human = clip_same_keyword_ai_human_rows(clip_sim, video, official)
    beams_rows = clip_beams_rows(clip_sim, sources, categories)
    homogeneity = homogeneity_test(clip_sim, sources)
    purity_rows = knn_purity_rows(clip_sim, sources)
    overlap_rows = knn_overlap_rows(clip_sim, pixel_sim)
    label_beam_rows = label_beams_rows(label_sim, label_cats, label_official)
    extra_rows = extra_neighbor_rows(
        label_sim,
        label_texts,
        label_cats,
        label_official,
        label_prov,
    )

    out_dir = root / "data/analysis"
    out_dir.mkdir(parents=True, exist_ok=True)
    tables = {
        "clip-source-cosine.v1.csv": pd.DataFrame(source_rows),
        "clip-keyword-cosine.v1.csv": pd.DataFrame(keyword_rows),
        "clip-keyword-ai-human.v1.csv": pd.DataFrame(keyword_ai_human),
        "clip-beams-cosine.v1.csv": pd.DataFrame(beams_rows),
        "clip-knn-source-purity.v1.csv": pd.DataFrame(purity_rows),
        "clip-pixel-knn-overlap.v1.csv": pd.DataFrame(overlap_rows),
        "label-beams-cosine.v1.csv": pd.DataFrame(label_beam_rows),
        "label-extra-neighbors.v1.csv": pd.DataFrame(extra_rows),
    }
    paths = []
    for name, table in tables.items():
        path = out_dir / name
        table.to_csv(path, index=False)
        paths.append(path)

    duration = video.groupby("V_Source")["V_DurationSec"].agg(["median", "mean", "std", "min", "max"])
    extra_cross = int((~pd.DataFrame(extra_rows)["same_category"]).sum()) if extra_rows else 0
    source_lookup = {row["contrast"]: row for row in source_rows}
    beams_all = {row["contrast"]: row for row in beams_rows}
    keyword_all = {row["contrast"]: row for row in keyword_rows}
    overlap_lookup = {row["k"]: row for row in overlap_rows}
    purity_lookup = {(row["k"], row["source"]): row for row in purity_rows}
    label_beam_lookup = {row["contrast"]: row for row in label_beam_rows}

    summary = {
        "schemaVersion": 1,
        "randomSeed": RANDOM_SEED,
        "knnK": list(KNN_KS),
        "nVideo": int(len(video)),
        "nAI": int((sources == "AI").sum()),
        "nHuman": int((sources == "Human").sum()),
        "nMultiLabel": int(video["B_IsMultiLabel"].sum()),
        "officialAttachments": int(video["B_OfficialLabelCount"].sum()),
        "extraAttachments": int(video["B_ExtraLabelCount"].sum()),
        "nOfficialLabels": int(label_official.sum()),
        "nExtraLabels": int((~label_official).sum()),
        "duration": duration.round(4).to_dict(),
        "clip": {
            "sourceMean": {
                name: source_lookup[name]["mean_cosine"]
                for name in ("AI-AI", "Human-Human", "AI-Human")
            },
            "sourcePairs": {
                name: source_lookup[name]["n_pairs"]
                for name in ("AI-AI", "Human-Human", "AI-Human")
            },
            "homogeneity": homogeneity,
            "knnPurityAt10": {
                source: purity_lookup[(10, source)]["mean_purity"]
                for source in ("AI", "Human", "all")
            },
            "beams": {
                "allWithin": beams_all["all-within"]["mean_cosine"],
                "allAcross": beams_all["all-across"]["mean_cosine"],
                "allMargin": beams_all["all-across"].get("margin"),
                "AIMargin": beams_all["AI-across"].get("margin"),
                "HumanMargin": beams_all["Human-across"].get("margin"),
            },
            "keyword": {
                "allWithin": keyword_all["all-within"]["mean_cosine"],
                "allAcross": keyword_all["all-across"]["mean_cosine"],
                "allMargin": keyword_all["all-across"].get("margin"),
                "AIMargin": keyword_all["AI-across"].get("margin"),
                "HumanMargin": keyword_all["Human-across"].get("margin"),
            },
            "formalKeywordAIHuman": int(sum(1 for row in keyword_ai_human if row["formal"])),
        },
        "pixel": {
            "knnOverlapWithClip": {str(k): overlap_lookup[k] for k in KNN_KS},
        },
        "label": {
            "beamsAllMargin": label_beam_lookup.get("all-across", {}).get("margin"),
            "beamsOfficialMargin": label_beam_lookup.get("official-across", {}).get("margin"),
            "nExtra": len(extra_rows),
            "nExtraCrossCategoryNearest": extra_cross,
            "nCrossBoxNearestNeighbor": cross_box_neighbor_count(label_sim, label_cats),
        },
    }
    summary_path = out_dir / "embedding-patterns.v1.json"

    def _sanitize(value: Any) -> Any:
        if isinstance(value, dict):
            return {str(key): _sanitize(item) for key, item in value.items()}
        if isinstance(value, float) and not np.isfinite(value):
            return None
        if isinstance(value, (np.floating, np.integer)):
            number = float(value)
            return None if not np.isfinite(number) else number
        return value

    summary_path.write_text(
        json.dumps(_sanitize(summary), ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    paths.append(summary_path)
    return {"summary": summary, "paths": paths, "video": video, "video_label": video_label}


def main() -> int:
    result = run_patterns()
    print(f"Wrote {len(result['paths'])} embedding-pattern artifacts")
    clip = result["summary"]["clip"]
    print("CLIP source means", clip["sourceMean"])
    print("CLIP homogeneity", clip["homogeneity"])
    print("CLIP vs Pixel kNN overlap", result["summary"]["pixel"]["knnOverlapWithClip"])
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
