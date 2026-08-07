import test from 'node:test';
import assert from 'node:assert/strict';

import {
  buildMediaUrl,
  validateAssetRecord,
} from '../../site/assets/js/asset-utils.js';

test('buildMediaUrl joins a configured R2 base and safe object key', () => {
  assert.equal(
    buildMediaUrl('https://media.example.test/', 'ai/gai0001a1b2c3d4.webm'),
    'https://media.example.test/ai/gai0001a1b2c3d4.webm',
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
