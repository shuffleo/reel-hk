import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('../..', import.meta.url)));
const html = readFileSync(join(root, 'site/index.html'), 'utf8');

test('topbar uses two rows and keeps focus audio beside layout actions', () => {
  const topbarStart = html.indexOf('<div class="view-controls"');
  const topbarEnd = html.indexOf('<!-- Filter Controls -->');
  const topbar = html.slice(topbarStart, topbarEnd);

  assert.ok(topbar.includes('id="view-controls-toggle"'));
  assert.ok(topbar.includes('control-row-space'));
  assert.ok(topbar.includes('control-row-layout'));
  assert.ok(topbar.includes('id="focus-unmute-button"'));
  assert.ok(topbar.indexOf('id="focus-unmute-button"') > topbar.indexOf('control-row-layout'));
  assert.ok(!topbar.includes('<span class="view-controls-title">Explore</span>'));
  assert.ok(topbar.includes('data-icon="orbit"'));
  assert.ok(topbar.includes('data-icon="fit"'));
  assert.ok(topbar.includes('data-icon="volume-mute"'));
  assert.ok(topbar.indexOf('id="view-controls-toggle"') < topbar.indexOf('id="space-control-group"'));
  assert.equal(html.lastIndexOf('id="focus-unmute-button"') < html.indexOf('<!-- JS Libraries'), true);
});

test('all icon placeholders use the shared icon class', () => {
  const placeholders = [...html.matchAll(/<span([^>]+)data-icon="[^"]+"/g)];
  assert.ok(placeholders.length > 0);
  placeholders.forEach(([, attributes]) => {
    assert.match(attributes, /class="[^"]*\bui-icon\b/);
  });
});

