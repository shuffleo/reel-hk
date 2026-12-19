# Réel interface revision

> Historical project record. See the [current documentation](index.md) for setup and deployment.

## Stage

The previous production buffer used CSS pixels as render pixels. This made video textures and label sprites visibly softer than HTML controls on dense displays. The renderer now uses the display pixel ratio, with a default cap of 2× and a 5.4 megapixel budget. Tweakpane exposes the cap. The original poster pixels and decoded WebM still determine detail when zoomed past the source resolution.

Archived thumbnails now share textures across the video and colour spaces and across BEAMS instances. Video and colour also keep the same mesh objects when switching between those two content types. Labels keep their textures while the requested size is unchanged. The scene skips work for empty similarity overlays, and hover data updates only the readout. The default layout tween is 320 ms. The separate entry transition stays longer. Both layout and camera respond to the same view commit, and a new view retargets the scene from its current pose.

The desktop readout and record details reuse the original hover metadata formatter. Video details also restore the old waveform, RGB parade, vectorscope and histogram and an autoplaying, looping player without native controls. Related scores use the original threshold, with up to three neighbours. The persistent mute control remains available.

## BEAMS piles

The BEAMS workspace uses the original Three.js planes, archive clips, preview pipeline, raycaster and camera. Each label has a stable arrangement of slightly offset cards. Up to four top cards appear in a closed pile. Hovering gently fans the pile. Selecting its translucent label or cards unfolds the full group into a camera-fitted grid. Empty-space click, Escape or Close pile restores the previous angle. An individual expanded clip supports hover playback and linked detail.

On desktop all five BEAMS groups can be seen together. On mobile a group picker gives the active group room. Browse records provides keyboard access to stacks and a clip list is available after expansion. Filters restrict which clips enter each pile.

## Motion and material

Only the shared glass layers morph between control groups, compact view switching and the desktop panel. Toolbar icons hold their size. The content selector stays anchored. Active filtering and orbit get persistent pressed states. Similarity reserves width for its icon, text and padding. A filter panel now opens directly to its filters.

BEAMS colours mark labels. DOM words have a real alpha-threshold goo effect, asynchronous letter motion and a short hover response. Canvas labels share the same colour palette and use a texture deformation shader with different motion for each word. The detail backdrop samples contours from the text’s rasterized glyphs in a separate WebGL2 layer. Tweakpane controls intensity, colour, goo, drift and contour density. If WebGL2 is unavailable for that layer, the underlying heading and controls still render.

Motion references include [GSAP quickTo](https://gsap.com/docs/v3/GSAP/gsap.quickTo%28%29/), [GSAP Flip](https://gsap.com/docs/v3/Plugins/Flip/), the [stacked card fan reference](https://gsap.brxprod.com/effects/) and the [Lenso Photos toolbar](https://ui.lenso.dev/en/docs/react/templates/photos/).

## Settings and route handoff

The current view’s original size, spacing, column, scatter and similarity controls are under its Tweakpane folder. The rendering folder includes zoom, pan step, pose copy, crosshair and orbit speed. Colour data with XY axis makes its axes available there. Per-view values still use the original storage format.

The landing now has five project passages and a visible route. Each passage is paired with a point, intermediate turns and camera settings. Follow [route-guide.md](route-guide.md) to revise it.
