import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  PIXEL_XY_DEFAULTS,
  applyXyCoordinates,
  humanizeFeatureSnake,
  normalizePixelXyAxes,
  pixelXyAxisLabel,
  populatePixelXyAxisSelects,
  readPixelXyAxes,
  writePixelXyAxes,
  xyCoordinatesForVideos,
} from '../../site/assets/js/pixel-xy-axis.js';
import {
  VIEW_SETTING_DEFAULTS,
  isLayoutCompatibleWithRepresentation,
  isXyAxisLayout,
  layoutNodes,
} from '../../site/assets/js/visualization-utils.js';

const root = join(fileURLToPath(new URL('../..', import.meta.url)));
const html = readFileSync(join(root, 'site/index.html'), 'utf8');
const main = readFileSync(join(root, 'site/assets/js/main.js'), 'utf8');
const sidecar = JSON.parse(
  readFileSync(join(root, 'site/assets/data/imageplot-features.v1.json'), 'utf8'),
);

test('XY Axis defaults are SatMed × PctVer with humanized featureMap labels', () => {
  assert.deepEqual(PIXEL_XY_DEFAULTS, { x: 'IP_SatMed', y: 'IP_PctVer' });
  assert.equal(pixelXyAxisLabel('IP_PctVer'), 'IP_PctVer — pct vertical');
  assert.equal(pixelXyAxisLabel('IP_SatMed'), 'IP_SatMed — saturation median');
  assert.equal(humanizeFeatureSnake('pct_vertical'), 'pct vertical');
  assert.ok(sidecar.featureNames.includes('IP_SatMed'));
  assert.ok(sidecar.featureNames.includes('IP_PctVer'));
  assert.equal(sidecar.featureNames.length, 77);
});

test('normalize and persist ui.pixelXyAxes independently of viewSettings.v3', () => {
  assert.deepEqual(
    normalizePixelXyAxes({ x: 'nope', y: 'IP_BrtMed' }, sidecar.featureNames),
    { x: 'IP_SatMed', y: 'IP_BrtMed' },
  );
  const store = new Map();
  const storage = {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
  };
  const written = writePixelXyAxes(
    { x: 'IP_EdgeDen', y: 'IP_PctHor' },
    storage,
    sidecar.featureNames,
  );
  assert.deepEqual(written, { x: 'IP_EdgeDen', y: 'IP_PctHor' });
  assert.equal(store.get('ui.pixelXyAxes'), JSON.stringify(written));
  assert.equal(store.has('ui.viewSettings.v3'), false);
  assert.deepEqual(readPixelXyAxes(storage, sidecar.featureNames), written);
});

test('xyCoordinatesForVideos min-max on filtered nodes; constant column is 0.5', () => {
  const videos = [
    { id: 'a', pixelFeatures: { IP_SatMed: 0, IP_PctVer: 10, IP_BrtMed: 3 } },
    { id: 'b', pixelFeatures: { IP_SatMed: 10, IP_PctVer: 20, IP_BrtMed: 3 } },
    { id: 'c', pixelFeatures: { IP_SatMed: 5, IP_PctVer: 10, IP_BrtMed: 3 } },
  ];
  const coords = xyCoordinatesForVideos(videos, 'IP_SatMed', 'IP_PctVer');
  assert.deepEqual(coords.get('a'), [-0.5, -0.5]);
  assert.deepEqual(coords.get('b'), [0.5, 0.5]);
  assert.deepEqual(coords.get('c'), [0, -0.5]);
  const same = xyCoordinatesForVideos(videos, 'IP_SatMed', 'IP_SatMed');
  assert.deepEqual(same.get('a'), [-0.5, -0.5]);
  assert.deepEqual(same.get('b'), [0.5, 0.5]);
  const constant = xyCoordinatesForVideos(videos, 'IP_BrtMed', 'IP_PctVer');
  assert.equal(constant.get('a')[0], 0);
  assert.equal(constant.get('b')[0], 0);
  assert.equal(constant.get('c')[0], 0);
});

