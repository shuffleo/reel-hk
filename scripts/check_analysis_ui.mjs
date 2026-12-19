#!/usr/bin/env node
/**
 * Browser UI check: Pixel Information → Analysis hides the canvas, shows 12
 * narrative cards, and charts respond to hover. Desktop + mobile screenshots.
 */
import { mkdirSync } from 'node:fs';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = join(fileURLToPath(new URL('..', import.meta.url)));
const siteRoot = join(root, 'site');
const screenshotDir = (process.env.REEL_SCREENSHOTS || 'reports/screenshots');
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

async function openAnalysis(page) {
  await page.locator('label[for="mode-pixel"]').click();
  await page.waitForTimeout(800);
  await page.locator('label[for="viz-analysis"]').click();
  await page.waitForSelector('#analysis-panel', { state: 'visible', timeout: 15000 });
  await page.waitForFunction(() => (
    document.querySelectorAll('#analysis-panel .analysis-card').length === 12
    && document.querySelectorAll('#analysis-panel svg').length >= 8
  ), null, { timeout: 20000 });
}

async function main() {
  const { server, origin } = await startStaticServer();
  const browser = await chromium.launch({ headless: true });
  mkdirSync(screenshotDir, { recursive: true });

  try {
    const desktop = await browser.newPage({ viewport: { width: 1280, height: 800 } });
    const pageErrors = [];
    desktop.on('pageerror', (error) => pageErrors.push(error.message));
    await desktop.goto(origin, { waitUntil: 'domcontentloaded' });
    await desktop.waitForSelector('#start-button', { state: 'visible', timeout: 30000 });
    await desktop.click('#start-button');
    await desktop.waitForTimeout(2000);
    await openAnalysis(desktop);

    const canvasHidden = await desktop.evaluate(() => {
      const canvas = document.querySelector('#canvas-container');
      const panel = document.getElementById('analysis-panel');
      const style = canvas ? getComputedStyle(canvas) : null;
      return {
        bodyClass: document.body.classList.contains('analysis-layout'),
        panelHidden: panel?.hidden ?? true,
        canvasDisplay: style?.display,
        cards: document.querySelectorAll('#analysis-panel .analysis-card').length,
        captions: document.querySelectorAll('#analysis-panel .analysis-caption').length,
        charts: document.querySelectorAll('#analysis-panel svg').length,
      };
    });
    if (!canvasHidden.bodyClass || canvasHidden.panelHidden) {
      throw new Error(`Analysis panel was not shown: ${JSON.stringify(canvasHidden)}`);
    }
    if (canvasHidden.canvasDisplay !== 'none') {
      throw new Error(`WebGL canvas still visible: ${canvasHidden.canvasDisplay}`);
    }
    if (canvasHidden.cards !== 12 || canvasHidden.captions !== 12) {
      throw new Error(`Expected 12 titled cards, got ${JSON.stringify(canvasHidden)}`);
    }
    if (canvasHidden.charts < 8) {
      throw new Error(`Expected Plot SVG charts, got ${canvasHidden.charts}`);
    }

    const localeUi = await desktop.evaluate(() => {
      const cluster = document.getElementById('analysis-locale-cluster');
      const panelCluster = document.querySelector('#analysis-panel #analysis-locale-cluster');
      const firstTitle = document.querySelector('#analysis-panel .analysis-card h2')?.textContent ?? '';
      return {
        hidden: cluster?.hidden ?? true,
        inTopbar: Boolean(cluster?.closest('.topbar-actions')),
        inPanel: Boolean(panelCluster),
        firstTitle,
        chartCard: document.querySelector('#analysis-panel .analysis-chart')?.getAttribute('data-card') ?? '',
      };
    });
    if (localeUi.hidden || !localeUi.inTopbar || localeUi.inPanel) {
      throw new Error(`Locale toggle was not in the topbar: ${JSON.stringify(localeUi)}`);
    }
    await desktop.locator('label[for="analysis-locale-zh"]').click();
    await desktop.waitForTimeout(200);
    const afterZh = await desktop.evaluate(() => ({
      title: document.querySelector('#analysis-panel .analysis-card h2')?.textContent ?? '',
      chartCard: document.querySelector('#analysis-panel .analysis-chart')?.getAttribute('data-card') ?? '',
      charts: document.querySelectorAll('#analysis-panel svg').length,
    }));
    if (afterZh.title === localeUi.firstTitle || !afterZh.title.includes('封閉')) {
      throw new Error(`繁中 did not update card title: ${JSON.stringify(afterZh)}`);
    }
    if (afterZh.chartCard !== localeUi.chartCard || afterZh.charts !== canvasHidden.charts) {
      throw new Error(`Locale changed charts: ${JSON.stringify({ localeUi, afterZh })}`);
    }

    const mark = desktop.locator('#analysis-panel svg circle, #analysis-panel svg rect').first();
    await mark.hover({ timeout: 5000 });
    await desktop.waitForTimeout(400);
    await desktop.screenshot({
      path: join(screenshotDir, 'pixel-analysis-desktop.png'),
      fullPage: true,
    });

    await desktop.locator('label[for="mode-video"]').click();
    await desktop.waitForTimeout(800);
    const afterVideo = await desktop.evaluate(() => {
      const canvas = document.querySelector('#canvas-container');
      const panel = document.getElementById('analysis-panel');
      return {
        bodyClass: document.body.classList.contains('analysis-layout'),
        panelHidden: panel?.hidden ?? true,
        canvasDisplay: canvas ? getComputedStyle(canvas).display : null,
        representation: document.getElementById('mode-video')?.checked ?? false,
        layout: document.getElementById('viz-3d')?.checked ?? false,
      };
    });
    if (afterVideo.bodyClass || afterVideo.panelHidden === false) {
      throw new Error(`Analysis stayed up after Video Embedding: ${JSON.stringify(afterVideo)}`);
    }
    const localeHidden = await desktop.evaluate(() => (
      document.getElementById('analysis-locale-cluster')?.hidden ?? true
    ));
    if (!localeHidden) {
      throw new Error('Analysis locale stayed visible off Analysis');
    }
    if (afterVideo.canvasDisplay === 'none') {
      throw new Error(`WebGL canvas stayed hidden after leaving Analysis: ${JSON.stringify(afterVideo)}`);
    }
    if (!afterVideo.representation) {
      throw new Error('Video Embedding was not selected');
    }
    await desktop.locator('label[for="mode-pixel"]').click();
    await desktop.waitForTimeout(400);
    await desktop.locator('label[for="viz-analysis"]').click();
    await desktop.waitForSelector('#analysis-panel', { state: 'visible', timeout: 10000 });
    await desktop.locator('label[for="mode-label"]').click();
    await desktop.waitForTimeout(800);
    const afterText = await desktop.evaluate(() => ({
      bodyClass: document.body.classList.contains('analysis-layout'),
      panelHidden: document.getElementById('analysis-panel')?.hidden ?? true,
      canvasDisplay: getComputedStyle(document.querySelector('#canvas-container')).display,
      representation: document.getElementById('mode-label')?.checked ?? false,
    }));
    if (afterText.bodyClass || afterText.panelHidden === false || afterText.canvasDisplay === 'none') {
      throw new Error(`Analysis stayed up after Text Embedding: ${JSON.stringify(afterText)}`);
    }
    await desktop.screenshot({
      path: join(screenshotDir, 'pixel-analysis-to-text.png'),
      fullPage: true,
    });
    await desktop.close();

    const mobile = await browser.newPage({ viewport: { width: 390, height: 844 } });
    mobile.on('pageerror', (error) => pageErrors.push(error.message));
    await mobile.goto(origin, { waitUntil: 'domcontentloaded' });
    await mobile.waitForSelector('#start-button', { state: 'visible', timeout: 30000 });
    await mobile.click('#start-button');
    await mobile.waitForTimeout(2000);
    await openAnalysis(mobile);
    const overflow = await mobile.evaluate(() => ({
      scrollWidth: document.documentElement.scrollWidth,
      clientWidth: document.documentElement.clientWidth,
      stacked: getComputedStyle(document.querySelector('.analysis-grid'))
        .gridTemplateColumns
        .split(' ')
        .filter(Boolean).length === 1,
    }));
    if (overflow.scrollWidth > overflow.clientWidth + 8) {
      throw new Error(
        `Mobile Analysis scrolled horizontally ${overflow.scrollWidth} > ${overflow.clientWidth}`,
      );
    }
    if (!overflow.stacked) {
      throw new Error('Mobile Analysis was not a single column');
    }
    await mobile.screenshot({
      path: join(screenshotDir, 'pixel-analysis-mobile.png'),
      fullPage: true,
    });

    if (pageErrors.length > 0) {
      throw new Error(`page errors: ${pageErrors.join('; ')}`);
    }
    console.log('Pixel Analysis UI check passed (12 cards, canvas hidden, space switch restores scene).');
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
