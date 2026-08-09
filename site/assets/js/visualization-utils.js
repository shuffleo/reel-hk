export const REPRESENTATIONS = Object.freeze(['video', 'label']);
export const LAYOUTS = Object.freeze(['3d', '2d-grid', '2d-scatter', 'beams']);
export const BEAMS_CODES = Object.freeze(['B', 'E', 'A', 'M', 'S']);

const DEFAULT_LAYOUT_OPTIONS = Object.freeze({
  scale: 2.5,
  horizontalSpacing: 40,
  verticalSpacing: 80,
});

function assertSupported(value, values, name) {
  if (!values.includes(value)) {
    throw new Error(`unsupported ${name}: ${value}`);
  }
}

export function createViewState({
  representation = 'video',
  layout = '3d',
} = {}) {
  assertSupported(representation, REPRESENTATIONS, 'representation');
  assertSupported(layout, LAYOUTS, 'layout');
  if (!layoutSupportsRepresentation(representation, layout)) {
    throw new Error(`layout ${layout} is only available for ${representation}`);
  }
  return { representation, layout };
}

export function layoutSupportsRepresentation(representation, layout) {
  assertSupported(representation, REPRESENTATIONS, 'representation');
  assertSupported(layout, LAYOUTS, 'layout');
  return layout !== 'beams' || representation === 'label';
}

export function planViewTransition(currentState, layout, nodes, options = {}) {
  const nextState = createViewState({ ...currentState, layout });
  const positions = layoutNodes(nodes, layout, options);
  return {
    viewState: nextState,
    positions,
    headers: layout === 'beams' ? layoutBeams(nodes, options).headers : [],
  };
}

