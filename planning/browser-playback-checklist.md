# Browser playback checklist

The delivery target is VP9 video with optional Opus audio in WebM, served from
the public R2 `r2.dev` endpoint. The current site loads AI and Human clips on
demand from R2.

## Automated evidence

Run:

```bash
npm run smoke
npm run validate:committed
npm test
```

The latest successful local gate checked:

- committed JSON/taxonomy/manifest/thumbnail validation;
- ImagePlot public sidecar + Pixel projection/edge lineage;
- JS interaction/focus/HUD/filter unit tests;
- Pages entry point and runtime index hashes (when smoke is configured).

## Manual browser checks

Serve locally:

```bash
python3 -m http.server 8000 --directory site
```

Open <http://127.0.0.1:8000> (or the deployed Pages URL) and confirm:

### Playback
- [ ] Chrome — B, E, A, M, and S clips play and seek.
- [ ] Firefox — B, E, A, M, and S clips play and seek.
- [ ] Safari — B, E, A, M, and S clips play and seek.
- [ ] thumbnails remain visible while a clip is loading;
- [ ] focused Video starts muted with the topbar unmute control;
- [ ] if autoplay is blocked, the thumbnail remains;
- [ ] exiting focus stops playback;
- [ ] the browser console has no CORS or MIME errors.

### Focus / layouts
- [ ] Video Embedding, Pixel Information, and Text Embedding work in 3D,
      2D Scatter, and 2D Grid;
- [ ] Text Embedding works in BEAMS;
- [ ] Pixel Information shows Image Features neighbors, validated 3D
      coordinates, and five curated HUD fields;
- [ ] Design controls show the correct per-space/layout defaults and persist
      changed thumbnail/label size and spacing values;
- [ ] topbar expands into two rows, collapses to a top-left icon, and keeps
      Orbit, Fit, and Mute/Unmute on the second row;
- [ ] Explore header remains visible while Filter/Design content scrolls;
- [ ] Focus enlarges the selected node on the left, stacks four related nodes
      on the right, labels similarity, physically shortens close connectors,
      plays related hover previews, and fades unrelated nodes smoothly;
- [ ] Escape / center tap / empty background restores the pre-focus camera;
- [ ] filter changes exit focus then apply + fit;
- [ ] Explore and Navigation start collapsed on a fresh profile.

### Provenance
- [ ] HUD shows AI/Human, pipeline label for AI, and duration as `m:ss`;
- [ ] pipeline and source filters work;
- [ ] Label HUD matching-video thumbnails remain available in and out of focus.
- [ ] hovered nodes expose a visible stable ID and `data-node-id`,
      `data-node-kind`, and `data-space` HUD attributes;
- [ ] Debug contains Stats.js and no competing custom FPS/MS readout.

Record browser versions, date, and any failures here before calling the public
experience fully validated.
