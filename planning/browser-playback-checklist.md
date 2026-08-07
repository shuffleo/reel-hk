# Browser playback checklist

The delivery target is VP9 video with optional Opus audio in WebM, served from
the public R2 `r2.dev` endpoint. The current site loads AI clips on demand and
does not expose participant media.

## Automated evidence

Run:

```bash
npm run smoke
```

The latest successful run checked:

- the Pages entry point and JSON index;
- all 140 thumbnail responses;
- all 200 R2 objects;
- `video/webm` content type; and
- byte-range responses (`206`) for every R2 object.

## Manual browser checks

For each current browser, open
<https://reel-yau-ma-tei.pages.dev>, start the explorer, and open at least one
clip from each category:

- [ ] Chrome — B, E, A, M, and S clips play and seek.
- [ ] Firefox — B, E, A, M, and S clips play and seek.
- [ ] Safari — B, E, A, M, and S clips play and seek.

Also confirm that:

- [ ] thumbnails remain visible while a clip is loading;
- [ ] closing the overlay stops playback;
- [ ] the browser console has no CORS or MIME errors; and
- [ ] participant R2 objects are not referenced by the current interface.

Record browser versions, date, and any failures here before calling the public
experience fully validated.
