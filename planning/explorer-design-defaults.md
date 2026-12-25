# Explorer design defaults

Canonical record of explorer size, distance, motion, and accessibility defaults.
Runtime source of truth is `VIEW_SETTING_DEFAULTS` / `VIEW_SETTING_RANGES` in
[`site/assets/js/visualization-utils.js`](../site/assets/js/visualization-utils.js)
plus the camera/nav constants documented below in `site/assets/js/main.js`.

**Do not change a size or distance default unless the user gives an explicit new
value in that conversation.** Update this file and the matching unit tests in
the same change.

Storage key: `ui.viewSettings.v5`. Migration from `v3` or `v4` replaces values
equal to the previous size defaults while retaining custom values and other settings.

## Allowlist provenance (2026-08-13)

Changed in that iteration only:

| Key | Value | Scope |
|---|---|---|
| `label.labelSize` | `24` | 3d, 2d-scatter |
| `label.labelSize` | `32` | 2d-grid |
| `beams.keyword` / `beams.video` title & gaps | copied from former `label.beams` | Keyword + Video |
| `label.scatterScale` | `16` | 2d-scatter |
| `video-pixel.thumbnailScale` | `1` | 2d-grid |
| `video-pixel.gridColumns` | `20` | 2d-grid |
| `video-pixel.thumbnailScale` | `0.5` | 2d-scatter |
| `video-pixel.scatterScale` | `20` | 2d-scatter |

Restated, already locked: `gridGap: 4`.

## Polish provenance (2026-08-31)

Changed in this iteration only (user-given values):

| Key | Value | Scope |
|---|---|---|
| `MAX_ZOOM_PERCENT` | `1500` | all spaces/layouts |
| `minDistance` | `fitDistance / 15` | Fit / zoom clamp |
| `entranceStartScale` | removed | no first-visit shrink |
| `FOCUS_PRESENTATION_SCREEN.centerViewportFraction` | `0.6` | focus hero |
| `FOCUS_PRESENTATION_SCREEN.relatedViewportFraction` | `0.2` | 1–3 related tiles |
| Colorize overlay opacity | `0.6` | exclusive source/category mesh plane |
| Colorize Source fills | AI `#3d7eff`, Human `#f5d547` | overlay hexes |
| Colorize Category fills | B `#ff6b6b`, E `#ffd166`, A `#c77dff`, M `#4dabf7`, S `#64dfdf` | overlay hexes |
| `beams.keyword.labelSize` | `40` | Keyword |
| `beams.keyword.beamsTitleSize` | `34` | Keyword |
| `beams.keyword.beamsInterGridGap` | `16` | Keyword |
| `beams.keyword.beamsWithinGridGap` | `4` | Keyword |
| `beams.video.thumbnailScale` | `0.5` | Video |
| `beams.video.labelSize` | `24` | Video |
| `beams.video.beamsTitleSize` | `32` | Video |
| `beams.video.beamsInterGridGap` | `24` | Video |
| `beams.video.beamsWithinGridGap` | `2` | Video |

## Usable-band focus (2026-09-01)

Changed in this iteration only (user-given values):

| Key | Value | Scope |
|---|---|---|
| `FOCUS_PRESENTATION_SCREEN.centerViewportFraction` | `0.8` of topbar–HUD usable band | focus hero |
| `FOCUS_PRESENTATION_SCREEN.relatedViewportFraction` | `0.2` of the same band | 1–3 related tiles |
| `beams.keyword.beamsHeaderGap` / `beams.video.beamsHeaderGap` | `12` | title-to-content only; within-grid stays `2` on Video |

Hero and related fractions apply to the CSS band from `#view-controls` bottom to `#hover-detail` / `.hover-detail-gradient` top, not the full window. `CLOSEST VIDEO` / `CLOSEST LABEL` stays inside that band. `beamsHeaderGap` is the category-title-to-content gap; it does **not** replace `beamsWithinGridGap`.

`analysis` is a layout of `video-pixel` only. It stores a complete
`viewSettingsFor` object so the key stays uniform; those sliders are hidden
and the WebGL canvas is not shown. `xy-axis` is also a layout of
`video-pixel` only: thumbs default to `thumbnailScale` `0.35` (35% of the
unit mesh), `scatterScale` `0.5`, and plots chosen `IP_*` features; packing
and the in-canvas axis overlay are layout behavior, not new slider keys.
Axis pair is stored in `ui.pixelXyAxes`, separate from view settings.
UI Kit experiment choice is stored in `ui.uiKitExperiment`. The experiment bar lives
inside `#view-controls` under an **Experiment** label so it sits with the
Space radios instead of a separate overlay.
Focus HUD picture scopes (Waveform / RGB Parade / Vectorscope / Histogram)
persist in `ui.videoScope` (default `waveform`). Scopes sample the already-playing focus preview only.

## XY Axis 20% thumbs (2026-09-01)

Changed in this iteration only (user-given values):

