import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

const root = join(fileURLToPath(new URL('../..', import.meta.url)));
const html = readFileSync(join(root, 'site/index.html'), 'utf8');
const main = readFileSync(join(root, 'site/assets/js/main.js'), 'utf8');
const lanes = readFileSync(join(root, 'site/assets/js/ui-kit/lanes.js'), 'utf8');
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
const THREE_VERSION = pkg.devDependencies.three;
const GSAP_VERSION = pkg.devDependencies.gsap;

function readVendorGlobals() {
  return readFileSync(join(root, 'site/assets/js/vendor-globals.js'), 'utf8');
}

function importMap() {
  const match = /<script type="importmap">([\s\S]*?)<\/script>/.exec(html);
  assert.ok(match, 'index.html must declare an importmap');
  return JSON.parse(match[1]).imports;
}

test('runtime library versions are pinned to package.json devDependencies', () => {
  assert.match(THREE_VERSION, /^\d+\.\d+\.\d+$/);
  assert.match(GSAP_VERSION, /^\d+\.\d+\.\d+$/);
  const imports = importMap();
  assert.equal(
    imports.three,
    `https://cdn.jsdelivr.net/npm/three@${THREE_VERSION}/build/three.module.min.js`,
  );
  assert.equal(
    imports['three/addons/'],
    `https://cdn.jsdelivr.net/npm/three@${THREE_VERSION}/examples/jsm/`,
  );
  assert.equal(
    imports[`https://cdn.jsdelivr.net/npm/three@${THREE_VERSION}/build/three.core.js`],
    `https://cdn.jsdelivr.net/npm/three@${THREE_VERSION}/build/three.core.min.js`,
    'the minified module imports ./three.core.js; remap it so one minified core loads',
  );
  assert.equal(imports.gsap, `https://cdn.jsdelivr.net/npm/gsap@${GSAP_VERSION}/index.js`);
  assert.equal(THREE.REVISION, THREE_VERSION.split('.')[1]);
});

test('legacy r128 classic scripts are gone', () => {
  assert.doesNotMatch(html, /three\.min\.js/);
  assert.doesNotMatch(html, /three@0\.128/);
  assert.doesNotMatch(html, /examples\/js\//);
});

test('Tween.js is fully removed', () => {
  assert.doesNotMatch(html, /tween\.js|tween\.umd/i);
  assert.doesNotMatch(main, /\bTWEEN\b/);
  assert.doesNotMatch(main, /MOTION_EASE\b/);
  assert.doesNotMatch(main, /\.easing\(/);
});

test('vendor globals load before main.js and publish a mutable THREE', () => {
  const vendorAt = html.indexOf('<script type="module" src="assets/js/vendor-globals.js">');
  const mainAt = html.indexOf('<script type="module" src="assets/js/main.js">');
  const mapAt = html.indexOf('<script type="importmap">');
  assert.ok(mapAt >= 0 && vendorAt > mapAt, 'importmap must precede vendor-globals.js');
  assert.ok(mainAt > vendorAt, 'vendor-globals.js must run before main.js');

  const vendor = readVendorGlobals();
  assert.match(vendor, /from 'three'/);
  assert.match(vendor, /from 'three\/addons\/controls\/OrbitControls\.js'/);
  assert.match(vendor, /globalThis\.THREE = \{ \.\.\.THREE_NS, OrbitControls \}/);
  assert.match(vendor, /ColorManagement\.enabled = false/);
});

test('renderer keeps the r128 linear color pipeline', () => {
  assert.match(main, /renderer\.outputColorSpace = THREE\.LinearSRGBColorSpace/);
});

test('render loop advances the GSAP motion driver before controls and render', () => {
  assert.match(main, /import \{ createMotion \} from '\.\/motion\.js'/);
  assert.match(main, /const motion = createMotion\(globalThis\.gsap\)/);
  const loop = main.slice(main.indexOf('function animate()'));
  const updateAt = loop.indexOf('motion.update(now)', loop.indexOf('statsMonitor?.begin()'));
  assert.ok(updateAt > 0, 'animate() must call motion.update(now)');
  assert.ok(updateAt < loop.indexOf('controls.update()'), 'tweens apply before controls.update()');
  assert.ok(loop.indexOf('controls.update()') < loop.indexOf('renderer.render('));
  const analysisBranch = loop.slice(0, loop.indexOf('statsMonitor?.begin()'));
  assert.match(analysisBranch, /motion\.update\(now\)/, 'Analysis layout still advances DOM-free tweens');
});

function functionBody(name) {
  const start = main.indexOf(`    function ${name}(`);
  assert.ok(start >= 0, `main.js has no function ${name}`);
  const next = main.indexOf('\n    function ', start + 1);
  return main.slice(start, next < 0 ? undefined : next);
}

const GSAP_MIGRATED = {
  fades: ['tweenMaterialOpacity', 'dismissFocusOverlays', 'fadeFocusRelatedHeaderIn'],
  camera: ['restoreCameraFromFocusSnapshot', 'panCamera', 'fitCameraToPositions'],
  layout: ['restoreFocusPositions', 'applyFocusColumnLayout', 'exitFocus', 'transformView'],
  beams: ['fadeBeamsHeadersIn'],
};

for (const [group, names] of Object.entries(GSAP_MIGRATED)) {
  test(`${group} tweens run on the GSAP motion driver`, () => {
    for (const name of names) {
      const body = functionBody(name);
      assert.doesNotMatch(body, /TWEEN/, `${name} still uses Tween.js`);
      assert.match(body, /motion\.tween\(/, `${name} should use motion.tween`);
    }
  });
}

test('every THREE member the explorer uses exists in the pinned release', () => {
  const lib = { ...THREE, OrbitControls };
  const uses = new Set();
  const source = `${main}\n${lanes.replaceAll('ctx.THREE.', 'THREE.')}`;
  for (const match of source.matchAll(/\bTHREE\.([A-Za-z_][\w]*)(?:\.([A-Za-z_][\w]*))?/g)) {
    uses.add(match[2] && match[1] === match[1].toUpperCase() ? `${match[1]}.${match[2]}` : match[1]);
    if (match[1] === 'Cache' && match[2]) uses.add(`Cache.${match[2]}`);
  }
  assert.ok(uses.size > 20, `expected many THREE uses, got ${uses.size}`);
  const missing = [...uses].filter((path) => {
    const [head, tail] = path.split('.');
    if (!(head in lib)) return true;
    return tail ? !(tail in lib[head]) : false;
  });
  assert.deepEqual(missing, [], `missing in three@${THREE_VERSION}: ${missing.join(', ')}`);
});
