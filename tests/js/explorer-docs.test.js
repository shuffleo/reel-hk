import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  FOCUS_PRESENTATION_SCREEN,
  MAX_ZOOM_PERCENT,
  VIEW_SETTING_DEFAULTS,
  VIEW_SETTING_RANGES,
} from '../../site/assets/js/visualization-utils.js';
import {
  COLORIZE_OVERLAY_OPACITY,
  COLORIZE_SOURCE_FILLS,
  COLORIZE_STORAGE_KEY,
} from '../../site/assets/js/interaction-utils.js';
import { CATEGORY_COLORS } from '../../site/assets/js/label-utils.js';
import { FOCUS_MAX_NEIGHBORS } from '../../site/assets/js/similarity-utils.js';
import { PLOT_VERSION } from '../../site/assets/js/pixel-analysis.js';

const root = join(fileURLToPath(new URL('../..', import.meta.url)));
const designDefaults = readFileSync(
  join(root, 'planning/explorer-design-defaults.md'),
  'utf8',
);
const dataSchema = readFileSync(join(root, 'docs/data-schema.md'), 'utf8');
const runbook = readFileSync(join(root, 'docs/deployment-runbook.md'), 'utf8');
const bootContracts = readFileSync(
  join(root, '.cursor/rules/runtime-boot-contracts.mdc'),
  'utf8',
);
const readme = readFileSync(join(root, 'README.md'), 'utf8');
const legacyGuide = readFileSync(join(root, 'docs/legacy-explorer.md'), 'utf8');
const html = readFileSync(join(root, 'site/index.html'), 'utf8');
const main = readFileSync(join(root, 'site/assets/js/main.js'), 'utf8');

function parsePipeRow(line) {
  return line
    .split('|')
    .slice(1, -1)
    .map((cell) => cell.trim());
}

function parseDefaultsMatrix(markdown) {
  const header = '| Space | Layout |';
  const start = markdown.indexOf(header);
  assert.ok(start >= 0, 'explorer-design-defaults must include the defaults matrix');
  const slice = markdown.slice(start);
  const lines = slice.split('\n').filter((line) => line.startsWith('|'));
  const rows = {};
  lines.slice(2).forEach((line) => {
    if (!line.includes('|')) return;
    const cells = parsePipeRow(line);
    if (cells.length < 12) return;
    const [
      space,
      layout,
      thumbnailScale,
      labelSize,
      gridGap,
      gridColumns,
      scatterScale,
      beamsInter,
      beamsWithin,
      beamsTitle,
      simThresh,
      simDim,
    ] = cells;
    if (!space || space === 'Space' || space.startsWith('-')) return;
    rows[`${space}/${layout}`] = {
      thumbnailScale: Number(thumbnailScale),
      labelSize: Number(labelSize),
      gridGap: Number(gridGap),
      gridColumns: Number(gridColumns),
      scatterScale: Number(scatterScale),
      beamsInterGridGap: Number(beamsInter),
      beamsWithinGridGap: Number(beamsWithin),
      similarityThreshold: Number(simThresh),
      similarityDim: Number(simDim),
      ...(beamsTitle === '—' ? {} : { beamsTitleSize: Number(beamsTitle) }),
    };
  });
  return rows;
}

