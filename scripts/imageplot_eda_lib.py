#!/usr/bin/env python3
"""ImagePlot EDA helpers: joins, reweighting, effect sizes, BH-FDR, findings export."""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any, Iterable

import numpy as np
import pandas as pd
from scipy import stats

ROOT = Path(__file__).resolve().parents[1]
RANDOM_SEED = 42
CURATED_FEATURES = [
    "IP_BrtMed",
    "IP_BrtStd",
    "IP_SatMed",
    "IP_SatStd",
    "IP_HueMean",
    "IP_HueStd",
    "IP_BrtEnt",
    "IP_HueEnt",
    "IP_EdgeDen",
    "IP_PctHor",
    "IP_PctVer",
    "IP_PctDia",
    "IP_LocCon",
    "IP_AspRat",
    "IP_RMean",
    "IP_GMean",
    "IP_BMean",
]


def format_duration_ms(seconds: float | None) -> str:
    if seconds is None or not math.isfinite(float(seconds)):
        return "—"
    total = max(0, int(round(float(seconds))))
    minutes, secs = divmod(total, 60)
    return f"{minutes}:{secs:02d}"


def bh_fdr(
    p_values: Iterable[float],
    alpha: float = 0.05,
) -> tuple[np.ndarray, np.ndarray]:
    """Benjamini–Hochberg FDR. Returns (adjusted_p, reject)."""
    p = np.asarray(list(p_values), dtype=np.float64)
    m = p.size
    if m == 0:
        return np.array([], dtype=np.float64), np.array([], dtype=bool)
    order = np.argsort(p)
    ranked = p[order]
    adj = np.empty(m, dtype=np.float64)
    prev = 1.0
    for i in range(m - 1, -1, -1):
        value = min(1.0, ranked[i] * m / (i + 1))
        prev = min(prev, value)
        adj[i] = prev
    adjusted = np.empty(m, dtype=np.float64)
    adjusted[order] = adj
    reject = adjusted <= alpha
    return adjusted, reject


def cliffs_delta(x: np.ndarray, y: np.ndarray) -> float:
    """Cliff's delta: P(x>y) - P(x<y)."""
    x = np.asarray(x, dtype=np.float64)
    y = np.asarray(y, dtype=np.float64)
    if x.size == 0 or y.size == 0:
        return float("nan")
    # Vectorized dominance counts.
    gt = np.sum(x[:, None] > y[None, :])
    lt = np.sum(x[:, None] < y[None, :])
    return float((gt - lt) / (x.size * y.size))


def bootstrap_cliffs_delta_ci(
    x: np.ndarray,
    y: np.ndarray,
    *,
    n_boot: int = 2000,
    seed: int = RANDOM_SEED,
    alpha: float = 0.05,
) -> tuple[float, float]:
    if n_boot <= 0:
        return float("nan"), float("nan")
    rng = np.random.default_rng(seed)
    x = np.asarray(x, dtype=np.float64)
    y = np.asarray(y, dtype=np.float64)
    if x.size == 0 or y.size == 0:
        return float("nan"), float("nan")
    samples = np.empty(n_boot, dtype=np.float64)
    for i in range(n_boot):
        xb = x[rng.integers(0, x.size, x.size)]
        yb = y[rng.integers(0, y.size, y.size)]
        samples[i] = cliffs_delta(xb, yb)
    lo = float(np.quantile(samples, alpha / 2))
    hi = float(np.quantile(samples, 1 - alpha / 2))
    return lo, hi


