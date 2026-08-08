export const REPRESENTATIONS = Object.freeze(['video', 'label']);
export const LAYOUTS = Object.freeze(['3d', '2d-grid', '2d-scatter']);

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
  return { representation, layout };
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

function scatterAxesFor(value) {
  const axes = value ?? [0, 1];
  if (
    !Array.isArray(axes)
    || axes.length !== 2
    || axes.some((axis) => !Number.isInteger(axis) || axis < 0 || axis > 2)
    || axes[0] === axes[1]
  ) {
    throw new Error('scatter axes must contain two distinct dimensions from 0 to 2');
  }
  return axes;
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
    const scatterAxes = scatterAxesFor(settings.scatterAxes);
    return nodes.map((node, index) => {
      const coordinates = node.coordinates ?? [];
      return {
        id: node.id,
        position: {
          x: (coordinates[scatterAxes[0]] ?? 0) * settings.scale,
          y: (coordinates[scatterAxes[1]] ?? 0) * settings.scale,
          z: index === 0 ? 0 : -index * 0.01,
        },
      };
    });
  }

  const columns = Math.max(
    1,
    Math.floor(settings.columns ?? Math.ceil(Math.sqrt(nodes.length))),
  );
  const rowPlans = [];
  for (let start = 0; start < nodes.length; start += columns) {
    const rowNodes = nodes.slice(start, start + columns);
    const sizes = rowNodes.map((node) => sizeFor(node, settings.itemSizes));
    rowPlans.push({
      rowNodes,
      sizes,
      width: sizes.reduce((total, size) => total + size.width, 0)
        + Math.max(0, sizes.length - 1) * settings.horizontalSpacing,
      height: Math.max(0, ...sizes.map((size) => size.height)),
    });
  }

  const totalHeight = rowPlans.reduce((total, row) => total + row.height, 0)
    + Math.max(0, rowPlans.length - 1) * settings.verticalSpacing;
  let cursorY = totalHeight / 2;
  const positionsById = new Map();
  let index = 0;
  rowPlans.forEach((row) => {
    const rowCenterY = cursorY - row.height / 2;
    let cursorX = -row.width / 2;
    row.rowNodes.forEach((node, rowIndex) => {
      const size = row.sizes[rowIndex];
      positionsById.set(node.id, {
        x: cursorX + size.width / 2,
        y: rowCenterY,
        z: index === 0 ? 0 : -index * 0.01,
      });
      cursorX += size.width + settings.horizontalSpacing;
      index += 1;
    });
    cursorY -= row.height + settings.verticalSpacing;
  });

  return nodes.map((node) => ({
    id: node.id,
    position: positionsById.get(node.id),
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
  const verticalDistance = (bounds.size.y / 2) / Math.tan(verticalHalfFov);
  const horizontalDistance = (bounds.size.x / 2) / Math.tan(horizontalHalfFov);
  const depthDistance = bounds.size.z / 2;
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
