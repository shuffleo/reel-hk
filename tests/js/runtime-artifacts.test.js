import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const site = new URL('../../site/', import.meta.url);
const manifest = JSON.parse(readFileSync(new URL('assets/data/index-manifest.json', site), 'utf8'));

test('checked-out runtime artifacts match the manifest byte for byte', () => {
  for (const { path, sha256 } of [
    ...Object.values(manifest.artifacts),
    ...Object.values(manifest.projections),
  ]) {
    const bytes = readFileSync(new URL(path, site));
    assert.equal(createHash('sha256').update(bytes).digest('hex'), sha256, path);
  }
});
