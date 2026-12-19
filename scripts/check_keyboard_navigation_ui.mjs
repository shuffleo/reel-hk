#!/usr/bin/env node
/**
 * Browser UI check: verify keyboard pan shortcuts use the same camera path as
 * the bottom-right navigation buttons and that the zoom ceiling is 1500%.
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

function coordinatesChanged(before, after) {
  return ['x', 'y', 'z'].some((axis) => Math.abs(after[axis] - before[axis]) > 0.001);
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
    });

    await page.waitForSelector('#start-button', { state: 'visible', timeout: 30000 });
    await page.click('#start-button');
    await page.waitForTimeout(7000);

    await page.click('#navigation-panel-toggle');
    await page.waitForSelector('#zoom-percentage-input', { state: 'visible' });
    await page.evaluate(() => {
      if (!window.__orbitControls) return;
      window.__orbitControls.autoRotate = false;
      window.__orbitControls.enableDamping = false;
    });
    await page.waitForTimeout(200);

    const initial = await page.evaluate(() => ({
      zoomMax: document.getElementById('zoom-percentage-input')?.max,
      pose: document.getElementById('camera-pose-input')?.value,
      position: {
        x: window.__orbitControls.object.position.x,
        y: window.__orbitControls.object.position.y,
        z: window.__orbitControls.object.position.z,
      },
      target: {
        x: window.__orbitControls.target.x,
        y: window.__orbitControls.target.y,
        z: window.__orbitControls.target.z,
      },
    }));
    if (initial.zoomMax !== '1500') {
      throw new Error(`Zoom max was ${initial.zoomMax}, expected 1500`);
    }
    if (!/^p:-?\d/.test(initial.pose ?? '')) {
      throw new Error(`View pose was missing after start: ${initial.pose}`);
    }

    await page.keyboard.down('ArrowRight');
    await page.waitForFunction((before) => {
      const target = window.__orbitControls.target;
      return ['x', 'y', 'z'].some((axis) => (
        Math.abs(target[axis] - before[axis]) > 0.001
      ));
    }, initial.target, { timeout: 2000 });
    const feedback = await page.evaluate(() => ({
      active: document.getElementById('pan-right-button')?.classList.contains(
        'pan-button-pressed',
      ),
      target: {
        x: window.__orbitControls.target.x,
        y: window.__orbitControls.target.y,
        z: window.__orbitControls.target.z,
      },
    }));
    await page.keyboard.up('ArrowRight');
    await page.waitForTimeout(350);

    if (!feedback.active) {
      throw new Error('ArrowRight did not flash the Pan right button');
    }
    if (!coordinatesChanged(initial.target, feedback.target)) {
      throw new Error('ArrowRight did not move the camera target');
    }

    await page.locator('#zoom-percentage-input').fill('1500');
    await page.locator('#zoom-percentage-input').dispatchEvent('change');
    await page.locator('#zoom-percentage-input').blur();
    await page.waitForFunction(() => (
      document.getElementById('zoom-percentage-input')?.value === '1500'
    ));
    const zoomValue = await page.locator('#zoom-percentage-input').inputValue();
    if (zoomValue !== '1500') {
      throw new Error(`Zoom input settled at ${zoomValue}, expected 1500`);
    }
    const zoomed = await page.evaluate(() => {
      const controls = window.__orbitControls;
      const distance = controls.object.position.distanceTo(controls.target);
      return {
        distance,
        minDistance: controls.minDistance,
      };
    });
    if (Math.abs(zoomed.distance - zoomed.minDistance) > 0.05) {
      throw new Error(
        `1500% zoom distance ${zoomed.distance} did not reach minDistance ${zoomed.minDistance}`,
      );
    }

    const zoomedPose = await page.locator('#camera-pose-input').inputValue();
    if (zoomedPose === initial.pose) {
      throw new Error('View pose did not update after zoom');
    }

    const poseReadonly = await page.locator('#camera-pose-input').getAttribute('readonly');
    if (poseReadonly === null) {
      throw new Error('View pose input is still editable');
    }

    await page.hover('#camera-pose-input');
    await page.waitForFunction(() => (
      document.getElementById('camera-pose-hint')?.hidden === false
      && document.getElementById('camera-pose-hint')?.textContent === 'Copy to clipboard'
    ));

    await page.evaluate(() => {
      window.__copiedPose = [];
      const clipboard = navigator.clipboard ?? {};
      clipboard.writeText = async (text) => {
        window.__copiedPose.push(text);
      };
      Object.defineProperty(navigator, 'clipboard', {
        configurable: true,
        value: clipboard,
      });
    });
    await page.click('#camera-pose-input');
    const copied = await page.evaluate(() => window.__copiedPose);
    if (copied.length !== 1 || copied[0] !== zoomedPose) {
      throw new Error(`View pose click copied ${JSON.stringify(copied)}, expected ${zoomedPose}`);
    }
    await page.waitForFunction(() => (
      document.getElementById('camera-pose-hint')?.textContent === 'Copied'
    ));
    const poseAfterCopy = await page.evaluate(() => ({
      value: document.getElementById('camera-pose-input')?.value,
      position: {
        x: window.__orbitControls.object.position.x,
        y: window.__orbitControls.object.position.y,
        z: window.__orbitControls.object.position.z,
      },
    }));
    if (poseAfterCopy.value !== zoomedPose) {
      throw new Error('Copying the view pose changed the field value');
    }

    if (pageErrors.length > 0) {
      throw new Error(`Page errors: ${pageErrors.join('; ')}`);
    }
    console.log('Keyboard navigation UI check passed.');
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
