# Réel r9

> Historical project record. See the [current documentation](../index.md) for setup and deployment.

## Walking route and media

The artwork map fills the right column on desktop and the map viewport on mobile. The background, route path and stops use the same coordinate plane, so they stay registered as the camera zooms and turns. Small screens crop the outer map margins. The app can use other cartography, but this implementation uses the supplied raster already in the archive and works offline. Snazzy Maps styles would be an option for a future Google Maps renderer with a separate API setup.

Each route passage has a locally packaged workshop photo with English and Traditional Chinese descriptions. The source gallery filenames make the connection to the originals explicit. [Mixed Initiative workshop photo gallery](https://mixedinitiative.notion.site/Photo-Gallery-2379786d637a80b2a1dff3e038132a99)

| Route passage asset | Gallery original |
| --- | --- |
| `start.jpg` | `R0001010.jpg` |
| `red-brick.jpg` | `R0001020.jpg` |
| `shop.jpg` | `R0001018.jpg` |
| `commerce.jpg` | `R0001029.jpg` |
| `temple.jpg` | `R0001033.jpg` |
| `garden.jpg` | `R0001044.jpg` |
| `market.jpg` | `R0001050.jpg` |
| `return.jpg` | `R0001054.jpg` |

Small floating frames follow seeded, curving paths. Hover or focus restores the still's original colour and starts a muted preview when the clip is available. The file-only release includes one playable clip. [Route authoring worksheet](../route-guide.md)

## Stage and interface

- Hover dims neighbouring records with easing. Stationary connection lines are available under **Tune → Connection lines → Line style**. **Chromatic veins** stretches tributaries in the near-edge colours sampled from each record. **Spore flow** adds travelling pulses. **Hairline** supplies the quieter treatment. Thickness, speed and opacity remain adjustable.
- Stage-origin label details carry the captured WebGL letter silhouette to the detail hero and use it during the handoff. The return aims at the current stage glyph. The held image stays above the dimming layer. Direct links and related-label entries use the live detail lettering.
- Content type and View modes share a glass surface and the same material controls. Source buttons keep icon, label and count within their bounds. The collapsed Nav removes the outgoing controls at the start of the surface transition. Visible type in the production shell is sans serif.
- The XY selector uses Lenso's React Select. React updates the choice before the deferred Three.js chart rebuild, and the dropdown uses a single layer of blur. [Lenso UI](https://ui.lenso.dev/)

## Reading the detail dashboard

| Chart | What its position and shape describe |
| --- | --- |
| Brightness, saturation, contrast and edge density | The measured value is marked on a histogram with raw endpoints. The percentile uses midrank for ties. The comparison includes available video measurements in the loaded dataset. |
| Hue disc | Angle is circular mean hue and radius is median saturation. Values near the centre are muted. |
| Closest pair | The highlighted similarity is the strongest stored cosine edge for the record. The histogram uses the stored cosine edges in the same space. These edges represent a selected neighbourhood for the collection. |
| Related records | The dot shows each score on a shared cosine scale from −1 to +1. |

The [preview guide](../preview-formats.md) gives the entry point for each release format. The [r8 notes](release-r8.md) document the earlier filter layouts, BEAMS views and multilingual association work.
