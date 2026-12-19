# Réel 香港 · 油麻地

> Historical project record. See the [current documentation](../index.md) for setup and deployment.
# UX refactor implementation plan

**For Leo Lau / Mixed Initiative · 15 December 2026**

## Deliverable and rollout

Build two dark-mode presentations of one explorer, using one archive, state model and scene engine. Preserve archive IDs, R2 delivery, camera behaviour and the existing data contracts. Mount both designs in the repo's UI Kit or give them a separate preview entry for evaluation. The bundled design study uses a reduced DOM rendition. Production retains the existing Three.js/GSAP engine and all 200 clips.

| Phase | Changes and integration point | Exit criteria |
|---|---|---|
| **0 · Baseline** | Inventory `site/index.html`, `main.js`, `visualization-utils.js`, `hover-preview.js`, `video-scopes.js`, tour anchors, and Playwright scripts. Save viewport and motion baselines. Verify public metadata and map assets. | Archive validation and UI checks pass. Cover camera restoration, click/drag classification, responsive bounds and playback. |
| **1 · Shared engine adapter** | Add a small React build for chrome. Cut an adapter around existing scene commands in `main.js`. Build Frost/Tailwind and Lenso/StyleX as separate loadable presentations. Keep the current site available for parity. | Both kits issue the same commands on the real canvas. Re-rendering chrome leaves the renderer and media controller mounted. |
| **2 · Editorial landing** | Build the responsive landing, supplied map, route data/overlay and GSAP hand-off to the stage. Bring in event photographs when supplied. | Start works before or during route playback, on keyboard and touch, and with reduced motion. Approved route and photos can be supplied as data. |
| **3 · Panels and notes** | Implement Filter/Layout, Notes, About, mobile sheets and desktop inspectors. Add dated records and view bookmark serialization. | The same view, filters, and notes survive kit switch, breakpoint change and reload. Pose restoration is verified against the real camera. |
| **4 · Detail routes and motion** | Implement label/video route shells and shared focus transition. Integrate waveform, related playback, lookup and cross-links. | Deep link, cold load, refresh, Close and browser Back work from both details. In-app transitions avoid document reloads. |
| **5 · Tuning and release** | Connect editable preset JSON, validate fallback behaviours, compare on device, pick a default. | Signed-off interaction comparison, browser parity, working direct links and finished authoring flow. |
| **Parallel · Research** | Extend existing encoder benchmark, versioned publish and reviewed label artifacts. Run the experiments in the report. | Reproducible metrics, disagreement examples and annotation evidence before any public default change. |

## Shared state and scene boundary

React owns route and overlay presentation, CSS and focus. Three.js owns WebGL, picking, OrbitControls, scene transitions and media textures. Extract commands from the existing handlers, using a typed state snapshot and subscription for discrete UI events. Initial commands are `setContent`, `setLayout`, `setFilters`, `setColourise`, `fit`, `setOrbit`, `setMute`, `openFocus` and `restoreView`. Keep the animation loop and high-frequency camera events in the engine. Update the camera readout at a slower rate. Bridge the current tour and test anchors before moving HTML IDs.

| Content selector | Modes | Existing engine mapping |
|---|---|---|
| Video Embedding | Grid, Globe, Similarity, BEAMS | `video` plus `2d-grid`, `3d`, `2d-scatter`; BEAMS uses the current taxonomy Video layout. |
| Colour Data | Grid, Globe, Similarity, XY Axis | `video-pixel` plus `2d-grid`, `3d`, `2d-scatter`, `xy-axis`. Existing Analysis stays accessible from the Colour Layout tab or About. |
| Labels | Grid, Globe, Similarity | `label` plus `2d-grid`, `3d`, `2d-scatter`. |

Default is **Globe**. Retain the selected mode if supported by the destination content type. Colour XY Axis → Labels falls back to Globe. For **Similarity**, start with existing 2D scatter plus the active representation's own edge highlight on hover or focus. Evaluate keeping the BEAMS Keyword subview in the Layout tab. Retain durable view settings keyed by content and layout.

Compute `viewDirty` from user pan, zoom or manual rotation outside a small tolerance. Auto-orbit and renderer frames leave it unchanged. Fit uses the real rectangle available to view while panels are open. Feed explicit insets from the chrome into existing camera and focus code. If the canvas itself becomes smaller, use its actual bounds consistently for pointer NDC, renderer dimensions, camera aspect and screen labels. Compare fit before/after opening panels, switch orientations, and verify Fit is repeat-safe.

## Screen and interaction specification

### 1 · Landing and entrance

