import test from 'node:test';
import assert from 'node:assert/strict';

import {
  COLORIZE_OVERLAY_OPACITY,
  COLORIZE_SOURCE_FILLS,
  COLORIZE_STORAGE_KEY,
  EXPLORE_MINIMIZED_STORAGE_KEY,
  FOCUS_MAX_NEIGHBORS,
  NAV_MINIMIZED_STORAGE_KEY,
  canEnterFocus,
  canExitFocusWithEscape,
  colorizeOverlayOpacity,
  colorizeOverlayVisible,
  colorizeToggleVisibility,
  crosshairVisibleForState,
  exclusiveColorizeMode,
  focusControlsLocked,
  focusTapAction,
  getColorizePreference,
  getCrosshairPreference,
  getPanelMinimizedPreference,
  hoverDetailVisibleForState,
  isPointerDrag,
  panDirectionForKey,
  restoreFocusScales,
  setColorizePreference,
  setPanelMinimizedPreference,
  snapshotFocusScales,
  shouldPauseOrbitForHover,
  syncBillboardQuaternions,
} from '../../site/assets/js/interaction-utils.js';

test('pointer movement beyond the threshold is treated as a drag', () => {
  assert.equal(isPointerDrag({ x: 10, y: 10 }, { x: 14, y: 13 }, 6), false);
  assert.equal(isPointerDrag({ x: 10, y: 10 }, { x: 17, y: 10 }, 6), true);
});

test('focus entry requires a canvas tap outside tour/welcome/focus', () => {
  assert.equal(canEnterFocus({
    isTap: true,
    targetIsCanvas: true,
  }), true);
  assert.equal(canEnterFocus({
    isTap: false,
    targetIsCanvas: true,
  }), false);
  assert.equal(canEnterFocus({
    isTap: true,
    targetIsCanvas: false,
  }), false);
  assert.equal(canEnterFocus({
    isTap: true,
    targetIsCanvas: true,
    tourActive: true,
  }), false);
  assert.equal(canEnterFocus({
    isTap: true,
    targetIsCanvas: true,
    welcomeOpen: true,
  }), false);
  assert.equal(canEnterFocus({
    isTap: true,
    targetIsCanvas: true,
    focusActive: true,
  }), false);
});

test('focus tap actions cover enter, transfer, and exit', () => {
  assert.equal(focusTapAction({
    focusActive: false,
    hitId: 'a',
  }), 'enter');
  assert.equal(focusTapAction({
    focusActive: false,
    hitId: null,
  }), null);
  assert.equal(focusTapAction({
    focusActive: true,
    hitId: 'center',
    focusCenterId: 'center',
    focusNeighborIds: ['n1'],
  }), 'exit');
  assert.equal(focusTapAction({
    focusActive: true,
    hitId: null,
    focusCenterId: 'center',
    focusNeighborIds: ['n1'],
  }), 'exit');
  assert.equal(focusTapAction({
    focusActive: true,
    hitId: 'n1',
    focusCenterId: 'center',
    focusNeighborIds: ['n1', 'n2'],
  }), 'transfer');
  assert.equal(focusTapAction({
    focusActive: true,
    hitId: 'other',
    focusCenterId: 'center',
    focusNeighborIds: ['n1'],
  }), 'exit');
});

test('focus locks controls and Escape can exit while focused', () => {
  assert.equal(focusControlsLocked(true), true);
  assert.equal(focusControlsLocked(false), false);
  assert.equal(FOCUS_MAX_NEIGHBORS, 3);
  assert.equal(canExitFocusWithEscape({ focusActive: true }), true);
  assert.equal(canExitFocusWithEscape({
    focusActive: true,
    tourActive: true,
  }), false);
  assert.equal(canExitFocusWithEscape({ focusActive: false }), false);
});

