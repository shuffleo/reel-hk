import { chromium } from 'playwright';
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { spawn } from 'node:child_process';
import { setTimeout as sleep } from 'node:timers/promises';
const file = process.argv[2];
const url = file ? pathToFileURL(file).href : 'http://127.0.0.1:4298/';
const server = file
  ? null
  : spawn(
      'python3',
      ['-m', 'http.server', '4298', '-b', '127.0.0.1', '-d', process.env.REEL_STATIC_DIR || 'dist'],
      { stdio: 'ignore' },
    );
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--enable-unsafe-swiftshader'],
});
try {
  for (const width of [1440, 390, 768, 320, 1024]) {
    const page = await browser.newPage({
      viewport: { width, height: width < 400 ? 790 : 900 },
      reducedMotion: width === 1440 ? 'no-preference' : 'reduce',
    });
    const errors = [];
    page.on('pageerror', (e) => {
      errors.push(e.message);
      console.error(e.stack);
    });
    page.on('console', (msg) => {
      if (msg.text().startsWith('Storage failure')) console.log(msg.text());
    });
    page.setDefaultTimeout(20000);
    await page.route('https://*.r2.dev/**', (r) => r.abort());
    await page.goto(url + "?devmode=true");
    await page.waitForSelector('button');
    assert.equal(
      await page.getByText('Frost', { exact: true }).count(),
      0,
      'remove kit switcher',
    );
    const b = (name) => page.getByRole('button', { name, exact: true }).first();
    const click = async (name) => b(name).click();
    const fit = async () =>
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    await page.waitForFunction(
      () => {
        const r = document.querySelector('.plane').getBoundingClientRect(),
          t = document.querySelector('.cartography').getBoundingClientRect();
        return (
          Math.abs((r.left + r.right - t.left - t.right) / 2) < 3 &&
          r.top <= t.top + 2
        );
      },
      {},
      { timeout: 2600 },
    );
    await fit();
    await page.locator('.start [role=progressbar]').waitFor({state:'detached'});
    await click('Start explore');
    const stage = page.locator('#canvas-container canvas');
    await stage.waitFor({ timeout: 15000 });
    assert.equal(await page.evaluate(() => window.THREE.REVISION), '187');
    await page.locator('[data-count="200"]').waitFor();
    await sleep(350);
    assert.equal(await page.locator('.fatal').count(), 0);
    assert.equal(await stage.getAttribute('data-nodes'), '200');
    await fit();
    console.log(width, 'original WebGL scene and full archive');
    const radio = async (name) =>
      page.getByRole('radio', { name, exact: true }).click();
    const count = (n) => page.locator('[data-count="' + n + '"]').waitFor();
    const changeType = async (name) => {
      await click('Content type');
      await click(name);
    };
    const canvasState = async (layout) => {
      await page.locator('canvas[data-layout="' + layout + '"]').waitFor();
      assert.equal(await page.locator('.fatal').count(), 0);
    };
    const checkSignal = async () => {
      await page.waitForFunction(
        () =>
          new Promise((ok) =>
            requestAnimationFrame(() => {
              const c = document.querySelector('#canvas-container canvas');
              const small = document.createElement('canvas');
              small.width = 64;
              small.height = 64;
              const ctx = small.getContext('2d');
              ctx.drawImage(c, 0, 0, 64, 64);
              ok(
                ctx
                  .getImageData(0, 0, 64, 64)
                  .data.filter((v, i) => i % 4 !== 3 && v > 20).length > 30,
              );
            }),
          ),
        null,
        { timeout: 8000 },
      );
    };
    if (width === 1440 || width === 390) {
      await checkSignal();
      console.log(width, 'frame pixels');
      await radio('Grid');
      await canvasState('2d-grid');
      await changeType('Labels');
      await count(86);
      await canvasState('2d-grid');
      await radio('Globe');
      await changeType('Colour data');
      await canvasState('3d');
      await radio('XY axis');
      await canvasState('xy-axis');
      await click('Close panel');
      await changeType('Labels');
      await canvasState('3d');
      await radio('BEAMS');
      await canvasState('video');
      await changeType('Video embeddings');
      await canvasState('3d');
      await radio('Similarity');
      await canvasState('2d-scatter');
      await radio('Grid');
      console.log(width, 'switches');
      await click('Filter');
      await click('Human');
      await count(60);
      await click('AI');
      await count(140);
      await click('AI');
      await count(200);
      await click('Colourise Source');
      await click('Colourise Label');
      assert.equal(
        await b('Colourise Source').getAttribute('aria-pressed'),
        'false',
      );
      await click('同鄉');
      await radio('E');
      await radio('B');
      assert.equal(await b('同鄉').getAttribute('aria-pressed'), 'true');
      await click('Reset Label');
      await count(200);
      await click('Close panel');
      await click('Filter');
      await click('Close panel');
      console.log(width, 'filters');
      if (width === 1440) {
        await click('Navigation');
        await click('Zoom in');
        await click('Close navigation');
        await click('Fit');
        assert.equal(await b('Fit').count(), 0);
      } else {
        assert.equal(await b('Navigation').count(), 0);
        await click('More');
      }
      await click('Notes');
      await click('Add');
      await page.getByLabel('Research note').fill('油麻地 🖤\nSecond line');
      await click('Save note');
      await page.locator('.notes li[data-id]').waitFor();

      const saved = await page.evaluate(
        () => JSON.parse(localStorage.getItem('reel.notes.v2'))[0],
      );
      assert.equal(saved.body, '油麻地 🖤\nSecond line');
      assert.deepEqual(Object.keys(saved.camera.position), ['x', 'y', 'z']);
      assert(Number.isFinite(saved.camera.position.z));
      assert.equal(saved.view.mode, 'grid');
      await click('Close panel');
      await radio('Globe');
      if (width === 390) await click('More');
      await click('Notes');
      await click('Embeddings · Grid');
      await canvasState('2d-grid');
      console.log(width, 'notes');
      await click('Close panel');
      await page.evaluate(() => { location.hash = '/video/record--gai0001'; });
      await page.locator('.hero video').waitFor();
      assert(page.url().includes('#/video/'));
      await page.locator('.label-sentence a').first().click();
      await page.locator('.hero h1').waitFor();
      assert(page.url().includes('#/label/'));
      const neighbours = await page.locator('.detail:has(h1) .match').count();
      assert(neighbours > 0 && neighbours <= 3, 'Detail view shows up to three neighbours');
      await page.goBack();
      await page.locator('.hero video').waitFor();
      await click('Close detail');
      await count(200);
      await canvasState('2d-grid');
      await checkSignal();
      await click('Tune');
      await page.locator('.tuning').waitFor();
      await click('Tune');
      await page.reload();
      await count(200);
      await checkSignal();
      console.log(width, 'detail, history, tuning, reload');
    }
    if (width === 768 || width === 1024 || width === 320) {
      await click('View mode');
      await click('Grid');
      await canvasState('2d-grid');
    }
    assert.deepEqual(errors, []);
    assert.equal(await page.locator('.fatal').count(), 0);

    await page.close();
  }
} finally {
  await browser.close();
  server?.kill();
}