test('layoutNodes xy-axis uses coordinatesXy times scatterScale', () => {
  const nodes = [
    { id: 'a', pixelFeatures: { IP_SatMed: 0, IP_PctVer: 0 } },
    { id: 'b', pixelFeatures: { IP_SatMed: 10, IP_PctVer: 10 } },
  ];
  applyXyCoordinates(nodes, 'IP_SatMed', 'IP_PctVer');
  const laid = layoutNodes(nodes, 'xy-axis', {
    representation: 'video-pixel',
    scale: 20,
  });
  assert.deepEqual(laid[0].position, { x: -10, y: -10, z: 0 });
  assert.deepEqual(laid[1].position, { x: 10, y: 10, z: -0.01 });
});

test('xy-axis is Pixel-only and clones scatter view settings', () => {
  assert.equal(isXyAxisLayout('xy-axis'), true);
  assert.equal(isXyAxisLayout('2d-scatter'), false);
  assert.equal(isLayoutCompatibleWithRepresentation('xy-axis', 'video-pixel'), true);
  assert.equal(isLayoutCompatibleWithRepresentation('xy-axis', 'video'), false);
  assert.equal(isLayoutCompatibleWithRepresentation('xy-axis', 'label'), false);
  assert.equal(isLayoutCompatibleWithRepresentation('xy-axis', 'beams'), false);
  assert.equal(
    VIEW_SETTING_DEFAULTS['video-pixel']['xy-axis'].thumbnailScale,
    VIEW_SETTING_DEFAULTS['video-pixel']['2d-scatter'].thumbnailScale,
  );
  assert.equal(VIEW_SETTING_DEFAULTS['video-pixel']['xy-axis'].thumbnailScale, 0.5);
  assert.equal(VIEW_SETTING_DEFAULTS['video-pixel']['xy-axis'].scatterScale, 20);
});

test('XY Axis accordion and radio sit between Filter/Design and Scatter/Analysis', () => {
  const scatter = html.indexOf('id="viz-2d-scatter"');
  const xyOption = html.indexOf('id="pixel-xy-layout-option"');
  const xyRadio = html.indexOf('id="viz-xy-axis"');
  const analysis = html.indexOf('id="pixel-analysis-layout-option"');
  assert.ok(scatter >= 0 && xyOption > scatter && xyRadio > xyOption && analysis > xyRadio);
  const filterEnd = html.indexOf('</details>', html.indexOf('id="filter-settings"'));
  const xyAccordion = html.indexOf('id="xy-axis-settings"');
  const design = html.indexOf('id="design-settings"');
  assert.ok(filterEnd >= 0 && xyAccordion > filterEnd && design > xyAccordion);
  assert.match(html, /id="xy-axis-x"/);
  assert.match(html, /id="xy-axis-y"/);
  assert.match(main, /readPixelXyAxes/);
  assert.match(main, /writePixelXyAxes/);
  assert.match(main, /from '\.\/pixel-xy-axis\.js'/);
  assert.match(main, /xyAxisSettings\.hidden = viewState\.layout !== 'xy-axis'/);
  assert.match(main, /artifact\.featureNames\.map/);
  const xSelect = { options: [], replaceChildren() { this.options = []; }, append(option) { this.options.push(option); }, value: '' };
  const ySelect = { options: [], replaceChildren() { this.options = []; }, append(option) { this.options.push(option); }, value: '' };
  populatePixelXyAxisSelects(xSelect, ySelect, ['IP_SatMed', 'IP_PctVer'], PIXEL_XY_DEFAULTS);
  assert.equal(xSelect.value, 'IP_SatMed');
  assert.equal(ySelect.value, 'IP_PctVer');
  assert.equal(xSelect.options[1].textContent, 'IP_PctVer — pct vertical');
});
