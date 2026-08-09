/**
 * Plans and applies guided-tour camera/view actions without Driver.js.
 * Keeps popover rendering from resetting the scene camera.
 */

export function planTourStepActions(step, currentView = {}) {
  if (!step?.view) {
    throw new Error('tour step requires a view');
  }

  const actions = [];
  let representation = currentView.representation ?? 'video';
  let layout = currentView.layout ?? '3d';

  if (step.view.representation && step.view.representation !== representation) {
    actions.push({
      type: 'setRepresentation',
      representation: step.view.representation,
    });
    representation = step.view.representation;
    if (representation === 'video' && layout === 'beams') {
      layout = '2d-grid';
    }
  }

  if (step.view.layout && step.view.layout !== layout) {
    actions.push({
      type: 'transformView',
      layout: step.view.layout,
      animate: false,
      fitAnimate: false,
    });
    layout = step.view.layout;
  }

  actions.push({ type: 'setTourHighlight', step });

  if (step.camera?.fit === 'focus') {
    const focusIds = [...(step.focusIds ?? [])];
    if (focusIds.length === 0) {
      throw new Error(`tour step ${step.id ?? '(unknown)'} requests focus fit without focusIds`);
    }
    actions.push({ type: 'fitFocus', focusIds });
  } else {
    actions.push({ type: 'fitView', animate: false });
  }

  if (Number.isFinite(step.camera?.zoomPercentage)) {
    actions.push({
      type: 'setZoomPercentage',
      zoomPercentage: Number(step.camera.zoomPercentage),
    });
  }

  const pan = step.camera?.pan;
  if (pan && (Number(pan.x) || Number(pan.y))) {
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

  if (step.camera?.fit === 'focus') {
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
    Number.isFinite(step.camera?.zoomPercentage)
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
