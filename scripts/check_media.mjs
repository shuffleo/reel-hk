import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { resolve } from 'node:path';
import assert from 'node:assert/strict';
const server = spawn(
  'python3',
  ['-m', 'http.server', '4311', '-b', '127.0.0.1', '-d', 'dist'],
  { stdio: 'ignore' },
);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--enable-unsafe-swiftshader'],
});
try {
  const p = await browser.newPage({
    viewport: { width: 1060, height: 730 },
    reducedMotion: 'reduce',
  });
  p.setDefaultTimeout(20000);
  const errors = [];
  p.on('pageerror', (e) => errors.push(e.message));
  await p.route('https://*.r2.dev/**', (route) => {
    const path = new URL(route.request().url()).pathname;
    if (
      ![
        '/ai/gai0001e3ac2d34.webm',
        '/participants/eva/pev000137cd18bc.webm',
      ].includes(path)
    )
      return route.abort();
    return route.fulfill({
      path: resolve(process.env.REEL_MEDIA, path.slice(1)),
      contentType: 'video/webm',
      headers: { 'access-control-allow-origin': '*' },
    });
  });
  const url = 'http://127.0.0.1:4311/';
  await p.addInitScript(() => { if (!localStorage.getItem('reel.language.preference')) localStorage.setItem('reel.language.preference', JSON.stringify('en')); });
  await p.goto(url + '#/explore');
  await p.locator('canvas[data-nodes="200"]').waitFor();
  const canvas = await p.locator('#canvas-container canvas').elementHandle();
  for (const id of ['gai0001', 'pev0001']) {
    await p.goto(url + '#/video/record--' + id);
    await p.waitForFunction(
      (id) =>
        [...document.querySelectorAll('.hero video')].some(
          (v) => v.currentSrc.includes(id) && v.currentTime > 0.1,
        ),
      id,
    );
    await p.waitForFunction(() =>
      document
        .querySelector('.wave')
        ?.getContext('2d')
        .getImageData(0, 0, 896, 512)
        .data.some((x) => x),
    );
    if (process.env.REEL_SHOTS)
      await p.screenshot({ path: process.env.REEL_SHOTS + '/' + id + '.jpg' });
    await p.getByRole('button', { name: 'Unmute' }).click();
    assert.equal(
      await p
        .locator('.hero video')
        .last()
        .evaluate((v) => v.muted),
      false,
    );
    await p.getByRole('button', { name: 'Mute' }).click();
    await p.getByRole('button', { name: 'Close detail' }).click();
    await p.locator('.detail').waitFor({ state: 'detached' });
    console.log('Playback and waveform', id);
  }
  await p.mouse.move(530, 365);
  for (const x of [530, 505, 550, 480, 580, 450, 600]) {
    await p.mouse.click(x, 365);
    await p.waitForTimeout(180);
    if (p.url().includes('#/video/')) break;
  }
  assert(p.url().includes('#/video/'), 'Three raycast should open detail');
  assert(
    await canvas.evaluate(
      (el) => el === document.querySelector('#canvas-container canvas'),
    ),
  );
  await p.keyboard.press('Escape');
  await p.locator('.detail').waitFor({ state: 'detached' });
  assert.deepEqual(errors, []);
  console.log('Raycast and retained canvas passed');
} finally {
  await browser.close();
  server.kill();
}
