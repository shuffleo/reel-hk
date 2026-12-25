import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium } from "playwright";
import { waitForTestServer } from "./wait-for-test-server.mjs";

const base = "http://127.0.0.1:4357/";
const server = spawn(
  process.env.PYTHON || "python3",
  ["-m", "http.server", "4357", "-b", "127.0.0.1", "-d", "dist"],
  { stdio: "ignore" },
);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  await waitForTestServer(base, server);
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
    reducedMotion: "no-preference",
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    localStorage.setItem("reel.settings.v4", JSON.stringify({ showBeamsView: true }));
    Object.defineProperty(window, "THREE", {
      configurable: true,
      set(namespace) {
        const Renderer = namespace.WebGLRenderer;
        namespace.WebGLRenderer = class extends Renderer {
          constructor(...args) {
            super(...args);
            const render = this.render.bind(this);
            this.render = (scene, camera) => {
              window.workshopScene = { scene, camera };
              return render(scene, camera);
            };
          }
        };
        Object.defineProperty(window, "THREE", {
          value: namespace,
          configurable: true,
        });
      },
    });
  });
  await page.addInitScript(() => { if (!localStorage.getItem('reel.language.preference')) localStorage.setItem('reel.language.preference', JSON.stringify('en')); });
  await page.goto(base);
  const story = page.locator(".story");
  assert.equal(await story.locator("[data-route-beat]").count(), 11);
  assert.equal(await page.locator(".map-label").count(), 9);
  const before = await page
    .locator(".track")
    .evaluate((node) => node.getTotalLength());
  await story.evaluate((node) => {
    node.scrollTop = node.scrollHeight;
  });
  await page.waitForFunction(
    (previous) =>
      document.querySelector(".track").getTotalLength() >
      previous + document.querySelector(".route-guide").getTotalLength() * 0.75,
    before,
  );
  await story.evaluate((node) => {
    node.scrollTop = 0;
  });
  await page.getByRole("button", { name: "About", exact: true }).click();
  const about = page.locator(".archive-about");
  await about.getByRole("heading", { name: "Workshop recordings" }).waitFor();
  assert.equal(await about.locator(".archive-taxonomy").count(), 0);
  const questions = about.locator(".archive-faq").getByRole("button");
  assert.equal(await questions.count(), 3);
  await questions.first().click();
  assert.equal(await questions.first().getAttribute("aria-expanded"), "true");
  assert.equal(await questions.nth(1).getAttribute("aria-expanded"), "false");
  await about.getByRole("heading", { name: "Further reading and viewing" }).waitFor();
  await page.getByRole("button", { name: "Close panel" }).click();

  await page.goto(base + "#/explore");
  await page.locator('canvas[data-nodes="200"]').waitFor();
  await page.getByRole("button", {name:"Content type",exact:true}).click();
  await page.getByRole("button", {name:"Labels",exact:true}).click();
  await page.getByRole("radio", { name: "BEAMS", exact: true }).click();
  const canvas = page.locator("canvas[data-piles]");
  await canvas.waitFor();
  await page.waitForTimeout(500);
  const pile = await page.evaluate(() => {
    const { scene, camera } = window.workshopScene;
    return scene.children
      .filter((o) => o.userData.folderBack?.visible)
      .map((o) => {
        const p = o.position.clone().project(camera);
        return {
          id: o.userData.id,
          x: ((p.x + 1) * innerWidth) / 2,
          y: ((1 - p.y) * innerHeight) / 2,
        };
      })
      .find(
        (p) =>
          p.x > 200 &&
          p.x < innerWidth - 200 &&
          p.y > 220 &&
          p.y < innerHeight - 210,
      );
  });
  assert.ok(pile, "Visible category-coloured folder");
  const cards = () =>
    page.evaluate(
      (id) =>
        window.workshopScene.scene.children
          .filter((o) => o.userData.pile === id && o.visible)
          .map((o) => ({
            y: o.position.y,
            x: o.position.x,
            rotation: o.userData.pileRotation,
          })),
      pile.id,
    );
  const rest = await cards();
  await page.mouse.move(pile.x, pile.y);
  await page.waitForFunction(
    (id) => document.querySelector("#stage-readout")?.dataset.nodeId === id,
    pile.id,
  );
  await page.waitForTimeout(420);
  const lifted = await cards();
  assert.ok(
    lifted.some((card, i) => i < rest.length && card.y > rest[i].y + 1),
    "Hover lifts prints",
  );
  if (process.env.REEL_SHOT)
    await page.screenshot({ path: "/tmp/reel-folder5.jpg" });
  await page.mouse.click(pile.x, pile.y);
  await page.locator('canvas[data-expanded-pile="' + pile.id + '"]').waitFor();
  await page.waitForTimeout(780);
  const opened = await cards();
  assert(
    opened.length > 0 &&
      opened.every((card) => Math.abs(card.rotation) < 0.001),
  );
  assert.ok(
    await page.evaluate(
      (id) =>
        window.workshopScene.scene.children.find(
          (o) => o.userData.id === id && o.userData.folderBack,
        ).userData.folderBack.material.opacity < .05,
      pile.id,
    ),
  );
  assert.deepEqual(errors, []);
  console.log(
    "Workshop itinerary, About panel, folder hover and staggered grid passed",
  );
  await page.close();
  const mobile = await browser.newPage({
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
    hasTouch: true,
    isMobile: true,
  });
  await mobile.addInitScript(() => { if (!localStorage.getItem('reel.language.preference')) localStorage.setItem('reel.language.preference', JSON.stringify('en')); });
  await mobile.goto(base);
  await mobile.getByRole("button", { name: "About", exact: true }).click();
  await mobile.getByRole("heading", { name: "Workshop recordings" }).waitFor();
  await mobile.getByRole("button", { name: "Close panel" }).click();
  assert.equal(await mobile.locator(".map-label").count(), 9);
  assert.equal(
    await mobile
      .locator(".start")
      .evaluate((node) => node.getBoundingClientRect().right <= innerWidth),
    true,
  );
  console.log("Phone landing, route markers and About sheet passed");
} finally {
  await browser.close();
  server.kill();
}
