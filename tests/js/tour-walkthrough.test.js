import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { createTourController } from '../../site/assets/js/tour-controller.js';
import {
  applyTourStepActions,
  planTourStepActions,
  walkTourSteps,
} from '../../site/assets/js/tour-step-runner.js';
import { DUMMY_TOUR_STEPS } from '../../site/assets/js/tour-steps.js';
import {
  cameraDistanceForZoom,
  computeFitDistance,
  createViewState,
  defaultLayoutForRepresentation,
  isTaxonomyLayout,
  layoutBeams,
  layoutNodes,
  representationUsesLabelNodes,
  zoomPercentageForDistance,
} from '../../site/assets/js/visualization-utils.js';

const root = join(dirname(fileURLToPath(import.meta.url)), '../..');
const videos = JSON.parse(
  readFileSync(join(root, 'site/assets/data/video-index.v2.json'), 'utf8'),
);
const labels = JSON.parse(
  readFileSync(join(root, 'site/assets/data/label-index.v1.json'), 'utf8'),
);
const taxonomyArtifact = JSON.parse(
  readFileSync(join(root, 'site/assets/data/beams-taxonomy.v1.json'), 'utf8'),
);
const videoProjection = JSON.parse(
  readFileSync(join(root, 'site/assets/data/projections/video-2d-v1.json'), 'utf8'),
);
const labelProjection = JSON.parse(
  readFileSync(join(root, 'site/assets/data/projections/label-2d-v1.json'), 'utf8'),
);
const taxonomy = taxonomyArtifact.groups;
const videoCoordinates2d = new Map(
  videoProjection.coordinates.map((record) => [record.id, record.coordinates]),
);
const labelCoordinates2d = new Map(
  labelProjection.coordinates.map((record) => [record.id, record.coordinates]),
);

function nodeSize(kind) {
  return kind === 'label'
    ? { width: 40, height: 18 }
    : { width: 32, height: 56 };
}

