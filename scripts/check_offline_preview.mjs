import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const localFile = process.argv[2] ?? 'portable/Reel_Lenso.html';
const url = pathToFileURL(localFile).href;
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--enable-unsafe-swiftshader'],
});

try {
  const context = await browser.newContext({ offline: true, reducedMotion: 'reduce' });
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.goto(url + '?devmode=true');
  await page.locator('.cartography .map').waitFor();
  assert.equal(await page.locator('html').getAttribute('lang'), 'zh-Hant');
  await page.evaluate(() => localStorage.setItem('reel.language.preference', JSON.stringify('en')));
  await page.reload();
  assert.equal(await page.locator('[data-route-beat]').count(), 11);
  assert.ok(await page.locator('.cartography .map').evaluate((img) => img.complete && img.naturalWidth > 0));
  await page.locator('.story').evaluate(el=>el.scrollTop=el.scrollHeight);
  await page.locator('.map-recaps img').first().waitFor();
  await page.locator('.map-recaps img').evaluateAll(images=>Promise.all(images.map(img=>img.decode())));
  await page.locator('.story').evaluate(el=>el.scrollTop=0);
  await page.getByRole('button', { name: 'About', exact: true }).click();
  await page.getByRole('heading', { name: 'Workshop recordings' }).waitFor();
  await page.getByRole('button', { name: 'Close panel' }).click();
  await page.locator('.story').evaluate(el=>el.scrollTop=el.scrollHeight);
  await page.getByRole('button', { name: 'Explore Dataset', exact: true }).click();
  await page.locator('canvas[data-nodes="200"]').waitFor();
  await page.getByRole('button', { name: 'Content type' }).click();
  await page.getByRole('button', { name: 'Labels', exact:true }).click();
  assert.equal(await page.getByRole('radio', { name: 'BEAMS' }).count(), 0);
  const tune = page.getByRole('button', { name: 'Tune', exact: true });
  await tune.click();
  await page.getByText('Zoom limits by view', { exact: true }).click();
  await page.locator('.tp-lblv').filter({ hasText: 'Show BEAMS view' }).locator('.tp-ckbv_l').click();
  await tune.click();
  await page.getByRole('radio', { name: 'BEAMS' }).click();
  await page.locator('canvas[data-piles]').waitFor();

  await page.goto(url + '#/video/sculpture--gai0001');
  await page.locator('video[data-record-hero]').waitFor();
  await page.waitForFunction(() => {
    const video = document.querySelector('video[data-record-hero]');
    return video?.currentSrc.startsWith('blob:') && video.currentTime > .1;
  });

  await page.goto(url + '#/video/archive--gai0002');
  await page.getByText('Still image in the offline preview').waitFor();
  const still = page.locator('article').filter({ hasText: 'Still image in the offline preview' });
  assert.equal(await still.locator('video[data-record-hero]').getAttribute('src'), null);

  await page.goto(url + '#/lab');
  await page.getByText('Model analysis is unavailable on this site').waitFor();
  await page.locator('input[type="file"]').setInputFiles("site/assets/images/thumbnails/participants/pev0001.jpg");
  await page.getByRole('button', { name: 'Open in Réel explorer' }).click();
  await page.locator('canvas[data-nodes="1"]').waitFor();
  assert.deepEqual(errors, []);
  if (process.argv[3]) {
    await page.goto(pathToFileURL(process.argv[3]).href);
    await page.getByText('This build opens over HTTP.', { exact: false }).waitFor();
  }
  console.log('File-only test passed offline: landing, About, 200 records, BEAMS, sample playback, stills and browser-local Lab import.');
} finally {
  await browser.close();
}
