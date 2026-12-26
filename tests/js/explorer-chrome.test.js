import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(fileURLToPath(new URL('../..', import.meta.url)));
const css = readFileSync(join(root, 'app/styles.css'), 'utf8');
const main = readFileSync(join(root, 'app/main.jsx'), 'utf8');
const touch = readFileSync(join(root, 'scripts/check_touch.mjs'), 'utf8');
const revision = readFileSync(join(root, 'scripts/check_revision.mjs'), 'utf8');
const archiveSearch = readFileSync(join(root, 'scripts/check_archive_search.mjs'), 'utf8');

test('desktop hover HUD sits in the bottom-left corner', () => {
  const hoverHudStart = css.indexOf('.hover-hud {');
  const hoverHudEnd = css.indexOf('.shell > .hover-hud');
  const hoverHud = css.slice(hoverHudStart, hoverHudEnd);
  assert.ok(hoverHudStart >= 0 && hoverHudEnd > hoverHudStart);
  assert.match(hoverHud, /justify-content:\s*flex-start;/);
  assert.doesNotMatch(hoverHud, /justify-content:\s*flex-end/);
  assert.match(main, /className="hover-hud"/);
  assert.match(revision, /Hover HUD sits in the bottom-left corner/);
  assert.match(revision, /Hover HUD does not cover the stage controls/);
  assert.match(archiveSearch, /Hover title and specs sit on the left/);
  assert.doesNotMatch(archiveSearch, /sit on the right/);
});

test('mobile view picker leaves a gap for the stage action', () => {
  assert.match(css, /--mobile-stage-fab:\s*54px;/);
  assert.match(
    css,
    /\.shell \.bottom\.left:has\(\.view-picker:not\(\.compact\)\)\s*\{[\s\S]*right:\s*calc\(var\(--edge\) \+ var\(--mobile-stage-row\) \+ 8px\)/,
  );
  assert.match(
    css,
    /\.shell \.bottom\.left \.view-picker:not\(\.compact\) \.view-content\s*\{[\s\S]*width:\s*100%;/,
  );
  assert.match(
    css,
    /#root \.view-content \[data-lenso-slot='segmented-control-item'\]\s*\{[\s\S]*flex:\s*1 1 0%\s*!important;/,
  );
  assert.match(
    css,
    /#root \.view-picker \[data-lenso-slot='segmented-control'\],\s*#root \.view-content \[role='radiogroup'\]\s*\{[\s\S]*width:\s*100%/,
  );
  assert.match(
    css,
    /\.view-content \[data-lenso-slot='segmented-control-item'\]\s*\{[\s\S]*min-inline-size:\s*0;/,
  );
  assert.match(touch, /radios\.every/);
  assert.match(touch, /繁體中文/);
});
