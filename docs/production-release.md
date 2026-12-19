# Lenso production handoff · 16 December 2026

> Historical project record. See the [current documentation](index.md) for setup and deployment.

## Record transitions

The stage owns record coordinates. The shared flight overlay measures the current hero in screen pixels. On return, the scene briefly holds its camera and the destination tile, and the overlay travels from the visible detail object to that tile. A video uses its last decoded frame when available, with its poster as the fallback. The detail backdrop can fade while the travelling record stays opaque. Close, Escape, browser Back and backdrop dismissal share the same route lifecycle. A detail reached by deep link may have no visible stage item. In that case the app reveals the stage directly. Browser Reduce Motion also uses direct placement.

## XY chart

Axis ticks show minimum, first quartile, median, third quartile and maximum of the selected measure among the filtered clips. The middle values use linear interpolation between adjacent sorted observations. The axes remain rank-normalised. A fixed visual interval represents an equal number of ranks, and the underlying value interval can vary. Equal or missing observations remain centred when appropriate. The clip HUD retains the untransformed measurements.

## Character animation settings

Open **Tune → Label motion and detail**. Stage glyphs run in the Three sprite shader. Detail glyphs use the GSAP clock and individual transforms. Both split words by grapheme, so combining marks and joined emoji stay together. Every glyph has a deterministic phase, direction, amplitude and cadence. The base roll, slower accent, and spring can move independently.

| Setting | What it changes |
| --- | --- |
| Label motion intensity | Overall travel and deformation. The stage uses smaller travel than the detail hero. |
| Tempo | Speed of the underlying drift and accent. |
| Sideways drift and Lift and drop | Horizontal and vertical motion ranges. |
| Twist and Squash and stretch | Rotation and changes in glyph proportions. |
| Accent pulse | Strength of occasional movement within the base cycle. |
| Character variation | Difference in pace and reach among characters. |
| Hover spring | Size of the brief reaction to entering a label. |

**Still** freezes character motion. **Soft merge** changes the detail text's goo. The separate goo toggle controls the effect without removing movement. Settings export includes the eight new controls. This release leaves the model, archive media, and curated label indexes unchanged.

## Read next

[README](../README.md) · [Real media analysis](analysis-runbook.md) · [Production investigation](investigation.md) · [Production plan](implementation.md) · [Original design studies](reports/)

## Workshop content, BEAMS and Dataset Lab

- The supplied clean map and marker reference replace the earlier artwork with baked-in text. Locations and times follow the workshop itinerary. The connecting route is illustrative. About includes the workshop method, dataset context, BEAMS terms, recap videos, FAQ and selected readings in both interface languages.
- **Tune → Piles and hover** provides Archive folder and Label tab styles. Folder category colour, hover lift, spread, unstack duration, stagger and video tilt are adjustable. The pile keeps deterministic offsets per clip. The front pocket is drawn over the photos and backing. Hover draws photos out at uneven angles. Expansion carries the current photos into a centred grid with position-based stagger. The video responds to the position of the mouse. Touch and Reduce Motion omit the tilt.
- See the [Dataset Lab runbook](dataset-lab.md) for workstation and server setup, the upload API and real model test evidence. The existing [archive inference runbook](analysis-runbook.md) covers the curated 200-clip collection.