test('explorer-design-defaults matrix matches VIEW_SETTING_DEFAULTS', () => {
  const documented = parseDefaultsMatrix(designDefaults);
  const expectedKeys = [];
  Object.entries(VIEW_SETTING_DEFAULTS).forEach(([space, layouts]) => {
    Object.entries(layouts).forEach(([layout, settings]) => {
      const key = `${space}/${layout}`;
      expectedKeys.push(key);
      assert.ok(documented[key], `missing defaults matrix row ${key}`);
      const row = documented[key];
      assert.equal(row.thumbnailScale, settings.thumbnailScale, `${key} thumbnailScale`);
      assert.equal(row.labelSize, settings.labelSize, `${key} labelSize`);
      assert.equal(row.gridGap, settings.gridGap, `${key} gridGap`);
      assert.equal(row.gridColumns, settings.gridColumns, `${key} gridColumns`);
      assert.equal(row.scatterScale, settings.scatterScale, `${key} scatterScale`);
      assert.equal(row.beamsInterGridGap, settings.beamsInterGridGap, `${key} beamsInter`);
      assert.equal(row.beamsWithinGridGap, settings.beamsWithinGridGap, `${key} beamsWithin`);
      assert.equal(row.similarityThreshold, settings.similarityThreshold, `${key} simThresh`);
      assert.equal(row.similarityDim, settings.similarityDim, `${key} simDim`);
      if (settings.beamsTitleSize == null) {
        assert.equal(row.beamsTitleSize, undefined, `${key} must omit beamsTitle`);
      } else {
        assert.equal(row.beamsTitleSize, settings.beamsTitleSize, `${key} beamsTitle`);
      }
    });
  });
  assert.deepEqual(Object.keys(documented).sort(), expectedKeys.sort());
});

test('explorer-design-defaults records view settings, zoom, focus overlays and Fit', () => {
  assert.match(designDefaults, /Storage key: `ui\.viewSettings\.v5`/);
  assert.doesNotMatch(
    designDefaults,
    /Storage key: `ui\.viewSettings\.v2`/,
  );
  assert.match(designDefaults, /`MAX_ZOOM_PERCENT` \| `1500`/);
  assert.match(designDefaults, /`minDistance` \| `fitDistance \/ 15`/);
  assert.match(designDefaults, /`entranceStartScale` \| removed/);
  assert.match(designDefaults, /centerViewportFraction` \| `0\.8`/);
  assert.match(designDefaults, /relatedViewportFraction` \| `0\.2`/);
  assert.match(designDefaults, /AI `#3d7eff`, Human `#f5d547`/);
  assert.match(designDefaults, /repeat\s+Fit is a no-op/i);
  assert.match(designDefaults, /layout of `video-pixel`/);
  assert.equal(MAX_ZOOM_PERCENT, 1500);
  assert.equal(FOCUS_PRESENTATION_SCREEN.centerViewportFraction, 0.8);
  assert.equal(FOCUS_PRESENTATION_SCREEN.relatedViewportFraction, 0.2);
  assert.equal(VIEW_SETTING_DEFAULTS.beams.video.beamsHeaderGap, 12);
  assert.equal(VIEW_SETTING_DEFAULTS.beams.keyword.beamsHeaderGap, 12);
  assert.equal(VIEW_SETTING_DEFAULTS.beams.video.beamsWithinGridGap, 2);
  assert.match(designDefaults, /beamsHeaderGap/);
  assert.match(designDefaults, /title-to-content only/);
  assert.equal(COLORIZE_OVERLAY_OPACITY, 0.6);
  assert.equal(COLORIZE_SOURCE_FILLS.AI, '#3d7eff');
  assert.equal(COLORIZE_SOURCE_FILLS.Human, '#f5d547');
  assert.equal(COLORIZE_STORAGE_KEY, 'ui.colorizeMode');
  assert.equal(CATEGORY_COLORS.B, '#ff6b6b');
  assert.equal(VIEW_SETTING_RANGES.thumbnailScale.min, 0.2);
  assert.equal(VIEW_SETTING_RANGES.thumbnailScale.max, 2.5);
});

