import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFile, mkdir } from "node:fs/promises";
import { chromium } from "playwright";
import { waitForTestServer } from "./wait-for-test-server.mjs";

const server = spawn(process.env.PYTHON || "python3", ["-m", "http.server", "4368", "-b", "127.0.0.1", "-d", "dist"], {stdio:"ignore"});
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH, args:["--enable-unsafe-swiftshader"]});
const media = await readFile("site/assets/experiments/clips/gai0001.webm");
const origin = "http://127.0.0.1:4368/";
try {
  await waitForTestServer(origin, server);
  if (process.env.REEL_RECORD) await mkdir(process.env.REEL_RECORD, {recursive:true});
  const page = await browser.newPage({
    viewport:{width:1440,height:900},
    ...(process.env.REEL_RECORD ? {recordVideo:{dir:process.env.REEL_RECORD,size:{width:960,height:600}}} : {}),
  });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  page.on("console", message => {
    if (message.type()==="error" && /WebGLProgram|shader/.test(message.text())) errors.push(message.text());
  });
  await page.addInitScript(() => {
    localStorage.setItem("reel.settings.v4", JSON.stringify({ showBeamsView: true }));
    Object.defineProperty(window,"THREE",{configurable:true,set(three) {
      const Native = three.WebGLRenderer;
      three.WebGLRenderer = class extends Native {
        constructor(...args) {
          super(...args);
          const render = this.render.bind(this);
          this.render = (scene,camera) => {
            if (!this.getRenderTarget()) window.beamTest = {scene,camera};
            return render(scene,camera);
          };
        }
      };
      Object.defineProperty(window,"THREE",{value:three});
    }});
  });
  await page.route("https://*.r2.dev/**", route => route.fulfill({
    body:media, contentType:"video/webm", headers:{"access-control-allow-origin":"*"},
  }));
  const button = (name) => page.getByRole("button",{name,exact:true});
  const radio = (name) => page.getByRole("radio",{name,exact:true});
  await page.addInitScript(() => { if (!localStorage.getItem('reel.language.preference')) localStorage.setItem('reel.language.preference', JSON.stringify('en')); });
  await page.goto(origin + "?devmode=true#/explore");
  await page.locator('canvas[data-nodes="200"]').waitFor();
  await page.waitForFunction(() => window.beamTest?.scene.children.some(node=>node.userData.kind==="video"));
  await page.waitForFunction(() => {
    const travel = window.beamTest.camera.userData.approach;
    return travel && travel.zoom >= 1.295 && Math.abs(travel.initial / travel.distance - 1.3) < .012;
  });
  console.log("Initial fit settles into the 30% camera approach");

  const header = await page.locator(".edge.header").boundingBox();
  assert.ok(Math.abs(header.x + header.width / 2 - 720) < 1.2);
  const initial = await page.evaluate(() => {
    const nodes = window.beamTest.scene.children;
    const human = nodes.find(node=>node.userData.source==="Human");
    const ai = nodes.find(node=>node.userData.source==="AI");
    return {human:human.uuid, ai:ai.uuid, aiPosition:ai.position.toArray()};
  });
  await button("Filter").click();
  const human = button("Human");
  assert.equal(await human.getAttribute("data-lenso-slot"),"glass-button");
  assert.ok(await human.evaluate(node => {
    const bounds=node.getBoundingClientRect();
    return [...node.querySelectorAll('svg, span, small')]
      .every(child=>{
        const box=child.getBoundingClientRect();
        return box.top>=bounds.top && box.bottom<=bounds.bottom &&
          box.left>=bounds.left && box.right<=bounds.right;
      });
  }), "Source icon and count sit inside the glass button");
  const departure = page.evaluate(({human, ai, aiPosition}) => new Promise(resolve => {
    const canvas = document.querySelector("#canvas-container canvas");
    const observer = new MutationObserver(() => {
      if (canvas.dataset.nodes !== "60") return;
      observer.disconnect();
      const scene = window.beamTest.scene;
      const stayed = scene.children.find(node => node.uuid === human);
      const leaving = scene.children.find(node => node.uuid === ai);
      resolve(Boolean(stayed && leaving?.userData.reelRetiring &&
        leaving.position.toArray().every((point, i) => point === aiPosition[i])));
    });
    observer.observe(canvas, {attributes:true, attributeFilter:["data-nodes"]});
  }), initial);
  await human.click();
  await page.locator('canvas[data-nodes="60"]').waitFor();
  assert.equal(await departure, true, "Original node remains and outgoing clip retains its coordinates");
  assert.notEqual(await human.evaluate(node=>getComputedStyle(node).boxShadow),"none");
  // Reverse the filter, exercising reclamation while retirement is already running.
  await human.click();
  await page.locator('canvas[data-nodes="200"]').waitFor();
  await button("Close panel").click();
  console.log("Filter retains original nodes and departures do not fly away");

  await radio("Grid").click();
  await page.locator('canvas[data-layout="2d-grid"]').waitFor();
  await page.waitForTimeout(2950);
  const target = kind => page.evaluate(kind => {
    const {scene,camera}=window.beamTest;
    return scene.children.filter(node=>node.userData.kind===kind && node.visible)
      .map(node=>{
        const p=node.position.clone().project(camera);
        return {id:node.userData.id,x:(p.x+1)*innerWidth/2,y:(1-p.y)*innerHeight/2};
      }).find(point=>point.x>230&&point.x<innerWidth-260&&point.y>230&&point.y<innerHeight-230);
  },kind);
  for(const kind of ["video","label"]){
    if(kind==="label"){
      await button("Content type").click();
      await button("Labels").click();
      await page.locator('canvas[data-space="label"]').waitFor();
      await page.waitForTimeout(2950);
    }
    const point=await target(kind);
    assert.ok(point);
    await page.mouse.move(point.x,point.y);
    await page.waitForFunction(() => {
      const scene=window.beamTest.scene;
      const hasRibbon=scene.children.some(group=>group.children.some(line=>{
        const uniforms=line.material?.uniforms;
        return uniforms?.fromInk && uniforms?.toInk && !uniforms.first.value.equals(uniforms.last.value);
      }));
      return hasRibbon && scene.children.some(node => {
        const opacity=node.material?.opacity;
        const goal=node.userData.hoverOpacityTarget;
        return goal<.95 && opacity>goal+.015 && opacity<.99;
      });
    }, null, {polling:"raf", timeout:5000});
    await page.evaluate(kind => {
      window.flightEvidence = null;
      const observe = new MutationObserver(() => {
        const ghost = document.querySelector('.record-flight[data-direction="enter"]');
        if (!ghost) return;
        const shot = kind==="label" ? ghost.querySelector("canvas.scenic-glyph") : ghost;
        if (!shot || shot.tagName!=="CANVAS") return;
        const visiblePixels = shot.width > 5 && shot.getContext("2d")
          .getImageData(0,0,shot.width,shot.height).data.some((alpha,i)=>i%4===3&&alpha>20);
        window.flightEvidence = { visiblePixels, z: getComputedStyle(ghost).zIndex };
        observe.disconnect();
      });
      observe.observe(document.body, {subtree:true, childList:true});
    }, kind);
    await page.mouse.click(point.x,point.y);
    const article=page.locator(`.detail[data-record-kind="${kind}"]`);
    await article.waitFor();
    await page.waitForFunction(() => window.flightEvidence, null, {timeout:8000});
    assert.deepEqual(await page.evaluate(()=>window.flightEvidence),{visiblePixels:true,z:"1000"},kind);
    await page.locator('.record-flight[data-direction="enter"]').waitFor({state:"detached"});
    if(kind==="label") {
      const glyph=article.locator(".hero .glyph").first();
      await article.locator(".hero .word").hover();
      const pose=await glyph.evaluate(node=>node.style.transform);
      await page.waitForFunction(previous=>document.querySelector(".hero .glyph").style.transform!==previous,pose);
      assert.equal(await article.locator(".record-stats").count(),0);
      await article.locator(".strip .preview").first().hover();
      assert.equal(await article.locator(".strip").evaluate(node=>getComputedStyle(node).overflow),"visible");
    }
    if(kind==="video") {
      await article.locator(".record-stats .record-distribution").first().waitFor();
      const video=article.locator(".hero video");
      const before=await video.boundingBox();
      const scroll=await article.locator(".facts").evaluate(node=>{node.scrollTop=node.scrollHeight;return node.scrollTop});
      assert.ok(scroll>0);
      assert.deepEqual(await video.boundingBox(),before);
      assert.ok(Math.abs(before.y+before.height/2-450)<2);
      await page.waitForFunction(()=>document.querySelector('video[data-record-hero]')?.currentTime>.1);
    }
    const returning=page.locator('.record-flight[data-direction="return"]');
    await page.evaluate(() => {
      window.returnEvidence = null;
      const observer = new MutationObserver(records => {
        for (const record of records) for (const node of record.addedNodes) {
          if (!node.matches?.('.record-flight[data-direction="return"]')) continue;
          window.returnEvidence = { scenicGlyph: Boolean(node.querySelector("canvas.scenic-glyph")) };
          observer.disconnect();
          return;
        }
      });
      observer.observe(document.body, { childList: true });
    });
    await button("Close detail").click();
    const evidence = await (await page.waitForFunction(() => window.returnEvidence)).jsonValue();
    if (kind==="label") assert.equal(evidence.scenicGlyph,true);
    await returning.waitFor({state:"detached"});
  }
  console.log("Video frame and real GPU glyph travel above the backdrop, in both directions");

  await radio("BEAMS").click();
  await page.locator('canvas[data-piles]').waitFor();
  await button("Tune").click();
  const style = page.locator("select").filter({has:page.locator('option').filter({hasText:"Mind map"})}).first();
  await style.selectOption({label:"Mind map"});
  const atlas=page.locator('[data-beams-theme="atlas"]');
  await atlas.waitFor();
  assert.equal(await atlas.locator(".beams-node").count(),5);
  await button("Tune").click();
  await page.getByRole("button",{name:"Seen together",exact:true}).click();
  assert.equal(await page.getByRole("button",{name:"Seen together",exact:true}).getAttribute("aria-pressed"),"true");
  await button("Tune").click();
  await style.selectOption({label:"Loose piles"});
  await button("Tune").click();
  const board=page.locator('[data-beams-theme="loose"]');
  await board.waitFor();
  const handle=board.getByRole("button",{name:/Move/}).first();
  const pile=board.locator(".beams-film-pile").first();
  const start=await pile.boundingBox();
  await handle.press("ArrowRight");
  await page.waitForFunction(x=>document.querySelector(".beams-film-pile").getBoundingClientRect().left>=x+16,start.x);
  const newPosition=await pile.boundingBox();
  assert.ok(newPosition.x>start.x+16);
  await button("Tune").click();
  await style.selectOption({label:"Filmstrip index"});
  await button("Tune").click();
  const index=page.locator('[data-beams-theme="index"]');
  await index.waitFor();
  await index.getByRole("navigation").getByRole("button",{name:"S",exact:true}).click();
  await page.waitForFunction(()=>document.querySelector(".beams-alternative").scrollTop>1000);
  assert.equal(await index.getByRole("navigation").getByRole("button",{name:"S",exact:true}).getAttribute("aria-pressed"),"true");
  assert.deepEqual(errors,[]);
  console.log("Mind map, draggable piles and filmstrip index can all be selected in Tweakpane");
  await page.close();
} finally {
  await browser.close();
  server.kill();
}
