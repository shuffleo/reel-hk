#!/usr/bin/env node
import assert from 'node:assert/strict';
import { createReadStream } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const siteRoot = fileURLToPath(new URL('../site/', import.meta.url));
const mime = {
  '.html': 'text/html',
  '.js': 'text/javascript',
  '.css': 'text/css',
  '.json': 'application/json',
  '.jpg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

const server = createServer((request, response) => {
  const { pathname } = new URL(request.url, 'http://127.0.0.1');
  const path = join(siteRoot, pathname === '/' ? 'index.html' : pathname);
  if (relative(siteRoot, path).startsWith('..')) {
    response.writeHead(404).end();
    return;
  }
  const stream = createReadStream(path);
  stream.on('open', () => {
    response.writeHead(200, { 'Content-Type': mime[extname(path)] ?? 'application/octet-stream' });
    stream.pipe(response);
  });
  stream.on('error', () => response.writeHead(404).end());
});

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
const pageErrors = [];
try {
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const demoRequests = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  page.on('request', (request) => {
    const path = new URL(request.url()).pathname;
    if (/\/assets\/experiments\/(?!clips\/)/.test(path)) demoRequests.push(path);
  });
  await page.addInitScript(() => localStorage.setItem('ui.uiKitExperiment', 'waves'));
  await page.route('**/*.webm', (route) => route.abort());

  await page.goto(`http://127.0.0.1:${server.address().port}`, { waitUntil: 'domcontentloaded' });
  const welcome = page.locator('#ui-kit-button');
  const bar = page.locator('#view-controls #ui-kit-experiment-bar');
  const notes = page.locator('#ui-kit-notes');
  const canvas = page.locator('#canvas-container canvas');
  await welcome.waitFor({ timeout: 30000 });
  await bar.waitFor({ state: 'hidden' });

  await page.evaluate(() => {
    const Scene = globalThis.THREE.Scene;
    globalThis.THREE.Scene = class extends Scene {
      constructor(...args) {
        super(...args);
        window.__explorerScene ??= this;
      }
    };
  });

  async function checkFloaters() {
    await bar.waitFor();
    await canvas.waitFor();
    await notes.waitFor();
    assert.equal(await page.locator('#mode-ui-kit').isChecked(), true);
    assert.equal(await page.locator('#orbit-control-group').isHidden(), true);
    assert.equal(await page.locator('#fit-view-button').isHidden(), true);
    assert.deepEqual(await bar.getByRole('button').allTextContents(), ['Floaters']);
    assert.equal(await bar.getByRole('button', { name: 'Floaters' }).getAttribute('aria-pressed'), 'true');
    const barBox = await bar.boundingBox();
    const spaceBox = await page.locator('#space-control-group').boundingBox();
    assert.ok(barBox.y + 1 >= spaceBox.y + spaceBox.height, 'Floaters bar stays below the Space radios');
    assert.deepEqual(await page.evaluate(() => {
      const scene = window.__explorerScene;
      let meshes = 0;
      scene.traverse((object) => { if (object.userData?.kind === 'video') meshes += 1; });
      return {
        meshes,
        color: scene.background.getHexString(),
        lane: document.body.dataset.uiKitLane,
        savedLane: localStorage.getItem('ui.uiKitExperiment'),
        iframes: document.querySelectorAll('iframe').length,
      };
    }), { meshes: 0, color: '121212', lane: 'floaters', savedLane: 'floaters', iframes: 0 });
  }

  await welcome.click();
  await checkFloaters();
  await page.locator('label[for="mode-video"]').click();
  await bar.waitFor({ state: 'hidden' });
  await notes.waitFor({ state: 'hidden' });
  assert.equal(await page.locator('#mode-video').isChecked(), true);
  await page.waitForFunction(() => {
    let meshes = 0;
    window.__explorerScene.traverse((object) => {
      if (object.userData?.kind === 'video') meshes += 1;
    });
    return meshes >= 50;
  });
  await page.locator('label[for="mode-ui-kit"]').click();
  await checkFloaters();
  assert.deepEqual(demoRequests, []);
  assert.deepEqual(pageErrors, []);
  console.log('Floaters is the only UI Kit lane; switching back to Video Embedding restores the meshes.');
} catch (error) {
  if (pageErrors.length) console.error('Explorer page errors:', pageErrors);
  throw error;
} finally {
  await browser.close();
  server.close();
}
