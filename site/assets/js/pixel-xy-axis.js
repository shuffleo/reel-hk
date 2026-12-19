const PIXEL_XY_STORAGE_KEY = 'ui.pixelXyAxes';
export const PIXEL_XY_DEFAULTS = Object.freeze({
    x: 'IP_SatMed',
    y: 'IP_PctVer',
});

// Snake-case labels from data/analysis/imageplot-features.v1.json featureMap (reversed).
const FEATURE_SNAKE_BY_ID = Object.freeze({
    IP_BrtMed: 'brightness_median',
    IP_BrtStd: 'brightness_stdev',
    IP_SatMed: 'saturation_median',
    IP_SatStd: 'saturation_stdev',
    IP_HueMean: 'hue_median',
    IP_HueStd: 'hue_stdev',
    IP_GTL_Brt: 'grid_TL_brightness',
    IP_GTL_Sat: 'grid_TL_saturation',
    IP_GTL_Hue: 'grid_TL_hue',
    IP_GTC_Brt: 'grid_TC_brightness',
    IP_GTC_Sat: 'grid_TC_saturation',
    IP_GTC_Hue: 'grid_TC_hue',
    IP_GTR_Brt: 'grid_TR_brightness',
    IP_GTR_Sat: 'grid_TR_saturation',
    IP_GTR_Hue: 'grid_TR_hue',
    IP_GML_Brt: 'grid_ML_brightness',
    IP_GML_Sat: 'grid_ML_saturation',
    IP_GML_Hue: 'grid_ML_hue',
    IP_GMC_Brt: 'grid_MC_brightness',
    IP_GMC_Sat: 'grid_MC_saturation',
    IP_GMC_Hue: 'grid_MC_hue',
    IP_GMR_Brt: 'grid_MR_brightness',
    IP_GMR_Sat: 'grid_MR_saturation',
    IP_GMR_Hue: 'grid_MR_hue',
    IP_GBL_Brt: 'grid_BL_brightness',
    IP_GBL_Sat: 'grid_BL_saturation',
    IP_GBL_Hue: 'grid_BL_hue',
    IP_GBC_Brt: 'grid_BC_brightness',
    IP_GBC_Sat: 'grid_BC_saturation',
    IP_GBC_Hue: 'grid_BC_hue',
    IP_GBR_Brt: 'grid_BR_brightness',
    IP_GBR_Sat: 'grid_BR_saturation',
    IP_GBR_Hue: 'grid_BR_hue',
    IP_BrtEnt: 'brightness_entropy',
    IP_HueEnt: 'hue_entropy',
    IP_EdgeDen: 'edge_density',
    IP_PctHor: 'pct_horizontal',
    IP_PctVer: 'pct_vertical',
    IP_PctDia: 'pct_diagonal',
    IP_DomAng: 'dominant_angle',
    IP_GryH00: 'gray_hist_00',
    IP_GryH01: 'gray_hist_01',
    IP_GryH02: 'gray_hist_02',
    IP_GryH03: 'gray_hist_03',
    IP_GryH04: 'gray_hist_04',
    IP_GryH05: 'gray_hist_05',
    IP_GryH06: 'gray_hist_06',
    IP_GryH07: 'gray_hist_07',
    IP_GryH08: 'gray_hist_08',
    IP_GryH09: 'gray_hist_09',
    IP_GryH10: 'gray_hist_10',
    IP_GryH11: 'gray_hist_11',
    IP_GryH12: 'gray_hist_12',
    IP_GryH13: 'gray_hist_13',
    IP_GryH14: 'gray_hist_14',
    IP_GryH15: 'gray_hist_15',
    IP_SatH00: 'sat_hist_00',
    IP_SatH01: 'sat_hist_01',
    IP_SatH02: 'sat_hist_02',
    IP_SatH03: 'sat_hist_03',
    IP_SatH04: 'sat_hist_04',
    IP_SatH05: 'sat_hist_05',
    IP_SatH06: 'sat_hist_06',
    IP_SatH07: 'sat_hist_07',
    IP_SatH08: 'sat_hist_08',
    IP_SatH09: 'sat_hist_09',
    IP_SatH10: 'sat_hist_10',
    IP_SatH11: 'sat_hist_11',
    IP_SatH12: 'sat_hist_12',
    IP_SatH13: 'sat_hist_13',
    IP_SatH14: 'sat_hist_14',
    IP_SatH15: 'sat_hist_15',
    IP_LocCon: 'local_contrast',
    IP_AspRat: 'aspect_ratio',
    IP_RMean: 'red_mean',
    IP_GMean: 'green_mean',
    IP_BMean: 'blue_mean',
});

