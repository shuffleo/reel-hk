import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { chromium } from 'playwright';
import { waitForTestServer } from './wait-for-test-server.mjs';

const home = 'http://127.0.0.1:4418/#/explore';
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--enable-unsafe-swiftshader', '--no-sandbox'],
});
const server = spawn(process.env.PYTHON || 'python3', ['-m', 'http.server', '4418', '-b', '127.0.0.1', '-d',
  process.env.REEL_STATIC_DIR || 'dist'], { stdio: 'ignore' });
const screenshots = process.env.REEL_SCREENSHOTS;
const errors = [];

async function sceneObject(page, kind) {
  return page.evaluate(kind => {
    const { camera, scene } = window.testScene;
    const candidates = scene.children.filter(node => node.visible && node.userData.kind === kind)
      .map(node => {
        const p = node.position.clone().project(camera);
        return { id: node.userData.id, text: node.userData.text, labels: node.userData.labels,
          x: (p.x + 1) * innerWidth / 2, y: (1 - p.y) * innerHeight / 2 };
      }).filter(p => p.x > innerWidth * .27 && p.x < innerWidth * .75
        && p.y > innerHeight * .25 && p.y < innerHeight * .70);
    return candidates.find(p => (p.text?.length ?? p.labels?.length) >= 2) ?? candidates[0];
  }, kind);
}

async function checkInk(page, id) {
  const sample = await page.evaluate(id => {
    const { renderer, scene, namespace: Three } = window.testScene;
    const node = scene.children.find(node => node.userData.id === id);
    const uniforms = node.userData.wordUniforms;
    if (!uniforms || uniforms.uGoo.value <= .001) throw new Error('Stage goo should be active.');
    const previous = renderer.getRenderTarget(), color = renderer.getClearColor(new Three.Color());
    const alpha = renderer.getClearAlpha();
    const target = new Three.WebGLRenderTarget(480, 210, { depthBuffer: false });
    const preview = new Three.Scene();
    const camera = new Three.OrthographicCamera(-240, 240, 105, -105, .1, 10);
    camera.position.z = 2;
    const sprite = new Three.Sprite(node.material);
    const width = Math.min(430, 185 * node.userData.aspect);
    sprite.scale.set(width, width / node.userData.aspect, 1);
    preview.add(sprite);
    const before = uniforms.uGoo.value;
    function read(amount) {
      uniforms.uGoo.value = amount;
      const pixels = new Uint8Array(480 * 210 * 4);
      renderer.clear();
      renderer.render(preview, camera);
      renderer.readRenderTargetPixels(target, 0, 0, 480, 210, pixels);
      return pixels;
    }
    try {
      renderer.setRenderTarget(target);
      renderer.setClearColor(0, 0);
      const off = read(0), on = read(before);
      let added = 0, original = 0;
      for (let i = 3; i < off.length; i += 4) {
        if (off[i] > 127) original++;
        if (on[i] > 127 && off[i] < 64) added++;
      }
      return { original, added };
    } finally {
      uniforms.uGoo.value = before;
      renderer.setRenderTarget(previous);
      renderer.setClearColor(color, alpha);
      target.dispose();
    }
  }, id);
  assert.ok(sample.original > 150, JSON.stringify(sample));
  assert.ok(sample.added / sample.original > .075, 'Stage ink must visibly grow and round: ' + JSON.stringify(sample));
  assert.ok(sample.added / sample.original < .48, 'Goo must preserve glyph detail: ' + JSON.stringify(sample));
  console.log('Stage ink coverage:', sample);
}

