#!/usr/bin/env node
/**
 * Browser UI check: hover-to-play is a pointer interaction.
 * Move the mouse onto a video thumbnail and assert the muted preview keeps
 * playing, including after Pixel Analysis → another space (the freeze path).
 */
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, mkdirSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = join(fileURLToPath(new URL('..', import.meta.url)));
const siteRoot = join(root, 'site');
const screenshotDir = (process.env.REEL_SCREENSHOTS || 'reports/screenshots');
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

async function projectedVideoPoints(page) {
  return page.evaluate(() => {
    const camera = window.__orbitControls?.object;
    const scene = window.__explorerScene;
    if (!camera || !scene) return [];
    camera.updateMatrixWorld();
    const width = window.innerWidth;
    const height = window.innerHeight;
    const points = [];
    scene.traverse((object) => {
      if (object.userData?.kind !== 'video' || !object.visible) return;
      const projected = object.position.clone().project(camera);
      const x = (projected.x * 0.5 + 0.5) * width;
      const y = (-projected.y * 0.5 + 0.5) * height;
      if (
        x > 48
        && x < width - 48
        && y > 110
        && y < height - 96
        && projected.z > -1
        && projected.z < 1
      ) {
        points.push({ id: object.userData.id, x, y });
      }
    });
    return points;
  });
}

async function frameVideoById(page, videoId) {
  return page.evaluate((id) => {
    const camera = window.__orbitControls?.object;
    const controls = window.__orbitControls;
    const scene = window.__explorerScene;
    if (!camera || !controls || !scene) return null;
    let mesh = null;
    scene.traverse((object) => {
      if (object.userData?.kind === 'video' && object.userData?.id === id) {
        mesh = object;
      }
    });
    if (!mesh) return null;
    controls.autoRotate = false;
    controls.enableDamping = false;
    controls.target.copy(mesh.position);
    camera.position.set(mesh.position.x, mesh.position.y, mesh.position.z + 90);
    camera.updateMatrixWorld();
    controls.update();
    const projected = mesh.position.clone().project(camera);
    const x = (projected.x * 0.5 + 0.5) * window.innerWidth;
    const y = (-projected.y * 0.5 + 0.5) * window.innerHeight;
    window.__hoverMeshes ??= new Map();
    window.__hoverMeshes.set(id, mesh);
    return {
      id,
      x,
      y,
      scale: { x: mesh.scale.x, y: mesh.scale.y, z: mesh.scale.z },
      unitScale: mesh.userData.unitScale
        ? {
          x: mesh.userData.unitScale.x,
          y: mesh.userData.unitScale.y,
          z: mesh.userData.unitScale.z,
        }
        : null,
    };
  }, videoId);
}

