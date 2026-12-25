import { packXyPositions, arrangeRankedXy } from './pixel-xy-axis.js';

export const REPRESENTATIONS = Object.freeze(['video', 'video-pixel', 'label', 'beams', 'ui-kit']);
export const LAYOUTS = Object.freeze([
  '3d',
  '2d-grid',
  '2d-scatter',
  'xy-axis',
  'keyword',
  'video',
  'analysis',
  'empty',
]);
export const EMBEDDING_LAYOUTS = Object.freeze(['3d', '2d-grid', '2d-scatter']);
export const BEAMS_LAYOUTS = Object.freeze(['keyword', 'video']);
/** Layout of `video-pixel` only — not a fifth space. See README and docs/data-schema.md. */
export const PIXEL_ANALYSIS_LAYOUT = 'analysis';
export const PIXEL_XY_LAYOUT = 'xy-axis';
export const BEAMS_CODES = Object.freeze(['B', 'E', 'A', 'M', 'S']);

export const VIEW_SETTING_RANGES = Object.freeze({
  thumbnailScale: Object.freeze({ min: 0.2, max: 2.5, step: 0.05 }),
  labelSize: Object.freeze({ min: 6, max: 96, step: 1 }),
  gridGap: Object.freeze({ min: 4, max: 96, step: 1 }),
  gridColumns: Object.freeze({ min: 1, max: 100, step: 1 }),
  scatterScale: Object.freeze({ min: 0.5, max: 80, step: 0.5 }),
  beamsInterGridGap: Object.freeze({ min: 4, max: 96, step: 1 }),
  beamsWithinGridGap: Object.freeze({ min: 2, max: 96, step: 1 }),
  beamsHeaderGap: Object.freeze({ min: 0, max: 96, step: 1 }),
  beamsTitleSize: Object.freeze({ min: 12, max: 64, step: 1 }),
  similarityThreshold: Object.freeze({ min: 0.25, max: 0.85, step: 0.01 }),
  similarityDim: Object.freeze({ min: 0, max: 1, step: 0.05 }),
});

/** HTML zoom max. Reachable only if minDistance = fitDistance / (max/100). */
export const MAX_ZOOM_PERCENT = 1500;
export const PLACEHOLDER_TINT_FEATURES = Object.freeze([
  'IP_RMean',
  'IP_GMean',
  'IP_BMean',
]);

export function meshTintFromImageplotMeans(record) {
  const r = Number(record?.IP_RMean);
  const g = Number(record?.IP_GMean);
  const b = Number(record?.IP_BMean);
  if (![r, g, b].every((value) => Number.isFinite(value))) {
    return { r: 1, g: 1, b: 1 };
  }
  return {
    r: Math.min(1, Math.max(0, r)),
    g: Math.min(1, Math.max(0, g)),
    b: Math.min(1, Math.max(0, b)),
  };
}

export const MOTION = Object.freeze({
  layoutMs: 1500,
  layoutEase: 'quadraticOut',
  focusMs: 720,
  focusEase: 'cubicOut',
  fadeMs: 360,
  fadeEase: 'quadraticOut',
  overlayMs: 160,
  overlayEase: 'quadraticOut',
  panMs: 280,
});

/** Focus column: hero 80% / related 20% of the topbar–HUD usable band. */
export const FOCUS_PRESENTATION_SCREEN = Object.freeze({
  centerViewportFraction: 0.8,
  relatedViewportFraction: 0.2,
  columnGapPx: 24,
  rowGapPx: 12,
  distanceSpanPx: 32,
  badgePadPx: 8,
  badgeHeightPx: 28,
  headerPadPx: 8,
  minScale: 0.5,
  maxScale: 8,
});

export function canvasPixelRatio(devicePixelRatio = 1, focusHeadroom = 2) {
  const dpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0
    ? devicePixelRatio
    : 1;
  const headroom = Number.isFinite(focusHeadroom) && focusHeadroom > 0
    ? focusHeadroom
    : 2;
  return Math.min(4, Math.max(2, dpr) * headroom);
}

export const VIEW_SETTING_DEFAULTS = Object.freeze({
  video: Object.freeze({
    '3d': Object.freeze({
      thumbnailScale: 0.7,
      labelSize: 56,
      gridGap: 4,
      gridColumns: 15,
      scatterScale: 45,
      beamsInterGridGap: 12,
      beamsWithinGridGap: 2,
      similarityThreshold: 0.8,
      similarityDim: 0.65,
    }),
    '2d-grid': Object.freeze({
      thumbnailScale: 0.7,
      labelSize: 56,
      gridGap: 10,
      gridColumns: 20,
      scatterScale: 45,
      beamsInterGridGap: 12,
      beamsWithinGridGap: 2,
      similarityThreshold: 0.8,
      similarityDim: 0.65,
    }),
    '2d-scatter': Object.freeze({
      thumbnailScale: 0.6,
      labelSize: 56,
      gridGap: 4,
      gridColumns: 15,
      scatterScale: 66,
      beamsInterGridGap: 12,
      beamsWithinGridGap: 2,
      similarityThreshold: 0.8,
      similarityDim: 0.65,
    }),
  }),
  'video-pixel': Object.freeze({
    '3d': Object.freeze({
      thumbnailScale: 0.7,
      labelSize: 56,
      gridGap: 4,
      gridColumns: 15,
      scatterScale: 45,
      beamsInterGridGap: 12,
      beamsWithinGridGap: 2,
      similarityThreshold: 0.85,
      similarityDim: 0.65,
    }),
    '2d-grid': Object.freeze({
      thumbnailScale: 0.7,
      labelSize: 56,
      gridGap: 10,
      gridColumns: 20,
      scatterScale: 45,
      beamsInterGridGap: 12,
      beamsWithinGridGap: 2,
      similarityThreshold: 0.85,
      similarityDim: 0.65,
    }),
    '2d-scatter': Object.freeze({
      thumbnailScale: 0.6,
      labelSize: 56,
      gridGap: 4,
      gridColumns: 15,
      scatterScale: 66,
      beamsInterGridGap: 12,
      beamsWithinGridGap: 2,
      similarityThreshold: 0.85,
      similarityDim: 0.65,
    }),
    'xy-axis': Object.freeze({
      thumbnailScale: 0.35,
      labelSize: 56,
      gridGap: 4,
      gridColumns: 15,
      scatterScale: 0.5,
      beamsInterGridGap: 12,
      beamsWithinGridGap: 2,
      similarityThreshold: 0.85,
      similarityDim: 0.65,
    }),
    analysis: Object.freeze({
      thumbnailScale: 1,
      labelSize: 56,
      gridGap: 4,
      gridColumns: 15,
      scatterScale: 45,
      beamsInterGridGap: 12,
      beamsWithinGridGap: 2,
      similarityThreshold: 0.85,
      similarityDim: 0.65,
    }),
  }),
  label: Object.freeze({
    '3d': Object.freeze({
      thumbnailScale: 1,
      labelSize: 24,
      gridGap: 4,
      gridColumns: 10,
      scatterScale: 45,
      beamsInterGridGap: 12,
      beamsWithinGridGap: 2,
      similarityThreshold: 0.61,
      similarityDim: 0.65,
    }),
    '2d-grid': Object.freeze({
      thumbnailScale: 1,
      labelSize: 32,
      gridGap: 4,
      gridColumns: 10,
      scatterScale: 45,
      beamsInterGridGap: 12,
      beamsWithinGridGap: 2,
      similarityThreshold: 0.61,
      similarityDim: 0.65,
    }),
    '2d-scatter': Object.freeze({
      thumbnailScale: 1,
      labelSize: 24,
      gridGap: 4,
      gridColumns: 10,
      scatterScale: 16,
      beamsInterGridGap: 12,
      beamsWithinGridGap: 2,
      similarityThreshold: 0.61,
      similarityDim: 0.65,
    }),
  }),
    beams: Object.freeze({
    keyword: Object.freeze({
      thumbnailScale: 1,
      labelSize: 40,
      gridGap: 4,
      gridColumns: 10,
      scatterScale: 45,
      beamsInterGridGap: 16,
      beamsWithinGridGap: 4,
      beamsHeaderGap: 12,
      beamsTitleSize: 34,
      similarityThreshold: 0.61,
      similarityDim: 0.65,
    }),
    video: Object.freeze({
      thumbnailScale: 0.5,
      labelSize: 24,
      gridGap: 4,
      gridColumns: 10,
      scatterScale: 45,
      beamsInterGridGap: 24,
      beamsWithinGridGap: 2,
      beamsHeaderGap: 12,
      beamsTitleSize: 32,
      similarityThreshold: 0.61,
      similarityDim: 0.65,
    }),
  }),
  'ui-kit': Object.freeze({
    empty: Object.freeze({
      thumbnailScale: 1,
      labelSize: 56,
      gridGap: 4,
      gridColumns: 15,
      scatterScale: 45,
      beamsInterGridGap: 12,
      beamsWithinGridGap: 2,
      similarityThreshold: 0.8,
      similarityDim: 0.65,
    }),
  }),
});