function createTourSceneSimulator() {
  let viewState = createViewState();
  let nodesById = new Map();
  let lastFitMode = 'scene';
  let lastFocusIds = [];
  let fitDistance = 200;
  let cameraDistance = 200;
  let target = { x: 0, y: 0, z: 0 };
  let cameraPosition = { x: 0, y: 0, z: 200 };
  let highlightFocusIds = [];

  function activeNodes() {
    const source = representationUsesLabelNodes(viewState.representation) ? labels : videos;
    const coordinates2d = viewState.representation === 'label'
      ? labelCoordinates2d
      : videoCoordinates2d;
    return source.map((node) => {
      const size = nodeSize(representationUsesLabelNodes(viewState.representation) ? 'label' : 'video');
      return {
        ...node,
        kind: representationUsesLabelNodes(viewState.representation) ? 'label' : 'video',
        coordinates2d: coordinates2d.get(node.id),
        fitHalfWidth: size.width / 2,
        fitHalfHeight: size.height / 2,
      };
    });
  }

  function layoutOptions() {
    const itemSizes = new Map(
      activeNodes().map((node) => [
        node.id,
        {
          width: node.fitHalfWidth * 2,
          height: node.fitHalfHeight * 2,
        },
      ]),
    );
    return {
      scale: viewState.layout === '2d-scatter' ? 45 : 2.5,
      columns: isTaxonomyLayout(viewState.layout) ? 3 : 15,
      horizontalSpacing: isTaxonomyLayout(viewState.layout) ? 2 : 4,
      verticalSpacing: isTaxonomyLayout(viewState.layout) ? 2 : 4,
      interGridGap: 12,
      taxonomy,
      itemSizes,
    };
  }

  function relayout() {
    const nodes = activeNodes();
    const positions = layoutNodes(nodes, viewState.layout, {
      ...layoutOptions(),
      representation: viewState.representation,
    });
    nodesById = new Map(nodes.map((node) => {
      const positioned = positions.find((item) => item.id === node.id);
      return [
        node.id,
        {
          ...node,
          position: positioned?.position ?? { x: 0, y: 0, z: 0 },
          visible: true,
        },
      ];
    }));
  }

  function fitToPositions(positions, mode) {
    if (positions.length === 0) return false;
    const xs = positions.map((point) => point.x);
    const ys = positions.map((point) => point.y);
    const zs = positions.map((point) => point.z);
    const bounds = {
      center: {
        x: (Math.min(...xs) + Math.max(...xs)) / 2,
        y: (Math.min(...ys) + Math.max(...ys)) / 2,
        z: (Math.min(...zs) + Math.max(...zs)) / 2,
      },
      size: {
        x: Math.max(...xs) - Math.min(...xs) + 40,
        y: Math.max(...ys) - Math.min(...ys) + 40,
        z: Math.max(...zs) - Math.min(...zs) + 40,
      },
    };
    fitDistance = computeFitDistance(bounds, Math.PI / 3, 16 / 9, 1.15);
    cameraDistance = fitDistance;
    target = { ...bounds.center };
    cameraPosition = {
      x: target.x,
      y: target.y,
      z: target.z + fitDistance,
    };
    lastFitMode = mode;
    return true;
  }

  function focusContained() {
    if (lastFitMode !== 'focus' || lastFocusIds.length === 0) return true;
    const focusNodes = lastFocusIds
      .map((id) => nodesById.get(id))
      .filter(Boolean);
    if (focusNodes.length === 0) return false;
    const center = focusNodes.reduce(
      (accumulator, node) => ({
        x: accumulator.x + node.position.x,
        y: accumulator.y + node.position.y,
        z: accumulator.z + node.position.z,
      }),
      { x: 0, y: 0, z: 0 },
    );
    center.x /= focusNodes.length;
    center.y /= focusNodes.length;
    center.z /= focusNodes.length;
    const drift = Math.hypot(
      target.x - center.x,
      target.y - center.y,
      target.z - center.z,
    );
    const radius = Math.max(
      ...focusNodes.map((node) => Math.hypot(
        node.position.x - center.x,
        node.position.y - center.y,
        node.position.z - center.z,
      )),
      1,
    );
    return drift <= radius + 8;
  }

  relayout();

  return {
    getViewState: () => ({ ...viewState }),
    async applyAction(action) {
      switch (action.type) {
        case 'setRepresentation':
          viewState = createViewState({
            representation: action.representation,
            layout: defaultLayoutForRepresentation(action.representation, viewState.layout),
          });
          relayout();
          return;
        case 'transformView':
          viewState = createViewState({
            ...viewState,
            layout: action.layout,
          });
          relayout();
          fitToPositions(
            [...nodesById.values()].map((node) => node.position),
            'scene',
          );
          return;
        case 'setTourHighlight':
          highlightFocusIds = [...(action.step.focusIds ?? [])];
          return;
        case 'fitFocus':
          lastFocusIds = [...action.focusIds];
          fitToPositions(
            lastFocusIds
              .map((id) => nodesById.get(id)?.position)
              .filter(Boolean),
            'focus',
          );
          return;
        case 'fitView':
          lastFocusIds = [];
          fitToPositions(
            [...nodesById.values()].map((node) => node.position),
            'scene',
          );
          return;
        case 'setZoomPercentage':
          cameraDistance = cameraDistanceForZoom(
            fitDistance,
            action.zoomPercentage,
            10,
            5000,
          );
          return;
        case 'setCameraPose': {
          const pose = action.pose;
          cameraPosition = { ...pose.position };
          target = { ...pose.target };
          cameraDistance = Math.hypot(
            cameraPosition.x - target.x,
            cameraPosition.y - target.y,
            cameraPosition.z - target.z,
          ) || cameraDistance;
          lastFitMode = 'pose';
          lastFocusIds = [...(action.focusIds ?? [])];
          return;
        }
        case 'pan':
          target.x += action.x;
          target.y += action.y;
          return;
        default:
          throw new Error(`unsupported action ${action.type}`);
      }
    },
    getSnapshot: () => ({
      representation: viewState.representation,
      layout: viewState.layout,
      visibleIds: [...nodesById.keys()],
      lastFitMode,
      focusContained: focusContained(),
      zoomPercentage: zoomPercentageForDistance(fitDistance, cameraDistance),
      cameraPose: {
        position: { ...cameraPosition },
        target: { ...target },
        zoomPercentage: zoomPercentageForDistance(fitDistance, cameraDistance),
      },
      cameraTarget: { ...target },
      cameraDistance,
      highlightFocusIds: [...highlightFocusIds],
    }),
  };
}

