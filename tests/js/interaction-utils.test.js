import test from 'node:test';
import assert from 'node:assert/strict';

import {
  canOpenPopover,
  isPointerDrag,
  syncBillboardQuaternions,
} from '../../site/assets/js/interaction-utils.js';

test('pointer movement beyond the threshold is treated as a drag', () => {
  assert.equal(isPointerDrag({ x: 10, y: 10 }, { x: 14, y: 13 }, 6), false);
  assert.equal(isPointerDrag({ x: 10, y: 10 }, { x: 17, y: 10 }, 6), true);
});

test('popover opening requires a canvas tap and never a drag or modal state', () => {
  assert.equal(canOpenPopover({
    isTap: true,
    targetIsCanvas: true,
    modalOpen: false,
  }), true);
  assert.equal(canOpenPopover({
    isTap: false,
    targetIsCanvas: true,
    modalOpen: false,
  }), false);
  assert.equal(canOpenPopover({
    isTap: true,
    targetIsCanvas: true,
    modalOpen: true,
  }), false);
  assert.equal(canOpenPopover({
    isTap: true,
    targetIsCanvas: false,
    modalOpen: false,
  }), false);
});

test('video billboards copy the camera quaternion', () => {
  const copied = [];
  const camera = { quaternion: { id: 'camera' } };
  const objects = [
    { quaternion: { copy: (value) => copied.push(value) } },
    { quaternion: { copy: (value) => copied.push(value) } },
  ];

  syncBillboardQuaternions(objects, camera);

  assert.deepEqual(copied, [camera.quaternion, camera.quaternion]);
});