const REPRESENTATION_COORDINATE_KEYS = Object.freeze({
  video: Object.freeze({
    '3d': 'coordinates',
    '2d': 'coordinates2d',
  }),
  'video-pixel': Object.freeze({
    '3d': 'coordinatesPixel',
    '2d': 'coordinatesPixel2d',
  }),
  label: Object.freeze({
    '3d': 'coordinates',
    '2d': 'coordinates2d',
  }),
});

const REPRESENTATION_SIMILARITY_KEYS = Object.freeze({
  video: 'video',
  'video-pixel': 'video-pixel',
  label: 'label',
  beams: 'label',
  'ui-kit': 'ui-kit',
});

const DEFAULT_LAYOUT_OPTIONS = Object.freeze({
  scale: 2.5,
  horizontalSpacing: 40,
  verticalSpacing: 80,
});

function incompatibleLayoutMessage(layout, representation) {
  if (layout === 'analysis') {
    return 'layout analysis is only available for video-pixel';
  }
  if (layout === 'xy-axis') {
    return 'layout xy-axis is only available for video-pixel';
  }
  if (layout === 'empty' || representation === 'ui-kit') {
    return 'layout empty is only available for ui-kit';
  }
  if (layout === 'keyword' || layout === 'video' || representation === 'beams') {
    return `layout ${layout} is only available for beams`;
  }
  return `layout ${layout} is not available for ${representation}`;
}

export function viewSettingsKey(representation, layout) {
  assertSupported(representation, REPRESENTATIONS, 'representation');
  assertSupported(layout, LAYOUTS, 'layout');
  if (!isLayoutCompatibleWithRepresentation(layout, representation)) {
    throw new Error(incompatibleLayoutMessage(layout, representation));
  }
  return `${representation}/${layout}`;
}

export function viewSettingsFor(representation, layout) {
  viewSettingsKey(representation, layout);
  return { ...VIEW_SETTING_DEFAULTS[representation][layout] };
}

export function normalizeViewSetting(name, value) {
  const range = VIEW_SETTING_RANGES[name];
  if (!range) throw new Error(`unsupported view setting: ${name}`);
  const numeric = Number(value);
  if (!Number.isFinite(numeric)) return range.min;
  const clamped = Math.min(range.max, Math.max(range.min, numeric));
  const steps = Math.round((clamped - range.min) / range.step);
  return Number((range.min + steps * range.step).toFixed(4));
}

function assertSupported(value, values, name) {
  if (!values.includes(value)) {
    throw new Error(`unsupported ${name}: ${value}`);
  }
}

export function isTaxonomyLayout(layout) {
  return layout === 'keyword' || layout === 'video';
}

export function isAnalysisLayout(layout) {
  return layout === 'analysis';
}

export function isXyAxisLayout(layout) {
  return layout === 'xy-axis';
}

export function isEmptyLayout(layout) {
  return layout === 'empty';
}

/** True when leaving Pixel Analysis for any other layout (including a space change). */
export function analysisLayoutShouldExit(currentLayout, nextLayout) {
  return isAnalysisLayout(currentLayout) && !isAnalysisLayout(nextLayout);
}

export function beamsVideoKeywordHoverContext(
  labelId,
  instanceIds = [],
  dimStrength = 0,
) {
  if (typeof labelId !== 'string' || !labelId) {
    return { nodeIds: [], edges: [], dimStrength: 0 };
  }
  const prefix = `${labelId}:`;
  const nodeIds = [labelId];
  (instanceIds ?? []).forEach((instanceId) => {
    if (typeof instanceId === 'string' && instanceId.startsWith(prefix)) {
      nodeIds.push(instanceId);
    }
  });
  const numericDim = Number(dimStrength);
  return {
    nodeIds,
    edges: [],
    dimStrength: Number.isFinite(numericDim) ? numericDim : 0,
  };
}

export function representationUsesLabelNodes(representation) {
  return representation === 'label' || representation === 'beams';
}

export function isLayoutCompatibleWithRepresentation(layout, representation) {
  assertSupported(representation, REPRESENTATIONS, 'representation');
  assertSupported(layout, LAYOUTS, 'layout');
  if (representation === 'ui-kit') return layout === 'empty';
  if (representation === 'beams') return isTaxonomyLayout(layout);
  if (layout === 'analysis' || layout === 'xy-axis') return representation === 'video-pixel';
  return layout === '3d' || layout === '2d-grid' || layout === '2d-scatter';
}

export function defaultLayoutForRepresentation(representation, currentLayout) {
  assertSupported(representation, REPRESENTATIONS, 'representation');
  if (
    LAYOUTS.includes(currentLayout)
    && isLayoutCompatibleWithRepresentation(currentLayout, representation)
  ) {
    return currentLayout;
  }
  return representation === 'ui-kit'
    ? 'empty'
    : representation === 'beams' ? 'keyword' : '3d';
}

export function coordinateKeyForRepresentation(representation, layout = '3d') {
  assertSupported(representation, REPRESENTATIONS, 'representation');
  assertSupported(layout, LAYOUTS, 'layout');
  if (
    representation === 'beams'
    || representation === 'ui-kit'
    || layout === 'analysis'
    || layout === 'xy-axis'
    || layout === 'empty'
  ) {
    throw new Error(
      layout === 'analysis'
        ? 'Analysis layout does not use embedding coordinates'
        : layout === 'xy-axis'
          ? 'XY Axis layout does not use embedding coordinates'
          : representation === 'ui-kit' || layout === 'empty'
            ? 'UI Kit does not use embedding coordinates'
            : 'BEAMS layouts do not use embedding coordinates',
    );
  }
  return REPRESENTATION_COORDINATE_KEYS[representation][
    layout === '3d' ? '3d' : '2d'
  ];
}

export function similarityKeyForRepresentation(representation) {
  assertSupported(representation, REPRESENTATIONS, 'representation');
  return REPRESENTATION_SIMILARITY_KEYS[representation];
}

export function migrateViewState(state = {}) {
  const migrated = { ...state };
  if (migrated.layout === 'pixel') {
    return {
      ...migrated,
      representation: 'video-pixel',
      layout: '2d-scatter',
    };
  }
  if (migrated.layout === 'beams') {
    if (
      migrated.representation === 'label'
      || migrated.representation === 'beams'
      || migrated.representation == null
    ) {
      return {
        ...migrated,
        representation: 'beams',
        layout: 'keyword',
      };
    }
    return {
      ...migrated,
      layout: '2d-grid',
    };
  }
  return migrated;
}

