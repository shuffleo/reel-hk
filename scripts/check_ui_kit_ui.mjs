#!/usr/bin/env node
/**
 * Browser UI check: UI Kit experiment bar, Floaters empty, lane mount/teardown,
 * and Space → Video Embedding still creates meshes after heavy lanes.
 */
import { mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = join(fileURLToPath(new URL('..', import.meta.url)));
const siteRoot = join(root, 'site');
const screenshotDir = '/opt/cursor/artifacts/screenshots';
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

function startStaticServer() {
  const server = createServer((request, response) => {
    const url = new URL(request.url ?? '/', 'http://127.0.0.1');
    let relative = decodeURIComponent(url.pathname);
    if (relative === '/') relative = '/index.html';
    const filePath = normalize(join(siteRoot, relative));
    if (
      !filePath.startsWith(siteRoot)
      || !existsSync(filePath)
      || !statSync(filePath).isFile()
    ) {
      response.writeHead(404);
      response.end('not found');
      return;
    }
    response.writeHead(200, {
      'Content-Type': MIME[extname(filePath)] ?? 'application/octet-stream',
      'Cache-Control': 'no-store',
    });
    response.end(readFileSync(filePath));
  });
  return new Promise((resolve) => {
    server.listen(0, '127.0.0.1', () => {
      const { port } = server.address();
      resolve({ server, origin: `http://127.0.0.1:${port}` });
    });
  });
}

async function countVideoMeshes(page) {
  return page.evaluate(() => {
    const scene = window.__explorerScene;
    if (!scene) return -1;
    let count = 0;
    scene.traverse((object) => {
      if (object.userData?.kind === 'video') count += 1;
    });
    return count;
  });
}

async function countExtraCanvases(page) {
  return page.evaluate(() => (
    [...document.querySelectorAll('canvas')].filter((canvas) => (
      !canvas.closest('#canvas-container')
      && !canvas.closest('#debug-section')
      && !canvas.closest('#hover-detail')
      && canvas.id !== 'video-scope-canvas'
    )).length
  ));
}

async function sceneHasName(page, name) {
  return page.evaluate((groupName) => {
    const scene = window.__explorerScene;
    if (!scene) return false;
    let found = false;
    scene.traverse((object) => {
      if (object.name === groupName) found = true;
    });
    return found;
  }, name);
}

async function waitForUiKit(page) {
  await page.waitForFunction(() => (
    document.getElementById('preloader-modal')?.style.display === 'none'
    && document.getElementById('mode-ui-kit')?.checked === true
    && document.querySelector('#canvas-container canvas')
    && document.body.classList.contains('space-ui-kit')
    && document.getElementById('ui-kit-experiment-bar')
      && !document.getElementById('ui-kit-experiment-bar').hidden
  ), null, { timeout: 20000 });
}

async function clickLane(page, laneId) {
  await page.click(`#ui-kit-lane-${laneId}`);
  await page.waitForFunction(
    (id) => document.body.dataset.uiKitLane === id,
    laneId,
    { timeout: 15000 },
  );
}

async function enterUiKit(page) {
  await page.click('#ui-kit-button');
  await waitForUiKit(page);
}

async function main() {
  const { server, origin } = await startStaticServer();
  const browser = await chromium.launch({ headless: true });
  mkdirSync(screenshotDir, { recursive: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  try {
    await page.addInitScript(() => {
      try {
        localStorage.removeItem('ui.uiKitExperiment');
      } catch {
        // Persistence is optional for this check.
      }
    });
    await page.goto(origin, { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => {
      const OriginalScene = globalThis.THREE.Scene;
      globalThis.THREE.Scene = function ProbeScene(...args) {
        const scene = new OriginalScene(...args);
        window.__explorerScene = scene;
        return scene;
      };
      globalThis.THREE.Scene.prototype = OriginalScene.prototype;
    });
    await page.waitForSelector('#start-button', { state: 'visible', timeout: 30000 });
    await page.waitForSelector('#guided-tour-button', { state: 'visible' });
    await page.waitForSelector('#ui-kit-button', { state: 'visible' });

    const barHiddenOnWelcome = await page.evaluate(() => (
      document.getElementById('ui-kit-experiment-bar')?.hidden === true
    ));
    if (!barHiddenOnWelcome) {
      throw new Error('Experiment bar was visible on welcome');
    }

    await enterUiKit(page);

    const empty = await page.evaluate(() => {
      const buttons = [...document.querySelectorAll('#ui-kit-experiment-bar [data-ui-kit-lane]')]
        .map((button) => button.textContent.trim());
      return {
        analysis: document.body.classList.contains('analysis-layout'),
        canvasHidden: document.getElementById('canvas-container')?.hidden,
        canvasDisplay: getComputedStyle(document.getElementById('canvas-container')).display,
        orbitHidden: document.getElementById('orbit-control-group')?.hidden,
        fitHidden: document.getElementById('fit-view-button')?.hidden,
        barHidden: document.getElementById('ui-kit-experiment-bar')?.hidden,
        buttons,
        floatersPressed: document.getElementById('ui-kit-lane-floaters')?.getAttribute('aria-pressed'),
        lane: document.body.dataset.uiKitLane,
        stressHidden: document.getElementById('ui-kit-stress-actions')?.hidden,
        stageHidden: document.getElementById('ui-kit-stage')?.hidden,
      };
    });
    if (empty.analysis || empty.canvasHidden || empty.canvasDisplay === 'none') {
      throw new Error(`UI Kit hid the canvas: ${JSON.stringify(empty)}`);
    }
    if (!empty.orbitHidden || !empty.fitHidden) {
      throw new Error(`UI Kit left Orbit/Fit visible: ${JSON.stringify(empty)}`);
    }
    if (empty.barHidden) {
      throw new Error('Experiment bar stayed hidden on UI Kit');
    }
    const barPlacement = await page.evaluate(() => {
      const bar = document.getElementById('ui-kit-experiment-bar');
      const topbar = document.getElementById('view-controls');
      const space = document.getElementById('space-control-group');
      return {
        nested: Boolean(topbar?.contains(bar) && document.querySelector('#view-controls #ui-kit-experiment-bar')),
        bar: bar?.getBoundingClientRect()?.toJSON() ?? null,
        space: space?.getBoundingClientRect()?.toJSON() ?? null,
        topbar: topbar?.getBoundingClientRect()?.toJSON() ?? null,
      };
    });
    if (!barPlacement.nested) {
      throw new Error('Experiment bar is not inside #view-controls');
    }
    if (
      !barPlacement.bar
      || !barPlacement.space
      || barPlacement.bar.top + 1 < barPlacement.space.bottom
    ) {
      throw new Error(`Experiment bar is not under Space radios: ${JSON.stringify(barPlacement)}`);
    }
    if (
      barPlacement.bar.left < barPlacement.topbar.left - 8
      || barPlacement.bar.right > barPlacement.topbar.right + 8
    ) {
      throw new Error(`Experiment bar sits outside the Space topbar: ${JSON.stringify(barPlacement)}`);
    }
    if (empty.buttons.join(',') !== 'Floaters,Infinite,Chrome,Voxels,Waves,Kinetic,Bloom,Sort,Figma') {
      throw new Error(`Unexpected experiment buttons: ${empty.buttons.join(',')}`);
    }
    if (empty.floatersPressed !== 'true' || empty.lane !== 'floaters') {
      throw new Error(`Floaters was not selected: ${JSON.stringify(empty)}`);
    }
    if (!empty.stressHidden) {
      throw new Error('Stress actions showed on Floaters');
    }
    const meshCount = await countVideoMeshes(page);
    if (meshCount !== 0) {
      throw new Error(`UI Kit had ${meshCount} video meshes`);
    }
    const explorerCanvases = await countExtraCanvases(page);
    if (explorerCanvases !== 0) {
      throw new Error(`Floaters had ${explorerCanvases} extra canvases`);
    }

    await page.screenshot({
      path: join(screenshotDir, 'ui-kit-empty.png'),
      type: 'png',
    });

    await clickLane(page, 'infinite');
    await page.waitForFunction(() => !document.getElementById('ui-kit-stress-actions')?.hidden);
    if (!(await sceneHasName(page, 'uiKitInfinite'))) {
      throw new Error('Infinite lane did not add uiKitInfinite');
    }
    await page.screenshot({
      path: join(screenshotDir, 'ui-kit-infinite.png'),
      type: 'png',
    });

    await clickLane(page, 'chrome');
    await page.waitForSelector('#ui-kit-sidebar');
    await page.waitForSelector('#ui-kit-minimap');
    await page.waitForSelector('#ui-kit-bottom-bar');
    await page.waitForSelector('#ui-kit-filters');
    await page.waitForSelector('#ui-kit-thumb-field');
    const chromeCanvases = await countExtraCanvases(page);
    if (chromeCanvases < 1) {
      throw new Error('Chrome minimap canvas missing');
    }

    await clickLane(page, 'floaters');
    await page.waitForFunction(() => document.getElementById('ui-kit-stage')?.hidden);
    if (await sceneHasName(page, 'uiKitInfinite')) {
      throw new Error('Infinite group remained after Floaters');
    }
    if (await page.locator('#ui-kit-sidebar').count()) {
      throw new Error('Chrome sidebar remained after Floaters');
    }
    const afterFloatersCanvases = await countExtraCanvases(page);
    if (afterFloatersCanvases !== 0) {
      throw new Error(`Floaters teardown left ${afterFloatersCanvases} extra canvases`);
    }

    await clickLane(page, 'waves');
    await page.waitForSelector('#ui-kit-waves-toggle');
    if (!(await sceneHasName(page, 'uiKitWaves'))) {
      throw new Error('Waves lane did not add uiKitWaves');
    }
    const wavesStack = await page.evaluate(() => {
      const bar = document.getElementById('ui-kit-experiment-bar')?.getBoundingClientRect();
      const toggle = document.getElementById('ui-kit-waves-toggle')?.getBoundingClientRect();
      return {
        barBottom: bar?.bottom ?? 0,
        toggleTop: toggle?.top ?? 0,
      };
    });
    if (wavesStack.toggleTop < wavesStack.barBottom - 1) {
      throw new Error(`Waves toggle overlaps the experiment bar: ${JSON.stringify(wavesStack)}`);
    }
    await page.click('#ui-kit-waves-toggle');
    await page.waitForFunction(() => (
      document.getElementById('ui-kit-waves-toggle')?.textContent === 'Experiment 6'
    ));

    await clickLane(page, 'kinetic');
    await page.waitForSelector('#ui-kit-kinetic-toggle');
    if (!(await sceneHasName(page, 'uiKitKinetic'))) {
      throw new Error('Kinetic lane did not add uiKitKinetic');
    }

    await clickLane(page, 'voxels');
    await page.waitForSelector('#ui-kit-voxels-toggle');
    if (!(await sceneHasName(page, 'uiKitVoxels'))) {
      throw new Error('Voxels lane did not add uiKitVoxels');
    }

    await clickLane(page, 'bloom');
    await page.waitForSelector('#ui-kit-bloom-video');
    await clickLane(page, 'floaters');
    await page.waitForFunction(() => (
      document.getElementById('ui-kit-stage')?.hidden
      && !document.getElementById('ui-kit-bloom-video')
    ));

    await clickLane(page, 'sort');
    await page.waitForSelector('#ui-kit-sort-enter');
    await page.locator('#ui-kit-sort-enter').waitFor({ state: 'visible' });
    await page.evaluate(() => document.getElementById('ui-kit-sort-enter')?.click());
    await page.waitForFunction(() => (
      document.getElementById('ui-kit-sort-enter')?.dataset.fired === '1'
      || document.getElementById('ui-kit-sort-video')?.dataset.sortTick
    ), null, { timeout: 8000 });
    await page.click('#ui-kit-sort-exit');
    await page.click('#ui-kit-sort-switch');

    await clickLane(page, 'figma');
    await page.waitForSelector('#ui-kit-figma-glsl');
    await page.waitForSelector('#ui-kit-figma-video');
    if ((await page.locator('#ui-kit-figma-sidebar button').count()) < 5) {
      throw new Error('Figma sandbox is missing effect buttons');
    }

    await clickLane(page, 'floaters');
    await page.waitForFunction(() => (
      document.getElementById('ui-kit-stage')?.hidden
      && document.getElementById('canvas-container')?.querySelector('canvas')?.style.visibility !== 'hidden'
    ));
    const leftover = await page.evaluate(() => ({
      infinite: (() => {
        let found = false;
        window.__explorerScene?.traverse((object) => {
          if (object.name === 'uiKitInfinite' || object.name === 'uiKitWaves' || object.name === 'uiKitVoxels' || object.name === 'uiKitKinetic') {
            found = true;
          }
        });
        return found;
      })(),
      bloom: Boolean(document.getElementById('ui-kit-bloom-video')),
      sort: Boolean(document.getElementById('ui-kit-sort-enter')),
      figma: Boolean(document.getElementById('ui-kit-figma-glsl')),
      canvases: [...document.querySelectorAll('canvas')].filter((canvas) => (
        !canvas.closest('#canvas-container')
        && !canvas.closest('#debug-section')
        && !canvas.closest('#hover-detail')
        && canvas.id !== 'video-scope-canvas'
      )).length,
    }));
    if (leftover.infinite || leftover.bloom || leftover.sort || leftover.figma || leftover.canvases !== 0) {
      throw new Error(`Floaters teardown leaked: ${JSON.stringify(leftover)}`);
    }

    await page.locator('label[for="mode-video"]').click();
    await page.waitForFunction(() => (
      document.getElementById('mode-video')?.checked === true
      && document.getElementById('ui-kit-experiment-bar')?.hidden === true
    ), null, { timeout: 10000 });
    await page.waitForFunction(() => {
      const scene = window.__explorerScene;
      if (!scene) return false;
      let count = 0;
      scene.traverse((object) => {
        if (object.userData?.kind === 'video') count += 1;
      });
      return count >= 50;
    }, null, { timeout: 20000 });

    const videoMeshes = await countVideoMeshes(page);
    if (videoMeshes < 50) {
      throw new Error(`Video Embedding after UI Kit had ${videoMeshes} meshes`);
    }

    await page.locator('label[for="mode-ui-kit"]').click();
    await waitForUiKit(page);
    await clickLane(page, 'infinite');
    await page.waitForFunction(() => !document.getElementById('ui-kit-stress-actions')?.hidden);
    await page.click('#ui-kit-stress-morph-3d');
    await page.waitForFunction(() => (
      document.getElementById('mode-video')?.checked === true
      && document.getElementById('viz-3d')?.checked === true
      && document.getElementById('ui-kit-experiment-bar')?.hidden === true
    ), null, { timeout: 15000 });
    await page.waitForFunction(() => {
      const scene = window.__explorerScene;
      if (!scene) return false;
      let count = 0;
      scene.traverse((object) => {
        if (object.userData?.kind === 'video') count += 1;
      });
      return count >= 50;
    }, null, { timeout: 20000 });

    if (pageErrors.length > 0) {
      throw new Error(`Page errors: ${pageErrors.join('; ')}`);
    }
    console.log('UI Kit experiment bar and lane teardown check passed.');
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
