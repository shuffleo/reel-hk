import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  PLOT_VERSION,
  validatePixelAnalysisArtifact,
} from '../../site/assets/js/pixel-analysis.js';

const root = join(fileURLToPath(new URL('../..', import.meta.url)));
const css = readFileSync(join(root, 'site/assets/css/styles.css'), 'utf8');
const analysisSource = readFileSync(
  join(root, 'site/assets/js/pixel-analysis.js'),
  'utf8',
);

test('analysis Plot tips use a white box and #333 text without changing axis color', () => {
  assert.match(
    css,
    /\.analysis-chart svg g\[aria-label="tip"\] text\s*\{[^}]*fill:\s*#333333/,
  );
  assert.match(
    css,
    /\.analysis-chart svg g\[aria-label="tip"\](?:[^{]*\{[^}]*fill:\s*#ffffff|[\s\S]*?rect[\s\S]*?fill:\s*#ffffff)/,
  );
  assert.match(analysisSource, /ANALYSIS_TIP/);
  assert.match(analysisSource, /fill:\s*'#ffffff'/);
  assert.match(analysisSource, /stroke:\s*'#333333'/);
  assert.doesNotMatch(
    analysisSource,
    /style:\s*\{[^}]*color:\s*'#333/,
  );
  assert.match(analysisSource, /color:\s*'var\(--ui-fg\)'/);
  assert.equal([...analysisSource.matchAll(/tip:\s*true/g)].length, 0);
});

test('Pixel analysis artifact validates 12 narrative cards and 200 ID joins', () => {
  const artifact = JSON.parse(
    readFileSync(join(root, 'site/assets/data/pixel-analysis.v1.json'), 'utf8'),
  );
  const valid = validatePixelAnalysisArtifact(artifact);
  assert.equal(PLOT_VERSION, '0.6.17');
  assert.equal(valid.cards.length, 12);
  assert.equal(valid.points.length, 200);
  assert.equal(valid.nAI, 140);
  assert.equal(valid.nHuman, 60);
  assert.equal(valid.cards[0].id, 'closed-deck');
  assert.equal(valid.cards[11].id, 'three-spaces');
});
