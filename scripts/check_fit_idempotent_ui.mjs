#!/usr/bin/env node
/**
 * Browser UI check: repeat Fit does not enlarge content or change the camera
 * distance. Covers Video 3D, Pixel 3D, BEAMS Keyword, and BEAMS Video.
 */
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = join(fileURLToPath(new URL('..', import.meta.url)));
const siteRoot = join(root, 'site');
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

function scaleKey(sample) {
  return `${sample.id}:${sample.sx.toFixed(4)}:${sample.sy.toFixed(4)}:${sample.layoutH}`;
}

function assertStable(label, before, after) {
  if (after.zoom !== '100') {
    throw new Error(`${label}: zoom was ${after.zoom}, expected 100`);
  }
  if (Math.abs(after.distance - before.distance) > 0.5) {
    throw new Error(
      `${label}: camera distance drifted ${before.distance} → ${after.distance}`,
    );
  }
  const compare = (kind, left, right) => {
    if (left.length === 0 || right.length === 0) {
      throw new Error(`${label}: missing ${kind} samples`);
    }
    const rightById = new Map(right.map((item) => [item.id, item]));
    left.slice(0, 8).forEach((item) => {
      const next = rightById.get(item.id);
      if (!next) throw new Error(`${label}: lost ${kind} ${item.id}`);
      if (Math.abs(next.sy - item.sy) > 0.01) {
        throw new Error(
          `${label}: ${kind} ${item.id} scale ${item.sy} → ${next.sy}`,
        );
      }
      if (
        item.layoutH != null
        && next.layoutH != null
        && Math.abs(next.layoutH - item.layoutH) > 1e-6
      ) {
        throw new Error(
          `${label}: ${kind} ${item.id} layoutFit ${item.layoutH} → ${next.layoutH}`,
        );
      }
    });
  };
  if (before.videos.length > 0) compare('video', before.videos, after.videos);
  if (before.labels.length > 0) compare('label', before.labels, after.labels);
  if (before.headers.length > 0) compare('header', before.headers, after.headers);
  before.videos.forEach((item) => {
    if (item.color === 0x555555) {
      throw new Error(`${label}: video ${item.id} still uses gray 0x555555`);
    }
  });
  const beforeKeys = before.videos.slice(0, 3).map(scaleKey).join('|');
  const afterKeys = after.videos.slice(0, 3).map(scaleKey).join('|');
  if (before.videos.length > 0 && beforeKeys !== afterKeys) {
    throw new Error(`${label}: sampled video scales changed`);
  }
}

async function probeScene(page) {
  return page.evaluate(() => {
    const scene = window.__scene;
    const controls = window.__orbitControls;
    if (!scene || !controls) return null;
    const videos = [];
    const labels = [];
    const headers = [];
    scene.traverse((object) => {
      const kind = object.userData?.kind;
      if (!kind) return;
      const sample = {
        id: object.userData.id ?? object.userData.header?.code ?? kind,
        sx: object.scale.x,
        sy: object.scale.y,
        layoutH: object.userData.layoutFitHalfHeight ?? null,
        visH: object.userData.fitHalfHeight ?? null,
        color: object.material?.color?.getHex?.() ?? null,
      };
      if (kind === 'video') videos.push(sample);
      if (kind === 'label') labels.push(sample);
      if (kind === 'beams-header') headers.push(sample);
    });
    return {
      zoom: document.getElementById('zoom-percentage-input')?.value,
      distance: controls.object.position.distanceTo(controls.target),
      videos,
      labels,
      headers,
    };
  });
}

async function waitForSamples(page, { videos = 0, labels = 0, headers = 0 } = {}) {
  await page.waitForFunction((needed) => {
    const scene = window.__scene;
    if (!scene) return false;
    let videoCount = 0;
    let labelCount = 0;
    let headerCount = 0;
    scene.traverse((object) => {
      const kind = object.userData?.kind;
      if (kind === 'video') videoCount += 1;
      if (kind === 'label') labelCount += 1;
      if (kind === 'beams-header') headerCount += 1;
    });
    return (
      videoCount >= needed.videos
      && labelCount >= needed.labels
      && headerCount >= needed.headers
    );
  }, { videos, labels, headers }, { timeout: 15000 });
}

async function clickFitTimes(page, times) {
  for (let index = 0; index < times; index += 1) {
    await page.click('#fit-view-button');
    await page.waitForTimeout(1700);
  }
}

async function stabilizeControls(page) {
  await page.evaluate(() => {
    if (!window.__orbitControls) return;
    window.__orbitControls.autoRotate = false;
    window.__orbitControls.enableDamping = false;
  });
}

async function checkLayout(page, label, sampleNeeds) {
  await waitForSamples(page, sampleNeeds);
  await stabilizeControls(page);
  await page.click('#fit-view-button');
  await page.waitForTimeout(1700);
  const before = await probeScene(page);
  if (!before) throw new Error(`${label}: scene probe failed`);
  await clickFitTimes(page, 5);
  const after = await probeScene(page);
  assertStable(label, before, after);
}

async function main() {
  const { server, origin } = await startStaticServer();
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  try {
    await page.goto(origin, { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => {
      const OriginalOrbitControls = globalThis.THREE.OrbitControls;
      globalThis.THREE.OrbitControls = function ProbeOrbitControls(...args) {
        const controls = new OriginalOrbitControls(...args);
        window.__orbitControls = controls;
        return controls;
      };
      globalThis.THREE.OrbitControls.prototype = OriginalOrbitControls.prototype;
      const OriginalScene = globalThis.THREE.Scene;
      globalThis.THREE.Scene = function ProbeScene(...args) {
        const scene = new OriginalScene(...args);
        window.__scene = scene;
        return scene;
      };
      globalThis.THREE.Scene.prototype = OriginalScene.prototype;
    });

    await page.waitForSelector('#start-button', { state: 'visible', timeout: 30000 });
    await page.click('#start-button');
    await page.waitForTimeout(4000);
    await checkLayout(page, 'Video 3D', { videos: 8 });

    await page.locator('label[for="mode-pixel"]').click();
    await page.waitForTimeout(1800);
    await checkLayout(page, 'Pixel 3D', { videos: 8 });

    await page.locator('label[for="mode-beams"]').click();
    await page.waitForTimeout(1800);
    await checkLayout(page, 'BEAMS Keyword', { labels: 8, headers: 5 });

    await page.locator('label[for="viz-video"]').click();
    await page.waitForTimeout(1800);
    await checkLayout(page, 'BEAMS Video', { videos: 8, labels: 8, headers: 5 });

    if (pageErrors.length > 0) {
      throw new Error(`Page errors: ${pageErrors.join('; ')}`);
    }
    console.log('Fit idempotent UI check passed.');
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
