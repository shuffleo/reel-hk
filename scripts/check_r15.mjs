import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { setTimeout as wait } from "node:timers/promises";

const server = spawn("python3", ["-m", "http.server", "4405", "-b", "127.0.0.1", "-d", "dist-sites/client"], { stdio: "ignore" });
const browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH, args: ["--enable-unsafe-swiftshader"] });
const origin = "http://127.0.0.1:4405/";
const errors = [];
async function setup(page) {
  page.on("pageerror", error => errors.push(error.message));
  page.setDefaultTimeout(16000);
  await page.route("**/*.webm", route => route.fulfill({
    path: "site/assets/experiments/clips/gai0001.webm", contentType: "video/webm",
  }));
  await page.addInitScript(() => {
    localStorage.setItem("reel.settings.v4", JSON.stringify({ showBeamsView: true }));
    Object.defineProperty(window, "THREE", {
      configurable: true,
      set(value) {
        Object.defineProperty(window, "THREE", { value, writable: true });
        const Controls = value.OrbitControls;
        value.OrbitControls = class extends Controls {
          constructor(...args) {
            super(...args);
            window.stageControls = this;
          }
        };
        const Renderer = value.WebGLRenderer;
        value.WebGLRenderer = class extends Renderer {
          constructor(...args) {
            super(...args);
            const render = this.render.bind(this);
            this.render = (scene, camera) => {
              if (!this.getRenderTarget()) window.stageProbe = { scene, camera };
              render(scene, camera);
            };
          }
        };
      },
    });
  });
}
const button = (page, name) => page.getByRole("button", { name, exact: true });