test('tour step planner requests focus before zoom and never skips layout changes', () => {
  const plan = planTourStepActions(
    DUMMY_TOUR_STEPS.find((step) => step.id === 'video-scatter-overview'),
    { representation: 'video', layout: '3d' },
  );
  assert.deepEqual(
    plan.actions.map((action) => action.type),
    ['transformView', 'setTourHighlight', 'fitView'],
  );
  assert.deepEqual(plan.expectedView, {
    representation: 'video',
    layout: '2d-scatter',
  });
});

test('tour step planner uses camera.pose instead of fit zoom and pan', () => {
  const plan = planTourStepActions(
    {
      id: 'posed-cluster',
      view: { representation: 'video', layout: '3d' },
      focusIds: ['gai0001', 'gai0002'],
      camera: {
        fit: 'focus',
        zoomPercentage: 120,
        pan: { x: 10, y: 0 },
        pose: 'p:12.40,-3.10,280.00 t:0.20,1.50,0.00 z:142',
      },
    },
    { representation: 'video', layout: '3d' },
  );
  assert.deepEqual(
    plan.actions.map((action) => action.type),
    ['setTourHighlight', 'setCameraPose'],
  );
  assert.deepEqual(plan.actions[1].pose, {
    position: { x: 12.4, y: -3.1, z: 280 },
    target: { x: 0.2, y: 1.5, z: 0 },
    zoomPercentage: 142,
  });
  assert.deepEqual(plan.actions[1].focusIds, ['gai0001', 'gai0002']);
});

test('tour step planner rejects an invalid camera.pose', () => {
  assert.throws(
    () => planTourStepActions({
      id: 'bad-pose',
      view: { representation: 'video', layout: '3d' },
      camera: { pose: 'zoom 120' },
    }),
    /invalid camera.pose/,
  );
});

test('tour step planner migrates legacy Pixel layout state', () => {
  const plan = planTourStepActions(
    {
      id: 'legacy-pixel',
      view: { representation: 'video', layout: 'pixel' },
      focusIds: [],
      camera: { fit: 'scene' },
    },
    { representation: 'video', layout: '3d' },
  );
  assert.deepEqual(
    plan.actions.map((action) => action.type),
    ['setRepresentation', 'transformView', 'setTourHighlight', 'fitView'],
  );
  assert.deepEqual(plan.expectedView, {
    representation: 'video-pixel',
    layout: '2d-scatter',
  });
});

test('guided tour walkthrough brings the simulated camera to each planned view and zoom', async () => {
  const scene = createTourSceneSimulator();
  const snapshots = await walkTourSteps(DUMMY_TOUR_STEPS, scene);

  assert.deepEqual(
    snapshots.map(({ id, snapshot }) => ([
      id,
      snapshot.representation,
      snapshot.layout,
      snapshot.lastFitMode,
      Math.round(snapshot.zoomPercentage),
    ])),
    [
      ['welcome-video-space', 'video', '3d', 'scene', 100],
      ['video-neighborhood', 'video', '3d', 'focus', 120],
      ['video-scatter-overview', 'video', '2d-scatter', 'scene', 100],
      ['cross-to-labels', 'label', '3d', 'focus', 130],
      ['beams-taxonomy', 'beams', 'keyword', 'focus', 110],
      ['free-explore', 'label', '2d-grid', 'scene', 100],
    ],
  );

  const focusStep = snapshots.find((entry) => entry.id === 'video-neighborhood');
  assert.equal(focusStep.snapshot.focusContained, true);
  assert.ok(
    focusStep.snapshot.cameraDistance
      < snapshots[0].snapshot.cameraDistance,
    'focus zoom should move the camera closer than the opening scene fit',
  );

  const beamsStep = snapshots.find((entry) => entry.id === 'beams-taxonomy');
  assert.equal(beamsStep.snapshot.focusContained, true);
  assert.deepEqual(
    beamsStep.snapshot.highlightFocusIds,
    DUMMY_TOUR_STEPS.find((step) => step.id === 'beams-taxonomy').focusIds,
  );
});

