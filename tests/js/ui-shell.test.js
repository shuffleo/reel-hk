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
  assert.ok(topbar.includes('id="analysis-locale-cluster"'));
  assert.ok(topbar.includes('id="analysis-locale-en"'));
  assert.ok(topbar.includes('id="analysis-locale-zh"'));
  assert.ok(topbar.includes('繁中'));
  assert.ok(topbar.includes('id="ui-kit-experiment-bar"'));
  assert.ok(topbar.includes('>Experiment</span>'));
  assert.ok(topbar.indexOf('id="analysis-locale-cluster"') > topbar.indexOf('id="fit-view-button"'));
  assert.equal(html.includes('id="analysis-locale-cluster"')
    && html.indexOf('id="analysis-locale-cluster"') < html.indexOf('id="analysis-panel"'), true);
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
  assert.match(css, /\.topbar-action\[hidden\]\s*\{\s*display:\s*none;/);
});

test('panel toggles use plus when minimized and minus when expanded', () => {
  const main = readFileSync(join(root, 'site/assets/js/main.js'), 'utf8');
  assert.match(main, /renderIcon\(icon, minimized \? 'plus' : 'minus'\)/);
  assert.ok(html.includes('id="view-controls-toggle"'));
  assert.match(
    html.slice(html.indexOf('id="view-controls-toggle"'), html.indexOf('id="view-controls-toggle"') + 800),
    /data-icon="minus"/,
  );
  assert.match(
    html.slice(html.indexOf('id="filter-panel-toggle"'), html.indexOf('id="filter-panel-toggle"') + 700),
    /data-icon="plus"/,
  );
  assert.match(
    html.slice(html.indexOf('id="navigation-panel-toggle"'), html.indexOf('id="navigation-panel-toggle"') + 800),
    /data-icon="plus"/,
  );
});

