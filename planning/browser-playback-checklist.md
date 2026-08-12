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
      changed screen-relative thumbnail/label size, BEAMS title size, and
      spacing values;
- [ ] every topbar/sidebar/navigation icon is visible; the topbar has no
      duplicate Explore title, expands into separate Space/Layout rows, and
      collapses to a top-left restore icon with its controls hidden;
- [ ] Orbit and Fit are hidden during focus; mute/unmute is hidden outside
      focused Video;
- [ ] Explore header remains visible while Filter/Design content scrolls;
- [ ] Focus centers the hero above the shorter two-column HUD, stacks three
      related nodes on the right, labels similarity, physically shortens close
      connectors, and fades unrelated nodes smoothly;
- [ ] the HUD gradient is flush edge-to-edge horizontally and does not chop at
      the sidebar width;
- [ ] record the focused node scale/camera, dismiss outside, wait for the
      transition, and confirm the original scale/camera return without
      re-hovering; repeat in Video 3D and Pixel Grid;
- [ ] Text focus makes the hero label 2.5× its base size and related labels
      remain legible;
- [ ] Escape / center tap / empty background restores pre-focus positions,
      scales, and camera;
- [ ] filter changes exit focus then apply + fit;
- [ ] Explore and Navigation start collapsed on a fresh profile.
- [ ] Text BEAMS labels settle before category titles fade in; the BEAMS title
      size slider changes titles live without a corner slide.

### Provenance
- [ ] HUD shows AI/Human, pipeline label for AI, and duration as `m:ss`;
- [ ] pipeline and source filters work;
- [ ] Label HUD matching-video thumbnails remain available in and out of
      focus; hovering a tile enlarges it and plays a muted loop;
- [ ] clicking a matching-video tile does not transfer focus or switch space;
- [ ] hovered nodes expose a visible stable ID and `data-node-id`,
      `data-node-kind`, and `data-space` HUD attributes;
- [ ] Debug contains four simultaneous Stats.js charts and the latest 25
      scrollable interaction/load entries, with no competing custom FPS/MS
      readout.

Record browser versions, date, and any failures here before calling the public
experience fully validated.
