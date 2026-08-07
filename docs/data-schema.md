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

`data/participant-media.json` stays in the private repository and is not loaded by the current site. In addition to identity and path fields, records contain:

- `participant`, `participantSlug`, `sequence`
- `tags`: normalized participant vocabulary
- `tagMappings`: one mapping object per tag
- `categoryHint`, `primaryLabel`: explicit source hints where available

Each mapping contains `rawTag`, `normalizedTag`, `beamsCategory`, `beamsLabel`, `confidence`, and `reviewStatus`.

## Taxonomy and audit

- `data/beams-taxonomy.json`: canonical BEAM(S) categories and 35 official labels
- `data/beams-tag-mappings.json`: asset-keyed mapping review queue
- `data/manifests/`: old-to-new path, conversion, and validation evidence

## Editing rules

1. Do not change or recycle an existing `id`.
2. Keep `legacyId` and coordinates paired for AI records.
3. Change an R2 key only when the encoded object changes.
4. Preserve original participant tags.
5. Run `npm test` and `npm run validate` after edits.