export function humanizeFeatureSnake(snake) {
    return String(snake || '').replaceAll('_', ' ').trim();
}

export function pixelXyAxisLabel(featureId) {
    const snake = FEATURE_SNAKE_BY_ID[featureId];
    const human = snake
        ? humanizeFeatureSnake(snake)
        : String(featureId || '').replace(/^IP_/, '');
    return `${featureId} — ${human}`;
}

export function normalizePixelXyAxes(value, featureNames = []) {
    const names = Array.isArray(featureNames) && featureNames.length > 0
        ? featureNames
        : Object.keys(FEATURE_SNAKE_BY_ID);
    const allowed = new Set(names);
    const x = allowed.has(value?.x) ? value.x : PIXEL_XY_DEFAULTS.x;
    const y = allowed.has(value?.y) ? value.y : PIXEL_XY_DEFAULTS.y;
    return { x, y };
}

export function readPixelXyAxes(storage = globalThis.localStorage, featureNames = []) {
    try {
        const raw = storage?.getItem?.(PIXEL_XY_STORAGE_KEY);
        return normalizePixelXyAxes(raw ? JSON.parse(raw) : PIXEL_XY_DEFAULTS, featureNames);
    } catch {
        return { ...PIXEL_XY_DEFAULTS };
    }
}

export function writePixelXyAxes(axes, storage = globalThis.localStorage, featureNames = []) {
    const next = normalizePixelXyAxes(axes, featureNames);
    storage?.setItem?.(PIXEL_XY_STORAGE_KEY, JSON.stringify(next));
    return next;
}

function featureBag(node) {
    return node?.pixelFeatures || node?.features || {};
}

function featureNumber(node, featureId) {
    const raw = featureBag(node)[featureId];
    if (raw == null || raw === '') return null;
    const value = Number(raw);
    return Number.isFinite(value) ? value : null;
}

function normalizeColumn(values) {
    const finite = values.filter((value) => Number.isFinite(value));
    if (finite.length === 0) {
        return values.map(() => 0.5);
    }
    const min = Math.min(...finite);
    const max = Math.max(...finite);
    const span = max - min;
    if (span < 1e-12) {
        return values.map(() => 0.5);
    }
    return values.map((value) => (Number.isFinite(value) ? (value - min) / span : 0.5));
}

export function xyCoordinatesForVideos(videos, xId, yId) {
    const nodes = Array.isArray(videos) ? videos : [];
    const nx = normalizeColumn(nodes.map((node) => featureNumber(node, xId)));
    const ny = normalizeColumn(nodes.map((node) => featureNumber(node, yId)));
    const coords = new Map();
    nodes.forEach((node, index) => {
        coords.set(node.id, [nx[index] - 0.5, ny[index] - 0.5]);
    });
    return coords;
}

export function applyXyCoordinates(nodes, xId, yId) {
    const coords = xyCoordinatesForVideos(nodes, xId, yId);
    nodes.forEach((node) => {
        node.coordinatesXy = coords.get(node.id) || [0, 0];
    });
    return nodes;
}

export const XY_AXIS_MAX_OVERLAP = 0.4;

function hashId(id) {
    const text = String(id ?? '');
    let hash = 2166136261;
    for (let i = 0; i < text.length; i += 1) {
        hash ^= text.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
    }
    return hash >>> 0;
}

export function stableXyJitter(id, scale = 1e-3) {
    const hash = hashId(id);
    const x = ((hash & 0xffff) / 0xffff - 0.5) * 2 * scale;
    const y = (((hash >>> 16) & 0xffff) / 0xffff - 0.5) * 2 * scale;
    return { x, y };
}

