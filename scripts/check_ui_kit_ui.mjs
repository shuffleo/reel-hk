#!/usr/bin/env node
/**
 * Browser UI check: UI Kit experiment bar, Floaters empty, lane mount/teardown,
 * and Space → Video Embedding still creates meshes after heavy lanes.
 */
import { mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { request as httpsRequest } from 'node:https';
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
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.wasm': 'application/wasm',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.ico': 'image/x-icon',
};

function startStaticServer() {
  const server = createServer((request, response) => {
    const url = new URL(request.url ?? '/', 'http://127.0.0.1');
    let relative = decodeURIComponent(url.pathname);
    if (relative.startsWith('/r2/')) {
      const target = new URL(
        relative.slice(4),
        'https://pub-a45ce3f33c7040d9b08abe06a8db39ef.r2.dev/',
      );
      const headers = {};
      if (request.headers.range) headers.range = request.headers.range;
      const upstream = httpsRequest(target, { headers, method: 'GET' }, (up) => {
        const outHeaders = {
          'Content-Type': up.headers['content-type'] ?? 'video/webm',
          'Cache-Control': 'no-store',
        };
        if (up.headers['content-length']) outHeaders['Content-Length'] = up.headers['content-length'];
        if (up.headers['accept-ranges']) outHeaders['Accept-Ranges'] = up.headers['accept-ranges'];
        if (up.headers['content-range']) outHeaders['Content-Range'] = up.headers['content-range'];
        response.writeHead(up.statusCode ?? 502, outHeaders);
        up.pipe(response);
      });
      upstream.on('error', () => {
        if (!response.headersSent) response.writeHead(502);
        response.end('proxy error');
      });
      upstream.end();
      return;
    }
    if (relative === '/') relative = '/index.html';
    let filePath = normalize(join(siteRoot, relative));
    if (filePath.startsWith(siteRoot) && existsSync(filePath) && statSync(filePath).isDirectory()) {
      filePath = join(filePath, 'index.html');
    }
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

async function experimentFrame(page) {
  await page.waitForSelector('#ui-kit-experiment-frame');
  return page.frameLocator('#ui-kit-experiment-frame');
}

async function waitForExperimentSrc(page, fragment) {
  await page.waitForFunction((part) => {
    const frame = document.getElementById('ui-kit-experiment-frame');
    return Boolean(frame?.getAttribute('src')?.includes(part));
  }, fragment, { timeout: 15000 });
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
  const selector = `#ui-kit-lane-${laneId}`;
  await page.locator(selector).waitFor({ state: 'visible' });
  await page.locator(selector).evaluate((el) => el.click());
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
    await waitForExperimentSrc(page, 'experiments/infinite');
    await (await experimentFrame(page)).locator('canvas').first().waitFor({ timeout: 20000 });
    await page.screenshot({
      path: join(screenshotDir, 'ui-kit-infinite.png'),
      type: 'png',
    });

    await clickLane(page, 'chrome');
    await waitForExperimentSrc(page, 'experiments/chrome');
    const chrome = await experimentFrame(page);
    await chrome.locator('#ui-kit-sidebar').waitFor({ state: 'attached' });
    await chrome.locator('#ui-kit-minimap').waitFor({ state: 'attached' });
    await chrome.locator('#ui-kit-bottom-bar').waitFor({ state: 'attached' });
    await chrome.locator('#ui-kit-filters').waitFor({ state: 'attached' });
    await chrome.locator('#ui-kit-thumb-field').waitFor({ state: 'attached' });
    if ((await chrome.locator('canvas').count()) < 1) {
      throw new Error('Chrome minimap canvas missing');
    }

    await clickLane(page, 'floaters');
    await page.waitForFunction(() => document.getElementById('ui-kit-stage')?.hidden);
    if (await page.locator('#ui-kit-experiment-frame').count()) {
      throw new Error('Infinite island remained after Floaters');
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
    await waitForExperimentSrc(page, 'experiments/waves');
    await (await experimentFrame(page)).locator('canvas').first().waitFor({ timeout: 20000 });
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
    await waitForExperimentSrc(page, 'experiments/kinetic');
    const kineticFrame = await experimentFrame(page);
    await kineticFrame.locator('canvas').first().waitFor({ timeout: 20000 });
    const kineticBody = await kineticFrame.locator('body').innerText();
    if (/Application error/i.test(kineticBody)) {
      throw new Error(`Kinetic crashed: ${kineticBody.slice(0, 240)}`);
    }

    await clickLane(page, 'voxels');
    await page.waitForSelector('#ui-kit-voxels-toggle');
    await waitForExperimentSrc(page, 'experiments/voxels');
    const voxels = await experimentFrame(page);
    await voxels.locator('canvas').first().waitFor({ timeout: 20000 });
    await page.waitForFunction(() => {
      const frame = document.getElementById('ui-kit-experiment-frame');
      const doc = frame?.contentDocument;
      const overlay = doc?.getElementById('loading-overlay');
      if (!overlay) return true;
      const style = frame.contentWindow.getComputedStyle(overlay);
      return overlay.classList.contains('loaded')
        || overlay.style.display === 'none'
        || style.opacity === '0'
        || style.visibility === 'hidden';
    }, null, { timeout: 25000 });

    await clickLane(page, 'bloom');
    await waitForExperimentSrc(page, 'experiments/bloom');
    await (await experimentFrame(page)).locator('#ui-kit-bloom-video').waitFor();
    await clickLane(page, 'floaters');
    await page.waitForFunction(() => (
      document.getElementById('ui-kit-stage')?.hidden
      && !document.getElementById('ui-kit-experiment-frame')
    ));

    await clickLane(page, 'sort');
    await waitForExperimentSrc(page, 'experiments/sort');
    const sort = await experimentFrame(page);
    const clickSort = async (id) => {
      const button = sort.locator(`#${id}`);
      await button.waitFor({ state: 'visible' });
      await button.evaluate((el) => el.click());
    };
    await clickSort('ui-kit-sort-enter');
    await sort.locator('#ui-kit-sort-enter').evaluate((el) => {
      if (el.dataset.fired !== '1') {
        throw new Error('Sort enter did not mark data-fired');
      }
    });
    await clickSort('ui-kit-sort-exit');
    await clickSort('ui-kit-sort-switch');

    await clickLane(page, 'figma');
    await waitForExperimentSrc(page, 'experiments/figma');
    const figma = await experimentFrame(page);
    await figma.locator('#ui-kit-figma-glsl').waitFor();
    await figma.locator('#ui-kit-figma-sidebar .side-btn').first().waitFor({ timeout: 20000 });
    await figma.locator('#ui-kit-figma-video').first().waitFor({ state: 'attached', timeout: 20000 });
    if ((await figma.locator('#ui-kit-figma-sidebar .side-btn').count()) < 5) {
      throw new Error('Figma sandbox is missing effect buttons');
    }

    await clickLane(page, 'floaters');
    await page.waitForFunction(() => (
      document.getElementById('ui-kit-stage')?.hidden
      && document.getElementById('canvas-container')?.querySelector('canvas')?.style.visibility !== 'hidden'
    ));
    const leftover = await page.evaluate(() => ({
      frame: Boolean(document.getElementById('ui-kit-experiment-frame')),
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
    if (leftover.frame || leftover.bloom || leftover.sort || leftover.figma || leftover.canvases !== 0) {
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
