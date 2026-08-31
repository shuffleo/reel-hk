#!/usr/bin/env node
/**
 * Browser UI check: hold the pointer over a video thumbnail and verify that
 * the muted hover preview keeps playing, then verify label thumbnails render
 * in the metadata HUD.
 */
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = join(fileURLToPath(new URL('..', import.meta.url)));
const siteRoot = join(root, 'site');
const MEDIA_ORIGIN = 'https://pub-a45ce3f33c7040d9b08abe06a8db39ef.r2.dev';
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

async function main() {
  const { server, origin } = await startStaticServer();
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  try {
    // The production R2 policy is intentionally origin-scoped. Add the
    // production CORS response in this local-only check so it tests playback
    // behavior independently from the local server's random port.
    await page.route(`${MEDIA_ORIGIN}/**`, async (route) => {
      const response = await route.fetch();
      await route.fulfill({
        response,
        headers: {
          ...response.headers(),
          'access-control-allow-origin': '*',
          'access-control-expose-headers': 'Accept-Ranges,Content-Length,Content-Range,ETag',
        },
      });
    });

    await page.goto(origin, { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => {
      window.__hoverPreviewVideo = null;
      window.__hoverHit = null;

      const OriginalVideoTexture = globalThis.THREE.VideoTexture;
      globalThis.THREE.VideoTexture = function ProbeVideoTexture(video) {
        window.__hoverPreviewVideo = video;
        return new OriginalVideoTexture(video);
      };
      globalThis.THREE.VideoTexture.prototype = OriginalVideoTexture.prototype;

      const originalIntersect = globalThis.THREE.Raycaster.prototype.intersectObjects;
      globalThis.THREE.Raycaster.prototype.intersectObjects = function probeIntersect(...args) {
        const hits = originalIntersect.apply(this, args);
        const object = hits[0]?.object;
        window.__hoverHit = object
          ? {
            id: object.userData?.id,
            kind: object.userData?.kind,
            scale: {
              x: object.scale.x,
              y: object.scale.y,
              z: object.scale.z,
            },
            unitScale: object.userData?.unitScale
              ? {
                x: object.userData.unitScale.x,
                y: object.userData.unitScale.y,
                z: object.userData.unitScale.z,
              }
              : null,
          }
          : null;
        if (object?.userData?.id) {
          window.__hoverMeshes ??= new Map();
          window.__hoverMeshes.set(object.userData.id, object);
        }
        return hits;
      };
    });

    await page.waitForSelector('#start-button', { state: 'visible', timeout: 30000 });
    await page.click('#start-button');
    await page.waitForTimeout(7000);

    let hoverPoint = null;
    for (let y = 100; y < 700 && !hoverPoint; y += 20) {
      for (let x = 40; x < 640 && !hoverPoint; x += 20) {
        await page.mouse.move(x, y);
        await page.waitForTimeout(60);
        const hit = await page.evaluate(() => window.__hoverHit);
        if (hit?.kind === 'video') {
          hoverPoint = { x, y, hit };
        }
      }
    }
    if (!hoverPoint) {
      throw new Error('Could not locate a video thumbnail in the canvas');
    }
    if (!hoverPoint.hit.scale || !hoverPoint.hit.unitScale) {
      throw new Error('Could not read thumbnail scale before hover preview');
    }
    const scaleBefore = {
      scale: hoverPoint.hit.scale,
      unitScale: hoverPoint.hit.unitScale,
    };

    await page.mouse.move(hoverPoint.x, hoverPoint.y);
    await page.waitForFunction(() => {
      const video = window.__hoverPreviewVideo;
      return Boolean(
        video
        && !video.paused
        && video.readyState >= 2
        && video.currentTime > 0.5
        && document.getElementById('auto-rotate-toggle')?.checked === false
        && document.getElementById('hover-detail')?.classList.contains('is-visible'),
      );
    }, null, { timeout: 15000 });

    const scaleAfter = await page.evaluate((id) => {
      const mesh = window.__hoverMeshes?.get(id);
      if (!mesh) return null;
      return {
        scale: { x: mesh.scale.x, y: mesh.scale.y, z: mesh.scale.z },
        unitScale: {
          x: mesh.userData.unitScale.x,
          y: mesh.userData.unitScale.y,
          z: mesh.userData.unitScale.z,
        },
      };
    }, hoverPoint.hit.id);
    if (!scaleAfter) {
      throw new Error('Could not read thumbnail scale after hover preview');
    }
    const scaleChanged = ['x', 'y', 'z'].some((axis) => (
      Math.abs(scaleAfter.scale[axis] - scaleBefore.scale[axis]) > 1e-6
      || Math.abs(scaleAfter.unitScale[axis] - scaleBefore.unitScale[axis]) > 1e-6
    ));
    if (scaleChanged) {
      throw new Error(
        `Hover preview changed mesh scale from ${JSON.stringify(scaleBefore)} to ${JSON.stringify(scaleAfter)}`,
      );
    }

    await page.locator('label[for="mode-label"]').click();
    await page.waitForTimeout(1800);
    let labelPoint = null;
    for (let y = 100; y < 700 && !labelPoint; y += 20) {
      for (let x = 40; x < 640 && !labelPoint; x += 20) {
        await page.mouse.move(x, y);
        await page.waitForTimeout(60);
        const hit = await page.evaluate(() => window.__hoverHit);
        if (hit?.kind === 'label') {
          labelPoint = { x, y, hit };
        }
      }
    }
    if (!labelPoint) {
      throw new Error('Could not locate a label in the canvas');
    }
    await page.mouse.move(labelPoint.x, labelPoint.y);
    await page.waitForFunction(() => (
      document.getElementById('hover-detail')?.classList.contains('is-visible')
      && document.querySelectorAll('.hover-detail-thumbnail img').length > 0
    ), null, { timeout: 5000 });

    if (pageErrors.length > 0) {
      throw new Error(`Page errors: ${pageErrors.join('; ')}`);
    }
    console.log(
      'Hover preview UI check passed:',
      hoverPoint.hit.id,
      'label:',
      labelPoint.hit.id,
    );
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