export function migrateStoredViewSettings(stored = {}) {
  const next = { ...(stored ?? {}) };
  if (next['label/beams']) {
    next['beams/keyword'] = {
      ...(next['beams/keyword'] ?? {}),
      ...next['label/beams'],
    };
    delete next['label/beams'];
  }
  return next;
}

const previousSizeDefaults = {
  'video/3d': { thumbnailScale: 1 },
  'video/2d-grid': { gridGap: 4 },
  'video/2d-scatter': { thumbnailScale: 0.85, scatterScale: 45 },
  'video-pixel/3d': { thumbnailScale: 1 },
  'video-pixel/2d-grid': { thumbnailScale: 1, gridGap: 4 },
  'video-pixel/2d-scatter': { thumbnailScale: 0.5, scatterScale: 20 },
  'video-pixel/xy-axis': { thumbnailScale: 0.2, scatterScale: 20 },
};

export function migrateViewSizeDefaults(stored, fromVersion = 3) {
  const next = migrateStoredViewSettings(stored);
  const defaultsToReplace = fromVersion >= 5 ? {} : fromVersion === 4 ? {
    'video/2d-scatter': { thumbnailScale: 0.7, scatterScale: 60 },
    'video-pixel/2d-scatter': { thumbnailScale: 0.7, scatterScale: 60 },
  } : previousSizeDefaults;
  for (const [view, defaults] of Object.entries(defaultsToReplace)) {
    if (!next[view] || typeof next[view] !== 'object') continue;
    const settings = { ...next[view] };
    for (const [name, oldValue] of Object.entries(defaults)) {
      if (settings[name] === oldValue) delete settings[name];
    }
    next[view] = settings;
  }
  if (next['video/2d-grid']?.gridColumns === 15) {
    delete next['video/2d-grid'].gridColumns;
  }
  return next;
}

export function responsiveGridColumns(width, height, itemSizes, gap, maxColumns) {
  const count = itemSizes.size;
  if (!count) return 1;
  let totalWidth = 0;
  let totalHeight = 0;
  for (const size of itemSizes.values()) {
    totalWidth += size.width;
    totalHeight += size.height;
  }
  const cellAspect = (totalWidth / count + gap) / (totalHeight / count + gap);
  // Fit scales the entire grid together, so a fixed CSS-pixel minimum cell
  // width would make a full grid unnecessarily tall on portrait screens.
  const target = Math.ceil(Math.sqrt(count * (width / Math.max(1, height)) / cellAspect));
  return Math.min(count, maxColumns, Math.max(3, target));
}

export function responsiveGridGap(width, gap) {
  const room = Math.min(1, Math.max(0, (width - 320) / (720 - 320)));
  return gap * (0.6 + 0.4 * room);
}

export function embeddingThumbnailHoverScale(representation, layout) {
  return (representation === 'video' || representation === 'video-pixel')
    && (layout === '3d' || layout === '2d-grid' || layout === '2d-scatter') ? 2.5 : null;
}

function narrowEmbeddingViewport(width) {
  return Math.min(1, Math.max(0, (900 - width) / (900 - 320)));
}

export function responsiveGlobeThumbnailFactor(width) {
  return 1 / (1 + .45 * narrowEmbeddingViewport(width));
}

export function responsiveSimilarityDensity(width, scale) {
  const spread = 1 + .7 * narrowEmbeddingViewport(width);
  return {
    scale: scale * spread,
    // Fit zooms back out as the cloud grows. Keep the extra room between
    // thumbnails by applying the inverse density change to their screen size.
    thumbnailFactor: Math.min(1.6, VIEW_SETTING_DEFAULTS.video['2d-scatter'].scatterScale / scale) / spread,
  };
}

export function createViewState(options = {}) {
  const {
    representation = 'video',
    layout = '3d',
  } = migrateViewState(options);
  assertSupported(representation, REPRESENTATIONS, 'representation');
  assertSupported(layout, LAYOUTS, 'layout');
  if (!isLayoutCompatibleWithRepresentation(layout, representation)) {
    throw new Error(incompatibleLayoutMessage(layout, representation));
  }
  return { representation, layout };
}

export function planViewTransition(currentState, layout, nodes, options = {}) {
  const nextState = createViewState({ ...currentState, layout });
  const positions = layoutNodes(nodes, nextState.layout, {
    ...options,
    representation: nextState.representation,
  });
  return {
    viewState: nextState,
    positions,
    headers: isTaxonomyLayout(nextState.layout)
      ? layoutBeams(nodes, options).headers
      : [],
  };
}

function valuesForFilter(node, filterKey) {
  if (filterKey === 'source') {
    return [node.source];
  }
  if (filterKey === 'pipeline') {
    return [node.pipelineSlug, node.pipelineLabel].filter(Boolean);
  }
  if (filterKey === 'label') {
    return [node.label, ...(node.labels ?? [])].filter(Boolean);
  }
  if (filterKey === 'category') {
    return [
      node.category,
      node.categoryCode,
      ...(node.categories ?? []),
      ...(node.categoryCodes ?? []),
    ].filter(Boolean);
  }
  return [];
}

export function filterVisualizationNodes(nodes, filters = {}) {
  return nodes.filter((node) => (
    ['category', 'label', 'source', 'pipeline'].every((key) => {
      const selected = filters[key] ?? [];
      if (selected.length === 0) return true;
      const available = valuesForFilter(node, key);
      return selected.some((value) => available.includes(value));
    })
  ));
}

function coordinateFor(node, coordinateKey) {
  const coordinates = node[coordinateKey];
  if (
    !Array.isArray(coordinates)
    || coordinates.length !== 3
    || coordinates.some((value) => !Number.isFinite(value))
  ) {
    return null;
  }
  const [x, y, z] = coordinates;
  return { x, y, z };
}

function sizeFor(node, itemSizes) {
  const size = itemSizes instanceof Map
    ? itemSizes.get(node.id)
    : itemSizes?.[node.id];
  return {
    width: Number.isFinite(size?.width) && size.width > 0 ? size.width : 0,
    height: Number.isFinite(size?.height) && size.height > 0 ? size.height : 0,
  };
}

function projectedCoordinateFor(node, coordinateKey = 'coordinates2d') {
  if (
    !Array.isArray(node[coordinateKey])
    || node[coordinateKey].length !== 2
    || node[coordinateKey].some((value) => !Number.isFinite(value))
  ) {
    return null;
  }
  return node[coordinateKey];
}

function fallbackGridAssignments(nodes, columns) {
  return new Map(nodes.map((node, index) => [
    node.id,
    {
      row: Math.floor(index / columns),
      column: index % columns,
    },
  ]));
}

