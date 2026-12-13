# Three.js upgrade + Tween.js → GSAP migration plan

Branch: `cursor/gsap-three-upgrade-7467` (from `main` @ `13a27e2`).
Preview: Cloudflare Pages branch preview for this branch (URL recorded in the PR).

## Goal

1. Upgrade the explorer from Three.js **r128** (2021, classic `<script>` globals)
   to **0.187.0** (ES modules) with **zero intended visual or behavior change**.
2. Replace **Tween.js 18.6.4** with **GSAP 3.15.1** gradually, behind one motion
   adapter, again with no intended visual change.
3. Keep **native CSS transitions** for simple hover / focus / color / panel state.
   GSAP is for choreography and anything inside the WebGL scene.
4. Out of scope: Vercel UI / AI SDK, React in the explorer, new interactions,
   changing motion timings, sRGB color re-tune, porting UI Kit islands.
   These come after this branch lands (see "After this branch").

Success = every existing unit and Playwright suite passes, the r128 vs 0.187
screenshot parity check is within threshold, and `main.js` no longer references
`TWEEN`.

## Current state (measured on `main`)

| Area | Today |
|---|---|
| Three.js | `three.min.js` r128 from cdnjs + `examples/js/controls/OrbitControls.js` → global `THREE` |
| Animation | Tween.js 18.6.4 UMD → global `TWEEN`; ~20 call sites in `main.js` |
| Tween API used | `new TWEEN.Tween(obj).to(props, ms).easing(fn).delay(ms).onUpdate(fn).onComplete(fn).start()`, `.stop()`, `TWEEN.update()` |
| Eases used | `TWEEN.Easing.Quadratic.Out` (`quadraticOut`), `TWEEN.Easing.Cubic.Out` (`cubicOut`) via `MOTION_EASE` |
| Motion tokens | `MOTION` in `visualization-utils.js`, locked by `tests/js/visualization-utils.test.js` (layout 1500, focus 720, fade 360, overlay 160, pan 280) |
| Render loop | `animate()` → `TWEEN.update()` → `controls.update()` → billboards / sort / lines → `renderer.render()`; Analysis layout only calls `TWEEN.update()` |
| Color pipeline | r128 defaults: textures + output linear (no conversion). Mesh tint `new THREE.Color(r,g,b)` from `IP_*Mean` |
| UI Kit | `getUiKitContext()` passes `THREE`, `TWEEN`; `lanes.js` only uses `ctx.THREE.Color`. Islands are iframes with their own vendored Three/React/GSAP — unaffected |
| Test probes | 7 Playwright scripts monkey-patch `globalThis.THREE.OrbitControls / Scene / VideoTexture / Raycaster.prototype` on `domcontentloaded` |
| CI | `npm test` (node + python) and `npm run test:ci-ui` (hover, analysis, xy, focus-video, ui-kit) |

## Target architecture

```
index.html
  <script type="importmap">  three@0.187.0, three/addons/, gsap@3.15.1  (jsDelivr, pinned)
  <script type="module" src="assets/js/vendor-globals.js">   ← new, runs first
  <script type="module" src="assets/js/main.js">
```

`vendor-globals.js`:

- `import * as THREE_NS from 'three'`, `import { OrbitControls } from 'three/addons/controls/OrbitControls.js'`,
  `import { gsap } from 'gsap'`.
- Publishes **mutable** `window.THREE = { ...THREE_NS, OrbitControls }` and `window.gsap`.
  A frozen module namespace would break the 7 Playwright probes, so the global
  stays a plain object. `main.js` keeps reading the global at call time.
- Color parity for r128 look: `THREE.ColorManagement.enabled = false` and
  `renderer.outputColorSpace = THREE.LinearSRGBColorSpace` (set in `main.js`
  where the renderer is created). Texture `colorSpace` stays `NoColorSpace`.

`motion.js` (new, pure, unit-tested in Node with real GSAP):

- `MOTION_EASE_GSAP = { quadraticOut: 'power1.out', cubicOut: 'power2.out' }`
  (GSAP power1 = Quad, power2 = Cubic: identical curves).
