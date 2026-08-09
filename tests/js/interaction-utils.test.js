import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DEFAULT_DETAIL_INTERACTION_MODE,
  DETAIL_INTERACTION_MODES,
  canOpenPopover,
  crosshairVisibleForState,
  getCrosshairPreference,
  getDetailInteractionPreference,
  hoverDetailVisibleForState,
  isPointerDrag,
  panDirectionForKey,
  setDetailInteractionPreference,
  shouldPauseOrbitForHover,
  syncBillboardQuaternions,
} from '../../site/assets/js/interaction-utils.js';

test('pointer movement beyond the threshold is treated as a drag', () => {
  assert.equal(isPointerDrag({ x: 10, y: 10 }, { x: 14, y: 13 }, 6), false);
  assert.equal(isPointerDrag({ x: 10, y: 10 }, { x: 17, y: 10 }, 6), true);
});

test('popover opening requires modal detail mode plus a canvas tap', () => {
  assert.equal(canOpenPopover({
    isTap: true,
    targetIsCanvas: true,
    modalOpen: false,
    detailMode: 'modal',
  }), true);
  assert.equal(canOpenPopover({
    isTap: true,
    targetIsCanvas: true,
    modalOpen: false,
    detailMode: 'hover',
  }), false);
  assert.equal(canOpenPopover({
    isTap: true,
    targetIsCanvas: true,
    modalOpen: false,
  }), false);
  assert.equal(canOpenPopover({
    isTap: false,
    targetIsCanvas: true,
    modalOpen: false,
    detailMode: 'modal',
  }), false);
  assert.equal(canOpenPopover({
    isTap: true,
    targetIsCanvas: true,
    modalOpen: true,
    detailMode: 'modal',
  }), false);
  assert.equal(canOpenPopover({
    isTap: true,
    targetIsCanvas: false,
    modalOpen: false,
    detailMode: 'modal',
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

test('crosshair preference survives storage failures with a safe fallback', () => {
  const storage = {
    getItem: () => 'true',
    setItem: () => {},
  };
  assert.equal(getCrosshairPreference(storage, false), true);
  assert.equal(getCrosshairPreference(null, false), false);
  assert.equal(getCrosshairPreference({
    getItem: () => {
      throw new Error('storage disabled');
    },
  }, true), true);
});

test('crosshair is hidden when modal, welcome, or coarse-pointer state is active', () => {
  assert.equal(crosshairVisibleForState({
    enabled: true,
    modalOpen: false,
    welcomeOpen: false,
    coarsePointer: false,
  }), true);
  assert.equal(crosshairVisibleForState({
    enabled: true,
    modalOpen: true,
    welcomeOpen: false,
    coarsePointer: false,
  }), false);
  assert.equal(crosshairVisibleForState({
    enabled: true,
    modalOpen: false,
    welcomeOpen: true,
    coarsePointer: false,
  }), false);
  assert.equal(crosshairVisibleForState({
    enabled: true,
    modalOpen: false,
    welcomeOpen: false,
    coarsePointer: true,
  }), false);
});

test('detail interaction modes default to hover and persist safely', () => {
  assert.deepEqual([...DETAIL_INTERACTION_MODES], ['hover', 'modal']);
  assert.equal(DEFAULT_DETAIL_INTERACTION_MODE, 'hover');
  assert.equal(getDetailInteractionPreference(null), 'hover');
  assert.equal(getDetailInteractionPreference({
    getItem: () => 'modal',
  }), 'modal');
  assert.equal(getDetailInteractionPreference({
    getItem: () => 'nope',
  }), 'hover');
  assert.equal(getDetailInteractionPreference({
    getItem: () => {
      throw new Error('storage disabled');
    },
  }, 'modal'), 'modal');

  const written = [];
  const mode = setDetailInteractionPreference({
    setItem: (key, value) => written.push([key, value]),
  }, 'modal');
  assert.equal(mode, 'modal');
  assert.deepEqual(written, [['ui.detailInteraction', 'modal']]);
  assert.equal(setDetailInteractionPreference({
    setItem: () => {
      throw new Error('storage disabled');
    },
  }, 'hover'), 'hover');
});

test('hover detail HUD is hidden during modal, welcome, or tour', () => {
  assert.equal(hoverDetailVisibleForState({
    enabledByMode: true,
    hasTarget: true,
    modalOpen: false,
    welcomeOpen: false,
    tourActive: false,
  }), true);
  assert.equal(hoverDetailVisibleForState({
    enabledByMode: false,
    hasTarget: true,
    modalOpen: false,
    welcomeOpen: false,
    tourActive: false,
  }), false);
  assert.equal(hoverDetailVisibleForState({
    enabledByMode: true,
    hasTarget: false,
    modalOpen: false,
    welcomeOpen: false,
    tourActive: false,
  }), false);
  assert.equal(hoverDetailVisibleForState({
    enabledByMode: true,
    hasTarget: true,
    modalOpen: true,
    welcomeOpen: false,
    tourActive: false,
  }), false);
  assert.equal(hoverDetailVisibleForState({
    enabledByMode: true,
    hasTarget: true,
    modalOpen: false,
    welcomeOpen: true,
    tourActive: false,
  }), false);
  assert.equal(hoverDetailVisibleForState({
    enabledByMode: true,
    hasTarget: true,
    modalOpen: false,
    welcomeOpen: false,
    tourActive: true,
  }), false);
});

test('hover mode pauses 3D auto-rotate while a target is active', () => {
  assert.equal(shouldPauseOrbitForHover({
    detailMode: 'hover',
    layout: '3d',
    autoRotate: true,
  }), true);
  assert.equal(shouldPauseOrbitForHover({
    detailMode: 'modal',
    layout: '3d',
    autoRotate: true,
  }), false);
  assert.equal(shouldPauseOrbitForHover({
    detailMode: 'hover',
    layout: '2d-grid',
    autoRotate: true,
  }), false);
  assert.equal(shouldPauseOrbitForHover({
    detailMode: 'hover',
    layout: '3d',
    autoRotate: false,
  }), false);
});

test('WASD and arrow keys map to the existing pan directions', () => {
  assert.equal(panDirectionForKey('w'), 'up');
  assert.equal(panDirectionForKey('W'), 'up');
  assert.equal(panDirectionForKey('ArrowUp'), 'up');
  assert.equal(panDirectionForKey('s'), 'down');
  assert.equal(panDirectionForKey('ArrowDown'), 'down');
  assert.equal(panDirectionForKey('a'), 'left');
  assert.equal(panDirectionForKey('ArrowLeft'), 'left');
  assert.equal(panDirectionForKey('d'), 'right');
  assert.equal(panDirectionForKey('ArrowRight'), 'right');
  assert.equal(panDirectionForKey('Enter'), null);
  assert.equal(panDirectionForKey(null), null);
});
