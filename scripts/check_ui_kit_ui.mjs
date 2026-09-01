#!/usr/bin/env node
/**
 * Browser UI check: welcome UI Kit opens a black empty canvas; Space radios
 * can switch back to Video Embedding with video meshes.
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

async function main() {
  const { server, origin } = await startStaticServer();
  const browser = await chromium.launch({ headless: true });
  mkdirSync(screenshotDir, { recursive: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  try {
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

    await page.click('#ui-kit-button');
    await page.waitForFunction(() => (
      document.getElementById('preloader-modal')?.style.display === 'none'
      && document.getElementById('mode-ui-kit')?.checked === true
      && document.querySelector('#canvas-container canvas')
    ), null, { timeout: 20000 });

    const empty = await page.evaluate(() => ({
      analysis: document.body.classList.contains('analysis-layout'),
      canvasHidden: document.getElementById('canvas-container')?.hidden,
      canvasDisplay: getComputedStyle(document.getElementById('canvas-container')).display,
      orbitHidden: document.getElementById('orbit-control-group')?.hidden,
      fitHidden: document.getElementById('fit-view-button')?.hidden,
    }));
    if (empty.analysis || empty.canvasHidden || empty.canvasDisplay === 'none') {
      throw new Error(`UI Kit hid the canvas: ${JSON.stringify(empty)}`);
    }
    if (!empty.orbitHidden || !empty.fitHidden) {
      throw new Error(`UI Kit left Orbit/Fit visible: ${JSON.stringify(empty)}`);
    }
    const meshCount = await countVideoMeshes(page);
    if (meshCount !== 0) {
      throw new Error(`UI Kit had ${meshCount} video meshes`);
    }

    await page.screenshot({
      path: join(screenshotDir, 'ui-kit-empty.png'),
      type: 'png',
    });

    await page.locator('label[for="mode-video"]').click();
    await page.waitForFunction(() => (
      document.getElementById('mode-video')?.checked === true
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

    if (pageErrors.length > 0) {
      throw new Error(`Page errors: ${pageErrors.join('; ')}`);
    }
    console.log('UI Kit welcome space check passed.');
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
