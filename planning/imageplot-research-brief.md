# ImagePlot Research Brief (Phase 3)

Reconciled from isolated read-only reviews of ImagePlot 2.2 parity, data lineage, EDA design, and frontend focus-mode integration. This brief is the approved contract before feature implementation. Do not copy ImagePlot HTML/React/UI; the local ImagePlot 2.2 bundle has no visible license. Credit Lev Manovich / Cultural Analytics and ImagePlot as methodological inspiration only.

**Formula authority:** local `ImagePlot_2.2.html` (`preparePixelData`, `extractBasicFeatures`, `extractAllFeatures`, `ALL_FEATURE_NAMES`). The guide omits RGB means (3 of 77).

**Canonical count:** `6 + 27 + 2 + 5 + 16 + 16 + 1 + 1 + 3 = 77`.

---

## 1. Feature mapping (V1 still-frame parity)

### Preprocessing
- Resize longest side to ≤256; no upscale if already within 256×256; `scale = min(256/w, 256/h)`; `cw/ch = round(...)`.
- Color: HSL (not HSV); brightness = HSL **L**; saturation = HSL **S**; hue in degrees `[0,360)`.
- Population σ (`/n`), not sample σ.
- Export rounding: `round(value * 1e4) / 1e4`.
- Resampler: Pillow `Image.Resampling.BILINEAR` (document canvas drift).
- Inputs: committed site thumbnails only, deterministic `V_Id` / `id` order. Never `media/`.

### `IP_*` inventory (freeze this order)

| # | ImagePlot key | `IP_*` | Notes |
|---|---------------|--------|-------|
| 1–4 | brightness/saturation median & stdev | `IP_BrtMed`, `IP_BrtStd`, `IP_SatMed`, `IP_SatStd` | 0–1 |
| 5–6 | hue_median, hue_stdev | `IP_HueMean`, `IP_HueStd` | Circular mean despite “median” label; degrees |
| 7–33 | grid_{TL…BR}_{brightness,saturation,hue} | `IP_G{TL,TC,TR,ML,MC,MR,BL,BC,BR}_{Brt,Sat,Hue}` | floor cells; last row/col absorbs remainder |
| 34–35 | brightness_entropy, hue_entropy | `IP_BrtEnt`, `IP_HueEnt` | 32 bins [0,1]; 36 bins [0,360]; bits |
| 36–40 | edge_density, pct_*, dominant_angle | `IP_EdgeDen`, `IP_PctHor`, `IP_PctVer`, `IP_PctDia`, `IP_DomAng` | Sobel on L; mag>0.15; DomAng int 0–179 |
| 41–56 | gray_hist_00…15 | `IP_GryH00`…`IP_GryH15` | `min(15, floor(v*16))` |
| 57–72 | sat_hist_00…15 | `IP_SatH00`…`IP_SatH15` | same |
| 73 | local_contrast | `IP_LocCon` | mean \|ΔL\| right+below |
| 74 | aspect_ratio | `IP_AspRat` | **resized** `cw/ch` |
| 75–77 | red/green/blue_mean | `IP_RMean`, `IP_GMean`, `IP_BMean` | /255; omitted from guide |

### Quirks to document in the extractor manifest
- `hue_median` → circular mean → export as `IP_HueMean`.
- Guide missing RGB; still part of 77.
- Brightness is HSL L, not BT.601 luma.
- Aspect after resize.
- Do not use bundled Mondrian/van Gogh TSVs as oracles (legacy 0–255 ImageJ scales).

### Out of scope for V1
Temporal/video aggregates, optical flow, CLIP/BGE inside extractor, browser PCA, ImagePlot UI, “improved” formulas (true hue median, sample σ, HSV).

### Fixture expectations (synthetic)
Solid red/white/black, split black/white, resize policy `720×1280` → `144×256` (`IP_AspRat=0.5625`), determinism, missing-thumb hard fail, every repo thumb → 77 finite values.

---

## 2. Lineage checklist

### Immutable when adding ImagePlot artifacts
`id`, `legacyId`, `participantSlug`, `r2Key`, thumbnail paths, CLIP/BGE coordinates & embeddings, projection/edge endpoints & scores, `matchingVideoIds`, source counts (140 AI / 60 Human), artifact filenames (`video-index.v2.json`, `label-index.v1.json`).

### Allowed additive metadata (already shipped in Phase 2)
`durationSeconds`, AI `imageModel`/`videoModel`/`pipelineSlug`/`pipelineLabel`, `data/model-pipelines.json`.

### Phase 4 artifacts
1. `data/analysis/imageplot-features.v1.csv` — one row per video; join on `id`/`V_Id`; 77 `IP_*`.
2. `data/analysis/imageplot-features.v1.json` — private manifest (schema/extractor versions, input hashes, frame policy, units, feature names, counts).
3. `site/assets/data/imageplot-features.v1.json` — public compact sidecar: top-level manifest + `records[]` with **only** `id` + `IP_*`.