export function aabbOverlapRatio(ax, ay, bx, by, halfWidth, halfHeight, otherHalfWidth, otherHalfHeight) {
    const hwA = Number(halfWidth);
    const hhA = Number(halfHeight);
    const hwB = Number.isFinite(Number(otherHalfWidth)) ? Number(otherHalfWidth) : hwA;
    const hhB = Number.isFinite(Number(otherHalfHeight)) ? Number(otherHalfHeight) : hhA;
    if (!(hwA > 0) || !(hhA > 0) || !(hwB > 0) || !(hhB > 0)) return 0;
    const overlapW = Math.max(
        0,
        Math.min(ax + hwA, bx + hwB) - Math.max(ax - hwA, bx - hwB),
    );
    const overlapH = Math.max(
        0,
        Math.min(ay + hhA, by + hhB) - Math.max(ay - hhA, by - hhB),
    );
    const intersection = overlapW * overlapH;
    if (intersection <= 0) return 0;
    return intersection / Math.min(4 * hwA * hhA, 4 * hwB * hhB);
}

export function packXyPositions(positions, {
    halfWidth,
    halfHeight,
    itemHalves,
    maxOverlap = XY_AXIS_MAX_OVERLAP,
    maxIterations = 240,
} = {}) {
    const defaultHw = Number(halfWidth);
    const defaultHh = Number(halfHeight);
    if (!Array.isArray(positions) || positions.length < 2) {
        return positions;
    }
    const extentOf = (id) => {
        const custom = itemHalves instanceof Map ? itemHalves.get(id) : null;
        const hw = Number(custom?.halfWidth);
        const hh = Number(custom?.halfHeight);
        return {
            hw: hw > 0 ? hw : defaultHw,
            hh: hh > 0 ? hh : defaultHh,
        };
    };
    if (!(defaultHw > 0) || !(defaultHh > 0)) {
        const any = positions.some((item) => {
            const extent = extentOf(item.id);
            return extent.hw > 0 && extent.hh > 0;
        });
        if (!any) return positions;
    }
    const packed = positions.map((item) => {
        const extent = extentOf(item.id);
        const jitter = stableXyJitter(item.id, Math.min(extent.hw, extent.hh) * 0.02 || 1e-3);
        return {
            id: item.id,
            position: {
                x: item.position.x + jitter.x,
                y: item.position.y + jitter.y,
                z: item.position.z,
            },
        };
    });
    const safeMax = Number.isFinite(Number(maxOverlap))
        ? Number(maxOverlap)
        : XY_AXIS_MAX_OVERLAP;
    packed.sort((left, right) => {
        if (left.position.x !== right.position.x) {
            return left.position.x - right.position.x;
        }
        if (left.position.y !== right.position.y) {
            return left.position.y - right.position.y;
        }
        return String(left.id).localeCompare(String(right.id));
    });
    const targetRatio = Math.max(0, safeMax - 1e-4);
    const maxSweeps = Math.max(8, packed.length);
    for (let sweep = 0; sweep < maxSweeps; sweep += 1) {
        packed.sort((left, right) => {
            if (left.position.x !== right.position.x) {
                return left.position.x - right.position.x;
            }
            return String(left.id).localeCompare(String(right.id));
        });
        let moved = false;
        for (let i = 1; i < packed.length; i += 1) {
            for (let j = 0; j < i; j += 1) {
                const left = extentOf(packed[j].id);
                const right = extentOf(packed[i].id);
                const a = packed[j].position;
                const b = packed[i].position;
                const minArea = Math.min(4 * left.hw * left.hh, 4 * right.hw * right.hh);
                if (!(minArea > 0)) continue;
                const targetArea = targetRatio * minArea;
                const overlapH = Math.max(0, left.hh + right.hh - Math.abs(b.y - a.y));
                if (overlapH <= 0) continue;
                const overlapW = Math.max(0, left.hw + right.hw - Math.abs(b.x - a.x));
                if (overlapW * overlapH <= targetArea) continue;
                const maxOverlapW = targetArea / overlapH;
                const minDx = left.hw + right.hw - maxOverlapW;
                const nextX = a.x + minDx;
                if (nextX > b.x + 1e-9) {
                    b.x = nextX;
                    moved = true;
                }
            }
        }
        if (!moved) break;
    }
    return packed;
}

