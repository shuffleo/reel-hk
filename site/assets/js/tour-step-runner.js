/**
 * Plans and applies guided-tour camera/view actions without Driver.js.
 * Keeps popover rendering from resetting the scene camera.
 */

import { createViewState, cameraPoseMatches, normalizeCameraPose } from './visualization-utils.js';

export function planTourStepActions(step, currentView = {}) {
  if (!step?.view) {
    throw new Error('tour step requires a view');
  }

  const actions = [];
  let representation = currentView.representation ?? 'video';
  let layout = currentView.layout ?? '3d';

  let requestedRepresentation = step.view.representation ?? representation;
  let requestedLayout = step.view.layout ?? layout;
  const nextView = createViewState({
    representation: requestedRepresentation,
    layout: requestedLayout,
  });
  requestedRepresentation = nextView.representation;
  requestedLayout = nextView.layout;

  if (requestedRepresentation !== representation) {
    actions.push({
      type: 'setRepresentation',
      representation: requestedRepresentation,
    });
    representation = requestedRepresentation;
  }

  if (requestedLayout !== layout) {
    actions.push({
      type: 'transformView',
      layout: requestedLayout,
      animate: false,
      fitAnimate: false,
    });
    layout = requestedLayout;
  }

  actions.push({ type: 'setTourHighlight', step });

  const pose = step.camera?.pose != null
    ? normalizeCameraPose(step.camera.pose)
    : null;
  if (step.camera?.pose != null && !pose) {
    throw new Error(`tour step ${step.id ?? '(unknown)'} has invalid camera.pose`);
  }

  if (pose) {
    actions.push({
      type: 'setCameraPose',
      pose,
      focusIds: [...(step.focusIds ?? [])],
    });
  } else if (step.camera?.fit === 'focus') {
    const focusIds = [...(step.focusIds ?? [])];
    if (focusIds.length === 0) {
      throw new Error(`tour step ${step.id ?? '(unknown)'} requests focus fit without focusIds`);
    }
    actions.push({ type: 'fitFocus', focusIds });
  } else {
    actions.push({ type: 'fitView', animate: false });
  }

  if (!pose && Number.isFinite(step.camera?.zoomPercentage)) {
    actions.push({
      type: 'setZoomPercentage',
      zoomPercentage: Number(step.camera.zoomPercentage),
    });
  }

  const pan = step.camera?.pan;
  if (!pose && pan && (Number(pan.x) || Number(pan.y))) {
    actions.push({
      type: 'pan',
      x: Number(pan.x) || 0,
      y: Number(pan.y) || 0,
    });
  }

  return {
    actions,
    expectedView: { representation, layout },
  };
}

export async function applyTourStepActions(step, scene) {
  if (!scene?.getViewState || !scene?.applyAction || !scene?.getSnapshot) {
    throw new Error('tour scene adapter is incomplete');
  }

  const { actions, expectedView } = planTourStepActions(step, scene.getViewState());
  for (const action of actions) {
    // eslint-disable-next-line no-await-in-loop
    await scene.applyAction(action);
  }

  const snapshot = scene.getSnapshot();
  if (
    snapshot.representation !== expectedView.representation
    || snapshot.layout !== expectedView.layout
  ) {
    throw new Error(
      `tour step ${step.id} left the scene in ${snapshot.representation}/${snapshot.layout}; expected ${expectedView.representation}/${expectedView.layout}`,
    );
  }

  if (step.camera?.pose != null) {
    const expectedPose = normalizeCameraPose(step.camera.pose);
    if (!cameraPoseMatches(snapshot.cameraPose, expectedPose)) {
      throw new Error(`tour step ${step.id} camera pose did not match`);
    }
    const missing = (step.focusIds ?? []).filter((id) => !snapshot.visibleIds.includes(id));
    if (missing.length > 0) {
      throw new Error(
        `tour step ${step.id} focus IDs are not visible: ${missing.join(', ')}`,
      );
    }
  } else if (step.camera?.fit === 'focus') {
    const missing = (step.focusIds ?? []).filter((id) => !snapshot.visibleIds.includes(id));
    if (missing.length > 0) {
      throw new Error(
        `tour step ${step.id} focus IDs are not visible: ${missing.join(', ')}`,
      );
    }
    if (snapshot.lastFitMode !== 'focus') {
      throw new Error(`tour step ${step.id} did not finish with a focus fit`);
    }
    if (!snapshot.focusContained) {
      throw new Error(
        `tour step ${step.id} camera did not frame the requested focus IDs`,
      );
    }
  } else if (snapshot.lastFitMode !== 'scene') {
    throw new Error(`tour step ${step.id} did not finish with a scene fit`);
  }

  if (
    step.camera?.pose == null
    && Number.isFinite(step.camera?.zoomPercentage)
    && Math.round(snapshot.zoomPercentage) !== Math.round(step.camera.zoomPercentage)
  ) {
    throw new Error(
      `tour step ${step.id} zoom is ${snapshot.zoomPercentage}; expected ${step.camera.zoomPercentage}`,
    );
  }

  return snapshot;
}

export async function walkTourSteps(steps, scene) {
  const snapshots = [];
  for (const step of steps) {
    // eslint-disable-next-line no-await-in-loop
    snapshots.push({
      id: step.id,
      snapshot: await applyTourStepActions(step, scene),
    });
  }
  return snapshots;
}
