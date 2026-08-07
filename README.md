# Réel 香港：油麻地 AI 遊

An exploratory artefact from the 20 July 2025 Réel 香港：油麻地 AI 遊 walking tour and workshop. It places 140 Recraft + Kling videos of Yau Ma Tei in a Three.js latent space using CLIP embeddings and t-SNE coordinates.

The repository also indexes 60 participant videos for future curatorial and interaction design. Participant media is archived separately and is not exposed by the current interface.

## Experience

- 3D, 2D scatter, and 2D grid layouts
- Orbit and direct mouse navigation
- BEAM(S), label, and source filters
- On-demand WebM playback from Cloudflare R2
- Static delivery from Cloudflare Pages

## Architecture

```text
private GitHub repository
├── site/                         public Cloudflare Pages output
│   ├── index.html
│   └── assets/
│       ├── data/ai-videos.json  public runtime index
│       ├── images/thumbnails/
│       ├── css/
│       └── js/
├── data/                         private taxonomy/archive JSON
├── scripts/                      import, validation, conversion, sync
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

## BEAM(S)

| Code | Domain | Official keywords |
|---|---|---|
| B | 信念和價值觀 / Belief and Value | 同鄉、種族、祠堂、信仰、妖魔鬼怪、反面教材、校園 |
| E | 日常生活風格 / Everyday Lifestyle | 甜品、廢水、公園、泳池、檔口、花紋、吉祥物 |
| A | 藝術和創造 / Arts and Creation | 雕塑、壁畫、娛樂、手工藝、書法、屎橋、排練 |
| M | 記憶 / Memories | 殖民色彩、地標、老字號、生招牌、唐樓、褪色、路牌 |
| S | 主觀體驗概念 / Subjective exp. & ideas | 落場時間、前世今生、天空、時間觀、滴水、相聚、呼吸 |

Exact labels are approved automatically. Noncanonical participant tags keep their original vocabulary and receive one best-fit category/label suggestion marked for review. See [`planning/beams-taxonomy.md`](planning/beams-taxonomy.md).

## Local development

Requirements:

- Python 3.10+
- Node.js 22+
- FFmpeg with `libvpx-vp9` and `libopus`

Serve the static directory:

```bash
python3 -m http.server 8000 --directory site
```

Open <http://localhost:8000>. Media playback requires a valid R2 base URL in
`site/assets/js/site-config.js`. Copy `.env.example` to `.env` for local
smoke-test configuration; it contains public URLs and deployment names only.

## Test-first workflow

Every parser, migration, classification, URL, conversion, and deployment behavior starts with a failing test. Run:

```bash
npm test
npm run validate:committed
npm run validate
```

The tests use generated fixtures and do not commit media. CI runs the same checks on pushes and pull requests.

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

- `site/assets/data/ai-videos.json`: public AI runtime records
- `data/participant-media.json`: private participant archive
- `data/beams-taxonomy.json`: canonical taxonomy
- `data/beams-tag-mappings.json`: approved participant BEAM(S) mappings

Never recycle IDs or detach an AI `legacyId` from its coordinates. See [`docs/data-schema.md`](docs/data-schema.md).

Curator decisions are recorded under `Reviewed Results` in
[`planning/beams-review.md`](planning/beams-review.md). Apply that section to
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

The private GitHub repository deploys `site/` to Cloudflare Pages. The public site fetches thumbnails/JSON from Pages and videos on demand from a public R2 bucket.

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
The Pages project currently has no Git provider attached, so direct Wrangler
deployment remains available. `.github/workflows/deploy-pages.yml` provides a
main-branch deployment after `CLOUDFLARE_API_TOKEN` and
`CLOUDFLARE_ACCOUNT_ID` GitHub Actions secrets are configured. See the
[`deployment runbook`](docs/deployment-runbook.md).

## Participant archive

- Eva Ng: 30 videos
- HY: 17 videos
- Joseph Lin: 2 videos
- Leo: 11 videos
- 74 mappings are approved automatically and 109 noncanonical mappings remain
  explicitly marked `review` in `data/beams-tag-mappings.json`.

Joseph Lin’s 13 JPEG stills are explicitly excluded from indexing, conversion, R2, and the current site. The participant archive is uploaded but intentionally unlinked from the public interface.

## Processing and research

`scripts/embed_videos.py` contains the offline CLIP/t-SNE processing pipeline. Its Python/Torch dependencies are only needed when regenerating thumbnails, embeddings, or coordinates—not for hosting.

Project/event context is preserved under [`planning/`](planning/). No license is asserted because distribution and reuse terms have not been provided.

Manual Chrome, Firefox, and Safari playback checks are tracked in
[`planning/browser-playback-checklist.md`](planning/browser-playback-checklist.md).