function createOption(name, selected) {
    if (typeof document !== 'undefined' && document.createElement) {
        const option = document.createElement('option');
        option.value = name;
        option.textContent = pixelXyAxisLabel(name);
        option.selected = name === selected;
        return option;
    }
    return {
        value: name,
        textContent: pixelXyAxisLabel(name),
        selected: name === selected,
    };
}

export function populatePixelXyAxisSelects(xSelect, ySelect, featureNames, axes) {
    const names = Array.isArray(featureNames) ? featureNames : [];
    const chosen = normalizePixelXyAxes(axes, names);
    const fill = (select, selected) => {
        if (!select) {
            return;
        }
        if (typeof select.replaceChildren === 'function') {
            select.replaceChildren();
        } else {
            select.options = [];
        }
        for (const name of names) {
            const option = createOption(name, selected);
            if (typeof select.append === 'function') {
                select.append(option);
            } else {
                (select.options ?? []).push(option);
            }
        }
        select.value = selected;
    };
    fill(xSelect, chosen.x);
    fill(ySelect, chosen.y);
    return chosen;
}

export function formatXyTick(value) {
    if (!Number.isFinite(Number(value))) return '—';
    const numeric = Number(value);
    const abs = Math.abs(numeric);
    if (abs >= 100) return numeric.toFixed(0);
    if (abs >= 10) return numeric.toFixed(1);
    return numeric.toFixed(2);
}

export function featureTickValues(nodes, featureId) {
    const values = (Array.isArray(nodes) ? nodes : [])
        .map((node) => featureNumber(node, featureId))
        .filter((value) => value != null);
    if (values.length === 0) {
        return { min: 0, mid: 0, max: 0 };
    }
    const min = Math.min(...values);
    const max = Math.max(...values);
    return { min, mid: (min + max) / 2, max };
}

export function xyAxisOverlayGeometry(positions, {
    xCaption = 'X',
    yCaption = 'Y',
    xTicks = { min: 0, mid: 0.5, max: 1 },
    yTicks = { min: 0, mid: 0.5, max: 1 },
    pad = 6,
} = {}) {
    const points = (Array.isArray(positions) ? positions : []).map((item) => (
        item?.position ?? item
    ));
    const xs = points.map((point) => Number(point?.x)).filter(Number.isFinite);
    const ys = points.map((point) => Number(point?.y)).filter(Number.isFinite);
    if (xs.length === 0 || ys.length === 0) {
        return null;
    }
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const spanX = Math.max(maxX - minX, pad);
    const spanY = Math.max(maxY - minY, pad);
    const tick = Math.min(spanX, spanY) * 0.03 || pad * 0.25;
    const labelPad = Math.max(pad, tick * 4);
    const xTickValues = [xTicks.min, xTicks.mid, xTicks.max];
    const yTickValues = [yTicks.min, yTicks.mid, yTicks.max];
    const xWorld = [minX, (minX + maxX) / 2, maxX];
    const yWorld = [minY, (minY + maxY) / 2, maxY];
    return {
        xLine: {
            start: { x: minX, y: minY, z: 0 },
            end: { x: maxX, y: minY, z: 0 },
        },
        yLine: {
            start: { x: minX, y: minY, z: 0 },
            end: { x: minX, y: maxY, z: 0 },
        },
        xTicks: xWorld.map((x, index) => ({
            start: { x, y: minY, z: 0 },
            end: { x, y: minY - tick, z: 0 },
            position: { x, y: minY - tick - labelPad * 0.15, z: 0 },
            label: formatXyTick(xTickValues[index]),
        })),
        yTicks: yWorld.map((y, index) => ({
            start: { x: minX, y, z: 0 },
            end: { x: minX - tick, y, z: 0 },
            position: { x: minX - tick - labelPad * 0.2, y, z: 0 },
            label: formatXyTick(yTickValues[index]),
        })),
        xCaption: {
            position: { x: (minX + maxX) / 2, y: minY - labelPad, z: 0 },
            label: xCaption,
        },
        yCaption: {
            position: { x: minX - labelPad, y: (minY + maxY) / 2, z: 0 },
            label: yCaption,
        },
        bounds: { minX, maxX, minY, maxY },
        fitItems: [
            { x: minX, y: minY, z: 0, halfWidth: labelPad, halfHeight: labelPad },
            { x: maxX, y: minY, z: 0, halfWidth: labelPad, halfHeight: labelPad },
            { x: minX, y: maxY, z: 0, halfWidth: labelPad, halfHeight: labelPad },
            { x: maxX, y: maxY, z: 0, halfWidth: labelPad, halfHeight: labelPad },
            {
                x: (minX + maxX) / 2,
                y: minY - labelPad,
                z: 0,
                halfWidth: spanX / 4,
                halfHeight: labelPad / 2,
            },
            {
                x: minX - labelPad,
                y: (minY + maxY) / 2,
                z: 0,
                halfWidth: labelPad / 2,
                halfHeight: spanY / 4,
            },
        ],
    };
}