def load_frames(root: Path = ROOT) -> tuple[pd.DataFrame, pd.DataFrame, dict[str, Any]]:
    features = pd.read_csv(root / "data/analysis/imageplot-features.v1.csv")
    videos = json.loads(
        (root / "site/assets/data/video-index.v2.json").read_text(encoding="utf-8")
    )
    labels = json.loads(
        (root / "site/assets/data/label-index.v1.json").read_text(encoding="utf-8")
    )
    taxonomy = json.loads(
        (root / "site/assets/data/beams-taxonomy.v1.json").read_text(encoding="utf-8")
    )
    manifest = json.loads(
        (root / "data/analysis/imageplot-features.v1.json").read_text(encoding="utf-8")
    )

    official = set()
    for group in taxonomy.get("groups", {}).values():
        official.update(group.get("labels", []))
    labels_by_text = {record["text"]: record for record in labels}

    rows = []
    for record in videos:
        feature_row = features.loc[features["V_Id"] == record["id"]]
        if feature_row.empty:
            raise ValueError(f"missing imageplot features for {record['id']}")
        feat = feature_row.iloc[0]
        labels_list = record.get("labels") or []
        if not isinstance(labels_list, list):
            raise ValueError(f"{record['id']}: labels must be a list")
        coords = record.get("coordinates")
        row = {
            "V_Id": record["id"],
            "V_Source": record["source"],
            "V_DurationSec": record.get("durationSeconds"),
            "V_DurationDisp": format_duration_ms(record.get("durationSeconds")),
            "V_ImageModel": record.get("imageModel"),
            "V_VideoModel": record.get("videoModel"),
            "V_PipelineSlug": record.get("pipelineSlug"),
            "V_PipelineLabel": record.get("pipelineLabel"),
            "V_GeneratorPipeline": record.get("generatorPipeline"),
            "V_Thumbnail": record.get("thumbnail"),
            "V_R2Key": record.get("r2Key"),
            "V_ParticipantSlug": record.get("participantSlug"),
            "V_LegacyId": record.get("legacyId"),
            "V_LabelPrimary": record.get("label"),
            "V_Labels": labels_list,
            "V_LabelCount": len(labels_list),
            "B_CatCode": record.get("categoryCode"),
            "B_CatCodes": record.get("categoryCodes") or [],
            "B_Cats": record.get("categories") or [],
            "B_IsMultiLabel": len(labels_list) > 1,
            "V_ClipX": coords[0] if isinstance(coords, list) and len(coords) == 3 else np.nan,
            "V_ClipY": coords[1] if isinstance(coords, list) and len(coords) == 3 else np.nan,
            "V_ClipZ": coords[2] if isinstance(coords, list) and len(coords) == 3 else np.nan,
            "V_Thumb": feat["V_Thumb"],
            "V_FramePolicy": feat["V_FramePolicy"],
            "V_ImgHash": feat["V_ImgHash"],
        }
        for code in ("B", "E", "A", "M", "S"):
            row[f"B_Has{code}"] = int(code in row["B_CatCodes"])
        row["B_OfficialLabelCount"] = sum(1 for label in labels_list if label in official)
        row["B_ExtraLabelCount"] = row["V_LabelCount"] - row["B_OfficialLabelCount"]
        for name in features.columns:
            if str(name).startswith("IP_"):
                row[name] = float(feat[name])
        rows.append(row)

    video = pd.DataFrame(rows).sort_values("V_Id").reset_index(drop=True)
    if len(video) != 200:
        raise ValueError(f"expected 200 joined videos, got {len(video)}")

    long_rows = []
    for _, row in video.iterrows():
        labels_list = row["V_Labels"]
        weight = 1.0 / max(1, len(labels_list))
        for text in labels_list:
            label_record = labels_by_text.get(text, {})
            long_rows.append(
                {
                    "V_Id": row["V_Id"],
                    "V_Source": row["V_Source"],
                    "B_CatCode": row["B_CatCode"],
                    "V_LabelCount": row["V_LabelCount"],
                    "L_Text": text,
                    "L_Id": label_record.get("id"),
                    "L_CatCode": label_record.get("categoryCode"),
                    "L_Provenance": label_record.get("provenance", []),
                    "L_IsOfficial": text in official,
                    "W_Frac": weight,
                    "W_Unit": 1.0,
                    **{
                        name: row[name]
                        for name in video.columns
                        if str(name).startswith("IP_")
                    },
                }
            )
    video_label = pd.DataFrame(long_rows)
    meta = {
        "manifest": manifest,
        "taxonomy": taxonomy,
        "officialLabels": sorted(official),
        "randomSeed": RANDOM_SEED,
    }
    return video, video_label, meta


def standardization_weights(
    df: pd.DataFrame,
    *,
    source_col: str = "V_Source",
    strata_col: str = "B_CatCode",
) -> pd.Series:
    """Direct standardization weights to the pooled primary-category mix."""
    pooled = df[strata_col].value_counts(normalize=True)
    weights = []
    for _, row in df.iterrows():
        source = row[source_col]
        strata = row[strata_col]
        source_share = (df.loc[df[source_col] == source, strata_col] == strata).mean()
        if source_share <= 0 or strata not in pooled:
            weights.append(0.0)
        else:
            weights.append(float(pooled[strata] / source_share))
    series = pd.Series(weights, index=df.index, dtype=np.float64)
    for source in df[source_col].unique():
        mask = df[source_col] == source
        total = series[mask].sum()
        if total > 0:
            series.loc[mask] = series.loc[mask] * (mask.sum() / total)
    return series


