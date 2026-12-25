import assert from 'node:assert/strict';
import { chromium } from 'playwright';
import { MOTION } from '../site/assets/js/visualization-utils.js';

const root = process.argv[2] ?? 'http://127.0.0.1:4173/';
const browser = await chromium.launch({
  executablePath: process.env.CHROMIUM_PATH || undefined,
  args: ['--enable-unsafe-swiftshader'],
});

async function observe({ width, height }, mobile = false) {
  const page = await browser.newPage({
    viewport: { width, height },
    isMobile: mobile,
    hasTouch: mobile,
    reducedMotion: mobile ? 'reduce' : 'no-preference',
  });
  page.setDefaultTimeout(25000);
  await page.route('**/*.webm', route => route.abort());
  await page.addInitScript(() => {
    Object.defineProperty(window, 'THREE', {
      configurable: true,
      set(value) {
        Object.defineProperty(window, 'THREE', { value, writable: true });
        const Renderer = value.WebGLRenderer;
        value.WebGLRenderer = class extends Renderer {
          constructor(...args) {
            super(...args);
            const render = this.render.bind(this);
            this.render = (scene, camera) => {
              render(scene, camera);
              if (this.getRenderTarget()) return;
              const { layout, space } = this.domElement.dataset;
              const projectTiles = () => scene.children
                .filter(mesh => mesh.visible && mesh.userData.kind === 'video')
                .map(mesh => {
                  const { width, height } = mesh.geometry.parameters;
                  const corners = [-1, 1].flatMap(x => [-1, 1].map(y =>
                    new value.Vector3(x * width / 2, y * height / 2, 0)
                      .applyMatrix4(mesh.matrixWorld)
                      .project(camera),
                  ));
                  return {
                    id: mesh.userData.id,
                    row: mesh.position.y,
                    z: mesh.position.z,
                    left: Math.min(...corners.map(p => (p.x + 1) * innerWidth / 2)),
                    right: Math.max(...corners.map(p => (p.x + 1) * innerWidth / 2)),
                    top: Math.min(...corners.map(p => (1 - p.y) * innerHeight / 2)),
                    bottom: Math.max(...corners.map(p => (1 - p.y) * innerHeight / 2)),
                    aspect: mesh.userData.thumbnailTexture?.image?.width /
                      mesh.userData.thumbnailTexture?.image?.height,
                    scale: mesh.scale.y / mesh.userData.baseScale.y,
                  };
                });
              window.sceneProbe = { layout, space, scene, camera, projectTiles, width: innerWidth };
              if (layout && !window.firstSceneFrame) window.firstSceneFrame = { layout, space, tiles: projectTiles() };
            };
          }
        };
      },
    });
  });
  return page;
}

const button = (page, name) => page.getByRole('button', { name, exact: true });

async function verifyHover(page, space, layout) {
  await page.waitForFunction(({ space, layout }) =>
    window.sceneProbe?.space === space && window.sceneProbe.layout === layout, { space, layout });
  if (layout !== '3d') await page.waitForTimeout(MOTION.layoutMs);
  const point = await page.evaluate(() => window.sceneProbe.projectTiles().map(tile => ({
    x: (tile.left + tile.right) / 2,
    y: (tile.top + tile.bottom) / 2,
  })).find(({ x, y }) => x > innerWidth * .25 && x < innerWidth * .75 &&
    y > innerHeight * .25 && y < innerHeight * .75 &&
    document.elementFromPoint(x, y)?.matches('canvas[data-layout]'),
  ));
  assert.ok(point, `${space} ${layout} has a central tile to hover`);
  await page.mouse.move(point.x, point.y);
  await page.waitForFunction(() => window.sceneProbe.scene.children.some(mesh =>
    mesh.userData.kind === 'video' && mesh.userData.hoverBounce &&
    !mesh.userData.hoverBounce.isActive() && Math.abs(mesh.scale.y / mesh.userData.baseScale.y - 2.5) < 1e-4,
  ), null, { timeout: 5000 });
  console.log(`${space} ${layout}: animated hover settles at 250%`);
  await page.mouse.move(2, 2);
}

