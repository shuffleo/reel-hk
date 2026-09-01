const SAFE_ID = /^[a-z0-9]+$/;
const SAFE_R2_KEY = /^(?:ai|participants\/[a-z0-9-]+)\/[a-z0-9]+\.webm$/;
const SAFE_THUMBNAIL = /^assets\/images\/thumbnails(?:\/[a-z0-9-]+)?\/[a-z0-9]+\.jpg$/;
const SAFE_CACHE_TOKEN = /^[a-f0-9]+$/i;
const BEAMS_CODES = new Set(['A', 'B', 'E', 'M', 'S']);
const SOURCES = new Set(['AI', 'Human']);

function validateStringArray(value, field) {
  if (!Array.isArray(value) || value.length === 0 || value.some((item) => (
    typeof item !== 'string' || item.length === 0
  ))) {
    return [`${field} must contain non-empty strings`];
  }
  return [];
}

export function buildMediaUrl(baseUrl, objectKey) {
  if (!SAFE_R2_KEY.test(objectKey)) {
    throw new Error(`unsafe R2 object key: ${objectKey}`);
  }
  const base = new URL(baseUrl);
  const normalizedBase = base.href.endsWith('/') ? base.href : `${base.href}/`;
  return new URL(objectKey, normalizedBase).href;
}

export function cacheBustedThumbnailPath(relativePath, token) {
  if (!SAFE_THUMBNAIL.test(relativePath)) {
    throw new Error(`unsafe thumbnail path: ${relativePath}`);
  }
  const safeToken = typeof token === 'string'
    && SAFE_CACHE_TOKEN.test(token)
    && token.length >= 8
    ? token.slice(0, 16).toLowerCase()
    : '0';
  return `${relativePath}?v=${safeToken}`;
}

export function validateAssetRecord(asset) {
  const errors = [];
  if (!asset || typeof asset !== 'object') return ['asset must be an object'];
  if (!SAFE_ID.test(asset.id ?? '')) errors.push('id must be lowercase alphanumeric');
  if (asset.schemaVersion !== undefined && (
    !Number.isInteger(asset.schemaVersion) || asset.schemaVersion < 1
  )) {
    errors.push('schemaVersion must be a positive integer');
  }
  if (asset.vectorSpaceVersion !== undefined && (
    typeof asset.vectorSpaceVersion !== 'string' || asset.vectorSpaceVersion.length === 0
  )) {
    errors.push('vectorSpaceVersion must be a non-empty string');
  }
  for (const key of ['title', 'category', 'label', 'source', 'thumbnail']) {
    if (typeof asset[key] !== 'string' || asset[key].length === 0) {
      errors.push(`${key} must be a non-empty string`);
    }
  }
  if (!SOURCES.has(asset.source)) {
    errors.push('source must be AI or Human');
  }
  if (asset.source === 'AI' && !Number.isInteger(asset.legacyId)) {
    errors.push('legacyId must be an integer for AI assets');
  }
  if (asset.legacyId !== undefined && !Number.isInteger(asset.legacyId)) {
    errors.push('legacyId must be an integer when provided');
  }
  const isPublicRuntime = (
    asset.schemaVersion === 2
    || typeof asset.vectorSpaceVersion === 'string'
  );
  if (asset.source === 'AI' && (
    typeof asset.generatorPipeline !== 'string' || asset.generatorPipeline.length === 0
  )) {
    errors.push('generatorPipeline must be a non-empty string for AI assets');
  }
  if (asset.source === 'AI') {
    const requiredModelKeys = isPublicRuntime
      ? ['imageModel', 'videoModel', 'pipelineSlug', 'pipelineLabel']
      : ['imageModel', 'videoModel'];
    for (const key of requiredModelKeys) {
      if (typeof asset[key] !== 'string' || asset[key].length === 0) {
        errors.push(`${key} must be a non-empty string for AI assets`);
      }
    }
  } else if (isPublicRuntime) {
    for (const key of ['imageModel', 'videoModel', 'pipelineSlug', 'pipelineLabel', 'generatorPipeline']) {
      if (asset[key] !== undefined) {
        errors.push(`${key} must be omitted for Human assets`);
      }
    }
  }
  if (isPublicRuntime && (
    typeof asset.durationSeconds !== 'number'
    || !Number.isFinite(asset.durationSeconds)
    || asset.durationSeconds < 0
  )) {
    errors.push('durationSeconds must be a finite non-negative number');
  }
  if (asset.categoryCode !== undefined && !BEAMS_CODES.has(asset.categoryCode)) {
    errors.push('categoryCode must be a valid BEAM(S) code');
  }
  if (asset.labels !== undefined) {
    errors.push(...validateStringArray(asset.labels, 'labels'));
  }
  if (asset.categories !== undefined) {
    errors.push(...validateStringArray(asset.categories, 'categories'));
  }
  if (asset.categoryCodes !== undefined) {
    errors.push(...validateStringArray(asset.categoryCodes, 'categoryCodes'));
    if (Array.isArray(asset.categoryCodes) && asset.categoryCodes.some((code) => (
      !BEAMS_CODES.has(code)
    ))) {
      errors.push('categoryCodes must contain valid BEAM(S) codes');
    }
  }
  if (
    !Array.isArray(asset.coordinates)
    || asset.coordinates.length !== 3
    || asset.coordinates.some((value) => !Number.isFinite(value))
  ) {
    errors.push('coordinates must contain three numbers');
  }
  if (!SAFE_THUMBNAIL.test(asset.thumbnail ?? '')) {
    errors.push('thumbnail must be a safe Pages-relative JPG path');
  }
  if (!SAFE_R2_KEY.test(asset.r2Key ?? '')) {
    errors.push('r2Key must be a safe WebM object key');
  }
  return errors;
}

