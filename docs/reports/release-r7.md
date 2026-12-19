# Réel r7

> Historical project record. See the [current documentation](../index.md) for setup and deployment.

The same React shell and existing Three.js scene power both the archive and a locally imported dataset. The local adapter lives at `app/local-dataset.js`. It prepares one representative frame in Chrome, computes the available colour features, and emits the same media, label and relationship records the engine already consumes. The Python service adds optional model-generated terms with downloadable evidence. See [Dataset Lab](../dataset-lab.md) for running the service and preparing a custom dataset.

## Motion and presentation

| Control | Behavior |
| --- | --- |
| Performance → Filter easing | Glide, Spring and Gather change how surviving records move to their new layout. Filtered globes distribute the remaining records around their own center. |
| Performance → Exit duration | Changes the GSAP retreat and fade duration for outgoing records. |
| Performance → Ink style and intensity | Liquid ink, Echo and Prism change the glyph rendering in the label stage and detail text. |
| Performance → Label backdrop | Three fields derived from the selected word: etched glyphs, scan strips and vortex. |
| Existing pile, map, letter and similarity controls | Tune folder opening, pointer tilt, scroll-camera travel, per-character timing and similarity links independently. |

The landing’s map is fitted and animated in the bounds of the map pane. Start waits for the archive’s thumbnails and tries to preload three participant clips and three generated clips. A bounded wait keeps the gallery available if a clip fails. Remaining clips stream on demand.

Detail navigation uses a fixed overlay that carries the selected label or thumbnail between its origin and destination. When a preview video is already playing, the overlay can carry its current frame. The archive still supports hash deep links. A reduced-motion preference skips spatial transitions.

## Verification

- Chromium covered map centering, touch loading progress, video preview and pointer tilt, local collection import, filter compaction and cleanup, detail-to-detail flights, and return to the stage. The file-only browser run covered local Lab import and the embedded archive clip with the network disabled.
- The media Worker returned range responses for a generated clip and a participant clip from the archive origin.
- The separate CPU service ran RAM++, Grounding DINO and Places365 on the archive’s sample WebM and still. The [r7 report](../inference/dataset-lab-sample-r7.json) preserves frame and model evidence.
