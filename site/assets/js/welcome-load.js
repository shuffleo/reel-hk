/**
 * Welcome stills-gate progress and best-effort video connection warmup.
 * Hover/focus keep a single `<video>` element. Prefetch must not cache a full
 * GET (that can poison range playback).
 */

export const WELCOME_JSON_STEPS = 2;
export const VIDEO_PREFETCH_CONCURRENCY = 4;
/** Warm TCP/TLS only. A full cached GET can poison `<video>` range playback. */
export const VIDEO_PREFETCH_REQUEST = Object.freeze({
  mode: 'cors',
  credentials: 'omit',
  cache: 'no-store',
  headers: Object.freeze({ Range: 'bytes=0-1' }),
});

export function welcomeLoadTotal(thumbnailCount) {
  const thumbs = Number.isFinite(thumbnailCount) && thumbnailCount > 0
    ? Math.floor(thumbnailCount)
    : 0;
  return WELCOME_JSON_STEPS + thumbs;
}

export function welcomePercent(loaded, total) {
  if (!Number.isFinite(total) || total <= 0) return 100;
  const safeLoaded = Math.min(total, Math.max(0, Number(loaded) || 0));
  return Math.round((safeLoaded / total) * 100);
}

export async function prefetchUrls(urls, {
  fetchImpl = globalThis.fetch,
  concurrency = VIDEO_PREFETCH_CONCURRENCY,
  signal,
} = {}) {
  if (typeof fetchImpl !== 'function') return;
  const queue = [...urls].filter((url) => typeof url === 'string' && url);
  const workerCount = Math.min(
    Math.max(1, Number(concurrency) || VIDEO_PREFETCH_CONCURRENCY),
    Math.max(1, queue.length),
  );
  const workers = Array.from({ length: workerCount }, async () => {
    while (queue.length) {
      if (signal?.aborted) return;
      const url = queue.shift();
      try {
        await fetchImpl(url, { ...VIDEO_PREFETCH_REQUEST, signal });
      } catch {
        // Cache warm-up is best-effort and must not block explore.
      }
    }
  });
  await Promise.all(workers);
}
