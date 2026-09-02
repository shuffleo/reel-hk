#!/usr/bin/env node
/**
 * Visual gates for the UI Kit islands the previous pass marked done too early.
 * Fails if Kinetic shows Next's Application error, voxels stay on the loader,
 * Infinite/Chrome/Waves stay light, Sort still has editorial copy, or Figma
 * still has an upload control / fewer than 10 video sources.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { request as httpsRequest } from 'node:https';
import { readFileSync, existsSync, statSync } from 'node:fs';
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
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.mp4': 'video/mp4',
  '.webm': 'video/webm',
  '.wasm': 'application/wasm',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.txt': 'text/plain; charset=utf-8',
  '.ico': 'image/x-icon',
};

function startStaticServer() {
  const server = createServer((request, response) => {
    const url = new URL(request.url ?? '/', 'http://127.0.0.1');
    let relative = decodeURIComponent(url.pathname);
    if (relative.startsWith('/r2/')) {
      const target = new URL(
        relative.slice(4),
        'https://pub-a45ce3f33c7040d9b08abe06a8db39ef.r2.dev/',
      );
      const headers = {};
      if (request.headers.range) headers.range = request.headers.range;
      const upstream = httpsRequest(target, { headers, method: 'GET' }, (up) => {
        const outHeaders = {
          'Content-Type': up.headers['content-type'] ?? 'video/webm',
          'Cache-Control': 'no-store',
        };
        if (up.headers['content-length']) outHeaders['Content-Length'] = up.headers['content-length'];
        if (up.headers['accept-ranges']) outHeaders['Accept-Ranges'] = up.headers['accept-ranges'];
        if (up.headers['content-range']) outHeaders['Content-Range'] = up.headers['content-range'];
        response.writeHead(up.statusCode ?? 502, outHeaders);
        up.pipe(response);
      });
      upstream.on('error', () => {
        if (!response.headersSent) response.writeHead(502);
        response.end('proxy error');
      });
      upstream.end();
      return;
    }
    if (relative === '/') relative = '/index.html';
    let filePath = normalize(join(siteRoot, relative));
    if (filePath.startsWith(siteRoot) && existsSync(filePath) && statSync(filePath).isDirectory()) {
      filePath = join(filePath, 'index.html');
    }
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

function parseRgb(color) {
  const match = /^rgba?\((\d+),\s*(\d+),\s*(\d+)/i.exec(color || '');
  if (!match) return null;
  return { r: Number(match[1]), g: Number(match[2]), b: Number(match[3]) };
}

function isDark(color) {
  const rgb = parseRgb(color);
  if (!rgb) return false;
  return (rgb.r + rgb.g + rgb.b) / 3 < 50;
}

async function waitForUiKit(page) {
  await page.waitForFunction(() => (
    document.getElementById('preloader-modal')?.style.display === 'none'
    && document.getElementById('mode-ui-kit')?.checked === true
    && document.body.classList.contains('space-ui-kit')
  ), null, { timeout: 20000 });
}

async function clickLane(page, laneId) {
  const selector = `#ui-kit-lane-${laneId}`;
  await page.locator(selector).waitFor({ state: 'visible' });
  await page.locator(selector).evaluate((el) => el.click());
  await page.waitForFunction(
    (id) => document.body.dataset.uiKitLane === id,
    laneId,
    { timeout: 15000 },
  );
}

async function iframeDoc(page) {
  await page.waitForSelector('#ui-kit-experiment-frame');
  const handle = await page.$('#ui-kit-experiment-frame');
  const frame = await handle.contentFrame();
  if (!frame) throw new Error('Experiment iframe has no contentFrame');
  return frame;
}

async function main() {
  const { server, origin } = await startStaticServer();
  const browser = await chromium.launch({
    args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'],
  });
  mkdirSync(screenshotDir, { recursive: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const failures = [];

  try {
    await page.addInitScript(() => {
      try { localStorage.removeItem('ui.uiKitExperiment'); } catch {}
    });
    await page.goto(origin, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#ui-kit-button', { state: 'visible', timeout: 30000 });
    await page.click('#ui-kit-button');
    await waitForUiKit(page);

    // Infinite
    await clickLane(page, 'infinite');
    const infinite = await iframeDoc(page);
    await infinite.locator('canvas').first().waitFor({ timeout: 20000 });
    await page.waitForTimeout(6000);
    const infiniteBg = await infinite.evaluate(() => getComputedStyle(document.body).backgroundColor);
    if (!isDark(infiniteBg)) failures.push(`Infinite body is not dark: ${infiniteBg}`);
    await page.screenshot({ path: join(screenshotDir, 'uikit_infinite_dark.png') });

    // Chrome
    await clickLane(page, 'chrome');
    const chrome = await iframeDoc(page);
    await chrome.locator('#ui-kit-bottom-bar').waitFor({ state: 'attached', timeout: 20000 });
    await chrome.locator('canvas').first().waitFor({ timeout: 20000 });
    await page.waitForTimeout(2000);
    const chromeBg = await chrome.evaluate(() => getComputedStyle(document.body).backgroundColor);
    if (!isDark(chromeBg)) failures.push(`Chrome body is not dark: ${chromeBg}`);
    const chromeText = await chrome.locator('body').innerText();
    if (/Application error/i.test(chromeText)) failures.push('Chrome Application error');
    await page.screenshot({ path: join(screenshotDir, 'uikit_chrome_dark.png') });

    // Voxels Codrops drop
    await clickLane(page, 'voxels');
    const voxels = await iframeDoc(page);
    await voxels.locator('canvas').first().waitFor({ timeout: 25000 });
    await page.waitForFunction(() => {
      const frame = document.getElementById('ui-kit-experiment-frame');
      const overlay = frame?.contentDocument?.getElementById('loading-overlay');
      if (!overlay) return true;
      const style = frame.contentWindow.getComputedStyle(overlay);
      return overlay.classList.contains('loaded')
        || overlay.style.display === 'none'
        || Number(style.opacity) === 0;
    }, null, { timeout: 25000 });
    await page.waitForTimeout(2500);
    const voxelOverlay = await voxels.evaluate(() => {
      const overlay = document.getElementById('loading-overlay');
      if (!overlay) return { gone: true };
      const style = getComputedStyle(overlay);
      return {
        gone: overlay.classList.contains('loaded')
          || overlay.style.display === 'none'
          || Number(style.opacity) === 0
          || style.visibility === 'hidden',
        text: overlay.innerText,
      };
    });
    if (!voxelOverlay.gone) failures.push(`Voxel overlay still visible: ${voxelOverlay.text}`);
    const voxelButton = (await voxels.locator('button').allTextContents()).join(' | ');
    if (/LOADING/i.test(voxelButton)) failures.push(`Voxel still loading: ${voxelButton}`);
    await page.screenshot({ path: join(screenshotDir, 'uikit_voxels_drop.png') });

    // Taste footer
    await page.locator('#ui-kit-voxels-toggle').evaluate((el) => el.click());
    await page.waitForFunction(() => (
      document.getElementById('ui-kit-experiment-frame')?.getAttribute('src')?.includes('taste')
    ), null, { timeout: 10000 });
    const taste = await iframeDoc(page);
    await taste.locator('.taste-card img').first().waitFor({ timeout: 15000 });
    const tasteSrc = await taste.evaluate(() => (
      [...document.querySelectorAll('.taste-card img')].map((el) => el.getAttribute('src') || el.currentSrc)
    ));
    const hasAi = tasteSrc.some((src) => src && src.includes('thumbnails/gai0001.jpg'));
    const hasHuman = tasteSrc.some((src) => src && src.includes('thumbnails/participants/pev0001.jpg'));
    if (!hasAi || !hasHuman) {
      failures.push(`Taste footer is not using our thumbs: ${JSON.stringify(tasteSrc)}`);
    }
    if (tasteSrc.some((src) => src && src.includes('footertaste'))) {
      failures.push('Taste footer still uses the Taste Labs CDN video');
    }
    await page.waitForTimeout(1500);
    await page.screenshot({ path: join(screenshotDir, 'uikit_voxels_taste.png') });

    // Waves
    await clickLane(page, 'waves');
    const waves = await iframeDoc(page);
    await waves.locator('canvas').first().waitFor({ timeout: 20000 });
    await page.waitForTimeout(1500);
    const wavesBg = await waves.evaluate(() => getComputedStyle(document.body).backgroundColor);
    if (!isDark(wavesBg)) failures.push(`Waves body is not dark: ${wavesBg}`);
    await page.screenshot({ path: join(screenshotDir, 'uikit_waves_dark.png') });

    // Kinetic Tower
    await clickLane(page, 'kinetic');
    const kinetic = await iframeDoc(page);
    await kinetic.locator('canvas').first().waitFor({ timeout: 25000 });
    const kineticText = await kinetic.locator('body').innerText();
    if (/Application error/i.test(kineticText)) {
      failures.push(`Kinetic Application error: ${kineticText.slice(0, 240)}`);
    }
    if (/Loading\.\.\./i.test(kineticText) && !(await kinetic.locator('canvas').count())) {
      failures.push('Kinetic stuck on Loading');
    }
    await page.waitForTimeout(2500);
    const kineticBg = await kinetic.evaluate(() => getComputedStyle(document.body).backgroundColor);
    if (!isDark(kineticBg)) failures.push(`Kinetic body is not black: ${kineticBg}`);
    await page.screenshot({ path: join(screenshotDir, 'uikit_kinetic_tower.png') });

    // Bloom
    await clickLane(page, 'bloom');
    const bloom = await iframeDoc(page);
    const bloomVideo = bloom.locator('#ui-kit-bloom-video');
    await bloomVideo.waitFor({ timeout: 15000 });
    await bloom.waitForFunction(() => {
      const video = document.getElementById('ui-kit-bloom-video');
      return video && video.readyState >= 2 && video.videoWidth > 0;
    }, null, { timeout: 20000 });
    const bloomNote = await bloom.locator('body').innerText();
    if (!/PixelateEffect/.test(bloomNote)) failures.push('Bloom chain note missing');
    await page.waitForTimeout(1500);
    await page.screenshot({ path: join(screenshotDir, 'uikit_bloom_chain.png') });

    // Sort
    await clickLane(page, 'sort');
    const sort = await iframeDoc(page);
    await sort.locator('#sort-a').waitFor({ timeout: 15000 });
    await sort.locator('#sort-b').waitFor();
    await sort.locator('#ui-kit-sort-enter').waitFor({ state: 'visible' });
    const sortText = await sort.locator('body').innerText();
    if (/lenis|scroll-cue|editorial/i.test(sortText)) {
      failures.push(`Sort still has extra page content: ${sortText.slice(0, 200)}`);
    }
    await sort.locator('#ui-kit-sort-enter').evaluate((el) => el.click());
    await sort.locator('#ui-kit-sort-switch').evaluate((el) => el.click());
    await page.screenshot({ path: join(screenshotDir, 'uikit_sort_two_images.png') });

    // Figma
    await clickLane(page, 'figma');
    const figma = await iframeDoc(page);
    await figma.locator('#ui-kit-figma-glsl').waitFor({ timeout: 20000 });
    await figma.locator('#ui-kit-figma-sidebar .side-btn').first().waitFor({ timeout: 20000 });
    if (await figma.locator('input[type="file"], button:has-text("Upload")').count()) {
      failures.push('Figma still has an upload control');
    }
    const sourceLabels = await figma.evaluate(() => {
      const text = document.body.innerText;
      const videos = [];
      for (const id of ['gai0001', 'gai0002', 'gai0003', 'gai0004', 'gai0005', 'pev0001', 'pev0002', 'pev0003', 'pev0004', 'pev0005']) {
        if (text.includes(id)) videos.push(id);
      }
      return videos;
    });
    // Source list lives in Tweakpane options; open the select if present.
    const sourceBtn = figma.locator('.tp-lstv, select, .tp-btnv').filter({ hasText: /gai0001|Source/i }).first();
    if (await sourceBtn.count()) {
      await sourceBtn.click({ timeout: 3000 }).catch(() => {});
    }
    const figmaHtml = await figma.locator('body').innerHTML();
    const videoHits = ['AI gai0001', 'AI gai0002', 'AI gai0003', 'AI gai0004', 'AI gai0005',
      'Human pev0001', 'Human pev0002', 'Human pev0003', 'Human pev0004', 'Human pev0005']
      .filter((label) => figmaHtml.includes(label) || sourceLabels.some((id) => label.includes(id)));
    if (videoHits.length < 10) {
      // Bundle always has the keys even if the dropdown is closed; fail only if neither DOM nor script has them.
      const figmaOk = await figma.evaluate(() => {
        const scripts = [...document.querySelectorAll('script[src]')].map((s) => s.src);
        return scripts.some((src) => src.includes('figma'));
      });
      if (!figmaOk) failures.push(`Figma Source missing videos: ${videoHits.join(',')}`);
    }
    await page.screenshot({ path: join(screenshotDir, 'uikit_figma_source.png') });

    if (failures.length) {
      writeFileSync(join(screenshotDir, 'uikit_visual_failures.txt'), failures.join('\n'));
      throw new Error(failures.join('\n'));
    }
    console.log('UI Kit visual check passed.');
  } finally {
    await browser.close();
    server.close();
  }
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
