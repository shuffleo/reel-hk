import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  PLOT_VERSION,
  cardCopy,
  normalizeAnalysisLocale,
  readAnalysisLocale,
  writeAnalysisLocale,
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
  valid.cards.forEach((card, index) => {
    assert.equal(typeof card.titleZh, 'string', `card ${index + 1} titleZh`);
    assert.equal(typeof card.findingZh, 'string', `card ${index + 1} findingZh`);
    assert.equal(typeof card.meaningZh, 'string', `card ${index + 1} meaningZh`);
    assert.ok(card.titleZh.length > 0);
    assert.ok(card.findingZh.length > 0);
    assert.ok(card.meaningZh.length > 0);
  });
});

test('analysis card copy switches EN and 繁中 without changing chart fields', () => {
  const card = {
    order: 1,
    title: 'The closed deck and the walk',
    titleZh: '封閉詞庫同街坊行走',
    finding: 'English finding.',
    findingZh: '中文發現。',
    meaning: 'English meaning.',
    meaningZh: '中文意思。',
    chart: 'source-counts',
  };
  assert.equal(normalizeAnalysisLocale('zh'), 'zh');
  assert.equal(normalizeAnalysisLocale('cn'), 'en');
  assert.deepEqual(cardCopy(card, 'en'), {
    title: '1. The closed deck and the walk',
    caption: 'English finding. English meaning.',
  });
  assert.deepEqual(cardCopy(card, 'zh'), {
    title: '1. 封閉詞庫同街坊行走',
    caption: '中文發現。 中文意思。',
  });
  assert.equal(card.chart, 'source-counts');
});

test('analysis locale pref persists EN and CN', () => {
  const storage = new Map();
  const fake = {
    getItem: (key) => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
  };
  assert.equal(readAnalysisLocale(fake), 'en');
  writeAnalysisLocale('zh', fake);
  assert.equal(fake.getItem('ui.analysisLocale'), 'zh');
  assert.equal(readAnalysisLocale(fake), 'zh');
  writeAnalysisLocale('en', fake);
  assert.equal(readAnalysisLocale(fake), 'en');
});
