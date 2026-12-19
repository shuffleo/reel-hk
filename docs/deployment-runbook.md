# Deploy the Yau Ma Tei archive

For a new self-hosted Dataset Lab, use the [Lab deployment guide](dataset-lab.md#deploy-a-single-server-instance).

This repository publishes the compiled explorer from `dist/` through Cloudflare
Pages and serves only generated WebM derivatives from the public R2 bucket
`reel-yau-ma-tei-media`.

## Pre-deployment gate

Run these commands from the repository root:

```bash
npm ci
python3 -m pip install -r scripts/requirements-ci.txt
npm test
python3 scripts/validate_committed_data.py
python3 scripts/benchmark_video_encoders.py
python3 scripts/build_projection_candidates.py
python3 scripts/build_label_edges.py
python3 scripts/build_video_edges.py
python3 scripts/media_pipeline.py validate --require-webm
python3 scripts/media_pipeline.py migrate --dry-run
python3 scripts/upload_r2.py --bucket reel-yau-ma-tei-media --dry-run
```

The migration dry run must report 140 AI and 60 participant videos. The full
validation must pass before moving, converting, or uploading any new media.
Encoder and projection commands are review-only; they write under
`data/manifests/staging/` and do not change the active Pages bundle.

## Semantic artifact selection

Before promoting a new semantic bundle:

1. Confirm the Video and Label source embedding manifests are frozen and their
   hashes are unchanged.
2. Review `data/manifests/staging/video-encoder-benchmark-v1.json`,
   `projection-benchmark-v1.json`, and
   `semantic-tuning-report-v1.json`. The current CLIP/BGE-M3 spaces remain
   active unless a candidate is explicitly selected.
3. Build or refresh the staged Label and Video cosine edges:

   ```bash
   npm run build:label-edges
   npm run build:video-edges
   ```

4. Select one reducer for each space and validate the complete bundle without
   promotion:

   ```bash
   python3 scripts/publish_runtime_bundle.py \
     --video-method t-SNE \
     --label-method UMAP
   ```

5. After human review, repeat with `--promote`. The publisher validates
   projection joins, source hashes, Label and Video edge lineage, the public
   BEAMS taxonomy hash, manifest hashes, and atomically replaces
   `site/assets/data`. A failed promotion leaves the previous runtime bundle
   untouched.
6. Serve the staged/active `site/` locally and check Video Embedding, Pixel
   Information, and Text Embedding in 3D, 2D Grid, and 2D Scatter; check BEAMS
   Keyword and Video; check Pixel → Analysis. Confirm per-space/layout Design
   defaults (`ui.viewSettings.v3`), persisted slider changes, Filter/Design
   accordions, compact topbar collapse without a duplicate Explore title,
   focus mode entry/exit (80%/20% of the topbar–HUD band, badges, CLOSEST VIDEO / CLOSEST LABEL),
   related hover playback, exclusive Colorize Source/Category overlays,
   pipeline + AI/Human filters, curated Pixel HUD fields, screen-relative
   sizing, BEAMS title fade/size control, Fit as a no-op on repeat, zoom to
   1500%, and muted focused-video autoplay with topbar unmute.

Placeholder blur-ups and Pixel Analysis cards are additive sidecars, not
selected with the CLIP/BGE reducer:

```bash
npm run build:placeholders
npm run publish:pixel-analysis
```

Run both after committed thumbnails or ImagePlot findings change, then
`npm run validate:committed`. Do not re-run the 77-feature extractor only to
tint meshes.

Do not copy candidate files directly into `site/assets/data`. Do not select a
new Video encoder or Label model by “first passing” status; any selected model
or frame policy creates a new vector-space version and invalidates all
dependent projections and edges.

## Local preview after semantic changes

```bash
cd /path/to/reel-yau-ma-tei
python3 -m http.server 8000 --directory site
```

Open <http://127.0.0.1:8000> and verify:

- the runtime manifest and every served artifact load without hash errors;
- 2D Scatter uses two-coordinate projection records when a selection is
  active;
- Pixel Information loads the validated `video-pixel-v1` 2D/3D coordinates and
  does not claim CLIP similarity;
- Pixel → XY Axis scatters thumbs on chosen `IP_*` axes (not stacked on origin);
- Pixel → Analysis shows twelve Plot cards, hides the WebGL canvas, and does
  not orbit/Fit/pan/zoom;
- 2D Grid follows the selected projection, respects the items-per-row control,
  and keeps variable-size objects separated;
- BEAMS Keyword shows five horizontal category grids with left-aligned titles
  and labels; Keyword label hover does not dim; Video-layout keyword hover
  dims other videos;
- welcome stills-gate shows the percent bar until JSON + thumbnails +
  placeholders load, then Free explore / Guided tour; WebMs prefetch after;
- focus mode works across Video, Pixel, Text, and BEAMS Video (1–3 related
  items, 80%/20% topbar–HUD-band composition, badges not ribbons, Escape restores
  camera);
- Video, Pixel, and Text neighborhood thresholds, links, similarity labels,
  configurable dimming, filters, and scene rebuilds restore correctly;
- Explore/Navigation start collapsed for a fresh browser profile;
- sidebar Debug expands in-place (no floating bottom-left Debug button), shows
  four simultaneous Stats.js charts, and retains the latest 25 scrollable
  interaction/load entries;
- welcome Free explore vs Guided tour works; the tour coach docks bottom-left
  and demonstrates cross-view focus without covering Debug;
- Video thumbnails remain camera-facing through orbit, pan, and zoom; Fit
  centers the dominant cluster while keeping outliers visible;
- Drag/pan release does not open a popover, and overlay-background dismissal
  does not reopen the last hovered object;
- Fit, wheel zoom, numeric zoom, pan steppers, resize, and 2D/3D/BEAMS control
  policies stay synchronized.

## Adding or changing media

1. Put only original `.mp4`/`.mov` sources in the ignored provenance folders.
2. Update the JSON record and preserve the immutable ID and original SHA-256.
3. Run `python3 scripts/media_pipeline.py convert`.
4. Run full validation again.
5. Upload only validated WebMs:

   ```bash
   python3 scripts/upload_r2.py --bucket reel-yau-ma-tei-media
   ```

For an incremental update after `convert`, use
`--changed-only`; it selects only conversion records whose status is
`converted`. Use `--ids asset-id ...` when a specific validated subset is
being repaired.

The conversion manifest at `data/manifests/conversion.json` records the source
hash, source/output paths, settings, duration, and FFprobe result for every
asset.

## Cloudflare setup

The R2 CORS policy is versioned at `infra/r2-cors.json`. Apply it after
provisioning a replacement bucket:

```bash
npx wrangler r2 bucket cors set reel-yau-ma-tei-media \
  --file infra/r2-cors.json
npx wrangler r2 bucket cors list reel-yau-ma-tei-media
```

The explorer loads WebMs with `crossOrigin = 'anonymous'` (WebGL textures and
scope sampling need untainted pixels), so a Pages branch preview such as
`https://<branch-alias>.reel-yau-ma-tei.pages.dev` shows only still thumbnails
until its exact origin is in the allow-list. R2 matches origins exactly; add
the preview origin, re-apply, and remove it once the branch merges.

The current Pages project is `reel-yau-ma-tei` and the current media base URL
is recorded in `.env.example` and `site/assets/js/site-config.js`.

The repository-level `wrangler.toml` pins
`pages_build_output_dir = "./dist"`. The Pages build command is
`npm run build`. The repository root and the legacy `site/` directory are
source inputs, so publish the generated output directory.
The build exposes the legacy explorer at `/legacy.html` for the guided tour,
debug UI, and Colour → Analysis cards.

For a branch preview without changing the live project's build settings
first, build locally and deploy `dist` with `--branch import-production-r18`
instead of `--branch main`. Verify the branch alias and its R2 playback
before configuring the production build and merging. Keep the last working
production deployment available for rollback.

For a direct deployment:

```bash
npm ci
npm run build
npm run test:lenso
npx wrangler pages deploy dist \
  --project-name reel-yau-ma-tei \
  --branch main
```

Cloudflare Pages is connected to the private GitHub repository. Its production
branch is `main`, and the repository-level `wrangler.toml` keeps the output
directory set to `./dist` with the Pages build command `npm run build`. The native Pages integration performs the production
deployment; no Cloudflare API token is stored in GitHub Actions.

## Public verification

```bash
set -a
source .env
set +a
npm run smoke
```

The smoke test checks the Pages entry point, JSON index, all 200 thumbnails,
and all 200 R2 objects for `video/webm` range responses. Manual browser
checks are recorded in
[`planning/browser-playback-checklist.md`](../planning/browser-playback-checklist.md).