- `createMotion(gsap, { now })` → `{ tween(target, vars, opts), update(timeMs), killAll() }`.
  - `tween()` returns a handle with `.stop()` so existing arrays
    (`objectPositionTweens`, `focusOpacityTweens`, …) and `stop*Tweens()` helpers keep working.
  - opts: `durationMs`, `ease` (token name), `delayMs`, `onUpdate`, `onComplete`; `overwrite: false`
    (code already stops tweens explicitly, same as Tween.js).
  - Tweens are children of a paused GSAP timeline; `animate()` calls
    `motion.update(performance.now())` exactly where `TWEEN.update()` is today.
    One loop, deterministic order: tweens → controls → render. GSAP's global
    ticker is untouched, so later DOM-only GSAP animation needs no special setup.

## Phases and dependencies

```
P0 plan + baseline ──► P1 Three 0.187 ──► P2 GSAP adapter ──► P3 migrate call sites ──► P4 remove Tween.js ──► P5 preview + PR
                         (bridge/importmap)     (uses importmap)    (3a→3b→3c→3d)
```

P1 and P2 both touch the script block in `index.html`; doing P1 first establishes
the importmap that P2 reuses. P3 depends on P2. P4 depends on all of P3.
Each phase: write failing tests → implement → run the gates → inspect diff → commit.

### P0 — Plan, baseline, parity tool

- Commit this plan.
- `scripts/check_three_parity_ui.mjs`: serves `site/`, opens Video Embedding 3D,
  2D Grid, BEAMS Keyword with auto-rotate and damping off and a fixed camera pose,
  waits for thumbnails, screenshots the canvas. `--capture <dir>` writes PNGs;
  `--compare <dir>` diffs mean absolute RGB error per scene and fails over threshold.
- Capture the **r128 baseline** before P1 (to `/tmp/three-baseline`, not committed).

### P1 — Three.js r128 → 0.187.0

Tests first (red):
- `tests/js/vendor-stack.test.js`
  - `index.html` has an importmap pinning `three@0.187.0` and `gsap@3.15.1`.
  - No `three.min.js`, no `examples/js/`, (P4) no `tween.umd`.
  - `vendor-globals.js` loads before `main.js`, publishes a mutable `THREE` with `OrbitControls`.
  - Runtime versions in `index.html` equal the `devDependencies` versions in `package.json`.
  - `main.js` sets `ColorManagement.enabled = false` and `LinearSRGBColorSpace` output.
- Node smoke: import real `three@0.187.0`; assert every `THREE.*` member that
  `main.js` / `lanes.js` reference exists (`Vector2/3`, `VideoTexture`, `CanvasTexture`,
  `Sprite*`, `Line*`, `PlaneGeometry`, `MOUSE.PAN`, `TOUCH.ROTATE`, `Cache`, …).
  Catches removed APIs without a browser.

Implement: importmap + `vendor-globals.js`, renderer color parity, devDependencies.

Gates: unit tests; `test:ci-ui`; local `focus-ui`, `fit-ui`, `colorize-ui`,
`beams-ui`, `welcome-ui`, `keyboard-ui`; parity compare vs baseline.

### P2 — GSAP adapter (no call-site changes)

Tests first (red), `tests/js/motion.test.js` with real `gsap`:
- Every `MOTION.*Ease` token maps to a GSAP ease whose curve matches the Tween.js
  formula within 1e-6 at t = 0…1 (Quad out `t(2−t)`, Cubic out `1−(1−t)³`).
- `durationMs` → seconds; value is at target at `durationMs`, at the eased midpoint at half.
- `delayMs` holds the start value until the delay ends.
- `stop()` freezes the value and suppresses `onComplete`; `onComplete` fires exactly once.
- No progress without `update()` (ticker detached → deterministic).
- `killAll()` stops everything (used on space switches).

Implement `motion.js`; wire `motion` in `main.js`; `animate()` calls both
`TWEEN.update()` and `motion.update()` during the migration window.

### P3 — Migrate call sites (one group per commit)

