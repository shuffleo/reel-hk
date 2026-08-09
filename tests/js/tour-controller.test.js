import test from 'node:test';
import assert from 'node:assert/strict';

import { createTourController } from '../../site/assets/js/tour-controller.js';

test('tour controller delegates scene steps and anchors Driver.js at bottom left', async () => {
  let driverConfig;
  const appliedSteps = [];
  const drivenIndices = [];
  const steps = [
    {
      id: 'welcome',
      view: { representation: 'video', layout: '3d' },
      focusIds: [],
      copy: { title: 'Welcome', body: 'Explore' },
    },
    {
      id: 'cluster',
      view: { representation: 'video', layout: '3d' },
      focusIds: ['gai0001'],
      copy: { title: 'Cluster', body: 'Look closer' },
    },
  ];
  const controller = createTourController({
    steps,
    driverFactory: (config) => {
      driverConfig = config;
      return {
        drive: (index) => drivenIndices.push(index),
        destroy: () => {},
      };
    },
    sceneAdapter: {
      applyStep: async (step) => appliedSteps.push(step.id),
      clearTourHighlight: () => {},
    },
  });

  await controller.start();

  assert.deepEqual(appliedSteps, ['welcome']);
  assert.deepEqual(drivenIndices, [0]);
  assert.equal(driverConfig.steps[0].element, '#tour-anchor');
  assert.equal(driverConfig.steps[0].popover.side, 'top');
  assert.equal(driverConfig.steps[0].popover.align, 'start');
  assert.equal(driverConfig.steps[0].popover.popoverClass, 'tour-tweakpane');
});
