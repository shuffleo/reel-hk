import test from 'node:test';
import assert from 'node:assert/strict';

import {
  edgesForThreshold,
  focusNeighborhood,
  mergeHighlightContexts,
  highlightContainsObject,
  opacityForDimStrength,
  relatedNodeIds,
  validateSimilarityEdges,
} from '../../site/assets/js/similarity-utils.js';

const edges = [
  { sourceId: 'lbla', targetId: 'lblb', similarity: 0.8 },
  { sourceId: 'lbla', targetId: 'lblc', similarity: 0.7 },
  { sourceId: 'lblb', targetId: 'lblc', similarity: 0.9 },
];

const manyEdges = Array.from({ length: 12 }, (_, index) => ({
  sourceId: 'center',
  targetId: `n${String(index).padStart(2, '0')}`,
  similarity: 0.9 - (index * 0.01),
}));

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

test('focus neighborhood caps at three and keeps a stable similarity order', () => {
  const neighborhood = focusNeighborhood(
    manyEdges,
    'center',
    0.7,
    ['center', ...manyEdges.map((edge) => edge.targetId)],
  );
  assert.equal(neighborhood.neighborIdsOrdered.length, 3);
  assert.deepEqual(
    neighborhood.neighborIdsOrdered,
    manyEdges.slice(0, 3).map((edge) => edge.targetId),
  );
  assert.ok(neighborhood.nodeIds.has('center'));
  assert.equal(neighborhood.edges.length, 3);
  assert.deepEqual(
    focusNeighborhood(edges, 'lbla', 0.7, ['lbla', 'lblb']).neighborIdsOrdered,
    ['lblb'],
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

test('highlight matching prefers instance ids so duplicate videos can dim', () => {
  const nodeIds = new Set(['b1', 'b1:v1']);
  assert.equal(
    highlightContainsObject(nodeIds, { userData: { id: 'b1', kind: 'label' } }),
    true,
  );
  assert.equal(
    highlightContainsObject(nodeIds, {
      userData: { id: 'v1', instanceId: 'b1:v1', kind: 'video' },
    }),
    true,
  );
  assert.equal(
    highlightContainsObject(nodeIds, {
      userData: { id: 'v1', instanceId: 'b2:v1', kind: 'video' },
    }),
    false,
  );
});

test('mergeHighlightContexts unions hover and tour highlight sets', () => {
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