export function gridCellAssignments(nodes, columns, options = {}) {
  const safeColumns = Math.max(1, Math.floor(columns || 1));
  const coordinateKey = options.coordinateKey ?? 'coordinates2d';
  const rows = Math.max(1, Math.ceil(nodes.length / safeColumns));
  const points = nodes.map((node, index) => ({
    node,
    index,
    coordinates: projectedCoordinateFor(node, coordinateKey),
  }));
  if (points.some((point) => point.coordinates === null)) {
    return fallbackGridAssignments(nodes, safeColumns);
  }

  const assignments = new Map();
  const assign = (indices, rowStart, rowCount, columnStart, columnCount) => {
    if (indices.length === 0) return;
    if (indices.length === 1 || (rowCount === 1 && columnCount === 1)) {
      const point = points[indices[0]];
      assignments.set(point.node.id, {
        row: rowStart,
        column: columnStart,
      });
      return;
    }

    const splitColumns = columnCount > 1 && (
      columnCount >= rowCount || rowCount === 1
    );
    if (splitColumns) {
      const leftColumns = Math.max(1, Math.floor(columnCount / 2));
      const leftCapacity = rowCount * leftColumns;
      const sorted = [...indices].sort((left, right) => (
        points[left].coordinates[0] - points[right].coordinates[0]
        || points[left].coordinates[1] - points[right].coordinates[1]
        || points[left].index - points[right].index
      ));
      const leftCount = Math.min(
        Math.max(1, sorted.length - 1),
        leftCapacity,
      );
      assign(
        sorted.slice(0, leftCount),
        rowStart,
        rowCount,
        columnStart,
        leftColumns,
      );
      assign(
        sorted.slice(leftCount),
        rowStart,
        rowCount,
        columnStart + leftColumns,
        columnCount - leftColumns,
      );
      return;
    }

    const topRows = Math.max(1, Math.floor(rowCount / 2));
    const topCapacity = topRows * columnCount;
    const sorted = [...indices].sort((left, right) => (
      points[left].coordinates[1] - points[right].coordinates[1]
      || points[left].coordinates[0] - points[right].coordinates[0]
      || points[left].index - points[right].index
    ));
    const topCount = Math.min(
      Math.max(1, sorted.length - 1),
      topCapacity,
    );
    assign(
      sorted.slice(0, topCount),
      rowStart,
      topRows,
      columnStart,
      columnCount,
    );
    assign(
      sorted.slice(topCount),
      rowStart + topRows,
      rowCount - topRows,
      columnStart,
      columnCount,
    );
  };

  assign(
    points.map((point) => point.index),
    0,
    rows,
    0,
    safeColumns,
  );
  return assignments;
}

function beamSortOrder(node, taxonomy) {
  const labels = taxonomy?.[node.categoryCode]?.labels ?? [];
  const order = labels.indexOf(node.text);
  return [
    order === -1 ? Number.POSITIVE_INFINITY : order,
    node.text ?? '',
    node.id,
  ];
}

function stackItemsFor(nodeId, stacks) {
  if (!stacks) return [];
  const items = stacks instanceof Map ? stacks.get(nodeId) : stacks[nodeId];
  return Array.isArray(items) ? items : [];
}

function wrapStack(items, columns, horizontalSpacing, verticalSpacing) {
  if (!Array.isArray(items) || items.length === 0) {
    return { width: 0, height: 0, placements: [] };
  }
  const columnCount = Math.max(1, Math.min(columns, items.length));
  const rows = Math.ceil(items.length / columns);
  const columnWidths = Array.from({ length: columns }, () => 0);
  const rowHeights = Array.from({ length: rows }, () => 0);
  items.forEach((item, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    const width = Number.isFinite(item.width) && item.width > 0 ? item.width : 0;
    const height = Number.isFinite(item.height) && item.height > 0 ? item.height : 0;
    columnWidths[column] = Math.max(columnWidths[column], width);
    rowHeights[row] = Math.max(rowHeights[row], height);
  });
  const width = columnWidths.reduce((total, value) => total + value, 0)
    + Math.max(0, columnCount - 1) * horizontalSpacing;
  const height = rowHeights.reduce((total, value) => total + value, 0)
    + Math.max(0, rows - 1) * verticalSpacing;
  const columnOffsets = [];
  let columnCursor = 0;
  columnWidths.forEach((columnWidth) => {
    columnOffsets.push(columnCursor);
    columnCursor += columnWidth + horizontalSpacing;
  });
  let rowCursor = 0;
  const rowCentersFromTop = rowHeights.map((rowHeight) => {
    const center = rowCursor + rowHeight / 2;
    rowCursor += rowHeight + verticalSpacing;
    return center;
  });
  const placements = items.map((item, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    const itemWidth = Number.isFinite(item.width) && item.width > 0 ? item.width : 0;
    const itemHeight = Number.isFinite(item.height) && item.height > 0 ? item.height : 0;
    return {
      id: item.id,
      videoId: item.videoId ?? item.id,
      width: itemWidth,
      height: itemHeight,
      row,
      column,
      localX: columnOffsets[column] + columnWidths[column] / 2 - width / 2,
      localY: rowCentersFromTop[row],
    };
  });
  return { width, height, placements };
}

export function layoutBeams(nodes, options = {}) {
  const taxonomy = options.taxonomy;
  if (!taxonomy || typeof taxonomy !== 'object') {
    throw new Error('BEAMS taxonomy is required');
  }
  const unsupported = nodes.find((node) => !BEAMS_CODES.includes(node.categoryCode));
  if (unsupported) {
    throw new Error(`unsupported BEAMS category: ${unsupported.categoryCode}`);
  }

  const columns = Math.max(1, Math.min(3, Math.floor(options.columns ?? 3)));
  const horizontalSpacing = Number.isFinite(options.horizontalSpacing)
    ? options.horizontalSpacing
    : 2;
  const verticalSpacing = Number.isFinite(options.verticalSpacing)
    ? options.verticalSpacing
    : 2;
  const interGridGap = Number.isFinite(options.interGridGap)
    ? options.interGridGap
    : 12;
  const headerHeight = Number.isFinite(options.headerHeight)
    ? options.headerHeight
    : 44;
  const headerGap = Number.isFinite(options.headerGap)
    ? options.headerGap
    : verticalSpacing;

  const gridPlans = (options.codes?.length ? options.codes : BEAMS_CODES).map((code) => {
    const groupColumns = options.columnsByCode?.[code] ?? columns;
    const group = nodes
      .filter((node) => node.categoryCode === code)
      .sort((left, right) => {
        const leftOrder = beamSortOrder(left, taxonomy);
        const rightOrder = beamSortOrder(right, taxonomy);
        return leftOrder[0] - rightOrder[0]
          || leftOrder[1].localeCompare(rightOrder[1])
          || leftOrder[2].localeCompare(rightOrder[2]);
      });
    const rows = Math.max(1, Math.ceil(Math.max(group.length, 1) / groupColumns));
    const columnWidths = Array.from({ length: groupColumns }, () => 0);
    const rowHeights = Array.from({ length: rows }, () => 0);
    const cellPlans = group.map((node, index) => {
      const column = index % groupColumns;
      const row = Math.floor(index / groupColumns);
      const labelSize = sizeFor(node, options.itemSizes);
      const stack = wrapStack(
        stackItemsFor(node.id, options.stacks),
        groupColumns,
        horizontalSpacing,
        verticalSpacing,
      );
      const width = Math.max(labelSize.width, stack.width);
      const height = labelSize.height
        + (stack.height > 0 ? verticalSpacing + stack.height : 0);
      columnWidths[column] = Math.max(columnWidths[column], width);
      rowHeights[row] = Math.max(rowHeights[row], height);
      return {
        node,
        column,
        row,
        labelSize,
        stack,
        width,
        height,
      };
    });
    const width = columnWidths.reduce((total, value) => total + value, 0)
      + Math.max(0, groupColumns - 1) * horizontalSpacing;
    const contentHeight = rowHeights.reduce((total, value) => total + value, 0)
      + Math.max(0, rows - 1) * verticalSpacing;
    const height = headerHeight + headerGap + contentHeight;
    return {
      code,
      group,
      cellPlans,
      rows,
      columnWidths,
      rowHeights,
      width,
      height,
      contentHeight,
    };
  });

  const totalWidth = gridPlans.reduce((total, grid) => total + grid.width, 0)
    + Math.max(0, gridPlans.length - 1) * interGridGap;
  const totalHeight = Math.max(...gridPlans.map((grid) => grid.height));
  let cursorX = -totalWidth / 2;
  let zIndex = 0;
  const items = [];
  const stackItems = [];
  const headers = [];
  const topY = totalHeight / 2;

  gridPlans.forEach((grid) => {
    const headerY = topY - headerHeight / 2;
    headers.push({
      code: grid.code,
      nameZh: taxonomy[grid.code].nameZh,
      nameEn: taxonomy[grid.code].nameEn,
      left: cursorX,
      position: {
        x: cursorX + grid.width / 2,
        y: headerY,
        z: 0,
      },
      width: grid.width,
      height: headerHeight,
    });

    const columnOffsets = [];
    let columnCursor = cursorX;
    grid.columnWidths.forEach((width) => {
      columnOffsets.push(columnCursor);
      columnCursor += width + horizontalSpacing;
    });

    let rowCursor = topY - headerHeight - headerGap;
    const rowCenters = grid.rowHeights.map((height) => {
      const center = rowCursor - height / 2;
      rowCursor -= height + verticalSpacing;
      return center;
    });

    grid.cellPlans.forEach((cell) => {
      const cellHeight = grid.rowHeights[cell.row];
      const cellWidth = grid.columnWidths[cell.column];
      const columnLeft = columnOffsets[cell.column];
      const cellCenterY = rowCenters[cell.row];
      const cellTop = cellCenterY + cellHeight / 2;
      const hasStack = cell.stack.placements.length > 0;
      items.push({
        id: cell.node.id,
        categoryCode: grid.code,
        row: cell.row,
        column: cell.column,
        left: columnLeft,
        position: {
          x: columnLeft + cell.labelSize.width / 2,
          y: hasStack ? cellTop - cell.labelSize.height / 2 : cellCenterY,
          z: zIndex === 0 ? 0 : -zIndex * 0.01,
        },
        width: cell.labelSize.width,
        height: cell.labelSize.height,
        cellWidth,
      });
      zIndex += 1;
      if (!hasStack) return;
      const stackTop = cellTop - cell.labelSize.height - verticalSpacing;
      const stackCenterX = columnLeft + cell.stack.width / 2;
      cell.stack.placements.forEach((placement) => {
        stackItems.push({
          id: `${cell.node.id}:${placement.videoId}`,
          videoId: placement.videoId,
          labelId: cell.node.id,
          categoryCode: grid.code,
          row: placement.row,
          column: placement.column,
          left: columnLeft,
          position: {
            x: stackCenterX + placement.localX,
            y: stackTop - placement.localY,
            z: zIndex === 0 ? 0 : -zIndex * 0.01,
          },
          width: placement.width,
          height: placement.height,
        });
        zIndex += 1;
      });
    });

    cursorX += grid.width + interGridGap;
  });

  return { items, headers, stackItems };
}

