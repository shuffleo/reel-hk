import keys from './clip-keys.js';

const archivedClips = new Set(keys);
const mediaOrigin = 'https://pub-a45ce3f33c7040d9b08abe06a8db39ef.r2.dev';
const prefix = '/reel-clips/';
const mediaHeaders = [
  'accept-ranges', 'content-length', 'content-range', 'etag', 'last-modified',
];

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (!pathname.startsWith(prefix)) return env.ASSETS.fetch(request);
    if (!['GET', 'HEAD'].includes(request.method)) {
      return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
    }
    const key = pathname.slice(prefix.length);
    if (!archivedClips.has(key)) return new Response(null, { status: 404 });

    const headers = new Headers();
    const range = request.headers.get('range');
    if (range) {
      if (!/^bytes=(?:\d{1,20}-\d{0,20}|-\d{1,20})$/.test(range)) {
        return new Response(null, { status: 416 });
      }
      headers.set('range', range);
    }
    let upstream;
    try {
      upstream = await fetch(mediaOrigin + '/' + key, {
        headers, method: request.method, redirect: 'error',
      });
    } catch {
      return new Response('Archive media is temporarily unavailable', { status: 502 });
    }
    if (![200, 206, 416].includes(upstream.status)) {
      await upstream.body?.cancel();
      return new Response(null, { status: upstream.status === 404 ? 404 : 502 });
    }

    const output = new Headers({
      'Content-Type': 'video/webm',
      'Cache-Control': 'private, max-age=3600',
      'X-Content-Type-Options': 'nosniff',
    });
    for (const name of mediaHeaders) {
      const value = upstream.headers.get(name);
      if (value !== null) output.set(name, value);
    }
    return new Response(upstream.body, { status: upstream.status, headers: output });
  },
};
