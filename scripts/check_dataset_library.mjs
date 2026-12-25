import assert from "node:assert/strict";
import { execFile, spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:net";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { promisify } from "node:util";
import { chromium } from "playwright";

const execute = promisify(execFile);
const python = process.env.REEL_TEST_PYTHON || "python3";
const token = "integration-only-dataset-owner-token";
const env = { ...process.env, REEL_OWNER_TOKEN: token };
const root = await mkdtemp(join(tmpdir(), "reel-test-"));
const probe = createServer();
await new Promise(resolve => probe.listen(0, "127.0.0.1", resolve));
const { port } = probe.address();
await new Promise(resolve => probe.close(resolve));
const origin = "http://127.0.0.1:" + port;
const endpoint = origin + "/api/lab";
let child;
let browser;

async function start() {
  child = spawn(python, ["tests/fixtures/dataset_lab_server.py", root, port], {
    env, stdio: ["ignore", "ignore", "inherit"],
  });
  for (let attempt = 0; attempt < 120 && child.exitCode === null; attempt++) {
    if ((await fetch(endpoint).catch(() => null))?.ok) return;
    await delay(250);
  }
  throw new Error("Dataset Lab test server did not start");
}

async function stop() {
  if (child && child.exitCode === null) {
    child.kill();
    await once(child, "exit");
  }
}

try {
  await start();
  const output = join(root, "exports");
  await execute(python, ["scripts/reel_lab.py", "analyze", join(root, "media"), "--server", origin,
    "--models", "places", "--frames", "1", "--save-as", "Private draft", "--out", output], { env });
  const report = JSON.parse(await readFile(join(output, "report.json"), "utf8"));
  const inputs = JSON.parse(await readFile(join(output, "inputs.json"), "utf8"));
  assert.equal(report.files.length, 2);
  for (const file of report.files) {
    assert.equal(file.scenes[0].text, "street");
    assert.equal(file.frames.length, 1);
  }
  assert.match(await readFile(join(output, "report.csv"), "utf8"), /02-private-clip.webm/);
  assert.match(JSON.stringify(inputs), /01-private-still.jpg/);
  await stop();
  await start();
  assert.equal((await fetch(endpoint + "/datasets")).status, 401);
  const files = await (await fetch(endpoint + "/datasets", { headers: { Authorization: "Bearer " + token } })).json();
  assert.equal(files.length, 1);
  const saved = await (await fetch(endpoint + "/datasets/" + files[0].id, {
    headers: { Authorization: "Bearer " + token },
  })).json();
  assert.deepEqual(saved.report, report);

  browser = await chromium.launch({
    executablePath: process.env.CHROMIUM_PATH || undefined,
    args: ["--enable-unsafe-swiftshader", "--no-sandbox"],
  });
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors = [];
  page.on("pageerror", error => errors.push(error.message));
  await page.addInitScript(() => { if (!localStorage.getItem('reel.language.preference')) localStorage.setItem('reel.language.preference', JSON.stringify('en')); });
  await page.goto(origin + "/#/lab");
  await page.getByLabel("Server owner token").fill(token);
  await page.getByRole("button", { name: "Unlock workspace" }).click();
  await page.getByRole("button", { name: "Reopen", exact: true }).click();
  await page.getByRole("heading", { name: "Analysis report" }).waitFor();
  await page.getByRole("button", { name: "Open in Réel explorer" }).click();
  await page.locator('canvas[data-nodes="2"]').first().waitFor({ state: "attached" });

  await page.goto(origin + "/#/lab");
  if (await page.getByRole("button", { name: "Reopen", exact: true }).count() === 0) {
    await page.getByLabel("Server owner token").fill(token);
    await page.getByRole("button", { name: "Unlock workspace" }).click();
  }
  await page.getByRole("button", { name: "Prepare publication" }).click();
  await page.getByLabel("Public title", { exact: true }).fill("Public example");
  await page.getByRole("checkbox", { name: "01-private-still.jpg" }).check();
  await page.getByRole("checkbox", { name: "02-private-clip.webm" }).check();
  await page.getByLabel("Display title").first().fill("Street still");
  await page.getByLabel("Display title").last().fill("Street motion");
  await page.getByLabel("Public labels (comma-separated)").first().fill("街道, street");
  page.once("dialog", dialog => dialog.accept());
  await page.getByRole("button", { name: "Publish selected items" }).click();
  const link = page.getByRole("link", { name: "Public example", exact: true });
  await link.waitFor({ timeout: 45000 });
  const share = await link.getAttribute("href");
  const publicPath = endpoint + "/publications/" + share.split("/").at(-1);
  const manifest = await (await fetch(publicPath)).json();
  assert.deepEqual(manifest.items.map(item => item.title), ["Street still", "Street motion"]);
  assert.doesNotMatch(JSON.stringify(manifest), /01-private|02-private|report|Private draft/);
  const inspect = join(root, "public.webm");
  const publishedClip = await fetch(publicPath + "/media/1/video");
  assert.equal(publishedClip.status, 200);
  await writeFile(inspect, Buffer.from(await publishedClip.arrayBuffer()));
  const { stdout } = await execute("ffprobe", ["-v", "error", "-show_entries", "stream=codec_type:format_tags",
    "-of", "json", inspect]);
  const probeResult = JSON.parse(stdout);
  assert.deepEqual(probeResult.streams.map(stream => stream.codec_type), ["video"]);
  assert.doesNotMatch(stdout, /Private title/);
  const thumb = join(root, "public.jpg");
  const publishedThumbnail = await fetch(publicPath + "/media/0/thumbnail");
  assert.equal(publishedThumbnail.status, 200);
  await writeFile(thumb, Buffer.from(await publishedThumbnail.arrayBuffer()));
  await execute(python, ["-c", "from PIL import Image; import sys; assert not Image.open(sys.argv[1]).getexif()", thumb]);

  const guest = await browser.newPage({ viewport: { width: 390, height: 844 } });
  guest.on("pageerror", error => errors.push(error.message));
  await guest.addInitScript(() => { if (!localStorage.getItem('reel.language.preference')) localStorage.setItem('reel.language.preference', JSON.stringify('en')); });
  await guest.goto(origin + "/" + share);
  await guest.locator('canvas[data-nodes="2"]').first().waitFor({ state: "attached" });
  await guest.reload();
  await guest.locator('canvas[data-nodes="2"]').first().waitFor({ state: "attached" });
  const videoId = "pub-" + manifest.id + "v1";
  await guest.goto(origin + "/" + share + "/video/Street-motion--" + videoId);
  await guest.locator("video[data-record-hero]").waitFor();
  await guest.getByRole("button", { name: "Close detail", exact: true }).first().click();
  assert.equal(new URL(guest.url()).hash, share);
  page.once("dialog", dialog => dialog.accept());
  await page.getByRole("button", { name: "Unpublish", exact: true }).click();
  await link.waitFor({ state: "detached" });
  assert.equal((await fetch(publicPath)).status, 404);
  assert.deepEqual(errors, []);
  console.log("Folder CLI, persistent reports, owner workspace, media sanitization, public explorer, and unpublish passed.");
} finally {
  await browser?.close();
  await stop();
  await rm(root, { recursive: true, force: true });
}