| Key | Value | Scope |
|---|---|---|
| `video-pixel.xy-axis.thumbnailScale` | `0.2` | XY Axis thumbs are 20% of unit mesh size |
| `VIEW_SETTING_RANGES.thumbnailScale.min` | `0.2` | so 0.2 persists; other layout defaults unchanged |

## Per-space / per-layout matrix

Unused slider fields are still stored per layout so `viewSettingsFor` stays a
complete object. In the explorer, `gridColumns` caps the automatic count for
Video Embeddings, Colour Data, and Labels grids. The public explorer chooses
columns from the viewport aspect and tile dimensions (typically at least 3 for
a full grid). The rendered gap tightens progressively between 720px and 320px
without changing the gap setting. Packing, rendering, and Fit use the same
planar tile sizes so resting thumbnails keep their aspect and do not overlap.
Video and Colour Data Similarity widen the scatter progressively below 900px
and adjust tile size relative to the fitted scene to keep the extra spacing visible.

| Space | Layout | thumbnailScale | labelSize | gridGap | gridColumns | scatterScale | beamsInter | beamsWithin | beamsTitle | simThresh | simDim |
|---|---|---|---|---|---|---|---|---|---|---|---|
| video | 3d | 0.7 | 56 | 4 | 15 | 45 | 12 | 2 | — | 0.80 | 0.65 |
| video | 2d-grid | 0.7 | 56 | 10 | 15 | 45 | 12 | 2 | — | 0.80 | 0.65 |
| video | 2d-scatter | 0.6 | 56 | 4 | 15 | 66 | 12 | 2 | — | 0.80 | 0.65 |
| video-pixel | 3d | 0.7 | 56 | 4 | 15 | 45 | 12 | 2 | — | 0.85 | 0.65 |
| video-pixel | 2d-grid | 0.7 | 56 | 10 | 20 | 45 | 12 | 2 | — | 0.85 | 0.65 |
| video-pixel | 2d-scatter | 0.6 | 56 | 4 | 15 | 66 | 12 | 2 | — | 0.85 | 0.65 |
| video-pixel | xy-axis | 0.35 | 56 | 4 | 15 | 0.5 | 12 | 2 | — | 0.85 | 0.65 |
| video-pixel | analysis | 1 | 56 | 4 | 15 | 45 | 12 | 2 | — | 0.85 | 0.65 |
| ui-kit | empty | 1 | 56 | 4 | 15 | 45 | 12 | 2 | — | 0.80 | 0.65 |
| label | 3d | 1 | 24 | 4 | 10 | 45 | 12 | 2 | — | 0.61 | 0.65 |
| label | 2d-grid | 1 | 32 | 4 | 10 | 45 | 12 | 2 | — | 0.61 | 0.65 |
| label | 2d-scatter | 1 | 24 | 4 | 10 | 16 | 12 | 2 | — | 0.61 | 0.65 |
| beams | keyword | 1 | 40 | 4 | 10 | 45 | 16 | 4 | 34 | 0.61 | 0.65 |
| beams | video | 0.5 | 24 | 4 | 10 | 45 | 24 | 2 | 32 | 0.61 | 0.65 |

## Ranges

| Setting | min | max | step |
|---|---|---|---|
| thumbnailScale | 0.2 | 2.5 | 0.05 |
| labelSize | 6 | 96 | 1 |
| gridGap | 4 | 96 | 1 |
| gridColumns | 1 | 100 | 1 |
| scatterScale | 0.5 | 80 | 0.5 |
| beamsInterGridGap | 4 | 96 | 1 |
| beamsWithinGridGap | 2 | 96 | 1 |
| beamsTitleSize | 12 | 64 | 1 |
| similarityThreshold | 0.25 | 0.85 | 0.01 |
| similarityDim | 0 | 1 | 0.05 |

## Camera / nav constants (do not redesign)

From `main.js` unless a later user value replaces them:

- `meshHalfWidth = 16`, `meshHalfHeight = 16 * (455 / 256)`
- `thumbnailBaseScreenPixels = 56`
- Shared 3D `layoutOptionsFor` scale `2.5` (Pixel 3D uses Video’s t-SNE reducer; no Pixel-only layout scale)
- Initial `camera.position.z = 280`
- Initial `controls.maxDistance = 1400`
- Initial `controls.minDistance = 70` (Fit then sets `minDistanceForMaxZoom(fitDistance)` = `fitDistance / 15` so 1500% is reachable)
- Shared focus presentation (`FOCUS_PRESENTATION_SCREEN`): center viewport fraction `0.8` and related `0.2` of the usable band from the topbar bottom to the HUD/gradient top; gaps from screen pixels (`columnGapPx` 24, `rowGapPx` 12, `distanceSpanPx` 32, `badgePadPx` 8). `CLOSEST VIDEO` / `CLOSEST LABEL` is clamped into that band, above the related column, and off the hero.
- Focus scale policy: one multiplier for center and related (solo vs column, not Pixel vs Video)
- Overlay dismiss: `MOTION.overlayMs = 160` (badge fade; connector ribbons are not drawn)

