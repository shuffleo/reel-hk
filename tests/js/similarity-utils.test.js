import test from 'node:test';
import assert from 'node:assert/strict';

import {
  edgesForThreshold,
  mergeHighlightContexts,
  opacityForDimStrength,
  relatedNodeIds,
  validateSimilarityEdges,
} from '../../site/assets/js/similarity-utils.js';

const edges = [
  { sourceId: 'lbla', targetId: 'lblb', similarity: 0.8 },
  { sourceId: 'lbla', targetId: 'lblc', similarity: 0.7 },
  { sourceId: 'lblb', targetId: 'lblc', similarity: 0.9 },
];

test('similarity edge validation enforces canonical undirected pairs', () => {
  assert.deepEqual(
    validateSimilarityEdges(edges, ['lbla', 'lblb', 'lblc']),
    [],
  );
  assert.ok(
    validateSimilarityEdges([
      { sourceId: 'lblb', targetId: 'lbla', similarity: 0.8 },
      { sourceId: 'lbla', targetId: 'lbla', similarity: 1 },
      { sourceId: 'lbla', targetId: 'lblx', similarity: 0.4 },
    ], ['lbla', 'lblb']).some((error) => error.includes('canonical')),
  );
});

test('threshold matching includes the boundary and limits to visible nodes', () => {
  assert.deepEqual(
    edgesForThreshold(edges, 'lbla', 0.7, ['lbla', 'lblb', 'lblc']),
    [
      { sourceId: 'lbla', targetId: 'lblb', similarity: 0.8 },
      { sourceId: 'lbla', targetId: 'lblc', similarity: 0.7 },
    ],
  );
  assert.deepEqual(
    edgesForThreshold(edges, 'lbla', 0.7, ['lbla', 'lblb'], 1),
    [{ sourceId: 'lbla', targetId: 'lblb', similarity: 0.8 }],
  );
});

test('relatedNodeIds keeps the hovered label and qualifying neighbors', () => {
  assert.deepEqual(
    [...relatedNodeIds(edges, 'lblc', 0.7)].sort(),
    ['lbla', 'lblb', 'lblc'],
  );
  assert.deepEqual(
    [...relatedNodeIds(edges, 'lblc', 0.91)].sort(),
    ['lblc'],
  );
});

test('dimming strength maps to configurable non-hovered opacity', () => {
  assert.equal(opacityForDimStrength(0), 1);
  assert.equal(opacityForDimStrength(0.5), 0.5);
  assert.equal(opacityForDimStrength(1), 0);
  assert.equal(opacityForDimStrength(2), 0);
});

test('hover and tour highlight contexts merge without losing either source', () => {
  const result = mergeHighlightContexts([
    {
      nodeIds: ['video-a', 'video-b'],
      edges: [edges[0]],
    },
    {
      nodeIds: ['video-b', 'video-c'],
      edges: [edges[1]],
    },
  ]);

  assert.deepEqual([...result.nodeIds], ['video-a', 'video-b', 'video-c']);
  assert.deepEqual(result.edges, [edges[0], edges[1]]);
});