- Desktop pairs a scrollable left story and sticky map on the right. On mobile, put the title and Start action first, then the map and route chapter. Use one primary action. Give the map a short text description and provide a readable route list when the real route arrives.
- Start with the supplied map and an overlay in its coordinate system. Author stops with stable IDs, order, normalized x/y, optional geographic coordinates, name, description, photo IDs and alt. Use a nested camera layer for the scroll-controlled path, pan and scale. Keep ambient sprite motion independent, with a small reusable pool. Preserve artwork attribution and consider a clean unlabelled map export for accessible responsive place names.
- Use approved event photos as editorial breaks. The prototype uses participant footage stills and placeholder route geometry. Show verified media counts. Establish evidence before publishing attendance, site area or precise map coordinates.
- Preload the minimum viable archive during story reading. Start works without scrolling the route. Pull back on the map as the globe resolves and grows, then slide the HUD groups in with a short stagger. Keep an actionable retry and thumbnail fallback for loading errors. In reduced motion, use a quick dissolve without camera travel.
- Use one motion owner for the route camera and scene hand-off; Motion handles React chrome. Avoid running a shape and its blur on the same changing compositor layer when it weakens glass.

### 2 · Desktop stage

- Static title top-left with CSS difference blend scoped to the stage and a plain or scrim-backed fallback. Keep the canvas full-screen beneath the chrome.
- Content selector uses an icon, current value, and accessible options. Show views inline while there is room; use the same options and selected state in a compact selector when width falls below the measured threshold. Filter, Notes and About start as an icon cluster and expand out of the trigger into the inspector.
- Hover populates the lower-left HUD. Make visible content selectable through keyboard and assistive technology. Preserve archive provenance and the existing tour hooks. Keep non-interactive overlays transparent to picking.
- Bottom-right Fit becomes available after a real camera change. Orbit starts/pauses only in compatible layouts. Nav morphs into existing pan, zoom and Fit controls with labelled actions. Mute is a master playback preference. Hover previews remain muted and one active stream can produce audible playback.

### 3 · Mobile stage and panels

- Omit title. Put Content upper left, Filter and More upper right, view controls lower left, and conditional Fit lower right above safe areas. More provides Mute, Notes and About. Add Orbit here as suggested by the annotation in the sketch. Mobile has no Nav cluster.
- Sheets close with X, swipe and keyboard dismissal. Use a partial detent for live filter context and a taller detent for typing and reading. Ensure scrollable content, inputs and the note editor remain usable without accidental dismissal. Desktop shares the content and state in a right-hand panel. Verify focus return and breakpoint changes while a panel is open.

**Filter.** Filter and Layout are tabs within the panel. Two Source cards are nullable single-select; the same card deselects. BEAMS letters only navigate keyword sections. Multi-select keywords across tabs using **OR within labels, AND across source/keywords/date**. Each section has its own reset. Source/Label Colourise shares one enum, `none | source | category`, where selecting one replaces the other. For multi-category works use the existing primary category for tint in the first pass and make the category legend clear. For Labels, apply source and date to the associated video membership and label displayed counts. Provide a clear empty state. Date range uses an ordered series of verified ISO dates, live endpoints and an explicit way to include undated assets. The walk is documented as 20 July 2025. The public index has no generation date, so leave it pending until the provenance is verified. Layout surfaces only controls meaningful to the current mode. Reuse the existing XY fields, view settings and similarity thresholds; retain a link to Colour Analysis.

**Notes.** Four tabs (All, Embedding, Colour, Labels) select views of one ordered collection. Reorder with drag handles and keyboard controls. Numbers follow global order. Show scroll-to-top after scrolling. Launch the composer from Add with a snapshot bar, multiline editor and submit. Freeze the snapshot when composing, retain drafts, and keep the submit in reach with keyboard-safe sizing. Save UTF‑8 plain text and render with line breaks. Include a Restore View action on each saved item. Start with local authoring plus JSON export/import as the baseline. Add static publication for approved notes and an authenticated editor only if cross-device or collaborative authoring is in scope. The visual prototype stores notes in the browser.

| Note property | Proposed contract |
|---|---|
| Identity and text | Stable note UUID, schema version, body, created/updated timestamps, order. |
| View | Content type, mode, projection and artifact version, camera world position (x/y/z), target, zoom and orbit state. |
| Context | Filter snapshot with stable label IDs, colourise mode, XY axis IDs if applicable, optional selected item. |
| Restore | Resolve the intended artifact and layout, then apply filter and pose as one command. If an artifact was retired, restore to a compatible fitted view and state the limitation. |

Preserve note data during future migrations. Keep ordering stable when switching filtered note tabs. On cross-device restore, apply world coordinates and then account for usable viewport bounds. If editor sync is introduced, specify conflicts and retry behaviour before allowing concurrent reorder.

### 4 · Video and label detail

