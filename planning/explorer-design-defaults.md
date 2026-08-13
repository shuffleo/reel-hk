# Explorer design defaults

Canonical record of explorer size, distance, motion, and accessibility defaults.
Runtime source of truth is `VIEW_SETTING_DEFAULTS` / `VIEW_SETTING_RANGES` in
[`site/assets/js/visualization-utils.js`](../site/assets/js/visualization-utils.js)
plus the camera/nav constants documented below in `site/assets/js/main.js`.

**Do not change a size or distance default unless the user gives an explicit new
value in that conversation.** Update this file and the matching unit tests in
the same change.

Storage key: `ui.viewSettings.v2` (bumped from `v1` so allowlisted Text/Pixel
defaults apply once for returning browsers).

## Allowlist provenance (2026-08-13)

Changed in this iteration only:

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

Restated, already locked: `gridGap: 4`, `beamsWithinGridGap: 2`.

## Per-space / per-layout matrix

Unused slider fields are still stored per layout so `viewSettingsFor` stays a
complete object. Video layout numbers are locked from the polish-controls pass.

| Space | Layout | thumbnailScale | labelSize | gridGap | gridColumns | scatterScale | beamsInter | beamsWithin | beamsTitle | simThresh | simDim |
|---|---|---|---|---|---|---|---|---|---|---|---|
| video | 3d | 1 | 56 | 4 | 15 | 45 | 12 | 2 | — | 0.80 | 0.65 |
| video | 2d-grid | 0.7 | 56 | 4 | 15 | 45 | 12 | 2 | — | 0.80 | 0.65 |
| video | 2d-scatter | 0.85 | 56 | 4 | 15 | 45 | 12 | 2 | — | 0.80 | 0.65 |
| video-pixel | 3d | 1 | 56 | 4 | 15 | 45 | 12 | 2 | — | 0.85 | 0.65 |
| video-pixel | 2d-grid | 1 | 56 | 4 | 20 | 45 | 12 | 2 | — | 0.85 | 0.65 |
| video-pixel | 2d-scatter | 0.5 | 56 | 4 | 15 | 20 | 12 | 2 | — | 0.85 | 0.65 |
| label | 3d | 1 | 24 | 4 | 10 | 45 | 12 | 2 | — | 0.61 | 0.65 |
| label | 2d-grid | 1 | 32 | 4 | 10 | 45 | 12 | 2 | — | 0.61 | 0.65 |
| label | 2d-scatter | 1 | 24 | 4 | 10 | 16 | 12 | 2 | — | 0.61 | 0.65 |
| beams | keyword | 1 | 24 | 4 | 10 | 45 | 32 | 2 | 24 | 0.61 | 0.65 |
| beams | video | 1 | 24 | 4 | 10 | 45 | 32 | 2 | 24 | 0.61 | 0.65 |

## Ranges

| Setting | min | max | step |
|---|---|---|---|
| thumbnailScale | 0.5 | 2.5 | 0.05 |
| labelSize | 6 | 96 | 1 |
| gridGap | 4 | 96 | 1 |
| gridColumns | 1 | 100 | 1 |
| scatterScale | 0.5 | 60 | 0.5 |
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
- Initial `controls.minDistance = 70` (Fit then sets `max(5, fitDistance * 0.2)`)
- Shared focus presentation (`FOCUS_PRESENTATION_SCREEN`): solo viewport fraction `0.52`, column `0.72`; gaps from screen pixels (`columnGapPx` 24, `rowGapPx` 12, `distanceSpanPx` 32, `badgePadPx` 8)
- Focus scale policy: one multiplier for center and related (solo vs column, not Pixel vs Video)
- Overlay dismiss: `MOTION.overlayMs = 160`

Pixel 3D Fit/zoom uses dynamic `minDistance` from `fitDistance` plus an optional
second Fit after screen-relative sizing. Do **not** invent a Pixel-only 3D
layout scale default. Focus presentation stays screen-space even after the
Pixel 3D cloud is large.

## Motion tokens

JavaScript (`MOTION` in `visualization-utils.js`):

| Token | Value | Use |
|---|---|---|
| `layoutMs` / `layoutEase` | 1500 / quadraticOut | Within-space layout `transformView` |
| `entranceMs` / `entranceEase` | 1500 / quadraticOut | First-visit space entrance |
| `focusMs` / `focusEase` | 720 / cubicOut | Focus enter/exit mesh and camera |
| `overlayMs` / `overlayEase` | 160 / quadraticOut | Focus ribbon/badge dismiss |
| `fadeMs` / `fadeEase` | 360 / quadraticOut | BEAMS title fade-in |
| `panMs` | 280 | Keyboard/nav pan |
| `entranceStartScale` | 10 | First-visit start vs settled `baseScale` |
| `entranceMapTimeoutMs` | 8000 | Hold oversized pose until thumbnail maps attach |

CSS (`:root` in `styles.css`):

| Token | Value |
|---|---|
| `--motion-duration-fast` | 160ms |
| `--motion-duration-ui` | 220ms |
| `--motion-duration-panel` | 320ms |
| `--motion-duration-color` | 200ms |
| `--motion-ease-out` | cubic-bezier(0.22, 1, 0.36, 1) |
| `--motion-ease-standard` | ease |

Entrance (not settled defaults): first visit to a space starts at **10×**
settled size (video/pixel meshes and label sprite height), holds until current
space thumbnail maps are on the meshes or 8s timeout, then eases with
`entranceMs`. Welcome starts `ensureExplorerData()` (JSON + JPG preload). Once
per space per session; layout changes do not replay. Mixed BEAMS Video scenes
scale by object kind.

HUD is always two columns. Label HUD: copy in column 1, all matching thumbs in
a horizontally scrollable column 2 (no 6-thumb cap). Video/Pixel HUD: metadata
grid only.

Scene labels are category-colored glyphs plus a drop shadow (no gray plate).
Contrast is measured against scene dark `#121212`.

Spaces: `video`, `video-pixel`, `label`, `beams`. Embedding spaces use `3d` /
`2d-grid` / `2d-scatter`. BEAMS uses `keyword` (former Text BEAMS taxonomy) and
`video` (thumbs under keywords, solo focus). Stored `label/beams` migrates to
`beams/keyword`.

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
- Entrance dim (opacity 0.65) is temporary; settled opacity is 1.
