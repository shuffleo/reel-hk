# Réel r10

> Historical project record. See the [current documentation](../index.md) for setup and deployment.

**Labels → BEAMS** follows Grid, Globe and Similarity. The same scene groups videos under their labels, with Folder, Mind map, Loose piles and Filmstrip index in Tune. Older BEAMS bookmarks in local notes migrate when the collection loads.

On screens wider than 720 CSS pixels, the artwork is centred in the viewport and the facts column scrolls independently. Narrow screens keep the vertical reading order and horizontal thumbnail strip. The strip reserves room for thumbnail lift and tilt. Label details omit the matching count and distribution panel. Video details keep their charts.

The landing frame of a label flight is live text. The transfer layer follows each character’s transform and uses the stage image during the transition. Hover springs and idle motion follow the existing Tune settings. Reduced motion and the Still preset disable animation.

Video transitions hold the visible frame until the incoming video has decoded or the fallback poster takes over. The return blends the playing frame into the destination thumbnail and draws the restored stage before removing the overlay.

Run the browser checks after building with the commands in the README. The checks in scripts/check_r8.mjs now cover the fixed hero during scrolling, the moving label glyphs, thumbnail overflow and all four BEAMS presentations together with the folder checks in scripts/check_r3.mjs.