async function checkSimilarityDensity(page, space) {
  const measure = () => page.evaluate(() => {
    const probe = window.sceneProbe;
    const xs = probe.scene.children.filter(node => node.visible && node.userData.kind === 'video')
      .map(node => node.position.x);
    const heights = probe.projectTiles().map(tile => tile.bottom - tile.top).sort((a, b) => a - b);
    return { span: Math.max(...xs) - Math.min(...xs), height: heights[Math.floor(heights.length / 2)] };
  });
  const wide = await measure();
  for (const width of [700, 390]) {
    await page.setViewportSize({ width, height: 850 });
    await page.waitForFunction(({ width, span }) => {
      const { scene, width: renderedWidth } = window.sceneProbe;
      const xs = scene.children.filter(node => node.visible && node.userData.kind === 'video')
        .map(node => node.position.x);
      return renderedWidth === width && Math.max(...xs) - Math.min(...xs) > span;
    }, { width, span: wide.span });
    const narrow = await measure();
    assert.ok(narrow.height < wide.height, `${space} thumbnails leave room in the narrower fitted scatter`);
    if (width === 390) {
      assert.ok(narrow.span > wide.span * 1.25);
      console.log(`${space} Similarity: ${wide.height.toFixed(1)}px desktop vs ${narrow.height.toFixed(1)}px phone`);
    }
  }
  await page.setViewportSize({ width: 1366, height: 850 });
}

