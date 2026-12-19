> Historical reference for the original explorer. Start with the [repository README](../README.md) for the current production app.

# Réel 香港：油麻地 AI 遊

An exploratory artefact from the 20 July 2025 Réel 香港：油麻地 AI 遊 walking tour and workshop. It places 140 Recraft + Kling videos and 60 Human-captured participant videos in a joint Three.js image latent space using CLIP embeddings and t-SNE coordinates.

The site provides four explicit coordinate spaces: Video Embedding, Pixel Information, Text Embedding, and BEAMS. Their coordinates and cosine scores remain separate and are not cross-comparable. **Analysis** is a layout of Pixel Information, not a fifth space. **UI Kit** is a fifth space with a compact experiment topbar (Floaters is an empty `#121212` canvas; named lanes are isolated prototypes). Morph/Fade stress tests leave UI Kit and land on Video Embedding.

Still-frame Image Features analysis is inspired by Lev Manovich’s Cultural Analytics work and the ImagePlot still-image browser (v2.2). ImagePlot is a methodological reference only: its formulas were independently reimplemented for this repository’s committed thumbnails. ImagePlot itself is a still-image tool, not a video/text backend, and its UI was not copied.

## Current production entry

Use Node 22.12+ and Python 3.12. From the repository root run `npm ci`, `npm run build`, then `npm run preview`. The compiled app is served from `dist/`. Configure Cloudflare Pages with the build command `npm run build` and output directory `dist`. Do this before switching the live branch.

- [Release plan and checks](implementation.md)
- [Interface revision](revision.md)
- [Walking route worksheet](route-guide.md)
- [Investigation and findings](investigation.md)
- [Offline machine labels](analysis-runbook.md)

The Lenso shell in `app/` mounts the same Three scene, camera, data validators and layout driver as the original site. The current visitor UI uses Video embeddings, Colour data and Labels. BEAMS appears under Video. Pixel analysis, developer experiments and the old guided tour remain accessible through the original entry during migration. That entry is kept for comparison and regression testing.

## Original explorer experience

