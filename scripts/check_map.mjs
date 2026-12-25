import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { chromium } from 'playwright';
import { readFile } from 'node:fs/promises';

const server = spawn(process.env.PYTHON || 'python3', ['-m','http.server','4395','-b','127.0.0.1','-d',process.argv[2] || 'dist-sites/client'], {stdio:'ignore'});
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args:['--enable-unsafe-swiftshader'] });
try {
  const sample = await readFile('site/assets/experiments/clips/gai0001.webm');
  for (const [width,height,reducedMotion] of [[1440,900,'reduce'],[1440,900,'no-preference'],[390,844,'no-preference'],[390,844,'reduce'],[800,1000,'no-preference']]) {
    const stacked = width <= 720;
    const page = await browser.newPage({viewport:{width,height},reducedMotion,hasTouch:width===390});
    page.setDefaultTimeout(10000);
    await page.addInitScript(() => localStorage.setItem('reel.settings.v4', JSON.stringify({floaters:true})));
    await page.route('**/*.webm',route=>route.fulfill({body:sample,contentType:'video/webm'}));
    await page.route('https://www.youtube-nocookie.com/**', route => route.fulfill({ body: '', contentType: 'text/html' }));
    await page.addInitScript(() => { if (!localStorage.getItem('reel.language.preference')) localStorage.setItem('reel.language.preference', JSON.stringify('en')); });
    await page.goto('http://127.0.0.1:4395/');
    await page.locator('.pin').first().waitFor();
    await page.waitForTimeout(500);
    const visible = await page.evaluate(()=>{
      const frame=document.querySelector('.cartography').getBoundingClientRect();
      const inside=node=>{
        const r=node.getBoundingClientRect();
        return r.x>=frame.x && r.y>=frame.y && r.right<=frame.right && r.bottom<=frame.bottom;
      };
      return [...document.querySelectorAll('.pin')].filter(inside).length;
    });
    console.log({width,reducedMotion,visible});
    assert.equal(await page.locator('.pin').count(),9);
    assert.ok(visible >= (width === 800 ? 8 : 9), 'map markers stay in view at rest');
    assert.equal(await page.locator('[data-route-beat="cinema"]').count(),0);
    await page.getByText('Broadway Cinematheque', {exact:true}).waitFor();
    assert.equal(await page.getByRole('link',{name:'Event page'}).getAttribute('href'),'https://luma.com/27f132bt');
    assert.equal(await page.getByRole('link',{name:'Mixed Initiative',exact:true}).getAttribute('href'),'https://mixedinitiative.com/');
    assert.equal(await page.getByRole('link',{name:'Kongcept',exact:true}).getAttribute('href'),'https://www.kongcept852.com/');
    const startButton = page.locator('.start button');
    await startButton.waitFor({state:'hidden'});
    const snapshot = page.locator('.snapshot').first();
    assert.equal(await snapshot.getAttribute('data-near'), 'true');
    assert.equal(await page.locator('.snapshot[data-near="true"]').count(), 1);
    if (process.env.REEL_SNAP) await page.screenshot({path:'/tmp/map-'+width+'-'+reducedMotion+'.jpg'});
    const pose=await snapshot.evaluate(node=>getComputedStyle(node).transform);
    await page.waitForTimeout(180);
    const moved=await snapshot.evaluate((node,pose)=>getComputedStyle(node).transform!==pose,pose);
    assert.equal(moved,reducedMotion!=='reduce');
    const box=await snapshot.boundingBox();
    assert.ok(box.width < 40);
    if (width===390) await page.touchscreen.tap(box.x+box.width/2,box.y+box.height/2);
    else await page.mouse.move(box.x+box.width/2,box.y+box.height/2);
    await page.waitForFunction(()=>document.querySelector('.snapshot video')?.currentTime>.1,null,{timeout:5000});
    await page.waitForFunction(()=>getComputedStyle(document.querySelector('.snapshot img')).filter==='none');
    assert.equal(await snapshot.evaluate(el=>getComputedStyle(el).borderWidth),'0px');
    await page.mouse.move(1,1);
    const scrollToCue = await page.locator('.route-heading').evaluate(node =>
      node.getBoundingClientRect().bottom - node.closest('.story').getBoundingClientRect().top + 20);
    const map = await page.locator('.cartography').boundingBox();
    await page.mouse.move(map.x + map.width / 2, map.y + map.height / 2);
    await page.mouse.wheel(0, scrollToCue);
    await page.getByRole('button',{name:'Dataset',exact:true}).waitFor();
    const compact = await startButton.boundingBox();
    const compactArrow = await startButton.locator('.dataset-arrow').boundingBox();
    const story = await page.locator('.story').boundingBox();
    const padding = await page.locator('.opening').evaluate(el=>parseFloat(getComputedStyle(el).paddingRight));
    assert.ok(Math.abs(compact.x + compact.width - (story.x + story.width - padding)) < 2);
    const firstPhoto = page.locator('.walk-photo').first();
    assert.ok(await page.locator('.title p, .chapter p').evaluateAll(paragraphs =>
      paragraphs.every(p => getComputedStyle(p).maxWidth === 'none' &&
        getComputedStyle(p).textWrap === 'wrap' && p.scrollWidth <= p.clientWidth + 1)));
    const photo = await firstPhoto.boundingBox();
    assert.ok(photo.x > 0 && photo.x + photo.width < story.x + story.width, 'photo keeps a gutter');
    assert.ok(photo.width <= 34 * 16 + 1, 'photo width is capped');
    await firstPhoto.evaluate(node=>{
      const story = node.closest('.story');
      const box = node.getBoundingClientRect();
      story.scrollTop += box.top + box.height / 2 - story.getBoundingClientRect().top - story.clientHeight / 2;
    });
    await page.waitForFunction(()=>getComputedStyle(document.querySelector('.walk-photo img')).filter==='none');
    await page.waitForFunction(()=>!document.querySelector('.walk-photo').hasAttribute('data-in-color'));
    if (width===1440 && reducedMotion==='reduce') {
      const beats=JSON.parse(await readFile('app/journey.json','utf8')).filter(beat=>!beat.mapOnly);
      for (const beat of [...beats,...beats.slice().reverse()]) {
        const chapter=page.locator('[data-route-beat="'+beat.id+'"]');
        await chapter.evaluate(node=>{
          const story=document.querySelector('.story');
          story.scrollTop+=node.getBoundingClientRect().top-story.getBoundingClientRect().top-story.clientHeight*.4;
        });
        if (beat.photo !== null) await chapter.locator('img').evaluate(img=>img.decode());
        await page.waitForFunction(({point,stop})=>{
          const active=document.querySelector('.pin[aria-current]');
          const w=document.querySelector('.walker');
          return (active ? Number(active.dataset.stop) : null)===stop &&
            Math.hypot(w.cx.baseVal.value-point[0]*16,w.cy.baseVal.value-point[1]*9)<1;
        },beat,{timeout:3000}).catch(()=>assert.fail('Route mismatch at '+beat.id));
      }
    }
    for (const fraction of [.35,.66,1,0]) {
      await page.evaluate(value=>{
        const story=document.querySelector('.story');
        story.scrollTop=value*(story.scrollHeight-story.clientHeight);
      },fraction);
      await page.waitForTimeout(750);
      const state=await page.evaluate(()=>{
        const track=document.querySelector('.track');
        const walker=document.querySelector('.walker');
        const frame=document.querySelector('.cartography').getBoundingClientRect();
        const dot=walker.getBoundingClientRect();
        const len=track.getTotalLength();
        const end=track.getPointAtLength(len);
        return {
          fraction:len/document.querySelector('.route-guide').getTotalLength(),
          error: Math.hypot(end.x-walker.cx.baseVal.value,end.y-walker.cy.baseVal.value),
          visible:dot.x>frame.x && dot.y>frame.y && dot.right<frame.right && dot.bottom<frame.bottom,
        };
      });
      assert.equal(state.visible, !(stacked && fraction === 1), JSON.stringify(state));
      assert.ok(state.error<.1,JSON.stringify(state));
      if(fraction===1 || fraction===0) assert.ok(Math.abs(state.fraction-fraction)<.01, JSON.stringify(state));
      else assert.ok(state.fraction>0 && state.fraction<1);
    }
    await page.locator('.story').evaluate(el=>el.scrollTop=el.scrollHeight);
    const recaps = page.locator(stacked ? '.closing-recaps' : '.map-recaps');
    await recaps.locator('button').first().waitFor({timeout:3000});
    assert.equal(await recaps.locator('button').count(),2);
    assert.equal(await page.locator('[data-route-beat="archive"] .walk-photo').count(),0);
    if (stacked) {
      await page.waitForFunction(() => document.querySelector('.cartography').getBoundingClientRect().height < 1);
      assert.ok(Math.abs((await page.locator('.story').boundingBox()).height - height) < 1);
      assert.ok((await page.locator('[data-route-beat="archive"] h2').boundingBox()).y >= 0);
    }
    await page.waitForFunction(() => {
      const button = document.querySelector('.start button').getBoundingClientRect();
      const slot = document.querySelector('.closing-cta-slot').getBoundingClientRect();
      return Math.abs(button.left-slot.left)<2 && Math.abs(button.top-slot.top)<2 &&
        Math.abs(button.width-slot.width)<2 && Math.abs(button.height-slot.height)<2;
    });
    await page.getByRole('button',{name:'Explore Dataset',exact:true}).waitFor();
    assert.ok((await startButton.boundingBox()).width > compact.width);
    assert.ok((await startButton.locator('.dataset-arrow').boundingBox()).width > compactArrow.width);
    assert.ok(await startButton.locator('.dataset-caption > span:nth-child(2)').evaluate(label => {
      const box = label.getBoundingClientRect();
      const button = label.closest('button').getBoundingClientRect();
      const clip = getComputedStyle(label).clipPath;
      return box.top > button.top && box.bottom < button.bottom &&
        box.left > button.left && box.right < button.right && clip.startsWith('inset(-');
    }), 'expanded label has room for descenders');
    await recaps.locator('img').evaluateAll(images=>Promise.all(images.map(img=>img.decode())));
    if(process.env.REEL_SNAP) await page.screenshot({path:'/tmp/end-'+width+'.jpg'});
    await recaps.locator('button').first().click();
    assert.match(await recaps.locator('iframe').getAttribute('src'),/youtube-nocookie.com\/embed/);
    await page.close();
  }
} finally {
  await browser.close();
  server.kill();
}