async function hoverVideoUntilPlaying(page, {
  label = 'video thumbnail',
  videoId = null,
  forceDefaultPlane = false,
} = {}) {
  let hoverPoint = null;

  if (videoId) {
    const framed = await frameVideoById(page, videoId);
    if (!framed) {
      throw new Error(`Could not locate ${videoId} in the scene`);
    }
    if (forceDefaultPlane) {
      await page.evaluate((id) => {
        const mesh = window.__hoverMeshes?.get(id);
        if (!mesh) return;
        // Simulate a padded 256×455 still so playback must re-aspect from the WebM.
        mesh.userData.unitScale.set(1, 1, 1);
        const scalar = mesh.userData.worldScalar || 1;
        mesh.userData.baseScale.set(scalar, scalar, scalar);
        mesh.scale.copy(mesh.userData.baseScale);
      }, videoId);
    }
    await page.mouse.move(framed.x, framed.y);
    await page.waitForTimeout(80);
    const hit = await page.evaluate(() => window.__hoverHit);
    if (hit?.kind !== 'video' || hit.id !== videoId) {
      throw new Error(`Could not hover ${videoId}: hit=${JSON.stringify(hit)}`);
    }
    hoverPoint = { x: framed.x, y: framed.y, hit };
  }

  const points = hoverPoint ? null : await projectedVideoPoints(page);
  const candidates = points && points.length > 0
    ? points.slice(0, 16)
    : null;

  if (!hoverPoint && candidates) {
    for (const point of candidates) {
      await page.mouse.move(point.x, point.y);
      await page.waitForTimeout(80);
      const hit = await page.evaluate(() => window.__hoverHit);
      if (hit?.kind === 'video') {
        hoverPoint = { x: point.x, y: point.y, hit };
        break;
      }
    }
  } else if (!hoverPoint) {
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
  }

  if (!hoverPoint) {
    throw new Error(`Could not locate a ${label} with mouse.move`);
  }
  if (!hoverPoint.hit.scale || !hoverPoint.hit.unitScale) {
    throw new Error(`Could not read thumbnail scale before hover preview (${label})`);
  }
  const scaleBefore = {
    scale: hoverPoint.hit.scale,
    unitScale: hoverPoint.hit.unitScale,
  };

  await page.mouse.move(hoverPoint.x, hoverPoint.y);
  const deadline = Date.now() + 15000;
  let playing = false;
  while (Date.now() < deadline) {
    playing = await page.evaluate(() => {
      const video = window.__hoverPreviewVideo;
      return Boolean(
        video
        && !video.paused
        && video.readyState >= 2
        && video.currentTime > 0.5
        && document.getElementById('hover-detail')?.classList.contains('is-visible')
      );
    });
    if (playing) break;
    await page.waitForTimeout(100);
  }
  if (!playing) {
    const debug = await page.evaluate(() => {
      const video = window.__hoverPreviewVideo;
      const canvas = document.querySelector('#canvas-container');
      return {
        hit: window.__hoverHit,
        analysis: document.body.classList.contains('analysis-layout'),
        canvasDisplay: canvas ? getComputedStyle(canvas).display : null,
        hud: document.getElementById('hover-detail')?.classList.contains('is-visible') ?? false,
        autoRotate: document.getElementById('auto-rotate-toggle')?.checked ?? null,
        video: video
          ? {
            paused: video.paused,
            readyState: video.readyState,
            currentTime: video.currentTime,
            src: video.currentSrc || video.src,
            error: video.error?.code ?? null,
            networkState: video.networkState,
          }
          : null,
      };
    });
    throw new Error(`Hover preview did not play (${label}): ${JSON.stringify(debug)}`);
  }

  await page.evaluate(() => {
    const video = window.__hoverPreviewVideo;
    if (video.loop) throw new Error('Hover previews must use explicit replay');
    video.currentTime = video.duration - 0.2;
  });
  await page.waitForFunction(() => {
    const video = window.__hoverPreviewVideo;
    return video && !video.paused && video.currentTime > 0.05 && video.currentTime < 1;
  });

  const scaleAfter = await page.evaluate((id) => {
    const mesh = window.__hoverMeshes?.get(id);
    const video = window.__hoverPreviewVideo;
    if (!mesh) return null;
    const planeAspect = 256 / 455;
    return {
      scale: { x: mesh.scale.x, y: mesh.scale.y, z: mesh.scale.z },
      unitScale: {
        x: mesh.userData.unitScale.x,
        y: mesh.userData.unitScale.y,
        z: mesh.userData.unitScale.z,
      },
      videoWidth: video?.videoWidth ?? 0,
      videoHeight: video?.videoHeight ?? 0,
      planeAspect,
    };
  }, hoverPoint.hit.id);
  if (!scaleAfter) {
    throw new Error(`Could not read thumbnail scale after hover preview (${label})`);
  }
  if (!(scaleAfter.videoWidth > 0) || !(scaleAfter.videoHeight > 0)) {
    throw new Error(`Hover preview missing video pixel size (${label})`);
  }
  const videoAspect = scaleAfter.videoWidth / scaleAfter.videoHeight;
  const meshAspect = (scaleAfter.scale.x / scaleAfter.scale.y) * scaleAfter.planeAspect;
  if (Math.abs(meshAspect - videoAspect) > 0.02) {
    throw new Error(
      `Hover preview stretched WebM (${label}): mesh=${meshAspect.toFixed(4)} video=${videoAspect.toFixed(4)} ${JSON.stringify(scaleAfter)} before=${JSON.stringify(scaleBefore)}`,
    );
  }
  return hoverPoint;
}

