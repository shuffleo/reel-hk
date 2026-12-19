# Réel 香港 · 油麻地

> Historical project record. See the [current documentation](index.md) for setup and deployment.
# Production implementation and release plan

**15 December 2026 · Lenso release candidate · Prepared for Leo Lau**

## Release decision

Use the Lenso build as the integration candidate. Keep the current public deployment until the release checks below pass. The new distribution has a different build command and directory. The checked-in runtime indexes are unchanged. This lets the interface and the research pipeline ship independently.

## What runs today

| Component | Owner in source | Runtime contract |
|---|---|---|
| Landing | app/Landing.jsx | Supplied raster in greyscale, image-relative markers, participant stills, scroll-driven route, persistent Start and a reduced-motion path. |
| Application | app/main.jsx, app/state.js | Own navigation, compatible mode selection, filter state and local preferences. Lazy-load scene and tuning code separately. |
| Controls | app/ui.jsx, app/Panels.jsx | Real Lenso controls, Motion menu transitions, desktop rail and mobile Sheet with common content. |
| Scene | app/scene.js, site/assets/js/main.js | Mount once. The original renderer owns input, camera, fitting, layout transitions and picking. Notify the shell on hover, selection, camera interaction and context failure. |
| Media | app/Detail.jsx, site/assets/js/video-scopes.js | Use existing R2 keys and poster paths. Derive the live density image from video luminance. Use a static still for reduced motion. |
| Data | site/assets/data, site/assets/images | The production build copies the validated bundle. The two-clip ML evidence stays in docs and is excluded from default builds. |
| Analysis | scripts/machine_labels.py, scripts/prepare_models.py, scripts/analyze.sh | Decode local WebMs, compute candidate labels, track evidence, resume by fingerprint and publish only a complete summary of the selected cohort. |
| Delivery | vite.config.mjs, scripts/package_site.mjs, wrangler.toml | Deploy dist. The portable HTML is an alternative viewing build generated from the same source. |

### Scene lifecycle

The adapter creates an inert compatibility container from the repo’s original markup because the original controls read settings from DOM elements. The production scene keeps a single WebGL canvas outside the React reconciliation tree. Closing a record resumes it. The app pauses Three rendering on hidden tabs and detail views. The old guided tour, analytics screen and UI experiments remain in the original source entry for migration. They are outside this visitor release.

The adapter is a migration dependency. Next, replace the hidden control inputs with explicit defaults and callbacks in small changes. Preserve the original camera, hover and layout tests throughout. Remove the compatibility markup only when no control lookup is needed.

## Interaction contracts

| Visitor choice | Engine representation | Layout IDs |
|---|---|---|
| Video embeddings | video | 2d-grid, 3d, 2d-scatter |
| Video embeddings → BEAMS | beams | video |
| Colour data | video-pixel | 2d-grid, 3d, 2d-scatter, xy-axis |
| Labels | label | 2d-grid, 3d, 2d-scatter |

The initial selection is Video embeddings and Globe. A content change retains the previous layout when compatible and falls back to Globe otherwise. For example, switching Colour data and XY axis to Labels selects Globe. BEAMS group letters navigate vocabulary tabs. Keywords form a union, and source and date each restrict it. On the label stage, selected clips determine the vocabulary visible via matchingVideoIds, including co-occurring words.

Source has three states, All, Human and AI. The source and category overlays are mutually exclusive. Unfiltered chrome and label text stay neutral. Source tint distinguishes Human and AI while mixed-provenance labels stay white. The date inputs currently select the walk and the undated generation cohort. Convert these to sorted event records only after dates are confirmed.

Notes save a multilingual string, an ID, a snapshot of view and filters, and numeric position, target and zoom. Restoration pauses orbit to preserve the observation. Array order is the sort order. Drag handles and arrow buttons both reorder notes. The browser storage key is reel.notes.v2. Storage is local to the browser and origin. Moving a viewing copy to another path or opening the deployed URL can give it a different storage area. Keep research originals separately until export and sync exist.

Detail links use a stable ID after a readable slug. For example, `#/video/A雕塑--gai0001` and `#/label/交通--lbl57f78ba1f93f`. The browser Back button retraces the trail. Close returns to the stage. A shareable link requires a hosted origin. This version supplies no server-generated social cards.

## Release checks

