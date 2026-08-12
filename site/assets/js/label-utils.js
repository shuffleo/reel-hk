const CATEGORY_COLORS = Object.freeze({
  B: '#ff6b6b',
  E: '#ffd166',
  A: '#c77dff',
  M: '#4dabf7',
  S: '#64dfdf',
});

export function getCategoryColor(categoryCode) {
  const color = CATEGORY_COLORS[categoryCode];
  if (!color) throw new Error(`unsupported BEAM(S) category: ${categoryCode}`);
  return color;
}

export function getNodeLabels(node) {
  if (Array.isArray(node.labels)) return [...node.labels];
  return node.label ? [node.label] : [];
}

export function getNodeCategories(node) {
  if (Array.isArray(node.categories)) return [...node.categories];
  return node.category ? [node.category] : [];
}

export function matchingVideosForLabel(label, videos) {
  const matchingIds = new Set(label.matchingVideoIds ?? []);
  return videos.filter((video) => matchingIds.has(video.id));
}

export function getRepresentationFilterVisibility(representation) {
  if (!['video', 'video-pixel', 'label'].includes(representation)) {
    throw new Error(`unsupported representation: ${representation}`);
  }
  const isVideoSpace = representation !== 'label';
  return {
    showCategory: true,
    showLabel: isVideoSpace,
    showSource: isVideoSpace,
    showPipeline: isVideoSpace,
    showLabelSize: representation === 'label',
    showSimilarityThreshold: true,
  };
}