try {
  await waitForTestServer(home, server);
  if (screenshots) await mkdir(screenshots, { recursive: true });
  const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  desktop.on('pageerror', error => errors.push(error.message));
  desktop.on('console', message => {
    if (message.type() === 'error' && /WebGLProgram|shader/.test(message.text())) errors.push(message.text());
  });
  await desktop.addInitScript(() => {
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
              if (!this.getRenderTarget()) window.testScene = { renderer: this, scene, camera, namespace };
            };
          }
        };
        Object.defineProperty(window, 'THREE', { value: namespace, configurable: true });
      },
    });
  });
  const fixture = await readFile('site/assets/experiments/clips/gai0001.webm');
  await desktop.route('https://*.r2.dev/**', route =>
    route.fulfill({ body: fixture, contentType: 'video/webm', headers: { 'access-control-allow-origin': '*' } }));
  await desktop.addInitScript(() => { if (!localStorage.getItem('reel.language.preference')) localStorage.setItem('reel.language.preference', JSON.stringify('en')); });
  await desktop.goto(home);
  await desktop.locator('canvas[data-nodes="200"]').waitFor();
  assert.equal(await desktop.locator('.brand').count(), 1, 'Wordmark uses one layer of font text');
  assert.equal(await desktop.locator('.brand').evaluate(node => getComputedStyle(node).mixBlendMode), 'difference');
  assert.equal(await desktop.locator('.brand svg').count(), 0);
  const search = desktop.getByRole('button', { name: 'Search videos', exact: true });
  assert.equal(await desktop.locator('.tool-anchor').getByRole('button', { name: 'Search videos' }).count(), 1);
  await desktop.getByRole('button', { name: 'Pause orbit', exact: true }).click();
  await desktop.mouse.move(690, 400);
  await desktop.mouse.wheel(0, -320);
  const fit = desktop.getByRole('button', { name: 'Fit', exact: true });
  await fit.waitFor();
  const play = desktop.getByRole('button', { name: 'Start orbit', exact: true });
  await desktop.evaluate(() => document.activeElement?.blur());
  await desktop.waitForTimeout(650);
  const look = node => {
    const s = getComputedStyle(node);
    const icon = getComputedStyle(node.querySelector('svg'));
    return [node.offsetWidth, node.offsetHeight, s.border, s.background, s.boxShadow, icon.width, icon.strokeWidth];
  };
  assert.deepEqual(await play.evaluate(look), await fit.evaluate(look));
  await fit.click();
  await desktop.getByRole('radio', { name: 'Grid', exact: true }).click();
  await desktop.locator('canvas[data-layout="2d-grid"]').waitFor();
  await desktop.waitForTimeout(2900);
  const video = await sceneObject(desktop, 'video');
  assert.ok(video);
  await desktop.mouse.move(video.x, video.y);
  const hud = desktop.locator('#stage-readout');
  await hud.waitFor();
  const shownTitle = await hud.locator('strong').innerText();
  assert.match(shownTitle, /^最油麻地的.+。$/);
  assert.doesNotMatch(shownTitle, /(?:gai|pev)\d+/i);
  assert.equal(await hud.locator('dl div').count(), 2);
  assert.ok((await hud.boundingBox()).x > 700, 'Hover title and specs sit on the right');

  await search.click();
  const panel = desktop.getByRole('complementary', { name: 'Search videos', exact: true });
  await panel.waitFor();
  const nav = panel.getByRole('navigation', { name: 'Filmstrip index' });
  assert.deepEqual(await nav.getByRole('button').allTextContents(), ['B','E','A','M','S']);
  const scroller = panel.locator('.beams-index-body');
  assert.ok(await scroller.evaluate(node => node.scrollHeight > node.clientHeight));
  const longStrip = panel.locator('.beams-index-prints');
  assert.ok(await longStrip.evaluateAll(rows => rows.some(row => row.scrollWidth > row.clientWidth)));
  if (screenshots) await desktop.screenshot({ path: join(screenshots, 'Reel_Search_r18.png') });
  await nav.getByRole('button', { name: 'E', exact: true }).click();
  await desktop.waitForFunction(() => document.querySelector('.panel-search .beams-index-body').scrollTop > 100);
  const input = panel.getByRole('searchbox');
  await input.fill('ＳＣＵＬＰＴＵＲＥ');
  await panel.locator('[data-beams-video="gai0001"]').first().waitFor();
  await input.fill('雕塑');
  await panel.locator('.beams-index-row a[data-beams-label]').filter({ hasText: /^雕塑$/ }).first().waitFor();
  const clip = panel.locator('.beams-index-row').filter({ has: desktop.locator('a[data-beams-label]').filter({ hasText: /^雕塑$/ }) })
    .locator('a[data-beams-video="gai0001"]');
  await clip.hover();
  await clip.locator('video').waitFor();
  await clip.click();
  await desktop.locator('.detail[data-record-id="gai0001"]').waitFor();
  await desktop.getByRole('button', { name: 'Close detail', exact: true }).click();
  await desktop.locator('canvas[data-layout="2d-grid"]').waitFor();

  await desktop.getByRole('button', { name: 'Content type', exact: true }).click();
  await desktop.getByRole('button', { name: 'Labels', exact: true }).click();
  await desktop.locator('canvas[data-space="label"]').waitFor();
  await desktop.waitForTimeout(2900);
  const word = await sceneObject(desktop, 'label');
  assert.ok(word);
  await checkInk(desktop, word.id);
  await desktop.mouse.move(word.x, word.y);
  await desktop.waitForFunction(id => document.querySelector('#stage-readout')?.dataset.nodeId === id, word.id);
  await desktop.waitForTimeout(400);
  if (screenshots) await desktop.screenshot({ path: join(screenshots, 'Reel_Stage_Labels_r18.png') });
  await desktop.mouse.click(word.x, word.y);
  const detail = desktop.locator('.detail[data-record-id="' + word.id + '"]');
  await detail.locator('.hero .glyphs').waitFor();
  assert.match(await detail.locator('.hero .glyphs').evaluate(node => getComputedStyle(node).filter), /^url/);
  await desktop.locator('.record-flight').waitFor({ state: 'detached' });
  if (screenshots) await desktop.screenshot({ path: join(screenshots, 'Reel_Detail_Label_r18.png') });

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 },
    hasTouch: true, isMobile: true, reducedMotion: 'reduce' });
  mobile.on('pageerror', error => errors.push(error.message));
  await mobile.addInitScript(() => localStorage.setItem('reel.language.preference', JSON.stringify('zh-Hant')));
  await mobile.goto(home);
  await mobile.locator('canvas[data-nodes="200"]').waitFor();
  await mobile.getByRole('button', { name: '搜尋短片', exact: true }).tap();
  const sheet = mobile.getByRole('dialog', { name: '搜尋短片', exact: true });
  await sheet.waitFor();
  await sheet.getByRole('button', { name: 'M', exact: true }).tap();
  await mobile.waitForFunction(() => document.querySelector('.archive-search .beams-index-body')?.scrollTop > 100);
  await sheet.getByRole('searchbox').fill('scultpure');
  await sheet.locator('[data-beams-video="gai0001"]').first().waitFor();
  await sheet.getByRole('searchbox').fill('no such label exists');
  await sheet.getByText('找不到相符結果', { exact: true }).waitFor();
  await sheet.getByRole('button', { name: '關閉面板' }).tap();
  await sheet.waitFor({ state: 'hidden' });
  assert.deepEqual(errors, []);
  console.log('Archive search, clip HUD, single wordmark layer, matching controls, and stage/detail goo passed.');
} finally {
  await browser.close();
  server.kill();
}
