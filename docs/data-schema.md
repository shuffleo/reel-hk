# JSON data model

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
- `data/manifests/conversion.json`: one record per asset with source hash,
  source/output paths, encoder settings, duration, status, and FFprobe output
- `data/manifests/delivery-summary.json`: current source-versus-WebM size
  comparison
- `data/manifests/`: old-to-new path, conversion, delivery, and validation
  evidence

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
space/edge namespace remains `video-pixel`.

Model registry: `data/model-pipelines.json`.

## Public BEAMS taxonomy

`site/assets/data/beams-taxonomy.v1.json` is the hashed public taxonomy used by
the Text-only BEAMS layout (category codes, Chinese/English names, and
canonical label lists). Runtime never reads private `data/beams-taxonomy.json`
directly.

## Neighborhood display controls

At runtime the sidebar threshold is a display filter. Its default is `0.80` for
Video, `0.61` for Label/Text, and `0.85` for Pixel-feature edges. It can be
lowered or raised live; it does not recompute embeddings. The separate
dim-strength control maps `0%` to no dimming and `100%` to fully transparent
unrelated nodes. Hovering a Video, Pixel, or Text node keeps qualifying visible
neighbors bright, draws links between their live scene positions, and dims
other visible nodes in the active representation. Canvas taps enter focus mode
(capped at four same-space neighbors, arranged left/right with similarity
labels and distance-coded connector segments). Related thumbnails remain
hoverable and play muted loops; the focused center remains the audio/unmute
target. Guided-tour focus uses the same edge artifacts with a separate
highlight context so clearing hover does not clear tour focus.

## Runtime navigation and display controls

Design settings are stored per canonical space/layout view. Thumbnail scale is
`0.5×–2.5×`; Video defaults are `1.00×` in 3D, `0.70×` in Grid, and `0.85×`
in Scatter; Pixel defaults are `1.00×`, `0.65×`, and `0.80×`. Text uses label
size `6–96px`, default `56px`. Grid gap is `4–96` (default `4`), BEAMS
inter-grid/within-grid gaps default to `12` / `2`, Grid items per row defaults
to Video/Pixel `15` and Text `10`, and Scatter spread defaults to `45×` with a
`0.5–60×` range. Threshold, dimming, crosshair preference, numeric zoom, and
pan step are display parameters and can change live. Grid assignment consumes
the active space's selected 2D records through a deterministic recursive
partition before applying collision-aware cell measurements. BEAMS assignment
follows taxonomy order inside each of five horizontal category grids (max three
labels per row). `100%` zoom is the distance from the latest successful Fit;
larger percentages move closer and smaller percentages move farther away. Fit
and layout changes reset that baseline, while resize preserves the current
percentage when possible. Model, frame, embedding, and reducer settings are
offline artifact choices, not live sliders.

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
