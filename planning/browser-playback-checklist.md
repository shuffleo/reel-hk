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
npm run test:hover-ui
npm run test:focus-ui
```

The latest successful local gate checked:

- committed JSON/taxonomy/manifest/thumbnail validation;
- ImagePlot public sidecar + Pixel projection/edge lineage;
- JS interaction/focus/HUD/filter unit tests;
- Playwright hover preview, Analysis→space teardown, and Video-focus header fade
  (`test:hover-ui`, `test:analysis-ui`, `test:focus-video-ui`; also `npm run test:ci-ui`).
  `npm test` is JS+Python unit tests only — hover-to-play is an interaction and
  lives in the Playwright job.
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
- [ ] focused Video HUD shows Waveform / RGB Parade / Vectorscope / Histogram
      and switching them redraws the scope; hover-only and label HUD hide it;
- [ ] if autoplay is blocked, the thumbnail remains;
- [ ] exiting focus stops playback;
- [ ] the browser console has no CORS or MIME errors.

### Focus / layouts
- [ ] Video Embedding, Pixel Information, and Text Embedding work in 3D,
      2D Scatter, and 2D Grid only;
- [ ] BEAMS is a fourth space: Keyword matches the former Text BEAMS taxonomy
      grid; Video places matching thumbs under keywords (hover-play, Video HUD,
      solo focus, no connectors/dimming);
- [ ] stored `label/beams` opens as BEAMS Keyword;
- [ ] Pixel Information Analysis hides the canvas; switching Space to Video
      Embedding or Text Embedding restores that space's scene (not a frozen
      Analysis panel);
- [ ] UI Kit experiment bar is hidden until Space = UI Kit; it sits inside
      `#view-controls` under an Experiment label (not a separate overlay);
      Floaters is empty;
      lane switches and Space → Video Embedding remove the experiment iframe
      (and therefore extra canvases/VFX/Rapier);
      Morph/Fade on Infinite/Waves/Kinetic land on Video Embedding 3D or Scatter;
- [ ] hovering a video thumbnail plays the muted WebM preview without a second
      click, including after leaving Analysis and after leaving UI Kit VFX
      lanes (Bloom/Sort/Figma dispose their extra `<video>` / VFX context
      before hover/focus range playback resumes);
- [ ] Pixel HUD shows five curated still-frame fields;
- [ ] Design controls show the correct per-space/layout defaults and persist
      changed screen-relative thumbnail/label size, BEAMS title size, and
      spacing values;
- [ ] every topbar/sidebar/navigation icon is visible; the topbar has no
      duplicate Explore title, expands into separate Space/Layout rows, and
      collapses to a top-left restore icon with its controls hidden;
- [ ] Orbit and Fit are hidden during focus; mute/unmute is hidden outside
      focused Video (the Unmute control uses `hidden` plus
      `.topbar-action[hidden] { display: none; }`);
- [ ] first visit to each space starts at settled `baseScale` (no shrink-in);
      layout changes tween with `layoutMs` and stay at settled size;
- [ ] zoom ceiling is 1500% and Fit sets `minDistance = fitDistance / 15` so
      that percentage is reachable in every space/layout;
- [ ] chrome essential text is at least 12px; scene labels use drop shadow (no
      gray plate); BEAMS titles and focus similarity badges stay sharp;
- [ ] Text/Video/Pixel focus connectors are visible ribbons; similarity numbers
      sit to the right of related thumbs; overlays fade in ~160ms on exit;
- [ ] HUD is two columns at rest; Label HUD has copy left and all matching
      thumbs scrolling on the right; HUD matching thumbs have no radius/stroke
      and enlarge as a tile;
- [ ] Explore header remains visible while Filter/Design content scrolls;
- [ ] Focus uses one shared enlarged size for the column (solo nodes keep the
      large single-item fraction), stacks related nodes on the right, and fades
      unrelated nodes smoothly (except BEAMS Video, which stays solo);
- [ ] the HUD gradient is flush edge-to-edge horizontally and does not chop at
      the sidebar width;
- [ ] record the focused node scale/camera, dismiss outside, wait for the
      transition, and confirm the original scale/camera return without
      re-hovering; repeat in Video 3D and Pixel Grid;
- [ ] focused tiles keep their image aspect (no vertical stretch);
- [ ] Escape / center tap / empty background restores pre-focus positions,
      scales, and camera;
- [ ] filter changes exit focus then apply + fit;
- [ ] Explore and Navigation start collapsed on a fresh profile.
- [ ] BEAMS Keyword labels settle before category titles fade in; the BEAMS title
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
