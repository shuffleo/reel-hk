# ImagePlot EDA Stats (v1 still-frame)

Machine census and test tables. Cultural reading: `data/analysis/imageplot-findings.md`.

## Metadata
- Videos: 200 (AI=140, Human=60)
- Video–label rows: 319
- Extractor: `imageplot-behavioral-parity-2.2.v1`
- Feature CSV sha256: `c96bd4511d060fd252eb15e5945622fb98ec18bd89018bda799023dcd583c758`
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
| IP_AspRat | 140 | 60 | 0.5625 | 0.5664 | -0.717 | 1.848e-25 | True |
| IP_BrtStd | 140 | 60 | 0.2418 | 0.2102 | 0.544 | 4.335e-08 | True |
| IP_GryH01 | 140 | 60 | 0.0672 | 0.0297 | 0.535 | 5.328e-08 | True |
| IP_GryH00 | 140 | 60 | 0.0258 | 0.0101 | 0.442 | 1.416e-05 | True |
| IP_GryH15 | 140 | 60 | 0.0057 | 0.0006 | 0.437 | 1.416e-05 | True |
| IP_GryH08 | 140 | 60 | 0.0645 | 0.0875 | -0.380 | 0.000226 | True |
| IP_GryH09 | 140 | 60 | 0.0579 | 0.0755 | -0.383 | 0.000226 | True |
| IP_GryH07 | 140 | 60 | 0.0632 | 0.0930 | -0.374 | 0.0002754 | True |
| IP_HueMean | 140 | 60 | 48.8807 | 30.8548 | 0.361 | 0.0004111 | True |
| IP_SatH08 | 140 | 60 | 0.0280 | 0.0135 | 0.361 | 0.0004111 | True |
| IP_SatH06 | 140 | 60 | 0.0450 | 0.0273 | 0.353 | 0.000551 | True |
| IP_SatMed | 140 | 60 | 0.1795 | 0.1386 | 0.344 | 0.0007507 | True |

## AI vs Human (standardized to pooled BEAMS mix)
Direct standardization by primary `B_CatCode` using pooled category shares.

| feature | raw_mean_AI | raw_mean_Human | std_mean_AI | std_mean_Human | cliffs_δ | p_BH |
|---|---:|---:|---:|---:|---:|---:|
| IP_AspRat | 0.5625 | 0.6112 | 0.5625 | 0.6105 | -0.717 | 1.848e-25 |
| IP_BrtStd | 0.2420 | 0.2017 | 0.2421 | 0.2014 | 0.544 | 4.335e-08 |
| IP_GryH01 | 0.0868 | 0.0438 | 0.0861 | 0.0444 | 0.535 | 5.328e-08 |
| IP_GryH00 | 0.0552 | 0.0168 | 0.0551 | 0.0164 | 0.442 | 1.416e-05 |
| IP_GryH15 | 0.0242 | 0.0037 | 0.0242 | 0.0036 | 0.437 | 1.416e-05 |
| IP_GryH08 | 0.0655 | 0.1011 | 0.0654 | 0.1038 | -0.380 | 0.000226 |
| IP_GryH09 | 0.0603 | 0.0948 | 0.0603 | 0.0937 | -0.383 | 0.000226 |
| IP_GryH07 | 0.0650 | 0.0894 | 0.0650 | 0.0893 | -0.374 | 0.0002754 |
| IP_HueMean | 95.0515 | 48.1817 | 94.8305 | 47.9898 | 0.361 | 0.0004111 |
| IP_SatH08 | 0.0396 | 0.0195 | 0.0397 | 0.0197 | 0.361 | 0.0004111 |
| IP_SatH06 | 0.0526 | 0.0330 | 0.0522 | 0.0338 | 0.353 | 0.000551 |
| IP_SatMed | 0.2008 | 0.1477 | 0.2012 | 0.1473 | 0.344 | 0.0007507 |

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
- Strong raw features: IP_AspRat, IP_BrtStd, IP_GryH01, IP_GryH00, IP_GryH15, IP_GryH08, IP_GryH09, IP_GryH07, IP_HueMean, IP_SatH08, IP_SatH06, IP_SatMed, IP_GBL_Brt, IP_GryH06, IP_PctHor, IP_SatH09, IP_SatH07, IP_GBR_Brt, IP_GBL_Sat, IP_GTR_Sat, IP_PctVer, IP_GTC_Hue, IP_GBC_Hue, IP_SatH10, IP_SatH11, IP_GBC_Sat, IP_GMR_Sat, IP_GryH14, IP_SatH05, IP_GryH02, IP_HueEnt, IP_GryH10
- Legible candidates: IP_AspRat, IP_BrtStd, IP_SatMed, IP_HueEnt
- Checklist: `{"stable_axes": true, "audience_legible": true, "non_redundant": true, "namespace_safe": true, "maintenance_ok": true, "survives_standardization": true}`
- Rationale: Ship a curated Pixel view with offline coordinates.

## Figures
- `data/analysis/figures/source-counts.png`
- `data/analysis/figures/ai-human-cliffs-delta.png`
- `data/analysis/figures/brightness-vs-saturation.png`

## Follow-ups
- Temporal ImagePlot-style aggregates across video frames
- Additional AI pipelines before model-vs-model inference
- Revisit Pixel view if standardized, legible axes remain strong
