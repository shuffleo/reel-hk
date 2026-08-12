import {
    buildMediaUrl,
    validateAssetRecord,
    validateLabelRecord,
} from './asset-utils.js';
import { getCategoryColor, getRepresentationFilterVisibility, matchingVideosForLabel } from './label-utils.js';
import {
    edgesForThreshold,
    focusNeighborhood,
    mergeHighlightContexts,
    opacityForDimStrength,
    relatedNodeIds,
    validateSimilarityEdges,
} from './similarity-utils.js';
import {
    EXPLORE_MINIMIZED_STORAGE_KEY,
    FOCUS_MAX_NEIGHBORS,
    NAV_MINIMIZED_STORAGE_KEY,
    VIEW_CONTROLS_MINIMIZED_STORAGE_KEY,
    canExitFocusWithEscape,
    crosshairVisibleForState,
    focusControlsLocked,
    focusTapAction,
    getCrosshairPreference,
    getPanelMinimizedPreference,
    hoverDetailVisibleForState,
    isPointerDrag,
    panDirectionForKey,
    restoreFocusScales,
    setCrosshairPreference,
    setPanelMinimizedPreference,
    snapshotFocusScales,
    shouldPauseOrbitForHover,
    syncBillboardQuaternions,
} from './interaction-utils.js';
import {
    createPreviewSession,
    formatHoverDetail,
    shouldAttachHtmlVideoPreview,
    shouldAttachVideoTexture,
    shouldRestoreThumbnail,
} from './hover-preview.js';
import { SITE_CONFIG } from './site-config.js';
import { createTourController } from './tour-controller.js';
import { applyTourStepActions } from './tour-step-runner.js';
import { DUMMY_TOUR_STEPS } from './tour-steps.js';
import {
    cameraDistanceForZoom,
    calculateRobustBounds,
    computeFitDistance,
    createViewState,
    filterVisualizationNodes,
    fitCameraLimits,
    focusScalePolicy,
    getControlPolicy,
    isLayoutCompatibleWithRepresentation,
    layoutBeams,
    layoutFocusColumn,
    layoutNodes,
    panDeltaForDirection,
    planViewTransition,
    REPRESENTATIONS,
    LAYOUTS,
    similarityKeyForRepresentation,
    VIEW_SETTING_RANGES,
    normalizeViewSetting,
    zoomPercentageForDistance,
    viewSettingsFor,
    viewSettingsKey,
    worldHeightForScreenPixels,
} from './visualization-utils.js';

