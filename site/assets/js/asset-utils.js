const SAFE_ID = /^[a-z0-9]+$/;
const SAFE_R2_KEY = /^(?:ai|participants\/[a-z0-9-]+)\/[a-z0-9]+\.webm$/;

export function buildMediaUrl(baseUrl, objectKey) {
  if (!SAFE_R2_KEY.test(objectKey)) {
    throw new Error(`unsafe R2 object key: ${objectKey}`);
  }
  const base = new URL(baseUrl);
  const normalizedBase = base.href.endsWith('/') ? base.href : `${base.href}/`;
  return new URL(objectKey, normalizedBase).href;
}

export function validateAssetRecord(asset) {
  const errors = [];
  if (!asset || typeof asset !== 'object') return ['asset must be an object'];
  if (!SAFE_ID.test(asset.id ?? '')) errors.push('id must be lowercase alphanumeric');
  if (!Number.isInteger(asset.legacyId)) errors.push('legacyId must be an integer');
  for (const key of ['title', 'category', 'label', 'source', 'generatorPipeline', 'thumbnail']) {
    if (typeof asset[key] !== 'string' || asset[key].length === 0) {
      errors.push(`${key} must be a non-empty string`);
    }
  }
  if (
    !Array.isArray(asset.coordinates)
    || asset.coordinates.length !== 3
    || asset.coordinates.some((value) => !Number.isFinite(value))
  ) {
    errors.push('coordinates must contain three numbers');
  }
  if (!SAFE_R2_KEY.test(asset.r2Key ?? '')) {
    errors.push('r2Key must be a safe WebM object key');
  }
  return errors;
}
