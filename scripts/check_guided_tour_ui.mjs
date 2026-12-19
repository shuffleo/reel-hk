#!/usr/bin/env node
/**
 * Browser UI check: walk the guided tour and assert each step's
 * representation/layout/fit/zoom via body data attributes written by applyTourStep.
 */
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = join(fileURLToPath(new URL('..', import.meta.url)));
const siteRoot = join(root, 'site');
const EXPECTED = [
  { id: 'welcome-video-space', representation: 'video', layout: '3d', fit: 'scene', zoom: 100 },
  { id: 'video-neighborhood', representation: 'video', layout: '3d', fit: 'focus', zoom: 120 },
  { id: 'video-scatter-overview', representation: 'video', layout: '2d-scatter', fit: 'scene', zoom: 100 },
  { id: 'cross-to-labels', representation: 'label', layout: '3d', fit: 'focus', zoom: 130 },
  { id: 'beams-taxonomy', representation: 'beams', layout: 'keyword', fit: 'focus', zoom: 110 },
  { id: 'free-explore', representation: 'label', layout: '2d-grid', fit: 'scene', zoom: 100 },
];

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
};

function startStaticServer() {
  const server = createServer((request, response) => {
    const url = new URL(request.url ?? '/', 'http://127.0.0.1');
    let relative = decodeURIComponent(url.pathname);
    if (relative === '/') relative = '/index.html';
    const filePath = normalize(join(siteRoot, relative));
    if (!filePath.startsWith(siteRoot) || !existsSync(filePath) || !statSync(filePath).isFile()) {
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

async function readTourState(page) {
  return page.evaluate(() => ({
    step: document.body.dataset.tourStep ?? '',
    representation: document.body.dataset.tourRepresentation ?? '',
    layout: document.body.dataset.tourLayout ?? '',
    fit: document.body.dataset.tourFit ?? '',
    zoom: Number(document.body.dataset.tourZoom ?? 'NaN'),
    focusOk: document.body.dataset.tourFocusOk === '1',
    checkedRepresentation: document.querySelector('input[name="representation"]:checked')?.value ?? '',
    checkedLayout: document.querySelector('input[name="visualization"]:checked')?.value ?? '',
    autoRotate: document.getElementById('auto-rotate-toggle')?.checked ?? null,
  }));
}

async function waitForTourState(page, expected) {
  await page.waitForFunction((wanted) => {
    const body = document.body;
    return (
      body.dataset.tourStep === wanted.id
      && body.dataset.tourRepresentation === wanted.representation
      && body.dataset.tourLayout === wanted.layout
      && body.dataset.tourFit === wanted.fit
      && Number(body.dataset.tourZoom) === wanted.zoom
      && (wanted.fit !== 'focus' || body.dataset.tourFocusOk === '1')
    );
  }, expected, { timeout: 45000 });
  return readTourState(page);
}

async function clickTourNext(page) {
  const next = page.locator('.driver-popover-next-btn');
  await next.waitFor({ state: 'visible', timeout: 10000 });
  await next.click();
}

async function main() {
  const { server, origin } = await startStaticServer();
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  const failures = [];
  page.setDefaultTimeout(45000);
  page.on('pageerror', (error) => {
    failures.push(`pageerror: ${error.message}`);
  });
  try {
    await page.goto(origin, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#guided-tour-button', { state: 'visible', timeout: 30000 });
    await page.click('#guided-tour-button');
    await page.waitForSelector('.driver-popover', { state: 'visible' });
    await page.waitForFunction(() => Boolean(document.body.dataset.tourStep), null, {
      timeout: 45000,
    });

    for (let index = 0; index < EXPECTED.length; index += 1) {
      const expected = EXPECTED[index];
      let state;
      try {
        state = await waitForTourState(page, expected);
      } catch (error) {
        const actual = await readTourState(page);
        throw new Error(
          `Timed out waiting for ${expected.id}. Actual=${JSON.stringify(actual)}. ${error.message}`,
        );
      }
      const checks = [
        [state.step, expected.id, 'step'],
        [state.representation, expected.representation, 'representation'],
        [state.layout, expected.layout, 'layout'],
        [state.fit, expected.fit, 'fit'],
        [state.zoom, expected.zoom, 'zoom'],
        [state.checkedRepresentation, expected.representation, 'radio representation'],
        [state.checkedLayout, expected.layout, 'radio layout'],
      ];
      checks.forEach(([actual, wanted, label]) => {
        if (actual !== wanted) {
          failures.push(`step ${expected.id}: ${label} was ${actual}, expected ${wanted}`);
        }
      });
      if (expected.fit === 'focus' && !state.focusOk) {
        failures.push(`step ${expected.id}: focus camera did not frame focus IDs`);
      }
      if (state.autoRotate) {
        failures.push(`step ${expected.id}: orbit auto-rotate should be off during the tour`);
      }
      if (index < EXPECTED.length - 1) {
        await clickTourNext(page);
      }
    }

    if (failures.length > 0) {
      throw new Error(`Guided tour UI check failed:\n- ${failures.join('\n- ')}`);
    }
    console.log('Guided tour UI check passed for all', EXPECTED.length, 'steps.');
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
