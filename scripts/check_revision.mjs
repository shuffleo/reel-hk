import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { spawn } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { waitForTestServer } from './wait-for-test-server.mjs';
const server = spawn(
  process.env.PYTHON || 'python3',
  ['-m', 'http.server', '4325', '-b', '127.0.0.1', '-d', 'dist'],
  { stdio: 'ignore' },
);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--enable-unsafe-swiftshader'],
});
const origin = 'http://127.0.0.1:4325/';
try {
  await waitForTestServer(origin, server);
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    deviceScaleFactor: 2,
    reducedMotion: 'reduce',
  });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (message) => {
    if (
      message.type() === 'error' &&
      /shader|WebGLProgram/i.test(message.text())
    )
      errors.push(message.text());
  });
  await page.addInitScript(() => {
    localStorage.setItem('reel.settings.v4', JSON.stringify({ showBeamsView: true }));
    Object.defineProperty(window, 'THREE', {
      configurable: true,
      set(namespace) {
        const Renderer = namespace.WebGLRenderer;
        namespace.WebGLRenderer = class extends Renderer {
          constructor(...args) {
            super(...args);
            const render = this.render.bind(this);
            this.render = (scene, camera) => {
              render(scene, camera);
              window.drawnScene = { scene, camera };
            };
          }
        };
        Object.defineProperty(window, 'THREE', {
          value: namespace,
          writable: true,
          configurable: true,
        });
      },
    });
  });
  const point = async (id) =>
    page.evaluate((id) => {
      const { scene, camera } = window.drawnScene;
      const item = scene.children.find(
        (node) => node.visible && node.userData.id === id,
      );
      const projected = item.position.clone().project(camera);
      return {
        x: (projected.x + 1) * innerWidth * 0.5,
        y: (1 - projected.y) * innerHeight * 0.5,
      };
    }, id);
  const camera = () =>
    page.evaluate(() => window.drawnScene.camera.position.toArray());
  const button = (name) => page.getByRole('button', { name, exact: true });
  const radio = (name) => page.getByRole('radio', { name, exact: true });
  await page.route('https://*.r2.dev/**', async (route) => {
    if (route.request().url().includes('gai0001'))
      await route.fulfill({
        body: await readFile('site/assets/experiments/clips/gai0001.webm'),
        contentType: 'video/webm',
        headers: { 'access-control-allow-origin': '*' },
      });
    else await route.abort();
  });
  await page.addInitScript(() => { if (!localStorage.getItem('reel.language.preference')) localStorage.setItem('reel.language.preference', JSON.stringify('en')); });
  await page.goto(origin + '?devmode=true#/explore');
  const canvas = page.locator('#canvas-container canvas');
  await canvas.waitFor();
  await page.waitForSelector('canvas[data-nodes="200"]');
  assert(
    await canvas.evaluate((c) => c.width > c.clientWidth),
    'Retina drawing buffer',
  );
  const anchor = await button('Content type').boundingBox();
  await button('Filter').click();
  await button('View mode').waitFor();
  assert.equal(
    await page.getByRole('radiogroup', { name: 'View mode', exact: true }).count(),
    0,
  );
  assert(
    Math.abs((await button('Content type').boundingBox()).x - anchor.x) < 2,
    'Content picker must remain anchored',
  );
  await button('Human').click();
  await button('Close panel').click();
  assert.equal(await button('Filter').getAttribute('aria-pressed'), 'true');
  await button('Filter').click();
  await button('Reset all').click();
  await button('Close panel').click();
  await radio('Grid').click();
  await page.waitForSelector('canvas[data-layout="2d-grid"]');
  await page.waitForFunction(() =>
    window.drawnScene?.scene.children.some(
      (node) => node.userData.id === 'gai0001',
    ),
  );
  const clip = await point('gai0001');
  await page.mouse.move(clip.x, clip.y);
  const hud = page.locator('#stage-readout[data-node-id="gai0001"]');
  await hud.waitFor();
  const hudBox = await hud.boundingBox();
  const controls = await page.locator('.stage-controls').boundingBox();
  assert.ok(hudBox.x < 80, 'Hover HUD sits in the bottom-left corner');
  assert.ok(
    hudBox.x + hudBox.width < controls.x,
    'Hover HUD does not cover the stage controls',
  );
  const source = hud.locator('dl > div').filter({
    has: page.getByText('Source', { exact: true }),
  });
  assert.equal(await source.locator('dd').textContent(), 'AI');
  await radio('Similarity').click();
  const segment = radio('Similarity');
  assert(
    await segment.evaluate((el) => {
      const label = el.querySelector('.segment-caption');
      const rect = el.getBoundingClientRect(),
        contents = label.getBoundingClientRect();
      return (
        contents.right <= rect.right + 1 &&
        contents.left >= rect.left - 1 &&
        label.querySelector('svg').getBoundingClientRect().width >= 14
      );
    }),
    'Similarity label and icon stay inside the control',
  );
  await button('Content type').click();
  await button('Labels').click();
  await radio('BEAMS').click();
  await page.waitForSelector('canvas[data-piles]');
  const sculpture = JSON.parse(
    await readFile('site/assets/data/label-index.v1.json', 'utf8'),
  ).find((row) => row.text === '雕塑').id;
  await page.waitForFunction(
    (id) =>
      window.drawnScene?.scene.children.some((node) => node.userData.id === id),
    sculpture,
  );
  const settledCamera = () => page.waitForFunction(() => {
    const frame = window.drawnScene;
    const position = frame.camera.position.toArray();
    const previous = window.cameraSample;
    if (previous?.frame === frame) return false;
    const steady = previous && position.every((value, i) => Math.abs(value - previous.position[i]) < 1e-5)
      ? previous.steady + 1 : 0;
    window.cameraSample = { frame, position, steady };
    return steady >= 4 ? position : false;
  });
  const before = await (await settledCamera()).jsonValue();
  const stack = await point(sculpture);
  await page.mouse.click(stack.x, stack.y);
  await page.waitForSelector('canvas[data-expanded-pile]');
  assert.notDeepEqual(before, await camera());
  await page.mouse.click(4, 470);
  await page.waitForSelector('canvas:not([data-expanded-pile])');
  const after = await (await settledCamera()).jsonValue();
  assert(after.every((value, i) => Math.abs(value - before[i]) < 0.05),
    `Closing a pile should restore camera ${before}, got ${after}`);
  await button('Tune').click();
  await page.locator('.tp-fldv-expanded > .tp-fldv_c > .tp-lblv')
    .getByText('Thumbnail size', { exact: true }).waitFor();
  await button('Tune').click();
  await page.goto(origin + '?devmode=true#/video/record--gai0001');
  const player = page.locator('.hero video');
  await player.waitFor();
  assert.equal(await player.getAttribute('controls'), null);
  await page.waitForFunction(
    () => document.querySelector('.hero video')?.currentTime > 0.1,
  );
  assert(
    await page
      .locator('.facts dd')
      .getByText('Recraft → Kling', { exact: true })
      .isVisible(),
  );
  await page.mouse.click(5, 450);
  await page.waitForURL(origin + '?devmode=true#/explore');
  await page.goto(origin + '?devmode=true#/label/traffic--lbl57f78ba1f93f');
  await page.locator('.glyph-field').waitFor();
  assert(
    !await page
      .locator('.facts dt')
      .getByText('Matching videos', { exact: true })
      .isVisible(),
  );
  assert.deepEqual(errors, []);
  console.log(
    'Retina, anchored toolbar, active filters, similarity sizing, BEAMS expansion, playback, metadata and backdrop dismissal',
  );
} finally {
  await browser.close();
  server.kill();
}