/** Center and uniformly scale an embedding projection without changing distance ratios. */
function fitEmbeddingCloud(projected, scale) {
  if (!projected.length) return [];
  const axes = ['x', 'y', 'z'];
  const center = Object.fromEntries(axes.map(axis => [
    axis, projected.reduce((sum, {position}) => sum + position[axis], 0) / projected.length,
  ]));
  const radius = Math.max(...projected.map(({position}) =>
    Math.hypot(...axes.map(axis => position[axis] - center[axis])),
  ));
  // Bound the magnification so near-identical points do not become a sparse shell.
  const normalization = radius > 1e-6
    ? Math.max(.45, Math.min(2.5, (38 + Math.sqrt(projected.length) * 15) / radius))
    : 1;
  return projected.map(({id, position}) => ({
    id,
    position: Object.fromEntries(axes.map(axis => [
      axis, (position[axis] - center[axis]) * normalization * scale,
    ])),
  }));
}

export function layoutNodes(nodes, layout, options = {}) {
  const representation = options.representation ?? 'video';
  assertSupported(representation, REPRESENTATIONS, 'representation');
  assertSupported(layout, LAYOUTS, 'layout');
  if (!isLayoutCompatibleWithRepresentation(layout, representation)) {
    throw new Error(incompatibleLayoutMessage(layout, representation));
  }
  if (layout === 'analysis' || layout === 'empty') {
    return [];
  }
  const settings = { ...DEFAULT_LAYOUT_OPTIONS, ...options };

  if (layout === '3d') {
    const coordinateKey = coordinateKeyForRepresentation(representation, layout);
    const projected = nodes.map((node) => {
      const coordinates = coordinateFor(node, coordinateKey);
      if (!coordinates) {
        throw new Error(
          `${representation} 3D layout requires a validated ${coordinateKey} projection`,
        );
      }
      return {id: node.id, position: coordinates};
    });
    return settings.fitEmbeddingCloud
      ? fitEmbeddingCloud(projected, settings.scale)
      : projected.map(({id, position: {x, y, z}}) => ({
        id, position: {x: x * settings.scale, y: y * settings.scale, z: z * settings.scale},
      }));
  }

  if (layout === '2d-scatter' || layout === 'xy-axis') {
    const coordinateKey = layout === 'xy-axis' ? 'coordinatesXy' : coordinateKeyForRepresentation(representation, layout);
    if (!nodes.every((node) => (
      Array.isArray(node[coordinateKey])
      && node[coordinateKey].length === 2
      && node[coordinateKey].every((value) => Number.isFinite(value))
    ))) {
      throw new Error(
        layout === 'xy-axis'
          ? `${representation} XY Axis requires min-max IP feature coordinates`
          : `${representation} 2D scatter requires a validated ${coordinateKey} projection`,
      );
    }
    const mapped = nodes.map((node, index) => {
      const coordinates = node[coordinateKey];
      return {
        id: node.id,
        position: {
          x: coordinates[0] * settings.scale,
          y: coordinates[1] * settings.scale,
          z: index === 0 ? 0 : -index * 0.01,
        },
      };
    });
    if (layout !== 'xy-axis') {
      return mapped;
    }
    if (settings.xyFrame) return arrangeRankedXy(mapped, { ...settings, ...settings.xyFrame });
    return packXyPositions(mapped, {
      halfWidth: settings.halfWidth,
      halfHeight: settings.halfHeight,
      itemHalves: settings.itemHalves,
    });
  }

  if (isTaxonomyLayout(layout)) {
    const result = layoutBeams(nodes, options);
    const positions = result.items.map((item) => ({
      id: item.id,
      position: item.position,
    }));
    if (layout === 'video') {
      positions.push(...result.stackItems.map((item) => ({
        id: item.id,
        position: item.position,
      })));
    }
    return positions;
  }

  const columns = Math.max(
    1,
    Math.floor(settings.columns ?? Math.ceil(Math.sqrt(nodes.length))),
  );
  const assignments = gridCellAssignments(nodes, columns, {
    coordinateKey: coordinateKeyForRepresentation(representation, '2d-grid'),
  });
  const rowCount = Math.max(1, Math.ceil(nodes.length / columns));
  const columnWidths = Array.from({ length: columns }, () => 0);
  const rowHeights = Array.from({ length: rowCount }, () => 0);
  nodes.forEach((node) => {
    const assignment = assignments.get(node.id);
    const size = sizeFor(node, settings.itemSizes);
    columnWidths[assignment.column] = Math.max(
      columnWidths[assignment.column],
      size.width,
    );
    rowHeights[assignment.row] = Math.max(
      rowHeights[assignment.row],
      size.height,
    );
  });

  if (settings.uniformGrid) {
    const tileHeight = Math.max(...rowHeights);
    const tileWidth = Math.max(...columnWidths);
    rowHeights.fill(tileHeight);
    columnWidths.fill(tileWidth);
  }
  const totalWidth = columnWidths.reduce((total, width) => total + width, 0)
    + Math.max(0, columns - 1) * settings.horizontalSpacing;
  const totalHeight = rowHeights.reduce((total, height) => total + height, 0)
    + Math.max(0, rowCount - 1) * settings.verticalSpacing;
  const columnOffsets = [];
  let columnCursor = -totalWidth / 2;
  columnWidths.forEach((width) => {
    columnOffsets.push(columnCursor);
    columnCursor += width + settings.horizontalSpacing;
  });
  let cursorY = totalHeight / 2;
  const positionsById = new Map();
  const rowCenters = rowHeights.map((height) => {
    const center = cursorY - height / 2;
    cursorY -= height + settings.verticalSpacing;
    return center;
  });
  nodes.forEach((node) => {
    const assignment = assignments.get(node.id);
    const size = sizeFor(node, settings.itemSizes);
    positionsById.set(node.id, {
      x: columnOffsets[assignment.column] + columnWidths[assignment.column] / 2,
      y: rowCenters[assignment.row],
      z: settings.planarGrid || settings.uniformGrid || (assignment.row * columns + assignment.column) === 0
        ? 0
        : -(assignment.row * columns + assignment.column) * 0.01,
      width: size.width,
      height: size.height,
    });
  });

  return nodes.map((node) => ({
    id: node.id,
    position: {
      x: positionsById.get(node.id).x,
      y: positionsById.get(node.id).y,
      z: positionsById.get(node.id).z,
    },
  }));
}

