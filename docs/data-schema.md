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

## Editing rules

1. Do not change or recycle an existing `id`.
2. Keep `legacyId` and coordinates paired for AI records.
3. Change an R2 key only when the encoded object changes.
4. Preserve original participant tags.
5. Keep inferred BEAM(S) mappings marked `review` until a curator approves
   them.
6. Keep public tag projection consistent between the Video and Label indexes.
7. Run `npm test`, `npm run validate:committed`, and `npm run validate` after
   edits.
