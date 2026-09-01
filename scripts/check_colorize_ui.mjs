#!/usr/bin/env node
/**
 * Browser UI check: Colorize source overlays AI/Human fills, fade on hover,
 * and exclusive category toggle. Captures a Video 3D screenshot.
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

async function collectOverlays(page) {
  return page.evaluate(() => {
    const scene = window.__explorerScene;
    if (!scene) return [];
    const rows = [];
    scene.traverse((object) => {
      if (object.name !== 'colorizeOverlay') return;
      const parent = object.parent;
      rows.push({
        id: parent?.userData?.id ?? null,
        source: parent?.userData?.source ?? null,
        opacity: object.material?.opacity ?? null,
        hex: object.material?.color ? `#${object.material.color.getHexString()}` : null,
        visible: object.visible,
      });
    });
    return rows;
  });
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
        window.__explorerScene = scene;
        return scene;
      };
      globalThis.THREE.Scene.prototype = OriginalScene.prototype;

      const originalIntersect = globalThis.THREE.Raycaster.prototype.intersectObjects;
      globalThis.THREE.Raycaster.prototype.intersectObjects = function probeIntersect(...args) {
        const hits = originalIntersect.apply(this, args);
        const object = hits[0]?.object;
        window.__hoverHit = object
          ? { id: object.userData?.id, kind: object.userData?.kind }
          : null;
        return hits;
      };
    });

    await page.waitForSelector('#start-button', { state: 'visible', timeout: 30000 });
    await page.click('#start-button');
    await page.waitForTimeout(4000);
    await page.evaluate(() => {
      if (!window.__orbitControls) return;
      window.__orbitControls.autoRotate = false;
      window.__orbitControls.enableDamping = false;
    });

    await page.click('#filter-panel-toggle');
    await page.waitForSelector('#colorize-source-toggle', { state: 'visible' });
    await page.click('#colorize-source-toggle');
    await page.waitForFunction(() => (
      document.getElementById('colorize-source-toggle')?.checked === true
      && document.getElementById('colorize-category-toggle')?.checked === false
    ));

    const emptyPoint = await page.evaluate(() => {
      const camera = window.__orbitControls?.object;
      const scene = window.__explorerScene;
      if (!camera || !scene) return { x: 8, y: 8 };
      camera.updateMatrixWorld();
      const occupied = [];
      scene.traverse((object) => {
        if (object.userData?.kind !== 'video' || !object.visible) return;
        const projected = object.position.clone().project(camera);
        occupied.push({
          x: (projected.x * 0.5 + 0.5) * window.innerWidth,
          y: (-projected.y * 0.5 + 0.5) * window.innerHeight,
        });
      });
      for (let y = 8; y < 100; y += 8) {
        for (let x = 8; x < 100; x += 8) {
          if (occupied.every((point) => Math.hypot(point.x - x, point.y - y) > 56)) {
            return { x, y };
          }
        }
      }
      return { x: 8, y: 8 };
    });
    await page.mouse.move(emptyPoint.x, emptyPoint.y);

    await page.waitForFunction(() => {
      const scene = window.__explorerScene;
      if (!scene) return false;
      let count = 0;
      let ready = 0;
      scene.traverse((object) => {
        if (object.name !== 'colorizeOverlay') return;
        count += 1;
        if (object.visible && object.material?.opacity > 0.5) ready += 1;
      });
      return count >= 200 && ready === count;
    }, null, { timeout: 10000 });

    const sourceOverlays = await collectOverlays(page);
    const ai = sourceOverlays.filter((row) => row.source === 'AI');
    const human = sourceOverlays.filter((row) => row.source === 'Human');
    if (ai.length === 0 || human.length === 0) {
      throw new Error('Colorize source did not cover both AI and Human meshes');
    }
    const overlayFillOk = (row, hex) => (
      row.hex === hex && Math.abs((row.opacity ?? 0) - 0.6) < 0.01
    );
    const badAi = ai.filter((row) => !overlayFillOk(row, '#3d7eff'));
    if (badAi.length > 0) {
      throw new Error(`AI overlays were ${JSON.stringify(badAi.slice(0, 3))}`);
    }
    const badHuman = human.filter((row) => !overlayFillOk(row, '#f5d547'));
    if (badHuman.length > 0) {
      throw new Error(`Human overlays were ${JSON.stringify(badHuman.slice(0, 3))}`);
    }

    mkdirSync(screenshotDir, { recursive: true });
    await page.screenshot({
      path: join(screenshotDir, 'colorize-source-video-3d.png'),
      type: 'png',
    });

    let hoverPoint = null;
    for (let y = 80; y < 680 && !hoverPoint; y += 24) {
      for (let x = 80; x < 900 && !hoverPoint; x += 24) {
        await page.mouse.move(x, y);
        await page.waitForTimeout(40);
        const hit = await page.evaluate(() => window.__hoverHit);
        if (hit?.kind === 'video') hoverPoint = { x, y, id: hit.id };
      }
    }
    if (!hoverPoint) {
      throw new Error('Could not locate a video thumbnail to hover');
    }
    await page.mouse.move(hoverPoint.x, hoverPoint.y);
    await page.waitForFunction((id) => {
      const scene = window.__explorerScene;
      if (!scene) return false;
      let hovered = null;
      let othersOpaque = true;
      scene.traverse((object) => {
        if (object.name !== 'colorizeOverlay') return;
        const parentId = object.parent?.userData?.id;
        if (parentId === id) hovered = object.material?.opacity;
        else if (object.material?.opacity !== 0.6) othersOpaque = false;
      });
      return hovered === 0 && othersOpaque;
    }, hoverPoint.id, { timeout: 8000 });

    await page.mouse.move(10, 10);
    await page.waitForFunction(() => {
      const scene = window.__explorerScene;
      if (!scene) return false;
      let ready = 0;
      scene.traverse((object) => {
        if (object.name === 'colorizeOverlay' && object.material?.opacity === 0.6) {
          ready += 1;
        }
      });
      return ready >= 50;
    }, null, { timeout: 8000 });

    await page.click('#colorize-category-toggle');
    await page.waitForFunction(() => (
      document.getElementById('colorize-source-toggle')?.checked === false
      && document.getElementById('colorize-category-toggle')?.checked === true
    ));
    const categoryOverlays = await collectOverlays(page);
    if (categoryOverlays.filter((row) => row.visible).some((row) => (
      row.hex === '#3d7eff' || row.hex === '#f5d547'
    ))) {
      throw new Error('Category colorize kept source fills');
    }
    if (categoryOverlays.filter((row) => row.visible && row.opacity === 0.6).length < 50) {
      throw new Error('Category overlays were not visible at 60%');
    }

    if (pageErrors.length > 0) {
      throw new Error(`Page errors: ${pageErrors.join('; ')}`);
    }
    console.log('Colorize UI check passed:', sourceOverlays.length, 'overlays');
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
