# Edit the Yau Ma Tei route

The production route follows the supplied workshop itinerary from Lok Dei Culture, through Shanghai Street and the temple, to the Fruit Market and back. The organiser call at Yau Ma Tei Station Exit C appears in the first passage. The map artwork does not mark Exit C or the Ferry Street footbridge, so the UI does not add fabricated pins at those locations.

| Time | Passage ID | Map focus |
| --- | --- | --- |
| 16:30 | `start` | LOKDAY · 38 Portland Street |
| 16:45 | `red-brick` | Red Brick Building |
| 16:45–16:55 | `portland` | Portland Street · Man Ming Lane Rest Garden |
| 16:55 | `shop` | Sze Cheung Ho · conversation with the owner |
| 17:10–17:25 | `mido` | Mido Café |
| 17:25 | `temple` | Tin Hau Temple |
| 17:35–17:55 | `garden` | Prosperous Garden |
| 17:35–17:55 | `cinema` | Broadway Cinematheque (map only) |
| 17:55 | `bridge` | Ferry Street footbridge |
| 18:00–18:15 | `market` | Fruit Market |
| 18:20–19:10 | `return` | Back at LOKDAY |
| after | `archive` | After the event |

The line follows the workshop sketch and the dark streets of the supplied artwork. It is a hand trace, without GPS measurements. The hand-drawn crossings take precedence over the street shading. Keep the loop inside Tin Hau Temple, the path through Prosperous Garden to Broadway Cinematheque and the crossing inside the Fruit Market. The temple hold of 0.20 keeps the walker in place for the first fifth of the following scroll interval. The outbound path resumes on the west side of the loop.

Each passage references a zero-based `stop` in map-stops.json. The ring identifies a place, while the moving dot follows the route. Portland Street and Mido are nearby references. The bridge has no supplied marker and uses null. Shared times indicate filming windows. The photos document the workshop and are not geotagged to the stops.

## Content and map editing

- [app/journey.json](../app/journey.json) stores passage IDs, time, English content, destination points, incoming waypoints and WGS84 `geo` pairs. Edit [journey.zh-Hant.json](../app/locales/journey.zh-Hant.json) under the same IDs for the Traditional Chinese text. The map readout interpolates those coordinates as the walk moves.
- [app/map-stops.json](../app/map-stops.json) contains the nine marker positions measured from the annotated map. [app/map.webp](../app/map.webp) uses the supplied clean background so both languages stay typeset in the browser.
- Coordinates are percentages of the full image from its upper-left corner. A waypoint belongs to the destination passage. Add `waypoints` to steer between one stop and the next. The first passage uses an empty list.
- `zoom` is relative to resting size. `bearing` rotates in screen degrees, clockwise positive. `pitch` tilts around the horizontal axis. The map reaches a stop as the matching passage moves through the story pane. Reduced Motion shows the route without the moving camera.
- About copy and reading titles are in [archive.json](../app/locales/archive.json). [About.jsx](../app/About.jsx) owns the external links and reads the 35 initial keywords from the curated BEAMS taxonomy.
- Floating map stills come from the archive. Chapter photos live in `site/assets/images/workshop/`; set `photo` to override `<id>.jpg` or to `null` to omit the image. A `mapOnly` entry stays in the camera and footstep route without rendering a chapter.

Adjust zoom, catch-up speed, footstep size, stop-marker style and floating image timing in Tweakpane's landing map group. Update the JSON to change the defaults for everyone. Footsteps follow the same hand-traced path as the hidden geometry line.

## Route checks

Run `npm run test:js`, then `npm run build:sites` and `node scripts/check_map.mjs` with Playwright Chromium. The browser checks step through all passages forwards and backwards, verify the active marker and photo, and compare the walker to the drawn path. Preview playback in the test uses the bundled sample.

Replacement gallery images include the supplied Red Brick Building photo, the former Mido image (Portland), R0001031 (Mido), R0001039 (Prosperous Garden) and R0001044 (Fruit Market).
