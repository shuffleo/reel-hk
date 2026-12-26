import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import { waitForTestServer } from './wait-for-test-server.mjs';
const root = process.argv[2] || 'dist';
const server = spawn(
  process.env.PYTHON || 'python3',
  ['-m', 'http.server', '4314', '-b', '127.0.0.1', '-d', root],
  { stdio: 'ignore' },
);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--enable-unsafe-swiftshader'],
});
try {
  const p = await browser.newPage({
    viewport: { width: 375, height: 812 },
    hasTouch: true,
    isMobile: true,
    reducedMotion: 'no-preference',
  });
  p.setDefaultTimeout(18000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.addInitScript(() => localStorage.setItem('reel.settings.v4', JSON.stringify({ showBeams: true })));
  await p.route('https://*.r2.dev/**', (r) =>
    r.request().url().includes('/ai/gai0001')
      ? r.fulfill({
        path: 'site/assets/experiments/clips/gai0001.webm',
        contentType: 'video/webm',
        headers: { 'Access-Control-Allow-Origin': '*' },
      })
      : r.abort(),
  );
  await p.addInitScript(() => { if (!localStorage.getItem('reel.language.preference')) localStorage.setItem('reel.language.preference', JSON.stringify('en')); });
  await waitForTestServer('http://127.0.0.1:4314/', server);
  await p.goto('http://127.0.0.1:4314/');
  await p.locator('.cartography').waitFor();
  const tap = (name) => p.getByRole('button', { name, exact: true }).tap();
  const session = await p.context().newCDPSession(p);
  const touch = (type, y) =>
    session.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x: 188, y }],
    });
  await touch('touchStart', 260);
  for (let y = 235; y >= 105; y -= 25) await touch('touchMove', y);
  await touch('touchEnd', 0);
  await p.waitForFunction(() => document.querySelector('.story').scrollTop > 80);
  await p.locator('.story').evaluate((el) => (el.scrollTop = el.scrollHeight));
  await p.waitForFunction(
    () => getComputedStyle(document.querySelector('.walker')).opacity > 0.8,
  );
  await tap('Explore Dataset');
  await p.waitForURL('**/#/explore');
  await p.waitForSelector('[data-nodes="200"]');
  const contentType = p.getByRole('button', { name: 'Content type', exact: true });
  const archiveTools = p.locator('.tool-anchor .toolstrip');
  const checkBottomRow = () => p.waitForFunction(() => {
    const views = document.querySelector('.bottom.left .view-picker')?.getBoundingClientRect();
    const actions = document.querySelector('.stage-controls')?.getBoundingClientRect();
    const radios = [...document.querySelectorAll('.bottom.left .view-picker [role="radio"]')]
      .map((el) => el.getBoundingClientRect());
    const gap = 4;
    return views && actions && actions.width > 0
      && views.right < actions.left - gap
      && radios.every((radio) => radio.width > 0 && radio.right < actions.left - gap)
      && Math.abs(views.y + views.height / 2 - (actions.y + actions.height / 2)) < 2;
  });
  for (const width of [320, 375]) {
    await p.setViewportSize({ width, height: 812 });
    const left = await contentType.boundingBox();
    const right = await archiveTools.boundingBox();
    assert.equal(Math.round(left.height), 54);
    assert.equal(Math.round(right.height), 54);
    assert(left.x + left.width <= right.x);
    const buttons = await Promise.all(['Filter', 'Search videos', 'More'].map(name =>
      archiveTools.getByRole('button', { name, exact: true }).locator('svg').boundingBox()));
    const centers = buttons.map(({ x, width }) => x + width / 2);
    assert.ok(Math.abs((centers[2] - centers[1]) - (centers[1] - centers[0])) < 1,
      `Filter, Search and More icons are evenly spaced (${centers.join(', ')})`);
    await checkBottomRow();
  }
  await tap('Content type');
  await tap('Labels');
  await p.locator('.menu').waitFor({ state: 'detached' });
  assert.equal(await p.getByRole('radio', { name: 'BEAMS', exact: true }).count(), 0);
  await tap('Content type');
  await tap('Video embeddings');
  await tap('Search videos');
  await p.waitForFunction(() => {
    const sheet = document.querySelector('[data-mobile-sheet]');
    return sheet && sheet.getBoundingClientRect().top < innerHeight * .12;
  });
  await tap('Close panel');
  await tap('Filter');
  await p.waitForSelector('[role="dialog"]');
  const sheet = p.locator('[data-mobile-sheet] [data-lenso-slot="sheet-surface"]');
  assert.match(await sheet.evaluate((el) => getComputedStyle(el).backgroundImage), /rgb\(48, 49, 56\)/);
  await p.waitForTimeout(550);
  const rect = await p
    .getByRole('button', { name: 'Resize sheet' })
    .boundingBox();
  await touch('touchStart', rect.y + rect.height / 2);
  for (let y = rect.y + 24; y < 800; y += 26) {
    await touch('touchMove', y);
  }
  await touch('touchEnd', 0);
  await p
    .locator('[role="dialog"]')
    .waitFor({ state: 'detached', timeout: 4500 });
  await tap('Content type');
  await tap('Colour data');
  await checkBottomRow();
  await p.setViewportSize({ width: 390, height: 844 });
  await tap('More');
  await tap('繁體中文');
  await checkBottomRow();
  const xy = p.getByRole('radio', { name: 'XY 座標', exact: true });
  assert.ok(await xy.evaluate((el) => {
    const caption = el.querySelector('.segment-caption');
    const item = el.getBoundingClientRect();
    const text = caption?.getBoundingClientRect();
    return caption && item.width >= 48 && text.width <= item.width + 1
      && caption.scrollWidth <= caption.clientWidth + 2;
  }), 'XY 座標 stays fully visible inside its control');
  await p.getByRole('button', { name: '更多', exact: true }).tap();
  await tap('English');
  await p.setViewportSize({ width: 375, height: 812 });
  await p.getByRole('radio', { name: 'XY axis', exact: true }).tap();
  const axis = p.getByRole('combobox').first();
  const previousAxis = await axis.textContent();
  await axis.tap();
  const popup = p.locator('[data-axis-popup]');
  await popup.getByRole('option').first().waitFor();
  assert.equal(await popup.evaluate((el) => getComputedStyle(el).backgroundColor), 'rgb(32, 33, 38)');
  assert(await popup.getByRole('option').evaluateAll((options) =>
    options.length > 10 && options.every((option) =>
      option.querySelector('.axis-description')?.textContent.trim()
        && option.getAttribute('aria-description'))));
  assert(await popup.evaluate((el) => getComputedStyle(el).overflowY === 'auto' &&
    el.scrollHeight > el.clientHeight));
  await popup.getByRole('option').last().tap();
  await popup.waitFor({ state: 'hidden' });
  assert.notEqual(await axis.textContent(), previousAxis);
  await tap('Close panel');
  await p.goto('http://127.0.0.1:4314/#/video/sculpture--gai0001');
  const video = p.locator('.hero video');
  await video.waitFor();
  assert.equal(await p.locator('.facts dt').filter({ hasText: /^ID$/ }).count(), 0);
  assert.equal(await p.locator('.match-video > span').count(), 0);
  const close = p.getByRole('button', { name: 'Close detail', exact: true });
  const more = p.getByRole('button', { name: 'More', exact: true });
  for (const button of [close, more]) {
    const { width, height } = await button.boundingBox();
    assert.deepEqual([Math.round(width), Math.round(height)], [46, 46]);
    assert.equal(await button.getAttribute('data-lenso-slot'), 'glass-button');
  }
  const finish = (button) => button.evaluate((el) => {
    const style = getComputedStyle(el);
    return [style.background, style.boxShadow, style.backdropFilter];
  });
  assert.deepEqual(await finish(more), await finish(close));
  await p.waitForFunction(() => document.querySelector('.hero video')?.currentTime > 0.1);
  assert.equal(await video.evaluate((el) => el.loop), false, 'Use explicit replay to avoid the WebKit native-loop stall');
  for (let replay = 0; replay < 2; replay++) {
    await video.evaluate((el) => {
      el.currentTime = el.duration - 0.2;
    });
    await p.waitForFunction(() => {
      const el = document.querySelector('.hero video');
      return !el.paused && el.currentTime > 0.05 && el.currentTime < 1;
    });
  }
  if (process.argv[2]) await p.waitForSelector('.machine');
  await p.goto('http://127.0.0.1:4314/#/video/record--gai0003');
  const similar = p.locator('.match-video').first();
  await similar.waitFor();
  assert.ok(await similar.evaluate(row => {
    const thumb = row.querySelector('img').getBoundingClientRect();
    const bar = row.querySelector('.similarity-rank').getBoundingClientRect();
    return bar.left - thumb.right <= 11;
  }), 'the similarity bar sits directly beside the thumbnail');
  assert.equal(await p.locator('.fatal').count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    'Touch navigation, HUD sizing, sheet and axis styling, detail looping and sidecar passed',
  );
} finally {
  await browser.close();
  server.kill();
}
