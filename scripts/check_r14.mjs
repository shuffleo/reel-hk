import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { waitForTestServer } from './wait-for-test-server.mjs';

const server = spawn(process.env.PYTHON || 'python3', ['-m','http.server','4404','-b','127.0.0.1','-d',process.argv[2] || 'dist-sites/client'], {stdio: 'ignore'});
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ['--enable-unsafe-swiftshader'] });
const root = 'http://127.0.0.1:4404/';
try {
  await waitForTestServer(root, server);
  const page = await browser.newPage({viewport: {width: 1440, height: 900}, reducedMotion: 'reduce'});
  page.setDefaultTimeout(15000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await page.route('**/*.webm', route => route.fulfill({
    path: 'site/assets/experiments/clips/gai0001.webm', contentType: 'video/webm',
  }));
  const button = name => page.getByRole('button', {name, exact: true});
  await page.addInitScript(() => localStorage.setItem('reel.language', JSON.stringify('en')));
  await page.goto(root + '#/explore');
  await page.locator('canvas[data-nodes="200"]').waitFor();
  assert.equal(await page.locator('html').getAttribute('lang'), 'zh-Hant');
  await button('關於').click();
  const chineseAbout = page.locator('.archive-about');
  await chineseAbout.getByRole('link', {name:'BEAM(S)', exact:true}).click();
  await chineseAbout.getByText(/工作坊另外加上 S/).waitFor();
  assert.equal(await chineseAbout.locator('.archive-reading li:not(:has(a))').count(), 0);
  assert.equal(await chineseAbout.getByText('活動怎樣進行？').count(), 0);
  await page.evaluate(() => localStorage.setItem('reel.language.preference', JSON.stringify('en')));
  await page.reload();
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
  await page.setViewportSize({width: 820, height: 1180});
  await button('About').click();
  const about = page.locator('.archive-about');
  await about.getByText('v.01 · Beta', {exact:true}).waitFor();
  assert.equal(await about.locator('a[href*="github.com"], a[href="#/lab"]').count(), 0);
  assert.equal(await about.getByRole('link', {name:'Mean Images — Hito Steyerl'}).getAttribute('href'),
    'https://newleftreview.org/issues/ii140/articles/hito-steyerl-mean-images');
  assert.equal(await about.getByRole('button', {name:/Recraft AI|KLING AI/}).count(), 0);
  assert.equal(await about.locator('.archive-reading li:not(:has(a))').count(), 0);
  assert.equal(await about.getByRole('link', {name:'Have I Been Trained?'}).getAttribute('href'), 'https://haveibeentrained.com/');
  await about.getByRole('link', {name:'BEAM(S)', exact:true}).click();
  await about.getByText(/Louis Yu’s book/).waitFor();
  await about.getByRole('button', {name:'What is Have I Been Trained?'}).click();
  await about.getByText(/doesn’t prove/).waitFor();
  const prose = await about.locator('header > p').last().boundingBox();
  const video = await about.locator('.recap-frame').first().boundingBox();
  assert.ok(prose.width > 450 && video.width <= 352);
  assert.equal(await about.getByRole('link', {name:'Contact Leo Lau', exact:true}).getAttribute('href'), 'mailto:shuffleo@gmail.com');
  assert.equal(await about.getByText('shuffleo@gmail.com', {exact:true}).count(), 0);
  await about.getByRole('link', {name:'Return to the walk'}).locator('svg.lucide-footprints').waitFor();
  await button('Close panel').click();
  await page.setViewportSize({width: 390, height: 844});
  await button('More').click();
  await button('About').click();
  await about.locator('header > p').waitFor();
  for (const selector of ['header > p a', 'a[href="https://haveibeentrained.com/"]', '.archive-reading li a']) {
    const links = await about.locator(selector).evaluateAll(nodes => nodes.map(node => getComputedStyle(node).display));
    assert.ok(links.length && links.every(display => display === 'inline'), `${selector} must flow inline`);
  }
  assert.ok(await about.locator('h2').evaluate(title => {
    const region = title.querySelector('span').getBoundingClientRect();
    const name = document.createRange();
    name.selectNode(title.firstChild);
    const first = name.getBoundingClientRect();
    return region.left >= first.right - 1 && region.right <= title.getBoundingClientRect().right;
  }), 'Brand and region must fit side by side');
  assert.ok(await about.locator('header > p').evaluate(p =>
    p.clientWidth === p.parentElement.clientWidth && getComputedStyle(p).textWrap === 'wrap'));
  assert.ok(await about.locator('.external-link-tail').evaluateAll(tails =>
    tails.length > 0 && tails.every(tail => getComputedStyle(tail).whiteSpace === 'nowrap')));
  await page.setViewportSize({width: 1440, height: 900});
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

  await page.evaluate(() => localStorage.setItem('reel.language.preference', JSON.stringify('zh-Hant')));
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
