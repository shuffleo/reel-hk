export const DEFAULT_POINTER_DRAG_THRESHOLD = 6;
export const CROSSHAIR_STORAGE_KEY = 'ui.crosshair';
export const DETAIL_INTERACTION_STORAGE_KEY = 'ui.detailInteraction';
export const DETAIL_INTERACTION_MODES = Object.freeze(['hover', 'modal']);
export const DEFAULT_DETAIL_INTERACTION_MODE = 'hover';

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

export function normalizeDetailInteractionMode(value, fallback = DEFAULT_DETAIL_INTERACTION_MODE) {
  return DETAIL_INTERACTION_MODES.includes(value) ? value : fallback;
}

export function canOpenPopover({
  isTap,
  targetIsCanvas,
  modalOpen,
  detailMode = DEFAULT_DETAIL_INTERACTION_MODE,
}) {
  return Boolean(
    isTap
    && targetIsCanvas
    && !modalOpen
    && normalizeDetailInteractionMode(detailMode) === 'modal',
  );
}

export function shouldPauseOrbitForHover({
  detailMode = DEFAULT_DETAIL_INTERACTION_MODE,
  layout = '3d',
  autoRotate,
}) {
  return Boolean(
    detailMode === 'hover'
    && layout === '3d'
    && autoRotate,
  );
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

export function crosshairVisibleForState({
  enabled,
  modalOpen,
  welcomeOpen,
  coarsePointer,
}) {
  return Boolean(enabled && !modalOpen && !welcomeOpen && !coarsePointer);
}

export function getDetailInteractionPreference(
  storage,
  fallback = DEFAULT_DETAIL_INTERACTION_MODE,
) {
  const safeFallback = normalizeDetailInteractionMode(fallback);
  try {
    const value = storage?.getItem(DETAIL_INTERACTION_STORAGE_KEY);
    return normalizeDetailInteractionMode(value, safeFallback);
  } catch {
    return safeFallback;
  }
}

export function setDetailInteractionPreference(storage, mode) {
  const normalized = normalizeDetailInteractionMode(mode);
  try {
    storage?.setItem(DETAIL_INTERACTION_STORAGE_KEY, normalized);
  } catch {
    // Storage can be unavailable in private browsing or restricted contexts.
  }
  return normalized;
}

export function hoverDetailVisibleForState({
  enabledByMode,
  hasTarget,
  modalOpen,
  welcomeOpen,
  tourActive,
}) {
  return Boolean(
    enabledByMode
    && hasTarget
    && !modalOpen
    && !welcomeOpen
    && !tourActive,
  );
}
