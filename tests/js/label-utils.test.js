import test from 'node:test';
import assert from 'node:assert/strict';

import {
  CATEGORY_COLORS,
  categoryOverlayHex,
  contrastRatio,
  getCategoryColor,
  averageHexColors,
  getNodeCategories,
  getNodeLabels,
  getRepresentationFilterVisibility,
  LABEL_SCENE_DARK,
  matchingVideosForLabel,
} from '../../site/assets/js/label-utils.js';

test('getCategoryColor returns distinct dark-mode-safe BEAM(S) colors', () => {
  const colors = ['B', 'E', 'A', 'M', 'S'].map(getCategoryColor);
  assert.equal(new Set(colors).size, 5);
  assert.ok(colors.every((color) => /^#[0-9a-f]{6}$/i.test(color)));
  colors.forEach((color) => {
    assert.ok(contrastRatio(color, LABEL_SCENE_DARK) >= 3);
  });
});

test('average of two BEAMS hexes is the mean RGB', () => {
  assert.equal(
    averageHexColors([CATEGORY_COLORS.B, CATEGORY_COLORS.S]),
    '#b2a5a5',
  );
  assert.equal(
    categoryOverlayHex({ categoryCodes: ['M', 'S'] }),
    averageHexColors([CATEGORY_COLORS.M, CATEGORY_COLORS.S]),
  );
  assert.equal(categoryOverlayHex({ categoryCode: 'A' }), CATEGORY_COLORS.A);
});

test('node helpers preserve exact participant raw labels and categories', () => {
  const node = {
    label: '唐樓',
    labels: ['唐樓', '密集'],
    category: 'M 記憶',
    categories: ['M 記憶', 'S 主觀體驗概念'],
  };
  assert.deepEqual(getNodeLabels(node), ['唐樓', '密集']);
  assert.deepEqual(getNodeCategories(node), ['M 記憶', 'S 主觀體驗概念']);
});

test('matchingVideosForLabel resolves matching IDs without changing video order', () => {
  const videos = [
    { id: 'pev0002', title: 'second' },
    { id: 'gai0001', title: 'first' },
    { id: 'unused1', title: 'unused' },
  ];
  const matching = matchingVideosForLabel(
    { matchingVideoIds: ['gai0001', 'pev0002'] },
    videos,
  );
  assert.deepEqual(matching.map((video) => video.id), ['pev0002', 'gai0001']);
});

test('Label mode keeps category filtering and hides label/source/pipeline filters', () => {
  assert.deepEqual(getRepresentationFilterVisibility('video'), {
    showCategory: true,
    showLabel: true,
    showSource: true,
    showPipeline: true,
    showLabelSize: false,
    showSimilarityThreshold: true,
  });
  assert.deepEqual(getRepresentationFilterVisibility('label'), {
    showCategory: true,
    showLabel: false,
    showSource: false,
    showPipeline: false,
    showLabelSize: true,
    showSimilarityThreshold: true,
  });
  assert.deepEqual(
    getRepresentationFilterVisibility('video-pixel'),
    getRepresentationFilterVisibility('video'),
  );
  assert.deepEqual(getRepresentationFilterVisibility('beams'), {
    showCategory: true,
    showLabel: false,
    showSource: false,
    showPipeline: false,
    showLabelSize: true,
    showSimilarityThreshold: true,
  });
  assert.deepEqual(getRepresentationFilterVisibility('ui-kit'), {
    showCategory: false,
    showLabel: false,
    showSource: false,
    showPipeline: false,
    showLabelSize: false,
    showSimilarityThreshold: false,
  });
});

