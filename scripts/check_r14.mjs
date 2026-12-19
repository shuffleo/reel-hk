import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';

const server = spawn('python3', ['-m','http.server','4404','-b','127.0.0.1','-d','dist-sites/client'], {stdio: 'ignore'});
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--enable-unsafe-swiftshader'] });
const root = 'http://127.0.0.1:4404/';
try {
  const page = await browser.newPage({viewport: {width: 1440, height: 900}, reducedMotion: 'reduce'});
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*.webm', route => route.fulfill({
    path: 'site/assets/experiments/clips/gai0001.webm', contentType: 'video/webm',
  }));
  const button = name => page.getByRole('button', {name, exact: true});
  await page.goto(root + '#/explore');
  await page.locator('canvas[data-nodes="200"]').waitFor();
  assert.equal(await button('Tune').count(), 0);
  await button('Start orbit').click();
  assert.ok(await button('Pause orbit').locator('svg.lucide-pause').count());
  await button('Pause orbit').click();
  assert.ok(await button('Start orbit').locator('svg.lucide-play').count());
  await button('Content type').click();
  for (const key of ['Clips grouped by visual meaning', 'Colours and textures in frames', 'Words describing the clips'])
    await page.getByText(key, {exact: true}).waitFor();
  await button('Colour data').click();
  await button('Filter').click();
  const panel = page.getByRole('complementary', {name: 'Filter', exact: true});
  await panel.waitFor();
  const controls = page.locator('.controls');
  assert.ok((await panel.boundingBox()).y + (await panel.boundingBox()).height < (await controls.boundingBox()).y);
  await controls.getByRole('button', {name: 'Navigation', exact: true}).click();
  const human = panel.locator('[data-filter-chip]').filter({hasText:'Human'}).first();
  const shadow = await human.evaluate(n => getComputedStyle(n).boxShadow);
  await human.click();
  assert.equal(await human.getAttribute('aria-pressed'), 'true');
  assert.notEqual(await human.evaluate(n => getComputedStyle(n).boxShadow), shadow);
  await button('Close panel').click();
  await button('About').click();
  const about = page.locator('.archive-about');
  await about.getByText('v.01 · Beta', {exact:true}).waitFor();
  assert.equal(await about.getByRole('link', {name:'GitHub repository'}).getAttribute('href'), 'https://github.com/shuffleo/hk-maxxing');
  assert.equal(await about.getByRole('link', {name:'shuffleo@gmail.com'}).getAttribute('href'), 'mailto:shuffleo@gmail.com');
  await page.goto(root + '?devmode=true#/video/record--gai0078');
  await button('Tune').waitFor();
  await page.locator('.label-sentence').getByText('The quintessential Yau Ma Tei', {exact:true}).waitFor();
  await page.locator('.hue-ring i').waitFor();
  assert.equal(await page.getByText('Closest pair score').count(),0);

  async function checkTip(name, expected) {
    await page.locator('.facts').getByRole('button', {name, exact:true}).first().hover();
    await page.getByRole('tooltip').filter({hasText:expected}).waitFor({state:'visible'});
    await page.keyboard.press('Escape');
  }
  await checkTip('Edge density', 'share of pixels');
  await checkTip('Local contrast', 'average those differences');
  await checkTip('Cosine similarity', 'Closer to 1');

  const localeKey = await page.evaluate(() => Object.keys(localStorage).find(key => key.includes('language')));
  assert.ok(localeKey);
  await page.evaluate(key => localStorage.setItem(key, JSON.stringify('zh-Hant')), localeKey);
  await page.reload();
  await page.locator('.label-sentence').getByText('最油麻地的', {exact:true}).waitFor();
  await checkTip('邊緣密度', '邊緣像素的比例');
  await checkTip('局部對比', '亮度差');
  await checkTip('餘弦相似度', '越接近 1');
  assert.deepEqual(errors, []);
  console.log('Bilingual tooltips, orbit, filter controls, beta credits, hue ring and dev gate passed');
} finally {
  await browser.close();
  server.kill();
}
