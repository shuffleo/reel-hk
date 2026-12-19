#!/usr/bin/env node
/**
 * Browser UI check: Video focus uses an 80%/20% topbar–HUD band, CLOSEST VIDEO header,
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

async function projectedKindPoints(page, kind) {
  return page.evaluate((nodeKind) => {
    const camera = window.__orbitControls?.object;
    const scene = window.__explorerScene;
    if (!camera || !scene) return [];
    camera.updateMatrixWorld();
    const width = window.innerWidth;
    const height = window.innerHeight;
    const points = [];
    scene.traverse((object) => {
      if (object.userData?.kind !== nodeKind || !object.visible) return;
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
        });
      }
    });
    return points;
  }, kind);
}

async function projectedVideoPoints(page) {
  return projectedKindPoints(page, 'video');
}

async function scopePanelState(page) {
  return page.evaluate(() => {
    const panel = document.getElementById('video-scope-panel');
    const canvas = document.getElementById('video-scope-canvas');
    const hidden = Boolean(panel?.hidden);
    const display = panel ? getComputedStyle(panel).display : 'none';
    let signal = false;
    let signature = '';
    try {
      const ctx = canvas?.getContext('2d');
      if (!ctx || !canvas) {
        signature = 'missing';
      } else {
        const { data, width, height } = ctx.getImageData(0, 0, canvas.width, canvas.height);
        let sum = 0;
        for (let i = 0; i < data.length; i += 4) {
          sum += data[i] * 3 + data[i + 1] * 5 + data[i + 2] * 7;
          if (data[i] > 24 || data[i + 1] > 24 || data[i + 2] > 28) signal = true;
        }
        signature = `${width}x${height}:${sum}`;
      }
    } catch (error) {
      signature = `error:${error?.name ?? 'x'}`;
    }
    return {
      hidden,
      display,
      visible: !hidden && display !== 'none',
      signal,
      signature,
      active: panel?.querySelector('[aria-pressed="true"]')?.dataset.scope ?? null,
      videoTime: window.__hoverPreviewVideo?.currentTime ?? 0,
      paused: window.__hoverPreviewVideo?.paused ?? true,
    };
  });
}

async function waitForVideoScope(page) {
  await page.waitForFunction(() => {
    const panel = document.getElementById('video-scope-panel');
    if (!panel || panel.hidden || getComputedStyle(panel).display === 'none') return false;
    const video = window.__hoverPreviewVideo;
    return Boolean(video && !video.paused && video.currentTime > 0.5);
  }, null, { timeout: 8000 });
  await page.waitForFunction(() => {
    const canvas = document.getElementById('video-scope-canvas');
    if (!canvas) return false;
    try {
      const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
      for (let i = 0; i < data.length; i += 4) {
        if (data[i] > 24 || data[i + 1] > 24 || data[i + 2] > 28) return true;
      }
      return false;
    } catch {
      return false;
    }
  }, null, { timeout: 8000 });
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
      const halfW = (object.userData.fitHalfWidth ?? 0)
        * Math.abs((object.userData.focusBaseScale ?? object.scale).x
          / (object.userData.baseScale?.x || 1));
      const topLeft = object.position.clone();
      const bottomRight = object.position.clone();
      topLeft.x -= halfW;
      topLeft.y += half;
      bottomRight.x += halfW;
      bottomRight.y -= half;
      topLeft.project(camera);
      bottomRight.project(camera);
      const screenH = Math.abs(top.y - bottom.y) * height / 2;
      const row = {
        id: object.userData.id,
        screenH,
        left: Math.min(
          (topLeft.x * 0.5 + 0.5) * window.innerWidth,
          (bottomRight.x * 0.5 + 0.5) * window.innerWidth,
        ),
        right: Math.max(
          (topLeft.x * 0.5 + 0.5) * window.innerWidth,
          (bottomRight.x * 0.5 + 0.5) * window.innerWidth,
        ),
        top: Math.min(
          (-topLeft.y * 0.5 + 0.5) * height,
          (-bottomRight.y * 0.5 + 0.5) * height,
        ),
        bottom: Math.max(
          (-topLeft.y * 0.5 + 0.5) * height,
          (-bottomRight.y * 0.5 + 0.5) * height,
        ),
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
    // The production R2 policy is origin-scoped. Replay CORS locally so
    // Rec.709 scope sampling can read the already-playing preview frame.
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
          // Page already closed while a prefetch was in flight.
        }
      }
    });

    await page.goto(origin, { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => {
      window.__hoverPreviewVideo = null;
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

      const OriginalVideoTexture = globalThis.THREE.VideoTexture;
      globalThis.THREE.VideoTexture = function ProbeVideoTexture(video) {
        window.__hoverPreviewVideo = video;
        return new OriginalVideoTexture(video);
      };
      globalThis.THREE.VideoTexture.prototype = OriginalVideoTexture.prototype;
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

    const points = await projectedVideoPoints(page);
    if (points.length === 0) {
      throw new Error('Could not locate a video thumbnail');
    }
    let focused = false;
    for (const point of points.slice(0, 24)) {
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
        focused = true;
        break;
      }
    }
    if (!focused) {
      throw new Error('Could not enter Video Embedding focus');
    }
    await page.waitForTimeout(900);
    await waitForVideoScope(page);
    const waveformState = await scopePanelState(page);
    if (!waveformState.visible) {
      throw new Error(`Video scope panel stayed hidden in focus: ${JSON.stringify(waveformState)}`);
    }
    if (waveformState.videoTime <= 0.5 || waveformState.paused) {
      throw new Error(`Focus preview was not playing: ${JSON.stringify(waveformState)}`);
    }
    if (!waveformState.signal) {
      throw new Error(`Waveform canvas stayed blank: ${JSON.stringify(waveformState)}`);
    }
    if (waveformState.active !== 'waveform') {
      throw new Error(`Default scope was ${waveformState.active}`);
    }
    await page.click('#video-scope-panel [data-scope="parade"]');
    await page.waitForFunction(() => (
      document.querySelector('#video-scope-panel [data-scope="parade"]')?.getAttribute('aria-pressed') === 'true'
    ), null, { timeout: 2000 });
    await page.waitForTimeout(200);
    const paradeState = await scopePanelState(page);
    if (paradeState.active !== 'parade') {
      throw new Error(`Parade did not become active: ${JSON.stringify(paradeState)}`);
    }
    if (!paradeState.signal) {
      throw new Error(`Parade canvas stayed blank: ${JSON.stringify(paradeState)}`);
    }
    if (paradeState.signature === waveformState.signature) {
      throw new Error(`Parade did not change pixels: ${JSON.stringify(paradeState)}`);
    }
    mkdirSync(screenshotDir, { recursive: true });
    writeFileSync(
      join(screenshotDir, 'focus-video-scopes.png'),
      await page.screenshot({ type: 'png' }),
    );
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
    const band = await page.evaluate(() => {
      const viewportHeight = window.innerHeight;
      const topbar = document.getElementById('view-controls');
      const hud = document.getElementById('hover-detail');
      const gradient = document.querySelector('.hover-detail-gradient');
      const topbarBottom = topbar?.getBoundingClientRect().bottom ?? 0;
      let hudTop = viewportHeight;
      const hudRect = hud?.getBoundingClientRect();
      if (hudRect && hudRect.height > 0) hudTop = hudRect.top;
      const gradientRect = gradient?.getBoundingClientRect();
      if (gradientRect && gradientRect.height > 0) {
        hudTop = Math.min(hudTop, gradientRect.top);
      }
      const header = document.getElementById('focus-related-header');
      return {
        topbarBottom,
        hudTop,
        usable: hudTop - topbarBottom,
        header: header ? header.getBoundingClientRect() : null,
      };
    });
    if (!snapshot?.center) {
      throw new Error('Focus center mesh was missing');
    }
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
    if (!band.header || band.header.top < band.topbarBottom - 1 || band.header.bottom > band.hudTop + 1) {
      throw new Error(`CLOSEST VIDEO header ${JSON.stringify(band.header)} left the usable band ${JSON.stringify(band)}`);
    }
    if (band.header && snapshot.center) {
      const overlapsHero = band.header.left < snapshot.center.right
        && band.header.right > snapshot.center.left
        && band.header.top < snapshot.center.bottom
        && band.header.bottom > snapshot.center.top;
      if (overlapsHero) {
        throw new Error('CLOSEST VIDEO header overlapped the hero');
      }
    }
    const heroRatio = snapshot.center.screenH / band.usable;
    if (heroRatio < 0.65 || heroRatio > 0.95) {
      throw new Error(`Hero screen height ratio ${heroRatio.toFixed(3)} is outside 0.65–0.95 of the usable band`);
    }
    snapshot.related.forEach((row) => {
      const ratio = row.screenH / band.usable;
      if (ratio < 0.10 || ratio > 0.35) {
        throw new Error(`Related ${row.id} height ratio ${ratio.toFixed(3)} is outside 0.10–0.35 of the usable band`);
      }
    });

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

    const relatedHoverScope = await scopePanelState(page);
    if (relatedHoverScope.visible) {
      throw new Error(`Video scopes stayed up while hovering a related tile: ${JSON.stringify(relatedHoverScope)}`);
    }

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
    const beamsHeader = await page.evaluate(() => {
      const header = document.getElementById('focus-related-header');
      return header ? header.getBoundingClientRect().toJSON() : null;
    });
    if (beamsHeader && beams.center) {
      const overlapsHero = beamsHeader.left < beams.center.right
        && beamsHeader.right > beams.center.left
        && beamsHeader.top < beams.center.bottom
        && beamsHeader.bottom > beams.center.top;
      if (overlapsHero) {
        throw new Error('BEAMS Video CLOSEST VIDEO header overlapped the hero');
      }
    }

    const phyPoint = await page.evaluate(() => {
      const camera = window.__orbitControls?.object;
      const scene = window.__explorerScene;
      if (!camera || !scene) return null;
      camera.updateMatrixWorld();
      let found = null;
      scene.traverse((object) => {
        if (object.userData?.id !== 'phy0002' || object.userData?.kind !== 'video' || !object.visible) {
          return;
        }
        const projected = object.position.clone().project(camera);
        found = {
          x: (projected.x * 0.5 + 0.5) * window.innerWidth,
          y: (-projected.y * 0.5 + 0.5) * window.innerHeight,
          z: projected.z,
        };
      });
      return found && found.z > -1 && found.z < 1 ? found : null;
    });
    if (phyPoint) {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);
      await page.mouse.click(phyPoint.x, phyPoint.y);
      const phyEntered = await page.waitForFunction(
        () => document.body.classList.contains('focus-active')
          && document.getElementById('hover-detail')?.getAttribute('data-node-id') === 'phy0002',
        null,
        { timeout: 2500 },
      ).then(() => true).catch(() => false);
      if (phyEntered) {
        await page.evaluate(() => {
          window.__focusCenterId = 'phy0002';
        });
        await page.waitForTimeout(900);
        const phy = await focusSnapshot(page);
        const phyHeader = await page.evaluate(() => {
          const header = document.getElementById('focus-related-header');
          return header && !header.hidden ? header.getBoundingClientRect().toJSON() : null;
        });
        if (phyHeader && phy?.center) {
          const overlapsHero = phyHeader.left < phy.center.right
            && phyHeader.right > phy.center.left
            && phyHeader.top < phy.center.bottom
            && phyHeader.bottom > phy.center.top;
          if (overlapsHero) {
            throw new Error('phy0002 CLOSEST VIDEO header overlapped the hero');
          }
        }
      }
    }

    writeFileSync(
      join(screenshotDir, 'focus-beams-video.png'),
      await page.screenshot({ type: 'png' }),
    );

    await page.keyboard.press('Escape');
    await page.waitForFunction(
      () => !document.body.classList.contains('focus-active'),
      null,
      { timeout: 4000 },
    );
    const hoverOnlyPoints = await projectedVideoPoints(page);
    if (hoverOnlyPoints.length === 0) {
      throw new Error('Could not locate a video thumbnail after leaving focus');
    }
    await page.mouse.move(hoverOnlyPoints[0].x, hoverOnlyPoints[0].y);
    await page.waitForFunction(() => (
      document.getElementById('hover-detail')?.classList.contains('is-visible')
      && document.getElementById('hover-detail')?.getAttribute('data-node-kind') === 'video'
      && !document.body.classList.contains('focus-active')
    ), null, { timeout: 4000 });
    const hoverOnlyScope = await scopePanelState(page);
    if (hoverOnlyScope.visible) {
      throw new Error(`Video scopes showed on hover-only HUD: ${JSON.stringify(hoverOnlyScope)}`);
    }

    await page.locator('label[for="mode-label"]').click();
    await page.waitForTimeout(1800);
    await page.evaluate(() => {
      if (window.__orbitControls) {
        window.__orbitControls.autoRotate = false;
        window.__orbitControls.enableDamping = false;
      }
    });
    const labelPoints = await projectedKindPoints(page, 'label');
    let labelFocused = false;
    for (const point of labelPoints.slice(0, 16)) {
      await page.keyboard.press('Escape');
      await page.waitForTimeout(200);
      await page.mouse.click(point.x, point.y);
      const entered = await page.waitForFunction(
        () => document.body.classList.contains('focus-active')
          && document.querySelector('.hover-detail-content')?.getAttribute('data-hud-kind') === 'label',
        null,
        { timeout: 1800 },
      ).then(() => true).catch(() => false);
      if (entered) {
        labelFocused = true;
        break;
      }
    }
    if (!labelFocused) {
      throw new Error('Could not enter Text Embedding label focus');
    }
    const labelScope = await scopePanelState(page);
    if (labelScope.visible) {
      throw new Error(`Video scopes showed on label HUD: ${JSON.stringify(labelScope)}`);
    }

    if (pageErrors.length > 0) {
      throw new Error(`Page errors: ${pageErrors.join('; ')}`);
    }
    console.log(
      'Focus video UI check passed:',
      `hero=${heroRatio.toFixed(3)}`,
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