async function main() {
  const { server, origin } = await startStaticServer();
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  mkdirSync(screenshotDir, { recursive: true });

  try {
    // The production R2 policy is intentionally origin-scoped. Add the
    // production CORS response in this local-only check so it tests playback
    // behavior independently from the local server's random port.
    await page.route(`${MEDIA_ORIGIN}/**`, async (route) => {
      try {
        const response = await route.fetch();
        await route.fulfill({
          response,
          headers: {
            ...response.headers(),
            'access-control-allow-origin': '*',
            'access-control-expose-headers': 'Accept-Ranges,Content-Length,Content-Range,ETag',
          },
        });
      } catch {
        try {
          await route.abort();
        } catch {
          // Page/context already closed while a prefetch was in flight.
        }
      }
    });

    await page.goto(origin, { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => {
      window.__hoverPreviewVideo = null;
      window.__hoverHit = null;

      const OriginalOrbitControls = globalThis.THREE.OrbitControls;
      globalThis.THREE.OrbitControls = function ProbeOrbitControls(...args) {
        const controls = new OriginalOrbitControls(...args);
        window.__orbitControls = controls;
        controls.autoRotate = false;
        controls.enableDamping = false;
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
    await page.waitForTimeout(4000);
    await page.evaluate(() => {
      if (window.__orbitControls) {
        window.__orbitControls.autoRotate = false;
        window.__orbitControls.enableDamping = false;
      }
      const toggle = document.getElementById('auto-rotate-toggle');
      if (toggle) toggle.checked = false;
    });

    const firstHover = await hoverVideoUntilPlaying(page, { label: 'initial Video Embedding' });
    await page.screenshot({
      path: join(screenshotDir, 'hover-preview-playing.png'),
    });

    await page.mouse.move(0, 0);
    await page.waitForTimeout(400);
    await page.evaluate(() => {
      window.__hoverPreviewVideo = null;
    });
    const humanHover = await hoverVideoUntilPlaying(page, {
      label: 'Human phy0001 WebM aspect after padded still',
      videoId: 'phy0001',
      forceDefaultPlane: true,
    });
    if (humanHover.hit.id !== 'phy0001') {
      throw new Error(`expected phy0001 hover, got ${humanHover.hit.id}`);
    }
    await page.screenshot({
      path: join(screenshotDir, 'hover-phy0001-aspect.png'),
    });

    await page.locator('label[for="mode-pixel"]').click();
    await page.waitForTimeout(800);
    await page.locator('label[for="viz-analysis"]').click();
    await page.waitForSelector('#analysis-panel', { state: 'visible', timeout: 15000 });
    await page.locator('label[for="mode-video"]').click();
    await page.waitForFunction(() => (
      !document.body.classList.contains('analysis-layout')
      && document.getElementById('analysis-panel')?.hidden === true
      && getComputedStyle(document.querySelector('#canvas-container')).display !== 'none'
      && document.getElementById('mode-video')?.checked === true
    ), null, { timeout: 10000 });
    await page.waitForTimeout(1800);
    await page.evaluate(() => {
      if (window.__orbitControls) {
        window.__orbitControls.autoRotate = false;
        window.__orbitControls.enableDamping = false;
      }
      const toggle = document.getElementById('auto-rotate-toggle');
      if (toggle) toggle.checked = false;
      window.__hoverPreviewVideo = null;
    });
    const afterAnalysis = await hoverVideoUntilPlaying(page, {
      label: 'Video Embedding after leaving Analysis',
    });
    await page.screenshot({
      path: join(screenshotDir, 'hover-after-analysis-switch.png'),
    });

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
      firstHover.hit.id,
      'phy0001:',
      humanHover.hit.id,
      'after-analysis:',
      afterAnalysis.hit.id,
      'label:',
      labelPoint.hit.id,
    );
  } finally {
    await page.unrouteAll({ behavior: 'ignoreErrors' }).catch(() => {});
    await browser.close();
    server.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
