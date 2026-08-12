# ImagePlot EDA Findings (v1 still-frame)

## Metadata
- Videos: 200 (AI=140, Human=60)
- Video–label rows: 319
- Extractor: `imageplot-behavioral-parity-2.2.v1`
- Feature CSV sha256: `652c8dd6a05fc853a3cc9a33974d1dc2e964cc767987b8bca6758d6c052f02ab`
- Random seed: `42`
- Frame policy: committed site thumbnails; ImagePlot 256px longest-side resize

## Limitations
- Still frames are not full videos; temporal motion is out of scope for v1.
- AI durations are nearly constant (~10s) while Human durations vary.
- Human videos are often multi-label; AI rows are mostly single-label.
- Only one AI pipeline (`recraft-kling`) exists; model fields are provenance only.
- CLIP video space and BGE-M3 label space are analyzed separately and never merged.

## Corpus census
- Primary BEAMS mix: {'E': 44, 'M': 43, 'S': 41, 'A': 37, 'B': 35}
- Multi-label videos: 50
- Official vs extra label attachments (sum over videos): official=226, extra=93
- Duration AI median=10.06s; Human median=13.68s

## AI vs Human (raw)
Mann–Whitney U with Cliff’s δ and BH-FDR across features (formal only when both n≥5).

Top formal contrasts:

| feature | n_AI | n_Human | median_AI | median_Human | cliffs_δ | p_BH | reject |
|---|---:|---:|---:|---:|---:|---:|:---:|
| IP_GryH01 | 140 | 60 | 0.0672 | 0.0265 | 0.566 | 1.82e-08 | True |
| IP_GryH15 | 140 | 60 | 0.0057 | 0.0005 | 0.452 | 9.365e-06 | True |
| IP_SatMed | 140 | 60 | 0.1795 | 0.1199 | 0.456 | 9.365e-06 | True |
| IP_SatH00 | 140 | 60 | 0.1594 | 0.2800 | -0.445 | 1.199e-05 | True |
| IP_HueMean | 140 | 60 | 48.8807 | 27.7690 | 0.435 | 1.724e-05 | True |
| IP_GBL_Sat | 140 | 60 | 0.2062 | 0.1429 | 0.409 | 4.103e-05 | True |
| IP_GTR_Sat | 140 | 60 | 0.2159 | 0.1419 | 0.412 | 4.103e-05 | True |
| IP_SatH06 | 140 | 60 | 0.0450 | 0.0254 | 0.412 | 4.103e-05 | True |
| IP_SatH08 | 140 | 60 | 0.0280 | 0.0131 | 0.409 | 4.103e-05 | True |
| IP_BrtEnt | 140 | 60 | 4.6199 | 4.4405 | 0.396 | 6.371e-05 | True |
| IP_PctVer | 140 | 60 | 0.2480 | 0.3052 | -0.397 | 6.371e-05 | True |
| IP_GBC_Sat | 140 | 60 | 0.2053 | 0.1264 | 0.392 | 7.29e-05 | True |

## AI vs Human (standardized to pooled BEAMS mix)
Direct standardization by primary `B_CatCode` using pooled category shares.

| feature | raw_mean_AI | raw_mean_Human | std_mean_AI | std_mean_Human | cliffs_δ | p_BH |
|---|---:|---:|---:|---:|---:|---:|
| IP_GryH01 | 0.0868 | 0.0418 | 0.0861 | 0.0424 | 0.566 | 1.82e-08 |
| IP_GryH15 | 0.0242 | 0.0034 | 0.0242 | 0.0033 | 0.452 | 9.365e-06 |
| IP_SatMed | 0.2008 | 0.1343 | 0.2012 | 0.1343 | 0.456 | 9.365e-06 |
| IP_SatH00 | 0.1724 | 0.3057 | 0.1727 | 0.3091 | -0.445 | 1.199e-05 |
| IP_HueMean | 95.0515 | 46.8196 | 94.8305 | 46.6812 | 0.435 | 1.724e-05 |
| IP_GBL_Sat | 0.2443 | 0.1505 | 0.2444 | 0.1489 | 0.409 | 4.103e-05 |
| IP_GTR_Sat | 0.2434 | 0.1600 | 0.2439 | 0.1611 | 0.412 | 4.103e-05 |
| IP_SatH06 | 0.0526 | 0.0304 | 0.0522 | 0.0312 | 0.412 | 4.103e-05 |
| IP_SatH08 | 0.0396 | 0.0180 | 0.0397 | 0.0182 | 0.409 | 4.103e-05 |
| IP_BrtEnt | 4.5558 | 4.4163 | 4.5551 | 4.4150 | 0.396 | 6.371e-05 |
| IP_PctVer | 0.2627 | 0.3184 | 0.2628 | 0.3156 | -0.397 | 6.371e-05 |
| IP_GBC_Sat | 0.2309 | 0.1620 | 0.2301 | 0.1589 | 0.392 | 7.29e-05 |

## BEAMS category patterns
- Kruskal–Wallis BH rejects: 0 / 17 curated features
- Rejected features: none

## Keyword patterns
- Labels with both AI and Human n≥5 (formal-eligible): 0
- Under the locked n≥5 gate, expect mostly descriptive keyword summaries today (AI official keywords are typically n=4).

## Label semantic structure (BGE-M3)
- Use existing label UMAP/edges for neighborhood context only.
- Do not claim ImagePlot visual distance equals BGE-M3 similarity.

## Model provenance
- AI pipelines present: ['recraft-kling']
- Conclusion: filter/metadata only until additional pipelines exist.

## Outliers & data quality
- Inspect extreme `IP_EdgeDen` / `IP_BrtEnt` rows in the notebook; thumbnail letterboxing and text overlays can dominate still-frame stats.

## Pixel / Image Features view decision
- **Decision: RECOMMEND**
- Strong raw features: IP_GryH01, IP_GryH15, IP_SatMed, IP_SatH00, IP_HueMean, IP_GBL_Sat, IP_GTR_Sat, IP_SatH06, IP_SatH08, IP_BrtEnt, IP_PctVer, IP_GBC_Sat, IP_PctHor, IP_SatH07, IP_SatH09, IP_GTC_Sat, IP_GryH02, IP_GBR_Sat, IP_SatH05, IP_SatH10, IP_SatH11, IP_GBC_Hue, IP_GryH14, IP_GryH08, IP_GBR_Hue, IP_GMR_Sat, IP_GTC_Brt, IP_GryH09, IP_GryH07
- Legible candidates: IP_SatMed, IP_BrtEnt
- Checklist: `{"stable_axes": true, "audience_legible": true, "non_redundant": true, "namespace_safe": true, "maintenance_ok": true, "survives_standardization": true}`
- Rationale: Ship a curated Pixel view with offline coordinates.
- **Status:** shipped as the first-class `Pixel Information` space using
  `video-pixel-v1` 2D/3D PCA coordinates and Pixel-feature cosine edges
  (separate from CLIP `video-v2`).

## Figures
- `data/analysis/figures/source-counts.png`
- `data/analysis/figures/ai-human-cliffs-delta.png`
- `data/analysis/figures/brightness-vs-saturation.png`

## Follow-ups
- Temporal ImagePlot-style aggregates across video frames
- Additional AI pipelines before model-vs-model inference
- Revisit Pixel view if standardized, legible axes remain strong
