import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
const root = process.argv[2] || 'dist';
const server = spawn(
  'python3',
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
  await p.route('https://*.r2.dev/**', (r) =>
    r.request().url().includes('/ai/gai0001')
      ? r.fulfill({
        path: 'site/assets/experiments/clips/gai0001.webm',
        contentType: 'video/webm',
        headers: { 'Access-Control-Allow-Origin': '*' },
      })
      : r.abort(),
  );
  await p.goto('http://127.0.0.1:4314/');
  const tap = (name) => p.getByRole('button', { name, exact: true }).tap();
  await p.locator('.story').evaluate((el) => (el.scrollTop = el.scrollHeight));
  await p.waitForFunction(
    () => getComputedStyle(document.querySelector('.walker')).opacity > 0.8,
  );
  await p.getByRole('button', { name: 'Start explore', exact: true })
    .filter({ hasText: 'Start explore' })
    .tap();
  await p.waitForURL('**/#/explore');
  await p.waitForSelector('[data-nodes="200"]');
  const contentType = p.getByRole('button', { name: 'Content type', exact: true });
  const archiveTools = p.locator('.tool-anchor .toolstrip');
  for (const width of [320, 375]) {
    await p.setViewportSize({ width, height: 812 });
    const left = await contentType.boundingBox();
    const right = await archiveTools.boundingBox();
    assert.equal(Math.round(left.height), 54);
    assert.equal(Math.round(right.height), 54);
    assert(left.x + left.width <= right.x);
  }
  await tap('Content type');
  await tap('Content type');
  await p.locator('.menu').waitFor({ state: 'detached' });
  await tap('Filter');
  await p.waitForSelector('[role="dialog"]');
  const sheet = p.locator('[data-mobile-sheet] [data-lenso-slot="sheet-surface"]');
  assert.match(await sheet.evaluate((el) => getComputedStyle(el).backgroundImage), /rgb\(48, 49, 56\)/);
  await p.waitForTimeout(550);
  const rect = await p
    .getByRole('button', { name: 'Resize sheet' })
    .boundingBox();
  const session = await p.context().newCDPSession(p);
  const touch = (type, y) =>
    session.send('Input.dispatchTouchEvent', {
      type,
      touchPoints: type === 'touchEnd' ? [] : [{ x: 188, y }],
    });
  await touch('touchStart', rect.y + rect.height / 2);
  for (let y = rect.y + 24; y < 800; y += 26) {
    await touch('touchMove', y);
  }
  await touch('touchEnd', 0);
  await p
    .locator('[role="dialog"]')
    .waitFor({ state: 'detached', timeout: 4500 });
  await tap('More');
  await tap('Notes');
  await tap('Add');
  await p.getByLabel('Research note').fill('油麻地');
  await p.setViewportSize({ width: 375, height: 490 });
  await tap('Save note');
  await p.setViewportSize({ width: 375, height: 812 });
  await tap('Close panel');
  await tap('Content type');
  await tap('Colour data');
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
  assert.equal(await p.locator('.fatal').count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    'Touch navigation, HUD sizing, sheet and axis styling, detail looping and sidecar passed',
  );
} finally {
  await browser.close();
  server.kill();
}
