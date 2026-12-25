import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";

const server = spawn(process.env.PYTHON || "python3", ["-m", "http.server", "4359", "-b", "127.0.0.1", "-d", "dist"], { stdio: "ignore" });
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH,
  args: ["--enable-unsafe-swiftshader"],
});
const base = "http://127.0.0.1:4359/";
const webmPath = "site/assets/experiments/clips/gai0001.webm";
const webm = await readFile(webmPath);
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 920 } });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error" && /WebGLProgram|shader/.test(message.text())) errors.push(message.text());
  });
  await page.addInitScript(() => {
    localStorage.setItem("reel.settings.v4", JSON.stringify({ floaters: true }));
    Object.defineProperty(window, "THREE", {
      configurable: true,
      set(namespace) {
        const Renderer = namespace.WebGLRenderer;
        namespace.WebGLRenderer = class extends Renderer {
          constructor(...args) {
            super(...args);
            const render = this.render.bind(this);
            this.render = (scene, camera) => {
              render(scene, camera);
              window.r7Frame = { scene, camera };
            };
          }
        };
        Object.defineProperty(window, "THREE", { value: namespace, configurable: true });
      },
    });
  });
  await page.route("https://*.r2.dev/**", async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 1450));
    await route.fulfill({
      body: webm, contentType: "video/webm",
      headers: { "access-control-allow-origin": "*" },
    });
  });
  await page.route("https://www.youtube-nocookie.com/**", (route) => route.fulfill({ body: "", contentType: "text/html" }));
  await page.addInitScript(() => { if (!localStorage.getItem('reel.language.preference')) localStorage.setItem('reel.language.preference', JSON.stringify('en')); });
  await page.goto(base);
  await page.locator('.opening').evaluate(el => el.closest('.story').scrollTop = el.offsetHeight);
  const start = page.locator(".start button");
  const progress = start.getByRole("progressbar");
  await progress.waitFor();
  await start.hover();
  const tip = page.getByRole("tooltip");
  await tip.waitFor();
  assert.match(await tip.innerText(), /\d+%/);
  await start.click();
  assert.equal(new URL(page.url()).hash, "");
  for (const width of [1440, 1160, 800, 390]) {
    await page.setViewportSize({ width, height: 920 });
    await page.evaluate(() => document.querySelector(".story").scrollTop = 0);
    await page.waitForFunction(() => {
      const holder = document.querySelector(".cartography").getBoundingClientRect();
      const map = document.querySelector(".plane").getBoundingClientRect();
      return Math.abs(holder.left + holder.width / 2 - (map.left + map.width / 2)) <= 2
        && map.left <= holder.left + 2 && map.right >= holder.right - 2
        && map.top <= holder.top + 2 && map.bottom >= holder.bottom - 2;
    });
  }
  await page.setViewportSize({ width: 1440, height: 920 });
  await progress.waitFor({ state: "detached" });
  assert.equal(await page.locator(".walk-photo img").count(), 10);
  await page.locator(".walk-photo img").first().scrollIntoViewIfNeeded();
  await page.waitForFunction(() => document.querySelector(".walk-photo img").naturalWidth > 0);
  await page.evaluate(() => document.querySelector(".story").scrollTop = 0);
  const floater = page.locator(".snapshot").first();
  assert.ok((await floater.boundingBox())?.width < 40);
  await page.locator(".story").focus();
  for (let i = 0; i < 6; i++) await page.keyboard.press("Tab");
  assert.ok(await floater.evaluate(node => node === document.activeElement));
  await page.waitForFunction(() => document.querySelector(".snapshot video")?.currentTime > .15);
  await page.waitForFunction(() => getComputedStyle(document.querySelector('.snapshot[data-preview="true"] img')).filter === "none");
  await page.getByRole("button", { name: "About", exact: true }).click();
  await page.locator(".recap button").first().click();
  await page.locator(".recap iframe").first().waitFor();
  assert.match(await page.locator(".recap iframe").first().getAttribute("src"), /youtube-nocookie/);
  await page.getByRole("button", { name: "Close panel" }).click();
  await page.locator('.opening').evaluate(el => el.closest('.story').scrollTop = el.offsetHeight);
  await start.click();
  await page.locator('canvas[data-nodes="200"]').waitFor();
  await page.getByRole("button", { name: "Filter", exact: true }).click();
  assert.equal(await page.getByRole("button", { name: "Reset all", exact: true }).count(), 0);
  const coordinate = (id) => page.evaluate((key) => window.r7Frame.scene.children.find((o) =>
    o.userData.kind === "video" && o.userData.id === key)?.position.toArray(), id);
  const human = await page.evaluate(() => window.r7Frame.scene.children.find((o) => o.userData.source === "Human").userData.id);
  const old = await coordinate(human);
  await page.evaluate(() => {
    const capture = () => {
      const departing = window.r7Frame.scene.children.find(node =>
        node.userData.reelRetiring && node.material.opacity < .999 && node.material.opacity > 0);
      if (departing) window.sawSmoothDeparture = true;
      else if (document.querySelector('#canvas-container')) requestAnimationFrame(capture);
    };
    requestAnimationFrame(capture);
  });
  await page.getByRole("button", { name: /^Human/ }).click();
  await page.locator('canvas[data-nodes="60"]').waitFor();
  await page.waitForFunction(() => window.sawSmoothDeparture, null, {timeout:5000});
  await page.waitForFunction((before) => window.r7Frame.scene.children.some((o) =>
    o.userData.id === before.id && o.position.distanceToSquared(o.position.clone().fromArray(before.xyz)) > 500),
  { id: human, xyz: old });
  await page.waitForFunction(() => !window.r7Frame.scene.children.some((o) => o.userData.reelRetiring));
  await page.getByRole("button", { name: "Reset all", exact: true }).click();
  await page.getByRole("button", { name: "Close panel" }).click();
  assert.equal(await page.locator(".stage-counter").count(), 0);

  await page.goto(base + "#/lab");
  await page.getByText("Model analysis is unavailable on this site").waitFor();
  await page.locator('input[type="file"]').setInputFiles([
    { name: "Sample sculpture.webm", mimeType: "video/webm", buffer: webm },
    { name: "Second angle.webm", mimeType: "video/webm", buffer: webm },
  ]);
  const rows = page.locator(".lab-files li");
  await rows.first().getByLabel("Labels (optional)").fill("Sculpture, Glass");
  await rows.last().getByLabel("Labels (optional)").fill("Sculpture, Stone");
  await rows.last().getByLabel("Source").selectOption("AI");
  await page.getByRole("button", { name: "Open in Réel explorer" }).click();
  await page.locator('canvas[data-nodes="2"]').waitFor();
  await page.getByRole("radio", { name: "Grid", exact: true }).click();
  await page.locator('canvas[data-layout="2d-grid"]').waitFor();
  await page.waitForTimeout(2950);
  const point = await page.evaluate(() => {
    const { scene, camera } = window.r7Frame;
    const object = scene.children.find((o) => o.userData.title === "Sample sculpture");
    const p = object.position.clone().project(camera);
    return { x: (p.x + 1) * innerWidth / 2, y: (1 - p.y) * innerHeight / 2 };
  });
  await page.mouse.move(point.x, point.y);
  await page.locator("#stage-readout").waitFor();
  await page.waitForFunction(() => window.r7Frame.scene.children.some(
    (o) => o.userData.title === "Sample sculpture" && o.material?.map?.isVideoTexture && o.material.map.image.currentTime > 0.15,
  ));
  await page.mouse.click(point.x, point.y);
  await page.locator('.detail[data-record-kind="video"][data-detail-present="true"]').waitFor();
  await page.locator(".record-flight").waitFor({ state: "detached" });
  const similarClip = page.locator('.detail[data-detail-present="true"] a.match').first();
  const clipLink = await similarClip.getAttribute("href");
  await similarClip.click();
  const clipGhost = page.locator('.record-flight[data-transfer="related"]');
  await clipGhost.waitFor();
  const firstFrame = await clipGhost.boundingBox();
  await page.waitForFunction((start) => {
    const traveler = document.querySelector('.record-flight[data-transfer="related"]');
    if (!traveler) return false;
    const r = traveler.getBoundingClientRect();
    return r.width > start.width * 1.1 && Math.abs(r.x - start.x) > 12
      && getComputedStyle(traveler).opacity === "1";
  }, firstFrame);
  await clipGhost.waitFor({ state: "detached" });
  assert.equal(new URL(page.url()).hash, clipLink);
  await page.getByRole("link", { name: /Sculpture/, exact: true }).first().click();
  const ghost = page.locator('.record-flight[data-transfer="related"]');
  await ghost.waitFor();
  assert.equal(await ghost.locator(".glyph").count(), 9);
  await ghost.waitFor({ state: "detached" });
  const labelDetail = page.locator('.detail[data-record-kind="label"][data-detail-present="true"]');
  await labelDetail.waitFor();
  const relatedLabel = labelDetail.locator("a.match").first();
  const labelLink = await relatedLabel.getAttribute("href");
  await page.evaluate(() => {
    window.r7RelatedLabelFlight = false;
    const observer = new MutationObserver((records) => {
      for (const { addedNodes } of records) {
        for (const node of addedNodes) {
          if (node.matches?.('.record-flight[data-transfer="related"]')
              && node.querySelector(".word filter")) {
            window.r7RelatedLabelFlight = true;
            observer.disconnect();
          }
        }
      }
    });
    observer.observe(document.body, { childList: true });
  });
  await relatedLabel.click();
  await page.waitForFunction(() => window.r7RelatedLabelFlight);
  await ghost.waitFor({ state: "detached" });
  assert.equal(new URL(page.url()).hash, labelLink);
  await page.getByRole("button", { name: "Close detail" }).click();
  await page.getByRole("button", { name: "Return to the Réel archive" }).click();
  await page.locator('canvas[data-nodes="200"]').waitFor();
  assert.deepEqual(errors, []);
  console.log("Map centering, loading progress, recap player, animated filter compaction, local files, hover playback, and shared-element detail transfer passed");
} finally {
  await browser.close();
  server.kill();
}