test('guided tour pose action restores the exact camera', async () => {
  const scene = createTourSceneSimulator();
  const snapshot = await applyTourStepActions({
    id: 'posed-cluster',
    view: { representation: 'video', layout: '3d' },
    focusIds: ['gai0001', 'gai0002', 'gai0003'],
    camera: {
      pose: {
        position: { x: 12.4, y: -3.1, z: 280 },
        target: { x: 0.2, y: 1.5, z: 0 },
        zoomPercentage: 142,
      },
    },
  }, scene);
  assert.equal(snapshot.lastFitMode, 'pose');
  assert.deepEqual(snapshot.cameraPose.position, { x: 12.4, y: -3.1, z: 280 });
  assert.deepEqual(snapshot.cameraPose.target, { x: 0.2, y: 1.5, z: 0 });
});

test('popover re-render must not re-fit after a focus step (regression)', async () => {
  const scene = createTourSceneSimulator();
  const focusStep = DUMMY_TOUR_STEPS.find((step) => step.id === 'video-neighborhood');
  const beforePopover = await applyTourStepActions(focusStep, scene);
  assert.equal(beforePopover.lastFitMode, 'focus');
  assert.equal(Math.round(beforePopover.zoomPercentage), 120);

  // Simulate the old buggy onTourPopoverRender hook.
  await scene.applyAction({ type: 'fitView', animate: false });
  const afterBuggyPopover = scene.getSnapshot();
  assert.equal(afterBuggyPopover.lastFitMode, 'scene');
  assert.notEqual(
    Math.round(afterBuggyPopover.cameraDistance),
    Math.round(beforePopover.cameraDistance),
    're-fitting the whole scene undoes the tour focus camera',
  );
});

test('Driver.js next/prev apply scene steps before advancing the popover', async () => {
  const scene = createTourSceneSimulator();
  const applied = [];
  let moveNextCount = 0;
  const controller = createTourController({
    steps: DUMMY_TOUR_STEPS.slice(0, 3),
    driverFactory: (config) => ({
      drive: async () => {},
      destroy: () => {},
      moveNext: () => {
        moveNextCount += 1;
      },
      movePrevious: () => {},
      config,
    }),
    sceneAdapter: {
      applyStep: async (step) => {
        const snapshot = await applyTourStepActions(step, scene);
        applied.push([step.id, snapshot.layout, snapshot.lastFitMode]);
      },
      clearTourHighlight: () => {},
      onTourPopoverRender: () => {
        throw new Error('popover render must not reset the scene');
      },
    },
  });

  await controller.start();
  await controller.next();
  assert.equal(moveNextCount, 1);
  assert.deepEqual(applied, [
    ['welcome-video-space', '3d', 'scene'],
    ['video-neighborhood', '3d', 'focus'],
  ]);

  const snapshot = scene.getSnapshot();
  assert.equal(snapshot.lastFitMode, 'focus');
  assert.equal(Math.round(snapshot.zoomPercentage), 120);
  assert.equal(snapshot.focusContained, true);
});

test('all tour focus IDs exist in the published runtime indexes', () => {
  const videoIds = new Set(videos.map((video) => video.id));
  const labelIds = new Set(labels.map((label) => label.id));
  DUMMY_TOUR_STEPS.forEach((step) => {
    const pool = representationUsesLabelNodes(step.view.representation)
      ? labelIds
      : videoIds;
    (step.focusIds ?? []).forEach((id) => {
      assert.ok(pool.has(id), `${step.id} references missing ${id}`);
    });
  });
  assert.ok(layoutBeams(
    labels.map((label) => ({
      id: label.id,
      text: label.text,
      categoryCode: label.categoryCode,
    })),
    { taxonomy, columns: 3 },
  ).items.length > 0);
});
