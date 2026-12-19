import test from 'node:test';
import assert from 'node:assert/strict';

import {
  VIDEO_PREFETCH_CONCURRENCY,
  VIDEO_PREFETCH_REQUEST,
  WELCOME_JSON_STEPS,
  prefetchUrls,
  welcomeLoadTotal,
  welcomePercent,
} from '../../site/assets/js/welcome-load.js';

test('welcome progress counts manifest, placeholders, and each thumbnail', () => {
  assert.equal(WELCOME_JSON_STEPS, 2);
  assert.equal(welcomeLoadTotal(200), 202);
  assert.equal(welcomeLoadTotal(0), 2);
  assert.equal(welcomePercent(0, 202), 0);
  assert.equal(welcomePercent(101, 202), 50);
  assert.equal(welcomePercent(202, 202), 100);
  assert.equal(welcomePercent(5, 0), 100);
});

test('video prefetch uses a small fetch pool and never caches a full GET', () => {
  assert.equal(VIDEO_PREFETCH_CONCURRENCY, 4);
  assert.equal(VIDEO_PREFETCH_REQUEST.cache, 'no-store');
  assert.equal(VIDEO_PREFETCH_REQUEST.headers.Range, 'bytes=0-1');
  const seen = [];
  let inFlight = 0;
  let maxInFlight = 0;
  const fetchImpl = async (url, init = {}) => {
    assert.equal(init.cache, 'no-store');
    assert.equal(init.headers.Range, 'bytes=0-1');
    inFlight += 1;
    maxInFlight = Math.max(maxInFlight, inFlight);
    seen.push(url);
    await Promise.resolve();
    inFlight -= 1;
    return { ok: true };
  };
  return prefetchUrls(
    ['a.webm', 'b.webm', 'c.webm', 'd.webm', 'e.webm'],
    { fetchImpl, concurrency: 2 },
  ).then(() => {
    assert.deepEqual(seen.sort(), ['a.webm', 'b.webm', 'c.webm', 'd.webm', 'e.webm'].sort());
    assert.ok(maxInFlight <= 2);
  });
});
