# Deployment runbook

This repository publishes the static explorer from `site/` through Cloudflare
Pages and serves only generated WebM derivatives from the public R2 bucket
`reel-yau-ma-tei-media`.

## Pre-deployment gate

Run these commands from the repository root:

```bash
npm ci
npm test
python3 scripts/validate_committed_data.py
python3 scripts/media_pipeline.py validate --require-webm
python3 scripts/media_pipeline.py migrate --dry-run
python3 scripts/upload_r2.py --bucket reel-yau-ma-tei-media --dry-run
```

The migration dry run must report 140 AI and 60 participant videos. The full
validation must pass before moving, converting, or uploading any new media.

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

The current Pages project is `reel-yau-ma-tei` and the current media base URL
is recorded in `.env.example` and `site/assets/js/site-config.js`.

The repository-level `wrangler.toml` pins
`pages_build_output_dir = "./site"`. Keep this setting in source control:
without it, a Git-integrated deployment can publish the repository root and
leave `/assets/css` and `/assets/js` unavailable.

For a direct deployment:

```bash
npx wrangler pages deploy site \
  --project-name reel-yau-ma-tei \
  --branch main
```

The repository also contains `.github/workflows/deploy-pages.yml`. To enable
that main-branch deployment path, add `CLOUDFLARE_API_TOKEN` and
`CLOUDFLARE_ACCOUNT_ID` as GitHub Actions secrets. The token needs Pages
deployment permission. The workflow runs the test and committed-data gates
before deploying.

Cloudflare currently reports the Pages project as having no Git provider. The
Cloudflare dashboard GitHub App connection is therefore still a manual
account-level step; the workflow provides a reproducible alternative until
that connection is authorized.

## Public verification

```bash
set -a
source .env
set +a
npm run smoke
```

The smoke test checks the Pages entry point, JSON index, all 140 thumbnails,
and all 200 R2 objects for `video/webm` range responses. Manual browser
checks are recorded in
[`planning/browser-playback-checklist.md`](../planning/browser-playback-checklist.md).
