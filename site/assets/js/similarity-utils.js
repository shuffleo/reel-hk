export const SIMILARITY_EDGE_SCHEMA_VERSION = 1;
export const FOCUS_MAX_NEIGHBORS = 3;

function isFiniteSimilarity(value) {
  return Number.isFinite(value) && value >= -1 && value <= 1;
}

export function opacityForDimStrength(strength) {
  if (!Number.isFinite(strength)) return 0;
  return 1 - Math.min(1, Math.max(0, strength));
}

export function highlightContainsObject(nodeIds, object) {
  const ids = nodeIds instanceof Set ? nodeIds : new Set(nodeIds ?? []);
  const instanceId = object?.userData?.instanceId;
  if (typeof instanceId === 'string' && ids.has(instanceId)) return true;
  const id = object?.userData?.id;
  return typeof id === 'string' && ids.has(id);
}

export function mergeHighlightContexts(contexts = []) {
  const nodeIds = new Set();
  const edges = new Map();
  contexts.filter(Boolean).forEach((context) => {
    (context.nodeIds ?? []).forEach((nodeId) => nodeIds.add(nodeId));
    (context.edges ?? []).forEach((edge) => {
      const key = [
        edge.sourceId,
        edge.targetId,
        edge.similarity,
      ].join('\u0000');
      edges.set(key, edge);
    });
  });
  return {
    nodeIds,
    edges: [...edges.values()],
  };
}

export function validateSimilarityEdges(edges, nodeIds = null) {
  const errors = [];
  const knownIds = nodeIds ? new Set(nodeIds) : null;
  const seen = new Set();

  if (!Array.isArray(edges)) return ['edges must be an array'];
  edges.forEach((edge, index) => {
    const sourceId = edge?.sourceId;
    const targetId = edge?.targetId;
    const key = `${sourceId}\u0000${targetId}`;
    if (typeof sourceId !== 'string' || typeof targetId !== 'string') {
      errors.push(`edge ${index}: endpoints must be strings`);
      return;
    }
    if (sourceId >= targetId) {
      errors.push(`edge ${index}: endpoints must be canonical and distinct`);
    }
    if (!isFiniteSimilarity(edge.similarity)) {
      errors.push(`edge ${index}: similarity must be between -1 and 1`);
    }
    if (knownIds && (!knownIds.has(sourceId) || !knownIds.has(targetId))) {
      errors.push(`edge ${index}: endpoint is not a known node`);
    }
    if (seen.has(key)) errors.push(`edge ${index}: duplicate undirected pair`);
    seen.add(key);
  });
  return errors;
}

export function edgesForThreshold(
  edges,
  sourceId,
  threshold,
  visibleIds = null,
  maxEdges = Infinity,
) {
  if (!Number.isFinite(threshold)) return [];
  const visible = visibleIds ? new Set(visibleIds) : null;
  return edges
    .filter((edge) => (
      (edge.sourceId === sourceId || edge.targetId === sourceId)
      && edge.similarity >= threshold
      && (!visible || (visible.has(edge.sourceId) && visible.has(edge.targetId)))
    ))
    .sort((left, right) => (
      right.similarity - left.similarity
      || left.sourceId.localeCompare(right.sourceId)
      || left.targetId.localeCompare(right.targetId)
    ))
    .slice(0, Math.max(0, maxEdges));
}

export function relatedNodeIds(edges, sourceId, threshold, visibleIds = null) {
  const related = new Set([sourceId]);
  edgesForThreshold(edges, sourceId, threshold, visibleIds).forEach((edge) => {
    related.add(edge.sourceId === sourceId ? edge.targetId : edge.sourceId);
  });
  return related;
}

export function focusNeighborhood(
  edges,
  sourceId,
  threshold,
  visibleIds = null,
  maxNeighbors = FOCUS_MAX_NEIGHBORS,
) {
  const selectedEdges = edgesForThreshold(
    edges,
    sourceId,
    threshold,
    visibleIds,
    maxNeighbors,
  );
  const neighborIdsOrdered = selectedEdges.map((edge) => (
    edge.sourceId === sourceId ? edge.targetId : edge.sourceId
  ));
  return {
    centerId: sourceId,
    neighborIdsOrdered,
    nodeIds: new Set([sourceId, ...neighborIdsOrdered]),
    edges: selectedEdges,
  };
}
