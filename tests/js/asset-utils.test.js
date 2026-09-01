import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildMediaUrl,
  cacheBustedThumbnailPath,
  validateLabelRecord,
  validateAssetRecord,
} from '../../site/assets/js/asset-utils.js';

test('buildMediaUrl joins a configured R2 base and safe object key', () => {
  assert.equal(
    buildMediaUrl('https://media.example.test/', 'ai/gai0001a1b2c3d4.webm'),
    'https://media.example.test/ai/gai0001a1b2c3d4.webm',
  );
});

test('cacheBustedThumbnailPath appends a short hash without changing the safe path', () => {
  assert.equal(
    cacheBustedThumbnailPath(
      'assets/images/thumbnails/participants/phy0001.jpg',
      '92e2d01d909fbfd19fcf6b323e26ff0cdb7d7474ede9715cb6aba8e520020155',
    ),
    'assets/images/thumbnails/participants/phy0001.jpg?v=92e2d01d909fbfd1',
  );
  assert.equal(
    cacheBustedThumbnailPath('assets/images/thumbnails/gai0001.jpg', 'nope'),
    'assets/images/thumbnails/gai0001.jpg?v=0',
  );
  assert.throws(
    () => cacheBustedThumbnailPath('../secret.jpg', 'abc12345'),
    /unsafe thumbnail path/,
  );
});

test('buildMediaUrl rejects non-alphanumeric object filenames', () => {
  assert.throws(
    () => buildMediaUrl('https://media.example.test', 'ai/中文 file.webm'),
    /unsafe R2 object key/,
  );
});

test('validateAssetRecord accepts a complete AI asset', () => {
  assert.deepEqual(
    validateAssetRecord({
      id: 'gai0001',
      legacyId: 0,
      title: 'A雕塑',
      category: 'A 藝術和創造',
      label: '雕塑',
      source: 'AI',
      generatorPipeline: 'recraft-kling',
      imageModel: 'recraft',
      videoModel: 'kling',
      pipelineSlug: 'recraft-kling',
      pipelineLabel: 'Recraft → Kling',
      durationSeconds: 10.063,
      coordinates: [1, 2, 3],
      thumbnail: 'assets/images/thumbnails/gai0001.jpg',
      r2Key: 'ai/gai0001a1b2c3d4.webm',
    }),
    [],
  );
});

test('validateAssetRecord reports malformed records', () => {
  const errors = validateAssetRecord({
    id: 'not safe',
    coordinates: [1, 2],
    r2Key: 'ai/bad name.webm',
  });
  assert.ok(errors.length >= 3);
});

test('validateAssetRecord accepts a participant asset without AI-only fields', () => {
  assert.deepEqual(
    validateAssetRecord({
      schemaVersion: 2,
      vectorSpaceVersion: 'video-v2',
      id: 'pev0001',
      title: 'Human pev0001',
      category: 'M 記憶',
      categoryCode: 'M',
      categories: ['M', 'S'],
      categoryCodes: ['M', 'S'],
      label: '唐樓',
      labels: ['唐樓', '密集'],
      source: 'Human',
      durationSeconds: 12.5,
      coordinates: [1, 2, 3],
      thumbnail: 'assets/images/thumbnails/participants/pev0001.jpg',
      r2Key: 'participants/eva/pev000137cd18bc.webm',
    }),
    [],
  );
});

test('validateAssetRecord rejects unsafe Pages thumbnail paths', () => {
  const errors = validateAssetRecord({
    id: 'pev0001',
    title: 'Human pev0001',
    category: 'M 記憶',
    categoryCode: 'M',
    label: '唐樓',
    source: 'Human',
    durationSeconds: 12.5,
    coordinates: [1, 2, 3],
    thumbnail: '../private/pev0001.jpg',
    r2Key: 'participants/eva/pev000137cd18bc.webm',
  });
  assert.ok(errors.some((error) => /thumbnail/.test(error)));
});

test('validateLabelRecord accepts a canonical/raw merged label', () => {
  assert.deepEqual(
    validateLabelRecord({
      schemaVersion: 1,
      vectorSpaceVersion: 'label-v1',
      id: 'labelmtanglou',
      text: '唐樓',
      categoryCode: 'M',
      coordinates: [1, 2, 3],
      matchingVideoIds: ['pev0001'],
      matchingVideoCount: 1,
      provenance: ['taxonomy', 'human'],
    }),
    [],
  );
});
