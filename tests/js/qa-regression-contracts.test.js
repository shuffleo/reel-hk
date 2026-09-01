import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { VIEW_SETTING_DEFAULTS } from '../../site/assets/js/visualization-utils.js';

const root = join(fileURLToPath(new URL('../..', import.meta.url)));
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const workflow = readFileSync(join(root, '.github/workflows/test.yml'), 'utf8');
const analysisUi = readFileSync(join(root, 'scripts/check_analysis_ui.mjs'), 'utf8');
const hoverUi = readFileSync(join(root, 'scripts/check_hover_preview_ui.mjs'), 'utf8');
const focusVideoUi = readFileSync(join(root, 'scripts/check_focus_video_ui.mjs'), 'utf8');
const pixelProjectionTest = readFileSync(
  join(root, 'tests/python/test_build_pixel_projection.py'),
  'utf8',
);
const welcomeLoad = readFileSync(join(root, 'site/assets/js/welcome-load.js'), 'utf8');
const main = readFileSync(join(root, 'site/assets/js/main.js'), 'utf8');
const html = readFileSync(join(root, 'site/index.html'), 'utf8');

test('CI npm test stays unit-only; Playwright hover/analysis/focus must run as ui jobs', () => {
  assert.equal(pkg.scripts.test, 'npm run test:js && npm run test:py');
  assert.match(pkg.scripts['test:ui'], /test:hover-ui/);
  assert.match(pkg.scripts['test:ui'], /test:analysis-ui/);
  assert.match(pkg.scripts['test:ui'], /test:xy-ui/);
  assert.match(pkg.scripts['test:ui'], /test:focus-video-ui/);
  assert.match(pkg.scripts['test:ui'], /test:welcome-ui/);
  assert.match(pkg.scripts['test:ui'], /test:ui-kit-ui/);
  assert.equal(
    pkg.scripts['test:ci-ui'],
    'npm run test:hover-ui && npm run test:analysis-ui && npm run test:xy-ui && npm run test:focus-video-ui && npm run test:ui-kit-ui',
  );
  assert.match(workflow, /npm run test:ci-ui/);
  assert.match(workflow, /playwright install --with-deps chromium/);
});

test('analysis space-switch UI check leaves Pixel Analysis for Video and Text', () => {
  assert.match(analysisUi, /label\[for="mode-video"\]/);
  assert.match(analysisUi, /label\[for="mode-label"\]/);
  assert.match(analysisUi, /Analysis stayed up after Video Embedding/);
  assert.match(analysisUi, /Analysis stayed up after Text Embedding/);
  assert.match(analysisUi, /WebGL canvas stayed hidden after leaving Analysis/);
  assert.match(main, /analysisLayoutShouldExit\(previousLayout, nextLayout\)/);
  assert.match(main, /function exitAnalysisLayout/);
});

test('hover preview interaction check moves the pointer and waits for playback', () => {
  assert.match(hoverUi, /page\.mouse\.move/);
  assert.match(hoverUi, /video\.currentTime > 0\.5/);
  assert.match(hoverUi, /!video\.paused/);
  assert.match(hoverUi, /Video Embedding after leaving Analysis/);
  assert.match(hoverUi, /phy0001/);
  assert.match(hoverUi, /Hover preview stretched WebM/);
  assert.match(hoverUi, /padded still/);
  assert.match(main, /cacheBustedThumbnailPath/);
  assert.match(main, /videoWidth: video.videoWidth/);
  assert.match(welcomeLoad, /cache: 'no-store'/);
  assert.match(welcomeLoad, /Range: 'bytes=0-1'/);
  assert.doesNotMatch(welcomeLoad, /HTTP-cache video prefetch/);
});

test('focus CLOSEST VIDEO header must fade in after the focus animation', () => {
  assert.match(focusVideoUi, /textContent !== 'CLOSEST VIDEO'/);
  assert.match(focusVideoUi, /opacity > 0\.9/);
  assert.match(focusVideoUi, /video-scope-panel/);
  assert.match(focusVideoUi, /data-scope="parade"/);
  assert.match(main, /fadeFocusRelatedHeaderIn\(\{\s*delay: FOCUS_TRANSITION_DURATION/);
  assert.match(main, /fadeBeamsHeadersIn\(\{\s*delay: animate \? duration : 0/);
  assert.match(main, /function syncVideoScopePanel/);
  assert.match(main, /ui\.videoScope/);
});

test('high-risk Fit and Pixel rebuild contracts stay on frozen extents and temp dirs', () => {
  assert.match(main, /layoutFitHalfWidth/);
  assert.match(main, /updateLayoutFit: false/);
  assert.match(pixelProjectionTest, /tempfile\.TemporaryDirectory/);
  assert.match(pixelProjectionTest, /output_root=Path\(tmp1\)/);
  assert.doesNotMatch(
    pixelProjectionTest,
    /build_pixel_artifacts\(ROOT\)\s*$/m,
  );
});

test('UI Kit experiment bar ids are locked in the shell', () => {
  const registry = readFileSync(join(root, 'site/assets/js/ui-kit/registry.js'), 'utf8');
  assert.match(html, /id="ui-kit-experiment-bar"/);
  assert.match(html, /id="view-controls"[\s\S]*id="ui-kit-experiment-bar"/);
  assert.match(html, /id="ui-kit-lane-floaters"/);
  assert.match(html, /id="ui-kit-stage"/);
  assert.match(html, /id="ui-kit-notes"/);
  assert.match(main, /function unmountUiKitExperiment/);
  assert.match(registry, /ui\.uiKitExperiment/);
});

test('new layout IDs keep radio order, topbar locale, and locked BEAMS within-gap', () => {
  const scatter = html.indexOf('id="viz-2d-scatter"');
  const xy = html.indexOf('id="viz-xy-axis"');
  const analysis = html.indexOf('id="viz-analysis"');
  assert.ok(scatter >= 0 && xy > scatter && analysis > xy);
  const panelStart = html.indexOf('id="analysis-panel"');
  const panelEnd = html.indexOf('</section>', panelStart);
  const panel = html.slice(panelStart, panelEnd);
  assert.doesNotMatch(panel, /analysis-locale/);
  assert.match(html, /id="analysis-locale-cluster"/);
  assert.match(html, /class="topbar-actions"/);
  const topbar = html.slice(
    html.indexOf('class="topbar-actions"'),
    html.indexOf('id="analysis-locale-cluster"') + 80,
  );
  assert.match(topbar, /id="analysis-locale-cluster"/);
  assert.equal(VIEW_SETTING_DEFAULTS.beams.video.beamsWithinGridGap, 2);
  assert.equal(VIEW_SETTING_DEFAULTS.beams.video.beamsHeaderGap, 12);
  assert.equal(VIEW_SETTING_DEFAULTS['video-pixel']['xy-axis'].scatterScale, 20);
  assert.equal(VIEW_SETTING_DEFAULTS['video-pixel']['xy-axis'].thumbnailScale, 0.2);
});