export function calculateBounds(points) {
  if (points.length === 0) return null;
  const first = points[0];
  const min = { x: first.x, y: first.y, z: first.z };
  const max = { x: first.x, y: first.y, z: first.z };

  points.slice(1).forEach((point) => {
    min.x = Math.min(min.x, point.x);
    min.y = Math.min(min.y, point.y);
    min.z = Math.min(min.z, point.z);
    max.x = Math.max(max.x, point.x);
    max.y = Math.max(max.y, point.y);
    max.z = Math.max(max.z, point.z);
  });

  const size = {
    x: max.x - min.x,
    y: max.y - min.y,
    z: max.z - min.z,
  };
  return {
    min,
    max,
    center: {
      x: (min.x + max.x) / 2,
      y: (min.y + max.y) / 2,
      z: (min.z + max.z) / 2,
    },
    size,
  };
}

function median(values) {
  const sorted = [...values].sort((left, right) => left - right);
  if (sorted.length === 0) return 0;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0
    ? (sorted[middle - 1] + sorted[middle]) / 2
    : sorted[middle];
}

export function calculateRobustBounds(points) {
  if (points.length === 0) return null;
  const bounds = calculateBounds(points);
  const center = {
    x: median(points.map((point) => point.x)),
    y: median(points.map((point) => point.y)),
    z: median(points.map((point) => point.z)),
  };
  return {
    ...bounds,
    center,
    extent: {
      x: Math.max(
        Math.abs(bounds.min.x - center.x),
        Math.abs(bounds.max.x - center.x),
      ),
      y: Math.max(
        Math.abs(bounds.min.y - center.y),
        Math.abs(bounds.max.y - center.y),
      ),
      z: Math.max(
        Math.abs(bounds.min.z - center.z),
        Math.abs(bounds.max.z - center.z),
      ),
    },
  };
}

export function computeFitDistance(bounds, verticalFovRadians, aspect, margin = 1.1) {
  if (!bounds) throw new Error('bounds are required');
  if (!Number.isFinite(verticalFovRadians) || verticalFovRadians <= 0) {
    throw new Error('vertical field of view must be positive');
  }
  if (!Number.isFinite(aspect) || aspect <= 0) {
    throw new Error('aspect ratio must be positive');
  }
  if (!Number.isFinite(margin) || margin < 1) {
    throw new Error('fit margin must be at least one');
  }

  const verticalHalfFov = verticalFovRadians / 2;
  const horizontalHalfFov = Math.atan(Math.tan(verticalHalfFov) * aspect);
  const verticalRadius = bounds.extent?.y ?? bounds.size.y / 2;
  const horizontalRadius = bounds.extent?.x ?? bounds.size.x / 2;
  const depthRadius = bounds.extent?.z ?? bounds.size.z / 2;
  const verticalDistance = verticalRadius / Math.tan(verticalHalfFov);
  const horizontalDistance = horizontalRadius / Math.tan(horizontalHalfFov);
  const depthDistance = depthRadius;
  return Math.max(verticalDistance, horizontalDistance, depthDistance, 1) * margin;
}

export function worldHeightForScreenPixels(
  pixels,
  distance,
  verticalFovRadians,
  viewportHeight,
) {
  if (
    !Number.isFinite(pixels)
    || pixels <= 0
    || !Number.isFinite(distance)
    || distance <= 0
    || !Number.isFinite(verticalFovRadians)
    || verticalFovRadians <= 0
    || !Number.isFinite(viewportHeight)
    || viewportHeight <= 0
  ) {
    return 0;
  }
  return (
    2
    * distance
    * Math.tan(verticalFovRadians / 2)
    * (pixels / viewportHeight)
  );
}

export function fitCameraLimits(
  distance,
  {
    minimumFar = 2000,
    minimumMaxDistance = 1400,
    multiplier = 1.25,
    padding = 100,
  } = {},
) {
  if (!Number.isFinite(distance) || distance <= 0) {
    throw new Error('fit distance must be positive');
  }
  const requiredDistance = distance * multiplier;
  return {
    maxDistance: Math.max(minimumMaxDistance, requiredDistance),
    far: Math.max(minimumFar, requiredDistance + padding),
  };
}

export function minDistanceForMaxZoom(
  fitDistance,
  maxZoomPercent = MAX_ZOOM_PERCENT,
) {
  if (!Number.isFinite(fitDistance) || fitDistance <= 0) {
    throw new Error('fit distance must be positive');
  }
  if (!Number.isFinite(maxZoomPercent) || maxZoomPercent <= 0) {
    throw new Error('max zoom percent must be positive');
  }
  return fitDistance / (maxZoomPercent / 100);
}

/** Freeze layout extents so the next Fit does not measure screen-scaled size. */
export function stampLayoutFitExtents(userData) {
  if (!userData || typeof userData !== 'object') {
    throw new Error('userData is required');
  }
  const halfWidth = Number(userData.layoutFitHalfWidth ?? userData.fitHalfWidth);
  const halfHeight = Number(userData.layoutFitHalfHeight ?? userData.fitHalfHeight);
  if (
    !Number.isFinite(halfWidth)
    || halfWidth <= 0
    || !Number.isFinite(halfHeight)
    || halfHeight <= 0
  ) {
    throw new Error('layout fit extents must be positive');
  }
  if (!Number.isFinite(userData.layoutFitHalfWidth)) {
    userData.layoutFitHalfWidth = halfWidth;
  }
  if (!Number.isFinite(userData.layoutFitHalfHeight)) {
    userData.layoutFitHalfHeight = halfHeight;
  }
  return userData;
}

export function fitExtentsForUserData(userData) {
  if (!userData || typeof userData !== 'object') {
    throw new Error('userData is required');
  }
  const halfWidth = Number(userData.layoutFitHalfWidth ?? userData.fitHalfWidth);
  const halfHeight = Number(userData.layoutFitHalfHeight ?? userData.fitHalfHeight);
  if (!Number.isFinite(halfWidth) || !Number.isFinite(halfHeight)) {
    throw new Error('fit extents are required');
  }
  return { halfWidth, halfHeight };
}

export function cameraDistanceForZoom(
  fitDistance,
  percentage,
  minimumDistance = 0,
  maximumDistance = Infinity,
) {
  if (!Number.isFinite(fitDistance) || fitDistance <= 0) {
    throw new Error('fit distance must be positive');
  }
  if (!Number.isFinite(percentage) || percentage <= 0) {
    throw new Error('zoom percentage must be positive');
  }
  if (
    !Number.isFinite(minimumDistance)
    || minimumDistance < 0
    || minimumDistance > maximumDistance
  ) {
    throw new Error('minimum camera distance is invalid');
  }
  if (maximumDistance !== Infinity && (
    !Number.isFinite(maximumDistance) || maximumDistance <= 0
  )) {
    throw new Error('maximum camera distance is invalid');
  }
  const distance = fitDistance * (100 / percentage);
  return Math.min(maximumDistance, Math.max(minimumDistance, distance));
}