test('topbar content has an explicit hidden-state override', () => {
  const css = readFileSync(join(root, 'site/assets/css/styles.css'), 'utf8');
  assert.match(css, /\.view-controls-content\[hidden\]\s*\{\s*display:\s*none\s*!important;/);
});

test('focused HUD uses a viewport gradient and compact metadata grid', () => {
  const css = readFileSync(join(root, 'site/assets/css/styles.css'), 'utf8');
  const hoverDetailStart = css.indexOf('#hover-detail {');
  const hoverDetailEnd = css.indexOf('#hover-detail.is-visible');
  const hoverDetail = css.slice(hoverDetailStart, hoverDetailEnd);
  assert.doesNotMatch(hoverDetail, /transform\s*:/);
  assert.match(
    css,
    /\.hover-detail-gradient\s*\{[\s\S]*position:\s*fixed;[\s\S]*left:\s*0;[\s\S]*right:\s*0;/,
  );
  assert.match(
    css,
    /body\.focus-active #hover-detail-lines\s*\{[\s\S]*display:\s*grid;[\s\S]*grid-template-columns:\s*repeat\(2/,
  );
});

test('label HUD tiles preview muted video without becoming focus targets', () => {
  const main = readFileSync(join(root, 'site/assets/js/main.js'), 'utf8');
  const css = readFileSync(join(root, 'site/assets/css/styles.css'), 'utf8');
  assert.match(main, /shouldAttachHtmlVideoPreview/);
  assert.match(main, /#view-controls, #filter-controls, #navigation-controls, #hover-detail/);
  assert.match(main, /hoverDetailPreviewVideo/);
  assert.match(css, /\.hover-detail-thumbnail\s*\{[\s\S]*pointer-events:\s*auto;/);
  assert.match(css, /\.hover-detail-thumbnail-video\s*\{/);
  assert.match(css, /\.hover-detail-thumbnail:hover\s*\{[\s\S]*scale\(1\.12\)/);
});

test('object sizing has one screen-relative calibration path', () => {
  const main = readFileSync(join(root, 'site/assets/js/main.js'), 'utf8');
  assert.match(main, /worldHeightForScreenPixels/);
  assert.match(main, /function applyScreenRelativeObjectScales/);
  assert.match(main, /focusActive\s*\|\|\s*focusTransitioning/);
});

test('BEAMS titles fade after the existing label transition', () => {
  const main = readFileSync(join(root, 'site/assets/js/main.js'), 'utf8');
  assert.match(main, /beamsTitleSize/);
  assert.match(main, /opacity: 0/);
  assert.match(main, /fadeBeamsHeadersIn\(\{\s*delay: animate \? duration : 0/);
  assert.match(main, /options\.headerHeight = settings\.beamsTitleSize \* 2/);
});

test('navigation controls use icon placeholders with accessible labels', () => {
  const navigationStart = html.indexOf('id="navigation-controls"');
  const navigationEnd = html.indexOf('<!-- WebGL canvas', navigationStart);
  const navigation = html.slice(navigationStart, navigationEnd);

  ['zoom-out', 'zoom-in', 'arrow-up', 'arrow-left', 'arrow-down', 'arrow-right', 'fit']
    .forEach((icon) => assert.ok(navigation.includes(`data-icon="${icon}"`)));
  ['Zoom out', 'Zoom in', 'Pan up', 'Pan left', 'Pan down', 'Pan right']
    .forEach((label) => assert.ok(navigation.includes(`aria-label="${label}"`)));
});

test('Explore groups filters and design controls into accordions', () => {
  assert.ok(html.includes('id="filter-settings" class="sidebar-accordion"'));
  assert.ok(html.includes('id="design-settings" class="sidebar-accordion"'));
  const filterStart = html.indexOf('id="filter-settings"');
  const filterEnd = html.indexOf('</details>', filterStart);
  const filter = html.slice(filterStart, filterEnd);
  assert.ok(filter.includes('id="category-filter"'));
  assert.ok(filter.includes('id="pipeline-filter"'));
  assert.ok(filter.includes('id="filtered-count"'));
  const designStart = html.indexOf('id="design-settings"');
  const designEnd = html.indexOf('</details>', designStart);
  const design = html.slice(designStart, designEnd);
  ['thumbnail-scale-slider', 'grid-gap-slider', 'scatter-scale-slider',
    'beams-title-size-slider', 'similarity-threshold-slider',
    'similarity-dim-slider', 'crosshair-toggle']
    .forEach((id) => assert.ok(design.includes(`id="${id}"`)));
});

test('Stats.js is vendored and mounted inside Debug only', () => {
  const statsScript = 'assets/vendor/stats.min.js';
  const main = readFileSync(join(root, 'site/assets/js/main.js'), 'utf8');
  const css = readFileSync(join(root, 'site/assets/css/styles.css'), 'utf8');
  assert.ok(html.includes(`<script src="${statsScript}"></script>`));
  assert.ok(html.indexOf(statsScript) < html.indexOf('assets/js/main.js'));
  assert.ok(html.includes('id="debug-section"'));
  assert.ok(!html.includes('id="debug-stats"'));
  const statsSource = readFileSync(join(root, 'site', statsScript), 'utf8');
  assert.match(statsSource, /stats\.js/);
  assert.match(
    readFileSync(join(root, 'site/assets/vendor/stats.js.LICENSE.txt'), 'utf8'),
    /MIT/i,
  );
  assert.match(main, /new globalThis\.Stats\.Panel\('Objects'/);
  assert.match(main, /statsMonitor\.dom\.children\.length < 3/);
  assert.match(main, /DEBUG_LOG_LIMIT = 25/);
  assert.match(main, /debugContent\.childElementCount >= DEBUG_LOG_LIMIT/);
  assert.match(main, /'pointerdown'/);
  assert.match(main, /button, input, select, summary, canvas/);
  assert.match(css, /\.stats-js-panel\s*\{[\s\S]*grid-template-columns:\s*repeat\(2/);
  assert.match(css, /#debug-content\s*\{[\s\S]*max-height:\s*220px/);
});
