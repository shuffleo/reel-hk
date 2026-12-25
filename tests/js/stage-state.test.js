import test from 'node:test';
import assert from 'node:assert/strict';
import {
  select,
  layouts,
  visible,
  engineMode,
  route,
  visibleModes,
  sizeKnobsFor,
  zoomDefaults,
} from '../../app/state.js';
test('every content switch preserves compatible modes and defaults to globe', () => {
  for (let [type, modes] of Object.entries(layouts))
    for (let mode of modes)
      for (let next of Object.keys(layouts)) {
        assert.equal(
          select({ type, mode }, next).mode,
          layouts[next].includes(mode) ? mode : 'globe',
        );
      }
  assert.deepEqual(layouts.video, ['grid', 'globe', 'similarity']);
  assert.deepEqual(layouts.label, ['grid', 'globe', 'similarity', 'beams']);
  assert.deepEqual(engineMode({ type: 'label', mode: 'beams' }), [
    'beams',
    'video',
  ]);
  assert.deepEqual(engineMode({ type: 'pixel', mode: 'xy' }), [
    'video-pixel',
    'xy-axis',
  ]);
});
test('BEAMS stays implemented but hidden until Tweakpane shows it', () => {
  assert.deepEqual(visibleModes('label'), ['grid', 'globe', 'similarity']);
  assert.deepEqual(visibleModes('label', true), [
    'grid',
    'globe',
    'similarity',
    'beams',
  ]);
  assert.deepEqual(visibleModes('video'), ['grid', 'globe', 'similarity']);
});
test('every content type and view exposes size, and spacing where the layout uses it', () => {
  assert.deepEqual(sizeKnobsFor('video', 'globe'), ['thumbnailScale']);
  assert.deepEqual(sizeKnobsFor('video', 'grid'), [
    'thumbnailScale',
    'gridGap',
    'gridColumns',
  ]);
  assert.deepEqual(sizeKnobsFor('label', 'similarity'), [
    'labelSize',
    'scatterScale',
  ]);
  assert.deepEqual(sizeKnobsFor('pixel', 'xy'), [
    'thumbnailScale',
    'scatterScale',
  ]);
  assert.ok(sizeKnobsFor('label', 'beams').includes('thumbnailScale'));
  for (const [type, modes] of Object.entries(layouts))
    for (const mode of modes) {
      assert.equal(zoomDefaults['min_' + type + '_' + mode], 50);
      assert.ok(sizeKnobsFor(type, mode).length > 0);
    }
});
test('union across keywords, intersection across dimensions, labels follow clips', () => {
  const videos = [
    { id: 'a', source: 'AI', labels: ['a'] },
    { id: 'b', source: 'Human', labels: ['b'] },
    { id: 'c', source: 'Human', labels: ['c'] },
  ];
  const labels = [
    { id: 'la', matchingVideoIds: ['a', 'b'] },
    { id: 'lc', matchingVideoIds: ['c'] },
  ];
  assert.deepEqual(
    visible({ videos, labels }, { terms: ['a', 'b'], source: 'Human' }),
    { videos: ['b'], labels: ['la'] },
  );
  assert.deepEqual(visible({ videos, labels }, { terms: ['missing'] }), {
    videos: [],
    labels: [],
  });
});
test('malformed external URLs cannot select arbitrary records', () => {
  assert.equal(route('#/label/%%--fake', { label: new Map() }).kind, 'explore');
});

test('Retina rendering obeys a pixel budget', async () => {
  const { scenePixelRatio } = await import(
    '../../site/assets/js/pile-layout.js'
  );
  assert.equal(scenePixelRatio(2, 1440, 900), 2);
  assert.equal(scenePixelRatio(1, 1440, 900), 1);
  assert(scenePixelRatio(3, 3840, 2160) < 2);
});

test('pile offsets stay stable and expansion centers each row', async () => {
  const { pileOffset, spreadGrid } = await import(
    '../../site/assets/js/pile-layout.js'
  );
  assert.deepEqual(
    pileOffset('word:clip', 1, 20, 35),
    pileOffset('word:clip', 1, 20, 35),
  );
  const cards = Array(8).fill({ width: 20, height: 30 });
  assert.deepEqual(
    spreadGrid(cards, 3, 5).map((p) => p.x),
    [-25, 0, 25, -25, 0, 25, -12.5, 12.5],
  );
});

test('rank normalization is bounded and does not let one outlier compress the plot', async () => {
  const { applyRankedXyCoordinates, arrangeRankedXy } = await import(
    '../../site/assets/js/pixel-xy-axis.js'
  );
  const rows = [0, 1, 2, 5000].map((x, i) => ({
    id: 'video' + i,
    pixelFeatures: { x, y: 4 - i },
  }));
  applyRankedXyCoordinates(rows, { x: 'x', y: 'y' });
  assert.deepEqual(
    rows.map((row) => row.coordinatesXy[0]),
    [0, 1 / 3, 2 / 3, 1].map((value) => value - 0.5),
  );
  const positions = rows.map((row) => ({
    id: row.id,
    position: { x: row.coordinatesXy[0], y: row.coordinatesXy[1], z: 0 },
  }));
  const packed = arrangeRankedXy(positions, {
    width: 120,
    height: 80,
    halfWidth: 4,
    halfHeight: 7,
  });
  assert(
    packed.every(
      ({ position }) =>
        Math.abs(position.x) <= 60 && Math.abs(position.y) <= 40,
    ),
  );
  assert.deepEqual(
    packed,
    arrangeRankedXy(positions, {
      width: 120,
      height: 80,
      halfWidth: 4,
      halfHeight: 7,
    }),
  );
});

test('Traditional Chinese and English message catalogs have matching keys', async () => {
  const { readFile } = await import('node:fs/promises');
  const en = JSON.parse(
    await readFile(
      new URL('../../app/locales/en.json', import.meta.url),
      'utf8',
    ),
  );
  const zh = JSON.parse(
    await readFile(
      new URL('../../app/locales/zh-Hant.json', import.meta.url),
      'utf8',
    ),
  );
  assert.deepEqual(Object.keys(en), Object.keys(zh));
  for (const key of Object.keys(en))
    assert.deepEqual(
      en[key].match(/\{\w+\}/g)?.sort(),
      zh[key].match(/\{\w+\}/g)?.sort(),
      key,
    );
});