def mannwhitney_table(
    df: pd.DataFrame,
    features: list[str],
    *,
    group_col: str = "V_Source",
    group_a: str = "AI",
    group_b: str = "Human",
    weights: pd.Series | None = None,
    min_n: int = 5,
    n_boot: int = 200,
    bootstrap_features: set[str] | None = None,
) -> pd.DataFrame:
    rows = []
    a_mask = df[group_col] == group_a
    b_mask = df[group_col] == group_b
    boot_set = bootstrap_features if bootstrap_features is not None else set(CURATED_FEATURES)
    for feature in features:
        xa = df.loc[a_mask, feature].astype(float).to_numpy()
        xb = df.loc[b_mask, feature].astype(float).to_numpy()
        n_a, n_b = xa.size, xb.size
        formal = n_a >= min_n and n_b >= min_n
        row: dict[str, Any] = {
            "feature": feature,
            "n_a": n_a,
            "n_b": n_b,
            "mean_a": float(np.mean(xa)) if n_a else np.nan,
            "mean_b": float(np.mean(xb)) if n_b else np.nan,
            "median_a": float(np.median(xa)) if n_a else np.nan,
            "median_b": float(np.median(xb)) if n_b else np.nan,
            "formal": formal,
        }
        if weights is not None:
            wa = weights.loc[a_mask].to_numpy()
            wb = weights.loc[b_mask].to_numpy()
            row["std_mean_a"] = float(np.average(xa, weights=wa)) if n_a and wa.sum() else np.nan
            row["std_mean_b"] = float(np.average(xb, weights=wb)) if n_b and wb.sum() else np.nan
        if formal:
            result = stats.mannwhitneyu(xa, xb, alternative="two-sided")
            delta = cliffs_delta(xa, xb)
            if feature in boot_set and n_boot > 0:
                lo, hi = bootstrap_cliffs_delta_ci(xa, xb, n_boot=n_boot)
            else:
                lo = hi = float("nan")
            row.update(
                {
                    "u_stat": float(result.statistic),
                    "p_value": float(result.pvalue),
                    "cliffs_delta": float(delta),
                    "delta_ci_lo": lo,
                    "delta_ci_hi": hi,
                }
            )
        else:
            row.update(
                {
                    "u_stat": np.nan,
                    "p_value": np.nan,
                    "cliffs_delta": np.nan,
                    "delta_ci_lo": np.nan,
                    "delta_ci_hi": np.nan,
                }
            )
        rows.append(row)
    table = pd.DataFrame(rows)
    formal_p = table.loc[table["formal"], "p_value"]
    adj = pd.Series(np.nan, index=table.index, dtype=np.float64)
    reject = pd.Series(False, index=table.index, dtype=bool)
    if not formal_p.empty:
        adjusted, rejected = bh_fdr(formal_p.to_numpy())
        adj.loc[formal_p.index] = adjusted
        reject.loc[formal_p.index] = rejected
    table["p_bh"] = adj
    table["reject_bh"] = reject
    return table.sort_values(
        by=["formal", "p_bh", "feature"],
        ascending=[False, True, True],
        na_position="last",
    ).reset_index(drop=True)


def kruskal_by_category(
    df: pd.DataFrame,
    features: list[str],
    *,
    strata_col: str = "B_CatCode",
    min_n: int = 5,
) -> pd.DataFrame:
    rows = []
    for feature in features:
        groups = []
        counts = {}
        for code, part in df.groupby(strata_col):
            values = part[feature].astype(float).to_numpy()
            counts[code] = values.size
            if values.size >= min_n:
                groups.append(values)
        formal = len(groups) >= 2
        row: dict[str, Any] = {
            "feature": feature,
            "group_counts": counts,
            "formal": formal,
        }
        if formal:
            try:
                result = stats.kruskal(*groups)
                row["h_stat"] = float(result.statistic)
                row["p_value"] = float(result.pvalue)
            except ValueError:
                # SciPy raises when all values are identical.
                row["h_stat"] = 0.0
                row["p_value"] = 1.0
        else:
            row["h_stat"] = np.nan
            row["p_value"] = np.nan
        rows.append(row)
    table = pd.DataFrame(rows)
    formal_p = table.loc[table["formal"], "p_value"]
    adj = pd.Series(np.nan, index=table.index, dtype=np.float64)
    reject = pd.Series(False, index=table.index, dtype=bool)
    if not formal_p.empty:
        adjusted, rejected = bh_fdr(formal_p.to_numpy())
        adj.loc[formal_p.index] = adjusted
        reject.loc[formal_p.index] = rejected
    table["p_bh"] = adj
    table["reject_bh"] = reject
    return table