- **Label desktop.** Zoom into the selected label on the left, with an optional gentle wiggle/soft merge and a dimmed stage. Right side shows tagged video tiles, then metadata/specs and three related words with similarity bars. Previews use one shared muted player. Select any video or neighbour to open its detail.
- **Label mobile.** Stack the title, specs and neighbours. Video tiles use a horizontal, scroll-snapped strip that still supports keyboard navigation. Allow the hero to reflow around long Traditional Chinese/English terms.
- **Video desktop and mobile.** Large hero playback, tags under 「最油麻地的」, columnated specs and three related videos. The responsive mobile layout stacks playback, tags, specs and neighbours. Close, About and Mute remain available without obscuring the hero. Use the active metric for related clips (CLIP in Video, pixel features in Colour, a labelled Video default for direct or Label entry). Human labels and machine detections have independent provenance.
- **Backdrop.** Reuse the existing luminance/waveform logic from `video-scopes.js`, sampling only the decoded hero frame at a bounded resolution and throughput. Animate sparse grain/displacement underneath an ink scrim. Provide a fallback derived from the poster when playback, CORS or shader support fails. The label background can use a muted contour field with a few actual graph links; keep decorative contours separate from measured connections. For accessible detail styling, preserve solid text for the undistorted word and metric descriptions for the bars.
- **Navigation.** Use `/explore/video/<slug>--<id>` and `/explore/label/<slug>--<id>` resolved by stable ID and tolerant of older slugs. Wire the Pages static-shell fallback so direct loads, refreshes and old links resolve. Preserve the stage renderer through navigation. Animate hero transform and then fade/slide secondary content; related detail-to-detail changes reuse the layout. Restore the pre-detail pose and focus on close. Browser Back traverses visited entries. A cold detail entry has a sensible Explore close target. The prototype uses local hash URLs.

## Tweakpane

Put an explicitly opened editor/study pane above the stage and lazy-load it. Store named JSON presets for Frost/Lenso, including reset, export and validated import. Keep editor tuning independent of user preferences like audio mute. In the prototype, **Tune → Label & waveform** lets you try **Wiggle**, **Soft merge** and **Still** using a label detail; the final tuning choice stays with you.

| Folder | Bindings to wire |
|---|---|
| Map | Camera zoom, damping, hold, route position, photo count/cadence/lifetime/travel/tilt and route stroke. |
| Entrance and overlay | Pull-back scale, stage reveal scale, duration, HUD distance and stagger, spring damping, focus entrance. |
| Glass and contrast | Fill, blur, tint, saturation, rim, text scrim, blend fallback, reduced-transparency preset. |
| Stage | Orbit speed and idle delay, Fit bounds, thumbnail scale/spread, similarity threshold and dim strength. |
| Labels | Effect type, amplitude, frequency, blur/threshold, merge duration, active count and reduced-motion path. |
| Detail backdrop | Waveform intensity, sampling budget, distortion, grain, tint, text scrim, label contours. |

The prototype exposes transition time, blur/fill, Lenso tint, orbit speed, map zoom/photo float settings, label effects and backdrop strength. Other bindings are tied to production engine parameters and are listed here so they can be implemented at the same time as the behaviour.

## Quality and decision gates

1. Exercise all 11 content/layout combinations and shared fallback rules. Review the desktop view bar and selector at 320, 390, tablet and desktop widths, with the longest English and Traditional Chinese strings. Compare hover affordances with touch. Verify panel hand-off, exclusive Colourise and accessible field focus.
2. Test Fit, notes and routing together: move the camera, save a note, open a clip and follow a label, return via Back and Close, restore the bookmark. Verify a direct link, stale slug, missing record, inherited audio/mute, loaded research artifact and artifact fallback.
3. Profile actual WebGL on a phone and laptop. Measure frame times and long tasks with full archive, one inspector and the live waveform. Cap blur area, shader load and poster decoding. Enforce reduced motion and reliable contrast on bright moving footage. Test iOS dynamic viewport, keyboard and touch sheet dismissal on hardware.
4. Run existing unit tests, `validate:committed`, and browser parity for welcome/tour, analysis, XY Axis, focus, playback/scopes, colourisation, UI Kit and Fit. Add regression checks for the state matrix, notes and detail history. Host both kit builds against the same R2/Pages origin contracts before making a final kit choice.
5. Keep researched outputs versioned and separate in the data layer. A reviewed detection can contribute to future label filters and detail evidence. Preserve author's labels and current embedding IDs so older notes and links stay usable. The investigation report specifies the gates for changing the default model or publishing machine labels.

## Production inputs to resolve

Confirm the route order and approved photographs/attribution; generation date(s) and exact meaning of those dates; and whether curatorial note editing must sync or publish. Confirm the proposed Similarity mapping, BEAMS Keyword access, and location of the existing Colour Analysis chart so these remain discoverable in the tighter chrome.