function valuesForFilter(node, filterKey) {
  if (filterKey === 'source') {
    return [node.source];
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
  return nodes.filter((node) => ['category', 'label', 'source'].every((key) => {
    const selected = filters[key] ?? [];
    if (selected.length === 0) return true;
    const available = valuesForFilter(node, key);
    return selected.some((value) => available.includes(value));
  }));
}

function coordinateFor(node) {
  const [x = 0, y = 0, z = 0] = node.coordinates ?? [];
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

function projectedCoordinateFor(node) {
  if (
    !Array.isArray(node.coordinates2d)
    || node.coordinates2d.length !== 2
    || node.coordinates2d.some((value) => !Number.isFinite(value))
  ) {
    return null;
  }
  return node.coordinates2d;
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

export function gridCellAssignments(nodes, columns) {
  const safeColumns = Math.max(1, Math.floor(columns || 1));
  const rows = Math.max(1, Math.ceil(nodes.length / safeColumns));
  const points = nodes.map((node, index) => ({
    node,
    index,
    coordinates: projectedCoordinateFor(node),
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

export function layoutBeams(nodes, options = {}) {
  const taxonomy = options.taxonomy;
  if (!taxonomy || typeof taxonomy !== 'object') {
    throw new Error('BEAMS taxonomy is required');
  }
  const columns = Math.max(1, Math.min(3, Math.floor(options.columns ?? 3)));
  const horizontalSpacing = Number.isFinite(options.horizontalSpacing)
    ? options.horizontalSpacing
    : 8;
  const verticalSpacing = Number.isFinite(options.verticalSpacing)
    ? options.verticalSpacing
    : 8;
  const headerHeight = Number.isFinite(options.headerHeight)
    ? options.headerHeight
    : 44;
  const bandGap = verticalSpacing * 2;
  const bandPlans = BEAMS_CODES.map((code) => {
    const group = nodes
      .filter((node) => node.categoryCode === code)
      .sort((left, right) => {
        const leftOrder = beamSortOrder(left, taxonomy);
        const rightOrder = beamSortOrder(right, taxonomy);
        return leftOrder[0] - rightOrder[0]
          || leftOrder[1].localeCompare(rightOrder[1])
          || leftOrder[2].localeCompare(rightOrder[2]);
      });
    const unsupported = nodes.find((node) => (
      node.categoryCode === code
        ? false
        : !BEAMS_CODES.includes(node.categoryCode)
    ));
    if (unsupported) {
      throw new Error(`unsupported BEAMS category: ${unsupported.categoryCode}`);
    }
    const rows = Math.max(1, Math.ceil(group.length / columns));
    const columnWidths = Array.from({ length: columns }, () => 0);
    const rowHeights = Array.from({ length: rows }, () => 0);
    group.forEach((node, index) => {
      const column = index % columns;
      const row = Math.floor(index / columns);
      const size = sizeFor(node, options.itemSizes);
      columnWidths[column] = Math.max(columnWidths[column], size.width);
      rowHeights[row] = Math.max(rowHeights[row], size.height);
    });
    const width = columnWidths.reduce((total, value) => total + value, 0)
      + Math.max(0, columns - 1) * horizontalSpacing;
    const height = headerHeight + verticalSpacing
      + rowHeights.reduce((total, value) => total + value, 0)
      + Math.max(0, rows - 1) * verticalSpacing;
    return {
      code,
      group,
      rows,
      columnWidths,
      rowHeights,
      width,
      height,
    };
  });
  const totalHeight = bandPlans.reduce((total, band) => total + band.height, 0)
    + Math.max(0, bandPlans.length - 1) * bandGap;
  let cursorY = totalHeight / 2;
  let zIndex = 0;
  const items = [];
  const headers = [];

  bandPlans.forEach((band) => {
    const headerY = cursorY - headerHeight / 2;
    headers.push({
      code: band.code,
      nameZh: taxonomy[band.code].nameZh,
      nameEn: taxonomy[band.code].nameEn,
      position: { x: 0, y: headerY, z: 0 },
      width: band.width,
      height: headerHeight,
    });
    cursorY -= headerHeight + verticalSpacing;
    const columnOffsets = [];
    let cursorX = -band.width / 2;
    band.columnWidths.forEach((width) => {
      columnOffsets.push(cursorX);
      cursorX += width + horizontalSpacing;
    });
    band.group.forEach((node, index) => {
      const column = index % columns;
      const row = Math.floor(index / columns);
      const rowCenter = cursorY - band.rowHeights[row] / 2;
      const size = sizeFor(node, options.itemSizes);
      items.push({
        id: node.id,
        categoryCode: band.code,
        row,
        column,
        position: {
          x: columnOffsets[column] + band.columnWidths[column] / 2,
          y: rowCenter,
          z: zIndex === 0 ? 0 : -zIndex * 0.01,
        },
        width: size.width,
        height: size.height,
      });
      zIndex += 1;
    });
    cursorY -= band.rowHeights.reduce((total, value) => total + value, 0)
      + Math.max(0, band.rows - 1) * verticalSpacing
      + bandGap;
  });

  return { items, headers };
}

export function layoutNodes(nodes, layout, options = {}) {
  assertSupported(layout, LAYOUTS, 'layout');
  const settings = { ...DEFAULT_LAYOUT_OPTIONS, ...options };

  if (layout === '3d') {
    return nodes.map((node) => {
      const coordinates = coordinateFor(node);
      return {
        id: node.id,
        position: {
          x: coordinates.x * settings.scale,
          y: coordinates.y * settings.scale,
          z: coordinates.z * settings.scale,
        },
      };
    });
  }

  if (layout === '2d-scatter') {
    if (!nodes.every((node) => (
      Array.isArray(node.coordinates2d)
      && node.coordinates2d.length === 2
      && node.coordinates2d.every((value) => Number.isFinite(value))
    ))) {
      throw new Error('2D scatter requires a validated 2D projection');
    }
    return nodes.map((node, index) => {
      const coordinates = node.coordinates2d;
      return {
        id: node.id,
        position: {
          x: coordinates[0] * settings.scale,
          y: coordinates[1] * settings.scale,
          z: index === 0 ? 0 : -index * 0.01,
        },
      };
    });
  }

  if (layout === 'beams') {
    return layoutBeams(nodes, options).items.map((item) => ({
      id: item.id,
      position: item.position,
    }));
  }

  const columns = Math.max(
    1,
    Math.floor(settings.columns ?? Math.ceil(Math.sqrt(nodes.length))),
  );
  const assignments = gridCellAssignments(nodes, columns);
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
      z: (assignment.row * columns + assignment.column) === 0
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

export function safeViewportForInsets(
  viewport,
  insets,
) {
  const left = Math.max(0, Number(insets.left) || 0);
  const right = Math.max(0, Number(insets.right) || 0);
  const top = Math.max(0, Number(insets.top) || 0);
  const bottom = Math.max(0, Number(insets.bottom) || 0);
  const width = viewport.width - left - right;
  const height = viewport.height - top - bottom;
  if (width <= 0 || height <= 0) {
    throw new Error('safe viewport insets leave no visible area');
  }
  return {
    left,
    top,
    width,
    height,
    centerX: left + width / 2,
    centerY: top + height / 2,
  };
}

export function fitTargetOffsetForSafeViewport(
  safeViewport,
  viewport,
  distance,
  verticalFovRadians,
  right,
  up,
) {
  if (!Number.isFinite(distance) || distance <= 0) {
    throw new Error('fit distance must be positive');
  }
  if (!Number.isFinite(verticalFovRadians) || verticalFovRadians <= 0) {
    throw new Error('vertical field of view must be positive');
  }
  if (
    !safeViewport
    || safeViewport.width <= 0
    || safeViewport.height <= 0
    || !viewport
    || viewport.width <= 0
    || viewport.height <= 0
  ) {
    throw new Error('safe viewport dimensions are required');
  }
  if (!right || !up) throw new Error('camera basis vectors are required');
  const verticalHalfFov = verticalFovRadians / 2;
  const horizontalHalfFov = Math.atan(
    Math.tan(verticalHalfFov) * (safeViewport.width / safeViewport.height),
  );
  const worldPerPixelX = (
    2 * distance * Math.tan(horizontalHalfFov)
  ) / safeViewport.width;
  const worldPerPixelY = (
    2 * distance * Math.tan(verticalHalfFov)
  ) / safeViewport.height;
  const screenDeltaX = viewport.width / 2 - safeViewport.centerX;
  const screenDeltaY = safeViewport.centerY - viewport.height / 2;
  const rightOffset = screenDeltaX * worldPerPixelX;
  const upOffset = screenDeltaY * worldPerPixelY;
  return {
    x: (right.x * rightOffset) + (up.x * upOffset) || 0,
    y: (right.y * rightOffset) + (up.y * upOffset) || 0,
    z: (right.z * rightOffset) + (up.z * upOffset) || 0,
  };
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

export function getControlPolicy(layout, autoRotate = false) {
  assertSupported(layout, LAYOUTS, 'layout');
  const is3d = layout === '3d';
  return {
    showOrbit: is3d,
    enableRotate: is3d,
    enablePan: true,
    enableZoom: true,
    screenSpacePanning: !is3d,
    primaryMouseAction: is3d ? 'rotate' : 'pan',
    autoRotate: is3d && Boolean(autoRotate),
  };
}