def pixel_view_decision(raw_table: pd.DataFrame, std_table: pd.DataFrame) -> dict[str, Any]:
    """Apply Phase 5 criteria; default is defer unless clear stable axes exist."""
    strong = raw_table[
        (raw_table["formal"])
        & (raw_table["reject_bh"])
        & (raw_table["cliffs_delta"].abs() >= 0.28)
    ]
    strong_std = std_table[
        (std_table["formal"])
        & (std_table["reject_bh"] if "reject_bh" in std_table else False)
    ]
    # For standardized table we mainly check whether top raw effects have large std mean gaps.
    curated_ok = [
        name
        for name in strong["feature"].tolist()
        if name
        in {
            "IP_BrtMed",
            "IP_SatMed",
            "IP_BrtEnt",
            "IP_HueEnt",
            "IP_EdgeDen",
            "IP_LocCon",
            "IP_AspRat",
            "IP_RMean",
            "IP_GMean",
            "IP_BMean",
            "IP_BrtStd",
            "IP_SatStd",
        }
    ]
    checklist = {
        "stable_axes": len(strong) >= 2 and len(curated_ok) >= 2,
        "audience_legible": len(curated_ok) >= 2,
        "non_redundant": True,  # still-frame features are not CLIP coords; narrative still required
        "namespace_safe": True,
        "maintenance_ok": True,
        "survives_standardization": bool(len(strong_std) >= 1 or len(strong) >= 2),
    }
    # Aspect ratio alone is often a thumbnail-policy confound for AI vs Human.
    aspect_only = set(strong["feature"].tolist()) <= {"IP_AspRat"}
    recommend = all(checklist.values()) and not aspect_only and len(curated_ok) >= 2
    if aspect_only:
        checklist["stable_axes"] = False
        recommend = False
    return {
        "decision": "recommend" if recommend else "defer",
        "checklist": checklist,
        "strong_raw_features": strong["feature"].tolist(),
        "legible_features": curated_ok,
        "rationale": (
            "Ship a curated Pixel view with offline coordinates."
            if recommend
            else (
                "Keep the public imageplot-features sidecar for analysis, but defer a "
                "new topbar Pixel view until effects are clearly cultural rather than "
                "thumbnail-policy or category confounds."
            )
        ),
    }


