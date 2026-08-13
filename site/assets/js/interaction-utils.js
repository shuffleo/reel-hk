import { FOCUS_MAX_NEIGHBORS } from './similarity-utils.js';

export const DEFAULT_POINTER_DRAG_THRESHOLD = 6;
export const CROSSHAIR_STORAGE_KEY = 'ui.crosshair';
export const EXPLORE_MINIMIZED_STORAGE_KEY = 'ui.exploreMinimized';
export const NAV_MINIMIZED_STORAGE_KEY = 'ui.navMinimized';
export const VIEW_CONTROLS_MINIMIZED_STORAGE_KEY = 'ui.viewControlsMinimized';
export { FOCUS_MAX_NEIGHBORS };

export function isPointerDrag(start, end, threshold = DEFAULT_POINTER_DRAG_THRESHOLD) {
  if (
    !start
    || !end
    || !Number.isFinite(start.x)
    || !Number.isFinite(start.y)
    || !Number.isFinite(end.x)
    || !Number.isFinite(end.y)
    || !Number.isFinite(threshold)
    || threshold < 0
  ) {
    return true;
  }
  return Math.hypot(end.x - start.x, end.y - start.y) > threshold;
}

export function canEnterFocus({
  isTap,
  targetIsCanvas,
  tourActive = false,
  welcomeOpen = false,
  focusActive = false,
}) {
  return Boolean(
    isTap
    && targetIsCanvas
    && !tourActive
    && !welcomeOpen
    && !focusActive,
  );
}

export function focusTapAction({
  focusActive,
  hitId = null,
  focusCenterId = null,
  focusNeighborIds = [],
}) {
  if (!focusActive) {
    return hitId ? 'enter' : null;
  }
  if (!hitId) return 'exit';
  if (hitId === focusCenterId) return 'exit';
  if (focusNeighborIds.includes(hitId)) return 'transfer';
  return 'exit';
}

export function focusControlsLocked(focusActive) {
  return Boolean(focusActive);
}

export function snapshotFocusScales(objects = []) {
  const snapshot = new Map();
  objects.forEach((object) => {
    const id = object?.userData?.instanceId ?? object?.userData?.id;
    const scale = object?.scale;
    if (!id || !scale) return;
    snapshot.set(id, {
      x: scale.x,
      y: scale.y,
      z: scale.z,
    });
  });
  return snapshot;
}

export function restoreFocusScales(objects = [], snapshot = new Map()) {
  if (!(snapshot instanceof Map)) return;
  objects.forEach((object) => {
    const saved = snapshot.get(object?.userData?.instanceId ?? object?.userData?.id);
    if (!saved || !object?.scale) return;
    if (typeof object.scale.set === 'function') {
      object.scale.set(saved.x, saved.y, saved.z);
    } else {
      object.scale.x = saved.x;
      object.scale.y = saved.y;
      object.scale.z = saved.z;
    }
  });
}

export function canExitFocusWithEscape({ focusActive, tourActive = false }) {
  return Boolean(focusActive && !tourActive);
}

export function panDirectionForKey(key) {
  if (typeof key !== 'string') return null;
  const normalized = key.toLowerCase();
  return {
    w: 'up',
    arrowup: 'up',
    s: 'down',
    arrowdown: 'down',
    a: 'left',
    arrowleft: 'left',
    d: 'right',
    arrowright: 'right',
  }[normalized] ?? null;
}

export function syncBillboardQuaternions(objects, camera) {
  if (!camera?.quaternion) return;
  objects.forEach((object) => {
    object.quaternion.copy(camera.quaternion);
  });
}

export function getCrosshairPreference(storage, fallback = false) {
  try {
    const value = storage?.getItem(CROSSHAIR_STORAGE_KEY);
    if (value === 'true') return true;
    if (value === 'false') return false;
  } catch {
    return fallback;
  }
  return fallback;
}

export function setCrosshairPreference(storage, enabled) {
  try {
    storage?.setItem(CROSSHAIR_STORAGE_KEY, String(Boolean(enabled)));
  } catch {
    // Storage can be unavailable in private browsing or restricted contexts.
  }
}

function parseBooleanPreference(value, fallback) {
  if (value === 'true') return true;
  if (value === 'false') return false;
  return fallback;
}

export function getPanelMinimizedPreference(storage, key, fallback = true) {
  try {
    return parseBooleanPreference(storage?.getItem(key), fallback);
  } catch {
    return fallback;
  }
}

export function setPanelMinimizedPreference(storage, key, minimized) {
  const value = Boolean(minimized);
  try {
    storage?.setItem(key, String(value));
  } catch {
    // Storage can be unavailable in private browsing or restricted contexts.
  }
  return value;
}

export function crosshairVisibleForState({
  enabled,
  focusActive = false,
  welcomeOpen,
  coarsePointer,
}) {
  return Boolean(enabled && !focusActive && !welcomeOpen && !coarsePointer);
}

export function hoverDetailVisibleForState({
  hasTarget,
  welcomeOpen,
  tourActive,
}) {
  return Boolean(hasTarget && !welcomeOpen && !tourActive);
}

export function shouldPauseOrbitForHover({
  layout = '3d',
  autoRotate,
  focusActive = false,
}) {
  return Boolean(
    !focusActive
    && layout === '3d'
    && autoRotate,
  );
}
