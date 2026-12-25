import assert from "node:assert/strict";
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { readFile } from "node:fs/promises";
import { pathToFileURL } from "node:url";
import { waitForTestServer } from "./wait-for-test-server.mjs";

const portable = process.argv[2];
const port = 4328;
const server = portable
  ? null
  : spawn(
      process.env.PYTHON || "python3",
      ["-m", "http.server", String(port), "-b", "127.0.0.1", "-d", "dist"],
      { stdio: "ignore" },
    );
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ["--enable-unsafe-swiftshader"],
});
const root = portable
  ? pathToFileURL(portable).href
  : "http://127.0.0.1:" + port + "/";
try {
  if (server) await waitForTestServer(root, server);
  for (const viewport of [
    { width: 1366, height: 850 },
    { width: 390, height: 844 },
  ]) {
    const desktop = viewport.width > 720;
    if (process.env.REEL_VIEWPORT && Number(process.env.REEL_VIEWPORT) !== viewport.width) continue;
    const page = await browser.newPage({
      viewport,
      hasTouch: !desktop,
      isMobile: !desktop,
      acceptDownloads: true,
      reducedMotion: desktop ? "no-preference" : "reduce",
    });
    page.setDefaultTimeout(25000);
    const errors = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (
        message.type() === "error" &&
        /shader|WebGLProgram/.test(message.text())
      )
        errors.push(message.text());
    });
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
                render(scene, camera);
                window.lastRender = { scene, camera };
              };
            }
          };
          Object.defineProperty(window, "THREE", {
            value: namespace,
            configurable: true,
          });
        },
      });
      localStorage.setItem(
        "reel.notes.v2",
        JSON.stringify([
          {
            id: "test-note",
            body: "Saved positioning",
            view: {
              type: "pixel",
              mode: "grid",
              source: null,
              terms: [],
              date: [0, 1],
              color: "",
              orbit: false,
            },
            camera: {
              position: { x: 0, y: 0, z: 920 },
              target: { x: 0, y: 0, z: 0 },
            },
          },
        ]),
      );
    });
    const media = await readFile("site/assets/experiments/clips/gai0001.webm");
    await page.route("https://*.r2.dev/**", (route) =>
      route.request().url().includes("gai0001")
        ? route.fulfill({
            body: media,
            contentType: "video/webm",
            headers: { "access-control-allow-origin": "*" },
          })
        : route.abort(),
    );
    const button = (name) => page.getByRole("button", { name, exact: true });
    const radio = (name) => page.getByRole("radio", { name, exact: true });
    await page.addInitScript(() => { if (!localStorage.getItem('reel.language.preference')) localStorage.setItem('reel.language.preference', JSON.stringify('en')); });
    await page.goto(root + "?devmode=true#/explore");
    await page.locator('canvas[data-nodes="200"]').waitFor();
    assert.equal(await button("Browse records").count(), 0);
    await button("Content type").click();
    await button("Colour data").click();
    await radio("XY axis").click();
    const axis = page.getByRole("combobox", { name: "X axis" });
    await axis.waitFor();
    assert.equal(
      await page.getByRole("slider", { name: "Start date" }).count(),
      0,
    );
    await axis.click();
    const brightness = page
      .getByRole("option", { name: /^Brightness Typical lightness/ })
      .or(page.getByRole("option", { name: "Brightness", exact: true }))
      .first();
    try {
      await brightness.click();
    } catch (error) {
      if (process.env.REEL_SNAP) {
        await page.screenshot({ path: "/tmp/r3-xy-error-" + viewport.width + ".jpg" });
        console.log(await brightness.evaluate((node) => {
          const result = [];
          for (; node; node = node.parentElement) {
            const css = getComputedStyle(node);
            result.push([node.tagName, node.dataset.lensoSlot, node.getBoundingClientRect().toJSON(), css.display, css.visibility, css.opacity, css.transform]);
          }
          return result;
        }));
      }
      throw error;
    }
    assert.match(await axis.innerText(), /Brightness/);
    const rankedAxis = await page.waitForFunction(() =>
      window.lastRender.scene.children
        .flatMap((item) => item.children)
        .map((item) => item.userData.screenAxis?.label)
        .filter(Boolean)
        .find((label) => /^Brightness.+ranked/.test(label)),
    );
    assert.match(await rankedAxis.jsonValue(), /Brightness.+ranked/);
    const chartLabels = await page.evaluate(() =>
      window.lastRender.scene.children
        .flatMap((item) => item.children)
        .map((item) => item.userData.screenAxis?.label)
        .filter(Boolean),
    );
    assert.equal(chartLabels.length, 12);
    assert.match(chartLabels[10], /Brightness.+ranked/);
    assert(chartLabels.slice(0, 10).every((label) => !label.includes("%")));
    assert(Number(chartLabels[8]) > Number(chartLabels[0]));
    if (process.env.REEL_SNAP)
      await page.screenshot({ path: "/tmp/r3-xy-" + viewport.width + ".jpg" });
    await button("Close panel").click();
    await page.locator('canvas[data-layout="xy-axis"]').waitFor();
    assert.equal(await axis.count(), 0);
    await button("Content type").click();
    await button("Colour data").click();
    await radio("Grid").click();
    await page.locator('canvas[data-layout="2d-grid"]').waitFor();
    if (desktop) {
      await button("Navigation").click();
      await page.waitForTimeout(650);
      const distance = () =>
        page.evaluate(() => window.lastRender.camera.position.z);
      const before = await distance();
      await button("Zoom in").click();
      await page.waitForFunction(
        (z) => Math.abs(window.lastRender.camera.position.z - z) > 10,
        before,
      );
      await button("Close navigation").click();
      await button("Tune").click();
      await button("Export settings").waitFor();
      const exporting = page.waitForEvent("download");
      await button("Export settings").click();
      const file = await exporting;
      const data = JSON.parse(await readFile(await file.path(), "utf8"));
      assert.equal(data.appearance.linkStyle, "slime");
      assert.equal(data.appearance.letterTempo, 0.76);
      assert.equal(data.appearance.letterVariety, 0.9);
      assert(data.views && data.axes && data.camera);
      await button("Reset settings").click();
      await page.getByText("Zoom limits by view", { exact: true }).click();
      const beams = page.locator(".tp-lblv").filter({ hasText: "Show BEAMS view" });
      assert.equal(await beams.getByRole("checkbox").isChecked(), false);
      await beams.locator(".tp-ckbv_l").click();
      await button("Tune").click();
    }
    await button("Content type").click();
    await button("Labels").click();
    await radio("BEAMS").click();
    await page.locator("canvas[data-piles]").waitFor();
    if (desktop) {
      const columns = await page.evaluate(() => {
        const labels = window.lastRender.scene.children.filter(
          (item) =>
            item.visible &&
            item.userData.kind === "label" &&
            item.userData.categoryCode === "E",
        );
        const top = Math.max(...labels.map((item) => item.position.y));
        return labels.filter((item) => Math.abs(item.position.y - top) < 0.1)
          .length;
      });
      assert.equal(columns, 4);
    } else {
      const group = page.getByRole("radiogroup", { name: "BEAMS groups" });
      await group.waitFor();
      const picker = await group.boundingBox();
      const headerTop = await page.evaluate(() => {
        const { scene, camera } = window.lastRender;
        let top = Infinity;
        scene.traverse((node) => {
          if (node.visible && node.userData.kind === "beams-header") {
            const world = node.position.clone();
            world.y += node.scale.y / 2;
            top = Math.min(
              top,
              ((1 - world.project(camera).y) * innerHeight) / 2,
            );
          }
        });
        return top;
      });
      assert(
        headerTop > picker.y + picker.height,
        "Mobile group picker must stay above BEAMS scene heading",
      );
    }
    await button(desktop ? "Language" : "More").click();
    await button("繁體中文").click();
    assert.equal(await page.locator("html").getAttribute("lang"), "zh-Hant");
    await radio("立體").click();
    await page.locator('canvas[data-space="label"]').waitFor();
    await page.waitForTimeout(250);
    if (desktop) {
      const point = await page.evaluate(() => {
        const { scene, camera } = window.lastRender;
        const label = scene.children.find(
          (obj) => obj.userData.kind === "label" && obj.visible,
        );
        const screen = label.position.clone().project(camera);
        return {
          x: ((screen.x + 1) * innerWidth) / 2,
          y: ((1 - screen.y) * innerHeight) / 2,
        };
      });
      await page.mouse.click(point.x, point.y);
      await page.locator(".record-flight").waitFor({ timeout: 4500 });
      await page.locator(".detail .glyph").first().waitFor();
    }
    await page.goto(root + "?devmode=true#/video/record--gai0001");
    await page.locator(".hero video").waitFor();
    assert.equal(await page.locator(".video-scopes").count(), 0);
    assert.equal(await page.locator(".wave").count(), 1);
    assert.equal(await page.locator("html").getAttribute("lang"), "zh-Hant");
    await page.waitForFunction(
      () => document.querySelector(".hero video")?.currentTime > 0.1,
    );
    assert.equal(await page.locator(".fatal").count(), 0);
    assert.deepEqual(errors, []);
    console.log(
      "Passed",
      viewport.width,
      "XY selection, persistent notes, locale, playback",
      desktop ? "and flight, tuning and zoom" : "",
    );
    await page.close();
  }
} finally {
  await browser.close();
  server?.kill();
}