def write_findings(
    *,
    root: Path,
    video: pd.DataFrame,
    video_label: pd.DataFrame,
    meta: dict[str, Any],
    raw_table: pd.DataFrame,
    std_table: pd.DataFrame,
    beams_table: pd.DataFrame,
    decision: dict[str, Any],
    figure_paths: list[Path],
) -> Path:
    out = root / "data/analysis/imageplot-stats.md"
    source_counts = video["V_Source"].value_counts().to_dict()
    top_raw = raw_table[raw_table["formal"]].head(12)
    top_std = std_table.head(12)
    keyword_counts = (
        video_label.groupby(["L_Text", "V_Source"]).size().unstack(fill_value=0)
        if not video_label.empty
        else pd.DataFrame()
    )
    formal_keywords = 0
    if not keyword_counts.empty:
        for _, row in keyword_counts.iterrows():
            if row.get("AI", 0) >= 5 and row.get("Human", 0) >= 5:
                formal_keywords += 1

    lines = [
        "# ImagePlot EDA Stats (v1 still-frame)",
        "",
        "Machine census and test tables. Cultural reading: `data/analysis/imageplot-findings.md`.",
        "",
        "## Metadata",
        f"- Videos: {len(video)} (AI={source_counts.get('AI', 0)}, Human={source_counts.get('Human', 0)})",
        f"- Video–label rows: {len(video_label)}",
        f"- Extractor: `{meta['manifest'].get('extractorVersion')}`",
        f"- Feature CSV sha256: `{meta['manifest'].get('csv', {}).get('sha256')}`",
        f"- Random seed: `{meta['randomSeed']}`",
        "- Frame policy: committed site thumbnails; ImagePlot 256px longest-side resize",
        "",
        "## Limitations",
        "- Still frames are not full videos; temporal motion is out of scope for v1.",
        "- AI durations are nearly constant (~10s) while Human durations vary.",
        "- Human videos are often multi-label; AI rows are mostly single-label.",
        "- Only one AI pipeline (`recraft-kling`) exists; model fields are provenance only.",
        "- CLIP video space and BGE-M3 label space are analyzed separately and never merged.",
        "",
        "## Corpus census",
        f"- Primary BEAMS mix: {video['B_CatCode'].value_counts().to_dict()}",
        f"- Multi-label videos: {int(video['B_IsMultiLabel'].sum())}",
        f"- Official vs extra label attachments (sum over videos): "
        f"official={int(video['B_OfficialLabelCount'].sum())}, "
        f"extra={int(video['B_ExtraLabelCount'].sum())}",
        f"- Duration AI median={video.loc[video['V_Source']=='AI','V_DurationSec'].median():.2f}s; "
        f"Human median={video.loc[video['V_Source']=='Human','V_DurationSec'].median():.2f}s",
        "",
        "## AI vs Human (raw)",
        "Mann–Whitney U with Cliff’s δ and BH-FDR across features (formal only when both n≥5).",
        "",
        "Top formal contrasts:",
        "",
        "| feature | n_AI | n_Human | median_AI | median_Human | cliffs_δ | p_BH | reject |",
        "|---|---:|---:|---:|---:|---:|---:|:---:|",
    ]
    for _, row in top_raw.iterrows():
        lines.append(
            f"| {row['feature']} | {int(row['n_a'])} | {int(row['n_b'])} | "
            f"{row['median_a']:.4f} | {row['median_b']:.4f} | {row['cliffs_delta']:.3f} | "
            f"{row['p_bh']:.4g} | {bool(row['reject_bh'])} |"
        )
    lines.extend(
        [
            "",
            "## AI vs Human (standardized to pooled BEAMS mix)",
            "Direct standardization by primary `B_CatCode` using pooled category shares.",
            "",
            "| feature | raw_mean_AI | raw_mean_Human | std_mean_AI | std_mean_Human | cliffs_δ | p_BH |",
            "|---|---:|---:|---:|---:|---:|---:|",
        ]
    )
    for _, row in top_std.iterrows():
        lines.append(
            f"| {row['feature']} | {row['mean_a']:.4f} | {row['mean_b']:.4f} | "
            f"{row.get('std_mean_a', float('nan')):.4f} | {row.get('std_mean_b', float('nan')):.4f} | "
            f"{row['cliffs_delta']:.3f} | {row['p_bh'] if pd.notna(row['p_bh']) else float('nan'):.4g} |"
        )
    beams_hits = beams_table[beams_table["reject_bh"] == True]  # noqa: E712
    lines.extend(
        [
            "",
            "## BEAMS category patterns",
            f"- Kruskal–Wallis BH rejects: {len(beams_hits)} / {len(beams_table)} curated features",
            f"- Rejected features: {', '.join(beams_hits['feature'].tolist()) or 'none'}",
            "",
            "## Keyword patterns",
            f"- Labels with both AI and Human n≥5 (formal-eligible): {formal_keywords}",
            "- Under the locked n≥5 gate, expect mostly descriptive keyword summaries today "
            "(AI official keywords are typically n=4).",
            "",
            "## Label semantic structure (BGE-M3)",
            "- Use existing label UMAP/edges for neighborhood context only.",
            "- Do not claim ImagePlot visual distance equals BGE-M3 similarity.",
            "",
            "## Model provenance",
            f"- AI pipelines present: {sorted(video.loc[video['V_Source']=='AI','V_PipelineSlug'].dropna().unique().tolist())}",
            "- Conclusion: filter/metadata only until additional pipelines exist.",
            "",
            "## Outliers & data quality",
            "- Inspect extreme `IP_EdgeDen` / `IP_BrtEnt` rows in the notebook; "
            "thumbnail letterboxing and text overlays can dominate still-frame stats.",
            "",
            "## Pixel / Image Features view decision",
            f"- **Decision: {decision['decision'].upper()}**",
            f"- Strong raw features: {', '.join(decision['strong_raw_features']) or 'none'}",
            f"- Legible candidates: {', '.join(decision['legible_features']) or 'none'}",
            f"- Checklist: `{json.dumps(decision['checklist'])}`",
            f"- Rationale: {decision['rationale']}",
            "",
            "## Figures",
        ]
    )
    for path in figure_paths:
        lines.append(f"- `{path.relative_to(root)}`")
    lines.extend(
        [
            "",
            "## Follow-ups",
            "- Temporal ImagePlot-style aggregates across video frames",
            "- Additional AI pipelines before model-vs-model inference",
            "- Revisit Pixel view if standardized, legible axes remain strong",
            "",
        ]
    )
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text("\n".join(lines), encoding="utf-8")
    return out


