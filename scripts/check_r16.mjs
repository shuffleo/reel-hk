import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const server = spawn('python3', ['-m', 'http.server', '4406', '-b', '127.0.0.1', '-d', process.env.REEL_STATIC_DIR || 'dist-sites/client'], { stdio: 'ignore' });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--enable-unsafe-swiftshader'] });
const url = 'http://127.0.0.1:4406/#/explore';

async function readPixels(page, shot) {
  return page.evaluate(async bytes => {
    const bitmap = await createImageBitmap(new Blob([new Uint8Array(bytes)]));
    const canvas = document.createElement('canvas');
    canvas.width = bitmap.width;
    canvas.height = bitmap.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(bitmap, 0, 0);
    return Array.from(ctx.getImageData(0, 0, canvas.width, canvas.height).data)
      .filter((_, index) => index % 4 === 0);
  }, [...shot]);
}

async function assertChip(page, chip, mobile) {
  const strength = () => chip.evaluate(el => getComputedStyle(el).getPropertyValue('--chip-strength').trim());
  const fill = () => chip.evaluate(el => getComputedStyle(el).backgroundColor);
  const idle = await fill();
  if (!mobile) {
    await chip.hover();
    await page.waitForFunction(() => getComputedStyle(document.querySelector('[data-filter-chip]:hover'))
      .getPropertyValue('--chip-strength').trim() === '39%');
  }
  if (mobile) await chip.tap();
  else await chip.click();
  await page.mouse.move(0, 0);
  assert.equal(await chip.getAttribute('aria-pressed'), 'true');
  assert.equal(await strength(), '84%');
  assert.notEqual(await fill(), idle);
  assert.equal(await chip.evaluate(el => getComputedStyle(el).color), 'rgb(17, 19, 26)');
}

try {
  for (const mobile of [false, true]) {
    const page = await browser.newPage({
      viewport: mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 },
      hasTouch: mobile, isMobile: mobile, reducedMotion: 'reduce',
    });
    await page.addInitScript(() => { if (!localStorage.getItem('reel.language.preference')) localStorage.setItem('reel.language.preference', JSON.stringify('en')); });
    await page.goto(url);
    await page.locator('canvas[data-nodes="200"]').waitFor();
    if (!mobile) {
      const brand = page.locator('.brand');
      assert.equal(await brand.count(), 1);
      const box = await brand.boundingBox();
      assert.equal(await brand.evaluate(el => getComputedStyle(el).mixBlendMode), 'difference');
      const titleOn = async color => {
        await page.evaluate(background => {
          const container = document.querySelector('#canvas-container');
          container.style.backgroundColor = background;
          container.querySelector('canvas').style.visibility = 'hidden';
        }, color);
        return readPixels(page, await page.screenshot({ clip: box }));
      };
      const dark = await titleOn('#000');
      const light = await titleOn('#fff');
      assert.ok(dark.filter((value, i) => value > 230 && light[i] < 25).length > 150,
        'Glyphs must invert against the rendered canvas layer, not just declare a blend mode');
      const gray = await titleOn('#808080');
      assert.ok(gray.filter(value => value < 106).length > 20, 'Single-render text remains outlined by a soft shadow on midgray');
    }
    await page.getByRole('button', { name: 'Filter', exact: true }).click();
    await assertChip(page, page.locator('.cards [data-filter-chip]').first(), mobile);
    await assertChip(page, page.locator('.cards [data-filter-chip]').last(), mobile);
    await assertChip(page, page.locator('.terms [data-filter-chip]').first(), mobile);
    await page.close();
  }
  console.log('Category and source chips stay bright on desktop and mobile. The title inverts against the canvas pixels.');
} finally {
  await browser.close();
  server.kill();
}
