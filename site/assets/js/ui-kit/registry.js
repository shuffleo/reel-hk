export const UI_KIT_STORAGE_KEY = 'ui.uiKitExperiment';

export const UI_KIT_LANES = Object.freeze([
    { id: 'floaters', label: 'Floaters', stress: false },
    { id: 'infinite', label: 'Infinite', stress: true },
    { id: 'chrome', label: 'Chrome', stress: false },
    { id: 'voxels', label: 'Voxels', stress: false },
    { id: 'waves', label: 'Waves', stress: true },
    { id: 'kinetic', label: 'Kinetic', stress: true },
    { id: 'bloom', label: 'Bloom', stress: false },
    { id: 'sort', label: 'Sort', stress: false },
    { id: 'figma', label: 'Figma', stress: false },
]);

export const UI_KIT_STRESS_ACTIONS = Object.freeze([
    { id: 'morph-3d', label: 'Morph 3D', layout: '3d', fade: false },
    { id: 'morph-scatter', label: 'Morph Scatter', layout: '2d-scatter', fade: false },
    { id: 'fade-3d', label: 'Fade 3D', layout: '3d', fade: true },
    { id: 'fade-scatter', label: 'Fade Scatter', layout: '2d-scatter', fade: true },
]);

export function normalizeUiKitExperiment(value) {
    const match = UI_KIT_LANES.find((lane) => lane.id === value);
    return match ? match.id : 'floaters';
}

export function readUiKitExperiment(storage = globalThis.localStorage) {
    try {
        return normalizeUiKitExperiment(storage?.getItem?.(UI_KIT_STORAGE_KEY));
    } catch {
        return 'floaters';
    }
}

export function writeUiKitExperiment(value, storage = globalThis.localStorage) {
    const next = normalizeUiKitExperiment(value);
    try {
        storage?.setItem?.(UI_KIT_STORAGE_KEY, next);
    } catch {
        // Experiment choice remains usable without persistence.
    }
    return next;
}

export function laneAllowsStress(laneId) {
    return Boolean(UI_KIT_LANES.find((lane) => lane.id === laneId)?.stress);
}