test('focus scale snapshots restore interrupted focus transforms', () => {
  const objects = [
    {
      userData: { id: 'a' },
      scale: {
        x: 2,
        y: 3,
        z: 1,
        set(x, y, z) {
          this.x = x;
          this.y = y;
          this.z = z;
        },
      },
    },
    {
      userData: { id: 'b' },
      scale: {
        x: 4,
        y: 4,
        z: 4,
        set(x, y, z) {
          this.x = x;
          this.y = y;
          this.z = z;
        },
      },
    },
  ];
  const snapshot = snapshotFocusScales(objects);
  objects[0].scale.set(20, 30, 10);
  objects[1].scale.set(40, 40, 40);
  restoreFocusScales(objects, snapshot);
  assert.deepEqual(
    objects.map(({ scale }) => ({ x: scale.x, y: scale.y, z: scale.z })),
    [
      { x: 2, y: 3, z: 1 },
      { x: 4, y: 4, z: 4 },
    ],
  );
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

test('crosshair is hidden when focus, welcome, or coarse-pointer state is active', () => {
  assert.equal(crosshairVisibleForState({
    enabled: true,
    focusActive: false,
    welcomeOpen: false,
    coarsePointer: false,
  }), true);
  assert.equal(crosshairVisibleForState({
    enabled: true,
    focusActive: true,
    welcomeOpen: false,
    coarsePointer: false,
  }), false);
  assert.equal(crosshairVisibleForState({
    enabled: true,
    focusActive: false,
    welcomeOpen: true,
    coarsePointer: false,
  }), false);
  assert.equal(crosshairVisibleForState({
    enabled: true,
    focusActive: false,
    welcomeOpen: false,
    coarsePointer: true,
  }), false);
});

test('explore and navigation panels default minimized for new users', () => {
  assert.equal(EXPLORE_MINIMIZED_STORAGE_KEY, 'ui.exploreMinimized');
  assert.equal(NAV_MINIMIZED_STORAGE_KEY, 'ui.navMinimized');
  assert.equal(getPanelMinimizedPreference(null, EXPLORE_MINIMIZED_STORAGE_KEY), true);
  assert.equal(getPanelMinimizedPreference({
    getItem: () => 'false',
  }, EXPLORE_MINIMIZED_STORAGE_KEY), false);
  assert.equal(getPanelMinimizedPreference({
    getItem: () => {
      throw new Error('storage disabled');
    },
  }, NAV_MINIMIZED_STORAGE_KEY, false), false);

  const written = [];
  assert.equal(setPanelMinimizedPreference({
    setItem: (key, value) => written.push([key, value]),
  }, NAV_MINIMIZED_STORAGE_KEY, false), false);
  assert.deepEqual(written, [['ui.navMinimized', 'false']]);
});

test('hover detail HUD is hidden during welcome or tour', () => {
  assert.equal(hoverDetailVisibleForState({
    hasTarget: true,
    welcomeOpen: false,
    tourActive: false,
  }), true);
  assert.equal(hoverDetailVisibleForState({
    hasTarget: false,
    welcomeOpen: false,
    tourActive: false,
  }), false);
  assert.equal(hoverDetailVisibleForState({
    hasTarget: true,
    welcomeOpen: true,
    tourActive: false,
  }), false);
  assert.equal(hoverDetailVisibleForState({
    hasTarget: true,
    welcomeOpen: false,
    tourActive: true,
  }), false);
});

test('hover mode pauses 3D auto-rotate while a target is active', () => {
  assert.equal(shouldPauseOrbitForHover({
    layout: '3d',
    autoRotate: true,
  }), true);
  assert.equal(shouldPauseOrbitForHover({
    layout: '3d',
    autoRotate: true,
    focusActive: true,
  }), false);
  assert.equal(shouldPauseOrbitForHover({
    layout: '2d-grid',
    autoRotate: true,
  }), false);
  assert.equal(shouldPauseOrbitForHover({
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

test('colorize source and category are exclusive preferences', () => {
  assert.equal(COLORIZE_STORAGE_KEY, 'ui.colorizeMode');
  assert.equal(COLORIZE_SOURCE_FILLS.AI, '#3d7eff');
  assert.equal(COLORIZE_SOURCE_FILLS.Human, '#f5d547');
  assert.equal(COLORIZE_OVERLAY_OPACITY, 0.6);
  assert.equal(exclusiveColorizeMode({
    sourceChecked: true,
    categoryChecked: false,
    changed: 'source',
  }), 'source');
  assert.equal(exclusiveColorizeMode({
    sourceChecked: true,
    categoryChecked: true,
    changed: 'category',
  }), 'category');
  assert.equal(exclusiveColorizeMode({
    sourceChecked: true,
    categoryChecked: true,
    changed: 'source',
  }), 'source');
  assert.equal(exclusiveColorizeMode({
    sourceChecked: false,
    categoryChecked: false,
    changed: 'source',
  }), 'off');

  const written = [];
  assert.equal(setColorizePreference({
    setItem: (key, value) => written.push([key, value]),
  }, 'category'), 'category');
  assert.deepEqual(written, [['ui.colorizeMode', 'category']]);
  assert.equal(getColorizePreference({
    getItem: () => 'source',
  }), 'source');
  assert.equal(getColorizePreference({
    getItem: () => 'both',
  }, 'off'), 'off');
});

test('colorize overlays are visible only when the matching video meshes exist', () => {
  assert.deepEqual(colorizeToggleVisibility('video', '3d'), {
    showColorizeSource: true,
    showColorizeCategory: true,
  });
  assert.deepEqual(colorizeToggleVisibility('video-pixel', '2d-grid'), {
    showColorizeSource: true,
    showColorizeCategory: true,
  });
  assert.deepEqual(colorizeToggleVisibility('video-pixel', 'xy-axis'), {
    showColorizeSource: true,
    showColorizeCategory: true,
  });
  assert.deepEqual(colorizeToggleVisibility('beams', 'video'), {
    showColorizeSource: false,
    showColorizeCategory: true,
  });
  assert.deepEqual(colorizeToggleVisibility('beams', 'keyword'), {
    showColorizeSource: false,
    showColorizeCategory: false,
  });
  assert.deepEqual(colorizeToggleVisibility('video-pixel', 'analysis'), {
    showColorizeSource: false,
    showColorizeCategory: false,
  });
  assert.deepEqual(colorizeToggleVisibility('label', '3d'), {
    showColorizeSource: false,
    showColorizeCategory: false,
  });
  assert.deepEqual(colorizeToggleVisibility('ui-kit', 'empty'), {
    showColorizeSource: false,
    showColorizeCategory: false,
  });
  assert.equal(colorizeOverlayVisible({
    mode: 'source',
    representation: 'video',
    layout: '3d',
  }), true);
  assert.equal(colorizeOverlayVisible({
    mode: 'source',
    representation: 'beams',
    layout: 'video',
  }), false);
  assert.equal(colorizeOverlayVisible({
    mode: 'category',
    representation: 'beams',
    layout: 'video',
  }), true);
  assert.equal(colorizeOverlayVisible({
    mode: 'category',
    representation: 'label',
    layout: '3d',
  }), false);
  assert.equal(colorizeOverlayOpacity({
    mode: 'source',
    representation: 'video',
    layout: '3d',
  }), 0.6);
  assert.equal(colorizeOverlayOpacity({
    mode: 'source',
    representation: 'video',
    layout: '3d',
    faded: true,
  }), 0);
});
