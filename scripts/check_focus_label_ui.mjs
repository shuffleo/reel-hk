#!/usr/bin/env node
/**
 * Browser UI check: enter Text Embedding focus and verify similarity
 * connectors, numeric badges, and HUD thumbnail CSS contracts.
 */
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, existsSync, statSync, writeFileSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = join(fileURLToPath(new URL('..', import.meta.url)));
const siteRoot = join(root, 'site');
const screenshotPath = join(root, 'tmp', 'focus-label-connectors.png');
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

async function projectedLabelPoints(page) {
  return page.evaluate(() => {
    const camera = window.__orbitControls?.object;
    if (!camera) return [];
    camera.updateMatrixWorld();
    const width = window.innerWidth;
    const height = window.innerHeight;
    return (window.__labelSprites ?? [])
      .filter((sprite) => sprite.visible && sprite.userData?.kind === 'label')
      .map((sprite) => {
        const projected = sprite.position.clone().project(camera);
        return {
          id: sprite.userData.id,
          x: (projected.x * 0.5 + 0.5) * width,
          y: (-projected.y * 0.5 + 0.5) * height,
          z: projected.z,
        };
      })
      .filter((point) => (
        point.x > 48
        && point.x < width - 48
        && point.y > 110
        && point.y < height - 96
        && point.z > -1
        && point.z < 1
      ));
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
      window.__hoverHit = null;
      window.__focusRibbons = [];
      window.__focusBadges = [];
      window.__labelSprites = [];
      window.__sceneNodes = [];

      const OriginalOrbitControls = globalThis.THREE.OrbitControls;
      globalThis.THREE.OrbitControls = function ProbeOrbitControls(...args) {
        const controls = new OriginalOrbitControls(...args);
        window.__orbitControls = controls;
        return controls;
      };
      globalThis.THREE.OrbitControls.prototype = OriginalOrbitControls.prototype;

      const originalAdd = globalThis.THREE.Object3D.prototype.add;
      globalThis.THREE.Object3D.prototype.add = function probeAdd(...objects) {
        objects.forEach((object) => {
          if (object?.userData?.focusRibbon) {
            window.__focusRibbons.push(object);
          }
          if (object?.isSprite && object.renderOrder >= 10000) {
            window.__focusBadges.push(object);
          }
          if (object?.userData?.id) {
            window.__sceneNodes.push(object);
          }
          if (object?.isSprite && object.userData?.kind === 'label') {
            window.__labelSprites.push(object);
          }
        });
        return originalAdd.apply(this, objects);
      };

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
    await page.waitForFunction(
      () => (window.__sceneNodes ?? []).length > 0,
      null,
      { timeout: 20000 },
    );
    await page.locator('label[for="mode-label"]').click();
    await page.waitForFunction(
      () => (window.__labelSprites ?? []).some((sprite) => sprite.visible),
      null,
      { timeout: 15000 },
    );
    await page.evaluate(() => {
      const toggle = document.getElementById('auto-rotate-toggle');
      if (toggle) {
        toggle.checked = false;
        toggle.dispatchEvent(new Event('change', { bubbles: true }));
      }
      if (window.__orbitControls) window.__orbitControls.autoRotate = false;
    });
    await page.waitForTimeout(1800);
    await page.locator('#similarity-threshold-slider').evaluate((el) => {
      el.value = '0.25';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.waitForTimeout(200);

    const labelPoints = await projectedLabelPoints(page);
    if (labelPoints.length === 0) {
      throw new Error('Could not locate a text label in the canvas');
    }
    let focused = false;
    for (const labelPoint of labelPoints.slice(0, 12)) {
      await page.evaluate(() => {
        window.__focusRibbons = [];
        window.__focusBadges = [];
      });
      await page.mouse.click(labelPoint.x, labelPoint.y);
      focused = await page.waitForFunction(
        () => document.body.classList.contains('focus-active'),
        null,
        { timeout: 2000 },
      ).then(() => true).catch(() => false);
      if (focused) break;
    }
    if (!focused) {
      throw new Error('Could not enter Text Embedding focus');
    }

    await page.waitForFunction(
      () => {
        const header = document.getElementById('focus-related-header');
        if (!header || header.hidden || header.textContent !== 'CLOSEST LABEL') return false;
        const opacity = Number.parseFloat(getComputedStyle(header).opacity);
        return Number.isFinite(opacity) && opacity > 0.9;
      },
      null,
      { timeout: 4000 },
    );
    const overlay = await page.evaluate(() => {
      const camera = window.__orbitControls?.object;
      const sprite = window.__focusBadges.find((item) => item.visible) ?? window.__focusBadges[0];
      let badgeScreenHeight = 0;
      if (camera && sprite) {
        sprite.updateMatrixWorld(true);
        const top = new globalThis.THREE.Vector3(0, 0.5, 0).applyMatrix4(sprite.matrixWorld);
        const bottom = new globalThis.THREE.Vector3(0, -0.5, 0).applyMatrix4(sprite.matrixWorld);
        top.project(camera);
        bottom.project(camera);
        badgeScreenHeight = Math.abs(top.y - bottom.y) * window.innerHeight / 2;
      }
      const tile = document.querySelector('.hover-detail-thumbnail');
      const tileStyle = tile ? getComputedStyle(tile) : null;
      const strip = document.querySelector('.hover-detail-thumbnails');
      const stripStyle = strip ? getComputedStyle(strip) : null;
      return {
        ribbonCount: window.__focusRibbons.filter((mesh) => mesh.visible !== false).length,
        badgeCount: window.__focusBadges.length,
        badgeScreenHeight,
        header: document.getElementById('focus-related-header')?.textContent?.trim() ?? '',
        headerHidden: document.getElementById('focus-related-header')?.hidden ?? true,
        hudVisible: document.getElementById('hover-detail')?.classList.contains('is-visible') ?? false,
        tileCount: document.querySelectorAll('.hover-detail-thumbnail').length,
        tileRadius: tileStyle?.borderTopLeftRadius ?? null,
        tileBorder: tileStyle?.borderTopWidth ?? null,
        stripOverflowX: stripStyle?.overflowX ?? null,
      };
    });

    if (overlay.ribbonCount !== 0) {
      throw new Error(`Expected no focus connector ribbons, found ${overlay.ribbonCount}`);
    }
    if (overlay.badgeCount < 1) {
      throw new Error('Expected numeric similarity badges in focus');
    }
    if (overlay.header !== 'CLOSEST LABEL' || overlay.headerHidden) {
      throw new Error(`Focus header was ${JSON.stringify({
        header: overlay.header,
        hidden: overlay.headerHidden,
      })}, expected CLOSEST LABEL`);
    }
    if (overlay.badgeScreenHeight < 18 || overlay.badgeScreenHeight > 48) {
      throw new Error(
        `Similarity badge screen height ${overlay.badgeScreenHeight.toFixed(1)}px is outside 18–48px`,
      );
    }
    if (overlay.tileCount > 0) {
      if (overlay.tileRadius !== '0px') {
        throw new Error(`HUD thumb radius should be 0, got ${overlay.tileRadius}`);
      }
      if (overlay.tileBorder && overlay.tileBorder !== '0px') {
        throw new Error(`HUD thumb stroke should be 0, got ${overlay.tileBorder}`);
      }
      if (overlay.stripOverflowX !== 'auto') {
        throw new Error(`HUD thumb strip overflow-x should be auto, got ${overlay.stripOverflowX}`);
      }
    }

    mkdirSync(join(root, 'tmp'), { recursive: true });
    mkdirSync((process.env.REEL_SCREENSHOTS || 'reports/screenshots'), { recursive: true });
    const png = await page.screenshot({ fullPage: false });
    writeFileSync(screenshotPath, png);
    writeFileSync(`${process.env.REEL_SCREENSHOTS || 'reports/screenshots'}/focus-label-3d.png`, png);

    if (pageErrors.length > 0) {
      throw new Error(`Page errors: ${pageErrors.join('; ')}`);
    }
    console.log(
      'Focus label UI check passed:',
      `ribbons=${overlay.ribbonCount}`,
      `badges=${overlay.badgeCount}`,
      `header=${overlay.header}`,
      `badgePx=${overlay.badgeScreenHeight.toFixed(1)}`,
      screenshotPath,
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