export function zoomPercentageForDistance(fitDistance, distance) {
  if (!Number.isFinite(fitDistance) || fitDistance <= 0) {
    throw new Error('fit distance must be positive');
  }
  if (!Number.isFinite(distance) || distance <= 0) {
    throw new Error('camera distance must be positive');
  }
  return (fitDistance / distance) * 100;
}

function finiteVec3(value) {
  const x = Number(value?.x);
  const y = Number(value?.y);
  const z = Number(value?.z);
  if (![x, y, z].every(Number.isFinite)) return null;
  return { x, y, z };
}

export function parseCameraPose(text) {
  if (typeof text !== 'string') return null;
  const trimmed = text.trim();
  if (!trimmed) return null;
  const positionMatch = trimmed.match(
    /\bp\s*:\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/i,
  );
  const targetMatch = trimmed.match(
    /\bt\s*:\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)\s*,\s*(-?\d+(?:\.\d+)?)/i,
  );
  if (!positionMatch || !targetMatch) return null;
  const pose = {
    position: {
      x: Number(positionMatch[1]),
      y: Number(positionMatch[2]),
      z: Number(positionMatch[3]),
    },
    target: {
      x: Number(targetMatch[1]),
      y: Number(targetMatch[2]),
      z: Number(targetMatch[3]),
    },
  };
  const zoomMatch = trimmed.match(/\bz\s*:\s*(-?\d+(?:\.\d+)?)/i);
  if (zoomMatch) pose.zoomPercentage = Number(zoomMatch[1]);
  return pose;
}

export function normalizeCameraPose(pose) {
  if (pose == null) return null;
  if (typeof pose === 'string') return parseCameraPose(pose);
  const position = finiteVec3(pose.position);
  const target = finiteVec3(pose.target);
  if (!position || !target) return null;
  const normalized = { position, target };
  if (Number.isFinite(Number(pose.zoomPercentage))) {
    normalized.zoomPercentage = Number(pose.zoomPercentage);
  }
  return normalized;
}

export function serializeCameraPose(pose) {
  const normalized = normalizeCameraPose(pose);
  if (!normalized) return '';
  const formatVec = ({ x, y, z }) => `${x.toFixed(2)},${y.toFixed(2)},${z.toFixed(2)}`;
  const parts = [
    `p:${formatVec(normalized.position)}`,
    `t:${formatVec(normalized.target)}`,
  ];
  if (Number.isFinite(normalized.zoomPercentage)) {
    parts.push(`z:${Math.round(normalized.zoomPercentage)}`);
  }
  return parts.join(' ');
}

export function cameraPoseMatches(actual, expected, epsilon = 0.05) {
  const left = normalizeCameraPose(actual);
  const right = normalizeCameraPose(expected);
  if (!left || !right) return false;
  const limit = Number.isFinite(epsilon) && epsilon >= 0 ? epsilon : 0.05;
  const close = (first, second) => (
    Math.abs(first.x - second.x) <= limit
    && Math.abs(first.y - second.y) <= limit
    && Math.abs(first.z - second.z) <= limit
  );
  return close(left.position, right.position) && close(left.target, right.target);
}

export function panDeltaForDirection(direction, step, right, up) {
  if (!['up', 'down', 'left', 'right'].includes(direction)) {
    throw new Error(`unsupported pan direction: ${direction}`);
  }
  if (!Number.isFinite(step) || step < 0) {
    throw new Error('pan step must be non-negative');
  }
  if (!right || !up) throw new Error('camera basis vectors are required');
  const sign = direction === 'left' || direction === 'down' ? -1 : 1;
  const basis = direction === 'left' || direction === 'right' ? right : up;
  return {
    x: basis.x * step * sign || 0,
    y: basis.y * step * sign || 0,
    z: basis.z * step * sign || 0,
  };
}

export function getControlPolicy(layout, autoRotate = false, options = {}) {
  assertSupported(layout, LAYOUTS, 'layout');
  const is3d = layout === '3d';
  const focusLocked = Boolean(options.focusLocked);
  if (layout === 'analysis' || layout === 'empty') {
    return {
      showOrbit: false,
      showFit: false,
      enableRotate: false,
      enablePan: false,
      enableZoom: false,
      screenSpacePanning: true,
      primaryMouseAction: 'pan',
      autoRotate: false,
    };
  }
  if (focusLocked) {
    return {
      showOrbit: false,
      showFit: false,
      enableRotate: false,
      enablePan: false,
      enableZoom: false,
      screenSpacePanning: !is3d,
      primaryMouseAction: is3d ? 'rotate' : 'pan',
      autoRotate: false,
    };
  }
  return {
    showOrbit: is3d,
    showFit: true,
    enableRotate: is3d,
    enablePan: true,
    enableZoom: true,
    screenSpacePanning: !is3d,
    primaryMouseAction: is3d ? 'rotate' : 'pan',
    autoRotate: is3d && Boolean(autoRotate),
  };
}

export function similarityDistance(similarity) {
  const safeSimilarity = Number.isFinite(similarity)
    ? Math.min(1, Math.max(-1, similarity))
    : 0;
  return 1 - safeSimilarity;
}

export function unitScaleForImageAspect(imageAspect, planeAspect = 256 / 455) {
  const plane = Number.isFinite(planeAspect) && planeAspect > 0
    ? planeAspect
    : 256 / 455;
  if (!Number.isFinite(imageAspect) || imageAspect <= 0) {
    return { x: 1, y: 1, z: 1 };
  }
  return { x: imageAspect / plane, y: 1, z: 1 };
}

export function focusScalePolicy(centerScale = 1, relatedScale = centerScale) {
  const safeCenter = Number.isFinite(centerScale) && centerScale > 0
    ? centerScale
    : 1;
  const safeRelated = Number.isFinite(relatedScale) && relatedScale > 0
    ? relatedScale
    : safeCenter;
  return {
    center: safeCenter,
    related: safeRelated,
  };
}

export function focusRelatedHeaderCopy(representation, layout) {
  if (
    representation === 'label'
    || (representation === 'beams' && layout === 'keyword')
  ) {
    return 'CLOSEST LABEL';
  }
  return 'CLOSEST VIDEO';
}

function clampFocusScale(rawScale) {
  return Math.min(
    FOCUS_PRESENTATION_SCREEN.maxScale,
    Math.max(FOCUS_PRESENTATION_SCREEN.minScale, rawScale),
  );
}

function viewportWorldHeight(distance, verticalFovRadians) {
  if (
    !Number.isFinite(distance)
    || distance <= 0
    || !Number.isFinite(verticalFovRadians)
    || verticalFovRadians <= 0
  ) {
    return 0;
  }
  return 2 * distance * Math.tan(verticalFovRadians / 2);
}

