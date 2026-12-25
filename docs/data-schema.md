# Archive JSON data model

These formats describe the precomputed archive. Use the [Dataset Lab guide](dataset-lab.md#api-for-other-tools-and-agents) for uploaded files and saved collections.

All JSON is UTF-8, two-space indented, and validated before deployment.

## AI videos

`site/assets/data/ai-videos.json` is public runtime data. Each object contains:

- `id`: immutable lowercase alphanumeric asset ID
- `legacyId`: original numeric ID, preserving coordinate association
- `title`, `category`, `categoryCode`, `label`, `tags`
- `source`: `AI`
- `imageModel` / `videoModel`: stable slugs from `data/model-pipelines.json`
- `generatorPipeline`: legacy combined pipeline slug (kept for compatibility)
- `coordinates`: three precomputed latent-space coordinates
- `thumbnail`: Pages-relative, ID-based image path
- `r2Key`: versioned WebM object key
- `localSource`, `localWebm`: ignored local paths used by tooling
- `original`: original path, filename, and SHA-256

Public runtime projection lives in `video-index.v2.json`. Human-captured
records use categorical `source: Human` while preserving `participantSlug`
and archive paths for identity/provenance. Label records use categorical
`provenance` values `taxonomy` and/or `human`. Public AI runtime rows also
publish `pipelineSlug`, `pipelineLabel`, and `durationSeconds` (from the
conversion manifest). Human runtime rows publish `durationSeconds` and omit
model/pipeline fields.

The AI source archive intentionally contains local provenance paths. These
disclose names, not file contents or credentials. Remove these fields from a
future public build if disclosure becomes undesirable.

## Participant videos

`data/participant-media.json` stays in the private repository and is projected
into the public `video-index.v2.json` and `label-index.v1.json` artifacts. In
addition to identity and path fields, records contain:

- `participant`, `participantSlug`, `sequence`
- `tags`: normalized participant vocabulary
- `tagMappings`: one mapping object per tag
- `categoryHint`, `primaryLabel`: explicit source hints where available

Each mapping contains `rawTag`, `normalizedTag`, `beamsCategory`, `beamsLabel`,
`confidence`, and `reviewStatus`. Public builders use `beamsLabel` when it is
present (the approved `轉 tag` remap); otherwise they use `rawTag`. The raw
participant vocabulary remains private for provenance and audit.

## Taxonomy and audit

- `data/beams-taxonomy.json`: canonical BEAM(S) categories and 35 official labels
- `data/beams-tag-mappings.json`: asset-keyed approved mapping index
- `data/archive-label-translations.en.json`: English translations for all public
  tags (official and participant-added), keyed by their original indexed text
- `data/manifests/conversion.json`: one record per asset with source hash,
  source/output paths, encoder settings, duration, status, and FFprobe output
- `data/manifests/delivery-summary.json`: current source-versus-WebM size
  comparison
- `data/manifests/`: old-to-new path, conversion, delivery, and validation
  evidence

The label builder publishes the English value as `textEn` on each record in
`site/assets/data/label-index.v1.json`. The original `text` still determines the
label ID. To publish translation-only edits, run
`npm run build:label-index -- --publish-translations-only`. This updates the
label artifact and its runtime manifest hash without regenerating vectors,
projections, or edges.

## Vector spaces and projections

`data/manifests/video-embeddings-v2.json` and
`data/manifests/label-embeddings-v1.json` are the canonical, private embedding
manifests. Their `vectorSpaceVersion`, model/input metadata, dimensions, sorted
IDs, and actual source hashes define the lineage of every derived artifact.
Video uses the current CLIP image/frame pipeline; Label uses the selected
multilingual text model. These spaces must not be joined by cosine similarity.

Review-only 2D candidates are written under
`data/manifests/staging/projections/` by:

```bash
npm run benchmark:2d-projections
```

Each `projection-2d-v1` artifact contains exactly one finite two-coordinate
record per source ID, the source embedding-manifest SHA-256, vector-space
version, reducer, parameters, and neighborhood diagnostics. The active
`site/assets/data/projections/` files are created only by an explicit,
validated selection:

```bash
python3 scripts/publish_runtime_bundle.py \
  --video-method t-SNE \
  --label-method UMAP \
  --promote
```

The runtime manifest is closed over both selected projections. Missing,
unknown, duplicate, stale, or hash-mismatched coordinates fail validation
instead of falling back to an empty or partially joined scene. Both projections
are required for a served staged or promoted runtime; there is no axis-slice
fallback.

## Label similarity edges

`site/assets/data/label-similarity-edges.v1.json` stores the complete pairwise
graph for the selected Label vector space, not the private embeddings. It
contains one canonical undirected pair per edge (`sourceId < targetId`),
normalized cosine similarity, the source embedding-manifest hash, the
label-ID/text-set hash, and a deterministic score distribution. The builder
writes a staging artifact first:

```bash
npm run build:label-edges
```

## Video similarity edges

`site/assets/data/video-similarity-edges.v1.json` is the Video-space counterpart.
It uses `edgeVersion` `video-cosine-edges-v1`, `vectorSpaceVersion` `video-v2`,
and the Video embedding-manifest hash. Build it with:

```bash
npm run build:video-edges
```

Video, Pixel, and Text edge artifacts must never be mixed: each graph stays
inside its own vector space. Shared cosine construction lives in
`scripts/similarity_edges.py`.

## ImagePlot still-frame features and Pixel space

`scripts/imageplot_features.py` extracts 77 ImagePlot 2.2–parity still-frame
features from committed site thumbnails (never ignored `media/`). Outputs:

- `data/analysis/imageplot-features.v1.csv` / `.json` — analysis table + lineage
- `site/assets/data/imageplot-features.v1.json` — public compact sidecar
  (`id` + `IP_*` only)

`scripts/build_pixel_projection.py` builds the separate `video-pixel-v1`
namespace from curated `IP_*` axes:

- `site/assets/data/projections/video-pixel-2d-v1.json`
- `site/assets/data/projections/video-pixel-3d-v1.json`
- `site/assets/data/video-pixel-similarity-edges.v1.json`

Pixel coordinates and edges must never be joined by cosine to CLIP `video-v2`
or BGE-M3 `label-v1`. The 2D and 3D projections use the same standardized
ten-feature source vector and source-manifest hash; the browser does not run
PCA. Runtime attaches the projections to video records as
`coordinatesPixel2d` and `coordinatesPixel`, while the canonical runtime
space/edge namespace remains `video-pixel`. The Pixel **XY Axis** layout
min–maxes any two `IP_*` columns from this sidecar (defaults `IP_SatMed` ×
`IP_PctVer`); HUD copy still lists only five readable fields.

Model registry: `data/model-pipelines.json`.

## Thumbnail placeholders (blur-up)

`site/assets/data/thumbnail-placeholders.v1.json` is a hashed public sidecar
joined on video `id`. Rebuild with `npm run build:placeholders` after
committed thumbnails change. The helper copies RGB means from the public
ImagePlot sidecar; it does **not** re-run the 77-feature extractor.

Fields:

- `schemaVersion`: `1`
- `placeholderVersion`: `thumbnail-placeholders-v1`
- `size`: `8` (pixels on each edge of the JPEG)
- `assetCount`: `200`
- `records[]`: `id`, `jpegBase64` (8×8 JPEG), plus copied
  `IP_RMean` / `IP_GMean` / `IP_BMean` for join checks

Runtime lineage for first paint:

- **mesh color (tint)** comes from public ImagePlot
  `IP_RMean` / `IP_GMean` / `IP_BMean` (`imageplot-features.v1.json`), never
  from a second extractor and never `#555555`
- **blur map** comes from `jpegBase64` in this placeholder sidecar
- **full still** comes from `assets/images/thumbnails/…`

If the placeholder sidecar is missing at boot, meshes may fall back to mean
color only. Do not restore a gray tile.

Hashes live under `artifacts.thumbnailPlaceholders` in
`site/assets/data/index-manifest.json` (`path` + `sha256`). After thumbs
change: rerun the placeholder helper → update manifest hashes →
`npm run validate:committed`. Means can stay ImagePlot RGB if the thumbnail
files are unchanged.

Human first-frame stills are scaled with ffmpeg
`force_original_aspect_ratio=decrease` into a `256×455` box **without**
`pad=`. Landscape participant clips keep their native aspect in the JPEG
(**no black letterbox bands**). The explorer sizes the mesh from that still.
AI stills are native `720×1280` (plus one `720×1276`) and are not
padded.

The r18 import crops 47 participant thumbnails. ImagePlot, Pixel projections,
Pixel similarity edges, and placeholders describe the cropped stills. The
published CLIP `video-v2` embeddings, projections, and edges retain the
pre-crop input frames; the embedding manifest records their original hashes.
CLIP–Pixel overlap therefore compares the frozen CLIP space with the refreshed
Pixel space by video ID. BGE-M3 label data is unchanged.

When thumbnails change, rebuild ImagePlot first, then run
`python scripts/build_pixel_projection.py` to refresh Pixel coordinates, edges
and their runtime hashes. Regenerate the EDA and embedding-pattern tables,
review the findings, then run `npm run publish:pixel-analysis` and
`npm run build:placeholders` before validating the complete bundle.

## Pixel Information Analysis sidecar

`site/assets/data/pixel-analysis.v1.json` feeds the Pixel **Analysis** layout
(a layout of `video-pixel`, not a fifth space). Rebuild with
`npm run publish:pixel-analysis` after findings or ImagePlot CSV changes.

Fields:

- `schemaVersion`: `1`
- `analysisVersion`: `pixel-analysis-v1`
- `plot.package`: `@observablehq/plot`, `plot.version`: `0.6.17`
- `nVideo` / `nAI` / `nHuman`: `200` / `140` / `60`
- `sourceManifests`: paths to embedding-pattern and ImagePlot sidecars
- `cards`: twelve narrative objects (`id`, `order` 1–12, `title`, `finding`,
  `meaning`, plus chart payload). Cards follow
  `data/analysis/imageplot-findings.md` §§1–12.
- `points`: per-video `id` join with the `IP_*` values the charts plot

Hashes live under `artifacts.pixelAnalysis` in `index-manifest.json`. Charts
read this JSON and existing `IP_*`; they must not mix CLIP/BGE edges into
Pixel Analysis, copy ImagePlot UI, or add Vega-Lite / Chart.js / ECharts /
Plotly without a new decision. Runtime loads Plot from the pinned ESM
`https://cdn.jsdelivr.net/npm/@observablehq/plot@0.6.17/+esm`.

## Public BEAMS taxonomy

`site/assets/data/beams-taxonomy.v1.json` is the hashed public taxonomy used by
the BEAMS Keyword and Video layouts (category codes, Chinese/English names, and
canonical label lists). Runtime never reads private `data/beams-taxonomy.json`
directly.

## Neighborhood display controls

At runtime the sidebar threshold is a display filter. Its default is `0.80` for
Video, `0.61` for Label/Text/BEAMS, and `0.85` for Pixel-feature edges. It can
be lowered or raised live; it does not recompute embeddings. The separate
dim-strength control maps `0%` to no dimming and `100%` to fully transparent
unrelated nodes. Hovering a Video, Pixel, or Text node keeps qualifying visible
neighbors bright, draws links between their live scene positions, and dims
other visible nodes in the active representation. BEAMS Keyword layout does
**not** dim on label hover. BEAMS Video layout dims videos outside the hovered
keyword cell (no extra CLIP/BGE edges). Canvas taps enter focus mode (one
center plus at most three same-space neighbors, `FOCUS_MAX_NEIGHBORS = 3`).
The hero is about 80% of the usable band between the topbar and the HUD;
related tiles are about 20% of the same band, ranked under CLOSEST VIDEO or
CLOSEST LABEL (clamped into that band, above related, off the hero). Similarity number badges
stay on related tiles; connector ribbons are not drawn. Related thumbnails
remain hoverable and play muted loops; the focused center remains the
audio/unmute target. Guided-tour focus uses the same edge artifacts with a
separate highlight context so clearing hover does not clear tour focus.

## Runtime navigation and display controls

Design settings are stored per canonical space/layout view under
`ui.viewSettings.v5`. Thumbnail scale is `0.2×–2.5×`; Video and Pixel
default to `0.70×` in 3D and Grid and `0.60×` in Scatter. Pixel XY Axis defaults to
`0.35×` thumbs and `0.5×` scatter spread. Axis pair is `ui.pixelXyAxes`.
When UI Kit opens, it stores `floaters` in `ui.uiKitExperiment`, replacing any
previously saved demo lane. Focus HUD video-scope choice is `ui.videoScope`
(Waveform / RGB Parade / Vectorscope / Histogram; default waveform).
Text uses label size `6–96px`, default `24px` in 3D/Scatter and `32px` in
Grid. Grid gap is `4–96` (default `10` in the Video and Pixel grids, `4` in
the Label grid). BEAMS Keyword defaults are label `40`,
title `34`, inter-grid `16`, within-grid `4`; BEAMS Video defaults are thumb
`0.5×`, label `24`, title `32`, inter-grid `24`, within-grid `2`. Explorer grids
reflow with viewport dimensions up to the configured column caps (defaults:
Video `15`, Pixel `20`, Label `10`). Similarity scatter spread defaults to
`66×` for Video and Pixel and `16×` for Labels. Video and Pixel Similarity
have extra spacing at narrower viewport widths. Threshold, dimming, exclusive colorize mode (`ui.colorizeMode`),
crosshair preference, numeric zoom (max 1500%), and pan step are display
parameters and can change live. Grid assignment consumes the active space's
selected 2D records through a deterministic recursive partition before
applying collision-aware cell measurements. BEAMS assignment follows taxonomy
order inside each of five horizontal category grids (max three labels per
row), left-aligning titles and labels in the column. `100%` zoom is the
distance from the latest successful Fit; larger percentages move closer and
smaller percentages move farther away. Fit measures frozen layout extents
(`layoutFitHalf*`), not post-scale visual size, so repeat Fit is a no-op.
Layout changes reset that baseline, while resize preserves the current
percentage when possible. Model, frame, embedding, and reducer settings are
offline artifact choices, not live sliders. Pixel **Analysis** hides the
canvas and does not orbit, Fit, pan, or zoom.

Hovered objects expose stable `data-node-id`, `data-node-kind`, and
`data-space` attributes on the HUD. Stats.js is vendored under
`site/assets/vendor/` and mounted only while the Debug details are opened.

## Editing rules

1. Do not change or recycle an existing `id`.
2. Keep `legacyId` and coordinates paired for AI records.
3. Change an R2 key only when the encoded object changes.
4. Preserve original participant tags.
5. Keep inferred BEAM(S) mappings marked `review` until a curator approves
   them.
6. Keep public tag projection consistent between the Video and Label indexes.
7. Keep every projection and edge artifact tied to the exact source manifest
   hash from which it was built.
8. Run `npm test`, `npm run validate:committed`, and `npm run validate` after
   edits.
