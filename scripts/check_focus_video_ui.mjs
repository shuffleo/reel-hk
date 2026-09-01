#!/usr/bin/env node
/**
 * Browser UI check: Video focus uses a 60%/20% column, CLOSEST VIDEO header,
 * similarity badges without ribbons, and hovered related tiles draw on top.
 */
import { mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, writeFileSync } from 'node:fs';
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
        points.push({
          id: object.userData.id,
          x,
          y,
          depth: camera.position.distanceTo(object.position),
        });
      }
    });
    return points;
  });
}

async function enterVideoFocus(page) {
  const points = await projectedVideoPoints(page);
  if (points.length === 0) {
    throw new Error('Could not locate a video thumbnail');
  }
  const nearest = [...points].sort((left, right) => left.depth - right.depth);
  for (const point of nearest.slice(0, 24)) {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(200);
    await page.mouse.click(point.x, point.y);
    const entered = await page.waitForFunction(
      () => document.body.classList.contains('focus-active'),
      null,
      { timeout: 1800 },
    ).then(() => true).catch(() => false);
    if (!entered) continue;
    const centerId = await page.waitForFunction(() => {
      const scene = window.__explorerScene;
      let best = null;
      scene?.traverse((object) => {
        const focusScale = object.userData?.focusBaseScale;
        if (
          object.userData?.kind !== 'video'
          || !focusScale
          || !object.visible
        ) {
          return;
        }
        if (!best || focusScale.y > best.scaleY) {
          best = { id: object.userData.id, scaleY: focusScale.y };
        }
      });
      if (best) window.__focusCenterId = best.id;
      return best?.id ?? null;
    }, null, { timeout: 4000 }).catch(() => null);
    if (!centerId) continue;
    const headerReady = await page.waitForFunction(
      () => {
        const header = document.getElementById('focus-related-header');
        if (!header || header.hidden || header.textContent !== 'CLOSEST VIDEO') return false;
        const opacity = Number.parseFloat(getComputedStyle(header).opacity);
        return Number.isFinite(opacity) && opacity > 0.9;
      },
      null,
      { timeout: 4000 },
    ).then(() => true).catch(() => false);
    if (headerReady) return point;
  }
  throw new Error('Could not enter Video Embedding focus');
}

async function setZoomPercent(page, percent) {
  await page.locator('#zoom-percentage-input').evaluate((el, value) => {
    el.value = value;
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }, String(percent));
  await page.waitForFunction(
    (value) => document.getElementById('zoom-percentage-input')?.value === value,
    String(percent),
    { timeout: 4000 },
  );
  await page.waitForTimeout(300);
}

async function assertFocusRatios(snapshot, viewportHeight, label) {
  if (!snapshot?.center) {
    throw new Error(`${label}: focus center mesh was missing`);
  }
  const heroRatio = snapshot.center.screenH / viewportHeight;
  if (heroRatio < 0.48 || heroRatio > 0.72) {
    throw new Error(
      `${label}: hero screen height ratio ${heroRatio.toFixed(3)} is outside 0.48–0.72`,
    );
  }
  snapshot.related.forEach((row) => {
    const ratio = row.screenH / viewportHeight;
    if (ratio < 0.12 || ratio > 0.32) {
      throw new Error(
        `${label}: related ${row.id} height ratio ${ratio.toFixed(3)} is outside 0.12–0.32`,
      );
    }
  });
  return heroRatio;
}

async function measureFocusAtZoom(page, percent) {
  await page.keyboard.press('Escape');
  await page.waitForFunction(
    () => !document.body.classList.contains('focus-active'),
    null,
    { timeout: 4000 },
  ).catch(() => {});
  await setZoomPercent(page, percent);
  await page.waitForTimeout(400);
  await enterVideoFocus(page);
  await page.waitForTimeout(900);
  const snapshot = await focusSnapshot(page);
  const heroRatio = await assertFocusRatios(snapshot, 720, `${percent}% zoom`);
  return { snapshot, heroRatio };
}

