import test from 'node:test';
import assert from 'node:assert/strict';

import {
  DISPLAY_CONTROL_RANGES,
  selectedValuesFromFlags,
} from '../../site/assets/js/ui-pane-utils.js';

test('boolean filter bindings convert back to selected values', () => {
  assert.deepEqual(
    selectedValuesFromFlags({
      A: true,
      B: false,
      M: true,
    }),
    ['A', 'M'],
  );
});

test('display control ranges preserve the requested limits', () => {
  assert.deepEqual(DISPLAY_CONTROL_RANGES, {
    scatterScale: { min: 0.5, max: 30, step: 0.5 },
    gridGap: { min: 4, max: 96, step: 1 },
    labelTextSize: { min: 6, max: 96, step: 1 },
  });
});
