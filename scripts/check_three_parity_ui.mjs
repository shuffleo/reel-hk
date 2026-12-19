#!/usr/bin/env node
/**
 * Visual parity check for Three.js upgrades.
 *
 *   node scripts/check_three_parity_ui.mjs --capture /tmp/three-baseline
 *   node scripts/check_three_parity_ui.mjs --compare /tmp/three-baseline
 *   node scripts/check_three_parity_ui.mjs --capture /tmp/prod --origin https://reel-yau-ma-tei.pages.dev
 *
 * Without --origin it serves the local site/ folder; with it, a deployed site.
 *
 * Captures the WebGL canvas for fixed scenes with auto-rotate and damping off,
 * then compares mean absolute RGB error per scene against a saved baseline.
 */
import { createServer } from 'node:http';
import { mkdirSync, readFileSync, existsSync, statSync, writeFileSync } from 'node:fs';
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
  '.webm': 'video/webm',
};
const SCENES = [
  { name: 'video-3d', setup: async () => {} },
  {
    name: 'video-2d-grid',
    setup: async (page) => page.locator('label[for="viz-2d-grid"]').click(),
  },
  {
    name: 'beams-keyword',
    setup: async (page) => page.locator('label[for="mode-beams"]').click(),
  },
];
const MAX_MEAN_ERROR = Number(process.env.THREE_PARITY_MAX_MEAN_ERROR ?? 0.5);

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

function parseArgs(argv) {
  const mode = argv.includes('--capture') ? 'capture' : argv.includes('--compare') ? 'compare' : null;
  const dir = argv[argv.indexOf(`--${mode}`) + 1];
  const originAt = argv.indexOf('--origin');
  const remoteOrigin = originAt >= 0 ? argv[originAt + 1] : null;
  if (!mode || !dir || (originAt >= 0 && !remoteOrigin)) {
    throw new Error('Usage: check_three_parity_ui.mjs --capture <dir> | --compare <dir> [--origin <url>]');
  }
  return { mode, dir, remoteOrigin };
}

async function captureScenes(page) {
  const shots = {};
  for (const scene of SCENES) {
    await scene.setup(page);
    await page.waitForTimeout(2200);
    await page.evaluate(() => {
      const controls = window.__orbitControls;
      if (!controls) throw new Error('OrbitControls probe missing');
      controls.autoRotate = false;
      controls.enableDamping = false;
    });
    await page.click('#fit-view-button');
    await page.waitForTimeout(2600);
    shots[scene.name] = await page.locator('#canvas-container canvas').screenshot();
  }
  return shots;
}

async function meanError(page, left, right) {
  return page.evaluate(async ([a, b]) => {
    const load = async (base64) => {
      const blob = await (await fetch(`data:image/png;base64,${base64}`)).blob();
      return createImageBitmap(blob);
    };
    const [ia, ib] = await Promise.all([load(a), load(b)]);
    if (ia.width !== ib.width || ia.height !== ib.height) {
      return { error: `size ${ia.width}x${ia.height} vs ${ib.width}x${ib.height}` };
    }
    const read = (bitmap) => {
      const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
      const context = canvas.getContext('2d');
      context.drawImage(bitmap, 0, 0);
      return context.getImageData(0, 0, bitmap.width, bitmap.height).data;
    };
    const da = read(ia);
    const db = read(ib);
    let total = 0;
    let lumaA = 0;
    let lumaB = 0;
    for (let index = 0; index < da.length; index += 4) {
      total += Math.abs(da[index] - db[index])
        + Math.abs(da[index + 1] - db[index + 1])
        + Math.abs(da[index + 2] - db[index + 2]);
      lumaA += da[index] + da[index + 1] + da[index + 2];
      lumaB += db[index] + db[index + 1] + db[index + 2];
    }
    const samples = (da.length / 4) * 3;
    return { mean: total / samples, lumaA: lumaA / samples, lumaB: lumaB / samples };
  }, [left.toString('base64'), right.toString('base64')]);
}

async function main() {
  const { mode, dir, remoteOrigin } = parseArgs(process.argv.slice(2));
  const { server, origin } = remoteOrigin
    ? { server: null, origin: remoteOrigin }
    : await startStaticServer();
  let browser = null;
  const pageErrors = [];

  try {
    browser = await chromium.launch({ headless: true });
    const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
    page.on('pageerror', (error) => pageErrors.push(error.message));
    await page.goto(origin, { waitUntil: 'domcontentloaded' });
    await page.evaluate(() => {
      const OriginalOrbitControls = globalThis.THREE.OrbitControls;
      globalThis.THREE.OrbitControls = function ProbeOrbitControls(...args) {
        const controls = new OriginalOrbitControls(...args);
        window.__orbitControls = controls;
        controls.autoRotate = false;
        controls.enableDamping = false;
        return controls;
      };
      globalThis.THREE.OrbitControls.prototype = OriginalOrbitControls.prototype;
    });
    await page.waitForSelector('#start-button', { state: 'visible', timeout: 30000 });
    await page.click('#start-button');
    await page.waitForTimeout(6000);

    const shots = await captureScenes(page);
    if (pageErrors.length > 0) throw new Error(`Page errors: ${pageErrors.join('; ')}`);

    if (mode === 'capture') {
      mkdirSync(dir, { recursive: true });
      for (const [name, png] of Object.entries(shots)) {
        writeFileSync(join(dir, `${name}.png`), png);
      }
      console.log(`Captured ${Object.keys(shots).length} scenes to ${dir}`);
      return;
    }

    const failures = [];
    for (const [name, png] of Object.entries(shots)) {
      const baselinePath = join(dir, `${name}.png`);
      if (!existsSync(baselinePath)) {
        failures.push(`${name}: missing baseline ${baselinePath}`);
        continue;
      }
      writeFileSync(join(dir, `${name}.current.png`), png);
      const result = await meanError(page, readFileSync(baselinePath), png);
      if (result.error) {
        failures.push(`${name}: ${result.error}`);
        continue;
      }
      console.log(
        `${name}: mean RGB error ${result.mean.toFixed(2)} `
        + `(luma ${result.lumaA.toFixed(1)} → ${result.lumaB.toFixed(1)})`,
      );
      if (result.mean > MAX_MEAN_ERROR) {
        failures.push(`${name}: mean RGB error ${result.mean.toFixed(2)} > ${MAX_MEAN_ERROR}`);
      }
    }
    if (failures.length > 0) throw new Error(failures.join('\n'));
    console.log('Three.js visual parity check passed.');
  } finally {
    await browser?.close();
    server?.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