// A ranked axis has uneven numeric increments. Label each rank grid line
// with its interpolated measurement so the extremes and spacing are explicit.
export function rankedFeatureTicks(nodes, featureId) {
    const sorted = nodes.map(node => featureNumber(node, featureId))
        .filter(value => value !== null)
        .sort((a, b) => a - b);
    return [0, .25, .5, .75, 1].map(rank => {
        if (!sorted.length) return null;
        const index = rank * (sorted.length - 1);
        const low = Math.floor(index);
        const high = Math.ceil(index);
        return sorted[low] + (sorted[high] - sorted[low]) * (index - low);
    });
}

// Percentiles limit the leverage of outliers. A unique, stable ordering for
// equal measurements lets the small, symmetric collision search separate them.
export function applyRankedXyCoordinates(nodes, axes) {
    const ranks = new Map(nodes.map(node => [node.id, [0, 0]]));
    for (const [axis, feature] of [axes.x, axes.y].entries()) {
        const measured = nodes.map(node => ({id: node.id, value: featureNumber(node, feature)}))
            .filter(row => row.value !== null)
            .sort((a,b) => a.value-b.value || hashId(a.id+axis)-hashId(b.id+axis));
        const allEqual = measured[0]?.value === measured.at(-1)?.value;
        measured.forEach((row,index) => {
            if (!allEqual) ranks.get(row.id)[axis] = index / (measured.length - 1) - .5;
        });
    }
    for (const node of nodes) node.coordinatesXy = ranks.get(node.id);
}

export function arrangeRankedXy(positions, { width, height, halfWidth, halfHeight, itemHalves }) {
    const bounds = [];
    const ordered = [...positions].sort((a,b)=>hashId(a.id)-hashId(b.id));
    const step = Math.min(halfWidth, halfHeight) * .86;
    return ordered.map(({id,position}) => {
        const hw = itemHalves?.get(id)?.halfWidth ?? halfWidth;
        const hh = itemHalves?.get(id)?.halfHeight ?? halfHeight;
        const x = position.x * width, y = position.y * height;
        const shift = hashId(id) % 12;
        let best = null, leastOverlap = Infinity;
        for (let ring = 0; ring <= 8; ring += 1) {
            const samples = ring === 0 ? 1 : 12;
            for (let i = 0; i < samples; i += 1) {
                const angle = (i + shift) * Math.PI / 6;
                const px = Math.max(-width/2, Math.min(width/2, x + ring*step*Math.cos(angle)));
                const py = Math.max(-height/2, Math.min(height/2, y + ring*step*Math.sin(angle)));
                const area = bounds.reduce((sum, b) =>
                    sum + Math.max(0, hw+b.hw-Math.abs(px-b.x)) * Math.max(0, hh+b.hh-Math.abs(py-b.y)), 0);
                if (area < leastOverlap) {
                    leastOverlap = area;
                    best = {x:px,y:py,hw,hh};
                }
                if (area <= 4*hw*hh*.22) break;
            }
            if (leastOverlap <= 4*hw*hh*.22) break;
        }
        bounds.push(best);
        return {id,position:{x:best.x,y:best.y,z:position.z}};
    });
}
