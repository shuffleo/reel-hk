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
  validatePixelAnalysisArtifact,
  writeAnalysisLocale,
} from '../../site/assets/js/pixel-analysis.js';

const root = join(fileURLToPath(new URL('../..', import.meta.url)));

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
    assert.ok(card.titleZh.length > 0);
    assert.ok(card.findingZh.length > 0);
    assert.ok(card.meaningZh.length > 0);
  });
});

test('cardCopy switches EN and 繁中 without changing Plot version', () => {
  const card = {
    order: 1,
    title: 'The closed deck and the walk',
    titleZh: '封閉詞庫同街坊行走',
    finding: 'EN finding.',
    findingZh: '中文發現。',
    meaning: 'EN meaning.',
    meaningZh: '中文意義。',
  };
  assert.equal(PLOT_VERSION, '0.6.17');
  assert.deepEqual(cardCopy(card, 'en'), {
    title: '1. The closed deck and the walk',
    caption: 'EN finding. EN meaning.',
  });
  assert.deepEqual(cardCopy(card, 'zh'), {
    title: '1. 封閉詞庫同街坊行走',
    caption: '中文發現。 中文意義。',
  });
  assert.equal(normalizeAnalysisLocale('zh'), 'zh');
  assert.equal(normalizeAnalysisLocale('nope'), 'en');
  const fake = {
    store: {},
    getItem(key) { return this.store[key] ?? null; },
    setItem(key, value) { this.store[key] = value; },
  };
  writeAnalysisLocale('zh', fake);
  assert.equal(fake.getItem('ui.analysisLocale'), 'zh');
  assert.equal(readAnalysisLocale(fake), 'zh');
});
