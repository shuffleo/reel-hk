# Interface refinement

> Historical project record. See the [current documentation](index.md) for setup and deployment.

## Colour data and the XY chart

Filter opens on entry into XY mode. Axis selectors sit at the top and include descriptions for the 77 measurements in the archive. The chart shows relative rank among the currently visible clips. Dense points are separated in two directions within the plot, with a stable order for tied values. A position on this chart shows relative standing and approximate proximity after thumb spacing. Use the hover readout for the original measured values.

The orbit, zoom, pan and fit controls share the scene camera. Selecting a note restores its saved view with a short stage transition, and the Notes panel stays open. Opening a clip or a word from the stage transfers its on-screen position and scale to the detail view. Reduced-motion users receive immediate positioning.

## Glass and connection controls

The Tweakpane Glass and timing folder adjusts the dark veil, blur and amount of frost. Soft inset highlights and a tinted blur keep the controls readable over photography. The implementation uses the browser backdrop and Lenso widgets. The two references were useful for the separate optical and content layers. [Liquid glass in CSS and SVG](https://medium.com/ekino-france/liquid-glass-in-css-and-svg-839985fcb88d) · [Liquid Glass reference](https://github.com/nikdelvin/liquid-glass)

Connection lines offers Hairline, Slime and Transmission. Slime adds small irregular bends and thickness changes. Transmission adds moving highlights along the existing relationship. Thickness, opacity and speed are adjustable. Motion pauses under a reduced-motion preference. The effects share one Three.js shader and leave relationship selection to the existing similarity code. [Three.js ShaderMaterial](https://threejs.org/docs/#api/en/materials/ShaderMaterial)

## Locale and settings files

English and Traditional Chinese use stable keys in `app/locales/en.json` and `app/locales/zh-Hant.json`. The translated walk copy is keyed by passage ID in `app/locales/journey.zh-Hant.json`. Axis feature IDs stay stable in `app/axis-features.js`. Archive terms, recorded titles and note text are content in their saved language. Browser language preference is retained locally. Interface icons come from Lucide React and the native Lenso control indicators.

Export settings downloads versioned JSON with appearance controls, saved per-view layout preferences, camera controls and the current axis definitions. Reset settings restores those controls to their defaults. The archive and any saved notes are outside that settings file.
