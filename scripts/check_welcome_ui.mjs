#!/usr/bin/env node
/**
 * Browser UI check: welcome stills-gate hides the two buttons behind a
 * percent bar, then reveals both once thumbnails are ready.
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

async function main() {
  const { server, origin } = await startStaticServer();
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const pageErrors = [];
  page.on('pageerror', (error) => pageErrors.push(error.message));

  try {
    await page.route('**/*.{jpg,json}', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 180));
      await route.continue();
    });
    await page.goto(origin, { waitUntil: 'domcontentloaded' });

    const firstPaint = await page.evaluate(() => {
      const bar = document.getElementById('loading-bar-container');
      const fill = document.getElementById('loading-bar-fill');
      return {
        barHidden: bar?.hidden ?? true,
        barDisplay: bar ? getComputedStyle(bar).display : 'none',
        percent: document.getElementById('loading-bar-percent')?.textContent,
        ariaNow: bar?.getAttribute('aria-valuenow'),
        fillWidth: fill?.style.width || getComputedStyle(fill ?? document.body).width,
        startHidden: document.getElementById('start-button')?.hidden,
        tourHidden: document.getElementById('guided-tour-button')?.hidden,
        kitHidden: document.getElementById('ui-kit-button')?.hidden,
      };
    });
    if (firstPaint.barHidden || firstPaint.barDisplay === 'none') {
      throw new Error(`Loading bar was not visible at 0%: ${JSON.stringify(firstPaint)}`);
    }
    if (firstPaint.percent !== '0%') {
      throw new Error(`Welcome percent was ${firstPaint.percent}; expected 0% before downloads`);
    }
    if (firstPaint.fillWidth && firstPaint.fillWidth !== '0%' && firstPaint.fillWidth !== '0px') {
      throw new Error(`Loading fill was ${firstPaint.fillWidth}; expected 0% at first paint`);
    }
    if (!firstPaint.startHidden || !firstPaint.tourHidden || !firstPaint.kitHidden) {
      throw new Error('Welcome buttons were visible at first paint');
    }

    await page.waitForSelector('#loading-bar-container', { state: 'visible' });

    const gated = await page.evaluate(() => ({
      startHidden: document.getElementById('start-button')?.hidden,
      tourHidden: document.getElementById('guided-tour-button')?.hidden,
      kitHidden: document.getElementById('ui-kit-button')?.hidden,
      barHidden: document.getElementById('loading-bar-container')?.hidden,
      percent: document.getElementById('loading-bar-percent')?.textContent,
      videos: document.querySelectorAll('video').length,
    }));
    if (!gated.startHidden || !gated.tourHidden || !gated.kitHidden) {
      throw new Error('Welcome buttons were visible before stills finished');
    }
    if (gated.barHidden) {
      throw new Error('Loading bar was hidden during stills gate');
    }
    if (gated.videos !== 0) {
      throw new Error(`Welcome created ${gated.videos} video elements; expected 0`);
    }

    await page.waitForFunction(() => {
      const text = document.getElementById('loading-bar-percent')?.textContent ?? '';
      const value = Number.parseInt(text, 10);
      return Number.isFinite(value) && value > 0;
    }, null, { timeout: 15000 });

    await page.waitForSelector('#start-button', { state: 'visible', timeout: 30000 });
    await page.waitForSelector('#guided-tour-button', { state: 'visible' });
    await page.waitForSelector('#ui-kit-button', { state: 'visible' });
    const ready = await page.evaluate(() => ({
      barHidden: document.getElementById('loading-bar-container')?.hidden,
      percent: document.getElementById('loading-bar-percent')?.textContent,
      videos: document.querySelectorAll('video').length,
    }));
    if (!ready.barHidden) {
      throw new Error('Loading bar stayed visible after stills finished');
    }
    if (ready.videos !== 0) {
      throw new Error('Prefetch attached video elements');
    }
    if (pageErrors.length > 0) {
      throw new Error(`Page errors: ${pageErrors.join('; ')}`);
    }
    console.log('Welcome stills-gate UI check passed.');
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
