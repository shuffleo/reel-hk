import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('../..', import.meta.url)));
const html = readFileSync(join(root, 'site/index.html'), 'utf8');

test('topbar uses two rows and keeps focus audio beside layout actions', () => {
  const topbarStart = html.indexOf('<div class="view-controls"');
  const topbarEnd = html.indexOf('<!-- Filter Controls -->');
  const topbar = html.slice(topbarStart, topbarEnd);

  assert.ok(topbar.includes('id="view-controls-toggle"'));
  assert.ok(topbar.includes('id="control-row-space"') || topbar.includes('control-row-space'));
  assert.ok(topbar.includes('control-row-layout'));
  assert.ok(topbar.includes('id="focus-unmute-button"'));
  assert.ok(topbar.indexOf('id="focus-unmute-button"') > topbar.indexOf('control-row-layout'));
  assert.ok(topbar.includes('data-icon="orbit"'));
  assert.ok(topbar.includes('data-icon="fit"'));
  assert.ok(topbar.includes('data-icon="volume-mute"'));
  assert.equal(html.lastIndexOf('id="focus-unmute-button"') < html.indexOf('<!-- JS Libraries'), true);
});

test('navigation controls use icon placeholders with accessible labels', () => {
  const navigationStart = html.indexOf('id="navigation-controls"');
  const navigationEnd = html.indexOf('<!-- WebGL canvas', navigationStart);
  const navigation = html.slice(navigationStart, navigationEnd);

  ['zoom-out', 'zoom-in', 'arrow-up', 'arrow-left', 'arrow-down', 'arrow-right', 'fit']
    .forEach((icon) => assert.ok(navigation.includes(`data-icon="${icon}"`)));
  ['Zoom out', 'Zoom in', 'Pan up', 'Pan left', 'Pan down', 'Pan right']
    .forEach((label) => assert.ok(navigation.includes(`aria-label="${label}"`)));
});
