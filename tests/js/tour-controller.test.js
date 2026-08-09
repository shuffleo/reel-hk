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
        moveNext: () => {},
        movePrevious: () => {},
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
  assert.equal(driverConfig.steps[0].popover.popoverClass, 'tour-coach');
  assert.equal(driverConfig.steps[0].popover.nextBtnText, 'Next');
  assert.equal(driverConfig.steps[1].popover.nextBtnText, 'Done');
  assert.deepEqual(driverConfig.steps[1].popover.disableButtons, []);
  assert.equal(typeof driverConfig.steps[0].popover.onNextClick, 'function');
  assert.equal(typeof driverConfig.steps[0].onNextClick, 'undefined');

  await driverConfig.steps[0].popover.onNextClick();
  assert.deepEqual(appliedSteps, ['welcome', 'cluster']);
});

test('tour controller complete and exit clear highlights and persist state', async () => {
  const storage = new Map();
  const cleared = [];
  const ended = [];
  const destroyed = [];
  const steps = [
    {
      id: 'one',
      view: { representation: 'video', layout: '3d' },
      focusIds: [],
      copy: { title: 'One', body: 'First' },
    },
    {
      id: 'two',
      view: { representation: 'label', layout: '3d' },
      focusIds: ['lbl3e2b0c578db1'],
      copy: { title: 'Two', body: 'Second' },
    },
  ];
  const controller = createTourController({
    steps,
    driverFactory: () => ({
      drive: () => {},
      destroy: () => destroyed.push(true),
      moveNext: () => {},
      movePrevious: () => {},
    }),
    storage: {
      setItem: (key, value) => storage.set(key, value),
      getItem: (key) => storage.get(key) ?? null,
    },
    sceneAdapter: {
      applyStep: async () => {},
      clearTourHighlight: () => cleared.push('clear'),
      onTourEnd: () => ended.push('end'),
    },
  });

  await controller.start();
  await controller.next();
  assert.equal(controller.currentStep().id, 'two');

  await controller.next();
  assert.equal(storage.get('tour.completed'), 'true');
  assert.deepEqual(cleared, ['clear']);
  assert.deepEqual(ended, ['end']);
  assert.equal(destroyed.length, 1);

  storage.clear();
  cleared.length = 0;
  ended.length = 0;
  destroyed.length = 0;

  await controller.start();
  controller.exit();
  assert.equal(storage.get('tour.skipped'), 'true');
  assert.equal(ended.length, 1);
  assert.equal(destroyed.length, 1);
});
