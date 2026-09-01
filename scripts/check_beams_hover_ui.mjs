#!/usr/bin/env node
/**
 * Browser UI check: BEAMS Keyword has no label-hover dim; BEAMS Video dims
 * videos outside the hovered keyword cell. Captures Keyword and Video shots.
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

async function stabilizeControls(page) {
  await page.evaluate(() => {
    if (!window.__orbitControls) return;
    window.__orbitControls.autoRotate = false;
    window.__orbitControls.enableDamping = false;
  });
}

async function waitForKind(page, kind, minimum = 4) {
  await page.waitForFunction((needed) => {
    const scene = window.__explorerScene;
    if (!scene) return false;
    let count = 0;
    scene.traverse((object) => {
      if (object.userData?.kind === needed.kind && object.visible) count += 1;
    });
    return count >= needed.minimum;
  }, { kind, minimum }, { timeout: 20000 });
}

async function projectedLabels(page) {
  return page.evaluate(() => {
    const camera = window.__orbitControls?.object;
    const scene = window.__explorerScene;
    if (!camera || !scene) return [];
    camera.updateMatrixWorld();
    const width = window.innerWidth;
    const height = window.innerHeight;
    const points = [];
    scene.traverse((object) => {
      if (object.userData?.kind !== 'label' || !object.visible) return;
      const projected = object.position.clone().project(camera);
      const x = (projected.x * 0.5 + 0.5) * width;
      const y = (-projected.y * 0.5 + 0.5) * height;
      if (
        x > 80
        && x < width - 80
        && y > 120
        && y < height - 80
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
  });
}

async function hoverSnapshot(page) {
  return page.evaluate(() => {
    const scene = window.__explorerScene;
    if (!scene) return null;
    const labels = [];
    const videos = [];
    scene.traverse((object) => {
      const kind = object.userData?.kind;
      if (kind !== 'label' && kind !== 'video') return;
      const row = {
        id: object.userData.id,
        instanceId: object.userData.instanceId ?? null,
        opacity: object.material?.opacity ?? 1,
        scaleY: object.scale.y,
        baseY: object.userData.baseScale?.y ?? object.scale.y,
      };
      if (kind === 'label') labels.push(row);
      else videos.push(row);
    });
    return { labels, videos };
  });
}

async function hoverLabel(page, point) {
  await page.mouse.move(point.x, point.y);
  await page.waitForTimeout(400);
}

async function assertBeamsVideoNoOverlap(page) {
  await page.waitForFunction(() => {
    const scene = window.__explorerScene;
    if (!scene) return false;
    let videos = 0;
    let textured = 0;
    scene.traverse((object) => {
      if (object.userData?.kind !== 'video' || !object.visible) return;
      videos += 1;
      if (object.userData.thumbnailTexture) textured += 1;
    });
    return videos >= 8 && textured >= 8;
  }, null, { timeout: 20000 });
  await page.click('#fit-view-button');
  await page.waitForTimeout(1800);
  const report = await page.evaluate(() => {
    const camera = window.__orbitControls.object;
    const scene = window.__explorerScene;
    camera.updateMatrixWorld();
    const width = window.innerWidth;
    const height = window.innerHeight;
    const quads = [];
    scene.traverse((object) => {
      if (object.userData?.kind !== 'video' || !object.visible) return;
      const hw = object.userData.fitHalfWidth ?? 0;
      const hh = object.userData.fitHalfHeight ?? 0;
      const xs = [];
      const ys = [];
      [
        { x: -hw, y: hh },
        { x: hw, y: hh },
        { x: hw, y: -hh },
        { x: -hw, y: -hh },
      ].forEach((offset) => {
        const world = object.position.clone();
        world.x += offset.x;
        world.y += offset.y;
        world.project(camera);
        xs.push((world.x * 0.5 + 0.5) * width);
        ys.push((-world.y * 0.5 + 0.5) * height);
      });
      quads.push({
        id: object.userData.instanceId ?? object.userData.id,
        left: Math.min(...xs),
        right: Math.max(...xs),
        top: Math.min(...ys),
        bottom: Math.max(...ys),
      });
    });
    const overlaps = [];
    for (let i = 0; i < quads.length; i += 1) {
      for (let j = i + 1; j < quads.length; j += 1) {
        const a = quads[i];
        const b = quads[j];
        const hitX = a.left < b.right - 1 && a.right > b.left + 1;
        const hitY = a.top < b.bottom - 1 && a.bottom > b.top + 1;
        if (hitX && hitY) overlaps.push(`${a.id}|${b.id}`);
      }
    }
    return { count: quads.length, overlaps };
  });
  if (report.count < 8) {
    throw new Error(`BEAMS Video: expected packed thumbs, got ${report.count}`);
  }
  if (report.overlaps.length > 0) {
    throw new Error(
      `BEAMS Video thumbs overlapped: ${report.overlaps.slice(0, 8).join(', ')}`,
    );
  }
}

async function main() {
  const { server, origin } = await startStaticServer();
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));
  mkdirSync(screenshotDir, { recursive: true });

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
    await stabilizeControls(page);

    await page.locator('label[for="mode-beams"]').click();
    await page.waitForTimeout(2200);
    await stabilizeControls(page);
    await waitForKind(page, 'label', 8);
    await waitForKind(page, 'beams-header', 5);

    const keywordPoints = await projectedLabels(page);
    if (keywordPoints.length === 0) {
      throw new Error('BEAMS Keyword: no on-screen labels');
    }
    await hoverLabel(page, keywordPoints[0]);
    const keywordHover = await hoverSnapshot(page);
    const dimmedKeyword = (keywordHover?.labels ?? []).filter(
      (label) => label.opacity < 0.99,
    );
    if (dimmedKeyword.length > 0) {
      throw new Error(
        `BEAMS Keyword: hovering a label dimmed ${dimmedKeyword.length} labels`,
      );
    }
    const keywordShot = join(screenshotDir, 'beams-keyword-hover.png');
    await page.screenshot({ path: keywordShot, fullPage: false });

    await page.locator('label[for="viz-video"]').click();
    await page.waitForTimeout(2200);
    await stabilizeControls(page);
    await waitForKind(page, 'video', 8);
    await waitForKind(page, 'label', 8);
    await assertBeamsVideoNoOverlap(page);
    writeFileSync(
      join(screenshotDir, 'beams-video-pack.png'),
      await page.screenshot({ type: 'png' }),
    );

    const videoPoints = await projectedLabels(page);
    if (videoPoints.length === 0) {
      throw new Error('BEAMS Video: no on-screen keyword labels');
    }
    let videoHover = null;
    let hoveredId = null;
    for (const point of videoPoints.slice(0, 16)) {
      await hoverLabel(page, point);
      const snapshot = await hoverSnapshot(page);
      const hovered = snapshot.labels.find((label) => label.id === point.id);
      const others = snapshot.videos.filter((video) => (
        !video.instanceId || !video.instanceId.startsWith(`${point.id}:`)
      ));
      const dimmedVideos = others.filter((video) => video.opacity < 0.9);
      if (hovered && dimmedVideos.length > 0) {
        videoHover = snapshot;
        hoveredId = point.id;
        break;
      }
    }
    if (!videoHover) {
      throw new Error('BEAMS Video: hovering a keyword did not dim other videos');
    }
    const groupVideos = videoHover.videos.filter((video) => (
      video.instanceId && video.instanceId.startsWith(`${hoveredId}:`)
    ));
    const fadedGroup = groupVideos.filter((video) => video.opacity < 0.99);
    if (fadedGroup.length > 0) {
      throw new Error('BEAMS Video: videos in the hovered cell were dimmed');
    }
    const hoveredLabel = videoHover.labels.find((label) => label.id === hoveredId);
    if ((hoveredLabel?.opacity ?? 0) < 0.99) {
      throw new Error('BEAMS Video: hovered keyword was dimmed');
    }
    const otherLabels = videoHover.labels.filter((label) => label.id !== hoveredId);
    const dimmedOtherLabels = otherLabels.filter((label) => label.opacity < 0.9);
    if (otherLabels.length > 0 && dimmedOtherLabels.length === 0) {
      throw new Error('BEAMS Video: other keyword labels stayed fully opaque');
    }
    const videoShot = join(screenshotDir, 'beams-video-keyword-hover.png');
    await page.screenshot({ path: videoShot, fullPage: false });

    writeFileSync(
      join(screenshotDir, 'beams-hover-summary.json'),
      `${JSON.stringify({
        keywordDimmedLabels: dimmedKeyword.length,
        videoHoveredId: hoveredId,
        videoGroupCount: groupVideos.length,
        videoOtherDimmed: videoHover.videos.filter((video) => (
          (!video.instanceId || !video.instanceId.startsWith(`${hoveredId}:`))
          && video.opacity < 0.9
        )).length,
      }, null, 2)}\n`,
    );

    if (pageErrors.length > 0) {
      throw new Error(`page errors: ${pageErrors.join('; ')}`);
    }
    console.log(`BEAMS Keyword hover: other labels stay opaque (${keywordShot})`);
    console.log(`BEAMS Video keyword hover: other videos dim (${videoShot})`);
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