test('motion tokens and chrome type floors are defined', () => {
  const css = readFileSync(join(root, 'site/assets/css/styles.css'), 'utf8');
  const main = readFileSync(join(root, 'site/assets/js/main.js'), 'utf8');
  assert.match(css, /--motion-duration-fast:\s*160ms;/);
  assert.match(css, /--motion-duration-ui:\s*220ms;/);
  assert.match(css, /--motion-duration-panel:\s*320ms;/);
  assert.match(css, /--motion-ease-out:\s*cubic-bezier\(0\.22, 1, 0\.36, 1\)/);
  assert.match(css, /--ui-font-size:\s*12px;/);
  assert.match(css, /--ui-font-size-label:\s*14px;/);
  assert.match(css, /\.control-cluster-label\s*\{[\s\S]*font-size:\s*var\(--ui-font-size\)/);
  assert.match(main, /FOCUS_TRANSITION_DURATION = MOTION\.focusMs/);
  assert.match(main, /ui\.viewSettings\.v3/);
});

test('HUD uses a two-column metadata grid at rest', () => {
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
    /#hover-detail-lines\s*\{[\s\S]*display:\s*grid;[\s\S]*grid-template-columns:\s*repeat\(2/,
  );
  assert.match(css, /\.hover-detail-content\[data-hud-kind="label"\]/);
  assert.match(css, /\.hover-detail-thumbnails\s*\{[\s\S]*overflow-x:\s*auto;/);
  assert.match(html, /class="hover-detail-copy"/);
  assert.match(html, /id="video-scope-panel"/);
  assert.match(css, /#video-scope-panel[\s\S]*pointer-events:\s*auto/);
  assert.match(css, /grid-template-columns:\s*minmax\(0,\s*1fr\)\s*200px/);
});

test('label HUD tiles preview muted video without becoming focus targets', () => {
  const main = readFileSync(join(root, 'site/assets/js/main.js'), 'utf8');
  const css = readFileSync(join(root, 'site/assets/css/styles.css'), 'utf8');
  assert.match(main, /shouldAttachHtmlVideoPreview/);
  assert.match(main, /#view-controls, #filter-controls, #navigation-controls, #hover-detail, #ui-kit-experiment-bar, #ui-kit-stage, #ui-kit-notes/);
  assert.match(main, /hoverDetailPreviewVideo/);
  assert.match(css, /\.hover-detail-thumbnail\s*\{[\s\S]*pointer-events:\s*auto;/);
  assert.match(css, /\.hover-detail-thumbnail-video\s*\{/);
  assert.match(css, /\.hover-detail-thumbnail:hover[\s\S]*scale\(1\.12\)/);
  assert.match(css, /\.hover-detail-thumbnails\s*\{[\s\S]*overflow-x:\s*auto;/);
  assert.match(css, /\.hover-detail-thumbnail\.is-previewing/);
  assert.match(css, /\.hover-detail-thumbnail\s*\{[^}]*border:\s*0;/);
  assert.match(css, /\.hover-detail-thumbnail\s*\{[^}]*border-radius:\s*0;/);
  assert.doesNotMatch(css, /\.hover-detail-thumbnail\s*\{[^}]*border:\s*1px/);
  assert.doesNotMatch(css, /\.hover-detail-thumbnail\s*\{[^}]*border-radius:\s*[1-9]/);
});

test('text focus keeps similarity badges, hides ribbons, and names closest labels', () => {
  const main = readFileSync(join(root, 'site/assets/js/main.js'), 'utf8');
  assert.doesNotMatch(main, /focusRibbon: true/);
  assert.doesNotMatch(main, /function orientFocusRibbon/);
  assert.match(main, /screenWorldHeight\(28\)/);
  assert.match(main, /focusPresentationForViewport/);
  assert.match(main, /focusRelatedHeaderCopy/);
  assert.match(main, /focusBadgePosition/);
  assert.match(main, /dismissFocusOverlays/);
  assert.match(main, /MOTION_EASE\[MOTION\.overlayEase\]/);
  assert.match(main, /hoveredMesh \|\| highlightedMesh/);
  assert.match(main, /material\.depthTest = false/);
  assert.match(main, /MOTION_EASE\[MOTION\.focusEase\]/);
  assert.match(html, /id="focus-related-header"/);
  assert.match(html, /最多三個最相關/);
  assert.doesNotMatch(html, /四個最相關影片/);
});

test('leaving Pixel Analysis tears down the panel and closest headers fade after focus', () => {
  const main = readFileSync(join(root, 'site/assets/js/main.js'), 'utf8');
  const css = readFileSync(join(root, 'site/assets/css/styles.css'), 'utf8');
  assert.match(main, /fadeFocusRelatedHeaderIn\(\{\s*delay: FOCUS_TRANSITION_DURATION/);
  assert.match(main, /analysisLayoutShouldExit\(previousLayout, nextLayout\)/);
  assert.match(main, /function exitAnalysisLayout/);
  assert.match(main, /applyAnalysisCopy/);
  assert.match(main, /syncAnalysisLocaleCluster/);
  assert.doesNotMatch(main, /createLocaleCluster/);
  assert.doesNotMatch(html, /id="analysis-panel"[^>]*>[\s\S]*id="analysis-locale-cluster"/);
  assert.match(main, /document\.body\.classList\.contains\('analysis-layout'\)/);
  assert.match(main, /createHoverPreviewVideo/);
  assert.match(main, /shouldHandlePreviewMediaError/);
  assert.match(main, /renderer\.setSize\(window\.innerWidth, window\.innerHeight\)/);
  assert.match(css, /#focus-related-header\s*\{[^}]*opacity:\s*0/);
});

test('object sizing has one screen-relative calibration path', () => {
  const main = readFileSync(join(root, 'site/assets/js/main.js'), 'utf8');
  assert.match(main, /worldHeightForScreenPixels/);
  assert.match(main, /function applyScreenRelativeObjectScales/);
  assert.match(main, /focusActive\s*\|\|\s*focusTransitioning/);
  assert.doesNotMatch(main, /spaceEntranceActive/);
  assert.doesNotMatch(main, /function maybePlaySpaceEntrance/);
  assert.doesNotMatch(main, /visitedSpaces/);
  assert.match(main, /ensureExplorerData/);
  assert.doesNotMatch(main, /MOTION\.entranceStartScale/);
  assert.doesNotMatch(main, /waitForEntranceMaps/);
  assert.match(main, /minDistanceForMaxZoom\(distance\)/);
  assert.match(main, /controls\.minDistance = Math\.min\(minimumZoom, controls\.maxDistance\)/);
  assert.match(main, /function applySeededLayoutPositions/);
  assert.match(main, /layoutFitHalfWidth/);
  assert.match(main, /function fitHalvesForObject/);
  assert.match(main, /updateLayoutFit: false/);
  assert.doesNotMatch(main, /skipPixelRefit/);
  assert.match(main, /duration = MOTION\.layoutMs/);
  assert.match(main, /MOTION_EASE\[MOTION\.layoutEase\]/);
  assert.match(main, /configureCanvasTexture/);
  assert.match(main, /generateMipmaps = false/);
  assert.doesNotMatch(main, /0x555555/);
  assert.match(main, /placeholderTextureForVideo/);
  assert.match(main, /meshTintFromImageplotMeans/);
  assert.match(main, /thumbnail-placeholders\.v1\.json/);
});

test('BEAMS titles fade after the existing label transition', () => {
  const main = readFileSync(join(root, 'site/assets/js/main.js'), 'utf8');
  assert.match(main, /beamsTitleSize/);
  assert.match(main, /opacity: 0/);
  assert.match(main, /fadeBeamsHeadersIn\(\{\s*delay: animate \? duration : 0/);
  assert.match(main, /isTaxonomyLayout\(viewState\.layout\)/);
  assert.match(main, /beamsVideoKeywordHoverContext/);
  assert.match(html, /beams-title-size-value"[^>]*>34px/);
  assert.match(html, /beams-inter-gap-value"[^>]*>16</);
  assert.match(main, /options\.headerHeight = settings\.beamsTitleSize \* 2/);
  assert.match(main, /options\.headerGap = Number\.isFinite\(settings\.beamsHeaderGap\)/);
  assert.match(html, /id="beams-header-gap-slider"/);
  assert.match(html, /id="beams-header-gap-control"/);
  assert.match(main, /beamsHeaderGapControl\.hidden = !isBeamsVideoLayout\(\)/);
  assert.match(html, /id="mode-beams"/);
  assert.match(html, /id="viz-keyword"/);
  assert.match(html, /value="video"/);
  assert.match(html, /id="beams-layout-options"/);
  assert.match(html, /id="viz-analysis"/);
  assert.match(html, /id="analysis-panel"/);
  assert.match(html, /id="pixel-analysis-layout-option"/);
  assert.match(html, /id="pixel-xy-layout-option"/);
  assert.match(html, /id="viz-xy-axis"/);
  assert.match(html, /id="xy-axis-settings"/);
  assert.match(html, /id="xy-axis-x"/);
  assert.match(html, /id="xy-axis-y"/);
  assert.doesNotMatch(html, /id="viz-beams"/);
  const labelTexture = main.slice(
    main.indexOf('function createLabelTexture'),
    main.indexOf('function stopBeamsHeaderTweens'),
  );
  assert.match(labelTexture, /shadowBlur/);
  assert.doesNotMatch(labelTexture, /fillRect/);
});

test('navigation controls use icon placeholders with accessible labels', () => {
  const navigationStart = html.indexOf('id="navigation-controls"');
  const navigationEnd = html.indexOf('<!-- WebGL canvas', navigationStart);
  const navigation = html.slice(navigationStart, navigationEnd);

  ['zoom-out', 'zoom-in', 'arrow-up', 'arrow-left', 'arrow-down', 'arrow-right', 'fit']
    .forEach((icon) => assert.ok(navigation.includes(`data-icon="${icon}"`)));
    ['Zoom out', 'Zoom in', 'Pan up', 'Pan left', 'Pan down', 'Pan right']
    .forEach((label) => assert.ok(navigation.includes(`aria-label="${label}"`)));
  assert.ok(navigation.includes('id="camera-pose-input"'));
  assert.ok(navigation.includes('readonly'));
  assert.ok(navigation.includes('id="camera-pose-hint"'));
  assert.ok(navigation.includes('Copy to clipboard'));
  assert.ok(navigation.includes('max="1500"'));
  assert.ok(!navigation.includes('max="800"'));
});

test('Explore groups filters and design controls into accordions', () => {
  assert.ok(html.includes('id="filter-settings" class="sidebar-accordion"'));
  assert.ok(html.includes('id="design-settings" class="sidebar-accordion"'));
  const filterStart = html.indexOf('id="filter-settings"');
  const filterEnd = html.indexOf('</details>', filterStart);
  const filter = html.slice(filterStart, filterEnd);
  assert.ok(filter.includes('id="category-filter"'));
  assert.ok(filter.includes('id="colorize-category-group"'));
  assert.ok(filter.includes('id="colorize-source-group"'));
  assert.ok(filter.includes('id="pipeline-filter"'));
  assert.ok(filter.indexOf('id="source-filter-group"') < filter.indexOf('id="colorize-source-group"'));
  assert.ok(filter.indexOf('id="colorize-source-group"') < filter.indexOf('id="pipeline-filter-group"'));
  assert.ok(filter.indexOf('id="category-filter"') < filter.indexOf('id="colorize-category-group"'));
  assert.ok(filter.indexOf('id="colorize-category-group"') < filter.indexOf('id="label-filter-group"'));
  assert.ok(filter.includes('id="filtered-count"'));
  assert.ok(html.includes('id="xy-axis-settings"'));
  assert.ok(
    html.indexOf('id="filter-settings"') < html.indexOf('id="xy-axis-settings"')
    && html.indexOf('id="xy-axis-settings"') < html.indexOf('id="design-settings"'),
  );
  const designStart = html.indexOf('id="design-settings"');
  const designEnd = html.indexOf('</details>', designStart);
  const design = html.slice(designStart, designEnd);
  ['thumbnail-scale-slider', 'grid-gap-slider', 'scatter-scale-slider',
    'beams-title-size-slider', 'similarity-threshold-slider',
    'similarity-dim-slider', 'crosshair-toggle']
    .forEach((id) => assert.ok(design.includes(`id="${id}"`)));
  assert.match(design, /id="thumbnail-scale-slider"[\s\S]*min="0.2"/);
});

test('welcome stills gate uses a percent bar before Free explore and Guided tour', () => {
  const css = readFileSync(join(root, 'site/assets/css/styles.css'), 'utf8');
  const main = readFileSync(join(root, 'site/assets/js/main.js'), 'utf8');
  assert.ok(html.includes('id="loading-bar-container"'));
  assert.ok(html.includes('id="loading-bar-fill"'));
  assert.ok(html.includes('id="loading-bar-percent"'));
  assert.match(html, /id="loading-bar-percent">0%</);
  assert.doesNotMatch(
    html,
    /id="loading-bar-container"[^>]*\bhidden\b/,
  );
  assert.match(html, /id="start-button"[^>]*hidden/);
  assert.match(html, /id="guided-tour-button"[^>]*hidden/);
  assert.match(html, /id="ui-kit-button"[^>]*hidden/);
  assert.match(css, /#loading-bar-fill/);
  assert.match(css, /#start-button\[hidden\]/);
  assert.match(css, /#ui-kit-button\[hidden\]/);
  assert.match(main, /function beginWelcomeLoad/);
  assert.match(main, /prefetchExplorerVideos/);
  assert.match(main, /prefetchUrls/);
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
