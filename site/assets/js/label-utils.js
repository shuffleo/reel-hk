export const LABEL_SCENE_DARK = '#121212';
export const LABEL_PLATE_OPAQUE = LABEL_SCENE_DARK;

const CATEGORY_COLORS = Object.freeze({
  B: '#ff6b6b',
  E: '#ffd166',
  A: '#c77dff',
  M: '#4dabf7',
  S: '#64dfdf',
});

function channelToLinear(channel) {
  const value = channel / 255;
  return value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

export function parseHexColor(hex) {
  const match = /^#([0-9a-f]{6})$/i.exec(String(hex ?? ''));
  if (!match) throw new Error(`unsupported hex color: ${hex}`);
  return {
    r: Number.parseInt(match[1].slice(0, 2), 16),
    g: Number.parseInt(match[1].slice(2, 4), 16),
    b: Number.parseInt(match[1].slice(4, 6), 16),
  };
}

export function relativeLuminance(hex) {
  const { r, g, b } = parseHexColor(hex);
  return (
    0.2126 * channelToLinear(r)
    + 0.7152 * channelToLinear(g)
    + 0.0722 * channelToLinear(b)
  );
}

export function contrastRatio(foregroundHex, backgroundHex) {
  const lighter = Math.max(
    relativeLuminance(foregroundHex),
    relativeLuminance(backgroundHex),
  );
  const darker = Math.min(
    relativeLuminance(foregroundHex),
    relativeLuminance(backgroundHex),
  );
  return (lighter + 0.05) / (darker + 0.05);
}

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
  if (!['video', 'video-pixel', 'label', 'beams'].includes(representation)) {
    throw new Error(`unsupported representation: ${representation}`);
  }
  const isVideoSpace = representation === 'video' || representation === 'video-pixel';
  return {
    showCategory: true,
    showLabel: isVideoSpace,
    showSource: isVideoSpace,
    showPipeline: isVideoSpace,
    showLabelSize: representation === 'label' || representation === 'beams',
    showSimilarityThreshold: true,
  };
}
