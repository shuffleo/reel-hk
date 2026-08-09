export const DEFAULT_POINTER_DRAG_THRESHOLD = 6;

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
