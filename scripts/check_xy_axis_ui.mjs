#!/usr/bin/env node
/**
 * Browser UI check: Pixel Information → XY Axis scatters thumbs on IP_* axes,
 * Colorize Source still overlays, and the XY accordion hides off this layout.
 */
import { mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = join(fileURLToPath(new URL('..', import.meta.url)));
const siteRoot = join(root, 'site');
const screenshotDir = (process.env.REEL_SCREENSHOTS || 'reports/screenshots');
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

async function installSceneProbe(page) {
  await page.evaluate(() => {
    const OriginalScene = globalThis.THREE.Scene;
    globalThis.THREE.Scene = function ProbeScene(...args) {
      const scene = new OriginalScene(...args);
      window.__explorerScene = scene;
      return scene;
    };
    globalThis.THREE.Scene.prototype = OriginalScene.prototype;
  });
}

async function collectVideoPositions(page) {
  return page.evaluate(() => {
    const scene = window.__explorerScene;
    if (!scene) return [];
    const rows = [];
    scene.traverse((object) => {
      if (object.userData?.kind !== 'video' || !object.visible) return;
      rows.push({
        id: object.userData.id,
        x: object.position.x,
        y: object.position.y,
      });
    });
    return rows;
  });
}

function uniqueSpread(positions) {
  const keys = new Set(positions.map((row) => `${row.x.toFixed(3)},${row.y.toFixed(3)}`));
  const xs = positions.map((row) => row.x);
  const ys = positions.map((row) => row.y);
  return {
    unique: keys.size,
    originCount: positions.filter((row) => Math.abs(row.x) < 1e-6 && Math.abs(row.y) < 1e-6).length,
    xSpan: Math.max(...xs) - Math.min(...xs),
    ySpan: Math.max(...ys) - Math.min(...ys),
  };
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
    await installSceneProbe(page);
    await page.waitForSelector('#start-button', { state: 'visible', timeout: 30000 });
    await page.click('#start-button');
    await page.waitForTimeout(2500);

    await page.locator('label[for="mode-pixel"]').click();
    await page.waitForTimeout(600);
    await page.locator('label[for="viz-xy-axis"]').click();
    await page.waitForFunction(() => (
      document.getElementById('viz-xy-axis')?.checked === true
      && document.getElementById('xy-axis-settings')?.hidden === false
    ), null, { timeout: 10000 });
    await page.waitForTimeout(1600);

    await page.click('#filter-panel-toggle');
    await page.waitForSelector('#xy-axis-settings', { state: 'visible', timeout: 8000 });
    const defaults = await page.evaluate(() => ({
      x: document.getElementById('xy-axis-x')?.value,
      y: document.getElementById('xy-axis-y')?.value,
      xLabel: document.getElementById('xy-axis-x')?.selectedOptions?.[0]?.textContent,
    }));
    if (defaults.x !== 'IP_SatMed' || defaults.y !== 'IP_PctVer') {
      throw new Error(`XY defaults were ${JSON.stringify(defaults)}`);
    }
    if (!defaults.xLabel?.includes('saturation median')) {
      throw new Error(`X label was ${defaults.xLabel}`);
    }

    await page.waitForFunction(() => {
      const scene = window.__explorerScene;
      if (!scene) return false;
      let count = 0;
      scene.traverse((object) => {
        if (object.userData?.kind === 'video' && object.visible) count += 1;
      });
      return count >= 50;
    }, null, { timeout: 15000 });

    await page.waitForFunction(() => {
      const scene = window.__explorerScene;
      if (!scene) return false;
      let overlay = false;
      scene.traverse((object) => {
        if (object.name === 'xyAxisGroup' && object.children.length > 0) overlay = true;
      });
      return overlay;
    }, null, { timeout: 8000 });

    const before = uniqueSpread(await collectVideoPositions(page));
    if (before.unique < 20 || before.originCount > 5 || before.xSpan < 1 || before.ySpan < 1) {
      throw new Error(`XY thumbs stacked on origin: ${JSON.stringify(before)}`);
    }
    const overlap = await page.evaluate(() => {
      const scene = window.__explorerScene;
      const thumbs = [];
      scene.traverse((object) => {
        if (object.userData?.kind !== 'video' || !object.visible) return;
        const hw = Number(object.userData.layoutFitHalfWidth ?? object.userData.fitHalfWidth);
        const hh = Number(object.userData.layoutFitHalfHeight ?? object.userData.fitHalfHeight);
        thumbs.push({
          x: object.position.x,
          y: object.position.y,
          hw,
          hh,
        });
      });
      let max = 0;
      for (let i = 0; i < thumbs.length; i += 1) {
        for (let j = i + 1; j < thumbs.length; j += 1) {
          const a = thumbs[i];
          const b = thumbs[j];
          const overlapW = Math.max(
            0,
            Math.min(a.x + a.hw, b.x + b.hw) - Math.max(a.x - a.hw, b.x - b.hw),
          );
          const overlapH = Math.max(
            0,
            Math.min(a.y + a.hh, b.y + b.hh) - Math.max(a.y - a.hh, b.y - b.hh),
          );
          const area = Math.min(4 * a.hw * a.hh, 4 * b.hw * b.hh);
          const ratio = area > 0 ? (overlapW * overlapH) / area : 0;
          if (ratio > max) max = ratio;
        }
      }
      return { max, count: thumbs.length };
    });
    if (overlap.max > 0.4 + 1e-4) {
      throw new Error(`XY thumbs overlap ${overlap.max} of AABB area (max 0.4)`);
    }

    const sampleBefore = (await collectVideoPositions(page))[0];
    await page.selectOption('#xy-axis-y', 'IP_BrtMed');
    await page.waitForTimeout(1600);
    const after = uniqueSpread(await collectVideoPositions(page));
    const sampleAfter = (await collectVideoPositions(page)).find((row) => row.id === sampleBefore?.id);
    const moved = await page.evaluate(() => (
      document.getElementById('xy-axis-y')?.value === 'IP_BrtMed'
    ));
    if (!moved) throw new Error('Y dropdown did not change');
    if (after.ySpan < 1) {
      throw new Error(`Y axis change did not spread thumbs: ${JSON.stringify(after)}`);
    }
    if (
      sampleBefore
      && sampleAfter
      && sampleBefore.x === sampleAfter.x
      && sampleBefore.y === sampleAfter.y
    ) {
      throw new Error(`Thumb ${sampleBefore.id} did not move after axis change`);
    }

    await page.locator('#colorize-source-toggle').click();
    await page.waitForFunction(() => {
      const scene = window.__explorerScene;
      if (!scene) return false;
      let ready = 0;
      scene.traverse((object) => {
        if (object.name === 'colorizeOverlay' && object.visible && object.material?.opacity > 0.5) {
          ready += 1;
        }
      });
      return ready >= 50;
    }, null, { timeout: 10000 });

    await page.screenshot({
      path: join(screenshotDir, 'pixel-xy-axis.png'),
      type: 'png',
    });

    await page.locator('label[for="viz-2d-scatter"]').click();
    await page.waitForFunction(() => (
      document.getElementById('viz-2d-scatter')?.checked === true
      && document.getElementById('xy-axis-settings')?.hidden === true
    ), null, { timeout: 8000 });
    const scatterOverlay = await page.evaluate(() => {
      const scene = window.__explorerScene;
      let count = 0;
      scene?.traverse((object) => {
        if (object.name === 'xyAxisGroup') count += object.children.length;
      });
      return count;
    });
    if (scatterOverlay > 0) {
      throw new Error(`XY overlay stayed on scatter (${scatterOverlay} children)`);
    }

    await page.locator('label[for="viz-analysis"]').click();
    await page.waitForSelector('#analysis-panel', { state: 'visible', timeout: 15000 });
    const analysisHidden = await page.evaluate(() => (
      document.getElementById('xy-axis-settings')?.hidden === true
    ));
    if (!analysisHidden) {
      throw new Error('XY accordion stayed visible on Analysis');
    }

    if (pageErrors.length > 0) {
      throw new Error(`Page errors: ${pageErrors.join('; ')}`);
    }
    console.log('XY Axis UI check passed:', before);
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