try {
  const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 }, reducedMotion: "reduce" });
  await setup(desktop);
  await desktop.addInitScript(() => { if (!localStorage.getItem('reel.language.preference')) localStorage.setItem('reel.language.preference', JSON.stringify('en')); });
  await desktop.goto(origin + "#/explore");
  await desktop.locator('canvas[data-nodes="200"]').waitFor();
  assert.equal(await desktop.title(), "Réel 香港 油麻地");
  await desktop.locator(".stage-controls").getByRole("button", { name: "Start orbit", exact: true }).click();
  await button(desktop, "Pause orbit").click();
  assert.match(await desktop.locator(".view-picker > .morph-glass").evaluate(el => getComputedStyle(el).backgroundImage), /radial-gradient/);
  await button(desktop, "Browse archive").click();
  const filmstrip = desktop.locator(".browse-filmstrip");
  assert.ok(await filmstrip.evaluate(el => el.scrollWidth > el.clientWidth));
  await desktop.getByRole("searchbox").fill("gai0078");
  assert.equal(await filmstrip.locator("a").count(), 1);
  await filmstrip.locator("a").click();
  const sentence = desktop.locator("h2.label-sentence");
  await sentence.getByText("The quintessential Yau Ma Tei", { exact: true }).waitFor();
  assert.ok(await sentence.locator("a .word").count());
  assert.equal(await sentence.evaluate(el => {
    const label = el.querySelector("a .word");
    return getComputedStyle(label).fontSize === getComputedStyle(el).fontSize;
  }), true);
  const metric = desktop.locator(".record-distribution button[data-metric-term]").first();
  const alignment = await metric.evaluate(el => el.getBoundingClientRect().left - el.parentElement.getBoundingClientRect().left);
  assert.ok(Math.abs(alignment) < 1, "Tooltip metric starts at the same left edge as other stats");
  await button(desktop, "Close detail").click();
  await button(desktop, "Close archive strip").click();
  await button(desktop, "Content type").click();
  await button(desktop, "Colour data").click();
  await desktop.getByRole("radio", { name: "XY axis", exact: true }).click();
  await desktop.locator('canvas[data-layout="xy-axis"]').waitFor();
  await button(desktop, "Close panel").click();
  const points = await desktop.evaluate(() => {
    const { scene, camera } = window.stageProbe;
    return scene.children.filter(o => o.userData.kind === "video" && o.visible).map(o => {
      const p = o.position.clone().project(camera);
      return { id: o.userData.id, x: (p.x + 1) * innerWidth / 2, y: (1 - p.y) * innerHeight / 2 };
    }).filter(p => p.x > 180 && p.x < innerWidth - 180 && p.y > 150 && p.y < innerHeight - 210);
  });
  assert.ok(points.length);
  const {x, y} = points[Math.floor(points.length / 2)];
  await desktop.mouse.move(x,y);
  const readout = desktop.locator("#stage-readout");
  await readout.waitFor();
  assert.deepEqual(await readout.locator("dt").allTextContents(), ["Category", "Source"]);
  await desktop.waitForFunction(() => window.stageProbe.scene.children.some(mesh =>
    mesh.userData.id === document.querySelector("#stage-readout").dataset.nodeId &&
    Math.abs(mesh.scale.x / mesh.userData.baseScale.x - 2.5) < .01));

  // Offset the target through the same gesture hooks used by a right-drag.
  // The active bounds should stop extreme pans, then pull in the overshoot.
  for (const [type, layout, sceneLayout] of [
    ["Colour data", "XY axis", "xy-axis"], ["Colour data", "Grid", "2d-grid"],
    ["Video embeddings", "Globe", "3d"], ["Video embeddings", "Similarity", "2d-scatter"],
    ["Labels", "BEAMS", "video"],
  ]) {
    await button(desktop, "Content type").click();
    await button(desktop, type).click();
    const view = desktop.getByRole("radio", { name: layout, exact: true });
    await view.click();
    if (layout === "BEAMS") await desktop.locator('canvas[data-piles]').waitFor();
    else await desktop.locator(`canvas[data-layout="${sceneLayout}"]`).waitFor();
    if (await button(desktop, "Close panel").count()) await button(desktop, "Close panel").click();
    const measure = () => desktop.evaluate(() => window.stageControls.target.x);
    await desktop.evaluate(() => {
      const controls = window.stageControls;
      controls.dispatchEvent({type:"start"});
      controls.target.x += 1e6;
      controls.object.position.x += 1e6;
    });
    await wait(150);
    const elastic = await measure();
    assert.ok(elastic < 1e5, type + " " + layout);
    await desktop.evaluate(() => window.stageControls.dispatchEvent({type:"end"}));
    await wait(150);
    assert.ok(await measure() < elastic, type + " " + layout);
  }
  await desktop.close();

  const mobile = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, reducedMotion: "reduce" });
  await setup(mobile);
  await mobile.addInitScript(() => { if (!localStorage.getItem('reel.language.preference')) localStorage.setItem('reel.language.preference', JSON.stringify('en')); });
  await mobile.goto(origin + "#/explore");
  await mobile.locator('canvas[data-nodes="200"]').waitFor();
  const orbit = await mobile.locator(".stage-controls").getByRole("button", { name: "Start orbit", exact: true }).boundingBox();
  assert.ok(844 - orbit.y - orbit.height <= 18);
  assert.equal(await mobile.locator(".stage-controls button").count(), 1);
  await button(mobile, "More").click();
  await button(mobile, "繁體中文").waitFor();
  await button(mobile, "About").click();
  const scroll = mobile.locator('[data-lenso-slot="sheet-body"]');
  await scroll.waitFor();
  const start = await scroll.boundingBox();
  const client = await mobile.context().newCDPSession(mobile);
  const x0 = Math.floor(start.x + start.width * .5);
  const y0 = Math.floor(start.y + start.height * .82);
  await client.send("Input.dispatchTouchEvent", { type:"touchStart", touchPoints:[{x:x0,y:y0}] });
  for(let i=1;i<=14;i++){
    await client.send("Input.dispatchTouchEvent", { type:"touchMove", touchPoints:[{x:x0,y:y0-i*12}] });
    await wait(14);
  }
  await client.send("Input.dispatchTouchEvent", {type:"touchEnd",touchPoints:[]});
  assert.ok(await scroll.evaluate(el => el.scrollTop > 30), "Touch swipe scrolls long sheet content");
  const close = mobile.locator('[data-lenso-slot="sheet-close"]');
  const header = await mobile.locator('[data-lenso-slot="sheet-header"]').boundingBox();
  const closeBox = await close.boundingBox();
  assert.ok(closeBox.x > header.x + header.width / 2);
  assert.ok(Math.abs(closeBox.y + closeBox.height / 2 - (header.y + header.height / 2)) <= 2);
  await close.click();
  await mobile.setViewportSize({ width: 320, height: 740 });
  const view = await mobile.locator(".edge.header").boundingBox();
  const tools = await mobile.locator(".edge.tool-anchor").boundingBox();
  assert.ok(view.x + view.width <= tools.x, "Header tools fit at 320px");
  await mobile.goto(origin + "#/video/record--gai0078");
  await mobile.locator(".detail").waitFor();
  await button(mobile, "More").click();
  await button(mobile, "繁體中文").waitFor();
  assert.equal(await mobile.locator(".bottom.controls button").count(), 0);
  assert.deepEqual(errors, []);
  console.log("Search strip, compact HUD, XY zoom, bounded pan, aligned FABs, and touch sheet passed");
} finally {
  await browser.close();
  server.kill();
}