export function validateLabelRecord(label) {
  const errors = [];
  if (!label || typeof label !== 'object') return ['label must be an object'];
  if (!SAFE_ID.test(label.id ?? '')) errors.push('id must be lowercase alphanumeric');
  if (!Number.isInteger(label.schemaVersion) || label.schemaVersion < 1) {
    errors.push('schemaVersion must be a positive integer');
  }
  if (typeof label.vectorSpaceVersion !== 'string' || label.vectorSpaceVersion.length === 0) {
    errors.push('vectorSpaceVersion must be a non-empty string');
  }
  if (typeof label.text !== 'string' || label.text.length === 0) {
    errors.push('text must be a non-empty string');
  }
  if (!BEAMS_CODES.has(label.categoryCode)) {
    errors.push('categoryCode must be a valid BEAM(S) code');
  }
  if (
    !Array.isArray(label.coordinates)
    || label.coordinates.length !== 3
    || label.coordinates.some((value) => !Number.isFinite(value))
  ) {
    errors.push('coordinates must contain three numbers');
  }
  if (!Array.isArray(label.matchingVideoIds)) {
    errors.push('matchingVideoIds must be an array');
  } else {
    if (label.matchingVideoIds.some((id) => !SAFE_ID.test(id))) {
      errors.push('matchingVideoIds must contain safe IDs');
    }
    if (new Set(label.matchingVideoIds).size !== label.matchingVideoIds.length) {
      errors.push('matchingVideoIds must not contain duplicates');
    }
  }
  if (
    !Number.isInteger(label.matchingVideoCount)
    || label.matchingVideoCount < 0
    || label.matchingVideoCount !== label.matchingVideoIds?.length
  ) {
    errors.push('matchingVideoCount must match matchingVideoIds');
  }
  if (!Array.isArray(label.provenance) || label.provenance.length === 0) {
    errors.push('provenance must contain at least one source');
  } else if (label.provenance.some((source) => !['taxonomy', 'human'].includes(source))) {
    errors.push('provenance contains an unsupported source');
  }
  return errors;
}