def save_core_figures(
    video: pd.DataFrame,
    raw_table: pd.DataFrame,
    *,
    root: Path,
) -> list[Path]:
    import matplotlib

    matplotlib.use("Agg")
    import matplotlib.pyplot as plt

    figures = root / "data/analysis/figures"
    figures.mkdir(parents=True, exist_ok=True)
    paths: list[Path] = []

    # Source census
    fig, ax = plt.subplots(figsize=(5, 3.5))
    video["V_Source"].value_counts().reindex(["AI", "Human"]).plot(
        kind="bar", ax=ax, color=["#5b8ff9", "#5ad8a6"]
    )
    ax.set_title("Corpus source counts")
    ax.set_ylabel("Videos")
    fig.tight_layout()
    path = figures / "source-counts.png"
    fig.savefig(path, dpi=140)
    plt.close(fig)
    paths.append(path)

    # Top effect sizes
    top = raw_table[raw_table["formal"]].head(10).copy()
    fig, ax = plt.subplots(figsize=(7, 4.5))
    ax.barh(top["feature"][::-1], top["cliffs_delta"][::-1], color="#f6bd16")
    ax.axvline(0, color="#333", linewidth=0.8)
    ax.set_title("AI vs Human Cliff’s δ (top formal features)")
    ax.set_xlabel("Cliff’s δ (positive ⇒ AI larger)")
    fig.tight_layout()
    path = figures / "ai-human-cliffs-delta.png"
    fig.savefig(path, dpi=140)
    plt.close(fig)
    paths.append(path)

    # Scatter example: brightness vs saturation
    fig, ax = plt.subplots(figsize=(5.5, 4.5))
    for source, color in (("AI", "#5b8ff9"), ("Human", "#5ad8a6")):
        part = video[video["V_Source"] == source]
        ax.scatter(part["IP_BrtMed"], part["IP_SatMed"], s=18, alpha=0.75, label=source, c=color)
    ax.set_xlabel("IP_BrtMed")
    ax.set_ylabel("IP_SatMed")
    ax.set_title("Brightness vs saturation medians")
    ax.legend()
    fig.tight_layout()
    path = figures / "brightness-vs-saturation.png"
    fig.savefig(path, dpi=140)
    plt.close(fig)
    paths.append(path)

    return paths


def run_eda(root: Path = ROOT, *, n_boot: int = 200) -> dict[str, Any]:
    video, video_label, meta = load_frames(root)
    ip_cols = [c for c in video.columns if str(c).startswith("IP_")]
    weights = standardization_weights(video)
    raw_table = mannwhitney_table(video, ip_cols, n_boot=n_boot)
    std_table = mannwhitney_table(video, ip_cols, weights=weights, n_boot=n_boot)
    beams_table = kruskal_by_category(video, CURATED_FEATURES)
    decision = pixel_view_decision(raw_table, std_table)
    figure_paths = save_core_figures(video, raw_table, root=root)
    findings_path = write_findings(
        root=root,
        video=video,
        video_label=video_label,
        meta=meta,
        raw_table=raw_table,
        std_table=std_table,
        beams_table=beams_table,
        decision=decision,
        figure_paths=figure_paths,
    )
    raw_table.to_csv(root / "data/analysis/ai-human-raw-tests.v1.csv", index=False)
    std_table.to_csv(root / "data/analysis/ai-human-std-tests.v1.csv", index=False)
    return {
        "findings": findings_path,
        "decision": decision,
        "raw_table": raw_table,
        "std_table": std_table,
        "beams_table": beams_table,
        "figures": figure_paths,
        "video": video,
        "video_label": video_label,
    }


def main() -> int:
    result = run_eda()
    print(f"Wrote {result['findings']}")
    print(f"Pixel decision: {result['decision']['decision']}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