async function focusSnapshot(page) {
  return page.evaluate(() => {
    const camera = window.__orbitControls?.object;
    const scene = window.__explorerScene;
    if (!camera || !scene) return null;
    camera.updateMatrixWorld();
    const height = window.innerHeight;
    let center = null;
    const related = [];
    let ribbons = 0;
    let badges = 0;
    scene.traverse((object) => {
      if (object.userData?.focusRibbon) ribbons += 1;
      if (object.isSprite && object.renderOrder >= 10000 && object.visible) badges += 1;
      if (object.userData?.kind !== 'video') return;
      const inColumn = object.userData.id === window.__focusCenterId
        || (
          object.userData.focusPickable
          && (object.material?.opacity ?? 0) > 0.5
        );
      if (!inColumn) return;
      const top = object.position.clone();
      const bottom = object.position.clone();
      const half = (object.userData.fitHalfHeight ?? 0)
        * Math.abs((object.userData.focusBaseScale ?? object.scale).y
          / (object.userData.baseScale?.y || 1));
      top.y += half;
      bottom.y -= half;
      top.project(camera);
      bottom.project(camera);
      const screenH = Math.abs(top.y - bottom.y) * height / 2;
      const row = {
        id: object.userData.id,
        screenH,
        renderOrder: object.renderOrder,
        depthTest: object.material?.depthTest,
      };
      if (object.userData.id === window.__focusCenterId) center = row;
      else related.push(row);
    });
    return {
      center,
      related,
      ribbons,
      badges,
      header: document.getElementById('focus-related-header')?.textContent?.trim() ?? '',
      headerHidden: document.getElementById('focus-related-header')?.hidden ?? true,
      neighborCount: window.__focusNeighborIds?.length ?? 0,
    };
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
    });

    await page.waitForSelector('#start-button', { state: 'visible', timeout: 30000 });
    await page.click('#start-button');
    await page.waitForTimeout(2500);
    await page.evaluate(() => {
      if (!window.__orbitControls) return;
      window.__orbitControls.autoRotate = false;
      window.__orbitControls.enableDamping = false;
    });
    await page.waitForTimeout(400);
    await page.click('#filter-panel-toggle');
    await page.evaluate(() => {
      const design = document.getElementById('design-settings');
      if (design) design.open = true;
    });
    await page.waitForSelector('#similarity-threshold-slider', { state: 'visible' });
    await page.locator('#similarity-threshold-slider').evaluate((el) => {
      el.value = '0.25';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.waitForTimeout(200);

    await enterVideoFocus(page);
    await page.waitForTimeout(900);
    await page.evaluate(() => {
      window.__focusNeighborIds = [];
      const scene = window.__explorerScene;
      const centerId = window.__focusCenterId;
      scene?.traverse((object) => {
        if (
          object.userData?.kind === 'video'
          && object.userData.id !== centerId
          && object.userData.focusPickable
          && (object.material?.opacity ?? 0) > 0.5
        ) {
          window.__focusNeighborIds.push(object.userData.id);
        }
      });
    });

    const snapshot = await focusSnapshot(page);
    if (snapshot.ribbons !== 0) {
      throw new Error(`Expected no ribbons, found ${snapshot.ribbons}`);
    }
    if (snapshot.neighborCount < 1) {
      throw new Error('Video focus had no related videos');
    }
    if (snapshot.header !== 'CLOSEST VIDEO' || snapshot.headerHidden) {
      throw new Error(`Header was ${JSON.stringify(snapshot)}`);
    }
    if (snapshot.badges < 1) {
      throw new Error('Expected similarity badges on related videos');
    }
    const heroRatio = await assertFocusRatios(snapshot, 720, 'default zoom');

    mkdirSync(screenshotDir, { recursive: true });
    writeFileSync(
      join(screenshotDir, 'focus-video-3d.png'),
      await page.screenshot({ type: 'png' }),
    );

    const related = snapshot.related[0];
    const relatedPoint = await page.evaluate((id) => {
      const camera = window.__orbitControls.object;
      const scene = window.__explorerScene;
      let found = null;
      scene.traverse((object) => {
        if (object.userData?.id !== id || object.userData?.kind !== 'video') return;
        const projected = object.position.clone().project(camera);
        found = {
          x: (projected.x * 0.5 + 0.5) * window.innerWidth,
          y: (-projected.y * 0.5 + 0.5) * window.innerHeight,
        };
      });
      return found;
    }, related.id);
    if (!relatedPoint) {
      throw new Error('Could not project a related video for hover');
    }
    await page.mouse.move(relatedPoint.x, relatedPoint.y);
    await page.waitForFunction((id) => {
      const scene = window.__explorerScene;
      let hovered = null;
      let center = null;
      scene.traverse((object) => {
        if (object.userData?.kind !== 'video' || !object.visible) return;
        if (object.userData.id === id) hovered = object;
        if (object.userData.id === window.__focusCenterId) center = object;
      });
      return Boolean(
        hovered
        && center
        && hovered.material?.depthTest === false
        && hovered.renderOrder > center.renderOrder,
      );
    }, related.id, { timeout: 5000 });

    await page.keyboard.press('Escape');
    await page.waitForFunction(
      () => !document.body.classList.contains('focus-active'),
      null,
      { timeout: 4000 },
    );
    await page.click('#fit-view-button');
    await page.waitForTimeout(1700);
    mkdirSync(screenshotDir, { recursive: true });
    const zoom80 = await measureFocusAtZoom(page, 80);
    writeFileSync(
      join(screenshotDir, 'focus-zoom-80.png'),
      await page.screenshot({ type: 'png' }),
    );
    const zoom1500 = await measureFocusAtZoom(page, 1500);
    writeFileSync(
      join(screenshotDir, 'focus-zoom-1500.png'),
      await page.screenshot({ type: 'png' }),
    );
    if (Math.abs(zoom80.heroRatio - zoom1500.heroRatio) > 0.08) {
      throw new Error(
        `Hero ratio drifted across zoom: 80%=${zoom80.heroRatio.toFixed(3)} vs 1500%=${zoom1500.heroRatio.toFixed(3)}`,
      );
    }
    await page.keyboard.press('Escape');
    await page.waitForFunction(
      () => !document.body.classList.contains('focus-active'),
      null,
      { timeout: 4000 },
    );
    await page.click('#fit-view-button');
    await page.waitForTimeout(1700);

    await page.locator('label[for="mode-beams"]').click();
    await page.waitForTimeout(400);
    await page.locator('label[for="viz-video"]').click();
    await page.waitForTimeout(1800);
    await page.evaluate(() => {
      if (window.__orbitControls) {
        window.__orbitControls.autoRotate = false;
        window.__orbitControls.enableDamping = false;
      }
    });
    const beamsPoints = await projectedVideoPoints(page);
    let beamsFocused = false;
    for (const point of beamsPoints.slice(0, 24)) {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);
      await page.mouse.click(point.x, point.y);
      const entered = await page.waitForFunction(
        () => document.body.classList.contains('focus-active'),
        null,
        { timeout: 1800 },
      ).then(() => true).catch(() => false);
      if (!entered) continue;
      await page.evaluate((id) => {
        window.__focusCenterId = id;
      }, point.id);
      const headerReady = await page.waitForFunction(
        () => {
          const header = document.getElementById('focus-related-header');
          if (!header || header.hidden || header.textContent !== 'CLOSEST VIDEO') return false;
          const opacity = Number.parseFloat(getComputedStyle(header).opacity);
          return Number.isFinite(opacity) && opacity > 0.9;
        },
        null,
        { timeout: 4000 },
      ).then(() => true).catch(() => false);
      if (headerReady) {
        beamsFocused = true;
        break;
      }
    }
    if (!beamsFocused) {
      throw new Error('Could not enter BEAMS Video focus');
    }
    await page.waitForTimeout(900);
    const beams = await focusSnapshot(page);
    if (beams.header !== 'CLOSEST VIDEO' || beams.headerHidden) {
      throw new Error(`BEAMS Video header was ${JSON.stringify(beams)}`);
    }
    if (beams.neighborCount < 1) {
      throw new Error('BEAMS Video focus stayed solo');
    }
    writeFileSync(
      join(screenshotDir, 'focus-beams-video.png'),
      await page.screenshot({ type: 'png' }),
    );

    if (pageErrors.length > 0) {
      throw new Error(`Page errors: ${pageErrors.join('; ')}`);
    }
    console.log(
      'Focus video UI check passed:',
      `hero=${heroRatio.toFixed(3)}`,
      `hero80=${zoom80.heroRatio.toFixed(3)}`,
      `hero1500=${zoom1500.heroRatio.toFixed(3)}`,
      `related=${snapshot.neighborCount}`,
      `beamsRelated=${beams.neighborCount}`,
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