try {
  const desktop = await observe({ width: 1366, height: 850 });
  await desktop.addInitScript(() => { if (!localStorage.getItem('reel.language.preference')) localStorage.setItem('reel.language.preference', JSON.stringify('en')); });
  await desktop.goto(root);
  await desktop.locator('.story').evaluate(el => { el.scrollTop = el.scrollHeight; });
  await desktop.getByRole('button', { name: /^(Dataset|Explore Dataset|Start explore)$/i }).last().click();
  await desktop.waitForFunction(() => window.firstSceneFrame?.tiles.length === 200);
  const firstFrame = await desktop.evaluate(() => window.firstSceneFrame);
  const heights = firstFrame.tiles.map(tile => tile.bottom - tile.top).sort((a, b) => a - b);
  assert.equal(firstFrame.space, 'video');
  assert.equal(firstFrame.layout, '3d');
  assert.ok(new Set(firstFrame.tiles.map(tile => tile.z)).size > 150, 'first paint already has globe positions');
  assert.ok(firstFrame.tiles.every(tile => Math.abs(tile.scale - 1) < 1e-4), 'first paint uses settled base scale');
  assert.ok(heights[100] > 35 && heights[100] < 47, `median first-frame tile height: ${heights[100]}`);
  console.log(`Fresh globe: ${heights[100].toFixed(1)}px median first-frame tile height`);
  await desktop.locator('.cover').waitFor({ state: 'detached' });
  await button(desktop, 'Pause orbit').click();
  await verifyHover(desktop, 'video', '3d');
  await desktop.getByRole('radio', { name: 'Grid', exact: true }).click();
  await desktop.waitForFunction(() => window.sceneProbe?.layout === '2d-grid' &&
    window.sceneProbe.scene.children.filter(mesh => mesh.userData.kind === 'video')
      .every(mesh => Math.abs(mesh.position.z) < 1e-6));
  await verifyHover(desktop, 'video', '2d-grid');
  await desktop.getByRole('radio', { name: 'Similarity', exact: true }).click();
  await verifyHover(desktop, 'video', '2d-scatter');
  await checkSimilarityDensity(desktop, 'video');
  await button(desktop, 'Content type').click();
  await button(desktop, 'Colour data').click();
  await verifyHover(desktop, 'video-pixel', '2d-scatter');
  await checkSimilarityDensity(desktop, 'video-pixel');
  await desktop.getByRole('radio', { name: 'Grid', exact: true }).click();
  await verifyHover(desktop, 'video-pixel', '2d-grid');
  await desktop.getByRole('radio', { name: 'Globe', exact: true }).click();
  await desktop.waitForFunction(() => window.sceneProbe?.layout === '3d' &&
    window.sceneProbe.camera.userData.approach?.zoom >= 1.299);
  await verifyHover(desktop, 'video-pixel', '3d');
  await desktop.close();

  const mobile = await observe({ width: 390, height: 844 }, true);
  await mobile.addInitScript(() => { if (!localStorage.getItem('reel.language.preference')) localStorage.setItem('reel.language.preference', JSON.stringify('en')); });
  await mobile.goto(new URL('#/explore', root).href);
  await mobile.locator('canvas[data-nodes="200"]').waitFor();
  const globeHeights = [];
  for (const width of [900, 600, 390]) {
    await mobile.setViewportSize({ width, height: 844 });
    await mobile.waitForFunction(width => window.sceneProbe?.width === width &&
      window.sceneProbe.layout === '3d', width);
    globeHeights.push(await mobile.evaluate(() => {
      const heights = window.sceneProbe.projectTiles().map(tile => tile.bottom - tile.top).sort((a, b) => a - b);
      return heights[Math.floor(heights.length / 2)];
    }));
  }
  assert.ok(globeHeights[1] < globeHeights[0] && globeHeights[2] < globeHeights[1],
    `Globe thumbnail footprint decreases smoothly: ${globeHeights.join(', ')}`);
  await mobile.getByRole('radio', { name: 'Grid', exact: true }).click();
  for (const space of ['video', 'video-pixel']) {
    if (space === 'video-pixel') {
      await button(mobile, 'Content type').click();
      await button(mobile, 'Colour data').click();
    }
    let previousColumns = Infinity;
    let widestColumns;
    for (const width of [1440, 1024, 600, 480, 390, 320]) {
      await mobile.setViewportSize({ width, height: 844 });
      await mobile.waitForFunction(({ width, space }) => {
        const probe = window.sceneProbe;
        return probe?.space === space && probe.layout === '2d-grid' && probe.width === width &&
          probe.scene.children.filter(mesh => mesh.visible && mesh.userData.kind === 'video')
            .every(mesh => mesh.userData.textureReady);
      }, { width, space });
      const tiles = await mobile.evaluate(() => window.sceneProbe.projectTiles());
      assert.equal(tiles.length, 200);
      const rows = new Map();
      for (const tile of tiles) {
        rows.set(tile.row, (rows.get(tile.row) ?? 0) + 1);
        assert.ok(Math.abs((tile.right - tile.left) / (tile.bottom - tile.top) - tile.aspect) < 1e-5,
          `${tile.id} retains its image aspect`);
      }
      const columns = Math.max(...rows.values());
      widestColumns ??= columns;
      if (width === 600) assert.ok(columns < widestColumns, `${space} must reflow before phone width`);
      const span = Math.max(...tiles.map(tile => tile.right)) - Math.min(...tiles.map(tile => tile.left));
      const overlaps = tiles.flatMap((tile, index) => tiles.slice(index + 1).filter(other =>
        Math.min(tile.right, other.right) - Math.max(tile.left, other.left) > 0.1 &&
        Math.min(tile.bottom, other.bottom) - Math.max(tile.top, other.top) > 0.1,
      )).length;
      console.log(`${space}, ${width}px: ${columns} columns, ${(span / width).toFixed(2)} span, ${overlaps} overlaps`);
      assert.equal(overlaps, 0, `${space} grid has no intersecting settled thumbnails at ${width}px`);
      assert.ok(span / width > .6, `${space} grid uses the available width at ${width}px`);
      assert.ok(columns >= 10 && columns <= previousColumns, `${space} columns reduce progressively`);
      previousColumns = columns;
    }
    assert.ok(previousColumns < widestColumns, `${space} must actually drop columns when narrowed`);
  }
  await button(mobile, 'Content type').click();
  await button(mobile, 'Labels').click();
  const labelColumns = [];
  for (const [width, height] of [[1440, 900], [820, 1180], [390, 844], [320, 844]]) {
    await mobile.setViewportSize({ width, height });
    await mobile.waitForFunction(width => {
      const probe = window.sceneProbe;
      return probe?.width === width && probe.space === 'label' && probe.layout === '2d-grid';
    }, width);
    labelColumns.push(await mobile.evaluate(() => {
      const rows = new Map();
      const labels = window.sceneProbe.scene.children.filter(node => node.visible && node.userData.kind === 'label');
      for (const node of labels) {
        const row = node.position.y.toFixed(5);
        rows.set(row, (rows.get(row) ?? 0) + 1);
      }
      return Math.max(...rows.values());
    }));
  }
  assert.ok(labelColumns.every((count, i) => count > 1 && (!i || count <= labelColumns[i - 1])));
  assert.ok(labelColumns.at(-1) < labelColumns[0], `Labels must reflow: ${labelColumns.join(', ')}`);
} finally {
  await browser.close();
}