| Group | Call sites | Regression gate |
|---|---|---|
| 3a fades | `tweenMaterialOpacity`, overlay completion, focus related header | `focus-video-ui`, `focus-ui`, `beams-ui` |
| 3b camera | focus camera/target, fit view, pan, camera pose restore | `fit-ui`, `keyboard-ui`, `focus-video-ui` |
| 3c layout | layout position/scale, focus scale, exit-focus completion | `hover-ui`, `xy-ui`, `analysis-ui` |
| 3d BEAMS | header sprite fades | `beams-ui` |

Source contract test per group (e.g. no `new TWEEN.Tween(` left in the group's functions),
then full suite at the end of P3.

### P4 — Remove Tween.js

- Drop the Tween.js `<script>`, `TWEEN.update()`, `MOTION_EASE` Tween functions,
  `TWEEN` in `getUiKitContext()` (pass `gsap` / `motion` instead), and the
  "stays Tween" note in `lanes.js`.
- Test: `main.js` and `index.html` contain no `TWEEN` / `tween.umd`.
- README stack line.

### P5 — Preview and PR

Push, wait for CI + Cloudflare Pages, put the branch preview URL in the PR,
re-run parity against the preview origin if possible.

## Risks and mitigations

| # | Risk | Likelihood / impact | Mitigation | Detected by |
|---|---|---|---|---|
| R1 | **Color shift**: r152+ enables color management and sRGB output; thumbnails, tints and labels look washed out / darker | High / High | Disable `ColorManagement`, linear output, keep textures `NoColorSpace` → bit-for-bit r128 math. Real sRGB pipeline is a separate, opt-in visual change | Parity screenshot diff |
| R2 | **Probes break** because ES module namespaces are frozen | Certain if naive / blocks CI | Mutable `window.THREE` object in `vendor-globals.js`; `main.js` keeps using the global | 7 Playwright suites |
| R3 | **Load order**: `main.js` runs before `THREE` exists | Medium / High | Both are module scripts, executed in document order after their graphs load; probes run at `domcontentloaded`, which waits for deferred modules. Contract test on script order | `welcome-ui`, every suite |
| R4 | **OrbitControls changes** (now extends `Controls`; pointer events, `touch-action`, damping/autoRotate defaults, zoom) | Medium / Medium | Keep the same options; verify `MOUSE`/`TOUCH` maps, min/max distance unchanged (see `explorer-design-defaults.md`); keyboard pan is ours, not OrbitControls' | `keyboard-ui`, `fit-ui`, manual drag on preview |
| R5 | **Removed APIs** between r128 and 0.187 (`encoding`, WebGL1, legacy lights) | Low here (Basic/Sprite/Line materials only) | Node API-presence smoke test against real `three@0.187.0` | Unit test |
| R6 | **VideoTexture** now uses `requestVideoFrameCallback` | Low / Medium | Keep `needsUpdate` assignment (harmless); hover preview suite | `hover-ui` |
| R7 | **CDN / importmap** availability (jsDelivr outage, old Safari < 16.4) | Low / High | Pinned exact versions, `modulepreload`; same CDN already serves OrbitControls today. Self-host later if needed | Preview smoke |
| R8 | **WebGL1-only devices** no longer supported (r163+) | Low / Low | Accept; document | — |
| R9 | **GSAP vs Tween.js semantics**: GSAP reads start values lazily on first render, overwrite modes, `onUpdate` args, and it stores a `_gsap` cache property on each target (Vector3, Material) | Medium / Medium | Adapter sets `overwrite: false`, `immediateRender: false`, `lazy: false`; call sites read state from their own objects, not callback args; nothing serializes tweened Three objects by spreading them; unit tests pin delay/stop/complete/restart | `motion.test.js`, focus suites |
| R10 | **Two clocks** (GSAP ticker + our rAF) → one-frame lag, jitter between camera tween and `controls.update()` | High if naive / Medium | Scene tweens live on a **paused GSAP timeline** owned by `motion.js`; `animate()` advances it where `TWEEN.update()` was. GSAP's global ticker is left alone for future DOM-only animation (implementation choice made in P2, replacing "detach the global ticker") | Unit test (no progress without `update`, drivers isolated), focus suites |
| R11 | **Render loop dies** on an exception → GSAP also freezes (it is driven by the loop) | Low / Medium | Same failure mode as Tween.js today; no new risk. DOM-only GSAP later can use its own context | — |
| R12 | **Mixed systems** during P3 animate the same property | Medium / Medium | Migrate whole functions at once; each group's stop helpers stop both kinds until P4 | Group contract tests |
| R13 | **Bundle size** (Three core grows; GSAP ~25 KB gz vs Tween ~3 KB) | Certain / Low | CDN cache, `modulepreload`; measure in PR | Network panel on preview |
| R14 | **GSAP license** is GSAP's standard no-charge license, not MIT | Low / Low | Fine for this project; note in README | — |
| R15 | **Timing-sensitive Playwright waits** | Medium / Low | Durations unchanged; adapter ends at exact `durationMs` | CI |
| R16 | **UI Kit islands** | Low | Iframes bundle their own libraries; only `ctx.THREE.Color` is shared. Run `test:ui-kit-ui` | `ui-kit-ui` |
| R17 | **Wheel zoom scales with `deltaY`** (0.187 `_getZoomScale`: `0.95^(zoomSpeed·|deltaY|/100)`; r128 used a fixed 0.95 per event). One mouse notch (≈100 px) matches r128; trackpads (many small deltas) zoom slower and smoother | Certain / Low | Accepted pending a trackpad check on the preview; restoring r128 would mean overriding a private OrbitControls method or tuning `zoomSpeed` | Preview drag/zoom smoke (prod 1141→1084 vs preview 1141→839 for one −600 px event) |
| R18 | **Preview media CORS**: R2 allows exact origins only, so branch previews show stills and empty scopes | Certain / High for review | Add the preview origin to `infra/r2-cors.json` and the bucket; remove after merge (runbook) | Playback + scope smoke on preview |

## TDD map

| Behavior | Test (file) | Written in |
|---|---|---|
| Pinned versions, importmap, script order, no legacy scripts | `tests/js/vendor-stack.test.js` | P1 (Tween clause in P4) |
| Every Three API we use exists in 0.187 | `tests/js/vendor-stack.test.js` (real `three`) | P1 |
| r128 color parity config present | `tests/js/vendor-stack.test.js` | P1 |
| Visual parity r128 vs 0.187 | `scripts/check_three_parity_ui.mjs` | P0/P1 |
| Ease curves match Tween.js | `tests/js/motion.test.js` | P2 |
| Duration / delay / stop / complete / deterministic update | `tests/js/motion.test.js` | P2 |
| Motion tokens unchanged | existing `visualization-utils.test.js` | unchanged |
| No Tween in migrated groups, then none at all | `tests/js/vendor-stack.test.js` | P3 / P4 |
| End-to-end focus, fit, hover, BEAMS, analysis, xy, UI Kit, welcome, keyboard, colorize | existing Playwright scripts | every phase |

## Status

- P0–P4 done; P5 PR open with a green CI and Cloudflare Pages build.
- Parity: local vs r128 baseline 0.00; deployed preview vs production 0.00 (`--origin`).
- Payload (compressed, from the CDN): r128 + OrbitControls + Tween.js ≈ 128 KB;
  three 0.187 module + core + OrbitControls ≈ 167 KB, GSAP ESM (`index.js` →
  `gsap-core` + `CSSPlugin`, unminified) ≈ 58 KB. jsDelivr's minified `gsap@3.15.1/+esm`
  is ≈ 25 KB if the extra ≈ 33 KB matters.
- Open: trackpad zoom feel (R17); remove the preview origin from R2 CORS after merge (R18).

## After this branch (not tonight)

1. Opt-in sRGB color pipeline (`ColorManagement` on, `SRGBColorSpace` textures) with a side-by-side review.
2. New "delightful" interactions with GSAP timelines (focus choreography, panel Flip, staggered layout reveals), each with `prefers-reduced-motion` via `gsap.matchMedia()`.
3. Port UI Kit ideas into vanilla Three/DOM: Taste card fan, Voxels drop (GSAP already), one VFX-JS effect on the hover preview. React/R3F islands stay iframes or get rewritten in vanilla Three.
