# Deployment and migration notes

## Decisions

- The GitHub repository is private.
- Cloudflare Pages publishes the static `site/` directory.
- Cloudflare R2 publishes WebM derivatives only.
- MP4/MOV sources and generated WebMs remain local under ignored `media/`.
- JSON is the semantic source of truth; folders describe provenance only.
- The current R2 `r2.dev` URL is suitable for launch/testing. Move to a custom media domain before treating the address as permanent.
- The private GitHub repository is `shuffleo/reel-yau-ma-tei`.
- The Pages project `reel-yau-ma-tei` is deployed and publicly reachable, but
  Wrangler reports `Git Provider: No`; the GitHub App connection still
  requires Cloudflare dashboard authorization. The repository includes a
  gated Pages workflow as a reproducible alternative once its two secrets are
  configured.

## Stable identity

Every video has an immutable lowercase alphanumeric ID. The filename contains the ID and source-hash prefix, allowing immutable caching while preserving stable record identity:

```text
gai0001a1b2c3d4.webm
ple0001a1b2c3d4.webm
```

Original paths, filenames, and full SHA-256 hashes remain in JSON and migration manifests. IDs are never recycled.

## Public-access implications

The site and R2 objects are publicly readable. A private repository does not make deployed Pages or media private. Participant media is not linked by the initial UI but remains publicly retrievable by object URL after upload. Confirm distribution rights before adding future material.

## Verification state

The automated smoke test has passed for the Pages entry point, JSON index, all
140 thumbnails, and all 200 WebM R2 objects with `video/webm` range responses.
Manual playback checks for current Chrome, Firefox, and Safari remain tracked
in `planning/browser-playback-checklist.md`.

## Browser support

The delivery format is VP9 video with optional Opus audio in WebM, capped at 1080 pixels on the longest edge and normalized to 30 fps. Current Chrome, Firefox, and Safari are launch targets. There is no uploaded MP4 fallback.