Do **not** register the sidecar in `index-manifest.json` until Phase 8.

### Join verification
- Thumbnail paths match `build_embedding_inputs` / public `thumbnail` under `site/`.
- ID set == video-index IDs (200).
- Pre/post: coordinates, projections, edges, embeddings, matchingVideoIds unchanged.
- Extraction must never open ignored `media/` originals.

### Analysis naming (notebooks/CSV only)
- `V_*` video/provenance, `B_*` BEAMS/label aggregates, `IP_*` ImagePlot features.
- Runtime JSON stays camelCase (`imageModel`, `durationSeconds`, …).

---

## 3. Notebook / EDA specification

**File:** `notebooks/imageplot_eda.ipynb`  
**Deps:** `scripts/requirements-analysis.txt` (pandas, SciPy, classic Jupyter, ipywidgets, Plotly, matplotlib; reuse numpy/scikit-learn/umap pins). Extraction must run without Jupyter.

### Frames
- Wide `df_video` (200): `V_*` + `B_*` + 77 `IP_*`.
- Long `df_vl` (~319): one row per unique video–label; `W_Frac=1/V_LabelCount` for descriptive aggregates; `W_Unit=1` for formal keyword tests.
- Label summary may join BGE-M3 UMAP/edges only — never merge with CLIP video space.

### Stats protocol
- Descriptive: `n≥1`. Formal: each group `n≥5`.
- AI vs Human raw + BEAMS primary-category direct standardization (pooled mix default).
- Mann–Whitney + Cliff’s δ + bootstrap CIs; Kruskal for ≥3 groups.
- Custom Benjamini–Hochberg FDR helper with unit tests; separate families for raw, standardized, BEAMS omnibus, within-category.
- Model fields: provenance/filter metadata only while a single AI pipeline exists.
- Expect zero formal per-keyword AI∩Human tests under current counts (AI taxonomy keywords n=4); still report descriptively.

### Interaction
Classic Jupyter + Plotly/ipywidgets; synchronized compare mode; **no animation**; seed 42.

### Outputs
`data/analysis/imageplot-findings.md` + `data/analysis/figures/`. Section 12 must recommend or defer Pixel view using the criteria below.

### Pixel / Image Features decision criteria
**Recommend** only if stable interpretable `IP_*` axes survive standardization, are audience-legible, non-redundant vs CLIP/BEAMS, namespace-safe, and maintenance cost is acceptable.  
**Defer** if effects are confounded, PCA-only, thumbnail artifacts, or single-pipeline “generator look” is uninteresting — keep the public sidecar for future work.

---

## 4. Focus-mode frontend integration (Phase 6 preview)

Replace canvas modal (`#video-overlay`) with same-space focus across Video/Label × `3d` / `2d-scatter` / `2d-grid` / `beams`.

### Behavior
- Hide unrelated nodes; show same-space related nodes + white edges.
- Neighbors: `edgesForThreshold(..., maxEdges=4)`, similarity DESC then id
  tie-break; four similarity-ordered related nodes in the focus right column
  (temporary Three.js positions only).
- Lock orbit/pan/zoom/nav while focused; snapshot exact camera on enter; restore on exit.
- Exit: tap center/background, Escape; filter changes exit then apply+fit; tour/representation clear focus.
- Transfer: tap related neighbor; keep original camera snapshot.
- Focused Video: muted autoplay + floating unmute; thumbnail fallback if blocked.
- Video HUD: `最油麻地的 {labels}`; categories; AI/Human; `pipelineLabel`; duration `m:ss`; darker edge-to-edge gradient. Label HUD unchanged.
- Pipeline filter + AI/Human source filter; Explore/nav collapsed for new users with remembered preference.
- Plain-language in-app explanations.

### Must not change
IDs, coordinates, edge endpoints/scores, matchingVideoIds, manifest lineage, mixing video/label edges.

---

## 5. Resolved disagreements

| Topic | Resolution |
|-------|------------|
| Guide vs code feature count | Code wins: include RGB means → 77. |
| Hue “median” | Export `IP_HueMean`; map source key `hue_median`. |
| When to touch `index-manifest.json` | Phase 8, not Phase 4. |
| Keyword formal tests | Keep `n≥5` gate; do not relax for AI n=4. |
| Focus vs tour camera | Focus restores exact snapshot; tour keeps `fitFocus`. |
| Resampling vs browser | BILINEAR + document drift; synthetic solids for exact tests. |

---

## 6. Implementation order after this brief

1. Phase 4 — extractor + CSV/manifest/public sidecar + fixture tests.  
2. Phase 5 — analysis requirements, EDA helpers, notebook, findings, Pixel recommend/defer.  
3. Phase 6 — focus mode + HUD + filters + collapsed panels.  
4. Phase 7 — Pixel view only if findings recommend it.  
5. Phase 8 — sidecar in index-manifest + full regression.  
6. Phase 9 — README/docs.
