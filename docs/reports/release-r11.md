# Réel r11 · Walking map

> Historical project record. See the [current documentation](../index.md) for setup and deployment.

One map plane positions the artwork, all ten stops, route, walker and six archive previews. CSS centres the plane against the map viewport. Scroll progress drives the camera relative to this origin. The camera limits travel using the rotated viewport corners. This removes the overlapping fallback map and competing offsets from the previous release.

The route follows the aspect ratio of the artwork. The completed path ends at the moving marker, including during reverse scrolling. With reduced motion, the stationary map keeps all the markers and preview buttons while the route updates with reading position.

Hover, focus or tap a frame to preview its clip in colour. The hosted and static editions stream media. The single-file edition uses stills for these six records. See the [route guide](../route-guide.md) for the stop coordinates, passages and camera settings.

Run `npm run build:sites` and `node scripts/check_map.mjs` to exercise the hosted bundle locally. This test counts markers inside the map viewport, checks the completed path against the moving marker, scrolls back to the beginning and uses a local WebM fixture for mouse and touch previews.
