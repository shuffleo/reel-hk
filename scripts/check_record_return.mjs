import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { spawn } from "node:child_process";
import { chromium } from "playwright";

const server = spawn(
  "python3",
  ["-m", "http.server", "4329", "-b", "127.0.0.1", "-d", "dist"],
  { stdio: "ignore" },
);
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (
      message.type() === "error" &&
      /WebGLProgram|shader/.test(message.text())
    )
      errors.push(message.text());
  });
  await page.addInitScript(() => {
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
              if (!this.getRenderTarget()) window.sceneFrame = { scene, camera };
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
  const media = await readFile("site/assets/experiments/clips/gai0001.webm");
  await page.route("https://*.r2.dev/**", (route) =>
    route.fulfill({
          body: media,
          contentType: "video/webm",
          headers: { "access-control-allow-origin": "*" },
        }),
  );

  const button = (name) => page.getByRole("button", { name, exact: true });
  const radio = (name) => page.getByRole("radio", { name, exact: true });
  await page.addInitScript(() => { if (!localStorage.getItem('reel.language.preference')) localStorage.setItem('reel.language.preference', JSON.stringify('en')); });
  await page.goto("http://127.0.0.1:4329/#/explore");
  await page.locator('canvas[data-nodes="200"]').waitFor();
  await radio("Grid").click();
  await page.locator('canvas[data-layout="2d-grid"]').waitFor();

  async function target({ kind, id: preferred }) {
    await page.waitForFunction(
      ({ kind, preferred }) =>
        window.sceneFrame?.scene.children.some(
          (node) =>
            node.userData.kind === kind &&
            (!preferred || node.userData.id === preferred) &&
            node.visible,
        ),
      { kind, preferred },
    );
    // Wait for the layout tween to finish before recording the source point.
    await page.waitForTimeout(2950);
    return page.evaluate(
      ({ kind, preferred }) => {
        const { scene, camera } = window.sceneFrame;
        const points = scene.children
          .filter(
            (node) =>
              node.userData.kind === kind &&
              (!preferred || node.userData.id === preferred) &&
              node.visible,
          )
          .map((node) => {
            const p = node.position.clone().project(camera);
            return {
              id: node.userData.id,
              x: ((p.x + 1) * innerWidth) / 2,
              y: ((1 - p.y) * innerHeight) / 2,
            };
          });
        return points.find(
          (p) =>
            p.x > innerWidth * 0.15 &&
            p.x < innerWidth * 0.85 &&
            p.y > innerHeight * 0.18 &&
            p.y < innerHeight * 0.8,
        );
      },
      { kind, preferred },
    );
  }

  for (const kind of ["video", "label"]) {
    if (kind === "label") {
      await button("Content type").click();
      await button("Labels").click();
      await page.locator('canvas[data-space="label"]').waitFor();
    }
    const point = await target({
      kind,
    });
    assert.ok(point, "Visible stage source for " + kind);
    await page.mouse.click(point.x, point.y);
    await page.locator('.detail[data-record-id="' + point.id + '"]').waitFor();
    await page.locator(".record-flight").waitFor({ state: "detached" });
    if (kind === "video") {
      await page.waitForFunction(
        () =>
          document.querySelector("video[data-record-hero]")?.currentTime > 0.1,
      );
    }
    const result = page.evaluate(
      ({ id, x, y }) =>
        new Promise((resolve) => {
          const watcher = new MutationObserver(() => {
            const ghost = document.querySelector(
              '.record-flight[data-direction="return"]',
            );
            if (!ghost) return;
            watcher.disconnect();
            const rect = ghost.getBoundingClientRect();
            const home = {
              x:
                parseFloat(ghost.style.left) +
                parseFloat(ghost.style.width) / 2,
              y:
                parseFloat(ghost.style.top) +
                parseFloat(ghost.style.height) / 2,
              width: parseFloat(ghost.style.width),
            };
            const item = window.sceneFrame.scene.children.find(
              (node) => node.userData.id === id,
            );
            const hidden = item.material.visible === false;
            requestAnimationFrame(() => {
              const after = ghost.getBoundingClientRect();
              resolve({
                distance: Math.hypot(home.x - x, home.y - y),
                shrank: rect.width > home.width * 1.2,
                moving: after.width < rect.width || after.left !== rect.left,
                opaque: getComputedStyle(ghost).opacity === "1",
                frame: ghost.tagName,
                hidden,
              });
            });
          });
          watcher.observe(document.body, { childList: true, subtree: true });
        }),
      point,
    );
    if (kind === "video") await button("Close detail").click();
    else await page.goBack();
    await page.waitForURL("**/#/explore");
    const observed = await result;
    assert.ok(observed.distance < 12, JSON.stringify(observed));
    assert.ok(
      observed.shrank && observed.moving && observed.opaque && observed.hidden,
      JSON.stringify(observed),
    );
    if (kind === "video") assert.equal(observed.frame, "CANVAS");
    await page.locator(".record-flight").waitFor({ state: "detached" });
    assert.equal(
      await page.evaluate(
        (id) =>
          window.sceneFrame.scene.children.find(
            (node) => node.userData.id === id,
          )?.material.visible,
        point.id,
      ),
      true,
    );
  }

  assert.deepEqual(errors, []);
  console.log(
    "Video close button and label browser Back return the opaque hero to its original stage record",
  );
} finally {
  await browser.close();
  server.kill();
}
