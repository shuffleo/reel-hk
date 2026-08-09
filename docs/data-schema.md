# JSON data model

All JSON is UTF-8, two-space indented, and validated before deployment.

## AI videos

`site/assets/data/ai-videos.json` is public runtime data. Each object contains:

- `id`: immutable lowercase alphanumeric asset ID
- `legacyId`: original numeric ID, preserving coordinate association
- `title`, `category`, `categoryCode`, `label`, `tags`
- `source`: `AI`
- `generatorPipeline`: `recraft-kling`
- `coordinates`: three precomputed latent-space coordinates
- `thumbnail`: Pages-relative, ID-based image path
- `r2Key`: versioned WebM object key
- `localSource`, `localWebm`: ignored local paths used by tooling
- `original`: original path, filename, and SHA-256

The public file intentionally contains local provenance paths. These disclose names, not file contents or credentials. Remove these fields from a future public build if disclosure becomes undesirable.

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

## Similarity edge artifacts

`site/assets/data/label-similarity-edges.v1.json` stores the complete pairwise
graph for the selected Label vector space, not the private embeddings. It
contains one canonical undirected pair per edge (`sourceId < targetId`),
normalized cosine similarity, the source embedding-manifest hash, the
label-ID/text-set hash, and a deterministic score distribution. The builder
writes a staging artifact first:

```bash
npm run build:label-edges
```

`site/assets/data/video-similarity-edges.v1.json` uses the same schema-neutral
builder for the `video-v2` embedding space:

```bash
npm run build:video-edges
```

The two artifacts must remain separate. Their edge versions, vector-space
versions, source hashes, and manifest keys (`labelEdges` / `videoEdges`) prevent
cosine scores from crossing between Video and Label spaces.

At runtime the sidebar threshold is a display filter. Each representation
initializes its threshold from its artifact's upper-tail distribution and
preserves its setting when switching modes; changing it does not recompute
similarity. The separate dim-strength control maps `0%` to no dimming and
`100%` to fully transparent unrelated nodes. Hovering either a Video thumbnail
or Label keeps qualifying neighbors bright, draws links between their live
scene positions, and restores all opacity when the highlight is cleared.

## BEAMS taxonomy and layout

`site/assets/data/beams-taxonomy.v1.json` is the public, hashed copy of the
five-group taxonomy needed by the runtime. It contains only the approved B/E/A/M/S
names and official label order; private source data remains under `data/`.

BEAMS is a Label-only layout. It assigns labels by `categoryCode` in canonical
B/E/A/M/S order, places at most three labels per row, and renders dimmed
Chinese/English group headers as scene sprites. Unknown category codes fail
validation rather than silently entering an unlabelled group.

## Runtime navigation and display controls

Tweakpane owns the sidebar and bottom-right navigation controls. Its generated
boolean filter bindings map back to the existing category/label/source arrays.
Display parameters include label size (`6–96px`), Grid gap (`4–96`), Grid items
per row, Scatter spread (`0.5–30x`), crosshair, per-space edge threshold,
dimming strength, numeric zoom, and pan step. Web Awesome owns the top toolbar,
welcome/detail/debug dialogs, and shared floating styling.

Grid assignment consumes selected `coordinates2d` records through a
deterministic recursive partition before applying collision-aware cell
measurements. `100%` zoom is the distance from the latest successful Fit; larger
percentages move closer and smaller percentages move farther away. Fit measures
the visible floating chrome and uses the uncovered viewport for camera distance
and target offset. Model, frame, embedding, and reducer settings are offline
artifact choices, not live sliders.

The optional crosshair is a dependency-free two-line overlay controlled by the
sidebar and persisted under `ui.crosshair`. The guided tour uses Driver.js for
overlay/popover/keyboard behavior and existing stable node IDs for scene focus;
Three.js camera movement and semantic lines remain project-owned.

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
