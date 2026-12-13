import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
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
import {
  UI_KIT_LANES,
  UI_KIT_STRESS_ACTIONS,
  UI_KIT_STORAGE_KEY,
  laneAllowsStress,
  normalizeUiKitExperiment,
  readUiKitExperiment,
  writeUiKitExperiment,
} from '../../site/assets/js/ui-kit/registry.js';

const root = join(fileURLToPath(new URL('../..', import.meta.url)));
const html = readFileSync(join(root, 'site/index.html'), 'utf8');
const main = readFileSync(join(root, 'site/assets/js/main.js'), 'utf8');

function readTextTree(dir, match = /\.(js|css|html)$/) {
  const chunks = [];
  for (const name of readdirSync(dir, { withFileTypes: true })) {
    const next = join(dir, name.name);
    if (name.isDirectory()) chunks.push(readTextTree(next, match));
    else if (match.test(name.name)) chunks.push(readFileSync(next, 'utf8'));
  }
  return chunks.join('\n');
}

function readJsTree(dir) {
  return readTextTree(dir, /\.js$/);
}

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

test('UI Kit experiment bar lists nine lanes in order', () => {
  assert.match(html, /id="ui-kit-experiment-bar"[^>]*hidden/);
  const topbar = html.slice(
    html.indexOf('id="view-controls"'),
    html.indexOf('<!-- Filter Controls -->'),
  );
  assert.match(topbar, /id="ui-kit-experiment-bar"/);
  assert.match(topbar, /control-cluster-label">Experiment</);
  const barStart = html.indexOf('id="ui-kit-experiment-bar"');
  const barSlice = html.slice(barStart, html.indexOf('id="ui-kit-stage"'));
  const labels = [...barSlice.matchAll(/data-ui-kit-lane="([^"]+)"[^>]*>\s*([^<]+)/g)]
    .map((match) => [match[1], match[2].trim()]);
  assert.deepEqual(labels, [
    ['floaters', 'Floaters'],
    ['infinite', 'Infinite'],
    ['chrome', 'Chrome'],
    ['voxels', 'Voxels'],
    ['waves', 'Waves'],
    ['kinetic', 'Kinetic'],
    ['bloom', 'Bloom'],
    ['sort', 'Sort'],
    ['figma', 'Figma'],
  ]);
  assert.deepEqual(UI_KIT_LANES.map((lane) => lane.label), [
    'Floaters', 'Infinite', 'Chrome', 'Voxels', 'Waves', 'Kinetic', 'Bloom', 'Sort', 'Figma',
  ]);
  assert.match(html, /id="ui-kit-stress-morph-3d"/);
  assert.match(html, /id="ui-kit-stress-morph-scatter"/);
  assert.match(html, /id="ui-kit-stress-fade-3d"/);
  assert.match(html, /id="ui-kit-stress-fade-scatter"/);
  assert.match(html, />Morph 3D</);
  assert.match(html, />Morph Scatter</);
  assert.match(html, />Fade 3D</);
  assert.match(html, />Fade Scatter</);
});

test('ui.uiKitExperiment persists the last lane outside viewSettings.v3', () => {
  assert.equal(UI_KIT_STORAGE_KEY, 'ui.uiKitExperiment');
  assert.equal(normalizeUiKitExperiment('waves'), 'waves');
  assert.equal(normalizeUiKitExperiment('nope'), 'floaters');
  const storage = new Map();
  const fake = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
  };
  assert.equal(readUiKitExperiment(fake), 'floaters');
  assert.equal(writeUiKitExperiment('kinetic', fake), 'kinetic');
  assert.equal(storage.get(UI_KIT_STORAGE_KEY), 'kinetic');
  assert.equal(readUiKitExperiment(fake), 'kinetic');
  assert.equal(laneAllowsStress('infinite'), true);
  assert.equal(laneAllowsStress('waves'), true);
  assert.equal(laneAllowsStress('kinetic'), true);
  assert.equal(laneAllowsStress('floaters'), false);
  assert.equal(laneAllowsStress('chrome'), false);
  assert.deepEqual(UI_KIT_STRESS_ACTIONS.map((action) => action.id), [
    'morph-3d', 'morph-scatter', 'fade-3d', 'fade-scatter',
  ]);
  assert.doesNotMatch(main, /ui\.viewSettings\.v3.*uiKitExperiment/);
});

