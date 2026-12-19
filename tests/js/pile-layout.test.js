import assert from "node:assert/strict";
import test from "node:test";

test("folder hover keeps each print irregular and lifts it out of its pocket", async () => {
  const { folderCardPose, pileLookDefaults, videoTiltAt } = await import(
    "../../site/assets/js/pile-layout.js"
  );
  const size = { width: 20, height: 33 };
  const rest = folderCardPose("a", 0, size, 1, pileLookDefaults);
  const hover = folderCardPose("a", 0, size, 1.9, pileLookDefaults);
  assert.ok(hover.y > rest.y);
  assert.notDeepEqual(
    hover,
    folderCardPose("b", 1, size, 1.9, pileLookDefaults),
  );
  assert.deepEqual(videoTiltAt(0.5, 0.5, 8), { x: 0, y: -0 });
  assert.ok(videoTiltAt(1, 1, 8).y < 0);
});