- Video Embedding, Pixel Information, Text Embedding, BEAMS, and UI Kit spaces
- 3D, 2D Grid, and 2D Scatter layouts for embedding spaces
- Pixel Information also has **XY Axis** (scatter of chosen ImagePlot `IP_*`
  features; defaults X=`IP_SatMed`, Y=`IP_PctVer`; thumbs are 20% of unit mesh
  size, packed so AABB overlap is at most 40%, with in-canvas axis lines and
  animated dropdown changes) and **Analysis**: a 12-card
  Observable Plot grid
  (pinned `@observablehq/plot@0.6.17`; see
  [Plot getting started](https://observablehq.com/plot/getting-started))
- UI Kit experiment bar: Floaters (empty), Infinite, Chrome, Voxels, Waves,
  Kinetic, Bloom, Sort, Figma. Last lane in `ui.uiKitExperiment`. The bar sits
  inside the Space topbar under an Experiment label. Named lanes (except
  Floaters) mount vendored Codrops / VFX-JS islands from
  `site/assets/experiments/` in an iframe. Infinite / Waves / Kinetic can Morph
  or Fade onto Video Embedding 3D or 2D Scatter.
- BEAMS Keyword and Video layouts (taxonomy grids; thumbs under keywords)
- Orbit and direct mouse navigation (disabled on Analysis)
- True separately reduced 2D Video, Pixel, and Text projections when selected
- Offline Pixel 2D/3D projections from still-frame ImagePlot-parity features (separate `video-pixel-v1` namespace)
- Projection-aware 2D grids with configurable items per row
- BEAMS: five horizontal keyword grids (B/E/A/M/S), three labels per row, left-aligned titles/labels, sidebar spacing controls
- BEAM(S), label, AI/Human source, and AI pipeline filters
- Exclusive Colorize Source (AI blue / Human yellow @ 60%) and Colorize Category overlays that fade on hover play
- Live label sizing, collision-free grid spacing, scatter spread, cosine-neighborhood threshold, and dim strength
- Numeric zoom up to 1500% (`minDistance = fitDistance / 15`) and screen-space pan steppers synchronized with Fit
- View pose: readonly copy chip (hover “Copy to clipboard”; click copies; “Copied” then dismisses)
- Same-space neighborhood links with configurable threshold and dimming
- Per-space/layout visual settings persisted under `ui.viewSettings.v3`
- Explore sidebar Filter and Design accordions with a sticky header
- Welcome stills-gate: the **0%** bar is visible before any download; buttons stay hidden until JSON + thumbnails + 8×8 placeholders load, then Free explore / Guided tour / UI Kit; WebMs prefetch in the background via a `fetch` pool (one hover `<video>`)
- Hover HUD stable IDs for guided-tour anchoring
- Focus mode: hero ≈ 80% of the topbar–HUD band, 1–3 related tiles ≈ 20% of the same band, CLOSEST VIDEO or CLOSEST LABEL header clamped into that band, similarity **badges** (no connector ribbons)
- Hovered/playing mesh draws on top (`renderOrder` + `depthTest = false`)
- Focused Video muted autoplay with an accessible topbar unmute control, plus
  muted looping previews for related-video hover and label matching-video HUD
  tiles
- Focus HUD video scopes (Waveform / RGB Parade / Vectorscope / Histogram) on
  the inner-page video HUD only; last scope in `ui.videoScope`
- Four simultaneous Stats.js charts and a scrollable Debug log retaining the
  latest 25 interaction/load entries
- Native HTML/CSS floating chrome (Explore/Navigation start collapsed for new users; sidebar includes Debug)
- Driver.js guided tour docked bottom-left with scene-driven focus across views
- On-demand WebM playback from Cloudflare R2
- Static delivery from Cloudflare Pages

## Architecture

```text
private GitHub repository
├── site/                         original engine and source archive
│   ├── index.html
│   └── assets/
│       ├── data/video-index.v2.json  public video runtime index
│       ├── data/label-index.v1.json  public text-label runtime index
│       ├── data/imageplot-features.v1.json  compact still-frame feature sidecar
│       ├── data/thumbnail-placeholders.v1.json  8×8 JPEG blur-ups (id join)
│       ├── data/pixel-analysis.v1.json      Pixel Analysis layout cards
│       ├── data/projections/        selected 2D/3D coordinates (CLIP/BGE + Pixel)
│       ├── data/label-similarity-edges.v1.json
│       ├── data/video-similarity-edges.v1.json
│       ├── data/video-pixel-similarity-edges.v1.json
│       ├── data/beams-taxonomy.v1.json
│       ├── images/thumbnails/
│       ├── css/
│       └── js/
├── data/                         private taxonomy/archive JSON + analysis outputs
├── notebooks/                    classic Jupyter ImagePlot EDA
├── scripts/                      import, validation, conversion, sync, analysis
├── tests/                        Python + Node test suite
├── planning/                     context, decisions, references
└── media/                        ignored local originals + WebMs
```

Cloudflare R2 stores only WebM delivery objects:

```text
ai/<asset-id><hash-prefix>.webm
participants/<participant>/<asset-id><hash-prefix>.webm
```

Folders represent provenance only. JSON stores identity, BEAM(S), tags, author, coordinates, paths, hashes, and review state.

Runtime libraries load from pinned CDN URLs (no bundler); `package.json` devDependencies pin the same versions for tests:

- **Three.js 0.187** + `OrbitControls` through the `index.html` import map. `assets/js/vendor-globals.js` republishes them as a mutable `window.THREE` for `main.js` and the Playwright probes. Color management is off and output is linear, matching the old r128 look (`scripts/check_three_parity_ui.mjs` guards this).
- **GSAP 3.15** drives every explorer tween via `assets/js/motion.js`: a paused timeline advanced by the render loop, with the `MOTION` duration/ease tokens unchanged. GSAP is free for commercial use under the [GSAP Standard License](https://gsap.com/standard-license/).
- Driver.js (welcome tour), Observable Plot (analysis charts), Stats.js (debug panel).

### 2D layout and interaction behavior

2D Scatter uses the separately selected two-coordinate projection for the active
Video, Pixel, or Text space. 2D Grid maps those same coordinates into a fixed grid
with a lightweight recursive partition, preserving projected neighborhoods as
far as the requested items-per-row value allows; variable-size thumbnails and
labels are then spaced collision-free. The Grid control changes the number of
items per row and relayouts immediately. Thumbnail and label controls are
screen-relative after Fit, so the same setting reads consistently across Video,
Pixel, Text, 3D, Grid, and Scatter. Size, gaps, spread, threshold, dimming,
and BEAMS spacing/title size are stored separately for each valid space/layout
view and can be changed from Design.

Video thumbnails are billboards and remain camera-facing during orbit, pan, and
zoom. Fit uses a median-based target for the dominant cluster while retaining
the full bounds needed to keep valid outliers visible. Canvas taps enter
**focus mode** (not a modal): the selected node is centered in the usable
band between the topbar and the HUD and enlarges to about **80% of that band**;
one to three same-space neighbors appear at **20% of the same band** in a ranked right
column under CLOSEST VIDEO or CLOSEST LABEL. Similarity number badges stay on
the related tiles; connector ribbons are not drawn. Unrelated nodes fade out,
navigation locks, and Escape / center / empty background restores the exact
pre-focus position, scale, and camera state. Filter changes exit focus before
applying and fitting.

Pixel Information uses offline PCA coordinates from ten curated still-frame
ImagePlot features (`video-pixel-v1`) and Pixel-feature cosine edges. It is
never presented as CLIP semantic similarity. The HUD shows five readable
features; the full 77-feature sidecar remains an analysis artifact. Mesh
**tint** uses public ImagePlot `IP_RMean` / `IP_GMean` / `IP_BMean`; the 8×8
**blur map** comes from `thumbnail-placeholders.v1.json`; the full still is
`assets/images/thumbnails/…`. Do not re-run the 77-feature extractor just to
tint meshes. Repeat Fit is a no-op (layout extents, not post-scale sizes).

Pixel **Analysis** is a layout of `video-pixel`, not a fifth space. It hides
the WebGL canvas and renders twelve narrative cards from
`pixel-analysis.v1.json` with Observable Plot 0.6.17. Rebuild that sidecar
with `npm run publish:pixel-analysis` after findings/CSV changes. Do not mix
CLIP/BGE edges into those charts; do not add Chart.js, ECharts, Plotly, or
Vega-Lite without a new decision.

BEAMS is its own space. Keyword lays out five category grids horizontally
(B → E → A → M → S), places every keyword for that category at most three per
row, left-aligns titles and labels, and fades Chinese/English taxonomy headers
in after the labels settle (the same fade runs on Video layout). Hovering a
Keyword label does **not** dim neighbors. Video layout stacks matching thumbs
under each keyword; hovering a keyword there dims videos outside that cell.
The Design sidebar controls title size, inter-grid gap, and within-grid gap
(`ui.viewSettings.v3` defaults: Keyword label 40 / title 34 / inter 16 /
within 4; Video thumb 0.5× / label 24 / title 32 / inter 24 / within 2).
Switching to Video Embedding or Text while BEAMS is active falls back to that
space’s default layout.

Neighborhood edges are loaded separately for Video, Pixel, and Text. Hover and the
guided tour can dim unrelated nodes and draw qualifying edges; tour focus and
pointer hover are independent highlight sources. Hover HUDs expose stable
`data-node-id`, `data-node-kind`, and `data-space` anchors. The welcome screen
offers Free explore or a Driver.js capability tour that switches
representation/layout, focus-zooms stable video/label IDs, and shows forced
neighborhoods. Stats.js and the timestamped 25-entry interaction/load log live
in collapsed Debug details so the bottom-left corner stays free for the tour
coach.

### Explorer contracts for later iterations

Do not “fix” these as bugs:

- Fit must never measure screen-scaled `fitHalf*` for the next Fit; Pixel 3D
  must not grow a second special Fit path if the shared path already holds.
- Zoom HTML `max` is a lie unless `minDistance` tracks
  `fitDistance / (maxZoom/100)` (1500% → `/ 15`).
- Hover z-order needs `depthTest = false` on transparent billboards;
  `renderOrder` alone is not enough.
- Video prefetch is HTTP cache (`fetch` pool), not N media elements; hover
  and focus keep one `<video>`.
- Colorize source vs category is exclusive; overlay is a mesh plane at 0.6,
  not a baked texture (`ui.colorizeMode`).
- BEAMS Keyword has **no** label-hover dim; group dim is Video-layout keyword
  hover only.
- Focus badges stay; ribbons stay gone; header copy is CLOSEST VIDEO vs
  CLOSEST LABEL.
- Analysis charts read published JSON + existing `IP_*` with **Observable
  Plot** 0.6.17 ([getting started](https://observablehq.com/plot/getting-started),
  [interactions](https://observablehq.com/plot/features/interactions)). Do not
  mix CLIP/BGE edges into Pixel Analysis; do not copy ImagePlot UI; do not add
  Vega-Lite / Chart.js / ECharts without a new decision.
- View settings key is `ui.viewSettings.v3`; do not silently reuse `v2`.
- Blur-up regenerate: thumbs change → `npm run build:placeholders` → manifest
  hashes → `validate:committed`. Means can stay ImagePlot RGB if thumbs are
  the same files.

Canonical size/distance numbers: [`planning/explorer-design-defaults.md`](../planning/explorer-design-defaults.md).
Artifact field names: [`docs/data-schema.md`](data-schema.md).

## BEAM(S)

| Code | Domain | Official keywords |
|---|---|---|
| B | 信念和價值觀 / Belief and Value | 同鄉、種族、祠堂、信仰、妖魔鬼怪、反面教材、校園 |
| E | 日常生活風格 / Everyday Lifestyle | 甜品、廢水、公園、泳池、檔口、花紋、吉祥物 |
| A | 藝術和創造 / Arts and Creation | 雕塑、壁畫、娛樂、手工藝、書法、屎橋、排練 |
| M | 記憶 / Memories | 殖民色彩、地標、老字號、生招牌、唐樓、褪色、路牌 |
| S | 主觀體驗概念 / Subjective exp. & ideas | 落場時間、前世今生、天空、時間觀、滴水、相聚、呼吸 |

Exact labels are approved automatically. Human archive records preserve the original vocabulary in `rawTag`; when a curator approves a remap in [`planning/beams-review.md`](../planning/beams-review.md), the public video and label indexes use `beamsLabel` instead. Unremapped tags retain their normalized text.

### Vocabulary note

Public categorical values use `source: AI|Human` and label `provenance: taxonomy|human`. The filenames `video-index.v2.json` and `label-index.v1.json` are unchanged because record shapes did not change. Identity fields such as `participantSlug` and `participants/...` archive paths remain for provenance.

## ImagePlot analysis

Still-frame features (77 ImagePlot-parity measurements) are extracted from committed site thumbnails only:

```bash
python3 scripts/imageplot_features.py
```

Artifacts:

- `data/analysis/imageplot-features.v1.csv` + `.json` — canonical analysis table/manifest (`V_*`, `IP_*`)
- `site/assets/data/imageplot-features.v1.json` — public compact sidecar (`id` + `IP_*`)
- `data/analysis/imageplot-stats.md` — machine census, Pixel tests, and Pixel-view decision
- `data/analysis/imageplot-findings.md` — Evidence › Finding › Meaning reading (Pixel, CLIP, BGE; spaces unmerged)
- `notebooks/imageplot_eda.ipynb` — classic Jupyter + Plotly compare mode (no animation)

Analysis dependencies (not required by the static site):

```bash
python3 -m pip install -r scripts/requirements-analysis.txt
PYTHONPATH=scripts python3 scripts/imageplot_eda_lib.py
PYTHONPATH=scripts python3 scripts/embedding_pattern_lib.py
```

Model provenance lives in `data/model-pipelines.json`. AI public records expose `imageModel` / `videoModel` / `pipelineSlug` / `pipelineLabel`; Human records omit model fields. Durations come from `data/manifests/conversion.json` as `durationSeconds`.

Pixel stills differ on saturation, grey-histogram tails, and vertical edges after BEAMS standardization; CLIP almost never mixes AI and Human neighborhoods; Pixel and CLIP kNN mostly disagree; BGE holds 51 walker-invented labels beside the 35 official keywords. Formal per-keyword AI∩Human tests remain unavailable under the `n≥5` gate; one AI pipeline only. Reading: [`data/analysis/imageplot-findings.md`](../data/analysis/imageplot-findings.md). Tables: [`data/analysis/imageplot-stats.md`](../data/analysis/imageplot-stats.md).

## Local development

Requirements:

- Python 3.10+
- Node.js 22+
- FFmpeg with `libvpx-vp9` and `libopus`

To inspect the original explorer separately, serve its static directory.

```bash
python3 -m http.server 8000 --directory site
```

Then open <http://127.0.0.1:8000>.

If port `8000` is already in use, stop the existing server with `Ctrl-C`, or
serve on another port:

```bash
python3 -m http.server 8001 --directory site
```

Then open <http://127.0.0.1:8001>. Keep that terminal open while previewing;
press `Ctrl-C` to stop the server. This static server serves the local site
only—video playback still requires internet access and a valid R2 base URL in
`site/assets/js/site-config.js`. Copy `.env.example` to `.env` for local
smoke-test configuration; it contains public URLs and deployment names only.

### Interface dependencies

The production interface uses Lenso 0.12.1, matching tokens and StyleX. GSAP runs the shared scene motion and landing choreography. React Motion handles panels, menu and route transitions. Tweakpane loads on demand.

- [Lucide Animated](https://lucide-animated.com/) distributes individual icons
  as source. `src/ui/icons/play.tsx` is the first installed icon and uses Motion.
  Add further icons from their registry items when the controls are designed.
- [Vercel AI SDK UI](https://ai-sdk.dev/docs/ai-sdk-ui/overview) is available via
  `@ai-sdk/react` and `ai`. A live assistant would need a server endpoint and
  a provider configured on the server. The explorer’s embeddings and similarity
  data are generated by the existing offline scripts.

## Test-first workflow

Every parser, migration, classification, URL, conversion, and deployment behavior starts with a failing test. Python tests need the CI extras (including pandas/SciPy for ImagePlot helpers):

```bash
python3 -m pip install -r scripts/requirements-ci.txt
npm test
npm run validate:committed
npm run validate
```

The tests use generated fixtures and do not commit media. CI runs `npm test`
plus `validate:committed`. Hover-to-play, Analysis space-switch, and focus
header fade are Playwright interaction checks (`npm run test:ci-ui`); they are
not part of `npm test`.

## Media workflow

### Existing JSON-indexed media

1. Add the original under the correct ignored provenance folder.
2. Add an immutable alphanumeric ID and record to the relevant JSON index.
3. Validate metadata and source hashes.
4. Convert to VP9/Opus WebM:

   ```bash
   npm run convert
   ```

5. Validate all derivatives:

   ```bash
   python3 scripts/media_pipeline.py validate --require-webm
   ```

6. Sync only WebM files to R2 with `scripts/upload_r2.py`.

`data/manifests/conversion.json` records the source hash, source/output paths,
settings, duration, and FFprobe result for every asset. The current
source-to-WebM comparison is recorded in
`data/manifests/delivery-summary.json`: 1.87 GB becomes 418 MB, a 77.63%
reduction.

### Legacy semantic folder import

The original folder-to-JSON logic remains available in `scripts/embed_videos.py` for one-time structured imports:

```text
<root>/<BEAMS category>/<label>/<source>/<video>
```

After import, migrate to immutable IDs and use JSON as the authority. Do not continue encoding semantics in paths.

## JSON editing

Metadata is formatted UTF-8 JSON and can be edited without extra software:

- `site/assets/data/video-index.v2.json`: public joint Video runtime records
- `site/assets/data/label-index.v1.json`: public multilingual Label runtime records
- `site/assets/data/thumbnail-placeholders.v1.json`: 8×8 JPEG blur-ups (`npm run build:placeholders`)
- `site/assets/data/pixel-analysis.v1.json`: Pixel Analysis cards (`npm run publish:pixel-analysis`)
- `data/participant-media.json`: private participant archive and lossless raw-tag source
- `data/beams-taxonomy.json`: canonical taxonomy
- `data/beams-tag-mappings.json`: approved participant BEAM(S) mappings

Never recycle IDs or detach an AI `legacyId` from its coordinates. See [`docs/data-schema.md`](data-schema.md).

Curator decisions are recorded under `Reviewed Results` in
[`planning/beams-review.md`](../planning/beams-review.md). Apply that section to
both participant JSON indexes with:

```bash
npm run review:apply
```

## Video profile

- Container: WebM
- Video: VP9, CRF 34
- Audio: Opus 96 kbps when present
- Maximum longest edge: 1080 px
- Frame rate: 30 fps
- Target browsers: current Chrome, Firefox, Safari

MP4/MOV sources and WebM derivatives remain local under ignored `media/`. Only WebM files are uploaded. There is no MP4 fallback.

## Deployment

The private GitHub repository builds `dist/` for Cloudflare Pages. The public site fetches thumbnails/JSON from Pages and videos on demand from a public R2 bucket.

Required deployment checks:

```bash
SITE_URL=https://reel-yau-ma-tei.pages.dev \
R2_BASE_URL=https://<bucket>.r2.dev \
npm run smoke
```

The smoke test checks the Pages entry point, JSON, every thumbnail, all 200 R2 objects, `video/webm`, and byte-range responses.

The initial `r2.dev` endpoint is a launch/testing address. A custom media domain is recommended before treating URLs as permanent.

The private GitHub repository is
[`shuffleo/reel-yau-ma-tei`](https://github.com/shuffleo/reel-yau-ma-tei).
Cloudflare Pages is connected to that repository and deploys `main`; the
repository-level `wrangler.toml` pins the static output directory to `dist`.
Direct Wrangler deployment remains available for emergency recovery. See the
[`deployment runbook`](deployment-runbook.md).

## Participant archive and public projection

- Eva Ng: 30 videos
- HY: 17 videos
- Joseph Lin: 2 videos
- Leo: 11 videos
- All 183 participant tag mappings are approved. The `轉 tag` section contains
  9 explicit public remaps; the original values remain available as `rawTag`
  in the private source records.

Joseph Lin’s 13 JPEG stills are explicitly excluded from indexing, conversion, R2, and the site. The 60 participant videos are included in the joint Video view; their approved public tag projection is included in Label view.

## Processing and research

`scripts/build_video_index.py` contains the offline joint CLIP/t-SNE pipeline and
`scripts/build_label_index.py` contains the offline multilingual text-embedding
pipeline. Their Python/ML dependencies are only needed when regenerating
embeddings or coordinates—not for hosting. The site sidebar exposes runtime
display controls (screen-relative thumbnail/label size, grid/BEAMS gaps and
title size, Grid items per row, scatter spread, cosine edge threshold,
unrelated-node dim strength, crosshair, and camera navigation); changing the
embedding model or reducer parameters
requires an offline rebuild. The default related thresholds are `0.80` for
Video, `0.61` for Label/Text/BEAMS, and `0.85` for Pixel; all remain adjustable
at runtime.

Review-only semantic experiments use saved embeddings and never overwrite the
active Pages bundle:

```bash
npm run benchmark:video-encoders
npm run benchmark:2d-projections
npm run benchmark:semantic-tuning
npm run build:label-edges
npm run build:video-edges
```

These commands write reports and candidates under
`data/manifests/staging/`. The encoder report keeps the current CLIP
ViT-L/14 frame pipeline as the active baseline and records OpenCLIP/SigLIP2
adapter candidates without silently downloading or selecting new weights.
Projection candidates are generated independently for Video and Label using
cosine-aware t-SNE, UMAP, and PCA. Review the metrics and choose both reducers
explicitly before promotion:

```bash
python3 scripts/publish_runtime_bundle.py \
  --video-method t-SNE \
  --label-method UMAP \
  --promote
```

The publisher validates source-manifest hashes, complete ID joins, Label and
Video edge lineage, the public BEAMS taxonomy hash, and served-byte hashes,
then swaps the runtime data directory atomically. Omit `--promote` to create
only the review selection record.

Project/event context is preserved under [`planning/`](../planning/). No license is asserted because distribution and reuse terms have not been provided.

Manual Chrome, Firefox, and Safari playback checks are tracked in
[`planning/browser-playback-checklist.md`](../planning/browser-playback-checklist.md).
