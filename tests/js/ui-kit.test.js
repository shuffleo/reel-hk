import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  LAYOUTS,
  REPRESENTATIONS,
  VIEW_SETTING_DEFAULTS,
  getControlPolicy,
  isEmptyLayout,
  isLayoutCompatibleWithRepresentation,
  layoutNodes,
} from '../../site/assets/js/visualization-utils.js';
import { getRepresentationFilterVisibility } from '../../site/assets/js/label-utils.js';
import { colorizeToggleVisibility } from '../../site/assets/js/interaction-utils.js';

const root = join(fileURLToPath(new URL('../..', import.meta.url)));
const html = readFileSync(join(root, 'site/index.html'), 'utf8');
const main = readFileSync(join(root, 'site/assets/js/main.js'), 'utf8');

test('ui-kit is a space with an empty layout and no meshes', () => {
  assert.ok(REPRESENTATIONS.includes('ui-kit'));
  assert.ok(LAYOUTS.includes('empty'));
  assert.equal(isEmptyLayout('empty'), true);
  assert.equal(isEmptyLayout('analysis'), false);
  assert.equal(isLayoutCompatibleWithRepresentation('empty', 'ui-kit'), true);
  assert.equal(isLayoutCompatibleWithRepresentation('empty', 'video'), false);
  assert.equal(isLayoutCompatibleWithRepresentation('3d', 'ui-kit'), false);
  assert.deepEqual(layoutNodes([{ id: 'x' }], 'empty', { representation: 'ui-kit' }), []);
  assert.equal(VIEW_SETTING_DEFAULTS['ui-kit'].empty.thumbnailScale, 1);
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
  assert.deepEqual(getRepresentationFilterVisibility('ui-kit'), {
    showCategory: false,
    showLabel: false,
    showSource: false,
    showPipeline: false,
    showLabelSize: false,
    showSimilarityThreshold: false,
  });
  assert.deepEqual(colorizeToggleVisibility('ui-kit', 'empty'), {
    showColorizeSource: false,
    showColorizeCategory: false,
  });
});

test('welcome UI Kit button and Space radio are present', () => {
  assert.match(html, /id="ui-kit-button"[^>]*hidden/);
  assert.match(html, />UI Kit</);
  assert.match(html, /id="mode-ui-kit"/);
  assert.match(html, /value="ui-kit"/);
  assert.match(html, /id="ui-kit-layout-options"/);
  assert.match(html, /id="viz-empty"/);
  assert.match(main, /startApplication\('ui-kit'\)/);
  assert.match(main, /representation === 'ui-kit'/);
});
