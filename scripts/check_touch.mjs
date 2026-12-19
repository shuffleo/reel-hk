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
  await p.route('https://*.r2.dev/**', (r) => r.abort());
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
  await tap('Content type');
  await tap('Content type');
  await p.locator('.menu').waitFor({ state: 'detached' });
  await tap('Filter');
  await p.waitForSelector('[role="dialog"]');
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
  await p.goto('http://127.0.0.1:4314/#/video/sculpture--gai0001');
  await p.waitForSelector('.hero video');
  if (process.argv[2]) await p.waitForSelector('.machine');
  assert.equal(await p.locator('.fatal').count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    'Route scroll, skip, menu reversal, swipe, compact editor, detail and sidecar passed',
  );
} finally {
  await browser.close();
  server.kill();
}
