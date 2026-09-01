import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('../..', import.meta.url)));
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const workflow = readFileSync(join(root, '.github/workflows/test.yml'), 'utf8');
const analysisUi = readFileSync(join(root, 'scripts/check_analysis_ui.mjs'), 'utf8');
const hoverUi = readFileSync(join(root, 'scripts/check_hover_preview_ui.mjs'), 'utf8');
const focusVideoUi = readFileSync(join(root, 'scripts/check_focus_video_ui.mjs'), 'utf8');
const beamsUi = readFileSync(join(root, 'scripts/check_beams_hover_ui.mjs'), 'utf8');
const pixelProjectionTest = readFileSync(
  join(root, 'tests/python/test_build_pixel_projection.py'),
  'utf8',
);
const welcomeLoad = readFileSync(join(root, 'site/assets/js/welcome-load.js'), 'utf8');
const main = readFileSync(join(root, 'site/assets/js/main.js'), 'utf8');

test('CI npm test stays unit-only; Playwright hover/analysis/focus must run as ui jobs', () => {
  assert.equal(pkg.scripts.test, 'npm run test:js && npm run test:py');
  assert.match(pkg.scripts['test:ui'], /test:hover-ui/);
  assert.match(pkg.scripts['test:ui'], /test:analysis-ui/);
  assert.match(pkg.scripts['test:ui'], /test:focus-video-ui/);
  assert.equal(
    pkg.scripts['test:ci-ui'],
    'npm run test:hover-ui && npm run test:analysis-ui && npm run test:focus-video-ui && npm run test:beams-ui',
  );
  assert.match(workflow, /npm run test:ci-ui/);
  assert.match(workflow, /playwright install --with-deps chromium/);
  assert.match(pkg.scripts['test:ci-ui'], /test:beams-ui/);
  assert.match(focusVideoUi, /focus-zoom-80/);
  assert.match(focusVideoUi, /focus-zoom-1500/);
  assert.match(beamsUi, /BEAMS Video thumbs overlapped/);
  assert.match(hoverUi, /phy0001/);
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
  assert.match(welcomeLoad, /cache: 'no-store'/);
  assert.match(welcomeLoad, /Range: 'bytes=0-1'/);
  assert.doesNotMatch(welcomeLoad, /HTTP-cache video prefetch/);
});

test('focus CLOSEST VIDEO header must fade in after the focus animation', () => {
  assert.match(focusVideoUi, /textContent !== 'CLOSEST VIDEO'/);
  assert.match(focusVideoUi, /opacity > 0\.9/);
  assert.match(main, /fadeFocusRelatedHeaderIn\(\{\s*delay: FOCUS_TRANSITION_DURATION/);
  assert.match(main, /fadeBeamsHeadersIn\(\{\s*delay: animate \? duration : 0/);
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