document.addEventListener('DOMContentLoaded', () => {
    // Global variables
    let scene, camera, renderer, controls, raycaster;
    let videos = [];
    let filteredVideos = [];
    let labels = [];
    let filteredLabels = [];
    let videoMeshes = [];
    let labelSprites = [];
    let beamsHeaderGroup = null;
    let beamsHeaderSprites = [];
    let beamsHeaderTweens = [];
    let similarityLineGroup = null;
    let similarityLines = [];
    let focusSimilarityLabelGroup = null;
    let focusSimilarityLabels = [];
    let similarityEdgesByRepresentation = {
        video: [],
        label: [],
        'video-pixel': [],
    };
    let beamsTaxonomy = null;
    const PIXEL_HUD_FEATURES = Object.freeze([
        'IP_BrtMed',
        'IP_SatMed',
        'IP_HueMean',
        'IP_EdgeDen',
        'IP_LocCon',
    ]);
    let pixelFeaturesById = new Map();
    let runtimeManifest = null;
    let viewState = createViewState();
    const mouse = new THREE.Vector2();
    let highlightedMesh = null;
    let hoveredMesh = null;
    let focusCenterObject = null;
    let hoverHighlight = null;
    let tourHighlight = null;
    let tourController = null;
    let tourOrbitWasEnabled = false;
    let lastTourFitMode = 'scene';
    let lastTourFocusIds = [];
    const meshHalfWidth = 16;
    const meshHalfHeight = meshHalfWidth * (455 / 256);
    const thumbnailBaseScreenPixels = 56;
    const defaultLabelFontSize = 56;
    const defaultLabelSpriteHeight = 30;
    let labelTextSize = defaultLabelFontSize;
    let objectPositionTweens = [];
    let cameraPositionTween = null;
    let targetTween = null;
    const VIEW_SETTINGS_STORAGE_KEY = 'ui.viewSettings.v1';
    let viewSettingsByKey = {};
    const navigationSettings = {
        fitDistance: null,
        zoomStep: 10,
        panStep: 20,
        panDuration: 280,
    };
    let activeFilters = {
        category: [],
        label: [],
        source: [],
        pipeline: [],
    };
    let crosshairEnabled = false;
    const hoverPreviewSession = createPreviewSession();
    let hoverPreviewVideo = null;
    let hoverPreviewTexture = null;
    let hoverPreviewMesh = null;
    let hoverPreviewAttached = false;
    let hoverOrbitLockActive = false;
    let hoverOrbitWasEnabled = false;
    let focusActive = false;
    let focusTransitioning = false;
    let focusCenterId = null;
    let focusNeighborIds = [];
    let focusVisibleIds = null;
    let focusHighlight = null;
    let preFocusCamera = null;
    let preFocusPositions = new Map();
    let preFocusScales = new Map();
    let focusPlaybackUnmuted = false;
    let focusOpacityTweens = [];
    const FOCUS_VIEWPORT_FRACTION = 0.52;
    const FOCUS_COLUMN_GAP = 24;
    const FOCUS_ROW_GAP = 12;
    const FOCUS_DISTANCE_SPAN = 32;
    const FOCUS_TRANSITION_DURATION = 720;
    const pointerGesture = {
        pointerId: null,
        start: null,
        current: null,
    };
    const hoverDetailPreviewSession = createPreviewSession();
    let hoverDetailPreviewTile = null;
    let hoverDetailPreviewVideo = null;

    // DOM Elements
    const preloader = document.getElementById('preloader-modal');
    const startButton = document.getElementById('start-button');
    const guidedTourButton = document.getElementById('guided-tour-button');
    const canvasContainer = document.getElementById('canvas-container');
    const crosshairOverlay = document.getElementById('crosshair-overlay');
    const crosshairHorizontal = document.getElementById('crosshair-horizontal');
    const crosshairVertical = document.getElementById('crosshair-vertical');
    const crosshairToggle = document.getElementById('crosshair-toggle');
    const hoverDetail = document.getElementById('hover-detail');
    const hoverDetailTitle = document.getElementById('hover-detail-title');
    const hoverDetailLines = document.getElementById('hover-detail-lines');
    const focusUnmuteButton = document.getElementById('focus-unmute-button');
    const focusUnmuteLabel = document.getElementById('focus-unmute-label');
    const viewControls = document.getElementById('view-controls');
    const viewControlsContent = document.getElementById('view-controls-content');
    const viewControlsToggle = document.getElementById('view-controls-toggle');
    const beamsLayoutOption = document.getElementById('beams-layout-option');
    const beamsSettingsGroup = document.getElementById('beams-settings-group');
    const beamsTitleSizeSlider = document.getElementById('beams-title-size-slider');
    const beamsTitleSizeValue = document.getElementById('beams-title-size-value');
    const beamsInterGapSlider = document.getElementById('beams-inter-gap-slider');
    const beamsInterGapValue = document.getElementById('beams-inter-gap-value');
    const beamsWithinGapSlider = document.getElementById('beams-within-gap-slider');
    const beamsWithinGapValue = document.getElementById('beams-within-gap-value');
    const filterControls = document.getElementById('filter-controls');
    const filterControlsContent = document.getElementById('filter-controls-content');
    const filterPanelToggle = document.getElementById('filter-panel-toggle');
    const replayTourButton = document.getElementById('replay-tour-button');
    const navigationControls = document.getElementById('navigation-controls');
    const navigationControlsContent = document.getElementById('navigation-controls-content');
    const navigationPanelToggle = document.getElementById('navigation-panel-toggle');
    const debugSection = document.getElementById('debug-section');
    
    // Filter UI
    const categoryFilter = document.getElementById('category-filter');
    const labelFilter = document.getElementById('label-filter');
    const sourceFilter = document.getElementById('source-filter');
    const pipelineFilter = document.getElementById('pipeline-filter');
    const videoCountEl = document.getElementById('video-count');
    const filteredCountEl = document.getElementById('filtered-count');
    const labelFilterGroup = document.getElementById('label-filter-group');
    const sourceFilterGroup = document.getElementById('source-filter-group');
    const pipelineFilterGroup = document.getElementById('pipeline-filter-group');
    const thumbnailSizeGroup = document.getElementById('thumbnail-size-group');
    const thumbnailScaleSlider = document.getElementById('thumbnail-scale-slider');
    const thumbnailScaleValue = document.getElementById('thumbnail-scale-value');
    const labelSizeGroup = document.getElementById('label-size-group');
    const labelSizeSlider = document.getElementById('label-size-slider');
    const labelSizeValue = document.getElementById('label-size-value');
    const gridSettingsGroup = document.getElementById('grid-settings-group');
    const gridGapSlider = document.getElementById('grid-gap-slider');
    const gridGapValue = document.getElementById('grid-gap-value');
    const gridColumnsInput = document.getElementById('grid-columns-input');
    const gridColumnsValue = document.getElementById('grid-columns-value');
    const scatterSettingsGroup = document.getElementById('scatter-settings-group');
    const scatterScaleSlider = document.getElementById('scatter-scale-slider');
    const scatterScaleValue = document.getElementById('scatter-scale-value');
    const similaritySettingsGroup = document.getElementById('similarity-settings-group');
    const similarityThresholdSlider = document.getElementById('similarity-threshold-slider');
    const similarityThresholdValue = document.getElementById('similarity-threshold-value');
    const similarityDimSlider = document.getElementById('similarity-dim-slider');
    const similarityDimValue = document.getElementById('similarity-dim-value');
    const orbitControlGroup = document.getElementById('orbit-control-group');
    const autoRotateToggle = document.getElementById('auto-rotate-toggle');
    const fitViewButton = document.getElementById('fit-view-button');
    const zoomOutButton = document.getElementById('zoom-out-button');
    const zoomInButton = document.getElementById('zoom-in-button');
    const zoomPercentageInput = document.getElementById('zoom-percentage-input');
    const panStepInput = document.getElementById('pan-step-input');
    const navigationFitButton = document.getElementById('navigation-fit-button');
    const panButtons = {
        up: document.getElementById('pan-up-button'),
        down: document.getElementById('pan-down-button'),
        left: document.getElementById('pan-left-button'),
        right: document.getElementById('pan-right-button'),
    };
    const panButtonFeedbackTimers = new Map();

    // Debug Panel UI
    const debugPanel = document.getElementById('debug-panel');
    const debugContent = document.getElementById('debug-content');
    const DEBUG_LOG_LIMIT = 25;
    let statsMonitor = null;
    let statsMemoryPanel = null;
    let statsObjectPanel = null;
    let appStarted = false;
    
    // --- DEBUG LOGGING ---
    function debugLog(message, data = null) {
        if (!debugContent) return;
        const timestamp = new Date().toLocaleTimeString();
        const logEntry = document.createElement('div');
        let logMessage = `[${timestamp}] ${message}`;
        if (data) {
            logMessage += `: ${JSON.stringify(data)}`;
        }
        logEntry.textContent = logMessage;
        while (debugContent.childElementCount >= DEBUG_LOG_LIMIT) {
            debugContent.firstElementChild?.remove();
        }
        debugContent.appendChild(logEntry);
        debugContent.scrollTop = debugContent.scrollHeight;
    }

    function initializeStatsMonitor() {
        if (statsMonitor || !debugPanel || typeof globalThis.Stats !== 'function') return;
        statsMonitor = new globalThis.Stats();
        statsMonitor.dom.classList.add('stats-js-panel');
        statsMonitor.dom.style.pointerEvents = 'none';
        debugPanel.prepend(statsMonitor.dom);
        if (statsMonitor.dom.children.length < 3 && typeof globalThis.Stats.Panel === 'function') {
            statsMemoryPanel = statsMonitor.addPanel(
                new globalThis.Stats.Panel('MB', '#f08', '#201'),
            );
        }
        if (typeof globalThis.Stats.Panel === 'function') {
            statsObjectPanel = statsMonitor.addPanel(
                new globalThis.Stats.Panel('Objects', '#ff0', '#220'),
            );
        }
        statsMonitor.showPanel(0);
        [...statsMonitor.dom.children].forEach((panel) => {
            panel.style.display = 'block';
        });
    }

    function updateStatsCustomPanels() {
        if (statsMemoryPanel) {
            const memory = globalThis.performance?.memory;
            const used = Number(memory?.usedJSHeapSize) || 0;
            const limit = Number(memory?.jsHeapSizeLimit) || 1;
            statsMemoryPanel.update(used / 1048576, limit / 1048576);
        }
        if (statsObjectPanel) {
            const objectCount = activeObjects().length;
            statsObjectPanel.update(objectCount, Math.max(250, objectCount));
        }
    }

    function setupDebugInteractionLogging() {
        ['click', 'change', 'input', 'keydown', 'pointerdown'].forEach((eventName) => {
            document.addEventListener(eventName, (event) => {
                const target = event.target;
                if (!target?.closest) return;
                const control = target.closest(
                    'button, input, select, summary, canvas, [role="button"]',
                );
                if (!control || control === debugContent) return;
                const data = {
                    event: eventName,
                    target: control.id
                        || control.getAttribute('aria-label')
                        || control.tagName.toLowerCase(),
                };
                if ('value' in control && control.value !== '') {
                    data.value = control.value;
                }
                debugLog('User interaction', data);
            }, true);
        });
    }

    function getBrowserStorage() {
        try {
            return globalThis.localStorage;
        } catch {
            return null;
        }
    }

    function initializeViewSettings() {
        const defaults = {};
        REPRESENTATIONS.forEach((representation) => {
            LAYOUTS.forEach((layout) => {
                if (!isLayoutCompatibleWithRepresentation(layout, representation)) return;
                defaults[viewSettingsKey(representation, layout)] = viewSettingsFor(
                    representation,
                    layout,
                );
            });
        });
        const storage = getBrowserStorage();
        let stored = {};
        try {
            stored = JSON.parse(storage?.getItem(VIEW_SETTINGS_STORAGE_KEY) ?? '{}');
        } catch {
            stored = {};
        }
        Object.entries(stored ?? {}).forEach(([key, values]) => {
            if (!defaults[key] || !values || typeof values !== 'object') return;
            Object.keys(VIEW_SETTING_RANGES).forEach((name) => {
                if (Object.prototype.hasOwnProperty.call(values, name)) {
                    defaults[key][name] = normalizeViewSetting(name, values[name]);
                }
            });
        });
        viewSettingsByKey = defaults;
        syncActiveViewSettings();
    }

    function persistViewSettings() {
        try {
            getBrowserStorage()?.setItem(
                VIEW_SETTINGS_STORAGE_KEY,
                JSON.stringify(viewSettingsByKey),
            );
        } catch {
            // UI settings remain usable when browser storage is unavailable.
        }
    }

    function settingsForView(representation = viewState.representation, layout = viewState.layout) {
        const key = viewSettingsKey(representation, layout);
        if (!viewSettingsByKey[key]) {
            viewSettingsByKey[key] = viewSettingsFor(representation, layout);
        }
        return viewSettingsByKey[key];
    }

    function syncSettingControls(settings = settingsForView()) {
        if (thumbnailScaleSlider) {
            thumbnailScaleSlider.value = String(settings.thumbnailScale);
            thumbnailScaleValue.textContent = `${Number(settings.thumbnailScale).toFixed(2)}×`;
        }
        if (labelSizeSlider) {
            labelSizeSlider.value = String(settings.labelSize);
            labelSizeValue.textContent = `${settings.labelSize}px`;
        }
        if (gridGapSlider) {
            gridGapSlider.value = String(settings.gridGap);
            gridGapValue.textContent = String(settings.gridGap);
        }
        if (gridColumnsInput) {
            gridColumnsInput.value = String(settings.gridColumns);
            gridColumnsValue.textContent = String(settings.gridColumns);
        }
        if (scatterScaleSlider) {
            scatterScaleSlider.value = String(settings.scatterScale);
            scatterScaleValue.textContent = `${settings.scatterScale}×`;
        }
        if (beamsInterGapSlider) {
            beamsInterGapSlider.value = String(settings.beamsInterGridGap);
            beamsInterGapValue.textContent = String(settings.beamsInterGridGap);
        }
        if (beamsWithinGapSlider) {
            beamsWithinGapSlider.value = String(settings.beamsWithinGridGap);
            beamsWithinGapValue.textContent = String(settings.beamsWithinGridGap);
        }
        if (
            beamsTitleSizeSlider
            && Number.isFinite(settings.beamsTitleSize)
        ) {
            beamsTitleSizeSlider.value = String(settings.beamsTitleSize);
            beamsTitleSizeValue.textContent = `${settings.beamsTitleSize}px`;
        }
        if (similarityThresholdSlider) {
            similarityThresholdSlider.value = String(settings.similarityThreshold);
            similarityThresholdValue.textContent = Number(settings.similarityThreshold).toFixed(2);
        }
        if (similarityDimSlider) {
            similarityDimSlider.value = String(settings.similarityDim);
            similarityDimValue.textContent = `${Math.round(settings.similarityDim * 100)}%`;
        }
    }

    function syncActiveViewSettings() {
        const settings = settingsForView();
        labelTextSize = settings.labelSize;
        syncSettingControls(settings);
        return settings;
    }

    function updateActiveViewSetting(name, value, { persist = true } = {}) {
        const settings = settingsForView();
        settings[name] = normalizeViewSetting(name, value);
        if (persist) persistViewSettings();
        syncActiveViewSettings();
        return settings[name];
    }

    function setCrosshairEnabled(enabled) {
        crosshairEnabled = Boolean(enabled);
        if (crosshairToggle) crosshairToggle.checked = crosshairEnabled;
        setCrosshairPreference(getBrowserStorage(), crosshairEnabled);
        updateCrosshairVisibility();
    }

    function updateCrosshairVisibility() {
        if (!crosshairOverlay) return;
        const coarsePointer = globalThis.matchMedia?.('(pointer: coarse)').matches ?? false;
        const visible = crosshairVisibleForState({
            enabled: crosshairEnabled,
            focusActive,
            welcomeOpen: preloader.style.display !== 'none',
            coarsePointer,
        });
        crosshairOverlay.hidden = !visible;
        document.body.classList.toggle('crosshair-enabled', visible);
    }

    function ensureHoverPreviewVideo() {
        if (hoverPreviewVideo) return hoverPreviewVideo;
        hoverPreviewVideo = document.createElement('video');
        hoverPreviewVideo.muted = true;
        hoverPreviewVideo.defaultMuted = true;
        hoverPreviewVideo.loop = true;
        hoverPreviewVideo.playsInline = true;
        hoverPreviewVideo.setAttribute('playsinline', '');
        hoverPreviewVideo.setAttribute('webkit-playsinline', '');
        hoverPreviewVideo.crossOrigin = 'anonymous';
        hoverPreviewVideo.preload = 'auto';
        return hoverPreviewVideo;
    }

    function lockOrbitForHover() {
        if (
            hoverOrbitLockActive
            || focusActive
            || !controls
            || !shouldPauseOrbitForHover({
                layout: viewState.layout,
                autoRotate: controls.autoRotate,
                focusActive,
            })
        ) {
            return;
        }
        hoverOrbitLockActive = true;
        hoverOrbitWasEnabled = true;
        controls.autoRotate = false;
        if (autoRotateToggle) {
            autoRotateToggle.checked = false;
        }
    }

    function unlockOrbitForHover() {
        if (!hoverOrbitLockActive || focusActive) return;
        const shouldRestore = hoverOrbitWasEnabled;
        hoverOrbitLockActive = false;
        hoverOrbitWasEnabled = false;
        if (controls) {
            controls.autoRotate = viewState.layout === '3d' && shouldRestore;
        }
        if (autoRotateToggle) {
            autoRotateToggle.checked = shouldRestore;
        }
    }

    function clearHoverDetailTilePreview() {
        hoverDetailPreviewSession.invalidate();
        if (hoverDetailPreviewVideo) {
            hoverDetailPreviewVideo.pause();
            hoverDetailPreviewVideo.removeAttribute('src');
            hoverDetailPreviewVideo.load();
            hoverDetailPreviewVideo.remove();
        }
        hoverDetailPreviewTile?.classList.remove('is-previewing');
        hoverDetailPreviewTile = null;
        hoverDetailPreviewVideo = null;
    }

    function startHoverDetailTilePreview(tile, videoRecord) {
        clearHoverDetailTilePreview();
        if (!videoRecord?.videoPath) return;
        const requestId = hoverDetailPreviewSession.nextId();
        const video = document.createElement('video');
        video.className = 'hover-detail-thumbnail-video';
        video.muted = true;
        video.defaultMuted = true;
        video.loop = true;
        video.playsInline = true;
        video.preload = 'metadata';
        video.crossOrigin = 'anonymous';
        video.setAttribute('playsinline', '');
        video.setAttribute('webkit-playsinline', '');
        video.setAttribute('aria-hidden', 'true');
        video.src = videoRecord.videoPath;
        tile.appendChild(video);
        tile.classList.add('is-previewing');
        hoverDetailPreviewTile = tile;
        hoverDetailPreviewVideo = video;
        const clearIfCurrent = () => {
            if (
                hoverDetailPreviewTile === tile
                && hoverDetailPreviewVideo === video
            ) {
                clearHoverDetailTilePreview();
            }
        };
        tile.addEventListener('pointerleave', clearIfCurrent, { once: true });
        video.addEventListener('loadeddata', () => {
            if (!shouldAttachHtmlVideoPreview({
                requestId,
                activeRequestId: hoverDetailPreviewSession.currentId(),
                videoPath: videoRecord.videoPath,
            })) {
                return;
            }
            video.play().catch(clearIfCurrent);
        }, { once: true });
        video.addEventListener('error', clearIfCurrent, { once: true });
        video.load();
    }

    function clearHoverVideoPreview() {
        clearHoverDetailTilePreview();
        hoverPreviewSession.invalidate();
        if (hoverPreviewVideo) {
            hoverPreviewVideo.onloadeddata = null;
            hoverPreviewVideo.onerror = null;
            hoverPreviewVideo.pause();
            hoverPreviewVideo.muted = true;
            hoverPreviewVideo.removeAttribute('src');
            hoverPreviewVideo.load();
        }
        if (
            shouldRestoreThumbnail({
                leaving: true,
                attached: hoverPreviewAttached,
            })
            && hoverPreviewMesh?.material
            && hoverPreviewMesh.userData.thumbnailTexture
        ) {
            hoverPreviewMesh.material.map = hoverPreviewMesh.userData.thumbnailTexture;
            hoverPreviewMesh.material.needsUpdate = true;
        }
        if (hoverPreviewTexture) {
            hoverPreviewTexture.dispose();
            hoverPreviewTexture = null;
        }
        hoverPreviewAttached = false;
        hoverPreviewMesh = null;
    }

    function setFocusUnmuteVisible(visible) {
        if (!focusUnmuteButton) return;
        focusUnmuteButton.hidden = !visible;
        if (!visible) {
            focusPlaybackUnmuted = false;
            focusUnmuteButton.setAttribute('aria-pressed', 'false');
            if (focusUnmuteLabel) focusUnmuteLabel.textContent = 'Unmute';
            renderIcon(focusUnmuteButton.querySelector('[data-icon]'), 'volume-mute');
            focusUnmuteButton.setAttribute('aria-label', 'Unmute focused video');
            if (hoverPreviewVideo) hoverPreviewVideo.muted = true;
        }
    }

    function syncFocusUnmuteButton() {
        if (!focusUnmuteButton) return;
        focusUnmuteButton.setAttribute('aria-pressed', String(focusPlaybackUnmuted));
        if (focusUnmuteLabel) {
            focusUnmuteLabel.textContent = focusPlaybackUnmuted ? 'Mute' : 'Unmute';
        }
        renderIcon(
            focusUnmuteButton.querySelector('[data-icon]'),
            focusPlaybackUnmuted ? 'volume' : 'volume-mute',
        );
        focusUnmuteButton.setAttribute(
            'aria-label',
            focusPlaybackUnmuted ? 'Mute focused video' : 'Unmute focused video',
        );
    }

    function startHoverVideoPreview(mesh, { allowUnmute = false } = {}) {
        clearHoverVideoPreview();
        if (mesh?.userData?.kind !== 'video' || !mesh.userData.videoPath) return;

        if (!mesh.userData.thumbnailTexture && mesh.material?.map) {
            mesh.userData.thumbnailTexture = mesh.material.map;
        }

        hoverPreviewMesh = mesh;
        const requestId = hoverPreviewSession.nextId();
        const video = ensureHoverPreviewVideo();
        video.muted = !(allowUnmute && focusPlaybackUnmuted);

        const tryAttach = () => {
            if (!shouldAttachVideoTexture({
                requestId,
                activeRequestId: hoverPreviewSession.currentId(),
                readyState: video.readyState,
                kind: 'video',
            })) {
                return;
            }
            if (hoverPreviewMesh !== mesh || !mesh.material) return;
            if (hoverPreviewTexture) {
                hoverPreviewTexture.dispose();
                hoverPreviewTexture = null;
            }
            hoverPreviewTexture = new THREE.VideoTexture(video);
            hoverPreviewTexture.minFilter = THREE.LinearFilter;
            hoverPreviewTexture.magFilter = THREE.LinearFilter;
            mesh.material.map = hoverPreviewTexture;
            mesh.material.needsUpdate = true;
            hoverPreviewAttached = true;
        };

        video.onloadeddata = tryAttach;
        video.onerror = () => {
            if (hoverPreviewSession.currentId() !== requestId) return;
            clearHoverVideoPreview();
        };
        video.src = mesh.userData.videoPath;
        video.load();
        const playPromise = video.play();
        if (playPromise?.catch) {
            playPromise.catch(() => {
                if (hoverPreviewSession.currentId() !== requestId) return;
                // Autoplay blocked: keep thumbnail fallback.
                if (
                    hoverPreviewMesh === mesh
                    && mesh.userData.thumbnailTexture
                    && mesh.material
                ) {
                    mesh.material.map = mesh.userData.thumbnailTexture;
                    mesh.material.needsUpdate = true;
                }
                hoverPreviewAttached = false;
            });
        }
    }

    function updateHoverDetailHud(mesh) {
        if (!hoverDetail || !hoverDetailTitle || !hoverDetailLines) return;
        const visible = hoverDetailVisibleForState({
            hasTarget: Boolean(mesh),
            welcomeOpen: preloader.style.display !== 'none',
            tourActive: document.body.classList.contains('tour-active'),
        });
        if (!mesh || !visible) {
            clearHoverDetailTilePreview();
            hoverDetail.classList.remove('is-visible');
            hoverDetail.setAttribute('aria-hidden', 'true');
            hoverDetail.removeAttribute('data-node-id');
            hoverDetail.removeAttribute('data-node-kind');
            hoverDetail.removeAttribute('data-space');
            return;
        }
        clearHoverDetailTilePreview();

        const node = {
            ...mesh.userData,
            space: viewState.representation,
        };
        if (node.kind === 'label') {
            node.matchingVideos = matchingVideosForLabel(node, videos);
        }
        const detail = formatHoverDetail(node);
        if (!detail) {
            hoverDetail.classList.remove('is-visible');
            hoverDetail.setAttribute('aria-hidden', 'true');
            hoverDetail.removeAttribute('data-node-id');
            hoverDetail.removeAttribute('data-node-kind');
            hoverDetail.removeAttribute('data-space');
            return;
        }

        hoverDetail.setAttribute('data-node-id', detail.id);
        hoverDetail.setAttribute('data-node-kind', detail.kind);
        hoverDetail.setAttribute('data-space', detail.space);
        hoverDetailTitle.textContent = detail.title;
        hoverDetailLines.innerHTML = '';
        detail.lines.forEach((line) => {
            const paragraph = document.createElement('p');
            paragraph.textContent = line;
            hoverDetailLines.appendChild(paragraph);
        });
        if (detail.kind === 'label' && detail.matchingVideos?.length > 0) {
            const thumbnailStrip = document.createElement('div');
            thumbnailStrip.className = 'hover-detail-thumbnails';
            thumbnailStrip.setAttribute('role', 'list');
            thumbnailStrip.setAttribute('aria-label', 'Matching video thumbnails');
            detail.matchingVideos.forEach((video) => {
                if (!video.thumbnailPath) return;
                const tile = document.createElement('div');
                tile.className = 'hover-detail-thumbnail';
                tile.setAttribute('role', 'listitem');
                tile.setAttribute('data-node-id', video.id);
                if (video.title) tile.title = video.title;
                const image = document.createElement('img');
                image.src = video.thumbnailPath;
                image.alt = video.title
                    ? `Thumbnail for ${video.title}`
                    : 'Matching video thumbnail';
                image.loading = 'eager';
                image.decoding = 'async';
                image.addEventListener('error', () => tile.remove(), { once: true });
                tile.addEventListener('pointerenter', () => {
                    startHoverDetailTilePreview(tile, video);
                });
                tile.appendChild(image);
                thumbnailStrip.appendChild(tile);
            });
            if (thumbnailStrip.childElementCount > 0) {
                hoverDetailLines.appendChild(thumbnailStrip);
            }
        }
        hoverDetail.classList.add('is-visible');
        hoverDetail.setAttribute('aria-hidden', 'false');
    }

    function createDriver(config) {
        const driverFactory = globalThis.driver?.js?.driver;
        if (typeof driverFactory !== 'function') {
            throw new Error('Driver.js is unavailable');
        }
        return driverFactory(config);
    }


    function selectRadio(name, value) {
        const radio = document.querySelector(`input[name="${name}"][value="${value}"]`);
        if (radio) radio.checked = true;
    }

    function endTour() {
        clearTourHighlight();
        document.body.classList.remove('tour-active');
        if (autoRotateToggle) {
            autoRotateToggle.checked = tourOrbitWasEnabled;
        }
        applyControlPolicy(viewState.layout);
        lastTourFitMode = 'scene';
        lastTourFocusIds = [];
        updateHoverDetailHud(highlightedMesh);
        if (highlightedMesh && !focusActive) {
            lockOrbitForHover();
            startHoverVideoPreview(highlightedMesh);
        }
    }

    function beginTourCameraLock() {
        exitFocus({ restoreCamera: false });
        unlockOrbitForHover();
        tourOrbitWasEnabled = Boolean(autoRotateToggle?.checked);
        if (autoRotateToggle) autoRotateToggle.checked = false;
        if (controls) controls.autoRotate = false;
        document.body.classList.add('tour-active');
        clearHoverVideoPreview();
        updateHoverDetailHud(null);
    }

    function getTourSceneSnapshot() {
        const objects = activeObjects().filter((object) => object.visible);
        const visibleIds = objects.map((object) => object.userData.id);
        const focusIds = lastTourFocusIds;
        const focusObjects = objects.filter((object) => focusIds.includes(object.userData.id));
        let focusContained = lastTourFitMode !== 'focus';
        if (lastTourFitMode === 'focus' && focusObjects.length > 0 && controls) {
            const center = focusObjects.reduce(
                (accumulator, object) => {
                    accumulator.x += object.position.x;
                    accumulator.y += object.position.y;
                    accumulator.z += object.position.z;
                    return accumulator;
                },
                { x: 0, y: 0, z: 0 },
            );
            center.x /= focusObjects.length;
            center.y /= focusObjects.length;
            center.z /= focusObjects.length;
            const targetDrift = Math.hypot(
                controls.target.x - center.x,
                controls.target.y - center.y,
                controls.target.z - center.z,
            );
            const focusRadius = Math.max(
                ...focusObjects.map((object) => Math.hypot(
                    object.position.x - center.x,
                    object.position.y - center.y,
                    object.position.z - center.z,
                )),
                1,
            );
            focusContained = targetDrift <= focusRadius + 8;
        }
        const zoomPercentage = navigationSettings.fitDistance && camera && controls
            ? zoomPercentageForDistance(
                navigationSettings.fitDistance,
                camera.position.distanceTo(controls.target),
            )
            : Number(zoomPercentageInput.value);
        return {
            representation: viewState.representation,
            layout: viewState.layout,
            visibleIds,
            lastFitMode: lastTourFitMode,
            focusContained,
            zoomPercentage,
            cameraTarget: controls
                ? {
                    x: controls.target.x,
                    y: controls.target.y,
                    z: controls.target.z,
                }
                : null,
            cameraDistance: camera && controls
                ? camera.position.distanceTo(controls.target)
                : null,
        };
    }

    async function applyTourSceneAction(action) {
        switch (action.type) {
            case 'setRepresentation':
                setRepresentation(action.representation);
                return;
            case 'transformView':
                if (!transformView(action.layout, {
                    animate: false,
                    fitAnimate: false,
                })) {
                    throw new Error(`tour could not enter ${action.layout}`);
                }
                return;
            case 'setTourHighlight':
                setTourHighlight(action.step);
                return;
            case 'fitFocus':
                lastTourFocusIds = [...(action.focusIds ?? [])];
                if (!fitFocus(action.focusIds)) {
                    throw new Error('tour focus fit found no visible nodes');
                }
                lastTourFitMode = 'focus';
                return;
            case 'fitView':
                lastTourFocusIds = [];
                if (!fitView({ animate: false })) {
                    throw new Error('tour scene fit failed');
                }
                lastTourFitMode = 'scene';
                return;
            case 'setZoomPercentage':
                setZoomPercentage(action.zoomPercentage);
                return;
            case 'pan': {
                const panDirection = (direction, amount) => {
                    if (amount <= 0) return;
                    panStepInput.value = String(amount);
                    panCamera(direction);
                };
                panDirection(action.x >= 0 ? 'right' : 'left', Math.abs(action.x));
                panDirection(action.y >= 0 ? 'up' : 'down', Math.abs(action.y));
                return;
            }
            default:
                throw new Error(`unsupported tour action: ${action.type}`);
        }
    }

    const ICON_MARKUP = Object.freeze({
        plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>',
        minus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14"/></svg>',
        'chevron-up': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 15 6-6 6 6"/></svg>',
        'chevron-down': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
        orbit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4.5 8.5A8 8 0 0 1 18 5l1.5 1.5M19.5 15.5A8 8 0 0 1 6 19l-1.5-1.5M19.5 6.5v4h-4M4.5 17.5v-4h4"/></svg>',
        fit: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M8 3H3v5M16 3h5v5M8 21H3v-5M21 16v5h-5"/></svg>',
        'volume-mute': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h4l5 4V6l-5 4H4M18 9l3 3m0-3-3 3"/></svg>',
        volume: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 10v4h4l5 4V6l-5 4H4M17 9a5 5 0 0 1 0 6M19 6a9 9 0 0 1 0 12"/></svg>',
        'zoom-in': '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5M10.5 7.5v6M7.5 10.5h6"/></svg>',
        'zoom-out': '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5M7.5 10.5h6"/></svg>',
        'arrow-up': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 7-7 7 7M12 5v14"/></svg>',
        'arrow-down': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m5 12 7 7 7-7M12 19V5"/></svg>',
        'arrow-left': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 5-7 7 7 7M5 12h14"/></svg>',
        'arrow-right': '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m12 5 7 7-7 7M19 12H5"/></svg>',
    });

    function renderIcon(element, name) {
        if (!element || !ICON_MARKUP[name]) return;
        element.innerHTML = ICON_MARKUP[name];
        element.dataset.icon = name;
    }

    function hydrateIcons(root = document) {
        root.querySelectorAll('[data-icon]').forEach((element) => {
            renderIcon(element, element.dataset.icon);
        });
    }

    function setupPanelToggle(
        panel,
        content,
        toggle,
        label,
        storageKey,
        defaultMinimized = true,
    ) {
        if (!panel || !content || !toggle) return;
        const applyMinimized = (minimized) => {
            panel.classList.toggle('panel-minimized', minimized);
            content.hidden = minimized;
            toggle.setAttribute('aria-expanded', String(!minimized));
            toggle.setAttribute(
                'aria-label',
                `${minimized ? 'Restore' : 'Minimize'} ${label}`,
            );
            toggle.title = `${minimized ? 'Restore' : 'Minimize'} ${label}`;
            const icon = toggle.querySelector('[aria-hidden="true"]');
            if (icon) {
                renderIcon(icon, minimized ? 'chevron-down' : 'chevron-up');
            }
            if (storageKey) {
                setPanelMinimizedPreference(getBrowserStorage(), storageKey, minimized);
            }
        };
        const initialMinimized = storageKey
            ? getPanelMinimizedPreference(
                getBrowserStorage(),
                storageKey,
                defaultMinimized,
            )
            : panel.classList.contains('panel-minimized');
        applyMinimized(initialMinimized);
        toggle.addEventListener('click', () => {
            applyMinimized(!panel.classList.contains('panel-minimized'));
        });
    }

    async function startGuidedTour() {
        if (!tourController) return;
        exitFocus({ restoreCamera: false });
        if (document.body.classList.contains('tour-active')) {
            tourController.exit();
        }
        beginTourCameraLock();
        try {
            await tourController.start();
        } catch (error) {
            endTour();
            debugLog('Unable to start guided tour', { message: error.message });
        }
    }

    // --- INITIALIZATION ---
    async function startApplication(mode) {
        if (appStarted) return;
        appStarted = true;
        document.body.dataset.startMode = mode;
        try {
            getBrowserStorage()?.setItem('tour.onboardingSeen', 'true');
        } catch {
            // Onboarding can still continue when storage is unavailable.
        }
        preloader.style.opacity = '0';
        preloader.style.display = 'none';
        updateCrosshairVisibility();
        await init();
        animate();
        if (mode === 'guided') {
            await startGuidedTour();
        }
    }

    hydrateIcons();
    initializeViewSettings();
    startButton.addEventListener('click', () => startApplication('free'));
    guidedTourButton.addEventListener('click', () => startApplication('guided'));

    async function init() {
        debugLog('Application starting...');
        
        // Basic Scene Setup
        scene = new THREE.Scene();
        similarityLineGroup = new THREE.Group();
        scene.add(similarityLineGroup);
        focusSimilarityLabelGroup = new THREE.Group();
        scene.add(focusSimilarityLabelGroup);
        beamsHeaderGroup = new THREE.Group();
        scene.add(beamsHeaderGroup);
        camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 2000);
        camera.position.z = 280; // Reduced by 100% from 560
        
        renderer = new THREE.WebGLRenderer({ antialias: true });
        renderer.setSize(window.innerWidth, window.innerHeight);
        canvasContainer.appendChild(renderer.domElement);
        initializeStatsMonitor();
        
        // Controls
        controls = new THREE.OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.autoRotate = true;
        controls.maxDistance = 1400; // Reduced by 100% from 2800
        controls.minDistance = 70;  // Reduced by 100% from 140
        applyControlPolicy(viewState.layout);

        // Raycaster for interaction
        raycaster = new THREE.Raycaster();

        // Load data
        await loadVideoData();
        crosshairEnabled = getCrosshairPreference(getBrowserStorage(), false);
        if (crosshairToggle) crosshairToggle.checked = crosshairEnabled;
        updateCrosshairVisibility();

        // Setup UI
        setupFilters();
        setupEventListeners();
        updateVideoCount();

        // Create the active representation's objects
        renderActiveNodes();
        
        // Initial camera positioning
        fitView({ animate: false });
        tourController = createTourController({
            steps: DUMMY_TOUR_STEPS,
            driverFactory: createDriver,
            storage: getBrowserStorage(),
            sceneAdapter: {
                applyStep: applyTourStep,
                clearTourHighlight,
                onTourEnd: endTour,
                // Popover re-renders must NOT re-fit the scene; that undoes focus/zoom.
                onTourPopoverRender: () => {},
            },
        });
        
        debugLog('Initialization complete.');
    }

    // --- DATA HANDLING ---
    async function sha256Hex(buffer) {
        if (!globalThis.crypto?.subtle) {
            throw new Error('runtime requires Web Crypto for artifact validation');
        }
        const digest = await globalThis.crypto.subtle.digest('SHA-256', buffer);
        return [...new Uint8Array(digest)]
            .map((value) => value.toString(16).padStart(2, '0'))
            .join('');
    }

    async function fetchJsonArtifact(path, expectedHash) {
        if (
            typeof path !== 'string'
            || path.includes('..')
            || !/^assets\/data\/[a-z0-9./-]+\.json$/.test(path)
            || !/^[a-f0-9]{64}$/.test(expectedHash ?? '')
        ) {
            throw new Error(`invalid runtime artifact contract: ${path}`);
        }
        const response = await fetch(path);
        if (!response.ok) {
            throw new Error(`runtime artifact failed to load: ${path}`);
        }
        const bytes = await response.arrayBuffer();
        const actualHash = await sha256Hex(bytes);
        if (actualHash !== expectedHash) {
            throw new Error(`runtime artifact hash mismatch: ${path}`);
        }
        return JSON.parse(new TextDecoder().decode(bytes));
    }

    function validateProjectionData(
        artifact,
        space,
        expectedIds,
        vectorVersion,
        sourceManifestSha256,
        options = {},
    ) {
        const expectedProjectionVersion = options.projectionVersion ?? 'projection-2d-v1';
        const coordinateDimensions = options.coordinateDimensions ?? 2;
        const dimensionLabel = `${coordinateDimensions}D`;
        if (
            artifact?.schemaVersion !== 1
            || artifact.projectionVersion !== expectedProjectionVersion
            || artifact.space !== space
            || artifact.vectorSpaceVersion !== vectorVersion
            || artifact.sourceManifestSha256 !== sourceManifestSha256
            || artifact.assetCount !== expectedIds.length
            || !Array.isArray(artifact.coordinates)
        ) {
            throw new Error(`${space} ${dimensionLabel} projection metadata is invalid`);
        }
        const expected = new Set(expectedIds);
        const seen = new Set();
        const coordinates = new Map();
        artifact.coordinates.forEach((item) => {
            if (
                !item
                || typeof item.id !== 'string'
                || seen.has(item.id)
                || !expected.has(item.id)
                || !Array.isArray(item.coordinates)
                || item.coordinates.length !== coordinateDimensions
                || item.coordinates.some((value) => !Number.isFinite(value))
            ) {
                throw new Error(`${space} ${dimensionLabel} projection has an invalid ID join`);
            }
            seen.add(item.id);
            coordinates.set(item.id, item.coordinates.map(Number));
        });
        if (seen.size !== expected.size) {
            throw new Error(`${space} ${dimensionLabel} projection is incomplete`);
        }
        return coordinates;
    }

    function validatePixelFeatureData(artifact, expectedIds) {
        if (
            artifact?.schemaVersion !== 1
            || artifact.featureCount !== 77
            || artifact.assetCount !== expectedIds.length
            || !Array.isArray(artifact.featureNames)
            || !PIXEL_HUD_FEATURES.every((name) => artifact.featureNames.includes(name))
            || !Array.isArray(artifact.records)
        ) {
            throw new Error('Pixel feature sidecar metadata is invalid');
        }
        const expected = new Set(expectedIds);
        const seen = new Set();
        const featuresById = new Map();
        artifact.records.forEach((record) => {
            if (
                !record
                || typeof record.id !== 'string'
                || seen.has(record.id)
                || !expected.has(record.id)
                || PIXEL_HUD_FEATURES.some((name) => !Number.isFinite(record[name]))
            ) {
                throw new Error('Pixel feature sidecar has an invalid ID join');
            }
            seen.add(record.id);
            featuresById.set(record.id, Object.fromEntries(
                PIXEL_HUD_FEATURES.map((name) => [name, Number(record[name])]),
            ));
        });
        if (seen.size !== expected.size) {
            throw new Error('Pixel feature sidecar is incomplete');
        }
        return featuresById;
    }

    async function loadPixelFeatureData(spec, expectedIds) {
        const expectedPath = 'assets/data/imageplot-features.v1.json';
        if (!spec || spec.path !== expectedPath) {
            throw new Error('Pixel feature sidecar selection is missing or unsafe');
        }
        const artifact = await fetchJsonArtifact(spec.path, spec.sha256);
        return validatePixelFeatureData(artifact, expectedIds);
    }

    function validateBeamsTaxonomy(artifact) {
        const codes = ['B', 'E', 'A', 'M', 'S'];
        if (
            artifact?.schemaVersion !== 1
            || artifact.taxonomyVersion !== 'beams-taxonomy-v1'
            || !artifact.groups
            || typeof artifact.groups !== 'object'
        ) {
            throw new Error('BEAMS taxonomy metadata is invalid');
        }
        codes.forEach((code) => {
            const group = artifact.groups[code];
            if (
                !group
                || typeof group.nameZh !== 'string'
                || typeof group.nameEn !== 'string'
                || !Array.isArray(group.labels)
                || group.labels.some((label) => typeof label !== 'string')
            ) {
                throw new Error(`BEAMS taxonomy group is invalid: ${code}`);
            }
        });
        return artifact.groups;
    }

    async function loadSelectedProjection(
        spec,
        space,
        expectedIds,
        vectorVersion,
        sourceManifestSha256,
        options = {},
    ) {
        const expectedPath = options.path ?? `assets/data/projections/${space}-2d-v1.json`;
        if (
            !spec
            || spec.path !== expectedPath
            || spec.sourceManifestSha256 !== sourceManifestSha256
        ) {
            const dimensionLabel = `${options.coordinateDimensions ?? 2}D`;
            throw new Error(`${space} ${dimensionLabel} projection selection is missing or unsafe`);
        }
        const artifact = await fetchJsonArtifact(spec.path, spec.sha256);
        return validateProjectionData(
            artifact,
            space,
            expectedIds,
            vectorVersion,
            sourceManifestSha256,
            {
                projectionVersion: options.projectionVersion,
                coordinateDimensions: options.coordinateDimensions,
            },
        );
    }

    async function loadSimilarityEdges(
        spec,
        space,
        expectedIds,
        vectorVersion,
        sourceManifestSha256,
        options = {},
    ) {
        if (!spec) return [];
        const expectedPath = options.path ?? (
            space === 'video'
                ? 'assets/data/video-similarity-edges.v1.json'
                : 'assets/data/label-similarity-edges.v1.json'
        );
        const edgeVersion = options.edgeVersion ?? `${space}-cosine-edges-v1`;
        if (
            spec.path !== expectedPath
            || spec.sourceManifestSha256 !== sourceManifestSha256
        ) {
            throw new Error(`unsafe ${space} similarity edge path`);
        }
        const edgeData = await fetchJsonArtifact(spec.path, spec.sha256);
        const edgeErrors = validateSimilarityEdges(edgeData?.edges, expectedIds);
        // Label edges historically omit `space`; video / video-pixel require an exact match.
        const spaceOk = space === 'label'
            ? (edgeData?.space == null || edgeData.space === 'label')
            : edgeData?.space === space;
        const metaErrors = [];
        if (edgeData?.schemaVersion !== 1) metaErrors.push('schemaVersion');
        if (edgeData.edgeVersion !== edgeVersion) metaErrors.push('edgeVersion');
        if (!spaceOk) metaErrors.push(`space(expected=${space},actual=${edgeData?.space})`);
        if (edgeData.vectorSpaceVersion !== vectorVersion) metaErrors.push('vectorSpaceVersion');
        if (edgeData.metric !== 'cosine') metaErrors.push('metric');
        if (edgeData.sourceManifestSha256 !== sourceManifestSha256) {
            metaErrors.push('sourceManifestSha256');
        }
        if (metaErrors.length > 0 || edgeErrors.length > 0) {
            throw new Error(
                `invalid ${space} similarity edges: ${[...metaErrors, ...edgeErrors].join(', ')}`,
            );
        }
        return edgeData.edges;
    }

    async function loadVideoData() {
        try {
            debugLog('Loading runtime index manifest');
            const manifestResponse = await fetch('assets/data/index-manifest.json');
            if (!manifestResponse.ok) {
                throw new Error(`HTTP error! Status: ${manifestResponse.status}`);
            }
            const manifest = await manifestResponse.json();
            debugLog('Runtime index manifest loaded', {
                videoIndex: manifest.videoIndex,
                labelIndex: manifest.labelIndex,
            });
            if (
                manifest.videoIndex !== 'video-index.v2.json'
                || manifest.labelIndex !== 'label-index.v1.json'
            ) {
                throw new Error('runtime index selection is unsafe');
            }
            const artifacts = manifest.artifacts;
            const videoSpec = artifacts?.video;
            const labelSpec = artifacts?.label;
            const [videoData, labelData] = await Promise.all([
                fetchJsonArtifact(`assets/data/${manifest.videoIndex}`, videoSpec?.sha256),
                fetchJsonArtifact(`assets/data/${manifest.labelIndex}`, labelSpec?.sha256),
            ]);

            videos = videoData.map(video => {
                const errors = validateAssetRecord(video);
                if (errors.length > 0) {
                    throw new Error(`${video.id ?? 'unknown asset'}: ${errors.join(', ')}`);
                }
                return {
                    ...video,
                    videoPath: buildMediaUrl(SITE_CONFIG.r2BaseUrl, video.r2Key),
                    thumbnailPath: video.thumbnail,
                };
            });
            labels = labelData.map(label => {
                const errors = validateLabelRecord(label);
                if (errors.length > 0) {
                    throw new Error(`${label.id ?? 'unknown label'}: ${errors.join(', ')}`);
                }
                return label;
            });
            debugLog('Runtime indexes validated', {
                videos: videos.length,
                labels: labels.length,
            });
            const taxonomySpec = artifacts?.beamsTaxonomy;
            if (
                !taxonomySpec
                || taxonomySpec.path !== 'assets/data/beams-taxonomy.v1.json'
            ) {
                throw new Error('runtime requires the public BEAMS taxonomy');
            }
            beamsTaxonomy = validateBeamsTaxonomy(
                await fetchJsonArtifact(taxonomySpec.path, taxonomySpec.sha256),
            );
            const selectedProjections = manifest.projections;
            if (
                !selectedProjections
                || typeof selectedProjections !== 'object'
                || !selectedProjections.video2d
                || !selectedProjections.label2d
                || !selectedProjections.videoPixel2d
                || !selectedProjections.videoPixel3d
                || typeof manifest.sourceManifests?.video !== 'string'
                || typeof manifest.sourceManifests?.label !== 'string'
                || typeof manifest.sourceManifests?.videoPixel !== 'string'
            ) {
                throw new Error('runtime requires Video, Text, and Pixel projections');
            }
            const [
                videoCoordinates,
                labelCoordinates,
                videoPixelCoordinates2d,
                videoPixelCoordinates3d,
            ] = await Promise.all([
                loadSelectedProjection(
                    selectedProjections.video2d,
                    'video',
                    videos.map((video) => video.id),
                    manifest.videoVectorSpaceVersion,
                    manifest.sourceManifests.video,
                ),
                loadSelectedProjection(
                    selectedProjections.label2d,
                    'label',
                    labels.map((label) => label.id),
                    manifest.labelVectorSpaceVersion,
                    manifest.sourceManifests.label,
                ),
                loadSelectedProjection(
                    selectedProjections.videoPixel2d,
                    'video-pixel',
                    videos.map((video) => video.id),
                    'video-pixel-v1',
                    manifest.sourceManifests.videoPixel,
                    {
                        path: 'assets/data/projections/video-pixel-2d-v1.json',
                        projectionVersion: 'video-pixel-2d-v1',
                    },
                ),
                loadSelectedProjection(
                    selectedProjections.videoPixel3d,
                    'video-pixel',
                    videos.map((video) => video.id),
                    'video-pixel-v1',
                    manifest.sourceManifests.videoPixel,
                    {
                        path: 'assets/data/projections/video-pixel-3d-v1.json',
                        projectionVersion: 'video-pixel-3d-v1',
                        coordinateDimensions: 3,
                    },
                ),
            ]);
            debugLog('Projection artifacts loaded', {
                video2d: videoCoordinates.size,
                label2d: labelCoordinates.size,
                videoPixel2d: videoPixelCoordinates2d.size,
                videoPixel3d: videoPixelCoordinates3d.size,
            });
            pixelFeaturesById = await loadPixelFeatureData(
                artifacts?.imageplotFeatures,
                videos.map((video) => video.id),
            );
            videos = videos.map((video) => ({
                ...video,
                coordinates2d: videoCoordinates.get(video.id),
                coordinatesPixel2d: videoPixelCoordinates2d.get(video.id) ?? null,
                coordinatesPixel: videoPixelCoordinates3d.get(video.id) ?? null,
                pixelFeatures: pixelFeaturesById.get(video.id) ?? null,
            }));
            labels = labels.map((label) => ({
                ...label,
                coordinates2d: labelCoordinates.get(label.id),
            }));
            const [videoEdges, labelEdges] = await Promise.all([
                loadSimilarityEdges(
                    artifacts?.videoEdges,
                    'video',
                    videos.map((video) => video.id),
                    manifest.videoVectorSpaceVersion,
                    manifest.sourceManifests.video,
                ),
                loadSimilarityEdges(
                    artifacts?.labelEdges,
                    'label',
                    labels.map((label) => label.id),
                    manifest.labelVectorSpaceVersion,
                    manifest.sourceManifests.label,
                ),
            ]);
            debugLog('Similarity edge artifacts loaded', {
                video: videoEdges.length,
                label: labelEdges.length,
            });
            let videoPixelEdges = [];
            if (artifacts?.videoPixelEdges && manifest.sourceManifests?.videoPixel) {
                videoPixelEdges = await loadSimilarityEdges(
                    artifacts.videoPixelEdges,
                    'video-pixel',
                    videos.map((video) => video.id),
                    'video-pixel-v1',
                    manifest.sourceManifests.videoPixel,
                    {
                        path: 'assets/data/video-pixel-similarity-edges.v1.json',
                        edgeVersion: 'video-pixel-cosine-edges-v1',
                    },
                );
            }
            similarityEdgesByRepresentation = {
                video: videoEdges,
                label: labelEdges,
                'video-pixel': videoPixelEdges,
            };
            syncSimilarityControlsForRepresentation();
            runtimeManifest = manifest;
            filteredVideos = [...videos];
            filteredLabels = [...labels];
            debugLog(`Loaded and processed ${videos.length} videos and ${labels.length} labels.`);
        } catch (error) {
            debugLog('ERROR loading video data', { message: error.message });
            throw error;
        }
    }

    // --- UI SETUP ---
    function setupFilters() {
        const categories = [...new Set(
            [...videos, ...labels].flatMap((node) => [
                node.category,
                ...(node.categories ?? []),
            ]).filter(Boolean),
        )].sort();
        const sources = [...new Set(videos.map(v => v.source))].sort();
        const pipelineEntries = new Map();
        videos.forEach((video) => {
            if (!video.pipelineSlug && !video.pipelineLabel) return;
            const value = video.pipelineSlug || video.pipelineLabel;
            const label = video.pipelineLabel || video.pipelineSlug;
            if (!pipelineEntries.has(value)) {
                pipelineEntries.set(value, label);
            }
        });

        populateSelect(categoryFilter, categories);
        updateLabelFilter(); // Initial population of labels
        populateSelect(sourceFilter, sources);
        if (pipelineFilter) {
            pipelineFilter.innerHTML = '';
            [...pipelineEntries.entries()]
                .sort((left, right) => left[1].localeCompare(right[1]))
                .forEach(([value, label]) => {
                    const option = document.createElement('option');
                    option.value = value;
                    option.textContent = label;
                    pipelineFilter.appendChild(option);
                });
        }
        syncGridColumnsControl();
        updateFilterVisibility();
        debugLog('Filters populated.');
    }

    function populateSelect(selectEl, items) {
        selectEl.innerHTML = '';
        items.forEach(item => {
            const option = document.createElement('option');
            option.value = item;
            option.textContent = item;
            selectEl.appendChild(option);
        });
    }

    function updateLabelFilter() {
        const selectedCategories = activeFilters.category;
        const categoryFilteredVideos = filterVisualizationNodes(videos, {
            category: selectedCategories,
        });
        const availableLabels = [...new Set(
            categoryFilteredVideos.flatMap((video) => [
                video.label,
                ...(video.labels ?? []),
            ]).filter(Boolean),
        )].sort();
        
        // Preserve selected labels that are still available
        const previouslySelected = activeFilters.label;
        populateSelect(labelFilter, availableLabels);
        
        // Re-apply previously selected labels if they still exist in the new list
        activeFilters.label = previouslySelected.filter(label => availableLabels.includes(label));
        Array.from(labelFilter.options).forEach(opt => {
            if (activeFilters.label.includes(opt.value)) {
                opt.selected = true;
            }
        });

        debugLog('Label filter updated based on selected categories');
    }

    function updateVideoCount() {
        const isTextSpace = viewState.representation === 'label';
        const total = isTextSpace ? labels.length : videos.length;
        const visible = isTextSpace ? filteredLabels.length : filteredVideos.length;
        const noun = isTextSpace ? 'labels' : 'videos';
        videoCountEl.textContent = `${total} ${noun}`;
        filteredCountEl.textContent = `${visible} visible`;
    }

    function activeSimilarityEdges() {
        return similarityEdgesByRepresentation[activeSimilarityKey()] ?? [];
    }

    function activeSimilarityKey() {
        return similarityKeyForRepresentation(viewState.representation);
    }

    function syncSimilarityControlsForRepresentation() {
        const settings = settingsForView();
        const threshold = settings.similarityThreshold;
        const dimStrength = settings.similarityDim;
        similarityThresholdSlider.value = String(threshold);
        similarityThresholdValue.textContent = threshold.toFixed(2);
        similarityDimSlider.value = String(dimStrength);
        similarityDimValue.textContent = `${Math.round(dimStrength * 100)}%`;
    }

    function setLegacyInput(input, value, eventName) {
        input.value = String(value);
        input.dispatchEvent(new Event(eventName, { bubbles: true }));
    }

    function selectedOptionsFor(select) {
        return Array.from(select.options).map((option) => ({
            value: option.value,
            label: option.textContent,
        }));
    }

    function selectedLabelOptions() {
        return Array.from(labelFilter.options).map((option) => {
            const label = labels.find((item) => item.text === option.value);
            return {
                value: option.value,
                label: option.textContent,
                group: label?.categoryCode,
            };
        });
    }

    function syncSelectSelection(select, values) {
        const selected = new Set(values);
        Array.from(select.options).forEach((option) => {
            option.selected = selected.has(option.value);
        });
    }

    function handleUiFilterChange(filterKey, values) {
        activeFilters[filterKey] = values;
        const select = {
            category: categoryFilter,
            label: labelFilter,
            source: sourceFilter,
            pipeline: pipelineFilter,
        }[filterKey];
        if (select) syncSelectSelection(select, values);
        if (filterKey === 'category') updateLabelFilter();
        applyFilters();
    }

    function clearFilters() {
        const currentMode = viewState.layout;
        activeFilters.category = [];
        activeFilters.label = [];
        activeFilters.source = [];
        activeFilters.pipeline = [];
        syncSelectSelection(categoryFilter, []);
        syncSelectSelection(labelFilter, []);
        syncSelectSelection(sourceFilter, []);
        if (pipelineFilter) syncSelectSelection(pipelineFilter, []);
        updateLabelFilter();
        applyFilters();
        debugLog(`Current layout preserved: ${currentMode}`);
    }

    function syncGridColumnsControl() {
        const settings = settingsForView();
        gridColumnsInput.value = String(settings.gridColumns);
        gridColumnsValue.textContent = String(settings.gridColumns);
    }

    function updateFilterVisibility() {
        const visibility = getRepresentationFilterVisibility(viewState.representation);
        labelFilterGroup.hidden = !visibility.showLabel;
        sourceFilterGroup.hidden = !visibility.showSource;
        if (pipelineFilterGroup) {
            pipelineFilterGroup.hidden = !visibility.showPipeline;
        }
        if (thumbnailSizeGroup) {
            thumbnailSizeGroup.hidden = viewState.representation === 'label';
        }
        labelSizeGroup.hidden = !visibility.showLabelSize;
        gridSettingsGroup.hidden = viewState.layout !== '2d-grid';
        scatterSettingsGroup.hidden = viewState.layout !== '2d-scatter';
        if (beamsSettingsGroup) {
            beamsSettingsGroup.hidden = viewState.layout !== 'beams';
        }
        if (beamsLayoutOption) {
            beamsLayoutOption.hidden = viewState.representation !== 'label';
        }
        similaritySettingsGroup.hidden = (
            !visibility.showSimilarityThreshold || activeSimilarityEdges().length === 0
        );
    }

    function clearSimilarityLines() {
        similarityLines.forEach(({ line }) => {
            line.geometry.dispose();
            line.material.dispose();
            similarityLineGroup?.remove(line);
        });
        similarityLines = [];
    }

    function clearFocusSimilarityLabels() {
        focusSimilarityLabels.forEach(({ sprite }) => {
            focusSimilarityLabelGroup?.remove(sprite);
            sprite.material.map?.dispose();
            sprite.material.dispose();
        });
        focusSimilarityLabels = [];
    }

    function stopFocusOpacityTweens() {
        focusOpacityTweens.forEach((tween) => tween.stop());
        focusOpacityTweens = [];
    }

    function tweenMaterialOpacity(material, targetOpacity, duration = FOCUS_TRANSITION_DURATION) {
        const tween = new TWEEN.Tween(material)
            .to({ opacity: targetOpacity }, duration)
            .easing(TWEEN.Easing.Cubic.Out)
            .start();
        focusOpacityTweens.push(tween);
        return tween;
    }

    function clearLabelHoverState() {
        hoverHighlight = null;
        renderSimilarityHighlights();
    }

    function clearTourHighlight() {
        tourHighlight = null;
        renderSimilarityHighlights();
    }

    function updateSimilarityLines() {
        const objectsById = new Map(
            activeObjects().map((object) => [object.userData.id, object]),
        );
        similarityLines.forEach((lineEntry) => {
            const {
                line,
                sourceId,
                targetId,
                focusConnector = false,
            } = lineEntry;
            const source = objectsById.get(sourceId);
            const target = objectsById.get(targetId);
            if (!source || !target) {
                line.visible = false;
                return;
            }
            const points = focusConnector
                ? focusConnectorPoints(source, target)
                : [source.position, target.position];
            const values = line.geometry.attributes.position.array;
            values[0] = points[0].x;
            values[1] = points[0].y;
            values[2] = points[0].z;
            values[3] = points[1].x;
            values[4] = points[1].y;
            values[5] = points[1].z;
            line.geometry.attributes.position.needsUpdate = true;
            line.visible = true;
        });
    }

    function focusHalfWidthAtCurrentScale(object) {
        const baseScale = object.userData.baseScale;
        const focusScale = object.userData.focusBaseScale ?? baseScale;
        const scaleRatio = baseScale && Math.abs(baseScale.x) > 0
            ? Math.abs(focusScale.x / baseScale.x)
            : 1;
        return (object.userData.fitHalfWidth ?? meshHalfWidth) * scaleRatio;
    }

    function focusConnectorPoints(source, target) {
        const center = source.userData.id === focusCenterId
            ? source
            : target.userData.id === focusCenterId
                ? target
                : null;
        const related = center === source ? target : center === target ? source : null;
        if (!center || !related) return [source.position, target.position];
        const centerHalfWidth = focusHalfWidthAtCurrentScale(center);
        const relatedHalfWidth = focusHalfWidthAtCurrentScale(related);
        const y = related.position.y;
        const z = Math.min(center.position.z, related.position.z) - 0.04;
        return [
            new THREE.Vector3(center.position.x + centerHalfWidth, y, z),
            new THREE.Vector3(related.position.x - relatedHalfWidth, y, z),
        ];
    }

    function updateFocusSimilarityLabels() {
        const objectsById = new Map(
            activeObjects().map((object) => [object.userData.id, object]),
        );
        focusSimilarityLabels.forEach(({ sprite, line }) => {
            const values = line.geometry.attributes.position.array;
            const source = objectsById.get(line.userData.sourceId);
            const target = objectsById.get(line.userData.targetId);
            if (!source || !target || !focusActive) {
                sprite.visible = false;
                return;
            }
            sprite.position.set(
                (values[0] + values[3]) / 2,
                (values[1] + values[4]) / 2,
                (values[2] + values[5]) / 2,
            );
            sprite.visible = true;
        });
    }

    function contextForObject(object) {
        if (!object) return null;
        const objects = activeObjects();
        const visibleIds = objects
            .filter((activeObject) => activeObject.visible)
            .map((activeObject) => activeObject.userData.id);
        const threshold = Number(similarityThresholdSlider.value);
        const edges = activeSimilarityEdges();
        if (edges.length === 0) return null;
        return {
            nodeIds: relatedNodeIds(
                edges,
                object.userData.id,
                threshold,
                visibleIds,
            ),
            edges: edgesForThreshold(
                edges,
                object.userData.id,
                threshold,
                visibleIds,
                200,
            ),
            dimStrength: Number(similarityDimSlider.value),
        };
    }

    function renderSimilarityHighlights({
        animateFocus = false,
        animateRestore = false,
    } = {}) {
        const objects = activeObjects();
        if (focusActive && focusHighlight) stopFocusOpacityTweens();
        if (animateRestore) stopFocusOpacityTweens();
        clearSimilarityLines();
        clearFocusSimilarityLabels();

        if (focusActive && focusHighlight) {
            objects.forEach((object) => {
                const inFocus = focusHighlight.nodeIds.has(object.userData.id);
                object.userData.focusPickable = inFocus;
                object.visible = true;
                if (animateFocus) {
                    tweenMaterialOpacity(object.material, inFocus ? 1 : 0);
                } else {
                    object.material.opacity = inFocus ? 1 : 0;
                    if (!inFocus) object.visible = false;
                }
            });
            beamsHeaderSprites.forEach((sprite) => {
                sprite.visible = false;
            });
            const objectsById = new Map(
                objects.map((activeObject) => [activeObject.userData.id, activeObject]),
            );
            focusHighlight.edges.forEach((edge) => {
                const source = objectsById.get(edge.sourceId);
                const target = objectsById.get(edge.targetId);
                if (!source || !target) return;
                const connectorPoints = focusConnectorPoints(source, target);
                const geometry = new THREE.BufferGeometry().setFromPoints([
                    connectorPoints[0],
                    connectorPoints[1],
                ]);
                const line = new THREE.Line(
                    geometry,
                    new THREE.LineBasicMaterial({
                        color: new THREE.Color('#ffffff'),
                        transparent: true,
                        opacity: animateFocus ? 0 : 0.92,
                        depthTest: false,
                    }),
                );
                line.renderOrder = -1;
                line.userData = {
                    sourceId: edge.sourceId,
                    targetId: edge.targetId,
                };
                similarityLines.push({
                    line,
                    sourceId: edge.sourceId,
                    targetId: edge.targetId,
                    similarity: edge.similarity,
                    focusConnector: true,
                });
                similarityLineGroup.add(line);
                if (animateFocus) {
                    tweenMaterialOpacity(line.material, 0.92);
                }
                const texture = createFocusSimilarityTexture(edge.similarity);
                const labelMaterial = new THREE.SpriteMaterial({
                    map: texture,
                    transparent: true,
                    depthTest: false,
                    depthWrite: false,
                    opacity: animateFocus ? 0 : 1,
                });
                const labelSprite = new THREE.Sprite(labelMaterial);
                const aspect = texture.image.width / texture.image.height;
                const labelHeight = 7 + Math.max(0, edge.similarity) * 3;
                labelSprite.scale.set(aspect * labelHeight, labelHeight, 1);
                labelSprite.renderOrder = -1;
                focusSimilarityLabels.push({
                    sprite: labelSprite,
                    line,
                });
                focusSimilarityLabelGroup.add(labelSprite);
                if (animateFocus) {
                    tweenMaterialOpacity(labelMaterial, 1);
                }
            });
            updateSimilarityLines();
            updateFocusSimilarityLabels();
            return;
        }

        if (animateRestore) stopFocusOpacityTweens();
        objects.forEach((object) => {
            object.userData.focusPickable = true;
            object.visible = true;
            if (animateRestore) {
                tweenMaterialOpacity(object.material, 1);
            } else {
                object.material.opacity = 1;
            }
        });
        beamsHeaderSprites.forEach((sprite) => {
            sprite.visible = true;
        });

        const contexts = [hoverHighlight, tourHighlight].filter(Boolean);
        const merged = mergeHighlightContexts(contexts);
        if (contexts.length === 0) {
            objects.forEach((object) => {
                object.material.opacity = 1;
            });
            return;
        }
        const dimStrength = Math.max(
            ...contexts.map((context) => context.dimStrength ?? 0),
        );
        const dimOpacity = opacityForDimStrength(dimStrength);
        objects.forEach((object) => {
            object.material.opacity = merged.nodeIds.has(object.userData.id)
                ? 1
                : dimOpacity;
        });
        const objectsById = new Map(
            objects.map((activeObject) => [activeObject.userData.id, activeObject]),
        );
        merged.edges.forEach((edge) => {
            const source = objectsById.get(edge.sourceId);
            const target = objectsById.get(edge.targetId);
            if (!source || !target) return;
            const geometry = new THREE.BufferGeometry().setFromPoints([
                source.position.clone(),
                target.position.clone(),
            ]);
            const line = new THREE.Line(
                geometry,
                new THREE.LineBasicMaterial({
                    color: new THREE.Color(
                        getComputedStyle(document.documentElement)
                            .getPropertyValue('--ui-crosshair')
                            .trim() || '#d8dbe0',
                    ),
                    transparent: true,
                    opacity: 0.78,
                    depthTest: false,
                }),
            );
            line.renderOrder = -1;
            similarityLines.push({
                line,
                sourceId: edge.sourceId,
                targetId: edge.targetId,
            });
            similarityLineGroup.add(line);
        });
        updateSimilarityLines();
    }

    function snapshotCameraForFocus() {
        if (!camera || !controls) return null;
        return {
            position: camera.position.clone(),
            target: controls.target.clone(),
            autoRotate: controls.autoRotate,
            zoomPercentage: Number(zoomPercentageInput?.value),
            fitDistance: navigationSettings.fitDistance,
        };
    }

    function restoreCameraFromFocusSnapshot(
        snapshot,
        { animate = false, duration = FOCUS_TRANSITION_DURATION } = {},
    ) {
        if (!snapshot || !camera || !controls) return;
        stopCameraTweens();
        if (Number.isFinite(snapshot.fitDistance) && snapshot.fitDistance > 0) {
            navigationSettings.fitDistance = snapshot.fitDistance;
        }
        if (!animate) {
            camera.position.copy(snapshot.position);
            controls.target.copy(snapshot.target);
            controls.update();
            syncNavigationZoom();
            return;
        }
        cameraPositionTween = new TWEEN.Tween(camera.position)
            .to({
                x: snapshot.position.x,
                y: snapshot.position.y,
                z: snapshot.position.z,
            }, duration)
            .easing(TWEEN.Easing.Cubic.Out)
            .start();
        targetTween = new TWEEN.Tween(controls.target)
            .to({
                x: snapshot.target.x,
                y: snapshot.target.y,
                z: snapshot.target.z,
            }, duration)
            .easing(TWEEN.Easing.Cubic.Out)
            .onComplete(() => {
                controls.update();
                syncNavigationZoom();
            })
            .start();
    }

    function snapshotFocusPositions() {
        const positions = new Map();
        activeObjects().forEach((object) => {
            positions.set(object.userData.id, {
                x: object.position.x,
                y: object.position.y,
                z: object.position.z,
            });
        });
        return positions;
    }

    function restoreFocusPositions(
        positions,
        { animate = false, duration = FOCUS_TRANSITION_DURATION } = {},
    ) {
        if (!positions) return;
        if (!animate) {
            activeObjects().forEach((object) => {
                const saved = positions.get(object.userData.id);
                if (!saved) return;
                object.position.set(saved.x, saved.y, saved.z);
            });
            return;
        }
        stopViewTweens();
        activeObjects().forEach((object) => {
            const saved = positions.get(object.userData.id);
            if (!saved) return;
            const tween = new TWEEN.Tween(object.position)
                .to(saved, duration)
                .easing(TWEEN.Easing.Cubic.Out)
                .start();
            objectPositionTweens.push(tween);
        });
    }

    function focusScaleForViewport(object) {
        const baseHeight = (object?.userData?.fitHalfHeight ?? meshHalfHeight) * 2;
        const distance = camera && controls
            ? camera.position.distanceTo(controls.target)
            : 280;
        const fov = camera?.fov
            ? camera.fov * (Math.PI / 180)
            : Math.PI / 3;
        const visibleHeight = 2 * distance * Math.tan(fov / 2);
        const targetHeight = visibleHeight * FOCUS_VIEWPORT_FRACTION;
        return Math.min(8, Math.max(2.4, targetHeight / baseHeight));
    }

    function focusCompositionFor(centerObject, neighborIdsOrdered, edges) {
        if (!centerObject) return null;
        const objectsById = new Map(
            activeObjects().map((object) => [object.userData.id, object]),
        );
        const similarities = new Map(
            edges.map((edge) => [
                edge.sourceId === centerObject.userData.id
                    ? edge.targetId
                    : edge.sourceId,
                edge.similarity,
            ]),
        );
        const { center: focusScale, related: relatedScale } = focusScalePolicy(
            centerObject.userData.kind,
            focusScaleForViewport(centerObject),
        );
        const layout = layoutFocusColumn(
            centerObject.position,
            neighborIdsOrdered,
            similarities,
            {
                focusHalfWidth: (centerObject.userData.fitHalfWidth ?? meshHalfWidth) * focusScale,
                focusHalfHeight: (centerObject.userData.fitHalfHeight ?? meshHalfHeight) * focusScale,
                relatedHalfWidth: (centerObject.userData.fitHalfWidth ?? meshHalfWidth)
                    * relatedScale,
                relatedHalfHeight: (centerObject.userData.fitHalfHeight ?? meshHalfHeight)
                    * relatedScale,
                columnGap: FOCUS_COLUMN_GAP,
                rowGap: FOCUS_ROW_GAP,
                distanceSpan: FOCUS_DISTANCE_SPAN,
            },
        );
        const targets = new Map([
            [centerObject.userData.id, {
                position: layout.focusPosition,
                scale: focusScale,
                halfWidth: (centerObject.userData.fitHalfWidth ?? meshHalfWidth) * focusScale,
                halfHeight: (centerObject.userData.fitHalfHeight ?? meshHalfHeight) * focusScale,
            }],
            ...layout.neighbors.map((item) => [item.id, {
                position: item.position,
                scale: relatedScale,
                halfWidth: (centerObject.userData.fitHalfWidth ?? meshHalfWidth)
                    * relatedScale,
                halfHeight: (centerObject.userData.fitHalfHeight ?? meshHalfHeight)
                    * relatedScale,
            }]),
        ]);
        return { layout, targets, objectsById };
    }

    function applyFocusColumnLayout(
        centerObject,
        neighborIdsOrdered,
        edges,
        { animate = true, duration = FOCUS_TRANSITION_DURATION } = {},
    ) {
        const composition = focusCompositionFor(centerObject, neighborIdsOrdered, edges);
        if (!composition) return null;
        stopViewTweens();
        composition.targets.forEach((target, id) => {
            const object = composition.objectsById.get(id);
            if (!object) return;
            const scale = object.userData.baseScale.clone().multiplyScalar(target.scale);
            object.userData.focusBaseScale = scale.clone();
            if (!animate) {
                object.position.set(
                    target.position.x,
                    target.position.y,
                    target.position.z,
                );
                object.scale.copy(scale);
                return;
            }
            const positionTween = new TWEEN.Tween(object.position)
                .to(target.position, duration)
                .easing(TWEEN.Easing.Cubic.Out)
                .start();
            objectPositionTweens.push(positionTween);
            const scaleTween = new TWEEN.Tween(object.scale)
                .to({ x: scale.x, y: scale.y, z: scale.z }, duration)
                .easing(TWEEN.Easing.Cubic.Out)
                .start();
            objectPositionTweens.push(scaleTween);
        });
        const targetIds = new Set(composition.targets.keys());
        activeObjects().forEach((object) => {
            if (targetIds.has(object.userData.id) || !object.userData.baseScale) return;
            delete object.userData.focusBaseScale;
            if (!animate) {
                object.scale.copy(object.userData.baseScale);
                return;
            }
            const baseScale = object.userData.baseScale;
            const scaleTween = new TWEEN.Tween(object.scale)
                .to({ x: baseScale.x, y: baseScale.y, z: baseScale.z }, duration)
                .easing(TWEEN.Easing.Cubic.Out)
                .start();
            objectPositionTweens.push(scaleTween);
        });
        return composition;
    }

    function buildFocusHighlight(centerId) {
        const visibleIds = focusVisibleIds
            ?? activeObjects().map((object) => object.userData.id);
        const threshold = Number(similarityThresholdSlider.value);
        const edges = activeSimilarityEdges();
        const neighborhood = focusNeighborhood(
            edges,
            centerId,
            threshold,
            visibleIds,
            FOCUS_MAX_NEIGHBORS,
        );
        return {
            neighborhood,
            highlight: {
                nodeIds: neighborhood.nodeIds,
                edges: neighborhood.edges,
                dimStrength: 1,
            },
        };
    }

    function activateFocusOnObject(object, { snapshotCamera = true } = {}) {
        if (!object?.userData?.id) return;
        if (document.body.classList.contains('tour-active')) return;

        const enteringFreshFocus = !focusActive;
        unlockOrbitForHover();
        clearHoverVideoPreview();
        clearLabelHoverState();
        if (enteringFreshFocus) {
            if (highlightedMesh?.userData?.baseScale) {
                highlightedMesh.scale.copy(highlightedMesh.userData.baseScale);
            }
            if (hoveredMesh?.userData?.baseScale) {
                hoveredMesh.scale.copy(hoveredMesh.userData.baseScale);
            }
        }

        if (snapshotCamera || !preFocusCamera) {
            preFocusCamera = snapshotCameraForFocus();
            preFocusPositions = snapshotFocusPositions();
            preFocusScales = snapshotFocusScales(activeObjects());
            focusVisibleIds = activeObjects()
                .filter((activeObject) => activeObject.visible)
                .map((activeObject) => activeObject.userData.id);
        }

        const { neighborhood, highlight } = buildFocusHighlight(object.userData.id);
        focusActive = true;
        focusTransitioning = false;
        focusCenterId = object.userData.id;
        focusCenterObject = object;
        hoveredMesh = null;
        focusNeighborIds = [...neighborhood.neighborIdsOrdered];
        focusHighlight = highlight;
        focusPlaybackUnmuted = false;
        document.body.classList.add('focus-active');

        if (highlightedMesh && highlightedMesh !== object) {
            highlightedMesh.scale.copy(highlightedMesh.userData.baseScale);
        }
        highlightedMesh = object;

        const composition = applyFocusColumnLayout(
            object,
            focusNeighborIds,
            neighborhood.edges,
        );
        renderSimilarityHighlights({ animateFocus: true });
        fitFocusComposition(composition, {
            animate: true,
            duration: FOCUS_TRANSITION_DURATION,
        });
        applyControlPolicy(viewState.layout);
        updateCrosshairVisibility();
        updateHoverDetailHud(object);

        const isVideo = object.userData.kind === 'video';
        setFocusUnmuteVisible(isVideo);
        syncFocusUnmuteButton();
        debugLog('Focus entered', {
            id: object.userData.id,
            kind: object.userData.kind,
            scaleX: object.scale.x,
            cameraDistance: camera?.position.distanceTo(controls?.target),
        });
        if (isVideo) {
            startHoverVideoPreview(object, { allowUnmute: true });
        }
    }

    function enterFocus(object) {
        activateFocusOnObject(object, { snapshotCamera: true });
    }

    function transferFocus(object) {
        activateFocusOnObject(object, { snapshotCamera: false });
    }

    function exitFocus({
        restoreCamera = true,
        animate = restoreCamera,
    } = {}) {
        if (
            !focusActive
            && !focusTransitioning
            && !document.body.classList.contains('focus-active')
        ) {
            setFocusUnmuteVisible(false);
            return;
        }
        if (focusTransitioning) return;

        clearHoverVideoPreview();
        setFocusUnmuteVisible(false);
        const cameraSnapshot = preFocusCamera;
        const savedPositions = preFocusPositions;
        const savedScales = preFocusScales;
        debugLog('Focus exiting', {
            id: focusCenterId,
            scaleX: focusCenterObject?.scale?.x,
            cameraDistance: camera?.position.distanceTo(controls?.target),
        });
        focusTransitioning = true;
        stopFocusOpacityTweens();
        stopViewTweens();

        const finishExit = () => {
            stopFocusOpacityTweens();
            restoreFocusPositions(savedPositions);
            restoreFocusScales(activeObjects(), savedScales);
            activeObjects().forEach((object) => {
                if (!savedScales.has(object.userData.id) && object.userData.baseScale) {
                    object.scale.copy(object.userData.baseScale);
                }
                object.visible = true;
                object.userData.focusPickable = true;
                object.material.opacity = 1;
                delete object.userData.focusBaseScale;
            });
            if (restoreCamera) restoreCameraFromFocusSnapshot(cameraSnapshot);
            debugLog('Focus restored', {
                id: focusCenterId,
                scaleX: savedScales.get(focusCenterId)?.x,
                cameraDistance: camera?.position.distanceTo(controls?.target),
            });
            clearSimilarityLines();
            clearFocusSimilarityLabels();
            focusActive = false;
            focusCenterId = null;
            focusNeighborIds = [];
            focusVisibleIds = null;
            focusHighlight = null;
            hoveredMesh = null;
            focusCenterObject = null;
            highlightedMesh = null;
            focusTransitioning = false;
            document.body.classList.remove('focus-active');
            preFocusCamera = null;
            preFocusPositions = new Map();
            preFocusScales = new Map();
            clearLabelHoverState();
            renderSimilarityHighlights();
            applyControlPolicy(viewState.layout);
            updateCrosshairVisibility();
            updateHoverDetailHud(null);
        };

        if (!animate) {
            restoreFocusPositions(savedPositions);
            beamsHeaderSprites.forEach((sprite) => {
                sprite.visible = true;
            });
            finishExit();
            return;
        }

        restoreFocusPositions(savedPositions, {
            animate: true,
            duration: FOCUS_TRANSITION_DURATION,
        });
        activeObjects().forEach((object) => {
            object.visible = true;
            object.userData.focusPickable = true;
            tweenMaterialOpacity(object.material, 1);
            if (object.userData.baseScale) {
                const baseScale = object.userData.baseScale;
                const scaleTween = new TWEEN.Tween(object.scale)
                    .to({ x: baseScale.x, y: baseScale.y, z: baseScale.z }, FOCUS_TRANSITION_DURATION)
                    .easing(TWEEN.Easing.Cubic.Out)
                    .start();
                objectPositionTweens.push(scaleTween);
            }
        });
        if (restoreCamera) {
            restoreCameraFromFocusSnapshot(cameraSnapshot, {
                animate: true,
                duration: FOCUS_TRANSITION_DURATION,
            });
        }
        const completionTween = new TWEEN.Tween({ progress: 0 })
            .to({ progress: 1 }, FOCUS_TRANSITION_DURATION)
            .easing(TWEEN.Easing.Cubic.Out)
            .onComplete(finishExit)
            .start();
        focusOpacityTweens.push(completionTween);
        applyControlPolicy(viewState.layout);
        updateCrosshairVisibility();
        updateHoverDetailHud(null);
    }

    function applyLabelHoverState(object) {
        hoverHighlight = contextForObject(object);
        renderSimilarityHighlights();
    }

    function setTourHighlight(step) {
        const focusIds = new Set(step.focusIds ?? []);
        if (focusIds.size === 0) {
            clearTourHighlight();
            return;
        }
        const visibleIds = new Set(
            activeObjects()
                .filter((object) => object.visible)
                .map((object) => object.userData.id),
        );
        const threshold = Number(
            step.highlight?.threshold
                ?? settingsForView().similarityThreshold,
        );
        const edges = activeSimilarityEdges()
            .filter((edge) => (
                edge.similarity >= threshold
                && focusIds.has(edge.sourceId)
                && focusIds.has(edge.targetId)
                && visibleIds.has(edge.sourceId)
                && visibleIds.has(edge.targetId)
            ))
            .slice(0, 200);
        tourHighlight = {
            nodeIds: [...focusIds].filter((id) => visibleIds.has(id)),
            edges,
            dimStrength: Number(
                step.highlight?.dimStrength
                    ?? settingsForView().similarityDim,
            ),
        };
        renderSimilarityHighlights();
    }

    // --- 3D MESH CREATION ---
    function clearSceneObjects() {
        exitFocus({ restoreCamera: false });
        clearHoverVideoPreview();
        unlockOrbitForHover();
        updateHoverDetailHud(null);
        clearLabelHoverState();
        clearTourHighlight();
        clearBeamsHeaders();
        if (highlightedMesh) {
            highlightedMesh.scale.copy(highlightedMesh.userData.baseScale);
            highlightedMesh = null;
        }
        videoMeshes.forEach(mesh => scene.remove(mesh));
        labelSprites.forEach((sprite) => {
            scene.remove(sprite);
            sprite.material.map?.dispose();
            sprite.material.dispose();
        });
        videoMeshes = [];
        labelSprites = [];
    }

    function createVideoMeshes() {
        const geometry = new THREE.PlaneGeometry(
            meshHalfWidth * 2,
            meshHalfHeight * 2,
        );

        filteredVideos.forEach((video, i) => {
            const material = new THREE.MeshBasicMaterial({ 
                color: 0x555555,
                side: THREE.DoubleSide,
                transparent: true,
                opacity: 1,
                depthTest: true,
                depthWrite: false // Disable depth writing to prevent z-fighting
            });
            const mesh = new THREE.Mesh(geometry, material);
            const thumbnailScale = settingsForView().thumbnailScale;
            mesh.scale.setScalar(thumbnailScale);

            // Keep the legacy 3D coordinate scale until the new vector index is ready.
            const scale = 2.5;
            mesh.position.set(
                video.coordinates[0] * scale, 
                video.coordinates[1] * scale, 
                video.coordinates[2] * scale
            );

            // Set initial render order based on z position
            mesh.renderOrder = -mesh.position.z;

            const textureLoader = new THREE.TextureLoader();
            textureLoader.load(video.thumbnailPath,
                (texture) => {
                    mesh.userData.thumbnailTexture = texture;
                    if (!hoverPreviewAttached || hoverPreviewMesh !== mesh) {
                        mesh.material.map = texture;
                        mesh.material.color.set(0xffffff);
                        mesh.material.needsUpdate = true;
                    }
                },
                undefined,
                (err) => {
                    debugLog(`Failed to load texture: ${video.thumbnailPath}`, err);
                }
            );

            mesh.userData = {
                ...video,
                kind: 'video',
                unitScale: new THREE.Vector3(1, 1, 1),
                baseScale: mesh.scale.clone(),
                fitHalfWidth: meshHalfWidth * thumbnailScale,
                fitHalfHeight: meshHalfHeight * thumbnailScale,
            };
            videoMeshes.push(mesh);
            scene.add(mesh);
        });

        debugLog(`Created ${videoMeshes.length} video meshes.`);
    }

    function createLabelTexture(label, fontSize = labelTextSize) {
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        const padding = 14;
        const deviceScale = 2;
        context.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
        const textWidth = Math.ceil(context.measureText(label.text).width);
        canvas.width = (textWidth + padding * 2) * deviceScale;
        canvas.height = (fontSize + padding * 2) * deviceScale;
        context.scale(deviceScale, deviceScale);
        context.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
        context.fillStyle = 'rgba(18, 18, 18, 0.88)';
        context.fillRect(0, 0, textWidth + padding * 2, fontSize + padding * 2);
        context.fillStyle = getCategoryColor(label.categoryCode);
        context.fillText(label.text, padding, fontSize + padding / 2);
        return new THREE.CanvasTexture(canvas);
    }

    function stopBeamsHeaderTweens() {
        beamsHeaderTweens.forEach((tween) => tween.stop());
        beamsHeaderTweens = [];
    }

    function clearBeamsHeaders() {
        stopBeamsHeaderTweens();
        beamsHeaderSprites.forEach((sprite) => {
            beamsHeaderGroup?.remove(sprite);
            sprite.material.map?.dispose();
            sprite.material.dispose();
        });
        beamsHeaderSprites = [];
    }

    function createFocusSimilarityTexture(similarity) {
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        const fontSize = 18;
        const padding = 8;
        const text = Number(similarity).toFixed(3);
        context.font = `700 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        const width = Math.ceil(context.measureText(text).width) + padding * 2;
        const height = fontSize + padding * 2;
        canvas.width = width * 2;
        canvas.height = height * 2;
        context.scale(2, 2);
        context.fillStyle = 'rgba(8, 9, 12, 0.88)';
        context.fillRect(0, 0, width, height);
        context.fillStyle = '#ffffff';
        context.textBaseline = 'middle';
        context.fillText(text, padding, height / 2);
        return new THREE.CanvasTexture(canvas);
    }

    function createBeamsHeaderTexture(
        header,
        titleFontSize = settingsForView().beamsTitleSize ?? 22,
    ) {
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        const padding = 12;
        const subtitleFontSize = Math.max(9, Math.round(titleFontSize * (13 / 22)));
        const titleFont = `700 ${titleFontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        const subtitleFont = `500 ${subtitleFontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        context.font = titleFont;
        const title = `${header.code} ${header.nameZh}`;
        const subtitle = header.nameEn;
        const width = Math.max(
            context.measureText(title).width,
            (context.font = subtitleFont, context.measureText(subtitle).width),
        );
        canvas.width = Math.ceil((width + padding * 2) * 2);
        canvas.height = (titleFontSize + subtitleFontSize + padding * 2) * 2;
        context.scale(2, 2);
        context.font = titleFont;
        context.fillStyle = 'rgba(231, 233, 237, 0.58)';
        context.fillText(title, padding, padding + titleFontSize);
        context.font = subtitleFont;
        context.fillStyle = 'rgba(157, 163, 173, 0.64)';
        context.fillText(
            subtitle,
            padding,
            padding + titleFontSize + subtitleFontSize + 3,
        );
        return new THREE.CanvasTexture(canvas);
    }

    function renderBeamsHeaders(headers) {
        clearBeamsHeaders();
        if (viewState.layout !== 'beams' || !beamsHeaderGroup) return;
        const titleSize = settingsForView().beamsTitleSize ?? 22;
        headers.forEach((header) => {
            const texture = createBeamsHeaderTexture(header, titleSize);
            const material = new THREE.SpriteMaterial({
                map: texture,
                transparent: true,
                depthTest: false,
                depthWrite: false,
                opacity: 0,
            });
            const sprite = new THREE.Sprite(material);
            const aspect = texture.image.width / texture.image.height;
            const height = titleSize * (18 / 22);
            sprite.scale.set(aspect * height, height, 1);
            sprite.position.set(
                header.position.x,
                header.position.y,
                header.position.z,
            );
            sprite.userData = {
                header,
                kind: 'beams-header',
                fitHalfWidth: (aspect * height) / 2,
                fitHalfHeight: height / 2,
            };
            beamsHeaderSprites.push(sprite);
            beamsHeaderGroup.add(sprite);
        });
    }

    function fadeBeamsHeadersIn({ delay = 0, duration = 360 } = {}) {
        if (beamsHeaderSprites.length === 0) return;
        stopBeamsHeaderTweens();
        beamsHeaderSprites.forEach((sprite) => {
            sprite.material.opacity = 0;
            const tween = new TWEEN.Tween(sprite.material)
                .to({ opacity: 0.72 }, duration)
                .delay(delay)
                .easing(TWEEN.Easing.Quadratic.Out)
                .start();
            beamsHeaderTweens.push(tween);
        });
    }

    function labelSpriteHeight(fontSize = labelTextSize) {
        return defaultLabelSpriteHeight * (fontSize / defaultLabelFontSize);
    }

    function createLabelSprites() {
        filteredLabels.forEach((label) => {
            const texture = createLabelTexture(label);
            const material = new THREE.SpriteMaterial({
                map: texture,
                transparent: true,
                depthTest: false,
                depthWrite: false,
            });
            const sprite = new THREE.Sprite(material);
            const aspect = texture.image.width / texture.image.height;
            const height = labelSpriteHeight();
            sprite.scale.set(aspect * height, height, 1);
            sprite.position.set(
                label.coordinates[0] * 2.5,
                label.coordinates[1] * 2.5,
                label.coordinates[2] * 2.5,
            );
            sprite.userData = {
                ...label,
                kind: 'label',
                aspect,
                baseScale: sprite.scale.clone(),
                fitHalfWidth: (aspect * height) / 2,
                fitHalfHeight: height / 2,
            };
            labelSprites.push(sprite);
            scene.add(sprite);
        });
        debugLog(`Created ${labelSprites.length} label sprites.`);
    }

    function applyThumbnailGeometry(scale) {
        videoMeshes.forEach((mesh) => {
            const unitScale = mesh.userData.unitScale ?? new THREE.Vector3(1, 1, 1);
            mesh.userData.baseScale = unitScale.clone().multiplyScalar(scale);
            mesh.userData.thumbnailScale = scale;
            mesh.userData.fitHalfWidth = meshHalfWidth * scale;
            mesh.userData.fitHalfHeight = meshHalfHeight * scale;
            mesh.scale.copy(mesh.userData.baseScale);
        });
    }

    function applyThumbnailScale(value, { relayout = true } = {}) {
        if (viewState.representation === 'label') return;
        const scale = updateActiveViewSetting('thumbnailScale', value);
        applyThumbnailGeometry(scale);
        if (relayout) {
            transformView(viewState.layout, { animate: false, fitAnimate: false });
        }
    }

    function resizeLabelSpritesToSize(nextSize) {
        labelTextSize = nextSize;
        labelSprites.forEach((sprite) => {
            const previousTexture = sprite.material.map;
            const texture = createLabelTexture(sprite.userData);
            const aspect = texture.image.width / texture.image.height;
            const height = labelSpriteHeight();
            sprite.material.map = texture;
            sprite.material.needsUpdate = true;
            previousTexture?.dispose();
            sprite.scale.set(aspect * height, height, 1);
            sprite.userData.aspect = aspect;
            sprite.userData.baseScale = sprite.scale.clone();
            sprite.userData.fitHalfWidth = (aspect * height) / 2;
            sprite.userData.fitHalfHeight = height / 2;
        });
    }

    function applyScreenRelativeObjectScales(
        distance = camera && controls
            ? camera.position.distanceTo(controls.target)
            : 0,
    ) {
        if (
            focusActive
            || focusTransitioning
            || !Number.isFinite(distance)
            || distance <= 0
            || !camera
        ) return;
        const viewportHeight = window.innerHeight;
        const fov = camera.fov * (Math.PI / 180);
        const settings = settingsForView();
        const thumbnailHeight = worldHeightForScreenPixels(
            thumbnailBaseScreenPixels * settings.thumbnailScale,
            distance,
            fov,
            viewportHeight,
        );
        if (thumbnailHeight > 0) {
            const thumbnailScale = thumbnailHeight / (meshHalfHeight * 2);
            videoMeshes.forEach((mesh) => {
                const unitScale = mesh.userData.unitScale ?? new THREE.Vector3(1, 1, 1);
                mesh.userData.baseScale = unitScale.clone().multiplyScalar(thumbnailScale);
                mesh.userData.thumbnailScale = settings.thumbnailScale;
                mesh.userData.fitHalfWidth = meshHalfWidth * thumbnailScale;
                mesh.userData.fitHalfHeight = meshHalfHeight * thumbnailScale;
                mesh.scale.copy(mesh.userData.baseScale);
            });
        }
        const labelHeight = worldHeightForScreenPixels(
            labelTextSize,
            distance,
            fov,
            viewportHeight,
        );
        if (labelHeight <= 0) return;
        labelSprites.forEach((sprite) => {
            const aspect = sprite.userData.aspect
                ?? (sprite.userData.fitHalfWidth / sprite.userData.fitHalfHeight);
            sprite.userData.baseScale = new THREE.Vector3(
                aspect * labelHeight,
                labelHeight,
                1,
            );
            sprite.userData.fitHalfWidth = (aspect * labelHeight) / 2;
            sprite.userData.fitHalfHeight = labelHeight / 2;
            sprite.scale.copy(sprite.userData.baseScale);
        });
    }

    function updateLabelTextSize(value, { relayout = true } = {}) {
        const nextSize = updateActiveViewSetting('labelSize', value);
        labelTextSize = nextSize;
        if (labelSizeSlider) labelSizeSlider.value = String(nextSize);
        if (labelSizeValue) labelSizeValue.textContent = `${nextSize}px`;
        if (viewState.representation !== 'label') return;

        clearLabelHoverState();
        if (highlightedMesh) {
            highlightedMesh.scale.copy(highlightedMesh.userData.baseScale);
            highlightedMesh = null;
        }

        resizeLabelSpritesToSize(nextSize);
        if (relayout) {
            transformView(viewState.layout, { animate: false, fitAnimate: false });
        }
    }

    function renderActiveNodes() {
        clearSceneObjects();
        if (viewState.representation === 'label') {
            createLabelSprites();
        } else {
            createVideoMeshes();
        }
        sortActiveObjects();
    }

    function activeObjects() {
        return viewState.representation === 'label' ? labelSprites : videoMeshes;
    }

    function sortActiveObjects() {
        const cameraPosition = camera.position.clone();
        const objects = activeObjects();
        objects.sort((a, b) => {
            const distanceA = a.position.distanceTo(cameraPosition);
            const distanceB = b.position.distanceTo(cameraPosition);
            return distanceB - distanceA;
        }).forEach((object, index) => {
            object.renderOrder = index;
        });
    }

    // --- EVENT LISTENERS ---
    function setupEventListeners() {
        setupDebugInteractionLogging();
        setupPanelToggle(
            viewControls,
            viewControlsContent,
            viewControlsToggle,
            'topbar',
            VIEW_CONTROLS_MINIMIZED_STORAGE_KEY,
            false,
        );
        setupPanelToggle(
            filterControls,
            filterControlsContent,
            filterPanelToggle,
            'sidebar',
            EXPLORE_MINIMIZED_STORAGE_KEY,
        );
        setupPanelToggle(
            navigationControls,
            navigationControlsContent,
            navigationPanelToggle,
            'navigation controls',
            NAV_MINIMIZED_STORAGE_KEY,
        );
        replayTourButton?.addEventListener('click', startGuidedTour);

        // View controls
        document.querySelectorAll('input[name="representation"]').forEach((radio) => {
            radio.addEventListener('change', (event) => {
                setRepresentation(event.target.value);
            });
        });
        document.querySelectorAll('input[name="visualization"]').forEach(radio => {
            radio.addEventListener('change', (e) => {
                exitFocus({ restoreCamera: false });
                transformView(e.target.value);
            });
        });
        thumbnailScaleSlider?.addEventListener('input', (event) => {
            exitFocus({ restoreCamera: false });
            applyThumbnailScale(event.target.value);
        });
        labelSizeSlider.addEventListener('input', (event) => {
            updateLabelTextSize(event.target.value);
        });
        gridGapSlider.addEventListener('input', (event) => {
            updateActiveViewSetting('gridGap', event.target.value);
            if (viewState.layout === '2d-grid') {
                transformView(viewState.layout, { animate: false, fitAnimate: false });
            }
        });
        gridColumnsInput.addEventListener('change', (event) => {
            const requested = Number(event.target.value);
            if (!Number.isFinite(requested)) {
                syncGridColumnsControl();
                return;
            }
            const value = normalizeViewSetting('gridColumns', requested);
            updateActiveViewSetting('gridColumns', value);
            if (viewState.layout === '2d-grid') {
                transformView(viewState.layout, { animate: false, fitAnimate: false });
            }
        });
        scatterScaleSlider.addEventListener('input', (event) => {
            updateActiveViewSetting('scatterScale', event.target.value);
            if (viewState.layout === '2d-scatter') {
                transformView(viewState.layout, { animate: false, fitAnimate: false });
            }
        });
        similarityThresholdSlider.addEventListener('input', (event) => {
            updateActiveViewSetting('similarityThreshold', event.target.value);
            if (focusActive && focusCenterId) {
                const center = activeObjects().find(
                    (object) => object.userData.id === focusCenterId,
                );
                if (center) {
                    activateFocusOnObject(center, { snapshotCamera: false });
                    return;
                }
            }
            if (highlightedMesh) {
                applyLabelHoverState(highlightedMesh);
            } else {
                renderSimilarityHighlights();
            }
        });
        similarityDimSlider.addEventListener('input', (event) => {
            updateActiveViewSetting('similarityDim', event.target.value);
            if (highlightedMesh && !focusActive) {
                applyLabelHoverState(highlightedMesh);
            } else if (!focusActive) {
                renderSimilarityHighlights();
            }
        });

        // Orbit toggle
        autoRotateToggle.addEventListener('change', (e) => {
            if (focusControlsLocked(focusActive) || hoverOrbitLockActive) {
                if (!e.target.checked) {
                    hoverOrbitWasEnabled = false;
                }
                e.target.checked = false;
                controls.autoRotate = false;
                return;
            }
            controls.autoRotate = viewState.layout === '3d' && e.target.checked;
        });
        fitViewButton.addEventListener('click', () => {
            if (focusControlsLocked(focusActive)) return;
            fitView();
        });
        navigationFitButton.addEventListener('click', () => {
            if (focusControlsLocked(focusActive)) return;
            fitView();
        });
        zoomOutButton.addEventListener('click', () => {
            if (focusControlsLocked(focusActive)) return;
            setZoomPercentage(Number(zoomPercentageInput.value) - navigationSettings.zoomStep);
        });
        zoomInButton.addEventListener('click', () => {
            if (focusControlsLocked(focusActive)) return;
            setZoomPercentage(Number(zoomPercentageInput.value) + navigationSettings.zoomStep);
        });
        zoomPercentageInput.addEventListener('change', (event) => {
            if (focusControlsLocked(focusActive)) return;
            setZoomPercentage(event.target.value);
        });
        panStepInput.addEventListener('change', (event) => {
            const value = Number(event.target.value);
            if (Number.isFinite(value) && value >= 0) {
                navigationSettings.panStep = value;
                panStepInput.value = String(value);
            }
        });
        Object.entries(panButtons).forEach(([direction, button]) => {
            button.addEventListener('click', () => {
                if (focusControlsLocked(focusActive)) return;
                panCamera(direction);
                pulsePanButton(direction);
            });
        });
        controls.addEventListener('change', syncNavigationZoom);

        // Filter changes
        categoryFilter.addEventListener('change', () => handleFilterChange('category', categoryFilter));
        labelFilter.addEventListener('change', () => handleFilterChange('label', labelFilter));
        sourceFilter.addEventListener('change', () => handleFilterChange('source', sourceFilter));
        pipelineFilter?.addEventListener('change', () => handleFilterChange('pipeline', pipelineFilter));

        // Clear filters
        document.getElementById('clear-filters').addEventListener('click', clearFilters);

        // Mouse interaction
        window.addEventListener('mousemove', onMouseMove);
        window.addEventListener('pointerdown', onPointerDown);
        window.addEventListener('pointermove', onPointerMove);
        window.addEventListener('pointerup', onPointerUp);
        window.addEventListener('pointercancel', clearPointerGesture);
        document.addEventListener('keydown', handlePanKeyboard);
        document.addEventListener('keyup', handlePanKeyboardUp);
        window.addEventListener('blur', () => {
            Object.keys(panButtons).forEach(clearPanButtonFeedback);
        });
        
        // Window resize
        window.addEventListener('resize', onWindowResize);

        document.addEventListener('keydown', (e) => {
            if (
                e.key === 'Escape'
                && canExitFocusWithEscape({
                    focusActive,
                    tourActive: document.body.classList.contains('tour-active'),
                })
            ) {
                exitFocus({ restoreCamera: true });
            }
        });

        if (crosshairToggle) {
            crosshairToggle.addEventListener('change', (event) => {
                setCrosshairEnabled(event.target.checked);
            });
        }
        focusUnmuteButton?.addEventListener('click', () => {
            if (!focusActive || focusCenterObject?.userData?.kind !== 'video') return;
            focusPlaybackUnmuted = !focusPlaybackUnmuted;
            if (focusPlaybackUnmuted && (
                !hoverPreviewVideo
                || hoverPreviewMesh !== focusCenterObject
            )) {
                startHoverVideoPreview(focusCenterObject, { allowUnmute: true });
            } else if (hoverPreviewVideo) {
                hoverPreviewVideo.muted = !focusPlaybackUnmuted;
                if (focusPlaybackUnmuted) {
                    hoverPreviewVideo.play().catch(() => {
                        focusPlaybackUnmuted = false;
                        hoverPreviewVideo.muted = true;
                        syncFocusUnmuteButton();
                    });
                }
            }
            syncFocusUnmuteButton();
        });
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'hidden') {
                clearHoverVideoPreview();
            } else if (focusActive && highlightedMesh?.userData?.kind === 'video') {
                startHoverVideoPreview(highlightedMesh, { allowUnmute: true });
            } else if (highlightedMesh && !focusActive) {
                startHoverVideoPreview(highlightedMesh);
            }
        });
        if (beamsInterGapSlider) {
            beamsInterGapSlider.addEventListener('input', (event) => {
                updateActiveViewSetting('beamsInterGridGap', event.target.value);
                if (viewState.layout === 'beams') {
                    transformView(viewState.layout, { animate: false, fitAnimate: false });
                }
            });
        }
        if (beamsWithinGapSlider) {
            beamsWithinGapSlider.addEventListener('input', (event) => {
                updateActiveViewSetting('beamsWithinGridGap', event.target.value);
                if (viewState.layout === 'beams') {
                    transformView(viewState.layout, { animate: false, fitAnimate: false });
                }
            });
        }
        if (beamsTitleSizeSlider) {
            beamsTitleSizeSlider.addEventListener('input', (event) => {
                updateActiveViewSetting('beamsTitleSize', event.target.value);
                if (viewState.layout === 'beams') {
                    transformView(viewState.layout, { animate: false, fitAnimate: false });
                }
            });
        }
    }

    function handleFilterChange(filterKey, selectEl) {
        activeFilters[filterKey] = Array.from(selectEl.selectedOptions).map(opt => opt.value);
        
        // If the category changed, we must update the label filter
        if (filterKey === 'category') {
            updateLabelFilter();
        }

        applyFilters();
    }
    
    function setRepresentation(representation) {
        exitFocus({ restoreCamera: false });
        let nextLayout = viewState.layout;
        if (representation !== 'label' && viewState.layout === 'beams') {
            nextLayout = '2d-grid';
        }
        viewState = createViewState({
            ...viewState,
            representation,
            layout: nextLayout,
        });
        syncActiveViewSettings();
        selectRadio('representation', representation);
        selectRadio('visualization', nextLayout);
        if (representation === 'label') {
            activeFilters.label = [];
            activeFilters.source = [];
            activeFilters.pipeline = [];
            labelFilter.querySelectorAll('option').forEach((option) => {
                option.selected = false;
            });
            sourceFilter.querySelectorAll('option').forEach((option) => {
                option.selected = false;
            });
            pipelineFilter?.querySelectorAll('option').forEach((option) => {
                option.selected = false;
            });
        }
        syncGridColumnsControl();
        syncSimilarityControlsForRepresentation();
        updateFilterVisibility();
        applyFilters();
    }

    function applyFilters() {
        exitFocus({ restoreCamera: false });
        stopViewTweens();
        filteredLabels = filterVisualizationNodes(labels, {
            category: activeFilters.category,
        });
        if (viewState.representation === 'label') {
            filteredVideos = [...videos];
        } else {
            filteredVideos = filterVisualizationNodes(videos, activeFilters);
        }

        debugLog('Filters applied', {
            visibleVideos: filteredVideos.length,
            visibleLabels: filteredLabels.length,
        });
        updateVideoCount();
        renderActiveNodes();
        if (viewState.layout === '3d') {
            fitView({ animate: false });
        } else {
            transformView(viewState.layout);
        }
    }


    // --- INTERACTION ---
    function onMouseMove(event) {
        mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
        mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;
        if (crosshairHorizontal && crosshairVertical) {
            crosshairHorizontal.style.transform = `translate3d(0, ${event.clientY}px, 0)`;
            crosshairVertical.style.transform = `translate3d(${event.clientX}px, 0, 0)`;
        }
    }

    function onPointerDown(event) {
        const chromeTarget = event.target?.closest?.(
            '#view-controls, #filter-controls, #navigation-controls, #hover-detail',
        );
        if (
            event.button !== 0
            || (
                event.target !== renderer.domElement
                && (!focusActive || chromeTarget)
            )
            || document.body.classList.contains('tour-active')
            || focusTransitioning
        ) {
            return;
        }
        pointerGesture.pointerId = event.pointerId;
        pointerGesture.start = { x: event.clientX, y: event.clientY };
        pointerGesture.current = { x: event.clientX, y: event.clientY };
    }

    function onPointerMove(event) {
        onMouseMove(event);
        if (event.pointerId !== pointerGesture.pointerId) return;
        pointerGesture.current = { x: event.clientX, y: event.clientY };
    }

    function clearPointerGesture() {
        pointerGesture.pointerId = null;
        pointerGesture.start = null;
        pointerGesture.current = null;
    }

    function objectAtPointer(event) {
        mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
        mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;
        raycaster.setFromCamera(mouse, camera);
        const candidates = activeObjects().filter((object) => (
            object.visible && object.userData.focusPickable !== false
        ));
        return raycaster.intersectObjects(candidates)[0]?.object ?? null;
    }

    function onPointerUp(event) {
        if (event.pointerId !== pointerGesture.pointerId) return;
        const start = pointerGesture.start;
        const current = pointerGesture.current ?? {
            x: event.clientX,
            y: event.clientY,
        };
        const isTap = !isPointerDrag(start, current);
        const targetIsCanvas = event.target === renderer.domElement;
        const chromeTarget = event.target?.closest?.(
            '#view-controls, #filter-controls, #navigation-controls, #hover-detail',
        );
        const tourActive = document.body.classList.contains('tour-active');
        const welcomeOpen = preloader.style.display !== 'none';
        clearPointerGesture();
        if (!isTap || tourActive || welcomeOpen || chromeTarget) return;
        if (!targetIsCanvas && focusActive) {
            exitFocus({ restoreCamera: true });
            return;
        }
        if (!targetIsCanvas) return;

        const object = objectAtPointer(event);
        const action = focusTapAction({
            focusActive,
            hitId: object?.userData?.id ?? null,
            focusCenterId,
            focusNeighborIds,
        });
        if (action === 'enter' && object) {
            enterFocus(object);
            return;
        }
        if (action === 'transfer' && object) {
            transferFocus(object);
            return;
        }
        if (action === 'exit') {
            exitFocus({ restoreCamera: true });
        }
    }

    function setHighlightedMesh(nextMesh) {
        if (focusActive) {
            setFocusedHoveredMesh(nextMesh);
            return;
        }
        if (nextMesh === highlightedMesh) return;
        if (highlightedMesh) {
            highlightedMesh.scale.copy(highlightedMesh.userData.baseScale);
        }
        clearLabelHoverState();
        clearHoverVideoPreview();
        highlightedMesh = nextMesh;
        if (highlightedMesh) {
            highlightedMesh.scale.copy(highlightedMesh.userData.baseScale).multiplyScalar(1.2);
            applyLabelHoverState(highlightedMesh);
            lockOrbitForHover();
            startHoverVideoPreview(highlightedMesh);
        } else {
            unlockOrbitForHover();
        }
        updateHoverDetailHud(highlightedMesh);
    }

    function setFocusedHoveredMesh(nextMesh) {
        if (
            nextMesh
            && nextMesh.userData.id !== focusCenterId
            && !focusNeighborIds.includes(nextMesh.userData.id)
        ) {
            nextMesh = null;
        }
        if (nextMesh?.userData.id === focusCenterId) nextMesh = null;
        if (nextMesh === hoveredMesh) return;
        if (hoveredMesh) {
            hoveredMesh.scale.copy(
                hoveredMesh.userData.focusBaseScale ?? hoveredMesh.userData.baseScale,
            );
        }
        clearHoverVideoPreview();
        hoveredMesh = nextMesh;
        if (hoveredMesh) {
            hoveredMesh.scale.copy(
                hoveredMesh.userData.focusBaseScale ?? hoveredMesh.userData.baseScale,
            ).multiplyScalar(1.12);
            if (focusUnmuteButton) focusUnmuteButton.hidden = true;
            updateHoverDetailHud(hoveredMesh);
            startHoverVideoPreview(hoveredMesh);
            return;
        }
        setFocusUnmuteVisible(focusCenterObject?.userData.kind === 'video');
        syncFocusUnmuteButton();
        updateHoverDetailHud(focusCenterObject);
        if (focusCenterObject?.userData.kind === 'video') {
            startHoverVideoPreview(focusCenterObject, { allowUnmute: true });
        }
    }

    function checkIntersections() {
        if (
            focusTransitioning
            || document.body.classList.contains('tour-active')
            || hoverDetail?.matches(':hover')
        ) return;
        raycaster.setFromCamera(mouse, camera);
        const intersects = raycaster.intersectObjects(
            activeObjects().filter((object) => (
                object.visible && object.userData.focusPickable !== false
            )),
        );
        const nextMesh = intersects.length > 0 ? intersects[0].object : null;
        setHighlightedMesh(nextMesh);
    }
    
    // --- VIEW TRANSFORMATIONS ---
    function layoutOptionsFor(layout, settings = settingsForView(
        viewState.representation,
        layout,
    )) {
        const options = {
            representation: viewState.representation,
            scale: layout === '2d-scatter'
                ? settings.scatterScale
                : 2.5,
            horizontalSpacing: 40,
            verticalSpacing: 80,
        };
        if (layout === '2d-grid') {
            options.columns = settings.gridColumns;
            options.horizontalSpacing = settings.gridGap;
            options.verticalSpacing = settings.gridGap;
            options.itemSizes = new Map(
                activeObjects().map((object) => [
                    object.userData.id,
                    {
                        width: object.userData.fitHalfWidth * 2,
                        height: object.userData.fitHalfHeight * 2,
                    },
                ]),
            );
        }
        if (layout === 'beams') {
            options.columns = 3;
            options.horizontalSpacing = settings.beamsWithinGridGap;
            options.verticalSpacing = settings.beamsWithinGridGap;
            options.interGridGap = settings.beamsInterGridGap;
            options.headerHeight = settings.beamsTitleSize * 2;
            options.taxonomy = beamsTaxonomy;
            options.itemSizes = new Map(
                activeObjects().map((object) => [
                    object.userData.id,
                    {
                        width: object.userData.fitHalfWidth * 2,
                        height: object.userData.fitHalfHeight * 2,
                    },
                ]),
            );
        }
        return options;
    }

    function stopCameraTweens() {
        cameraPositionTween?.stop();
        targetTween?.stop();
        cameraPositionTween = null;
        targetTween = null;
    }

    function stopViewTweens() {
        objectPositionTweens.forEach((tween) => tween.stop());
        objectPositionTweens = [];
        stopCameraTweens();
    }

    function transformView(
        type,
        { animate = true, fitAnimate = animate, duration = 1500 } = {},
    ) {
        const currentLayout = viewState.layout;
        const targetView = createViewState({ ...viewState, layout: type });
        const targetSettings = settingsForView(
            targetView.representation,
            targetView.layout,
        );
        if (targetView.representation === 'label') {
            resizeLabelSpritesToSize(targetSettings.labelSize);
        } else {
            applyThumbnailGeometry(targetSettings.thumbnailScale);
        }
        const nodes = viewState.representation === 'label' ? filteredLabels : filteredVideos;
        const objects = activeObjects();
        const objectsById = new Map(objects.map((object) => [object.userData.id, object]));
        let transition;
        try {
            transition = planViewTransition(
                viewState,
                targetView.layout,
                nodes,
                layoutOptionsFor(targetView.layout, targetSettings),
            );
        } catch (error) {
            debugLog('Unable to apply view transition', {
                layout: type,
                message: error.message,
            });
            const currentRadio = document.querySelector(
                `input[name="visualization"][value="${currentLayout}"]`,
            );
            if (currentRadio) currentRadio.checked = true;
            return false;
        }

        viewState = transition.viewState;
        syncActiveViewSettings();
        selectRadio('visualization', viewState.layout);
        applyControlPolicy(viewState.layout);
        syncSimilarityControlsForRepresentation();
        updateFilterVisibility();
        debugLog(`Transforming to ${viewState.layout} view`);
        const positions = transition.positions;
        renderBeamsHeaders(transition.headers ?? []);
        const positionsById = new Map(positions.map((item) => [item.id, item.position]));

        stopViewTweens();
        objects.forEach((object) => {
            const target = positionsById.get(object.userData.id);
            if (!target) return;
            if (!animate) {
                object.position.set(target.x, target.y, target.z);
                return;
            }
            const tween = new TWEEN.Tween(object.position)
                .to(target, duration)
                .easing(TWEEN.Easing.Quadratic.Out)
                .start();
            objectPositionTweens.push(tween);
        });

        const fitPositions = positions.map((item) => {
                const object = objectsById.get(item.id);
                return {
                    ...item.position,
                    halfWidth: object?.userData.fitHalfWidth,
                    halfHeight: object?.userData.fitHalfHeight,
                };
            });
        const fitSucceeded = fitCameraToPositions(
            fitPositions.concat(
                (transition.headers ?? []).map((header) => ({
                    ...header.position,
                    halfWidth: header.width / 2,
                    halfHeight: header.height / 2,
                })),
            ),
            { animate: fitAnimate, duration },
        );
        if (fitSucceeded) {
            applyScreenRelativeObjectScales(navigationSettings.fitDistance);
            if (viewState.layout === 'beams') {
                fadeBeamsHeadersIn({
                    delay: animate ? duration : 0,
                });
            }
        }
        return true;
    }

    function applyControlPolicy(layout) {
        if (!controls) return;
        const tourLocked = document.body.classList.contains('tour-active');
        const locked = tourLocked
            || focusControlsLocked(focusActive)
            || focusTransitioning;
        const policy = getControlPolicy(
            layout,
            locked ? false : autoRotateToggle.checked,
            { focusLocked: locked },
        );
        orbitControlGroup.hidden = !policy.showOrbit;
        fitViewButton.hidden = !policy.showFit;
        controls.enableRotate = policy.enableRotate;
        controls.enablePan = policy.enablePan;
        controls.enableZoom = policy.enableZoom;
        controls.screenSpacePanning = policy.screenSpacePanning;
        controls.autoRotate = policy.autoRotate && !locked;
        controls.mouseButtons.LEFT = policy.primaryMouseAction === 'pan'
            ? THREE.MOUSE.PAN
            : THREE.MOUSE.ROTATE;
        controls.mouseButtons.MIDDLE = THREE.MOUSE.DOLLY;
        controls.mouseButtons.RIGHT = THREE.MOUSE.PAN;
        controls.touches.ONE = policy.primaryMouseAction === 'pan'
            ? THREE.TOUCH.PAN
            : THREE.TOUCH.ROTATE;
    }

    function expandedBoundsForPositions(positions) {
        const points = positions.flatMap((position) => ([
            {
                x: position.x - (position.halfWidth ?? meshHalfWidth),
                y: position.y - (position.halfHeight ?? meshHalfHeight),
                z: position.z,
            },
            {
                x: position.x + (position.halfWidth ?? meshHalfWidth),
                y: position.y + (position.halfHeight ?? meshHalfHeight),
                z: position.z,
            },
        ]));
        return calculateRobustBounds(points);
    }

    function syncNavigationZoom() {
        if (!navigationSettings.fitDistance || !camera || !controls) return;
        const distance = camera.position.distanceTo(controls.target);
        const percentage = zoomPercentageForDistance(
            navigationSettings.fitDistance,
            distance,
        );
        const min = Number(zoomPercentageInput.min);
        const max = Number(zoomPercentageInput.max);
        const displayed = Math.min(max, Math.max(min, percentage));
        zoomPercentageInput.value = String(Math.round(displayed));
    }

    function setZoomPercentage(value) {
        const requested = Number(value);
        if (!Number.isFinite(requested) || !navigationSettings.fitDistance) return;
        const minPercentage = Number(zoomPercentageInput.min);
        const maxPercentage = Number(zoomPercentageInput.max);
        const percentage = Math.min(
            maxPercentage,
            Math.max(minPercentage, requested),
        );
        const direction = camera.position.clone().sub(controls.target);
        if (direction.lengthSq() === 0) direction.set(0, 0, 1);
        direction.normalize();
        const distance = cameraDistanceForZoom(
            navigationSettings.fitDistance,
            percentage,
            controls.minDistance,
            controls.maxDistance,
        );
        stopCameraTweens();
        camera.position.copy(controls.target).add(direction.multiplyScalar(distance));
        controls.update();
        zoomPercentageInput.value = String(Math.round(percentage));
    }

    function isTextEntryTarget(target) {
        const tagName = target?.tagName?.toUpperCase?.();
        return Boolean(
            target?.isContentEditable
            || ['INPUT', 'TEXTAREA', 'SELECT'].includes(tagName),
        );
    }

    function pulsePanButton(direction) {
        const button = panButtons[direction];
        if (!button) return;
        const existingTimer = panButtonFeedbackTimers.get(direction);
        if (existingTimer) window.clearTimeout(existingTimer);
        button.classList.add('pan-button-pressed');
        const timer = window.setTimeout(() => {
            button.classList.remove('pan-button-pressed');
            panButtonFeedbackTimers.delete(direction);
        }, 160);
        panButtonFeedbackTimers.set(direction, timer);
    }

    function clearPanButtonFeedback(direction) {
        const button = panButtons[direction];
        if (!button) return;
        const existingTimer = panButtonFeedbackTimers.get(direction);
        if (existingTimer) window.clearTimeout(existingTimer);
        panButtonFeedbackTimers.delete(direction);
        button.classList.remove('pan-button-pressed');
    }

    function handlePanKeyboard(event) {
        if (
            event.defaultPrevented
            || event.altKey
            || event.ctrlKey
            || event.metaKey
            || event.shiftKey
            || isTextEntryTarget(event.target)
            || focusControlsLocked(focusActive)
            || document.body.classList.contains('tour-active')
        ) {
            return;
        }
        const direction = panDirectionForKey(event.key);
        if (!direction) return;
        event.preventDefault();
        panCamera(direction);
        pulsePanButton(direction);
    }

    function handlePanKeyboardUp(event) {
        const direction = panDirectionForKey(event.key);
        if (direction) clearPanButtonFeedback(direction);
    }

    function panCamera(direction) {
        const step = Number(panStepInput.value);
        if (!Number.isFinite(step) || step < 0) return;
        stopCameraTweens();
        camera.updateMatrixWorld();
        const right = new THREE.Vector3()
            .setFromMatrixColumn(camera.matrixWorld, 0)
            .normalize();
        const up = new THREE.Vector3()
            .setFromMatrixColumn(camera.matrixWorld, 1)
            .normalize();
        const delta = panDeltaForDirection(
            direction,
            step,
            right,
            up,
        );
        const offset = new THREE.Vector3(delta.x, delta.y, delta.z);
        const targetCameraPosition = camera.position.clone().add(offset);
        const targetControlsTarget = controls.target.clone().add(offset);
        cameraPositionTween = new TWEEN.Tween(camera.position)
            .to(targetCameraPosition, navigationSettings.panDuration)
            .easing(TWEEN.Easing.Cubic.Out)
            .start();
        targetTween = new TWEEN.Tween(controls.target)
            .to(targetControlsTarget, navigationSettings.panDuration)
            .easing(TWEEN.Easing.Cubic.Out)
            .start();
    }

    function focusHudVerticalInsetWorld(distance) {
        const gradient = document.querySelector('.hover-detail-gradient');
        const viewportHeight = window.innerHeight;
        if (!gradient || !Number.isFinite(viewportHeight) || viewportHeight <= 0) {
            return 0;
        }
        const hudHeight = gradient.getBoundingClientRect().height;
        if (!Number.isFinite(hudHeight) || hudHeight <= 0) return 0;
        const fov = camera?.fov
            ? camera.fov * (Math.PI / 180)
            : Math.PI / 3;
        const visibleHeight = 2 * distance * Math.tan(fov / 2);
        return visibleHeight * Math.min(0.5, hudHeight / viewportHeight) / 2;
    }

    function fitCameraToPositions(
        positions,
        {
            animate = true,
            duration = 500,
            preserveZoom = false,
            targetCenter = null,
            avoidHud = false,
        } = {},
    ) {
        if (!camera || !controls || positions.length === 0) return false;
        const bounds = expandedBoundsForPositions(positions);
        if (!bounds) return false;
        const previousZoom = preserveZoom && navigationSettings.fitDistance
            ? zoomPercentageForDistance(
                navigationSettings.fitDistance,
                camera.position.distanceTo(controls.target),
            )
            : null;

        const fov = camera.fov * (Math.PI / 180);
        const distance = computeFitDistance(bounds, fov, camera.aspect, 1.15);
        const center = targetCenter
            ? new THREE.Vector3(
                Number.isFinite(targetCenter.x) ? targetCenter.x : bounds.center.x,
                Number.isFinite(targetCenter.y) ? targetCenter.y : bounds.center.y,
                Number.isFinite(targetCenter.z) ? targetCenter.z : bounds.center.z,
            )
            : new THREE.Vector3(
                bounds.center.x,
                bounds.center.y,
                bounds.center.z,
            );
        if (avoidHud) {
            center.y -= focusHudVerticalInsetWorld(distance);
        }
        const targetPosition = {
            x: center.x,
            y: center.y,
            z: center.z + distance,
        };
        const cameraLimits = fitCameraLimits(distance);
        controls.maxDistance = Math.max(controls.maxDistance, cameraLimits.maxDistance);
        camera.far = Math.max(camera.far, cameraLimits.far);
        camera.updateProjectionMatrix();
        navigationSettings.fitDistance = distance;
        zoomPercentageInput.value = '100';
        stopCameraTweens();

        if (animate) {
            cameraPositionTween = new TWEEN.Tween(camera.position)
                .to(targetPosition, duration)
                .easing(TWEEN.Easing.Quadratic.Out)
                .start();
            targetTween = new TWEEN.Tween(controls.target)
                .to({ x: center.x, y: center.y, z: center.z }, duration)
                .easing(TWEEN.Easing.Quadratic.Out)
                .start();
        } else {
            camera.position.set(targetPosition.x, targetPosition.y, targetPosition.z);
            controls.target.set(center.x, center.y, center.z);
            controls.update();
        }
        if (previousZoom !== null) setZoomPercentage(previousZoom);
        return true;
    }

    function fitView(options = {}) {
        const { snapObjects = true, ...fitOptions } = options;
        const nodes = viewState.representation === 'label' ? filteredLabels : filteredVideos;
        const objects = activeObjects();
        const objectsById = new Map(objects.map((object) => [object.userData.id, object]));
        const layoutPositions = layoutNodes(
            nodes,
            viewState.layout,
            layoutOptionsFor(viewState.layout),
        );
        const positions = layoutPositions.flatMap((item) => {
            const object = objectsById.get(item.id);
            if (!object || !object.visible) return [];
            if (snapObjects) object.position.set(item.position.x, item.position.y, item.position.z);
            return [{
                ...item.position,
                halfWidth: object.userData.fitHalfWidth,
                halfHeight: object.userData.fitHalfHeight,
            }];
        });
        const headerPositions = viewState.layout === 'beams'
            ? layoutBeams(nodes, layoutOptionsFor(viewState.layout)).headers.map((header) => ({
                ...header.position,
                halfWidth: header.width / 2,
                halfHeight: header.height / 2,
            }))
            : [];
        stopViewTweens();
        const fitted = fitCameraToPositions(
            positions.concat(headerPositions),
            fitOptions,
        );
        if (fitted) {
            const distance = fitOptions.preserveZoom && camera && controls
                ? camera.position.distanceTo(controls.target)
                : navigationSettings.fitDistance;
            applyScreenRelativeObjectScales(distance);
        }
        return fitted;
    }

    function fitFocusComposition(
        composition,
        { animate = true, duration = FOCUS_TRANSITION_DURATION } = {},
    ) {
        if (!composition) return false;
        const positions = [...composition.targets.values()].map((target) => ({
            ...target.position,
            halfWidth: target.halfWidth,
            halfHeight: target.halfHeight,
        }));
        return fitCameraToPositions(positions, {
            animate,
            duration,
            targetCenter: composition.layout.focusPosition,
            avoidHud: true,
        });
    }

    function fitFocus(focusIds) {
        const focus = new Set(focusIds ?? []);
        const positions = activeObjects()
            .filter((object) => focus.has(object.userData.id) && object.visible)
            .map((object) => ({
                x: object.position.x,
                y: object.position.y,
                z: object.position.z,
                halfWidth: object.userData.fitHalfWidth,
                halfHeight: object.userData.fitHalfHeight,
            }));
        return fitCameraToPositions(positions, { animate: false });
    }

    async function applyTourStep(step) {
        await applyTourStepActions(step, {
            getViewState: () => ({ ...viewState }),
            applyAction: applyTourSceneAction,
            getSnapshot: getTourSceneSnapshot,
        });
        selectRadio('representation', viewState.representation);
        selectRadio('visualization', viewState.layout);
        applyControlPolicy(viewState.layout);
        syncNavigationZoom();
        const snapshot = getTourSceneSnapshot();
        document.body.dataset.tourStep = step.id ?? '';
        document.body.dataset.tourRepresentation = snapshot.representation;
        document.body.dataset.tourLayout = snapshot.layout;
        document.body.dataset.tourFit = snapshot.lastFitMode;
        document.body.dataset.tourZoom = String(Math.round(snapshot.zoomPercentage));
        document.body.dataset.tourFocusOk = snapshot.focusContained ? '1' : '0';
    }

    // --- UTILITIES ---
    function onWindowResize() {
        if (!camera || !renderer) return;
        exitFocus({ restoreCamera: false });
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
        fitView({ animate: false, preserveZoom: true });
    }

    // --- RENDER LOOP ---
    function animate() {
        requestAnimationFrame(animate);
        
        try {
            statsMonitor?.begin();
            TWEEN.update();
            controls.update();
            if (hoverPreviewTexture) {
                hoverPreviewTexture.needsUpdate = true;
            }
            syncBillboardQuaternions(videoMeshes, camera);

            // Update active object sorting on each frame
            sortActiveObjects();
            updateSimilarityLines();
            updateFocusSimilarityLabels();
            
            checkIntersections();
            renderer.render(scene, camera);
            statsMonitor?.end();
            updateStatsCustomPanels();
        } catch (error) {
            debugLog('ERROR in animate loop', { message: error.message, stack: error.stack });
            // To prevent crashing the browser with continuous errors, we stop the loop
            // by not requesting the next frame if an error occurs.
            return;
        }
    }
});