test('data-schema documents placeholder and analysis sidecars', () => {
  assert.match(dataSchema, /thumbnail-placeholders\.v1\.json/);
  assert.match(dataSchema, /placeholderVersion/);
  assert.match(dataSchema, /jpegBase64/);
  assert.match(dataSchema, /pixel-analysis\.v1\.json/);
  assert.match(dataSchema, /analysisVersion/);
  assert.match(dataSchema, /artifacts\.thumbnailPlaceholders/);
  assert.match(dataSchema, /artifacts\.pixelAnalysis/);
  assert.match(dataSchema, /IP_RMean/);
  assert.match(dataSchema, /IP_GMean/);
  assert.match(dataSchema, /IP_BMean/);
  assert.match(dataSchema, /never `#555555`/);
  assert.match(dataSchema, /re-run the 77-feature extractor/);
  assert.match(dataSchema, /@observablehq\/plot/);
  assert.match(dataSchema, /0\.6\.17/);
  assert.match(dataSchema, /layout of `video-pixel`/);
  assert.match(dataSchema, /FOCUS_MAX_NEIGHBORS = 3/);
  assert.match(dataSchema, /ui\.viewSettings\.v5/);
  assert.match(dataSchema, /without[\s\S]*`pad=`/);
  assert.match(dataSchema, /no black letterbox bands/);
  assert.doesNotMatch(dataSchema, /black letterbox bands in the JPEG/);
  assert.doesNotMatch(dataSchema, /pad=256:455/);
  assert.doesNotMatch(dataSchema, /capped at four same-space neighbors/);
  assert.doesNotMatch(dataSchema, /Pixel defaults are `1\.00×`, `0\.65×`, and `0\.80×`/);
  assert.doesNotMatch(dataSchema, /BEAMS\s+inter-grid\/within-grid gaps default to `12` \/ `2`/);
  assert.equal(FOCUS_MAX_NEIGHBORS, 3);
  assert.equal(PLOT_VERSION, '0.6.17');
});

test('public README leads to the live explorer and the three archive views', () => {
  assert.match(readme, /https:\/\/reel-hk\.leolau\.hk/);
  assert.match(readme, /Video embeddings view/);
  assert.match(readme, /Colour data view/);
  assert.match(readme, /Labels view/);
});

test('legacy guide, runbook and boot contracts cover A–H invariants', () => {
  assert.match(legacyGuide, /layout of Pixel Information/);
  assert.match(legacyGuide, /@observablehq\/plot@0\.6\.17/);
  assert.match(legacyGuide, /https:\/\/observablehq\.com\/plot\/getting-started/);
  assert.match(legacyGuide, /ui\.uiKitExperiment/);
  assert.match(legacyGuide, /Waveform \/ RGB Parade \/ Vectorscope \/ Histogram/);
  assert.match(legacyGuide, /0%.*before any download/s);
  assert.match(designDefaults, /ui\.uiKitExperiment/);
  assert.match(designDefaults, /ui\.pixelXyAxes/);
  assert.match(designDefaults, /ui\.videoScope/);
  assert.match(dataSchema, /ui\.uiKitExperiment/);
  assert.match(dataSchema, /ui\.videoScope/);
  assert.match(dataSchema, /0\.2×–2\.5×/);
  assert.match(dataSchema, /stores `floaters` in `ui\.uiKitExperiment`/);
  assert.match(legacyGuide, /minDistance = fitDistance \/ 15/);
  assert.match(legacyGuide, /CLOSEST VIDEO or CLOSEST LABEL/);
  assert.match(legacyGuide, /depthTest = false/);
  assert.match(legacyGuide, /npm run build:placeholders/);
  assert.match(legacyGuide, /npm run publish:pixel-analysis/);
  assert.match(legacyGuide, /do not silently reuse `v2`/i);
  assert.match(runbook, /npm run build:placeholders/);
  assert.match(runbook, /npm run publish:pixel-analysis/);
  assert.match(runbook, /Pixel → Analysis/);
  assert.match(bootContracts, /layout of `video-pixel`/);
  assert.match(bootContracts, /never `#555555`/);
  assert.match(html, /Pixel Information also has XY Axis/);
  assert.match(main, /planning\/explorer-design-defaults\.md/);
  assert.match(main, /VIEW_SETTINGS_STORAGE_KEY = shell \? 'ui\.viewSettings\.v6' : 'ui\.viewSettings\.v5'/);
});
