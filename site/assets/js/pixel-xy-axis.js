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
    const value = Number(featureBag(node)[featureId]);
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
