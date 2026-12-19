# Réel r13

> Historical project record. See the [current documentation](../index.md) for setup and deployment.

## Walk

See the [route table](../route-guide.md). The landing follows the participant sketch through three interiors. Eleven illustrated passages share nine markers. The end of the story brings up both workshop recordings over the map. YouTube supplies the thumbnails, with the briefing and discussion photos as fallbacks. The videos require internet access. Offline exports include the fallback images.

## Art direction

Open Tune with the bottom-centre button. Under Top bar icons, each row previews three Lucide choices. The final row controls the mobile More menu. Changes apply immediately and persist in this browser. Choose Export settings to share the JSON with another developer.

Zoom limits by view groups 11 combinations by content type. The minimum runs from 10% to 100% and the maximum from 100% to 1500%. Fit stays at 100%. Set both to 100% to lock the distance. The 130% arrival motion respects the maximum. Percentages use the current fit distance after changes to the dataset, filter or viewport. The BEAMS camera settings affect the 3D pile and folder renderer. The alternate mind map, draggable desktop and scrolling index are DOM layouts without a camera.

The export stores limits under appearance as min_TYPE_MODE and max_TYPE_MODE. For example, max_pixel_xy affects Colour data / XY only. Icon names are stored as icon_KEY. Defaults are in app/state.js and app/toolbar-icons.jsx. The camera bridge lives in site/assets/js/main.js and the feathered ribbon shader in site/assets/js/connection-ribbon.js.

## Verification

Run npm run test:js and npm run build:sites, then node scripts/check_map.mjs and node scripts/check_r13.mjs with Playwright Chromium installed. Run npm run build and node scripts/check_r8.mjs for animated desktop checks. Run npm run portable and node scripts/check_offline_preview.mjs for the file-only build. The map check uses local preview media and verifies the iframe URL. Live YouTube playback depends on network and embedding permissions.
