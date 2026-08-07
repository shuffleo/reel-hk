# Deployment and migration notes

## Decisions

- The GitHub repository is private.
- Cloudflare Pages publishes the static `site/` directory.
- Cloudflare R2 publishes WebM derivatives only.
- MP4/MOV sources and generated WebMs remain local under ignored `media/`.
- JSON is the semantic source of truth; folders describe provenance only.
- The current R2 `r2.dev` URL is suitable for launch/testing. Move to a custom media domain before treating the address as permanent.

## Stable identity

Every video has an immutable lowercase alphanumeric ID. The filename contains the ID and source-hash prefix, allowing immutable caching while preserving stable record identity:

```text
gai0001a1b2c3d4.webm
ple0001a1b2c3d4.webm
```

Original paths, filenames, and full SHA-256 hashes remain in JSON and migration manifests. IDs are never recycled.

## Public-access implications

The site and R2 objects are publicly readable. A private repository does not make deployed Pages or media private. Participant media is not linked by the initial UI but remains publicly retrievable by object URL after upload. Confirm distribution rights before adding future material.

## Browser support

The delivery format is VP9 video with optional Opus audio in WebM, capped at 1080 pixels on the longest edge and normalized to 30 fps. Current Chrome, Firefox, and Safari are launch targets. There is no uploaded MP4 fallback.