export function focusPresentationForViewport({
  distance,
  verticalFovRadians,
  viewportHeight,
  usableHeightPx,
  neighborCount = 0,
  baseHalfHeight,
  relatedBaseHalfHeight,
} = {}) {
  const count = Math.max(0, Math.floor(Number(neighborCount) || 0));
  const columnGap = worldHeightForScreenPixels(
    FOCUS_PRESENTATION_SCREEN.columnGapPx,
    distance,
    verticalFovRadians,
    viewportHeight,
  );
  const rowGap = worldHeightForScreenPixels(
    FOCUS_PRESENTATION_SCREEN.rowGapPx,
    distance,
    verticalFovRadians,
    viewportHeight,
  );
  const distanceSpan = worldHeightForScreenPixels(
    FOCUS_PRESENTATION_SCREEN.distanceSpanPx,
    distance,
    verticalFovRadians,
    viewportHeight,
  );
  const badgePad = worldHeightForScreenPixels(
    FOCUS_PRESENTATION_SCREEN.badgePadPx,
    distance,
    verticalFovRadians,
    viewportHeight,
  );
  const frustumHeight = viewportWorldHeight(distance, verticalFovRadians);
  const usableRatio = Number.isFinite(usableHeightPx)
    && usableHeightPx > 0
    && Number.isFinite(viewportHeight)
    && viewportHeight > 0
    ? usableHeightPx / viewportHeight
    : 1;
  const visibleHeight = frustumHeight * usableRatio;
  const centerHeight = visibleHeight * FOCUS_PRESENTATION_SCREEN.centerViewportFraction;
  const relatedHeight = visibleHeight * FOCUS_PRESENTATION_SCREEN.relatedViewportFraction;
  const settledCenter = Number.isFinite(baseHalfHeight) && baseHalfHeight > 0
    ? baseHalfHeight * 2
    : 0;
  const relatedBase = Number.isFinite(relatedBaseHalfHeight) && relatedBaseHalfHeight > 0
    ? relatedBaseHalfHeight
    : baseHalfHeight;
  const settledRelated = Number.isFinite(relatedBase) && relatedBase > 0
    ? relatedBase * 2
    : 0;
  const centerScale = settledCenter > 0 && centerHeight > 0
    ? clampFocusScale(centerHeight / settledCenter)
    : 1;
  const relatedScale = count === 0
    ? centerScale
    : settledRelated > 0 && relatedHeight > 0
      ? clampFocusScale(relatedHeight / settledRelated)
      : centerScale;
  return {
    scale: centerScale,
    centerScale,
    relatedScale,
    columnGap,
    rowGap,
    distanceSpan,
    badgePad,
  };
}

function screenRectsOverlap(left, right) {
  if (!left || !right) return false;
  return left.left < right.right
    && left.right > right.left
    && left.top < right.bottom
    && left.bottom > right.top;
}

/**
 * CSS `top` for #focus-related-header (transform translate(-50%, -100%)),
 * so this value is the header's bottom edge.
 */
export function clampFocusRelatedHeaderTop({
  desiredTop,
  topbarBottom = 0,
  hudTop = Number.POSITIVE_INFINITY,
  headerHeight = 16,
  headerWidth = 160,
  headerLeft = 0,
  heroRect = null,
  relatedRect = null,
  pad = FOCUS_PRESENTATION_SCREEN.headerPadPx,
} = {}) {
  const height = Number.isFinite(headerHeight) && headerHeight > 0 ? headerHeight : 16;
  const width = Number.isFinite(headerWidth) && headerWidth > 0 ? headerWidth : 160;
  const padPx = Number.isFinite(pad) ? pad : 8;
  const minTop = (Number.isFinite(topbarBottom) ? topbarBottom : 0) + padPx + height;
  const maxTop = (Number.isFinite(hudTop) ? hudTop : Number.POSITIVE_INFINITY) - padPx;
  let top = Number.isFinite(desiredTop) ? desiredTop : minTop;
  if (relatedRect && Number.isFinite(relatedRect.top)) {
    top = Math.min(top, relatedRect.top);
  }
  if (Number.isFinite(minTop) && Number.isFinite(maxTop) && maxTop >= minTop) {
    top = Math.min(maxTop, Math.max(minTop, top));
  } else if (Number.isFinite(minTop)) {
    top = Math.max(minTop, top);
  }

  const headerBox = () => ({
    left: headerLeft - width / 2,
    right: headerLeft + width / 2,
    top: top - height,
    bottom: top,
  });
  if (heroRect && screenRectsOverlap(headerBox(), heroRect)) {
    top = Math.min(top, heroRect.top);
    if (Number.isFinite(minTop) && Number.isFinite(maxTop) && maxTop >= minTop) {
      top = Math.min(maxTop, Math.max(minTop, top));
    }
  }
  return top;
}

export function focusBadgePosition(
  relatedPosition,
  relatedHalfWidth,
  badgeHalfWidth,
  badgePad,
) {
  const x = Number(relatedPosition?.x) || 0;
  const y = Number(relatedPosition?.y) || 0;
  const z = Number(relatedPosition?.z) || 0;
  const half = Number.isFinite(relatedHalfWidth) ? relatedHalfWidth : 0;
  const badge = Number.isFinite(badgeHalfWidth) ? badgeHalfWidth : 0;
  const pad = Number.isFinite(badgePad) ? badgePad : 0;
  return {
    x: x + half + pad + badge,
    y,
    z,
  };
}

export function layoutFocusColumn(
  center,
  neighborIdsOrdered = [],
  similarities = new Map(),
  options = {},
) {
  const safeCenter = center ?? {};
  const cx = Number.isFinite(safeCenter.x) ? safeCenter.x : 0;
  const cy = Number.isFinite(safeCenter.y) ? safeCenter.y : 0;
  const cz = Number.isFinite(safeCenter.z) ? safeCenter.z : 0;
  const focusHalfWidth = Number.isFinite(options.focusHalfWidth)
    && options.focusHalfWidth > 0
    ? options.focusHalfWidth
    : 48;
  const focusHalfHeight = Number.isFinite(options.focusHalfHeight)
    && options.focusHalfHeight > 0
    ? options.focusHalfHeight
    : 48;
  const relatedHalfWidth = Number.isFinite(options.relatedHalfWidth)
    && options.relatedHalfWidth > 0
    ? options.relatedHalfWidth
    : 16;
  const relatedHalfHeight = Number.isFinite(options.relatedHalfHeight)
    && options.relatedHalfHeight > 0
    ? options.relatedHalfHeight
    : 28;
  const columnGap = Number.isFinite(options.columnGap) && options.columnGap > 0
    ? options.columnGap
    : 24;
  const rowGap = Number.isFinite(options.rowGap) && options.rowGap >= 0
    ? options.rowGap
    : 12;
  const distanceSpan = Number.isFinite(options.distanceSpan) && options.distanceSpan >= 0
    ? options.distanceSpan
    : 32;
  const count = neighborIdsOrdered.length;
  const neighborDistances = neighborIdsOrdered.map((id) => {
    const rawSimilarity = similarities instanceof Map
      ? similarities.get(id)
      : similarities?.[id];
    const similarity = Number.isFinite(rawSimilarity) ? rawSimilarity : 0;
    return similarityDistance(similarity);
  });
  const relatedColumnHeight = count === 0
    ? 0
    : count * relatedHalfHeight * 2 + Math.max(0, count - 1) * rowGap;
  const totalHeight = Math.max(focusHalfHeight * 2, relatedColumnHeight);
  const maxDistance = neighborDistances.length > 0
    ? Math.max(...neighborDistances)
    : 0;
  const relatedWidth = count === 0
    ? 0
    : columnGap + relatedHalfWidth * 2 + maxDistance * distanceSpan;
  const totalWidth = (
    focusHalfWidth * 2
    + relatedWidth
  );
  const left = cx - focusHalfWidth;
  const focusX = cx;
  const neighborBaseX = cx + focusHalfWidth + columnGap + relatedHalfWidth;
  const focusPosition = {
    x: focusX,
    y: cy,
    z: cz,
  };
  const topY = cy + totalHeight / 2 - relatedHalfHeight;
  const neighbors = neighborIdsOrdered.map((id, index) => {
    const distance = neighborDistances[index];
    const similarity = 1 - distance;
    return {
      id,
      similarity,
      distance,
      position: {
        x: neighborBaseX + distance * distanceSpan,
        y: topY - index * (relatedHalfHeight * 2 + rowGap),
        z: cz - 0.02 - index * 0.01,
      },
    };
  });
  return {
    focusPosition,
    neighbors,
    bounds: {
      width: totalWidth,
      height: totalHeight,
      center: { x: left + totalWidth / 2, y: cy, z: cz },
    },
  };
}
