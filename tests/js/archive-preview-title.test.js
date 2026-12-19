import test from 'node:test';
import assert from 'node:assert/strict';
import { archivePreviewTitle } from '../../site/assets/js/archive-labels.js';

test('archive preview titles use distinct editorial tags and Chinese punctuation', () => {
  assert.equal(archivePreviewTitle({
    id: 'pev0004',
    title: 'pev0004',
    labels: ['信互助網路', '互助網路', ' 空間 ', '街坊'],
  }), '最油麻地的互助網路、空間、街坊。');
});

test('preview titles support curated collections and untagged archive entries', () => {
  assert.equal(archivePreviewTitle({id: 'gai0001', title: 'gai0001', label: '雕塑'}), '最油麻地的雕塑。');
  assert.equal(archivePreviewTitle({id: 'pev0004', title: 'pev0004'}), '');
  assert.equal(archivePreviewTitle({id: 'study1', title: 'Street study', labels: ['shop']}, true), 'Street study');
});
