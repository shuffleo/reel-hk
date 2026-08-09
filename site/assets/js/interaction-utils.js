export const DEFAULT_POINTER_DRAG_THRESHOLD = 6;
export const CROSSHAIR_STORAGE_KEY = 'ui.crosshair';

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

export function canOpenPopover({
  isTap,
  targetIsCanvas,
  modalOpen,
}) {
  return Boolean(isTap && targetIsCanvas && !modalOpen);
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

export function crosshairVisibleForState({
  enabled,
  modalOpen,
  welcomeOpen,
  coarsePointer,
}) {
  return Boolean(enabled && !modalOpen && !welcomeOpen && !coarsePointer);
}