test('leaving UI Kit unmounts the experiment before Video Embedding meshes', () => {
  assert.match(main, /function unmountUiKitExperiment/);
  assert.match(main, /space-ui-kit/);
  assert.match(main, /leaveUiKitToVideoEmbedding/);
  assert.match(main, /createUiKitController/);
  const css = readFileSync(join(root, 'site/assets/css/styles.css'), 'utf8');
  assert.match(css, /#ui-kit-experiment-bar\[hidden\]/);
  assert.match(css, /body\.space-ui-kit/);
  assert.match(css, /\.view-controls\.panel-minimized #ui-kit-experiment-bar/);
  assert.match(css, /--ui-kit-stage-top/);
  assert.match(main, /function syncUiKitStageOffset/);
  assert.match(main, /onBarLayout: syncUiKitStageOffset/);
  assert.doesNotMatch(css, /#ui-kit-experiment-bar\s*\{[^}]*position:\s*fixed/);
});

test('each UI Kit lane mounter is registered and named in source', () => {
  const lanes = readFileSync(join(root, 'site/assets/js/ui-kit/lanes.js'), 'utf8');
  const chromeJs = readJsTree(join(root, 'site/assets/experiments/chrome/_next'));
  const bloom = readFileSync(join(root, 'site/assets/experiments/bloom/index.html'), 'utf8');
  const sort = readFileSync(join(root, 'site/assets/experiments/sort/index.html'), 'utf8');
  const figma = readFileSync(join(root, 'site/assets/experiments/figma/index.html'), 'utf8');
  const figmaJs = readJsTree(join(root, 'site/assets/experiments/figma/assets'));
  assert.match(lanes, /export async function mountFloaters/);
  assert.match(lanes, /export async function mountInfinite/);
  assert.match(lanes, /assets\/experiments\/infinite\/index\.html/);
  assert.match(lanes, /export async function mountChrome/);
  assert.match(chromeJs, /ui-kit-sidebar/);
  assert.match(chromeJs, /ui-kit-minimap/);
  assert.match(chromeJs, /ui-kit-bottom-bar/);
  assert.match(chromeJs, /ui-kit-filters/);
  assert.match(chromeJs, /ui-kit-thumb-field/);
  assert.match(lanes, /export async function mountWaves/);
  assert.match(lanes, /Experiment 4/);
  assert.match(lanes, /id: 'ui-kit-waves-toggle'/);
  assert.match(lanes, /export async function mountKinetic/);
  assert.match(lanes, /Tower/);
  assert.match(lanes, /assets\/experiments\/kinetic\/spiral\//);
  assert.match(lanes, /export async function mountVoxels/);
  assert.match(lanes, /Codrops drop/);
  assert.match(lanes, /export async function mountBloom/);
  assert.match(bloom, /PixelateEffect\(\{ size: 10 \}\)/);
  assert.match(lanes, /export async function mountSort/);
  assert.match(sort, /id="ui-kit-sort-enter"/);
  assert.match(lanes, /Production focusOnMesh stays on the explorer motion driver/);
  assert.doesNotMatch(lanes, /activateFocusOnObject/);
  assert.match(lanes, /export async function mountFigma/);
  assert.match(figmaJs, /Warp:\{make/);
  assert.match(figma, /id="ui-kit-figma-glsl"/);
  assert.match(lanes, /ui-kit-experiment-frame/);
});

test('UI Kit islands match the requested dark stage, media, and controls', () => {
  const infinite = readTextTree(join(root, 'site/assets/experiments/infinite'));
  const waves = readTextTree(join(root, 'site/assets/experiments/waves'));
  const chrome = readTextTree(join(root, 'site/assets/experiments/chrome'));
  const bloom = readFileSync(join(root, 'site/assets/experiments/bloom/index.html'), 'utf8');
  const sort = readFileSync(join(root, 'site/assets/experiments/sort/index.html'), 'utf8');
  const figmaJs = readJsTree(join(root, 'site/assets/experiments/figma/assets'));
  const taste = readFileSync(join(root, 'site/assets/experiments/voxels/taste.html'), 'utf8');
  const voxelsJs = readJsTree(join(root, 'site/assets/experiments/voxels/assets/js'));
  const lanes = readFileSync(join(root, 'site/assets/js/ui-kit/lanes.js'), 'utf8');

  assert.match(infinite, /#121212/);
  assert.match(waves, /#121212/);
  assert.match(chrome, /#121212/);
  assert.match(bloom, /assets\/experiments\/clips\/gai0001\.webm/);
  assert.match(sort, /id="sort-a"/);
  assert.match(sort, /id="sort-b"/);
  assert.match(sort, /id="ui-kit-sort-enter"/);
  assert.match(sort, /#ui-kit-sort-hud[\s\S]*z-index:\s*10010/);
  assert.doesNotMatch(sort, /lenis|scroll-cue/);
  assert.match(figmaJs, /AI gai0001/);
  assert.match(figmaJs, /AI gai0005/);
  assert.match(figmaJs, /Human pev0001/);
  assert.match(figmaJs, /Human pev0005/);
  assert.match(figmaJs, /AI gai0001 still/);
  assert.doesNotMatch(figmaJs, /Upload image/);
  assert.match(taste, /assets\/images\/thumbnails\/gai0001\.jpg/);
  assert.match(taste, /assets\/images\/thumbnails\/participants\/pev0001\.jpg/);
  assert.match(taste, /taste-card/);
  assert.doesNotMatch(taste, /footertaste/);
  assert.match(voxelsJs, /assets\/experiments\/clips\/gai0001\.webm/);
  assert.match(voxelsJs, /this\.handleMainAction\(\)/);
  assert.match(lanes, /kinetic: 'assets\/experiments\/kinetic\/'/);
  const kineticJs = readJsTree(join(root, 'site/assets/experiments/kinetic/_next'));
  assert.match(kineticJs, /\/assets\/experiments\/kinetic\/banner\.jpg/);
  assert.match(kineticJs, /\/assets\/experiments\/kinetic\/paper\.glb/);
  assert.match(kineticJs, /\/assets\/experiments\/kinetic\/spiral\.glb/);
  assert.doesNotMatch(kineticJs, /\(0,\w+\.\w+\)\("\/banner\.jpg"\)/);
  const kineticCss = readTextTree(join(root, 'site/assets/experiments/kinetic/_next/static/css'));
  assert.match(kineticCss, /--color-background:#000/);
  assert.match(kineticCss, /background-color:#000/);
});
