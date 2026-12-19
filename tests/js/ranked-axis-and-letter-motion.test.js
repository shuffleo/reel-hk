import assert from "node:assert/strict";
import test from "node:test";
import {
  applyRankedXyCoordinates,
  rankedFeatureTicks,
} from "../../site/assets/js/pixel-xy-axis.js";
import {
  glyphsFor,
  letterProfile,
  sampleLetter,
  letterMotionDefaults,
} from "../../site/assets/js/letter-motion.js";

test("ranked axes display measured quartiles and real extremes for the visible cohort", () => {
  const values = [-4, 5, 12, 18, 92];
  const clips = values.map((value, i) => ({
    id: String(i),
    pixelFeatures: { amount: value },
  }));
  clips.push({ id: "missing", pixelFeatures: { amount: null } });
  const axes = { x: "amount", y: "amount" };
  applyRankedXyCoordinates(clips, axes);
  assert.deepEqual(rankedFeatureTicks(clips, axes.x), values);
  assert.deepEqual(
    rankedFeatureTicks(clips.slice(1, -1), axes.x),
    [5, 10.25, 15, 36.5, 92],
  );
  assert.deepEqual(rankedFeatureTicks([], axes.x), [
    null,
    null,
    null,
    null,
    null,
  ]);
  assert.deepEqual(
    rankedFeatureTicks([{ pixelFeatures: { amount: 0 } }], axes.x),
    [0, 0, 0, 0, 0],
  );
  assert.deepEqual(clips.at(-1).coordinatesXy, [0, 0]);
  assert.deepEqual(clips[0].coordinatesXy, [-0.5, -0.5]);
});

test("character motion is seeded, individual, continuous and can come to rest", () => {
  assert.deepEqual(glyphsFor("油e\u0301👩‍🎨"), ["油", "e\u0301", "👩‍🎨"]);
  const a = letterProfile("人人", 0);
  const b = letterProfile("人人", 1);
  assert.deepEqual(a, letterProfile("人人", 0));
  assert.notDeepEqual(a, b);
  const settings = { ...letterMotionDefaults, intensity: 0.56, goo: "Wiggle" };
  const pose = sampleLetter(a, 9, settings, 0);
  assert.notDeepEqual(pose, sampleLetter(b, 9, settings, 0));
  assert.notDeepEqual(
    pose,
    sampleLetter(a, 9, { ...settings, letterStretch: 0 }, 0),
  );
  assert.notDeepEqual(pose, sampleLetter(a, 9, settings, 1));
  assert.ok(Math.abs(pose.y - sampleLetter(a, 9.001, settings, 0).y) < 0.1);
  assert.deepEqual(sampleLetter(a, 9, { ...settings, intensity: 0 }, 0), {
    x: 0,
    y: 0,
    rotation: 0,
    stretch: 0,
  });
});