1. **Reproduce the build.** Use Python 3.12, Node 22.12 or newer, and FFmpeg. Install the CI dependencies separately from the model environment. Check the npm lock with a clean installation.
2. **Review the visual language.** At 320 and 390 pixels inspect the long Cantonese terms, mode menu, bottom sheet, bottom safe area and keyboard. At 768 and 1024 inspect the collapsed view selector. At 1440 check the full toolbar, panel animation and thumbnail scale. Compare reduced motion with ordinary motion.
3. **Confirm editorial inputs.** Verify route order and map rights. Connect each stop to approved photos and captions. The included sequence is illustrative. Participant stills currently stand in for event photography. Supply real generation and subsequent trip dates. Never infer dates from file modification times.
4. **Test delivery.** On a staging origin verify all media responses, CORS, MIME type, byte range support, hover playback, iOS mute and unmute, WebGL recovery, Chrome Android and Safari’s onscreen keyboard. Check that no unreleased ML output appears by default. Capture frame timings on a representative phone during orbit and during sheet drag.
5. **Switch Pages.** Set the build command to npm run build and output directory to dist. Keep the previous successful Pages deployment for rollback. Check a fresh direct detail link in a second browser and ensure the same stable record opens. No deployment was performed here.

### Commands

```bash
npm ci
python3 -m pip install -r scripts/requirements-ci.txt
npx playwright install chromium
npm test
npm run validate:committed
npm run build
npm run test:lenso
node scripts/check_touch.mjs
REEL_MEDIA=media npm run test:media
npm run preview
```

Use `npm run portable` for the local HTML. Media still requires network access to R2. The production build splits the interface and renderer into separate chunks. Vite flags the two largest JavaScript chunks above 500 kB before compression. Their transfer sizes are about 289 and 242 kB gzip. Profile the first visit on mobile, particularly the existing 200-thumbnail warm-up. Limit concurrency and reserve a first frame for visible records before expanding that budget.

### Regression evidence

- 181 JavaScript tests and 113 Python tests passed. Committed data validation passed. This includes filter logic, all compatible content changes, malformed URL handling, FFmpeg decoding, deduplication, cache invalidation and recomputing the two-clip summary from the frozen evidence.
- Chromium with software WebGL passed the Lenso suite at 320, 390, 768, 1024 and 1440 CSS pixels. The long 390 and 1440 paths check nonempty frame pixels, switching modes, filtering, panel reopening, saving and restoring a multilingual note, detail links, browser Back, tuning and reload. Intermediate sizes verify the collapsed view picker.
- The media test served two downloaded project WebMs through intercepted requests. It checked playback, waveform signal, mute changes, a Three.js raycast and the identity of the canvas after navigation. This exercises real decoding. A live cross-origin test from the eventual Pages domain is still required.
- A separate emulated-touch run on the clean build passed route scrolling, Start, rapid menu reversal, drag-to-dismiss, saving a note with the viewport reduced to 375 × 490 and appearance of the optional machine section. The reduced viewport approximates keyboard occlusion.
- A clean install and second build with the optional summary included succeeded. The local HTML opened with the full scene and a linked label detail. Plain offline use supports stills and analysis data. The viewing copy omits ML suggestions.

## Work after the release candidate

| Priority | Work | Acceptance check |
|---|---|---|
| P0 · before public release | Resolve map, portrait crop and dates. Verify real phones and the R2 staging origin. | Every marker has an approved caption and locator. Playback, sheet dismissal, note composition, reload and direct links pass on both mobile platforms. |
| P1 · research integrity | Add note export and import, schema migration, archive hash and explicit author roles before any public note publishing. | Export, clear local state, import and restore the identical camera to within a pixel against the same archive version. |
| P1 · analysis review | Expand the two-clip test to a matched 40-clip pilot. Audit false boxes, translations, missing words and source-specific error rates. | Each displayed machine claim can be traced to a model, video hash, frame and reviewer decision. The curated labels remain independently switchable. |
| P1 · performance | Profile loading, dropped frames, texture lifetime and CJK label readability. Extract settings from the hidden legacy DOM. | On the target phone, repeated navigation leaves one canvas and no accumulating video elements. Track the 95th percentile frame interval at steady state and during gestures. |
| P2 · comparison | Evaluate CLIP and SigLIP 2 using identical samples, then compare participant associations and SWOW under permitted terms. | Record blind reviewer preferences, retrieval scores, latency and disagreement cases. Change public projections only with a versioned data release. |

## Recovery

If the UI fails, restore the previous Pages deployment. If the optional label release fails, unset REEL_MACHINE_LABELS and rebuild. The original embeddings and human annotations need no rollback. Preserve browser notes before changing origin or storage keys. The offline inference cache can be regenerated independently.
