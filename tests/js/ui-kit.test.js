import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { Color } from 'three';

import { createUiKitController, UI_KIT_STORAGE_KEY } from '../../site/assets/js/ui-kit/bar.js';
import {
  getControlPolicy,
  isLayoutCompatibleWithRepresentation,
  layoutNodes,
} from '../../site/assets/js/visualization-utils.js';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');
const html = read('site/index.html');

test('UI Kit has an empty layout with no meshes, Orbit, or Fit', () => {
  assert.equal(isLayoutCompatibleWithRepresentation('empty', 'ui-kit'), true);
  assert.equal(isLayoutCompatibleWithRepresentation('empty', 'video'), false);
  assert.equal(isLayoutCompatibleWithRepresentation('3d', 'ui-kit'), false);
  assert.deepEqual(layoutNodes([{ id: 'x' }], 'empty', { representation: 'ui-kit' }), []);
  assert.deepEqual(getControlPolicy('empty', true), {
    showOrbit: false,
    showFit: false,
    enableRotate: false,
    enablePan: false,
    enableZoom: false,
    screenSpacePanning: true,
    primaryMouseAction: 'pan',
    autoRotate: false,
  });
});

test('welcome and Space controls still open the Floaters-only UI Kit', () => {
  assert.match(html, /id="ui-kit-button"[^>]*hidden/);
  assert.match(html, /id="mode-ui-kit"[^>]*value="ui-kit"/);
  assert.match(html, /id="viz-empty"/);
  assert.match(read('site/assets/js/main.js'), /startApplication\('ui-kit'\)/);
  const topbar = html.slice(html.indexOf('id="view-controls"'), html.indexOf('<!-- Filter Controls -->'));
  assert.match(topbar, /id="ui-kit-experiment-bar"[^>]*hidden/);
  assert.deepEqual(
    [...html.matchAll(/data-ui-kit-lane="([^"]+)"[^>]*>([^<]+)/g)].map(([, id, label]) => [id, label]),
    [['floaters', 'Floaters']],
  );
  assert.doesNotMatch(html, /<iframe\b|ui-kit-stress|ui-kit-stage/);
  const css = read('site/assets/css/styles.css');
  assert.match(css, /\.view-controls\.panel-minimized #ui-kit-experiment-bar/);
  assert.doesNotMatch(css, /#ui-kit-experiment-bar\s*\{[^}]*position:\s*fixed/);
});

test('Floaters replaces a stored demo choice and restores the scene on exit', () => {
  const barEl = { hidden: true };
  const notesEl = { hidden: true };
  const body = { dataset: {} };
  const scene = { background: null };
  assert.equal(UI_KIT_STORAGE_KEY, 'ui.uiKitExperiment');
  const values = new Map([[UI_KIT_STORAGE_KEY, 'waves']]);
  const storage = { setItem: (key, value) => values.set(key, value) };
  const uiKit = createUiKitController({ barEl, notesEl, body, scene, THREE: { Color }, storage });

  uiKit.show();
  uiKit.show();
  assert.equal(scene.background.getHex(), 0x121212);
  assert.equal(body.dataset.uiKitLane, 'floaters');
  assert.equal(values.get(UI_KIT_STORAGE_KEY), 'floaters');
  assert.equal(barEl.hidden, false);
  assert.equal(notesEl.hidden, false);
  uiKit.hide();
  uiKit.hide();
  assert.equal(scene.background, null);
  assert.equal(body.dataset.uiKitLane, undefined);
  assert.equal(barEl.hidden, true);
  assert.equal(notesEl.hidden, true);

  const previous = new Color(0x101010);
  scene.background = previous;
  uiKit.show();
  uiKit.hide();
  assert.equal(scene.background, previous);
});

test('blocked storage does not prevent mounting or leaving Floaters', () => {
  const body = { dataset: {} };
  const uiKit = createUiKitController({
    body,
    scene: { background: null },
    THREE: { Color },
    storage: { setItem() { throw new Error('Storage blocked'); } },
  });
  uiKit.show();
  assert.equal(body.dataset.uiKitLane, 'floaters');
  uiKit.hide();
  assert.equal(body.dataset.uiKitLane, undefined);
});