Pixel 3D Fit/zoom uses dynamic `minDistance` from `fitDistance / 15`. Repeat
Fit is a no-op: camera distance is measured from frozen `layoutFitHalf*`
extents, not post-scale visual `fitHalf*`. There is no Pixel-only second Fit.
The zoom HTML `max` is a lie unless `minDistance` tracks
`fitDistance / (maxZoom/100)`.

## Motion tokens

JavaScript (`MOTION` in `visualization-utils.js`):

| Token | Value | Use |
|---|---|---|
| `layoutMs` / `layoutEase` | 1500 / quadraticOut | Within-space layout `transformView` |
| `focusMs` / `focusEase` | 720 / cubicOut | Focus enter/exit mesh and camera |
| `overlayMs` / `overlayEase` | 160 / quadraticOut | Focus badge dismiss |
| `fadeMs` / `fadeEase` | 360 / quadraticOut | BEAMS title fade-in (Keyword and Video) |
| `panMs` | 280 | Keyboard/nav pan |

CSS (`:root` in `styles.css`):

| Token | Value |
|---|---|
| `--motion-duration-fast` | 160ms |
| `--motion-duration-ui` | 220ms |
| `--motion-duration-panel` | 320ms |
| `--motion-duration-color` | 200ms |
| `--motion-ease-out` | cubic-bezier(0.22, 1, 0.36, 1) |
| `--motion-ease-standard` | ease |

The public explorer paints the first view at its fitted positions and settled
`baseScale`, before any optional camera approach. There is no first-visit shrink
(`entranceStartScale` removed). Video Embeddings and Colour Data thumbnails
enlarge to `2.5×` on hover in Grid, Globe, and Similarity, matching XY Axis.
Welcome gates Free explore / Guided tour on
JSON + full stills + 8×8 placeholders, then prefetches WebMs into the HTTP
cache. Layout changes tween with `layoutMs`. Mixed BEAMS Video scenes scale by
object kind.

HUD is always two columns. Label HUD: copy in column 1, all matching thumbs in
a horizontally scrollable column 2 (no 6-thumb cap). Video/Pixel HUD: metadata
grid only.

Scene labels are category-colored glyphs plus a drop shadow (no gray plate).
Contrast is measured against scene dark `#121212`.

Spaces: `video`, `video-pixel`, `label`, `beams`, `ui-kit`. Embedding spaces use `3d` /
`2d-grid` / `2d-scatter`. Pixel Information also uses `xy-axis` (chosen `IP_*`
scatter; defaults X=`IP_SatMed` Y=`IP_PctVer`) and `analysis` (no
coordinates, canvas hidden). BEAMS uses `keyword` (taxonomy grid) and `video`
(thumbs under keywords). `ui-kit` uses `empty` (experiment topbar; Floaters is
an empty `#121212` canvas with no video meshes). Packing and axis overlays are
xy-axis only; `2d-scatter` stays an unpacked min–max plot.
Stored `label/beams` migrates to `beams/keyword`.

## Accessibility (WCAG 2.2 AA)

- Contrast: ≥ 4.5:1 normal text; ≥ 3:1 large text (≥24px or ≥18.5px bold).
- Chrome: interactive text ≥12px (`--ui-font-size`); essential labels ≥14px
  (`--ui-font-size-label`) where they fit.
- `--ui-fg` `#e7e9ed` on panel `#222428` ≈ 12.8:1.
- `--ui-fg-muted` `#9da3ad` on panel `#222428` ≈ 6.1:1.
- Scene labels: drop shadow on transparent canvas; category fills vs scene
  dark `#121212` (large text ≥3:1):
  B `#ff6b6b` ≈ 6.8, E `#ffd166` ≈ 13.0, A `#c77dff` ≈ 7.0,
  M `#4dabf7` ≈ 7.6, S `#64dfdf` ≈ 11.7. Category hues unchanged.
- Focus similarity badges: white on near-black, on-screen height ≥22px.
- Settled mesh/label opacity is 1 (no entrance dim).

## Later-iteration traps (do not “fix”)

- Fit must never measure screen-scaled `fitHalf*` for the next Fit.
- Hover z-order needs `depthTest = false` on transparent billboards;
  `renderOrder` alone is not enough.
- Video prefetch is an HTTP-cache `fetch` pool, not N media elements; hover
  and focus keep one `<video>`. UI Kit Bloom/Sort/Figma may mount a dedicated
  element only while the lane is active, then dispose it (`src` cleared,
  `load()`) before returning to hover/focus.
- Colorize Source vs Colorize Category is exclusive; the overlay is a mesh
  plane at opacity 0.6, not a baked texture.
- BEAMS Keyword has no label-hover dim; group dim is Video-layout keyword
  hover only.
- Focus badges stay; ribbons stay gone; header copy is CLOSEST VIDEO vs
  CLOSEST LABEL.
- Analysis charts read published JSON + existing `IP_*` with pinned
  Observable Plot 0.6.17. Do not mix CLIP/BGE edges into Pixel Analysis.
