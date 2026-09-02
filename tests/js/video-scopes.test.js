import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  VIDEO_SCOPE_IDS,
  VIDEO_SCOPE_STORAGE_KEY,
  histogramRgb,
  histogramSum,
  luma709,
  normalizeVideoScope,
  readVideoScope,
  rgbToCbCr709,
  waveformColumnDensity,
  writeVideoScope,
} from '../../site/assets/js/video-scopes.js';

const root = join(fileURLToPath(new URL('../..', import.meta.url)));

function solidImage(width, height, r, g, b) {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = r;
    data[i + 1] = g;
    data[i + 2] = b;
    data[i + 3] = 255;
  }
  return { width, height, data };
}

test('Rec.709 luma weights a green pixel brighter than a red pixel', () => {
  assert.ok(Math.abs(luma709(255, 255, 255) - 255) < 0.01);
  assert.ok(luma709(0, 255, 0) > luma709(255, 0, 0));
  assert.ok(luma709(0, 0, 255) < luma709(255, 0, 0));
});

test('waveform column density stacks a white field at luma 255', () => {
  const image = solidImage(8, 4, 255, 255, 255);
  const counts = waveformColumnDensity(image);
  for (let x = 0; x < 8; x += 1) {
    assert.equal(counts[x * 256 + 255], 4);
    assert.equal(counts[x * 256 + 0], 0);
  }
});

test('RGB histogram sums match pixel count on a solid field', () => {
  const image = solidImage(10, 6, 12, 40, 200);
  const { r, g, b } = histogramRgb(image);
  assert.equal(histogramSum(r), 60);
  assert.equal(histogramSum(g), 60);
  assert.equal(histogramSum(b), 60);
  assert.equal(r[12], 60);
  assert.equal(g[40], 60);
  assert.equal(b[200], 60);
});

test('vectorscope places pure red in the red sector, not at the origin', () => {
  const { cb, cr } = rgbToCbCr709(255, 0, 0);
  assert.ok(Math.abs(cb) > 0.02 || Math.abs(cr) > 0.02);
  assert.ok(cr > 0.2, `expected +Cr for red, got cr=${cr} cb=${cb}`);
  assert.ok(cr > Math.abs(cb), `red should sit in +Cr sector, cr=${cr} cb=${cb}`);
});

test('ui.videoScope persists one of four ids and defaults to waveform', () => {
  assert.equal(VIDEO_SCOPE_STORAGE_KEY, 'ui.videoScope');
  assert.deepEqual([...VIDEO_SCOPE_IDS], ['waveform', 'parade', 'vectorscope', 'histogram']);
  assert.equal(normalizeVideoScope('parade'), 'parade');
  assert.equal(normalizeVideoScope('nope'), 'waveform');
  const storage = new Map();
  const fake = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
  };
  assert.equal(readVideoScope(fake), 'waveform');
  assert.equal(writeVideoScope('vectorscope', fake), 'vectorscope');
  assert.equal(storage.get(VIDEO_SCOPE_STORAGE_KEY), 'vectorscope');
});

test('focus HUD markup includes one scope canvas and four switcher buttons', () => {
  const html = readFileSync(join(root, 'site/index.html'), 'utf8');
  const main = readFileSync(join(root, 'site/assets/js/main.js'), 'utf8');
  const hud = html.slice(html.indexOf('id="hover-detail"'), html.indexOf('id="hover-detail"') + 2500);
  assert.match(hud, /id="video-scope-panel"/);
  assert.match(hud, /id="video-scope-canvas"/);
  const order = [...hud.matchAll(/data-scope="([^"]+)"/g)].map((match) => match[1]);
  assert.deepEqual(order, ['waveform', 'parade', 'vectorscope', 'histogram']);
  assert.match(main, /syncVideoScopePanel/);
  assert.match(main, /ui\.videoScope/);
  assert.doesNotMatch(main, /Lufthummel\/scopes/);
});
