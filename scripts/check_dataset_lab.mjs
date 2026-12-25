import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";

// Start the real service first. This test uses two valid archives as custom
// uploads and intentionally turns off RAM++ and DINO to isolate model selection.
const origin = process.env.REEL_LAB_URL ?? "http://127.0.0.1:4356";
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ["--enable-unsafe-swiftshader", "--no-sandbox"],
});
try {
  const page = await browser.newPage({
    viewport: { width: 1350, height: 860 },
    acceptDownloads: true,
  });
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.addInitScript(() => { if (!localStorage.getItem('reel.language.preference')) localStorage.setItem('reel.language.preference', JSON.stringify('en')); });
  await page.goto(origin + "/#/lab");
  const ram = page.getByRole("checkbox", { name: /^RAM/ });
  const dino = page.getByRole("checkbox", { name: /^Grounding DINO/ });
  const places = page.getByRole("checkbox", { name: /^Places365/ });
  await places.waitFor();
  if (await ram.isChecked()) await ram.uncheck();
  if (await dino.isChecked()) await dino.uncheck();
  await places.check();
  await page.getByLabel("Frames sampled per video").selectOption("1");
  await page.getByLabel("Choose files or drop them here").setInputFiles([
    {
      name: "Street still.jpg",
      mimeType: "image/jpeg",
      buffer: await readFile(
        "site/assets/images/thumbnails/participants/pev0001.jpg",
      ),
    },
    {
      name: "Sculpture clip.webm",
      mimeType: "video/webm",
      buffer: await readFile("site/assets/experiments/clips/gai0001.webm"),
    },
  ]);
  await page.getByRole("button", { name: "Analyze dataset" }).click();
  await page
    .getByRole("heading", { name: "Analysis report" })
    .waitFor({ timeout: 150000 });
  const download = page.waitForEvent("download");
  await page.getByRole("button", { name: "JSON" }).click();
  const result = JSON.parse(
    await readFile(await (await download).path(), "utf8"),
  );
  assert.deepEqual(result.settings.models, ["places"]);
  assert.deepEqual(
    result.files.map(({ name }) => name),
    ["Street still.jpg", "Sculpture clip.webm"],
  );
  assert(
    result.files.every(
      (file) =>
        file.scenes.length &&
        file.frames.length === 1 &&
        !file.frames[0].ram.tags.length,
    ),
  );
  const csv = page.waitForEvent("download");
  await page.getByRole("button", { name: "CSV" }).click();
  assert.match(
    await readFile(await (await csv).path(), "utf8"),
    /Street still.jpg/,
  );
  if (process.env.REEL_ALL_MODELS) {
    await ram.check();
    await dino.check();
    await page.getByRole("button", { name: "Run the two-file sample" }).click();
    await page
      .getByRole("heading", { name: "Analysis report" })
      .waitFor({ timeout: 240000 });
    const exporting = page.waitForEvent("download");
    await page.getByRole("button", { name: "JSON" }).click();
    const all = JSON.parse(
      await readFile(await (await exporting).path(), "utf8"),
    );
    assert.equal(all.files.length, 2);
    assert(
      all.files.every(
        (file) =>
          file.tags.length && file.scenes.length && file.detectedObjects.length,
      ),
    );
    console.log(
      "Chromium one-click sample ran RAM++, Grounding DINO and Places365",
    );
  }
  assert.deepEqual(errors, []);
  console.log(
    "Chromium custom image/video upload, selected-model inference, reports and CSV/JSON downloads passed",
  );
} finally {
  await browser.close();
}
