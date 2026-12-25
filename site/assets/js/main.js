import { archivePreviewTitle, displayArchiveLabel, displayArchiveTitle } from './archive-labels.js';
import { makeConnectionRibbon } from './connection-ribbon.js';
import { folderCardPose, pileLookDefaults, scenePixelRatio, spreadGrid, stableUnit, videoTiltAt } from './pile-layout.js';
import { drawPocket } from './folder-art.js';
import { letterMotionDefaults, letterProfile, sampleLetter } from './letter-motion.js';
import { makeLabelInk } from './label-ink.js';
import { replayVideo } from './video-playback.js';
import {
    buildMediaUrl,
    cacheBustedThumbnailPath,
    validateAssetRecord,
    validateLabelRecord,
} from './asset-utils.js';
import {
    categoryOverlayHex,
    getCategoryColor,
    getRepresentationFilterVisibility,
    matchingVideosForLabel,
} from './label-utils.js';
import {
    edgesForThreshold,
    focusNeighborhood,
    mergeHighlightContexts,
    highlightContainsObject,
    opacityForDimStrength,
    relatedNodeIds,
    validateSimilarityEdges,
} from './similarity-utils.js';
import {
    CAMERA_POSE_COPIED_MS,
    CAMERA_POSE_HINT_COPY,
    CAMERA_POSE_HINT_COPIED,
    COLORIZE_SOURCE_FILLS,
    EXPLORE_MINIMIZED_STORAGE_KEY,
    FOCUS_MAX_NEIGHBORS,
    NAV_MINIMIZED_STORAGE_KEY,
    VIEW_CONTROLS_MINIMIZED_STORAGE_KEY,
    canExitFocusWithEscape,
    colorizeOverlayOpacity,
    colorizeToggleVisibility,
    crosshairVisibleForState,
    exclusiveColorizeMode,
    focusControlsLocked,
    focusTapAction,
    getColorizePreference,
    getCrosshairPreference,
    getPanelMinimizedPreference,
    hoverDetailVisibleForState,
    isPointerDrag,
    panDirectionForKey,
    restoreFocusScales,
    setColorizePreference,
    setCrosshairPreference,
    setPanelMinimizedPreference,
    snapshotFocusScales,
    shouldPauseOrbitForHover,
    syncBillboardQuaternions,
} from './interaction-utils.js';
import {
    createPreviewSession,
    formatHoverDetail,
    shouldApplyHoverSourceAspect,
    shouldAttachHtmlVideoPreview,
    shouldAttachVideoTexture,
    shouldHandlePreviewMediaError,
    shouldRestoreThumbnail,
} from './hover-preview.js';
import {
    VIDEO_PREFETCH_CONCURRENCY,
    prefetchUrls,
    welcomeLoadTotal,
    welcomePercent,
    WELCOME_JSON_STEPS,
} from './welcome-load.js';
import {
    applyAnalysisCopy,
    readAnalysisLocale,
    renderPixelAnalysis,
    unmountPixelAnalysis,
    validatePixelAnalysisArtifact,
    writeAnalysisLocale,
} from './pixel-analysis.js';
import {
    applyXyCoordinates,
    applyRankedXyCoordinates,
    rankedFeatureTicks,
    featureTickValues,
    pixelXyAxisLabel,
    populatePixelXyAxisSelects,
    readPixelXyAxes,
    writePixelXyAxes,
    xyAxisOverlayGeometry,
} from './pixel-xy-axis.js';
import { createUiKitController } from './ui-kit/bar.js';
import { createMotion } from './motion.js';
import {
    downsampleVideoFrame,
    drawVideoScope,
    readVideoScope,
    writeVideoScope,
} from './video-scopes.js';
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
    minDistanceForMaxZoom,
    stampLayoutFitExtents,
    fitExtentsForUserData,
    meshTintFromImageplotMeans,
    PLACEHOLDER_TINT_FEATURES,
    focusScalePolicy,
    focusPresentationForViewport,
    focusRelatedHeaderCopy,
    focusBadgePosition,
    clampFocusRelatedHeaderTop,
    unitScaleForImageAspect,
    getControlPolicy,
    isLayoutCompatibleWithRepresentation,
    isTaxonomyLayout,
    isAnalysisLayout,
    isXyAxisLayout,
    isEmptyLayout,
    analysisLayoutShouldExit,
    layoutBeams,
    layoutFocusColumn,
    layoutNodes,
    migrateStoredViewSettings,
    migrateViewSizeDefaults,
    responsiveGridColumns,
    responsiveGridGap,
    responsiveGlobeThumbnailFactor,
    responsiveSimilarityDensity,
    embeddingThumbnailHoverScale,
    panDeltaForDirection,
    planViewTransition,
    representationUsesLabelNodes,
    defaultLayoutForRepresentation,
    REPRESENTATIONS,
    LAYOUTS,
    beamsVideoKeywordHoverContext,
    similarityKeyForRepresentation,
    VIEW_SETTING_RANGES,
    MOTION,
    canvasPixelRatio,
    normalizeViewSetting,
    serializeCameraPose,
    normalizeCameraPose,
    zoomPercentageForDistance,
    viewSettingsFor,
    viewSettingsKey,
    worldHeightForScreenPixels,
} from './visualization-utils.js';

if (!document.documentElement.hasAttribute('data-lenso')) {
    document.addEventListener('DOMContentLoaded', () => mountExplorer());
}

export function mountExplorer(shell = null) {
    // Global variables
    let scene, camera, renderer, controls, raycaster;
    let videos = [];
    const runwayClips = new Map();
    let filteredVideos = [];
    let labels = [];
    let filteredLabels = [];
    let videoMeshes = [];
    let labelSprites = [];
    let beamsHeaderGroup = null;
    let beamsHeaderSprites = [];
    let beamsHeaderTweens = [];
    let xyAxisGroup = null;
    let xyAxisOverlayItems = [];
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
    let localAxisStorage = null;
    let pixelFeatureNames = [];
    let thumbnailPlaceholdersById = new Map();
    let pixelAnalysisArtifact = null;
    const placeholderTexturesById = new Map();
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
    // Per-view sliders. v3 after BEAMS polish — see planning/explorer-design-defaults.md
    const VIEW_SETTINGS_STORAGE_KEY = shell ? 'ui.viewSettings.v6' : 'ui.viewSettings.v5';
    let viewSettingsByKey = {};
    const navigationSettings = {
        fitDistance: null,
        zoomStep: 10,
        panStep: 20,
        panDuration: MOTION.panMs,
    };
    let activeFilters = {
        category: [],
        label: [],
        source: [],
        pipeline: [],
    };
    let crosshairEnabled = false;
    let colorizeMode = 'off';
    let cameraPoseCopiedTimer = 0;
    let cameraPoseHintCopied = false;
    const hoverPreviewSession = createPreviewSession();
    let hoverPreviewVideo = null;
    let videoScopeRafId = 0;
    let videoScopeLooping = false;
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
    let explorerDataPromise = null;
    let welcomeLoadedSteps = 0;
    let welcomeTotalSteps = WELCOME_JSON_STEPS;
    const FOCUS_TRANSITION_DURATION = MOTION.focusMs;
    const FOCUS_OVERLAY_DURATION = MOTION.overlayMs;
    const motion = createMotion(globalThis.gsap);
    const pointerGesture = {
        pointerId: null,
        start: null,
        current: null,
    };
    const hoverDetailPreviewSession = createPreviewSession();
    let hoverDetailPreviewTile = null;
    let hoverDetailPreviewVideo = null;
    let uiKitSession = null;

    // DOM Elements
    const preloader = document.getElementById('preloader-modal');
    const startButton = document.getElementById('start-button');
    const guidedTourButton = document.getElementById('guided-tour-button');
    const uiKitButton = document.getElementById('ui-kit-button');
    const uiKitExperimentBar = document.getElementById('ui-kit-experiment-bar');
    const uiKitNotes = document.getElementById('ui-kit-notes');
    const loadingBarContainer = document.getElementById('loading-bar-container');
    const loadingBarFill = document.getElementById('loading-bar-fill');
    const loadingBarPercent = document.getElementById('loading-bar-percent');
    const canvasContainer = document.getElementById('canvas-container');
    const analysisPanel = document.getElementById('analysis-panel');
    const pixelAnalysisLayoutOption = document.getElementById('pixel-analysis-layout-option');
    const pixelXyLayoutOption = document.getElementById('pixel-xy-layout-option');
    const crosshairOverlay = document.getElementById('crosshair-overlay');
    const crosshairHorizontal = document.getElementById('crosshair-horizontal');
    const crosshairVertical = document.getElementById('crosshair-vertical');
    const crosshairToggle = document.getElementById('crosshair-toggle');
    const hoverDetail = document.getElementById('hover-detail');
    const hoverDetailContent = hoverDetail?.querySelector('.hover-detail-content');
    const hoverDetailTitle = document.getElementById('hover-detail-title');
    const hoverDetailLines = document.getElementById('hover-detail-lines');
    const videoScopePanel = document.getElementById('video-scope-panel');
    const videoScopeCanvas = document.getElementById('video-scope-canvas');
    const videoScopeButtons = videoScopePanel
        ? [...videoScopePanel.querySelectorAll('[data-scope]')]
        : [];
    const focusUnmuteButton = document.getElementById('focus-unmute-button');
    const focusUnmuteLabel = document.getElementById('focus-unmute-label');
    const analysisLocaleCluster = document.getElementById('analysis-locale-cluster');
    const analysisLocaleEn = document.getElementById('analysis-locale-en');
    const analysisLocaleZh = document.getElementById('analysis-locale-zh');
    const viewControls = document.getElementById('view-controls');
    const viewControlsContent = document.getElementById('view-controls-content');
    const viewControlsToggle = document.getElementById('view-controls-toggle');
    const beamsLayoutOptions = document.getElementById('beams-layout-options');
    const embeddingLayoutOptions = document.getElementById('embedding-layout-options');
    const uiKitLayoutOptions = document.getElementById('ui-kit-layout-options');
    const layoutControlGroup = document.getElementById('layout-control-group');
    const beamsSettingsGroup = document.getElementById('beams-settings-group');
    const beamsTitleSizeSlider = document.getElementById('beams-title-size-slider');
    const beamsTitleSizeValue = document.getElementById('beams-title-size-value');
    const beamsInterGapSlider = document.getElementById('beams-inter-gap-slider');
    const beamsInterGapValue = document.getElementById('beams-inter-gap-value');
    const beamsWithinGapSlider = document.getElementById('beams-within-gap-slider');
    const beamsWithinGapValue = document.getElementById('beams-within-gap-value');
    const beamsHeaderGapControl = document.getElementById('beams-header-gap-control');
    const beamsHeaderGapSlider = document.getElementById('beams-header-gap-slider');
    const beamsHeaderGapValue = document.getElementById('beams-header-gap-value');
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
    const colorizeSourceGroup = document.getElementById('colorize-source-group');
    const colorizeCategoryGroup = document.getElementById('colorize-category-group');
    const colorizeSourceToggle = document.getElementById('colorize-source-toggle');
    const colorizeCategoryToggle = document.getElementById('colorize-category-toggle');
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
    const xyAxisSettings = document.getElementById('xy-axis-settings');
    const xyAxisXSelect = document.getElementById('xy-axis-x');
    const xyAxisYSelect = document.getElementById('xy-axis-y');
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
    const cameraPoseInput = document.getElementById('camera-pose-input');
    const cameraPoseHint = document.getElementById('camera-pose-hint');
    const cameraPoseChip = cameraPoseInput?.closest('.camera-pose-chip');
    const focusRelatedHeader = document.getElementById('focus-related-header');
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

    function initialViewSettings(representation, layout) {
        const settings = viewSettingsFor(representation, layout);
        if (!shell && representation === 'video' && layout === '2d-grid') {
            return { ...settings, gridColumns: 15 };
        }
        // The standalone XY plot uses raw coordinate units, unlike the shell's framed plot.
        if (!shell && isXyAxisLayout(layout)) {
            return { ...settings, scatterScale: 20, thumbnailScale: 0.2 };
        }
        return settings;
    }

    function initializeViewSettings(reset = false) {
        const defaults = {};
        REPRESENTATIONS.forEach((representation) => {
            LAYOUTS.forEach((layout) => {
                if (!isLayoutCompatibleWithRepresentation(layout, representation)) return;
                defaults[viewSettingsKey(representation, layout)] = initialViewSettings(
                    representation,
                    layout,
                );
            });
        });
        const storage = reset ? null : getBrowserStorage();
        let stored = {};
        try {
            const current = storage?.getItem(VIEW_SETTINGS_STORAGE_KEY);
            const v5 = shell && current == null ? storage?.getItem('ui.viewSettings.v5') : null;
            const v4 = current == null && v5 == null ? storage?.getItem('ui.viewSettings.v4') : null;
            const raw = JSON.parse(current ?? v5 ?? v4 ?? storage?.getItem('ui.viewSettings.v3') ?? '{}');
            stored = current != null
                ? migrateStoredViewSettings(raw)
                : migrateViewSizeDefaults(raw, v5 != null ? 5 : v4 != null ? 4 : 3);
            if (!shell) {
                const xyKey = viewSettingsKey('video-pixel', 'xy-axis');
                stored[xyKey] = migrateStoredViewSettings(raw)[xyKey];
            }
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
            viewSettingsByKey[key] = initialViewSettings(representation, layout);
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
            beamsHeaderGapSlider
            && Number.isFinite(settings.beamsHeaderGap)
        ) {
            beamsHeaderGapSlider.value = String(settings.beamsHeaderGap);
            beamsHeaderGapValue.textContent = String(settings.beamsHeaderGap);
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

    function disposeHoverPreviewVideo() {
        if (!hoverPreviewVideo) return;
        hoverPreviewVideo.onloadeddata = null;
        hoverPreviewVideo.onended = null;
        hoverPreviewVideo.onerror = null;
        hoverPreviewVideo.pause();
        hoverPreviewVideo.removeAttribute('src');
        hoverPreviewVideo.load();
        if (globalThis.__hoverPreviewVideo === hoverPreviewVideo) {
            globalThis.__hoverPreviewVideo = null;
        }
        hoverPreviewVideo = null;
    }

    function createHoverPreviewVideo() {
        const video = document.createElement('video');
        video.muted = true;
        video.defaultMuted = true;
        video.playsInline = true;
        video.setAttribute('playsinline', '');
        video.setAttribute('webkit-playsinline', '');
        video.crossOrigin = 'anonymous';
        video.preload = 'auto';
        return video;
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
            hoverDetailPreviewVideo.onended = null;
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
        video.onended = () => {
            if (hoverDetailPreviewVideo === video) replayVideo(video).catch(clearIfCurrent);
        };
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
        disposeHoverPreviewVideo();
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
            const restored = hoverPreviewMesh;
            applyVideoMeshAspect(restored, restored.userData.thumbnailTexture.image, {
                updateLayoutFit: false,
                presentHoverScale: false,
            });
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
        if (mesh?.userData?.kind !== 'video' || !mesh.userData.videoPath) {
            syncVideoScopePanel(mesh);
            return;
        }

        if (!mesh.userData.thumbnailTexture && mesh.material?.map) {
            mesh.userData.thumbnailTexture = mesh.material.map;
        }

        hoverPreviewMesh = mesh;
        const requestId = hoverPreviewSession.nextId();
        hoverPreviewVideo = createHoverPreviewVideo();
        const video = hoverPreviewVideo;
        video.muted = shell ? shell.muted : !(allowUnmute && focusPlaybackUnmuted);

        const tryAttach = () => {
            if (!shouldAttachVideoTexture({
                requestId,
                activeRequestId: hoverPreviewSession.currentId(),
                readyState: video.readyState,
                kind: 'video',
            })) {
                return;
            }
            if (hoverPreviewMesh !== mesh || !mesh.material || hoverPreviewAttached) return;
            if (hoverPreviewTexture) {
                hoverPreviewTexture.dispose();
                hoverPreviewTexture = null;
            }
            hoverPreviewTexture = new THREE.VideoTexture(video);
            hoverPreviewTexture.minFilter = THREE.LinearFilter;
            hoverPreviewTexture.magFilter = THREE.LinearFilter;
            mesh.material.map = hoverPreviewTexture;
            mesh.material.color.set(0xffffff);
            mesh.material.needsUpdate = true;
            hoverPreviewAttached = true;
            if (shouldApplyHoverSourceAspect({
                videoWidth: video.videoWidth,
                videoHeight: video.videoHeight,
            })) {
                applyVideoMeshAspect(mesh, video, { updateLayoutFit: false });
            }
        };

        video.onloadeddata = tryAttach;
        video.onplaying = tryAttach;
        video.onended = () => {
            if (hoverPreviewVideo !== video) return;
            replayVideo(video).catch(() => {
                if (hoverPreviewVideo === video) clearHoverVideoPreview();
            });
        };
        video.onerror = () => {
            if (!shouldHandlePreviewMediaError({
                requestId,
                activeRequestId: hoverPreviewSession.currentId(),
                src: video.getAttribute('src'),
            })) {
                return;
            }
            clearHoverVideoPreview();
        };
        video.src = runwayClips.get(mesh.userData.videoPath) ?? mesh.userData.videoPath;
        video.load();
        const playPromise = video.play();
        if (playPromise?.catch) {
            playPromise.catch(() => {
                if (hoverPreviewSession.currentId() !== requestId) return;
                if (!video.muted) {
                    video.muted = true;
                    video.play().catch(() => {});
                }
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
        globalThis.__hoverPreviewVideo = hoverPreviewVideo;
        syncVideoScopePanel(mesh);
    }

    function videoScopeShouldShow(mesh) {
        return Boolean(
            focusActive
            && mesh?.userData?.kind === 'video'
            && mesh === focusCenterObject
        );
    }

    function syncVideoScopeButtons() {
        const current = readVideoScope(getBrowserStorage());
        videoScopeButtons.forEach((button) => {
            const selected = button.dataset.scope === current;
            button.classList.toggle('is-active', selected);
            button.setAttribute('aria-pressed', selected ? 'true' : 'false');
        });
    }

    function stopVideoScopeLoop() {
        videoScopeLooping = false;
        if (videoScopeRafId) {
            cancelAnimationFrame(videoScopeRafId);
            videoScopeRafId = 0;
        }
    }

    function sampleAndDrawVideoScope() {
        if (!videoScopeCanvas || !hoverPreviewVideo) return;
        if (hoverPreviewVideo.readyState < 2 || !hoverPreviewVideo.videoWidth) return;
        try {
            const imageData = downsampleVideoFrame(hoverPreviewVideo);
            const ctx = videoScopeCanvas.getContext('2d', { willReadFrequently: true });
            if (!ctx) return;
            drawVideoScope(ctx, imageData, readVideoScope(getBrowserStorage()));
        } catch {
            // CORS-tainted getImageData: skip the frame instead of crashing.
        }
    }

    function startVideoScopeLoop() {
        if (videoScopeLooping) return;
        videoScopeLooping = true;
        const tick = () => {
            if (!videoScopeLooping) return;
            sampleAndDrawVideoScope();
            videoScopeRafId = requestAnimationFrame(tick);
        };
        videoScopeRafId = requestAnimationFrame(tick);
    }

    // Focus HUD scopes persist under ui.videoScope (not ui.viewSettings.v3).
    function syncVideoScopePanel(mesh) {
        if (!videoScopePanel) return;
        const show = videoScopeShouldShow(mesh);
        videoScopePanel.hidden = !show;
        if (!show) {
            stopVideoScopeLoop();
            return;
        }
        syncVideoScopeButtons();
        startVideoScopeLoop();
    }

    function bindVideoScopeButtons() {
        videoScopeButtons.forEach((button) => {
            button.addEventListener('click', (event) => {
                event.preventDefault();
                event.stopPropagation();
                writeVideoScope(button.dataset.scope, getBrowserStorage());
                syncVideoScopeButtons();
                sampleAndDrawVideoScope();
            });
        });
    }

    function updateHoverDetailHud(mesh) {
        if (shell) {
            if (!mesh) return shell.onHover(null);
            const { kind, id, text, source, category, categories } = mesh.userData;
            const categoryNames = categories?.length ? categories.join(', ') : category;
            const sources = kind === 'label'
                ? [...new Set(matchingVideosForLabel(mesh.userData, filteredVideos).map(video => video.source).filter(Boolean))]
                : source ? [source] : [];
            shell.onHover({
                kind, id, title: kind === 'label' ? text : archivePreviewTitle(mesh.userData, Boolean(localAxisStorage)),
                space: viewState.representation,
                lines: [
                    categoryNames && `Category: ${categoryNames}`,
                    sources.length && `Source: ${sources.join(' · ')}`,
                ].filter(Boolean),
            });
            return;
        }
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
            hoverDetailContent?.removeAttribute('data-hud-kind');
            hoverDetailContent?.querySelector('.hover-detail-thumbnails')?.remove();
            syncVideoScopePanel(null);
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
            hoverDetailContent?.removeAttribute('data-hud-kind');
            hoverDetailContent?.querySelector('.hover-detail-thumbnails')?.remove();
            syncVideoScopePanel(null);
            return;
        }

        hoverDetail.setAttribute('data-node-id', detail.id);
        hoverDetail.setAttribute('data-node-kind', detail.kind);
        hoverDetail.setAttribute('data-space', detail.space);
        hoverDetailContent?.setAttribute('data-hud-kind', detail.kind);
        hoverDetailContent?.querySelector('.hover-detail-thumbnails')?.remove();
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
                hoverDetailContent?.appendChild(thumbnailStrip);
            }
        }
        hoverDetail.classList.add('is-visible');
        hoverDetail.setAttribute('aria-hidden', 'false');
        syncVideoScopePanel(mesh);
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
        const cameraPose = camera && controls
            ? {
                position: {
                    x: camera.position.x,
                    y: camera.position.y,
                    z: camera.position.z,
                },
                target: {
                    x: controls.target.x,
                    y: controls.target.y,
                    z: controls.target.z,
                },
                zoomPercentage,
            }
            : null;
        return {
            representation: viewState.representation,
            layout: viewState.layout,
            visibleIds,
            lastFitMode: lastTourFitMode,
            focusContained,
            zoomPercentage,
            cameraPose,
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
            case 'setCameraPose':
                lastTourFocusIds = [...(action.focusIds ?? [])];
                if (!setCameraPose(action.pose)) {
                    throw new Error('tour camera pose could not be applied');
                }
                lastTourFitMode = 'pose';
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
                renderIcon(icon, minimized ? 'plus' : 'minus');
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
        if (mode === 'ui-kit') {
            viewState = createViewState({ representation: 'ui-kit', layout: 'empty' });
        }
        await init();
        animate();
        if (mode === 'guided') {
            await startGuidedTour();
        }
    }

    hydrateIcons();
    initializeViewSettings();
    beginWelcomeLoad();
    ensureExplorerData().catch((error) => {
        debugLog('Explorer preload failed', { message: error.message });
        finishWelcomeLoad();
    });
    startButton.addEventListener('click', () => startApplication('free'));
    guidedTourButton.addEventListener('click', () => startApplication('guided'));
    uiKitButton?.addEventListener('click', () => startApplication('ui-kit'));


    function resizeRenderer() {
        if (shell) {
            renderer.setPixelRatio(scenePixelRatio(devicePixelRatio, innerWidth, innerHeight, shell.pixelLimit ?? 2));
        }
        renderer.setSize(window.innerWidth, window.innerHeight);
    }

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
        xyAxisGroup = new THREE.Group();
        xyAxisGroup.name = 'xyAxisGroup';
        scene.add(xyAxisGroup);
        camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 2000);
        camera.position.z = 280;
        
        renderer = new THREE.WebGLRenderer({ antialias: true });
        renderer.outputColorSpace = THREE.LinearSRGBColorSpace;
        resizeRenderer();
        canvasContainer.appendChild(renderer.domElement);
        initializeStatsMonitor();
        
        // Controls
        controls = new THREE.OrbitControls(camera, renderer.domElement);
        controls.enableDamping = true;
        controls.autoRotate = true;
        controls.maxDistance = 1400;
        controls.minDistance = 70;
        applyControlPolicy(viewState.layout);

        // Raycaster for interaction
        raycaster = new THREE.Raycaster();

        // Load data
        await ensureExplorerData();
        crosshairEnabled = getCrosshairPreference(getBrowserStorage(), false);
        if (crosshairToggle) crosshairToggle.checked = crosshairEnabled;
        updateCrosshairVisibility();
        colorizeMode = getColorizePreference(getBrowserStorage(), 'off');
        syncColorizeToggleUi();

        // Setup UI
        setupFilters();
        setupEventListeners();
        updateVideoCount();
        selectRadio('representation', viewState.representation);

        // Create the active representation's objects
        if (!shell) {
            renderActiveNodes();
            transformView(viewState.layout, { animate: false, fitAnimate: false });
        }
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
        const requiredNames = [...PIXEL_HUD_FEATURES, ...PLACEHOLDER_TINT_FEATURES];
        if (
            artifact?.schemaVersion !== 1
            || artifact.featureCount !== 77
            || artifact.assetCount !== expectedIds.length
            || !Array.isArray(artifact.featureNames)
            || artifact.featureNames.length !== 77
            || !requiredNames.every((name) => artifact.featureNames.includes(name))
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
                || artifact.featureNames.some((name) => !Number.isFinite(record[name]))
            ) {
                throw new Error('Pixel feature sidecar has an invalid ID join');
            }
            seen.add(record.id);
            featuresById.set(record.id, Object.fromEntries(
                artifact.featureNames.map((name) => [name, Number(record[name])]),
            ));
        });
        if (seen.size !== expected.size) {
            throw new Error('Pixel feature sidecar is incomplete');
        }
        pixelFeatureNames = [...artifact.featureNames];
        return featuresById;
    }

    function validatePlaceholderData(artifact, expectedIds) {
        if (
            artifact?.schemaVersion !== 1
            || artifact.placeholderVersion !== 'thumbnail-placeholders-v1'
            || artifact.size !== 8
            || artifact.assetCount !== expectedIds.length
            || !Array.isArray(artifact.records)
        ) {
            throw new Error('Thumbnail placeholder sidecar metadata is invalid');
        }
        const expected = new Set(expectedIds);
        const seen = new Set();
        const placeholdersById = new Map();
        artifact.records.forEach((record) => {
            if (
                !record
                || typeof record.id !== 'string'
                || seen.has(record.id)
                || !expected.has(record.id)
                || typeof record.jpegBase64 !== 'string'
                || record.jpegBase64.length === 0
                || PLACEHOLDER_TINT_FEATURES.some((name) => !Number.isFinite(record[name]))
            ) {
                throw new Error('Thumbnail placeholder sidecar has an invalid ID join');
            }
            seen.add(record.id);
            placeholdersById.set(record.id, record);
        });
        if (seen.size !== expected.size) {
            throw new Error('Thumbnail placeholder sidecar is incomplete');
        }
        return placeholdersById;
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
                    thumbnailPath: cacheBustedThumbnailPath(
                        video.thumbnail,
                        artifacts?.thumbnailPlaceholders?.sha256,
                    ),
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
            welcomeTotalSteps = welcomeLoadTotal(videos.length);
            markWelcomeStep();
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
            const placeholderSpec = artifacts?.thumbnailPlaceholders;
            if (
                !placeholderSpec
                || placeholderSpec.path !== 'assets/data/thumbnail-placeholders.v1.json'
            ) {
                throw new Error('runtime requires thumbnail placeholders');
            }
            thumbnailPlaceholdersById = validatePlaceholderData(
                await fetchJsonArtifact(placeholderSpec.path, placeholderSpec.sha256),
                videos.map((video) => video.id),
            );
            const analysisSpec = artifacts?.pixelAnalysis;
            if (
                !analysisSpec
                || analysisSpec.path !== 'assets/data/pixel-analysis.v1.json'
            ) {
                throw new Error('runtime requires Pixel analysis');
            }
            pixelAnalysisArtifact = validatePixelAnalysisArtifact(
                await fetchJsonArtifact(analysisSpec.path, analysisSpec.sha256),
            );
            markWelcomeStep();
            videos = videos.map((video) => ({
                ...video,
                coordinates2d: videoCoordinates.get(video.id),
                coordinatesPixel2d: videoPixelCoordinates2d.get(video.id) ?? null,
                coordinatesPixel: videoPixelCoordinates3d.get(video.id) ?? null,
                pixelFeatures: pixelFeaturesById.get(video.id) ?? null,
            }));
            labels = labels.map((label) => ({
                ...label,
                language: label.language || 'zh-Hant',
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
            if (shell) {
                videos = videos.map(row => ({
                    ...row, title: displayArchiveTitle(row.title),
                    label: displayArchiveLabel(row.label),
                    labels: row.labels.map(displayArchiveLabel),
                    tags: row.tags?.map(displayArchiveLabel),
                }));
                labels = labels.map(row => ({...row, text: displayArchiveLabel(row.text)}));
                beamsTaxonomy = Object.fromEntries(Object.entries(beamsTaxonomy).map(([code, group]) => [
                    code, {...group, labels: group.labels.map(displayArchiveLabel)},
                ]));
            }
            syncSimilarityControlsForRepresentation();
            runtimeManifest = manifest;
            filteredVideos = [...videos];
            filteredLabels = [...labels];
            debugLog(`Loaded and processed ${videos.length} videos and ${labels.length} labels.`);
            syncPixelXyAxisControls();
        } catch (error) {
            debugLog('ERROR loading video data', { message: error.message });
            throw error;
        }
    }

    function renderWelcomeProgress() {
        const percent = welcomePercent(welcomeLoadedSteps, welcomeTotalSteps);
        shell?.onLoadProgress?.(Math.min(86, Math.round(percent * .86)));
        if (loadingBarFill) loadingBarFill.style.width = `${percent}%`;
        if (loadingBarPercent) loadingBarPercent.textContent = `${percent}%`;
        loadingBarContainer?.setAttribute('aria-valuenow', String(percent));
    }

    function markWelcomeStep() {
        welcomeLoadedSteps += 1;
        renderWelcomeProgress();
    }

    function beginWelcomeLoad() {
        startButton.hidden = true;
        guidedTourButton.hidden = true;
        if (uiKitButton) uiKitButton.hidden = true;
        if (loadingBarContainer) {
            loadingBarContainer.hidden = false;
            loadingBarContainer.setAttribute('role', 'progressbar');
            loadingBarContainer.setAttribute('aria-valuemin', '0');
            loadingBarContainer.setAttribute('aria-valuemax', '100');
        }
        welcomeLoadedSteps = 0;
        welcomeTotalSteps = WELCOME_JSON_STEPS;
        renderWelcomeProgress();
    }

    function finishWelcomeLoad() {
        welcomeLoadedSteps = welcomeTotalSteps;
        renderWelcomeProgress();
        if (loadingBarContainer) loadingBarContainer.hidden = true;
        shell?.onLoadProgress?.(100);
        startButton.hidden = false;
        guidedTourButton.hidden = false;
        if (uiKitButton) uiKitButton.hidden = false;
    }

    function preloadExplorerThumbnails() {
        if (globalThis.THREE?.Cache) {
            THREE.Cache.enabled = true;
        }
        return Promise.all(videos.map((video) => new Promise((resolve) => {
            const finish = () => {
                markWelcomeStep();
                resolve();
            };
            if (!video.thumbnailPath) {
                finish();
                return;
            }
            const image = new Image();
            image.decoding = 'async';
            image.onload = () => {
                if (shell) THREE.Cache.add(`image:${video.thumbnailPath}`, image);
                finish();
            };
            image.onerror = finish;
            image.src = video.thumbnailPath;
        })));
    }

    function prefetchExplorerVideos() {
        const urls = videos.map((video) => video.videoPath).filter(Boolean);
        prefetchUrls(urls, { concurrency: VIDEO_PREFETCH_CONCURRENCY }).catch((error) => {
            debugLog('Video prefetch failed', { message: error.message });
        });
    }

    async function warmOpeningClips() {
        const playable = videos.filter(video => video.videoPath);
        const representative = ['Human', 'AI'].flatMap(source => playable.filter(video => video.source === source).slice(0, 3));
        let finished = 0;
        await Promise.all(representative.map(async video => {
            try {
                if (video.videoPath.startsWith('blob:')) return;
                const response = await fetch(video.videoPath, { signal: AbortSignal.timeout(4500) });
                if (response.ok && response.headers.get('content-type')?.includes('video/')) {
                    const blob = await response.blob();
                    if (blob.size && blob.size <= 8 * 1024 * 1024) runwayClips.set(video.videoPath, URL.createObjectURL(blob));
                }
            } catch {
                // Delayed or unreachable clips can still load on demand.
            } finally {
                finished += 1;
                shell.onLoadProgress?.(86 + Math.round(13 * finished / representative.length));
            }
        }));
    }

    function ensureExplorerData() {
        if (!explorerDataPromise) {
            explorerDataPromise = loadVideoData()
                .then(() => preloadExplorerThumbnails())
                .then(() => shell && warmOpeningClips())
                .then(() => {
                    finishWelcomeLoad();
                    if (!shell) prefetchExplorerVideos();
                });
        }
        return explorerDataPromise;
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
        const isTextSpace = representationUsesLabelNodes(viewState.representation)
            && viewState.layout !== 'video';
        const total = isTextSpace ? labels.length : videos.length;
        const visible = isTextSpace ? filteredLabels.length : (
            isBeamsVideoLayout()
                ? videoMeshes.filter((mesh) => mesh.visible).length || filteredVideos.length
                : filteredVideos.length
        );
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
        const colorizeVisibility = colorizeToggleVisibility(
            viewState.representation,
            viewState.layout,
        );
        if (colorizeSourceGroup) {
            colorizeSourceGroup.hidden = !colorizeVisibility.showColorizeSource;
        }
        if (colorizeCategoryGroup) {
            colorizeCategoryGroup.hidden = !colorizeVisibility.showColorizeCategory;
        }
        syncColorizeToggleUi();
        syncColorizeOverlays();
        if (thumbnailSizeGroup) {
            thumbnailSizeGroup.hidden = representationUsesLabelNodes(viewState.representation)
                && viewState.layout !== 'video';
        }
        labelSizeGroup.hidden = !visibility.showLabelSize;
        gridSettingsGroup.hidden = viewState.layout !== '2d-grid';
        scatterSettingsGroup.hidden = viewState.layout !== '2d-scatter'
            && viewState.layout !== 'xy-axis';
        if (xyAxisSettings) {
            xyAxisSettings.hidden = viewState.layout !== 'xy-axis';
            if (!xyAxisSettings.hidden) {
                xyAxisSettings.open = true;
            }
        }
        if (beamsSettingsGroup) {
            beamsSettingsGroup.hidden = !isTaxonomyLayout(viewState.layout);
        }
        if (beamsHeaderGapControl) {
            beamsHeaderGapControl.hidden = !isBeamsVideoLayout();
        }
        const isUiKit = viewState.representation === 'ui-kit' || isEmptyLayout(viewState.layout);
        const filterSettings = document.getElementById('filter-settings');
        const designSettings = document.getElementById('design-settings');
        if (filterSettings) filterSettings.hidden = isUiKit;
        if (designSettings) designSettings.hidden = isUiKit;
        if (layoutControlGroup) layoutControlGroup.hidden = isUiKit;
        if (embeddingLayoutOptions) {
            embeddingLayoutOptions.hidden = viewState.representation === 'beams' || isUiKit;
        }
        if (beamsLayoutOptions) {
            beamsLayoutOptions.hidden = viewState.representation !== 'beams';
        }
        if (uiKitLayoutOptions) {
            uiKitLayoutOptions.hidden = true;
        }
        if (pixelAnalysisLayoutOption) {
            pixelAnalysisLayoutOption.hidden = viewState.representation !== 'video-pixel';
        }
        if (pixelXyLayoutOption) {
            pixelXyLayoutOption.hidden = viewState.representation !== 'video-pixel';
        }
        similaritySettingsGroup.hidden = (
            isAnalysisLayout(viewState.layout)
            || !visibility.showSimilarityThreshold
            || activeSimilarityEdges().length === 0
            || isBeamsVideoLayout()
        );
        if (isAnalysisLayout(viewState.layout) || isUiKit) {
            if (thumbnailSizeGroup) thumbnailSizeGroup.hidden = true;
            labelSizeGroup.hidden = true;
            gridSettingsGroup.hidden = true;
            scatterSettingsGroup.hidden = true;
            if (beamsSettingsGroup) beamsSettingsGroup.hidden = true;
        }
        syncAnalysisLocaleCluster();
        syncUiKitExperimentShell(isUiKit);
    }

    function syncUiKitExperimentShell(isUiKit) {
        document.body.classList.toggle('space-ui-kit', isUiKit);
        if (!isUiKit) {
            uiKitSession?.hide();
            return;
        }
        uiKitSession ??= createUiKitController({
            barEl: uiKitExperimentBar,
            notesEl: uiKitNotes,
            body: document.body,
            scene,
            THREE,
            storage: getBrowserStorage(),
        });
        uiKitSession.show();
    }

    function syncPixelXyAxisControls() {
        populatePixelXyAxisSelects(
            xyAxisXSelect,
            xyAxisYSelect,
            pixelFeatureNames,
            readPixelXyAxes(localAxisStorage ?? getBrowserStorage(), pixelFeatureNames),
        );
    }

    function persistPixelXyAxesFromSelects() {
        writePixelXyAxes(
            { x: xyAxisXSelect?.value, y: xyAxisYSelect?.value },
            getBrowserStorage(),
            pixelFeatureNames,
        );
        if (viewState.layout === 'xy-axis') {
            transformView('xy-axis');
        }
    }

    function syncAnalysisLocaleCluster() {
        if (!analysisLocaleCluster) return;
        const visible = isAnalysisLayout(viewState.layout)
            && !document.body.classList.contains('tour-active');
        analysisLocaleCluster.hidden = !visible;
        const locale = readAnalysisLocale();
        if (analysisLocaleEn) analysisLocaleEn.checked = locale === 'en';
        if (analysisLocaleZh) analysisLocaleZh.checked = locale === 'zh';
    }

    function syncColorizeToggleUi() {
        if (colorizeSourceToggle) {
            colorizeSourceToggle.checked = colorizeMode === 'source';
        }
        if (colorizeCategoryToggle) {
            colorizeCategoryToggle.checked = colorizeMode === 'category';
        }
    }

    function applyColorizeMode(nextMode) {
        colorizeMode = setColorizePreference(getBrowserStorage(), nextMode);
        syncColorizeToggleUi();
        syncColorizeOverlays();
    }

    function handleColorizeToggle(changed, checked) {
        applyColorizeMode(exclusiveColorizeMode({
            sourceChecked: changed === 'source' ? checked : colorizeMode === 'source',
            categoryChecked: changed === 'category' ? checked : colorizeMode === 'category',
            changed,
        }));
    }

    function colorizeHexForMesh(mesh) {
        if (colorizeMode === 'source') {
            return COLORIZE_SOURCE_FILLS[mesh?.userData?.source] ?? null;
        }
        if (colorizeMode === 'category') {
            return categoryOverlayHex(mesh?.userData);
        }
        return null;
    }

    function colorizeOverlayFaded(mesh) {
        if (!mesh) return false;
        if (hoverPreviewMesh === mesh) return true;
        if (highlightedMesh === mesh) return true;
        if (hoveredMesh === mesh) return true;
        return Boolean(focusActive && focusCenterObject === mesh && mesh.userData?.kind === 'video');
    }

    function attachColorizeOverlay(mesh) {
        const overlay = new THREE.Mesh(
            mesh.geometry,
            new THREE.MeshBasicMaterial({
                color: 0xffffff,
                transparent: true,
                opacity: 0,
                depthTest: true,
                depthWrite: false,
                side: THREE.DoubleSide,
            }),
        );
        overlay.name = 'colorizeOverlay';
        overlay.position.z = 0.02;
        overlay.raycast = () => {};
        overlay.visible = false;
        mesh.add(overlay);
        mesh.userData.colorizeOverlay = overlay;
        return overlay;
    }

    function disposeColorizeOverlay(mesh) {
        const overlay = mesh?.userData?.colorizeOverlay;
        if (!overlay) return;
        mesh.remove(overlay);
        overlay.material?.dispose();
        mesh.userData.colorizeOverlay = null;
    }

    function syncColorizeOverlays() {
        videoMeshes.forEach((mesh) => {
            const overlay = mesh.userData.colorizeOverlay;
            if (!overlay?.material) return;
            overlay.renderOrder = (mesh.renderOrder ?? 0) + 1;
            const hex = colorizeHexForMesh(mesh);
            const opacity = colorizeOverlayOpacity({
                mode: colorizeMode,
                representation: viewState.representation,
                layout: viewState.layout,
                faded: colorizeOverlayFaded(mesh),
            });
            if (hex) overlay.material.color.set(hex);
            const show = Boolean(hex) && opacity > 0;
            overlay.material.opacity = show ? opacity : 0;
            overlay.visible = show;
        });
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

    function tweenMaterialOpacity(
        material,
        targetOpacity,
        duration = FOCUS_TRANSITION_DURATION,
        ease = MOTION.focusEase,
    ) {
        const tween = motion.tween(material, { opacity: targetOpacity }, {
            durationMs: duration,
            ease,
        });
        focusOpacityTweens.push(tween);
        return tween;
    }

    function dismissFocusOverlays({ animate = true } = {}) {
        hideFocusRelatedHeader();
        if (!animate) {
            clearSimilarityLines();
            clearFocusSimilarityLabels();
            return;
        }
        const duration = FOCUS_OVERLAY_DURATION;
        const ease = MOTION.overlayEase;
        similarityLines.forEach(({ line }) => {
            if (line?.material) tweenMaterialOpacity(line.material, 0, duration, ease);
        });
        focusSimilarityLabels.forEach(({ sprite }) => {
            if (sprite?.material) tweenMaterialOpacity(sprite.material, 0, duration, ease);
        });
        const completion = motion.tween({ progress: 0 }, { progress: 1 }, {
            durationMs: duration,
            ease,
            onComplete: () => {
                clearSimilarityLines();
                clearFocusSimilarityLabels();
            },
        });
        focusOpacityTweens.push(completion);
    }

    function clearLabelHoverState() {
        hoverHighlight = null;
        renderSimilarityHighlights();
    }

    function clearTourHighlight() {
        tourHighlight = null;
        renderSimilarityHighlights();
    }

    function screenWorldHeight(pixels) {
        if (!camera || !controls) return 0;
        return worldHeightForScreenPixels(
            pixels,
            camera.position.distanceTo(controls.target),
            camera.fov * (Math.PI / 180),
            window.innerHeight,
        );
    }

    function focusHalfHeightAtCurrentScale(object) {
        const baseScale = object.userData.baseScale;
        const focusScale = object.userData.focusBaseScale ?? object.scale;
        const scaleRatio = baseScale && Math.abs(baseScale.y) > 0
            ? Math.abs(focusScale.y / baseScale.y)
            : 1;
        return (object.userData.fitHalfHeight ?? meshHalfHeight) * scaleRatio;
    }

    let focusRelatedHeaderTween = null;

    function hideFocusRelatedHeader() {
        focusRelatedHeaderTween?.stop();
        focusRelatedHeaderTween = null;
        if (!focusRelatedHeader) return;
        focusRelatedHeader.hidden = true;
        focusRelatedHeader.style.opacity = '0';
    }

    function fadeFocusRelatedHeaderIn({
        delay = FOCUS_TRANSITION_DURATION,
        duration = MOTION.fadeMs,
    } = {}) {
        if (!focusRelatedHeader || focusNeighborIds.length === 0) return;
        focusRelatedHeaderTween?.stop();
        focusRelatedHeader.style.opacity = '0';
        focusRelatedHeader.hidden = false;
        const state = { opacity: 0 };
        focusRelatedHeaderTween = motion.tween(state, { opacity: 1 }, {
            durationMs: duration,
            delayMs: delay,
            ease: MOTION.fadeEase,
            onUpdate: () => {
                if (focusRelatedHeader) {
                    focusRelatedHeader.style.opacity = String(state.opacity);
                }
            },
        });
    }

    function updateFocusRelatedHeader() {
        if (!focusRelatedHeader) return;
        const neighborCount = focusNeighborIds.length;
        if (!focusActive || neighborCount === 0 || !camera) {
            hideFocusRelatedHeader();
            return;
        }
        const related = activeObjects().find((object) => (
            object.userData.id === focusNeighborIds[0]
        ));
        if (!related) {
            hideFocusRelatedHeader();
            return;
        }
        const world = new THREE.Vector3(
            related.position.x,
            related.position.y + focusHalfHeightAtCurrentScale(related) + screenWorldHeight(10),
            related.position.z,
        );
        world.project(camera);
        if (world.z < -1 || world.z > 1) {
            return;
        }
        const headerLeft = (world.x * 0.5 + 0.5) * window.innerWidth;
        const desiredTop = (-world.y * 0.5 + 0.5) * window.innerHeight;
        const band = measureFocusUsableBand();
        const headerBox = focusRelatedHeader.getBoundingClientRect();
        const hero = activeObjects().find((object) => object.userData.id === focusCenterId);
        const relatedRects = focusNeighborIds
            .map((id) => activeObjects().find((object) => object.userData.id === id))
            .map((object) => screenRectForFocusObject(object));
        const top = clampFocusRelatedHeaderTop({
            desiredTop,
            topbarBottom: band.topbarBottom,
            hudTop: band.hudTop,
            headerHeight: headerBox.height || 16,
            headerWidth: headerBox.width || 160,
            headerLeft,
            heroRect: screenRectForFocusObject(hero),
            relatedRect: unionScreenRects(relatedRects),
        });
        focusRelatedHeader.textContent = focusRelatedHeaderCopy(
            viewState.representation,
            viewState.layout,
        );
        focusRelatedHeader.style.left = `${headerLeft}px`;
        focusRelatedHeader.style.top = `${top}px`;
    }

    const edgePalettes = new WeakMap();
    function connectorContact(object, other, inverse) {
        const delta = other.position.clone().sub(object.position).applyQuaternion(inverse);
        const halfW = object.scale.x * (object.isSprite ? .45 : meshHalfWidth);
        const halfH = object.scale.y * (object.isSprite ? .27 : meshHalfHeight);
        const cut = 1 / Math.max(Math.abs(delta.x) / halfW, Math.abs(delta.y) / halfH, 1e-5);
        const amount = Math.min(.48, cut) * .95;
        const u = Math.max(0, Math.min(1, .5 + delta.x * amount / (2 * halfW)));
        const v = Math.max(0, Math.min(1, .5 - delta.y * amount / (2 * halfH)));
        const image = object.userData.thumbnailTexture?.image;
        let palette = image && edgePalettes.get(image);
        if (image?.width && !palette) {
            const canvas = document.createElement('canvas');
            canvas.width = canvas.height = 8;
            const ctx = canvas.getContext('2d', {willReadFrequently:true});
            try {
                ctx.drawImage(image, 0, 0, 8, 8);
                palette = ctx.getImageData(0, 0, 8, 8).data;
            } catch { palette = []; }
            edgePalettes.set(image, palette);
        }
        const index = (Math.round(v * 7) * 8 + Math.round(u * 7)) * 4;
        const color = palette?.length
            ? new THREE.Color().setRGB(palette[index] / 255, palette[index + 1] / 255, palette[index + 2] / 255)
            : object.material.color.clone();
        color.lerp(new THREE.Color('#e2e2e2'), .21);
        return {point:object.position.clone().lerp(other.position, amount), color};
    }

    function updateSimilarityLines() {
        const objectsById = new Map(
            activeObjects().map((object) => [object.userData.id, object]),
        );
        const inverse = camera.quaternion.clone().invert();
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
            const uniforms = line.material.uniforms;
            if (uniforms) {
                const style = {hairline:0,slime:1,signal:2}[shell.links?.style] ?? 1;
                const start = connectorContact(source, target, inverse);
                const end = connectorContact(target, source, inverse);
                uniforms.first.value.copy(start.point);
                uniforms.last.value.copy(end.point);
                uniforms.fromInk.value.copy(start.color);
                uniforms.toInk.value.copy(end.color);
                uniforms.viewport.value.set(innerWidth,innerHeight);
                uniforms.seconds.value = shell.reduced ? 0 : performance.now()/1000;
                uniforms.style.value = style;
                uniforms.thickness.value = style === 0 ? .85 : shell.links?.width ?? 2.4;
                uniforms.speed.value = shell.reduced ? 0 : shell.links?.speed ?? .7;
                uniforms.alpha.value = shell.links?.opacity ?? .48;
                line.visible = true;
                return;
            }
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
        focusSimilarityLabels.forEach(({ sprite, sourceId, targetId, line }) => {
            const source = objectsById.get(sourceId ?? line?.userData?.sourceId);
            const target = objectsById.get(targetId ?? line?.userData?.targetId);
            if (!source || !target || !focusActive) {
                sprite.visible = false;
                return;
            }
            const badgeHeight = Math.max(0.8, screenWorldHeight(28));
            const aspect = sprite.userData.aspect
                ?? (sprite.scale.y !== 0 ? sprite.scale.x / sprite.scale.y : 1);
            sprite.scale.set(aspect * badgeHeight, badgeHeight, 1);
            const related = source.userData.id === focusCenterId ? target : source;
            const position = focusBadgePosition(
                related.position,
                focusHalfWidthAtCurrentScale(related),
                (aspect * badgeHeight) / 2,
                screenWorldHeight(8),
            );
            sprite.position.set(position.x, position.y, position.z - 0.05);
            sprite.renderOrder = 10000;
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
        if (isPileView()) return;
        const objects = activeObjects();
        const beamsVideoIdle = isBeamsVideoLayout()
            && !(focusActive && focusHighlight)
            && !hoverHighlight
            && !tourHighlight;
        if (beamsVideoIdle) {
            if (focusActive && focusHighlight) stopFocusOpacityTweens();
            if (animateRestore) stopFocusOpacityTweens();
            clearSimilarityLines();
            clearFocusSimilarityLabels();
            objects.forEach((object) => {
                object.userData.focusPickable = true;
                object.visible = true;
                object.material.opacity = 1;
            });
            beamsHeaderSprites.forEach((sprite) => {
                sprite.visible = true;
            });
            return;
        }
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
                const labelHeight = Math.max(0.8, screenWorldHeight(28));
                labelSprite.scale.set(aspect * labelHeight, labelHeight, 1);
                labelSprite.renderOrder = 10000;
                labelSprite.userData.aspect = aspect;
                focusSimilarityLabels.push({
                    sprite: labelSprite,
                    sourceId: edge.sourceId,
                    targetId: edge.targetId,
                });
                focusSimilarityLabelGroup.add(labelSprite);
                if (animateFocus) {
                    tweenMaterialOpacity(labelMaterial, 1);
                }
            });
            updateFocusSimilarityLabels();
            updateFocusRelatedHeader();
            return;
        }

        if (animateRestore) stopFocusOpacityTweens();
        const contexts = [hoverHighlight, tourHighlight].filter(Boolean);
        const merged = mergeHighlightContexts(contexts);
        const dimOpacity = opacityForDimStrength(Math.max(0, ...contexts.map(context => context.dimStrength ?? 0)));
        for (const object of objects) {
            object.userData.focusPickable = true;
            object.visible = true;
            const opacity = !contexts.length || highlightContainsObject(merged.nodeIds, object) ? 1 : dimOpacity;
            if (shell && !shell.reduced) object.userData.hoverOpacityTarget = opacity;
            else if (animateRestore) tweenMaterialOpacity(object.material, opacity);
            else object.material.opacity = opacity;
        }
        for (const sprite of beamsHeaderSprites) sprite.visible = true;
        if (!contexts.length) return;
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
            const line = shell ? makeConnectionRibbon(THREE) : new THREE.Line(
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
            if (shell) geometry.dispose();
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
            applyViewZoomBounds();
        }
        if (!animate) {
            camera.position.copy(snapshot.position);
            controls.target.copy(snapshot.target);
            controls.update();
            syncNavigationZoom();
            return;
        }
        cameraPositionTween = motion.tween(camera.position, {
            x: snapshot.position.x,
            y: snapshot.position.y,
            z: snapshot.position.z,
        }, { durationMs: duration, ease: MOTION.focusEase });
        targetTween = motion.tween(controls.target, {
            x: snapshot.target.x,
            y: snapshot.target.y,
            z: snapshot.target.z,
        }, {
            durationMs: duration,
            ease: MOTION.focusEase,
            onComplete: () => {
                controls.update();
                syncNavigationZoom();
            },
        });
    }

    function snapshotFocusPositions() {
        const positions = new Map();
        activeObjects().forEach((object) => {
            positions.set(objectLayoutId(object), {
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
                const saved = positions.get(objectLayoutId(object));
                if (!saved) return;
                object.position.set(saved.x, saved.y, saved.z);
            });
            return;
        }
        stopViewTweens();
        activeObjects().forEach((object) => {
            const saved = positions.get(objectLayoutId(object));
            if (!saved) return;
            const tween = motion.tween(object.position, saved, {
                durationMs: duration,
                ease: MOTION.focusEase,
            });
            objectPositionTweens.push(tween);
        });
    }

    function measureFocusUsableBand() {
        const viewportHeight = window.innerHeight;
        const topbar = document.getElementById('view-controls');
        const topbarBottom = topbar?.getBoundingClientRect().bottom ?? 0;
        const hud = document.getElementById('hover-detail');
        const gradient = document.querySelector('.hover-detail-gradient');
        let hudTop = viewportHeight;
        const hudRect = hud?.getBoundingClientRect();
        if (hudRect && hudRect.height > 0) {
            hudTop = hudRect.top;
        }
        const gradientRect = gradient?.getBoundingClientRect();
        if (gradientRect && gradientRect.height > 0) {
            hudTop = Math.min(hudTop, gradientRect.top);
        }
        return {
            viewportHeight,
            topbarBottom,
            hudTop,
            usableHeightPx: Math.max(0, hudTop - topbarBottom),
        };
    }

    function projectWorldToScreen(x, y, z) {
        const projected = new THREE.Vector3(x, y, z).project(camera);
        return {
            x: (projected.x * 0.5 + 0.5) * window.innerWidth,
            y: (-projected.y * 0.5 + 0.5) * window.innerHeight,
        };
    }

    function screenRectForFocusObject(object) {
        if (!object || !camera) return null;
        const halfW = focusHalfWidthAtCurrentScale(object);
        const halfH = focusHalfHeightAtCurrentScale(object);
        const corners = [
            projectWorldToScreen(object.position.x - halfW, object.position.y + halfH, object.position.z),
            projectWorldToScreen(object.position.x + halfW, object.position.y + halfH, object.position.z),
            projectWorldToScreen(object.position.x - halfW, object.position.y - halfH, object.position.z),
            projectWorldToScreen(object.position.x + halfW, object.position.y - halfH, object.position.z),
        ];
        return {
            left: Math.min(...corners.map((corner) => corner.x)),
            right: Math.max(...corners.map((corner) => corner.x)),
            top: Math.min(...corners.map((corner) => corner.y)),
            bottom: Math.max(...corners.map((corner) => corner.y)),
        };
    }

    function unionScreenRects(rects) {
        const valid = rects.filter(Boolean);
        if (valid.length === 0) return null;
        return {
            left: Math.min(...valid.map((rect) => rect.left)),
            right: Math.max(...valid.map((rect) => rect.right)),
            top: Math.min(...valid.map((rect) => rect.top)),
            bottom: Math.max(...valid.map((rect) => rect.bottom)),
        };
    }

    function focusViewportState() {
        const distance = camera && controls
            ? camera.position.distanceTo(controls.target)
            : 280;
        const verticalFovRadians = camera?.fov
            ? camera.fov * (Math.PI / 180)
            : Math.PI / 3;
        const band = measureFocusUsableBand();
        return {
            distance,
            verticalFovRadians,
            viewportHeight: band.viewportHeight,
            usableHeightPx: band.usableHeightPx,
        };
    }

    function focusCompositionFor(centerObject, neighborIdsOrdered, edges) {
        if (!centerObject) return null;
        const objectsById = new Map(
            activeObjects().map((object) => [object.userData.id, object]),
        );
        objectsById.set(centerObject.userData.id, centerObject);
        const similarities = new Map(
            edges.map((edge) => [
                edge.sourceId === centerObject.userData.id
                    ? edge.targetId
                    : edge.sourceId,
                edge.similarity,
            ]),
        );
        const relatedObjects = neighborIdsOrdered
            .map((id) => objectsById.get(id))
            .filter(Boolean);
        const relatedBaseHalfHeight = relatedObjects.reduce((max, object) => (
            Math.max(max, object.userData.fitHalfHeight ?? meshHalfHeight)
        ), 0) || (centerObject.userData.fitHalfHeight ?? meshHalfHeight);
        const presentation = focusPresentationForViewport({
            ...focusViewportState(),
            neighborCount: neighborIdsOrdered.length,
            baseHalfHeight: centerObject.userData.fitHalfHeight ?? meshHalfHeight,
            relatedBaseHalfHeight,
        });
        const { center: focusScale, related: relatedScale } = focusScalePolicy(
            presentation.centerScale,
            presentation.relatedScale,
        );
        const relatedHalfWidth = relatedObjects.reduce((max, object) => (
            Math.max(max, object.userData.fitHalfWidth ?? meshHalfWidth)
        ), 0) * relatedScale || (centerObject.userData.fitHalfWidth ?? meshHalfWidth) * relatedScale;
        const relatedHalfHeight = relatedObjects.reduce((max, object) => (
            Math.max(max, object.userData.fitHalfHeight ?? meshHalfHeight)
        ), 0) * relatedScale || (centerObject.userData.fitHalfHeight ?? meshHalfHeight) * relatedScale;
        const layout = layoutFocusColumn(
            centerObject.position,
            neighborIdsOrdered,
            similarities,
            {
                focusHalfWidth: (centerObject.userData.fitHalfWidth ?? meshHalfWidth) * focusScale,
                focusHalfHeight: (centerObject.userData.fitHalfHeight ?? meshHalfHeight) * focusScale,
                relatedHalfWidth,
                relatedHalfHeight,
                columnGap: presentation.columnGap,
                rowGap: presentation.rowGap,
                distanceSpan: presentation.distanceSpan,
            },
        );
        const targets = new Map([
            [centerObject.userData.id, {
                position: layout.focusPosition,
                scale: focusScale,
                halfWidth: (centerObject.userData.fitHalfWidth ?? meshHalfWidth) * focusScale,
                halfHeight: (centerObject.userData.fitHalfHeight ?? meshHalfHeight) * focusScale,
            }],
            ...layout.neighbors.map((item) => {
                const object = objectsById.get(item.id);
                return [item.id, {
                    position: item.position,
                    scale: relatedScale,
                    halfWidth: (object?.userData?.fitHalfWidth ?? meshHalfWidth) * relatedScale,
                    halfHeight: (object?.userData?.fitHalfHeight ?? meshHalfHeight) * relatedScale,
                }];
            }),
        ]);
        return { layout, targets, objectsById, badgePad: presentation.badgePad };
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
            const positionTween = motion.tween(object.position, {
                x: target.position.x,
                y: target.position.y,
                z: target.position.z,
            }, { durationMs: duration, ease: MOTION.focusEase });
            objectPositionTweens.push(positionTween);
            const scaleTween = motion.tween(object.scale, { x: scale.x, y: scale.y, z: scale.z }, {
                durationMs: duration,
                ease: MOTION.focusEase,
            });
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
            const scaleTween = motion.tween(object.scale, {
                x: baseScale.x,
                y: baseScale.y,
                z: baseScale.z,
            }, { durationMs: duration, ease: MOTION.focusEase });
            objectPositionTweens.push(scaleTween);
        });
        return composition;
    }

    function buildFocusHighlight(centerId) {
        const visibleIds = focusVisibleIds
            ?? (
                isBeamsVideoLayout()
                    ? videoMeshes.map((mesh) => mesh.userData.id)
                    : activeObjects().map((object) => object.userData.id)
            );
        const threshold = isBeamsVideoLayout()
            ? viewSettingsFor('video', '3d').similarityThreshold
            : Number(similarityThresholdSlider.value);
        const edges = isBeamsVideoLayout()
            ? (similarityEdgesByRepresentation.video ?? [])
            : activeSimilarityEdges();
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

        updateHoverDetailHud(object);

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
        hideFocusRelatedHeader();
        if (focusNeighborIds.length > 0) {
            fadeFocusRelatedHeaderIn({ delay: FOCUS_TRANSITION_DURATION });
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
        dismissFocusOverlays({ animate });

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
                const scaleTween = motion.tween(object.scale, {
                    x: baseScale.x,
                    y: baseScale.y,
                    z: baseScale.z,
                }, { durationMs: FOCUS_TRANSITION_DURATION, ease: MOTION.focusEase });
                objectPositionTweens.push(scaleTween);
            }
        });
        if (restoreCamera) {
            restoreCameraFromFocusSnapshot(cameraSnapshot, {
                animate: true,
                duration: FOCUS_TRANSITION_DURATION,
            });
        }
        const completionTween = motion.tween({ progress: 0 }, { progress: 1 }, {
            durationMs: FOCUS_TRANSITION_DURATION,
            ease: MOTION.focusEase,
            onComplete: finishExit,
        });
        focusOpacityTweens.push(completionTween);
        applyControlPolicy(viewState.layout);
        updateCrosshairVisibility();
        updateHoverDetailHud(null);
    }

    function applyLabelHoverState(object) {
        if (!object || isBeamsKeywordLayout()) {
            hoverHighlight = null;
            renderSimilarityHighlights();
            return;
        }
        if (isBeamsVideoLayout()) {
            if (object.userData.kind === 'label') {
                hoverHighlight = beamsVideoKeywordHoverContext(
                    object.userData.id,
                    videoMeshes.map((mesh) => mesh.userData.instanceId),
                    Number(similarityDimSlider.value),
                );
                renderSimilarityHighlights();
                return;
            }
            hoverHighlight = null;
            renderSimilarityHighlights();
            return;
        }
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
        if (shell) {
            stopPileTweens();
            if (openPile) shell.onPile(null);
            openPile = beforePile = pileHover = null;
            pileLabels.clear();
            pileCards.clear();
            delete renderer.domElement.dataset.piles;
            delete renderer.domElement.dataset.expandedPile;
        }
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
        videoMeshes.forEach((mesh) => {
            disposeColorizeOverlay(mesh);
            scene.remove(mesh);
            if (shell) {
                mesh.userData.fanTween?.kill();
                mesh.userData.fanRoll?.kill();
                mesh.userData.hoverBounce?.kill();
                tiltedCards.delete(mesh);
                mesh.material.dispose();
            }
        });
        labelSprites.forEach((sprite) => {
            const back = sprite.userData.folderBack;
            if (back) {
                scene.remove(back);
                back.material.map?.dispose();
                back.material.dispose();
            }
            scene.remove(sprite);
            sprite.material.map?.dispose();
            sprite.material.dispose();
        });
        videoMeshes = [];
        labelSprites = [];
    }

    function sceneCanvasPixelRatio() {
        return canvasPixelRatio(globalThis.devicePixelRatio, 2);
    }

    function configureCanvasTexture(texture) {
        texture.generateMipmaps = false;
        texture.minFilter = THREE.LinearFilter;
        texture.magFilter = THREE.LinearFilter;
        texture.needsUpdate = true;
        return texture;
    }

    function placeholderTextureForVideo(videoId) {
        if (placeholderTexturesById.has(videoId)) {
            return placeholderTexturesById.get(videoId);
        }
        const record = thumbnailPlaceholdersById.get(videoId);
        if (typeof record?.jpegBase64 !== 'string' || !record.jpegBase64) return null;
        const image = new Image();
        const texture = new THREE.Texture(image);
        configureCanvasTexture(texture);
        image.onload = () => {
            texture.needsUpdate = true;
        };
        image.src = `data:image/jpeg;base64,${record.jpegBase64}`;
        placeholderTexturesById.set(videoId, texture);
        return texture;
    }

    function meshTintColorForVideo(videoId) {
        const tint = meshTintFromImageplotMeans(pixelFeaturesById.get(videoId));
        return new THREE.Color(tint.r, tint.g, tint.b);
    }

    function isBeamsVideoLayout() {
        return viewState.representation === 'beams' && viewState.layout === 'video';
    }

    function isBeamsKeywordLayout() {
        return viewState.representation === 'beams' && viewState.layout === 'keyword';
    }

    function objectLayoutId(object) {
        return object.userData.instanceId ?? object.userData.id;
    }

    function layoutSizeForObject(object) {
        try {
            const extents = fitExtentsForUserData(object.userData);
            return {
                width: extents.halfWidth * 2,
                height: extents.halfHeight * 2,
            };
        } catch {
            return {
                width: (object.userData.fitHalfWidth ?? meshHalfWidth) * 2,
                height: (object.userData.fitHalfHeight ?? meshHalfHeight) * 2,
            };
        }
    }

    function fitHalvesForObject(object) {
        const size = layoutSizeForObject(object);
        return {
            halfWidth: size.width / 2,
            halfHeight: size.height / 2,
        };
    }

    function layoutSourceNodes(layout = viewState.layout) {
        if (representationUsesLabelNodes(viewState.representation) || isTaxonomyLayout(layout)) {
            return filteredLabels;
        }
        if (isXyAxisLayout(layout)) {
            const axes = readPixelXyAxes(localAxisStorage ?? getBrowserStorage(), pixelFeatureNames);
            if (shell) applyRankedXyCoordinates(filteredVideos, axes);
            else applyXyCoordinates(filteredVideos, axes.x, axes.y);
        }
        return filteredVideos;
    }

    function pickableObjects() {
        const records = activeObjects().filter((object) => {
            if (!object.visible || object.userData.focusPickable === false) return false;
            if (isPileView() && openPile) {
                return object.userData.kind === 'video' && object.userData.pile === openPile;
            }
            if (
                focusActive
                && isBeamsVideoLayout()
                && object.userData.kind === 'label'
            ) {
                return false;
            }
            return true;
        });
        if (isPileView() && !openPile) {
            records.push(...labelSprites.map(label => label.userData.folderBack).filter(back => back?.visible));
        }
        return records;
    }

    function pointerHits() {
        // An enlarged card should not capture the pointer over neighbouring cells.
        const gridThumbnail = viewState.layout === '2d-grid' && highlightedMesh?.userData.kind === 'video';
        const enlarged = shell && (viewState.layout === 'xy-axis' || gridThumbnail) ? highlightedMesh : null;
        const displayScale = enlarged?.scale.clone();
        if (enlarged) {
            enlarged.scale.copy(enlarged.userData.baseScale);
            enlarged.updateMatrixWorld(true);
        }
        const hits = raycaster.intersectObjects(pickableObjects());
        if (enlarged) {
            enlarged.scale.copy(displayScale);
            enlarged.updateMatrixWorld(true);
        }
        return hits.filter(({object, uv}) => {
            if (!object.userData.pocketOwner || !uv) return true;
            return uv.x > .025 && uv.x < .975 && uv.y > .045
                && (uv.y < .76 || (uv.y < .95 && uv.x < .38));
        });
    }

    function matchingVideoStacks(itemSizes) {
        const stacks = {};
        filteredLabels.forEach((label) => {
            const matching = matchingVideosForLabel(label, videos);
            stacks[label.id] = matching.map((video) => {
                const size = itemSizes?.get?.(video.id) ?? itemSizes?.[video.id];
                return {
                    id: video.id,
                    videoId: video.id,
                    width: Number.isFinite(size?.width) && size.width > 0
                        ? size.width
                        : meshHalfWidth * 2,
                    height: Number.isFinite(size?.height) && size.height > 0
                        ? size.height
                        : meshHalfHeight * 2,
                };
            });
        });
        return stacks;
    }

    function layoutSeedPositions() {
        const nodes = layoutSourceNodes();
        try {
            return layoutNodes(
                nodes,
                viewState.layout,
                layoutOptionsFor(viewState.layout),
            );
        } catch (error) {
            debugLog('Unable to seed layout positions', {
                layout: viewState.layout,
                message: error.message,
            });
            return [];
        }
    }

    function applySeededLayoutPositions() {
        const positionsById = new Map(
            layoutSeedPositions().map((item) => [item.id, item.position]),
        );
        activeObjects().forEach((object) => {
            const target = positionsById.get(objectLayoutId(object));
            if (!target) {
                if (isBeamsVideoLayout() && object.userData.kind === 'video') {
                    object.visible = false;
                }
                return;
            }
            object.visible = true;
            object.position.set(target.x, target.y, target.z);
        });
    }

    function imageAspectFromSource(source) {
        const width = source?.naturalWidth ?? source?.videoWidth ?? source?.width;
        const height = source?.naturalHeight ?? source?.videoHeight ?? source?.height;
        if (!Number.isFinite(width) || !Number.isFinite(height) || height <= 0) return null;
        return width / height;
    }

    function applyVideoMeshWorldScale(
        mesh,
        worldScalar = mesh.userData.worldScalar,
        { updateLayoutFit = true } = {},
    ) {
        const unitScale = mesh.userData.unitScale ?? new THREE.Vector3(1, 1, 1);
        const scalar = Number.isFinite(worldScalar) && worldScalar > 0
            ? worldScalar
            : 1;
        mesh.userData.unitScale = unitScale;
        mesh.userData.worldScalar = scalar;
        mesh.userData.baseScale = unitScale.clone().multiplyScalar(scalar);
        mesh.userData.fitHalfWidth = meshHalfWidth * mesh.userData.baseScale.x;
        mesh.userData.fitHalfHeight = meshHalfHeight * mesh.userData.baseScale.y;
        if (updateLayoutFit) {
            mesh.userData.layoutWorldScalar = scalar;
            mesh.userData.layoutFitHalfWidth = mesh.userData.fitHalfWidth;
            mesh.userData.layoutFitHalfHeight = mesh.userData.fitHalfHeight;
        } else if (!Number.isFinite(mesh.userData.layoutFitHalfWidth)) {
            const layoutScalar = Number.isFinite(mesh.userData.layoutWorldScalar)
                && mesh.userData.layoutWorldScalar > 0
                ? mesh.userData.layoutWorldScalar
                : scalar;
            mesh.userData.layoutFitHalfWidth = meshHalfWidth * unitScale.x * layoutScalar;
            mesh.userData.layoutFitHalfHeight = meshHalfHeight * unitScale.y * layoutScalar;
        }
        if (focusActive && mesh.userData.focusBaseScale) {
            const focusScalar = mesh.userData.focusBaseScale.y / (unitScale.y || 1);
            mesh.userData.focusBaseScale = unitScale.clone().multiplyScalar(focusScalar);
            mesh.scale.copy(mesh.userData.focusBaseScale);
            return;
        }
        if (!focusActive && !focusTransitioning) {
            mesh.scale.copy(mesh.userData.baseScale);
        }
    }

    function presentHoverFocusScale(mesh) {
        if (!mesh) return;
        if (focusActive) {
            if (mesh === hoveredMesh) {
                mesh.scale.copy(
                    mesh.userData.focusBaseScale ?? mesh.userData.baseScale,
                ).multiplyScalar(1.12);
            }
            return;
        }
        if (mesh === highlightedMesh) {
            const xyHover = shell && viewState.layout === 'xy-axis';
            const embeddingScale = embeddingThumbnailHoverScale(viewState.representation, viewState.layout);
            if (xyHover || embeddingScale) mesh.userData.hoverBounce?.kill();
            mesh.scale.copy(mesh.userData.baseScale).multiplyScalar(xyHover ? 2.5 : embeddingScale ?? 1.2);
        }
    }

    function applyVideoMeshAspect(mesh, source, {
        updateLayoutFit = true,
        presentHoverScale = true,
    } = {}) {
        const imageAspect = imageAspectFromSource(source);
        if (imageAspect == null) return;
        const next = unitScaleForImageAspect(imageAspect, meshHalfWidth / meshHalfHeight);
        mesh.userData.unitScale = new THREE.Vector3(next.x, next.y, next.z);
        if (updateLayoutFit) {
            const layoutScalar = Number.isFinite(mesh.userData.layoutWorldScalar)
                && mesh.userData.layoutWorldScalar > 0
                ? mesh.userData.layoutWorldScalar
                : (mesh.userData.thumbnailScale ?? 1);
            mesh.userData.layoutFitHalfWidth = meshHalfWidth * next.x * layoutScalar;
            mesh.userData.layoutFitHalfHeight = meshHalfHeight * next.y * layoutScalar;
        }
        applyVideoMeshWorldScale(mesh, mesh.userData.worldScalar, { updateLayoutFit: false });
        if (presentHoverScale) {
            presentHoverFocusScale(mesh);
        }
    }

    const thumbnails = new Map();
    function thumbnailTexture(video) {
        let texture = thumbnails.get(video.id);
        if (!texture) {
            texture = new THREE.TextureLoader().load(video.thumbnailPath);
            texture.anisotropy = Math.min(4, renderer.capabilities.getMaxAnisotropy());
            thumbnails.set(video.id, texture);
        }
        return texture;
    }

    let clipGeometry;

    function videoPlacements() {
        let placements;
        if (isPileView()) {
            const catalog = new Map();
            for (const label of filteredLabels) {
                const matching = matchingVideosForLabel(label, filteredVideos);
                if (matching.length) catalog.set(label.id, matching);
            }
            placements = [...catalog].flatMap(([id, list]) => list.map(video => ({
                video, instanceId: id + ':' + video.id,
            })));
        } else if (isBeamsVideoLayout()) {
            const result = layoutBeams(filteredLabels, layoutOptionsFor('video'));
            const videosById = new Map(videos.map((video) => [video.id, video]));
            placements = result.stackItems
                .map((item) => ({
                    video: videosById.get(item.videoId),
                    instanceId: item.id,
                }))
                .filter((placement) => placement.video);
        } else {
            placements = filteredVideos.map((video) => ({
                video,
                instanceId: null,
            }));
        }

        return placements;
    }

    function createVideoMeshes(placements = videoPlacements()) {
        clipGeometry ??= new THREE.PlaneGeometry(meshHalfWidth * 2, meshHalfHeight * 2);
        const thumbnailScale = settingsForView().thumbnailScale;
        placements.forEach(({ video, instanceId }) => {
            const material = new THREE.MeshBasicMaterial({
                color: meshTintColorForVideo(video.id),
                map: placeholderTextureForVideo(video.id),
                side: THREE.DoubleSide,
                transparent: true,
                opacity: 1,
                depthTest: true,
                depthWrite: false // Disable depth writing to prevent z-fighting
            });
            const mesh = new THREE.Mesh(clipGeometry, material);
            mesh.scale.setScalar(thumbnailScale);
            mesh.userData = {
                ...video,
                kind: 'video',
                instanceId,
                unitScale: new THREE.Vector3(1, 1, 1),
                worldScalar: thumbnailScale,
                layoutWorldScalar: thumbnailScale,
                baseScale: mesh.scale.clone(),
                fitHalfWidth: meshHalfWidth * thumbnailScale,
                fitHalfHeight: meshHalfHeight * thumbnailScale,
                layoutFitHalfWidth: meshHalfWidth * thumbnailScale,
                layoutFitHalfHeight: meshHalfHeight * thumbnailScale,
            };
            attachColorizeOverlay(mesh);

            if (shell) {
                const texture = thumbnailTexture(video);
                mesh.userData.thumbnailTexture = texture;
                mesh.userData.pileRotation = 0;
                const image = texture.image || THREE.Cache.get(`image:${video.thumbnailPath}`);
                if (image) applyVideoMeshAspect(mesh, image);
                if (texture.image) {
                    mesh.userData.textureReady = true;
                    mesh.material.map = texture;
                    mesh.material.color.set(0xffffff);
                }
                if (instanceId) {
                    const id = instanceId.split(':')[0];
                    mesh.userData.pile = id;
                    if (!pileCards.has(id)) pileCards.set(id, []);
                    pileCards.get(id).push(mesh);
                }
            } else new THREE.TextureLoader().load(video.thumbnailPath,
                (texture) => {
                    mesh.userData.thumbnailTexture = texture;
                    applyVideoMeshAspect(mesh, texture.image);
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

            videoMeshes.push(mesh);
            scene.add(mesh);
        });
        syncColorizeOverlays();
        if (!shell) applySeededLayoutPositions();
        debugLog(`Created ${videoMeshes.length} video meshes.`);
    }

    function createPocketTexture(label, back, fontSize = labelTextSize) {
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        const tag = (shell.pileStyle ?? pileLookDefaults).pileTheme !== 'folder';
        const width = (tag ? 4.7 : 5.2) * fontSize;
        const height = (back ? 3.42 : tag ? 1.12 : 1.51) * fontSize;
        const ratio = sceneCanvasPixelRatio();
        canvas.width = Math.ceil(width * ratio);
        canvas.height = Math.ceil(height * ratio);
        context.scale(ratio, ratio);
        const color = getCategoryColor(label.categoryCode);
        drawPocket(context, width, height, color, (shell.pileStyle ?? pileLookDefaults).folderColor, {back, tag});
        if (!back) {
            context.font = `550 ${fontSize * .94}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
            context.fillStyle = '#eee6d9';
            context.shadowColor = color;
            context.shadowBlur = fontSize * .13;
            context.textBaseline = 'middle';
            context.textAlign = 'center';
            context.fillText(label.text, width / 2, height * .53, width - fontSize * .65);
        }
        return configureCanvasTexture(new THREE.CanvasTexture(canvas));
    }

    function createLabelTexture(label, fontSize = labelTextSize) {
        if (isPileView()) return createPocketTexture(label, false, fontSize);
        const ratio = sceneCanvasPixelRatio();
        if (shell) {
            const font = `600 ${fontSize}px system-ui, sans-serif`;
            const { canvas, ...ink } = makeLabelInk(label.text, font, fontSize, ratio);
            const texture = configureCanvasTexture(new THREE.CanvasTexture(canvas));
            texture.colorSpace = THREE.NoColorSpace;
            texture.userData.ink = ink;
            return texture;
        }
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        const padding = 22;
        const font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
        context.font = font;
        const textWidth = Math.ceil(context.measureText(label.text).width);
        canvas.width = Math.ceil((textWidth + padding * 2) * ratio);
        canvas.height = Math.ceil((fontSize + padding * 2) * ratio);
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        context.font = font;
        context.shadowColor = 'rgba(0, 0, 0, 0.88)';
        context.shadowBlur = 10;
        context.shadowOffsetY = 1;
        context.fillStyle = getCategoryColor(label.categoryCode);
        context.textBaseline = 'alphabetic';
        context.fillText(label.text, padding, fontSize + padding / 2);
        return configureCanvasTexture(new THREE.CanvasTexture(canvas));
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
        const fontSize = 24;
        const padding = 6;
        const ratio = sceneCanvasPixelRatio();
        const text = Number(similarity).toFixed(3);
        const font = `700 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        context.font = font;
        const width = Math.ceil(context.measureText(text).width) + padding * 2;
        const height = fontSize + padding * 2;
        canvas.width = Math.ceil(width * ratio);
        canvas.height = Math.ceil(height * ratio);
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        context.font = font;
        context.fillStyle = 'rgba(16, 18, 24, 0.94)';
        context.fillRect(0, 0, width, height);
        context.strokeStyle = 'rgba(255, 255, 255, 0.72)';
        context.lineWidth = 1.5;
        context.strokeRect(0.75, 0.75, width - 1.5, height - 1.5);
        context.fillStyle = '#ffffff';
        context.textBaseline = 'middle';
        context.fillText(text, padding, height / 2);
        return configureCanvasTexture(new THREE.CanvasTexture(canvas));
    }

    function createBeamsHeaderTexture(
        header,
        titleFontSize = settingsForView().beamsTitleSize ?? 24,
    ) {
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        const padding = 12;
        const ratio = sceneCanvasPixelRatio();
        const subtitleFontSize = Math.max(12, Math.round(titleFontSize * (13 / 22)));
        const titleFont = `700 ${titleFontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        const subtitleFont = `500 ${subtitleFontSize}px ui-monospace, SFMono-Regular, Menlo, monospace`;
        context.font = titleFont;
        const title = `${header.code} ${header.nameZh}`;
        const subtitle = shell?.language === 'zh-Hant' ? '' : header.nameEn;
        const width = Math.max(
            context.measureText(title).width,
            (context.font = subtitleFont, context.measureText(subtitle).width),
        );
        canvas.width = Math.ceil((width + padding * 2) * ratio);
        canvas.height = Math.ceil((titleFontSize + subtitleFontSize + padding * 2) * ratio);
        context.scale(ratio, ratio);
        context.font = titleFont;
        context.fillStyle = 'rgba(231, 233, 237, 0.94)';
        context.fillText(title, padding, padding + titleFontSize);
        context.font = subtitleFont;
        context.fillStyle = 'rgba(201, 206, 214, 0.94)';
        context.fillText(
            subtitle,
            padding,
            padding + titleFontSize + subtitleFontSize + 3,
        );
        return configureCanvasTexture(new THREE.CanvasTexture(canvas));
    }

    function renderBeamsHeaders(headers) {
        clearBeamsHeaders();
        if (!isTaxonomyLayout(viewState.layout) || !beamsHeaderGroup) return;
        const titleSize = settingsForView().beamsTitleSize ?? 24;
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
            const spriteWidth = aspect * height;
            const columnLeft = Number.isFinite(header.left)
                ? header.left
                : header.position.x - header.width / 2;
            sprite.scale.set(spriteWidth, height, 1);
            sprite.position.set(
                columnLeft + spriteWidth / 2,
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

    function clearXyAxisOverlay() {
        if (!xyAxisGroup) {
            xyAxisOverlayItems = [];
            return;
        }
        xyAxisOverlayItems.forEach((object) => {
            xyAxisGroup.remove(object);
            object.geometry?.dispose?.();
            object.material?.map?.dispose?.();
            object.material?.dispose?.();
        });
        xyAxisOverlayItems = [];
        while (xyAxisGroup.children.length > 0) {
            xyAxisGroup.remove(xyAxisGroup.children[0]);
        }
    }

    const xyAxisFontSize = 13;

    function createXyOverlayTexture(text, { fontSize, muted }) {
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        const padding = 6;
        const ratio = sceneCanvasPixelRatio();
        const font = `400 ${fontSize}px ui-monospace, SFMono-Regular, Menlo, sans-serif`;
        context.font = font;
        const width = Math.ceil(context.measureText(text).width) + padding * 2;
        const height = fontSize + padding * 2;
        canvas.width = Math.ceil(width * ratio);
        canvas.height = Math.ceil(height * ratio);
        context.setTransform(ratio, 0, 0, ratio, 0, 0);
        context.font = font;
        context.fillStyle = muted ? 'rgba(201, 206, 214, 0.92)' : '#e7e9ed';
        context.textBaseline = 'middle';
        context.fillText(text, padding, height / 2);
        return configureCanvasTexture(new THREE.CanvasTexture(canvas));
    }

    function addXyOverlayLine(start, end, opacity = .85) {
        const geometry = new THREE.BufferGeometry().setFromPoints([
            new THREE.Vector3(start.x, start.y, start.z ?? 0),
            new THREE.Vector3(end.x, end.y, end.z ?? 0),
        ]);
        const line = new THREE.Line(
            geometry,
            new THREE.LineBasicMaterial({
                color: 0xc9ced6,
                transparent: true,
                opacity,
                depthTest: false,
            }),
        );
        line.renderOrder = -2;
        xyAxisGroup.add(line);
        xyAxisOverlayItems.push(line);
    }

    function addXyOverlaySprite(label, position, { muted = false, dx = 0, dy = 0 } = {}) {
        const fontSize = xyAxisFontSize;
        const texture = createXyOverlayTexture(label, { fontSize, muted });
        const material = new THREE.SpriteMaterial({
            map: texture,
            transparent: true,
            depthTest: false,
            depthWrite: false,
        });
        const sprite = new THREE.Sprite(material);
        const aspect = texture.image.width / texture.image.height;
        const height = fontSize * 0.9;
        sprite.scale.set(aspect * height, height, 1);
        sprite.position.set(position.x, position.y, position.z ?? 0);
        sprite.renderOrder = -1;
        if (shell) sprite.userData.screenAxis = {x:position.x,y:position.y,dx,dy,aspect,fontSize,label};
        xyAxisGroup.add(sprite);
        xyAxisOverlayItems.push(sprite);
        return sprite;
    }

    function renderXyAxisOverlay(positions, nodes) {
        clearXyAxisOverlay();
        if (!isXyAxisLayout(viewState.layout) || !xyAxisGroup) {
            return [];
        }
        const axes = readPixelXyAxes(localAxisStorage ?? getBrowserStorage(), pixelFeatureNames);
        if (shell) {
            const {xyFrame: frame,halfHeight,halfWidth} = layoutOptionsFor('xy-axis');
            const left = -frame.width / 2;
            const right = -left;
            const bottom = -frame.height / 2;
            const top = -bottom;
            const xTicks = rankedFeatureTicks(nodes, axes.x);
            const yTicks = rankedFeatureTicks(nodes, axes.y);
            const metric = new Intl.NumberFormat(shell.language, {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
            });
            const caption = value => value === null ? '—' : metric.format(value);
            for (let i = 0; i <= 4; i += 1) {
                const x = left + frame.width * i / 4;
                const y = bottom + frame.height * i / 4;
                addXyOverlayLine({ x, y: bottom }, { x, y: top }, i === 0 ? .64 : .19);
                addXyOverlayLine({ x: left, y }, { x: right, y }, i === 0 ? .64 : .19);
                const endpoint = i === 0 || i === 4;
                const xLabel = addXyOverlaySprite(caption(xTicks[i]), { x, y: bottom },
                    { muted: !endpoint, dy: -20 });
                const yLabel = addXyOverlaySprite(caption(yTicks[i]), { x: left, y },
                    { muted: !endpoint, dx: -5 });
                xLabel.center.x = .5;
                yLabel.center.x = 1;
            }
            addXyOverlaySprite(shell.xyLabels?.x || 'X', {x:0,y:bottom}, {dy:-43});
            const yTitle=addXyOverlaySprite(shell.xyLabels?.y || 'Y', {x:left,y:top}, {dy:22});
            yTitle.center.x=0;
            return [
                {x:left,y:top,z:0,halfWidth:Math.max(halfWidth * 2, 45),halfHeight:42},
                {x:right,y:bottom,z:0,halfWidth:Math.max(halfWidth * 2, 45),halfHeight:Math.max(halfHeight * 2, 42)},
            ];
        }
        const overlay = xyAxisOverlayGeometry(positions, {
            xCaption: pixelXyAxisLabel(axes.x),
            yCaption: pixelXyAxisLabel(axes.y),
            xTicks: featureTickValues(nodes, axes.x),
            yTicks: featureTickValues(nodes, axes.y),
        });
        if (!overlay) {
            return [];
        }
        addXyOverlayLine(overlay.xLine.start, overlay.xLine.end);
        addXyOverlayLine(overlay.yLine.start, overlay.yLine.end);
        overlay.xTicks.forEach((tick) => {
            addXyOverlayLine(tick.start, tick.end);
            addXyOverlaySprite(tick.label, tick.position);
        });
        overlay.yTicks.forEach((tick) => {
            addXyOverlayLine(tick.start, tick.end);
            addXyOverlaySprite(tick.label, tick.position);
        });
        addXyOverlaySprite(overlay.xCaption.label, overlay.xCaption.position, {
            muted: true,
        });
        addXyOverlaySprite(overlay.yCaption.label, overlay.yCaption.position, {
            muted: true,
        });
        return overlay.fitItems;
    }

    function fadeBeamsHeadersIn({ delay = 0, duration = MOTION.fadeMs } = {}) {
        if (beamsHeaderSprites.length === 0) return;
        stopBeamsHeaderTweens();
        beamsHeaderSprites.forEach((sprite) => {
            sprite.material.opacity = 0;
            const tween = motion.tween(sprite.material, { opacity: 1 }, {
                durationMs: duration,
                delayMs: delay,
                ease: MOTION.fadeEase,
            });
            beamsHeaderTweens.push(tween);
        });
    }

    function labelSpriteHeight(fontSize = labelTextSize) {
        return defaultLabelSpriteHeight * (fontSize / defaultLabelFontSize);
    }

    function createLabelSprites(rows = filteredLabels) {
        rows.forEach((label) => {
            const texture = createLabelTexture(label);
            const material = new THREE.SpriteMaterial({
                map: texture,
                transparent: true,
                depthTest: false,
                depthWrite: false,
            });
            const sprite = new THREE.Sprite(material);
            const aspect = texture.userData.ink?.aspect ?? texture.image.width / texture.image.height;
            const height = labelSpriteHeight();
            sprite.scale.set(aspect * height, height, 1);
            sprite.userData = {
                ...label,
                kind: 'label',
                aspect,
                baseScale: sprite.scale.clone(),
                fitHalfWidth: (aspect * height) / 2,
                fitHalfHeight: height / 2,
                layoutFitHalfWidth: (aspect * height) / 2,
                layoutFitHalfHeight: height / 2,
            };
            if (shell) {
                sprite.userData.textureSize = labelTextSize;
                sprite.userData.phase = stableUnit(label.id, 91) * 7;
                sprite.userData.speed = 0.6 + stableUnit(label.id, 44) * 1.1;
                sprite.userData.jitter = 0;
                if (isPileView()) pileLabels.set(label.id, sprite);
                else configureLivingLabel(sprite);
            }
            labelSprites.push(sprite);
            scene.add(sprite);
        });
        if (!shell) applySeededLayoutPositions();
        debugLog(`Created ${labelSprites.length} label sprites.`);
    }

    function applyThumbnailGeometry(scale) {
        videoMeshes.forEach((mesh) => {
            mesh.userData.thumbnailScale = scale;
            applyVideoMeshWorldScale(mesh, scale);
        });
    }

    function applyThumbnailScale(value, { relayout = true } = {}) {
        if (viewState.representation === 'label' || isBeamsKeywordLayout()) return;
        const scale = updateActiveViewSetting('thumbnailScale', value);
        applyThumbnailGeometry(scale);
        if (relayout) {
            transformView(viewState.layout, { animate: false, fitAnimate: false });
        }
    }

    function resizeLabelSpritesToSize(nextSize) {
        labelTextSize = nextSize;
        labelSprites.forEach((sprite) => {
            const pocket = isPileView() ? `${shell.pileStyle.pileTheme}:${shell.pileStyle.folderColor}` : '';
            if (shell && sprite.userData.textureSize === nextSize && sprite.userData.pocket === pocket) return;
            sprite.userData.textureSize = nextSize;
            sprite.userData.pocket = pocket;
            const previousTexture = sprite.material.map;
            const texture = createLabelTexture(sprite.userData);
            const aspect = texture.userData.ink?.aspect ?? texture.image.width / texture.image.height;
            const height = labelSpriteHeight();
            sprite.material.map = texture;
            if (texture.userData.ink && sprite.userData.wordUniforms) updateLabelInkLayout(sprite);
            sprite.material.needsUpdate = true;
            previousTexture?.dispose();
            sprite.scale.set(aspect * height, height, 1);
            sprite.userData.aspect = aspect;
            sprite.userData.baseScale = sprite.scale.clone();
            sprite.userData.fitHalfWidth = (aspect * height) / 2;
            sprite.userData.fitHalfHeight = height / 2;
            sprite.userData.layoutFitHalfWidth = sprite.userData.fitHalfWidth;
            sprite.userData.layoutFitHalfHeight = sprite.userData.fitHalfHeight;
        });
    }

    function applyScreenRelativeObjectScales(
        distance = camera && controls
            ? camera.position.distanceTo(controls.target)
            : 0,
    ) {
        // Public grid positions are packed and fitted using the final tile
        // sizes. Resizing tiles independently after Fit can cross cell edges.
        if (shell && viewState.layout === '2d-grid') return;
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
        const xyScale = shell && viewState.layout === 'xy-axis' ? (shell.xyBottom ? 1.24 : 1.85) : 1;
        const scatter = similarityDensity(viewState.layout, settings);
        const globeFactor = shell && viewState.layout === '3d' && viewState.representation !== 'label'
            ? responsiveGlobeThumbnailFactor(innerWidth) : 1;
        const thumbnailHeight = worldHeightForScreenPixels(
            thumbnailBaseScreenPixels * settings.thumbnailScale * xyScale * globeFactor * (scatter?.thumbnailFactor ?? 1),
            distance,
            fov,
            viewportHeight,
        );
        if (thumbnailHeight > 0) {
            const thumbnailScale = thumbnailHeight / (meshHalfHeight * 2);
            videoMeshes.forEach((mesh) => {
                mesh.userData.thumbnailScale = settings.thumbnailScale;
                applyVideoMeshWorldScale(mesh, thumbnailScale, { updateLayoutFit: false });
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
            stampLayoutFitExtents(sprite.userData);
            const aspect = sprite.userData.aspect
                ?? (sprite.userData.layoutFitHalfWidth / sprite.userData.layoutFitHalfHeight);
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
        if (!representationUsesLabelNodes(viewState.representation)) return;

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
        if (viewState.representation === 'ui-kit' || isEmptyLayout(viewState.layout)) {
            clearXyAxisOverlay();
            return;
        }
        if (isBeamsVideoLayout()) {
            createLabelSprites();
            createVideoMeshes();
        } else if (representationUsesLabelNodes(viewState.representation)) {
            createLabelSprites();
        } else {
            createVideoMeshes();
        }
        sortActiveObjects();
    }

    function activeObjects() {
        if (isBeamsVideoLayout()) return [...labelSprites, ...videoMeshes];
        if (representationUsesLabelNodes(viewState.representation)) return labelSprites;
        return videoMeshes;
    }

    function sortActiveObjects() {
        const cameraPosition = camera.position;
        const objects = activeObjects();
        objects.sort((a, b) => {
            const distanceA = a.position.distanceToSquared(cameraPosition);
            const distanceB = b.position.distanceToSquared(cameraPosition);
            return distanceB - distanceA;
        }).forEach((object, index) => {
            object.renderOrder = index;
            if (object.material) object.material.depthTest = true;
        });
        const overlay = hoveredMesh || highlightedMesh;
        const topOrder = objects.length + 1;
        if (focusCenterObject) {
            focusCenterObject.renderOrder = topOrder;
        }
        if (isPileView()) {
            for (const sprite of labelSprites) sprite.renderOrder = topOrder + 2;
        }
        if (overlay && (!isPileView() || openPile)) {
            overlay.renderOrder = topOrder + 1;
            if (overlay.material) overlay.material.depthTest = false;
        }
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
        bindVideoScopeButtons();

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
            if (viewState.layout === '2d-scatter' || viewState.layout === 'xy-axis') {
                transformView(viewState.layout, { animate: false, fitAnimate: false });
            }
        });
        xyAxisXSelect?.addEventListener('change', persistPixelXyAxesFromSelects);
        xyAxisYSelect?.addEventListener('change', persistPixelXyAxesFromSelects);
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
        setupCameraPoseCopyChip();
        Object.entries(panButtons).forEach(([direction, button]) => {
            button.addEventListener('click', () => {
                if (focusControlsLocked(focusActive)) return;
                panCamera(direction);
                shell?.onDirty(true);
        pulsePanButton(direction);
            });
        });
        controls.addEventListener('change', syncNavigationZoom);

        // Filter changes
        categoryFilter.addEventListener('change', () => handleFilterChange('category', categoryFilter));
        labelFilter.addEventListener('change', () => handleFilterChange('label', labelFilter));
        sourceFilter.addEventListener('change', () => handleFilterChange('source', sourceFilter));
        pipelineFilter?.addEventListener('change', () => handleFilterChange('pipeline', pipelineFilter));
        colorizeSourceToggle?.addEventListener('change', (event) => {
            handleColorizeToggle('source', event.target.checked);
        });
        colorizeCategoryToggle?.addEventListener('change', (event) => {
            handleColorizeToggle('category', event.target.checked);
        });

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
                if (isTaxonomyLayout(viewState.layout)) {
                    transformView(viewState.layout, { animate: false, fitAnimate: false });
                }
            });
        }
        if (beamsWithinGapSlider) {
            beamsWithinGapSlider.addEventListener('input', (event) => {
                updateActiveViewSetting('beamsWithinGridGap', event.target.value);
                if (isTaxonomyLayout(viewState.layout)) {
                    transformView(viewState.layout, { animate: false, fitAnimate: false });
                }
            });
        }
        if (beamsHeaderGapSlider) {
            beamsHeaderGapSlider.addEventListener('input', (event) => {
                updateActiveViewSetting('beamsHeaderGap', event.target.value);
                if (isTaxonomyLayout(viewState.layout)) {
                    transformView(viewState.layout, { animate: false, fitAnimate: false });
                }
            });
        }
        if (beamsTitleSizeSlider) {
            beamsTitleSizeSlider.addEventListener('input', (event) => {
                updateActiveViewSetting('beamsTitleSize', event.target.value);
                if (isTaxonomyLayout(viewState.layout)) {
                    transformView(viewState.layout, { animate: false, fitAnimate: false });
                }
            });
        }
        const onAnalysisLocaleChange = (event) => {
            const locale = event.target.value === 'zh' ? 'zh' : 'en';
            writeAnalysisLocale(locale);
            if (analysisPanel && pixelAnalysisArtifact) {
                applyAnalysisCopy(analysisPanel, pixelAnalysisArtifact, locale);
            }
        };
        analysisLocaleEn?.addEventListener('change', onAnalysisLocaleChange);
        analysisLocaleZh?.addEventListener('change', onAnalysisLocaleChange);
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
        const previousLayout = viewState.layout;
        const nextLayout = defaultLayoutForRepresentation(representation, previousLayout);
        if (analysisLayoutShouldExit(previousLayout, nextLayout)) {
            exitAnalysisLayout();
        }
        viewState = createViewState({
            ...viewState,
            representation,
            layout: nextLayout,
        });
        syncActiveViewSettings();
        selectRadio('representation', representation);
        selectRadio('visualization', nextLayout);
        if (representationUsesLabelNodes(representation)) {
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
        if (representationUsesLabelNodes(viewState.representation)) {
            filteredVideos = [...videos];
        } else {
            filteredVideos = filterVisualizationNodes(videos, activeFilters);
        }

        debugLog('Filters applied', {
            visibleVideos: filteredVideos.length,
            visibleLabels: filteredLabels.length,
        });
        updateVideoCount();
        if (isAnalysisLayout(viewState.layout)) {
            enterAnalysisLayout();
            return;
        }
        if (document.body.classList.contains('analysis-layout')) {
            exitAnalysisLayout();
        }
        renderActiveNodes();
        transformView(viewState.layout, { animate: false, fitAnimate: false });
    }


    // --- INTERACTION ---
    function onMouseMove(event) {
        if (shell && (!shell.active || event.target !== renderer.domElement || event.pointerType === 'touch')) {
            mouse.set(2, 2);
            return;
        }
        if (shell && crosshairEnabled) {
            document.documentElement.style.setProperty('--cross-x', event.clientX + 'px');
            document.documentElement.style.setProperty('--cross-y', event.clientY + 'px');
        }
        mouse.x = (event.clientX / window.innerWidth) * 2 - 1;
        mouse.y = -(event.clientY / window.innerHeight) * 2 + 1;
        if (crosshairHorizontal && crosshairVertical) {
            crosshairHorizontal.style.transform = `translate3d(0, ${event.clientY}px, 0)`;
            crosshairVertical.style.transform = `translate3d(${event.clientX}px, 0, 0)`;
        }
    }

    function onPointerDown(event) {
        const chromeTarget = event.target?.closest?.(
            '#view-controls, #filter-controls, #navigation-controls, #hover-detail, #ui-kit-notes',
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
        const object = pointerHits()[0]?.object;
        return object?.userData.pocketOwner ?? object ?? null;
    }

    function stageLabelFrame(object) {
        const image = object.material.map?.image;
        if (!image?.width || !image.height) return null;
        // Render the selected sprite through its existing glyph shader, in isolation.
        const width = image.height * (object.userData.aspect || image.width / image.height);
        const ratio = Math.min(1.8, 760 / Math.max(width, image.height));
        const w = Math.max(1, Math.ceil(width * ratio));
        const h = Math.max(1, Math.ceil(image.height * ratio));
        const target = new THREE.WebGLRenderTarget(w, h, {depthBuffer: false});
        target.texture.colorSpace = THREE.SRGBColorSpace;
        const previous = renderer.getRenderTarget();
        const clear = renderer.getClearColor(new THREE.Color());
        const alpha = renderer.getClearAlpha();
        const snapshot = new THREE.Scene();
        const lens = new THREE.OrthographicCamera(-.5, .5, .5, -.5, .1, 10);
        lens.position.z = 2;
        snapshot.add(new THREE.Sprite(object.material));
        const pixels = new Uint8Array(w * h * 4);
        try {
            renderer.setRenderTarget(target);
            renderer.setClearColor(0, 0);
            renderer.clear();
            renderer.render(snapshot, lens);
            renderer.readRenderTargetPixels(target, 0, 0, w, h, pixels);
        } finally {
            renderer.setRenderTarget(previous);
            renderer.setClearColor(clear, alpha);
            target.dispose();
        }
        // Preserve the actual glyph margins and relative size, including the goo.
        let left = w, right = -1, top = h, bottom = -1;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            if (pixels[(y * w + x) * 4 + 3] < 6) continue;
            left = Math.min(left, x);
            right = Math.max(right, x);
            top = Math.min(top, h - y - 1);
            bottom = Math.max(bottom, h - y - 1);
        }
        if (right < left || bottom < top) return null;
        const frame = document.createElement('canvas');
        frame.width = right - left + 1;
        frame.height = bottom - top + 1;
        const context = frame.getContext('2d');
        const data = context.createImageData(frame.width, frame.height);
        for (let y = 0; y < frame.height; y++) for (let x = 0; x < frame.width; x++) {
            const src = ((h - top - y - 1) * w + left + x) * 4;
            const dest = (y * frame.width + x) * 4;
            const a = pixels[src + 3];
            for (let c = 0; c < 3; c++) data.data[dest + c] = a ? Math.min(255, pixels[src + c] * 255 / a) : 0;
            data.data[dest + 3] = a;
        }
        context.putImageData(data, 0, 0);
        return {frame, crop: [left / w, top / h, frame.width / w, frame.height / h]};
    }

    function stageClipFrame(object) {
        const image = object.material.map?.image ?? object.userData.thumbnailTexture?.image;
        const width = image?.videoWidth || image?.naturalWidth || image?.width;
        const height = image?.videoHeight || image?.naturalHeight || image?.height;
        if (!width || !height) return null;
        const factor = Math.min(1, 960 / Math.max(width, height));
        const frame = document.createElement('canvas');
        frame.width = Math.round(width * factor);
        frame.height = Math.round(height * factor);
        try {
            frame.getContext('2d').drawImage(image, 0, 0, frame.width, frame.height);
            return frame;
        } catch { return null; }
    }

    function recordFlight(object) {
        if (shell.reduced) return null;
        camera.updateMatrixWorld();
        const center = object.position.clone().project(camera);
        const video = object.userData.kind === 'video';
        const width = object.scale.x * (video ? meshHalfWidth * 2 : 1);
        const height = object.scale.y * (video ? meshHalfHeight * 2 : 1);
        const edge = new THREE.Vector3(width / 2, height / 2, 0).applyQuaternion(camera.quaternion)
            .add(object.position).project(camera);
        const canvas = renderer.domElement.getBoundingClientRect();
        const w = Math.abs(edge.x - center.x) * canvas.width;
        const h = Math.abs(edge.y - center.y) * canvas.height;
        if (w < 2 || h < 2 || center.z > 1 || center.z < -1) return null;
        const label = video ? null : stageLabelFrame(object);
        const [ox, oy, sx, sy] = label?.crop ?? [0, 0, 1, 1];
        const surface = label?.frame ?? (video ? stageClipFrame(object) : null);
        return {
            left: canvas.left + (center.x + 1) * canvas.width / 2 + (ox - .5) * w,
            top: canvas.top + (1 - center.y) * canvas.height / 2 + (oy - .5) * h,
            width: w * sx, height: h * sy, aspect: width * sx / (height * sy), stage: true, surface,
            playbackTime: video ? object.material.map?.image?.currentTime : undefined,
        };
    }

    function onPointerUp(event) {
        if (event.pointerId !== pointerGesture.pointerId) return;
        if (shell?.returningRecord) { clearPointerGesture(); return; }
        const start = pointerGesture.start;
        const current = pointerGesture.current ?? {
            x: event.clientX,
            y: event.clientY,
        };
        const isTap = !isPointerDrag(start, current);
        const targetIsCanvas = event.target === renderer.domElement;
        const chromeTarget = event.target?.closest?.(
            '#view-controls, #filter-controls, #navigation-controls, #hover-detail, #ui-kit-notes',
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
        if (isPileView()) {
            if (object?.userData.kind === 'label' || (!openPile && object?.userData.pile)) {
                togglePile(object.userData.pile || object.userData.id);
            } else if (openPile && object?.userData.pile === openPile) {
                stopCameraTweens();
                shell.onSelect('video', object.userData.id, recordFlight(object));
            } else if (openPile) {
                togglePile(null);
            }
            return;
        }
        const action = focusTapAction({
            focusActive,
            hitId: object?.userData?.id ?? null,
            focusCenterId,
            focusNeighborIds,
        });
        if (action === 'enter' && object) {
            if (isBeamsVideoLayout() && object.userData.kind === 'label') return;
            if (shell) {
                stopCameraTweens();
                shell.onSelect(object.userData.kind, object.userData.id, recordFlight(object));
                return;
            }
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
        if (isPileView() && !openPile) {
            if (!shell.pileStyle) return;
            const nextPile = nextMesh?.userData.pile || nextMesh?.userData.id || null;
            if (pileHover !== nextPile) {
                const changed = [pileHover, nextPile];
                pileHover = nextPile;
                for (const id of changed) {
                    for (const card of pileCards.get(id) || []) {
                        if (!card.visible) continue;
                        const label = pileLabels.get(id);
                        const home = label.userData.pileHome;
                        const size = layoutSizeForObject(card);
                        const cards = pileCards.get(id);
                        const spread = id === nextPile ? shell.pileSpread : 1;
                        const offset = folderCardPose(card.userData.instanceId, cards.indexOf(card), size, spread, shell.pileStyle);
                        const target = {x:home.x + offset.x, y:home.y + offset.y};
                        const duration = id === nextPile ? .37 : .31;
                        const delay = stableUnit(card.userData.instanceId, 12) * .045;
                        card.userData.fanTween?.kill();
                        card.userData.fanRoll?.kill();
                        if (shell.reduced) {
                            Object.assign(card.position, target);
                            card.userData.pileRotation = offset.rotation;
                        } else {
                            card.userData.fanTween = gsap.to(card.position, {...target, duration, delay, ease:'power3.out',overwrite:'auto'});
                            card.userData.fanRoll = gsap.to(card.userData, {
                                pileRotation:offset.rotation, duration, delay, ease:'power3.out', overwrite:'auto',
                            });
                        }
                    }
                }
            }
            highlightedMesh = nextMesh;
            const clip = nextMesh?.userData.kind === 'video' ? nextMesh
                : (pileCards.get(nextPile) ?? []).findLast(card => card.visible && card.userData.videoPath);
            if (clip !== hoverPreviewMesh) {
                if (clip) startHoverVideoPreview(clip);
                else clearHoverVideoPreview();
            }
            updateHoverDetailHud(nextMesh ? pileLabels.get(nextPile) : null);
            return;
        }
        if (highlightedMesh) {
            highlightedMesh.userData.hoverBounce?.kill();
            highlightedMesh.scale.copy(highlightedMesh.userData.baseScale);
        }
        clearLabelHoverState();
        clearHoverVideoPreview();
        highlightedMesh = nextMesh;
        if (highlightedMesh) {
            if (viewApproach) {
                viewApproach.stop();
                viewApproach = null;
            }
            const xyHover = shell && viewState.layout === 'xy-axis';
            const embeddingScale = highlightedMesh.userData.kind === 'video'
                ? embeddingThumbnailHoverScale(viewState.representation, viewState.layout)
                : null;
            const hoverScale = xyHover ? 2.5 : isPileView() ? 1.035 : embeddingScale ?? 1.2;
            highlightedMesh.scale.copy(highlightedMesh.userData.baseScale).multiplyScalar(hoverScale);
            if (shell && !shell.reduced && highlightedMesh.userData.kind === 'video') {
                const node = highlightedMesh;
                const scale = node.userData.baseScale;
                const settledScale = xyHover ? 2.5 : embeddingScale ?? 1.10;
                node.userData.hoverBounce = gsap.fromTo(node.scale,
                    {x:scale.x*.99,y:scale.y*.96},
                    {x:scale.x*settledScale, y:scale.y*settledScale,
                        duration:xyHover ? .24 : .48, ease:xyHover ? 'power3.out' : 'elastic.out(1,.52)', overwrite:'auto'});
            }
            if (shell?.wiggle && highlightedMesh.userData.kind === 'label') {
                const data = highlightedMesh.userData;
                gsap.fromTo(data, {jitter: 1}, {jitter: 0, duration: 0.56, ease: 'power3.out', overwrite: 'auto'});
            }
            if (!isPileView()) applyLabelHoverState(highlightedMesh);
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
            || performance.now() < (shell?.pickAfter ?? 0)
            || document.body.classList.contains('tour-active')
            || hoverDetail?.matches(':hover')
        ) return;
        raycaster.setFromCamera(mouse, camera);
        const intersects = pointerHits();
        const hit = intersects[0]?.object;
        const nextMesh = hit?.userData.pocketOwner ?? hit ?? null;
        setHighlightedMesh(nextMesh);
        if (shell && !shell.reduced && shell.active && shell.pileStyle?.videoTilt > 0
            && !pointerGesture.start && nextMesh?.userData.kind === 'video') {
            const uv = intersects[0].uv;
            if (uv) {
                nextMesh.userData.hoverTiltTarget = videoTiltAt(uv.x, uv.y, shell.pileStyle.videoTilt);
                tiltedCards.add(nextMesh);
            }
        }
    }

    // --- VIEW TRANSFORMATIONS ---
    function similarityDensity(layout, settings) {
        return shell && layout === '2d-scatter' && viewState.representation !== 'label'
            ? responsiveSimilarityDensity(innerWidth, settings.scatterScale)
            : null;
    }

    function layoutOptionsFor(layout, settings = settingsForView(
        viewState.representation,
        layout,
    )) {
        const options = {
            representation: viewState.representation,
            fitEmbeddingCloud: Boolean(shell?.fitEmbeddingCloud),
            scale: similarityDensity(layout, settings)?.scale
                ?? ((layout === '2d-scatter' || layout === 'xy-axis') ? settings.scatterScale : 2.5),
            horizontalSpacing: 40,
            verticalSpacing: 80,
        };
        if (layout === 'xy-axis') {
            options.halfWidth = meshHalfWidth * settings.thumbnailScale;
            options.halfHeight = meshHalfHeight * settings.thumbnailScale;
            if (shell) {
                const availHeight = Math.max(160, innerHeight - (shell.xyBottom || 0));
                const ratio = Math.max(.67, Math.min(1.8, (innerWidth - (shell.xyInset || 0)) / availHeight));
                const height = 230 + settings.scatterScale * 8;
                options.scale = 1;
                options.xyFrame = {width:height * ratio, height};
            }
            options.itemHalves = new Map(
                videoMeshes.map((mesh) => [
                    objectLayoutId(mesh),
                    {
                        halfWidth: Number(
                            mesh.userData.layoutFitHalfWidth
                            ?? mesh.userData.fitHalfWidth
                            ?? options.halfWidth,
                        ),
                        halfHeight: Number(
                            mesh.userData.layoutFitHalfHeight
                            ?? mesh.userData.fitHalfHeight
                            ?? options.halfHeight,
                        ),
                    },
                ]),
            );
        }
        if (layout === '2d-grid') {
            options.planarGrid = Boolean(shell);
            options.uniformGrid = Boolean(shell && ['video', 'video-pixel'].includes(viewState.representation));
            const gap = shell ? responsiveGridGap(innerWidth, settings.gridGap) : settings.gridGap;
            options.horizontalSpacing = gap;
            options.verticalSpacing = gap;
            options.itemSizes = new Map(
                activeObjects().map((object) => [
                    object.userData.id,
                    layoutSizeForObject(object),
                ]),
            );
            options.columns = shell
                ? responsiveGridColumns(innerWidth, innerHeight, options.itemSizes, gap, settings.gridColumns)
                : settings.gridColumns;
        }
        if (isTaxonomyLayout(layout)) {
            options.columns = 3;
            options.horizontalSpacing = settings.beamsWithinGridGap;
            options.verticalSpacing = settings.beamsWithinGridGap;
            options.interGridGap = settings.beamsInterGridGap;
            options.headerHeight = settings.beamsTitleSize * 2;
            options.headerGap = Number.isFinite(settings.beamsHeaderGap)
                ? settings.beamsHeaderGap
                : settings.beamsWithinGridGap;
            options.taxonomy = beamsTaxonomy;
            options.itemSizes = new Map(
                labelSprites.map((object) => [
                    object.userData.id,
                    layoutSizeForObject(object),
                ]),
            );
            if (layout === 'video') {
                const thumbWidth = meshHalfWidth * 2 * settings.thumbnailScale;
                const thumbHeight = meshHalfHeight * 2 * settings.thumbnailScale;
                const videoSizes = new Map(
                    videoMeshes.map((mesh) => [
                        mesh.userData.id,
                        layoutSizeForObject(mesh),
                    ]),
                );
                videos.forEach((video) => {
                    if (!videoSizes.has(video.id)) {
                        videoSizes.set(video.id, { width: thumbWidth, height: thumbHeight });
                    }
                });
                options.stacks = matchingVideoStacks(videoSizes);
            }
        }
        return options;
    }

    let viewApproach = null;

    function stopCameraTweens() {
        viewApproach?.stop();
        viewApproach = null;
        cameraPositionTween?.stop();
        targetTween?.stop();
        cameraPositionTween = null;
        targetTween = null;
    }

    function approachView(delay = .24) {
        if (!shell?.active || shell.reduced || shell.overlay || !navigationSettings.fitDistance) return;
        viewApproach?.stop();
        const progress = { zoom: 1 };
        let previous = 1;
        camera.userData.approach = null;
        viewApproach = motion.tween(progress, { zoom: Math.min(1.3, Number(zoomPercentageInput.max) / 100) }, {
            durationMs: 2500, delayMs: delay * 1000, ease: 'cubicOut',
            onUpdate: () => {
                const direction = camera.position.clone().sub(controls.target);
                const initial = camera.userData.approach?.initial ?? direction.length();
                camera.position.copy(controls.target).addScaledVector(direction, previous / progress.zoom);
                previous = progress.zoom;
                camera.userData.approach = {
                    initial, zoom: previous, distance: camera.position.distanceTo(controls.target),
                };
            },
            onComplete: () => { viewApproach = null; syncNavigationZoom(); },
        });
    }

    function stopViewTweens() {
        objectPositionTweens.forEach((tween) => tween.stop());
        objectPositionTweens = [];
        stopCameraTweens();
    }

    function transformView(
        type,
        { animate = true, fitAnimate = animate, duration = MOTION.layoutMs, preserveZoom = false } = {},
    ) {
        if (isPileView() && type === 'video') {
            resizeLabelSpritesToSize(settingsForView().labelSize);
            applyThumbnailGeometry(settingsForView().thumbnailScale);
            showPiles({animate});
            return true;
        }
        const previousLayout = viewState.layout;
        const targetView = createViewState({ ...viewState, layout: type });
        if (isAnalysisLayout(targetView.layout)) {
            viewState = targetView;
            syncActiveViewSettings();
            selectRadio('visualization', viewState.layout);
            applyControlPolicy(viewState.layout);
            updateFilterVisibility();
            enterAnalysisLayout();
            return true;
        }
        if (
            analysisLayoutShouldExit(previousLayout, targetView.layout)
            || document.body.classList.contains('analysis-layout')
        ) {
            exitAnalysisLayout();
        }
        const targetSettings = settingsForView(
            targetView.representation,
            targetView.layout,
        );
        if (
            viewState.representation === 'beams'
            && previousLayout !== targetView.layout
        ) {
            viewState = targetView;
            syncActiveViewSettings();
            renderActiveNodes();
        }
        const objects = activeObjects();
        const previousScales = new Map(
            objects.map((object) => [objectLayoutId(object), object.scale.clone()]),
        );
        if (representationUsesLabelNodes(targetView.representation)) {
            resizeLabelSpritesToSize(targetSettings.labelSize);
        }
        if (
            targetView.representation === 'video'
            || targetView.representation === 'video-pixel'
            || targetView.layout === 'video'
        ) {
            applyThumbnailGeometry(targetSettings.thumbnailScale);
        }
        const nodes = layoutSourceNodes(targetView.layout);
        const objectsById = new Map(
            objects.map((object) => [objectLayoutId(object), object]),
        );
        let transition, layoutOptions;
        try {
            layoutOptions = layoutOptionsFor(targetView.layout, targetSettings);
            transition = planViewTransition(
                viewState,
                targetView.layout,
                nodes,
                layoutOptions,
            );
        } catch (error) {
            debugLog('Unable to apply view transition', {
                layout: type,
                message: error.message,
            });
            const currentRadio = document.querySelector(
                `input[name="visualization"][value="${previousLayout}"]`,
            );
            if (currentRadio) currentRadio.checked = true;
            return false;
        }

        viewState = transition.viewState;
        syncActiveViewSettings();
        applyControlPolicy(viewState.layout);
        if (!shell) {
            selectRadio('visualization', viewState.layout);
            syncSimilarityControlsForRepresentation();
            updateFilterVisibility();
        }
        debugLog(`Transforming to ${viewState.layout} view`);
        const positions = transition.positions;
        renderBeamsHeaders(transition.headers ?? []);
        const xyAxisFitItems = renderXyAxisOverlay(positions, nodes);
        const positionsById = new Map(positions.map((item) => [item.id, item.position]));

        stopViewTweens();
        const layoutEase = shell?.filterMotion ? (shell.motionStyle?.curve ?? 'glide') : MOTION.layoutEase;
        objects.forEach((object) => {
            const target = positionsById.get(objectLayoutId(object));
            if (!target) {
                if (isBeamsVideoLayout() && object.userData.kind === 'video') {
                    object.visible = false;
                }
                return;
            }
            object.visible = true;
            if (object.userData.newToFilter) {
                delete object.userData.newToFilter;
                object.position.set(target.x, target.y, target.z);
                gsap.to(object.material, {opacity: 1, duration: .32, ease: 'power2.out'});
                return;
            }
            if (!animate) {
                object.position.set(target.x, target.y, target.z);
                return;
            }
            const tween = motion.tween(object.position, {
                x: target.x,
                y: target.y,
                z: target.z,
            }, { durationMs: duration, ease: layoutEase,
                delayMs: shell?.filterMotion ? stableUnit(String(objectLayoutId(object)), 55) * 75 : 0 });
            objectPositionTweens.push(tween);
        });

        const fitPositions = positions.map((item) => {
                const object = objectsById.get(item.id);
                const halves = object ? fitHalvesForObject(object) : {};
                return {
                    ...item.position,
                    halfWidth: halves.halfWidth,
                    halfHeight: halves.halfHeight,
                };
            });
        const fitSucceeded = fitCameraToPositions(
            fitPositions.concat(
                (transition.headers ?? []).map((header) => ({
                    ...header.position,
                    halfWidth: header.width / 2,
                    halfHeight: header.height / 2,
                })),
                xyAxisFitItems,
            ),
            { animate: fitAnimate, duration, easing: layoutEase, preserveZoom,
                preserveOrbitAngle: Boolean(shell?.filterMotion && viewState.layout === '3d') },
        );
        if (fitSucceeded) {
            applyScreenRelativeObjectScales(navigationSettings.fitDistance);
            if (animate) {
                objects.forEach((object) => {
                    const previous = previousScales.get(objectLayoutId(object));
                    const targetScale = object.userData.baseScale;
                    if (!previous || !targetScale) return;
                    object.scale.copy(previous);
                    const scaleTween = motion.tween(object.scale, {
                        x: targetScale.x,
                        y: targetScale.y,
                        z: targetScale.z,
                    }, { durationMs: duration, ease: layoutEase });
                    objectPositionTweens.push(scaleTween);
                });
            }
            if (isTaxonomyLayout(viewState.layout)) {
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
        if (navigationControls) {
            navigationControls.hidden = isAnalysisLayout(layout) || isEmptyLayout(layout);
        }
    }

    function enterAnalysisLayout() {
        exitFocus({ restoreCamera: false });
        clearHoverVideoPreview();
        unlockOrbitForHover();
        updateHoverDetailHud(null);
        clearXyAxisOverlay();
        document.body.classList.add('analysis-layout');
        if (analysisPanel) analysisPanel.hidden = false;
        applyControlPolicy('analysis');
        updateCrosshairVisibility();
        if (!pixelAnalysisArtifact || !analysisPanel) return;
        syncAnalysisLocaleCluster();
        renderPixelAnalysis(
            analysisPanel,
            pixelAnalysisArtifact,
            readAnalysisLocale(),
        ).catch((error) => {
            debugLog('Unable to render Pixel analysis', { message: error.message });
        });
    }

    function exitAnalysisLayout() {
        document.body.classList.remove('analysis-layout');
        if (analysisLocaleCluster) analysisLocaleCluster.hidden = true;
        if (analysisPanel) {
            analysisPanel.hidden = true;
            unmountPixelAnalysis(analysisPanel);
        }
        if (navigationControls) navigationControls.hidden = false;
        if (camera && renderer) {
            camera.aspect = window.innerWidth / window.innerHeight;
            camera.updateProjectionMatrix();
            resizeRenderer();
        }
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
        syncNavigationPose();
    }

    function writeNavigationPose() {
        if (!cameraPoseInput || !camera || !controls) return;
        cameraPoseInput.value = serializeCameraPose({
            position: camera.position,
            target: controls.target,
            zoomPercentage: Number(zoomPercentageInput.value),
        });
    }

    function syncNavigationPose() {
        if (cameraPoseHintCopied) return;
        writeNavigationPose();
    }

    function setCameraPoseHint(text, { copied = false } = {}) {
        if (!cameraPoseHint) return;
        cameraPoseHint.textContent = text;
        cameraPoseHint.hidden = !text;
        cameraPoseHintCopied = copied;
    }

    function dismissCameraPoseHint() {
        cameraPoseHintCopied = false;
        if (cameraPoseChip?.matches(':hover')) {
            setCameraPoseHint(CAMERA_POSE_HINT_COPY);
            return;
        }
        setCameraPoseHint('');
    }

    async function copyCameraPoseToClipboard() {
        if (!cameraPoseInput) return false;
        writeNavigationPose();
        const text = cameraPoseInput.value;
        if (!text) return false;
        try {
            if (navigator.clipboard?.writeText) {
                await navigator.clipboard.writeText(text);
            } else {
                throw new Error('clipboard unavailable');
            }
        } catch {
            const active = document.activeElement;
            cameraPoseInput.focus();
            cameraPoseInput.select();
            const copied = document.execCommand('copy');
            cameraPoseInput.setSelectionRange(0, 0);
            if (active && active !== cameraPoseInput && typeof active.focus === 'function') {
                active.focus();
            } else {
                cameraPoseInput.blur();
            }
            if (!copied) return false;
        }
        window.clearTimeout(cameraPoseCopiedTimer);
        setCameraPoseHint(CAMERA_POSE_HINT_COPIED, { copied: true });
        cameraPoseCopiedTimer = window.setTimeout(() => {
            dismissCameraPoseHint();
        }, CAMERA_POSE_COPIED_MS);
        return true;
    }

    function setupCameraPoseCopyChip() {
        if (!cameraPoseInput) return;
        const copyFromEvent = (event) => {
            event.preventDefault();
            copyCameraPoseToClipboard();
        };
        cameraPoseInput.addEventListener('pointerdown', (event) => {
            event.preventDefault();
        });
        cameraPoseChip?.addEventListener('pointerup', (event) => {
            if (event.button !== 0) return;
            copyFromEvent(event);
        });
        cameraPoseChip?.addEventListener('pointerenter', () => {
            if (!cameraPoseHintCopied) setCameraPoseHint(CAMERA_POSE_HINT_COPY);
        });
        cameraPoseChip?.addEventListener('pointerleave', () => {
            if (!cameraPoseHintCopied) setCameraPoseHint('');
        });
        cameraPoseInput.addEventListener('keydown', (event) => {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            event.preventDefault();
            copyCameraPoseToClipboard();
        });
    }

    function setCameraPose(poseInput) {
        const pose = normalizeCameraPose(poseInput);
        if (!pose || !camera || !controls) return false;
        stopCameraTweens();
        const distance = Math.hypot(
            pose.position.x - pose.target.x,
            pose.position.y - pose.target.y,
            pose.position.z - pose.target.z,
        );
        if (distance > 0) {
            const cameraLimits = fitCameraLimits(distance);
            controls.maxDistance = Math.max(
                controls.maxDistance,
                cameraLimits.maxDistance,
                distance,
            );
            camera.far = Math.max(camera.far, cameraLimits.far);
            camera.updateProjectionMatrix();
            if (distance < controls.minDistance) {
                controls.minDistance = Math.min(distance, controls.maxDistance);
            }
        }
        applyViewZoomBounds();
        camera.position.set(pose.position.x, pose.position.y, pose.position.z);
        controls.target.set(pose.target.x, pose.target.y, pose.target.z);
        controls.update();
        syncNavigationZoom();
        return true;
    }

    function applyViewZoomBounds() {
        const fit = navigationSettings.fitDistance;
        if (!shell || !fit || !controls) return;
        controls.minDistance = fit * 100 / Number(zoomPercentageInput.max);
        controls.maxDistance = fit * 100 / Number(zoomPercentageInput.min);
        const far = controls.maxDistance + 2 * fit;
        if (camera.far < far) {
            camera.far = far;
            camera.updateProjectionMatrix();
        }
    }

    function setZoomPercentage(value, animate = false) {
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
        const destination = direction.multiplyScalar(distance).add(controls.target);
        if (animate) {
            cameraPositionTween = motion.tween(camera.position,
                {x:destination.x,y:destination.y,z:destination.z},
                {durationMs:MOTION.panMs,ease:MOTION.focusEase});
        } else {
            camera.position.copy(destination);
            controls.update();
        }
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
        if (shell && (!shell.active || event.target.closest('button, input, select, textarea, [role="dialog"]'))) return;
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
        shell?.onDirty(true);
        pulsePanButton(direction);
    }

    function handlePanKeyboardUp(event) {
        const direction = panDirectionForKey(event.key);
        if (direction) clearPanButtonFeedback(direction);
    }

    let panBounds = null;
    let cameraGesture = false;
    let panKeyboardUntil = 0;
    let keepCameraInBounds = false;

    function updatePanBounds(bounds, fitCenter) {
        if (!shell) return;
        panBounds = {
            min: new THREE.Vector3(
                Math.min(bounds.min.x, fitCenter.x),
                Math.min(bounds.min.y, fitCenter.y),
                Math.min(bounds.min.z, fitCenter.z),
            ),
            max: new THREE.Vector3(
                Math.max(bounds.max.x, fitCenter.x),
                Math.max(bounds.max.y, fitCenter.y),
                Math.max(bounds.max.z, fitCenter.z),
            ),
        };
        keepCameraInBounds = false;
    }

    function limitStagePan(now, elapsed) {
        if (!shell || !panBounds || !keepCameraInBounds) return;
        const distance = camera.position.distanceTo(controls.target);
        const halfHeight = distance * Math.tan(camera.fov * Math.PI / 360);
        const margin = new THREE.Vector3(halfHeight * camera.aspect, halfHeight, halfHeight).multiplyScalar(.20);
        const min = panBounds.min.clone().sub(margin);
        const max = panBounds.max.clone().add(margin);
        const engaging = cameraGesture || now < panKeyboardUntil;
        const recovery = controls.target.clone().clamp(min, max);
        const before = controls.target.clone();
        if (engaging) {
            const overshoot = margin.clone().multiplyScalar(1.35);
            controls.target.clamp(min.sub(overshoot), max.add(overshoot));
        } else {
            const remaining = before.distanceTo(recovery);
            const blend = shell.reduced || remaining < .03 ? 1 : 1 - Math.exp(-elapsed / 88);
            controls.target.lerp(recovery, blend);
            if (remaining < .03) keepCameraInBounds = false;
        }
        camera.position.add(controls.target.clone().sub(before));
        camera.lookAt(controls.target);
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
        const pan = { durationMs: navigationSettings.panDuration, ease: 'cubicOut' };
        if (shell) {
            keepCameraInBounds = true;
            panKeyboardUntil = performance.now() + pan.durationMs;
        }
        cameraPositionTween = motion.tween(camera.position, {
            x: targetCameraPosition.x,
            y: targetCameraPosition.y,
            z: targetCameraPosition.z,
        }, pan);
        targetTween = motion.tween(controls.target, {
            x: targetControlsTarget.x,
            y: targetControlsTarget.y,
            z: targetControlsTarget.z,
        }, pan);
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
            duration = MOTION.layoutMs,
            easing = MOTION.layoutEase,
            preserveZoom = false,
            preserveDistance = false,
            targetCenter = null,
            avoidHud = false,
            preserveOrbitAngle = false,
            toolbarSpace = 0,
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
        const inset = shell && viewState.layout === 'xy-axis' ? shell.xyInset : 0;
        const bottomInset = shell && viewState.layout === 'xy-axis' ? shell.xyBottom : 0;
        const usableHeight = Math.max(160, innerHeight - (bottomInset ? bottomInset + 80 : 0) - toolbarSpace);
        const fitFov = 2 * Math.atan(Math.tan(fov/2) * usableHeight/innerHeight);
        const currentDistance = camera.position.distanceTo(controls.target);
        const distance = preserveDistance && currentDistance > 0
            ? currentDistance
            : computeFitDistance(bounds, fitFov, (innerWidth-(inset || 0))/usableHeight,
                isPileView() ? (shell.mobileBeam ? 1.38 : 1.18) : shell && viewState.layout === 'xy-axis' ? 1.24 : shell ? 1.36 : 1.15);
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
        const unit = 2 * distance * Math.tan(fov/2) / innerHeight;
        if (inset) center.x += unit * inset / 2;
        if (bottomInset) center.y -= unit * (bottomInset - 65) / 2;
        if (isPileView() && shell.mobileBeam && !openPile) center.y += unit * 35;
        if (avoidHud) {
            center.y -= focusHudVerticalInsetWorld(distance);
        }
        if (toolbarSpace) center.y += unit * toolbarSpace * .48;
        const direction = preserveOrbitAngle
            ? camera.position.clone().sub(controls.target).normalize()
            : new THREE.Vector3(0, 0, 1);
        updatePanBounds(bounds, center);
        const targetPosition = center.clone().addScaledVector(direction, distance);
        if (!preserveDistance) {
            const cameraLimits = fitCameraLimits(distance);
            controls.maxDistance = Math.max(controls.maxDistance, cameraLimits.maxDistance);
            camera.far = Math.max(camera.far, cameraLimits.far);
            camera.updateProjectionMatrix();
            navigationSettings.fitDistance = distance;
            zoomPercentageInput.value = '100';
            if (controls) {
                const minimumZoom = minDistanceForMaxZoom(distance);
                controls.minDistance = Math.min(minimumZoom, controls.maxDistance);
                applyViewZoomBounds();
            }
        }
        stopCameraTweens();

        if (animate) {
            cameraPositionTween = motion.tween(camera.position, targetPosition, {
                durationMs: duration,
                ease: easing,
            });
            targetTween = motion.tween(controls.target, { x: center.x, y: center.y, z: center.z }, {
                durationMs: duration,
                ease: easing,
            });
        } else {
            camera.position.set(targetPosition.x, targetPosition.y, targetPosition.z);
            controls.target.set(center.x, center.y, center.z);
            controls.update();
        }
        if (previousZoom !== null) setZoomPercentage(previousZoom);
        return true;
    }

    function fitView(options = {}) {
        if (isPileView()) {
            if (openPile) fitOpenPile(options.animate && !shell.reduced ? shell.layoutSeconds * 1000 : 0);
            else showPiles(options);
            return true;
        }
        if (isAnalysisLayout(viewState.layout)) return false;
        const { snapObjects = true, ...fitOptions } = options;
        const nodes = layoutSourceNodes();
        const objects = activeObjects();
        const objectsById = new Map(
            objects.map((object) => [objectLayoutId(object), object]),
        );
        const layoutPositions = layoutNodes(
            nodes,
            viewState.layout,
            layoutOptionsFor(viewState.layout),
        );
        const positions = layoutPositions.flatMap((item) => {
            const object = objectsById.get(item.id);
            if (!object || !object.visible) return [];
            if (snapObjects) object.position.set(item.position.x, item.position.y, item.position.z);
            const halves = fitHalvesForObject(object);
            return [{
                ...item.position,
                halfWidth: halves.halfWidth,
                halfHeight: halves.halfHeight,
            }];
        });
        const headerPositions = isTaxonomyLayout(viewState.layout)
            ? layoutBeams(nodes, layoutOptionsFor(viewState.layout)).headers.map((header) => ({
                ...header.position,
                halfWidth: header.width / 2,
                halfHeight: header.height / 2,
            }))
            : [];
        stopViewTweens();
        const fitted = fitCameraToPositions(
            positions.concat(headerPositions, shell ? renderXyAxisOverlay(layoutPositions,nodes) : []),
            fitOptions,
        );
        if (fitted) {
            const distance = fitOptions.preserveZoom && !similarityDensity(viewState.layout, settingsForView()) && camera && controls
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
            easing: MOTION.focusEase,
            targetCenter: composition.layout.bounds.center,
            avoidHud: true,
            preserveDistance: true,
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
        if (isAnalysisLayout(viewState.layout)) return;
        if (!camera || !renderer) return;
        exitFocus({ restoreCamera: false });
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        resizeRenderer();
        const layout = viewState.layout;
        if (shell && (layout === '2d-grid' || similarityDensity(layout, settingsForView()))
            && transformView(layout, { animate: false, preserveZoom: true })) return;
        fitView({ animate: false, preserveZoom: true });
    }

    // --- RENDER LOOP ---
    let previousPaint = 0;
    function animate() {
        requestAnimationFrame(animate);
        if (shell && (!shell.active || document.hidden)) return;
        
        try {
            const now = performance.now();
            const elapsed = Math.min(48, previousPaint ? now - previousPaint : 16);
            previousPaint = now;
            if (isAnalysisLayout(viewState.layout)) {
                motion.update(now);
                return;
            }
            statsMonitor?.begin();
            if (!shell?.returningRecord) {
                motion.update(now);
                controls.update();
                limitStagePan(now, elapsed);
            }
            if (shell && viewState.layout === 'xy-axis') {
                const unit = 2 * Math.abs(camera.position.z) * Math.tan(camera.fov*Math.PI/360) / innerHeight;
                for (const item of xyAxisOverlayItems) {
                    const label = item.userData.screenAxis;
                    if (!label) continue;
                    const screenHeight = (label.fontSize + 8) * unit;
                    item.scale.set(label.aspect * screenHeight, screenHeight, 1);
                    item.position.set(label.x + label.dx*unit, label.y + label.dy*unit, 0);
                }
            }
            if (hoverPreviewTexture) {
                hoverPreviewTexture.needsUpdate = true;
            }
            syncBillboardQuaternions(videoMeshes, camera);
            if (isPileView()) {
                for (const card of videoMeshes) if (card.visible) card.rotateZ(card.userData.pileRotation);
            }

            // Update active object sorting on each frame
            sortActiveObjects();
            if (!focusTransitioning) {
                if (similarityLines.length) updateSimilarityLines();
                if (focusSimilarityLabels.length) updateFocusSimilarityLabels();
                if (focusActive) updateFocusRelatedHeader();
            }
            
            if (!shell?.returningRecord) checkIntersections();
            if (shell && !isPileView()) for (const object of activeObjects()) {
                const target = object.userData.hoverOpacityTarget;
                if (target === undefined) continue;
                const difference = target - object.material.opacity;
                object.material.opacity += Math.abs(difference) < .002
                    ? difference : difference * (1 - Math.exp(-elapsed / 112));
            }
            if (shell) for (const card of tiltedCards) {
                const data = card.userData;
                const target = !shell.reduced && shell.pileStyle.videoTilt > 0 && card === highlightedMesh && !pointerGesture.start
                    ? data.hoverTiltTarget : null;
                const angles = data.hoverTilt ??= {x: 0, y: 0};
                angles.x = target ? THREE.MathUtils.lerp(angles.x, target.x, .15) : angles.x * .81;
                angles.y = target ? THREE.MathUtils.lerp(angles.y, target.y, .15) : angles.y * .81;
                card.rotateY(angles.y);
                card.rotateX(angles.x);
                if (!target && Math.abs(angles.x) + Math.abs(angles.y) < .0005) tiltedCards.delete(card);
            }
            if (!shell || colorizeMode !== 'off') syncColorizeOverlays();
            if (shell && !isPileView()) {
                for (const sprite of labelSprites) {
                    if (sprite !== shell.heldRecord) animateLivingLabel(sprite, now);
                }
            }
            if (shell) {
                let gridSizeChanged = false;
                for (const mesh of videoMeshes) {
                    const data = mesh.userData;
                    const texture = data.thumbnailTexture;
                    if (data.textureReady || !texture?.image || hoverPreviewAttached && hoverPreviewMesh === mesh) continue;
                    mesh.material.map = texture;
                    mesh.material.color.set(0xffffff);
                    mesh.material.needsUpdate = true;
                    data.textureReady = true;
                    const previousWidth = data.layoutFitHalfWidth;
                    applyVideoMeshAspect(mesh, texture.image);
                    gridSizeChanged ||= viewState.layout === '2d-grid'
                        && Math.abs(data.layoutFitHalfWidth - previousWidth) > 1e-6;
                }
                if (gridSizeChanged) {
                    setHighlightedMesh(null);
                    transformView('2d-grid', { animate: false, preserveZoom: true });
                }
            }
            renderer.render(scene, camera);
            statsMonitor?.end();
            updateStatsCustomPanels();
        } catch (error) {
            if (shell) { shell.active = false; shell.onError(error); }
            debugLog('ERROR in animate loop', { message: error.message, stack: error.stack });
            // To prevent crashing the browser with continuous errors, we stop the loop
            // by not requesting the next frame if an error occurs.
            return;
        }
    }
    const maxShaderGlyphs = 36;

    function updateLabelInkLayout(sprite) {
        const ink = sprite.material.map.userData.ink;
        const uniforms = sprite.userData.wordUniforms;
        uniforms.uGlyphLayout.value.set(ink.width, ink.margin, ink.cell, ink.height);
        sprite.userData.emHeight = ink.emHeight;
    }

    function configureLivingLabel(sprite) {
        const count = sprite.material.map.userData.ink.count;
        const profiles = Array.from({ length: Math.min(count, maxShaderGlyphs) }, (_, i) =>
            letterProfile(sprite.userData.text, i));
        const poses = Array.from({ length: maxShaderGlyphs }, () => new THREE.Vector4());
        const uniforms = {
            uWordTime: {value: 0}, uGoo: {value: 0}, uSoftGoo: {value: 0},
            uGlyphs: {value: count}, uGlyphLayout: {value: new THREE.Vector4()},
            uInkStyle: {value: 0}, uInkEnergy: {value: .5}, uLetterPoses: {value: poses},
        };
        sprite.userData.wordUniforms = uniforms;
        sprite.userData.wordProfiles = profiles;
        updateLabelInkLayout(sprite);
        sprite.material.onBeforeCompile = shader => {
            Object.assign(shader.uniforms, uniforms);
            shader.fragmentShader = shader.fragmentShader.replace('#include <map_pars_fragment>', `
                #include <map_pars_fragment>
                uniform float uWordTime,uGoo,uSoftGoo,uGlyphs,uInkStyle,uInkEnergy;
                uniform vec4 uGlyphLayout;
                uniform vec4 uLetterPoses[${maxShaderGlyphs}];
                #ifdef USE_MAP
                vec3 sampleGlyph(vec2 p, float i) {
                    if (i < 0. || i >= uGlyphs) return vec3(0.);
                    vec4 pose = i < float(${maxShaderGlyphs}) ? uLetterPoses[int(i)] : vec4(0.);
                    vec2 uv = vec2(p.x-i-.5,p.y-.5) - pose.xy;
                    uv.y *= uGlyphLayout.w;
                    float c = cos(pose.z), s = sin(pose.z);
                    uv = mat2(c,s,-s,c)*uv;
                    uv /= vec2(1.-pose.w*.6,1.+pose.w)*uGlyphLayout.zw;
                    uv += .5;
                    if (any(lessThan(uv,vec2(0.))) || any(greaterThanEqual(uv,vec2(1.)))) return vec3(0.);
                    return texture2D(map,vec2((uv.x+i)/uGlyphs,uv.y)).rgb;
                }
                #endif
            `).replace('#include <map_fragment>',`
                #ifdef USE_MAP
                    vec2 p=vec2(vMapUv.x*uGlyphLayout.x-uGlyphLayout.y,vMapUv.y);
                    float column=floor(p.x);
                    vec3 center=sampleGlyph(p,column);
                    vec3 left=sampleGlyph(p,column-1.);
                    vec3 right=sampleGlyph(p,column+1.);
                    float a=max(center.r,max(left.r,right.r));
                    if (uGoo > .001) {
                        float c=mix(center.g,center.b,uSoftGoo);
                        float l=mix(left.g,left.b,uSoftGoo);
                        float r=mix(right.g,right.b,uSoftGoo);
                        float field=1.-(1.-c)*(1.-l)*(1.-r);
                        // A softer threshold at joins leaves the interior strokes readable.
                        float overlap=c+l+r-max(c,max(l,r));
                        float bridge=smoothstep(.06,.18,overlap);
                        float edge=fwidth(field)*.48 + .012;
                        float cutoff=mix(.47,.355,uGoo)-.08*bridge*uGoo;
                        a=max(a,smoothstep(cutoff-edge,cutoff+edge,field));
                    }
                    if(uInkStyle > .5) {
                        float shift=sin(uWordTime*1.6 + p.y*7.)*(.04+.18*uInkEnergy);
                        vec2 shifted=p+vec2(shift,.02*uInkEnergy);
                        float echo=sampleGlyph(shifted,floor(shifted.x)).r*(.22+.38*uInkEnergy);
                        if(uInkStyle>1.5) diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.42,.78,1.),max(0.,echo-a));
                        else diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.95,.59,.76),max(0.,echo-a));
                        a=max(a,echo);
                    }
                    diffuseColor.a*=a;
                #endif
            `);
        };
        sprite.material.customProgramCacheKey = () => 'reel-glyph-fields';
    }

    function animateLivingLabel(sprite) {
        const {wordUniforms: uniforms, wordProfiles, jitter, emHeight} = sprite.userData;
        if (!uniforms) return;
        const clock = gsap.ticker.time;
        const intensity = shell.reduced ? 0 : shell.wiggle || 0;
        const style = {...(shell.letterMotion ?? letterMotionDefaults), intensity};
        const spring = shell.reduced ? 0 : jitter;
        wordProfiles.forEach((profile, i) => {
            const pose = sampleLetter(profile, clock, style, spring);
            uniforms.uLetterPoses.value[i].set(pose.x*.01,-pose.y*.01*emHeight,pose.rotation*Math.PI/180,pose.stretch);
        });
        uniforms.uWordTime.value = clock;
        const gooAmount = Number.isFinite(shell.gooAmount) ? shell.gooAmount : 1;
        uniforms.uGoo.value = shell.goo && intensity && gooAmount
            ? Math.min(1, (.43 + intensity*.72 + spring*.08) * gooAmount) : 0;
        uniforms.uSoftGoo.value = style.goo === 'Soft merge' ? 1 : .42;
        // Letter shaders stay on the detail page; stage labels keep a still silhouette.
        uniforms.uInkStyle.value = 0;
        uniforms.uInkEnergy.value = 0;
    }

    const tiltedCards = new Set();
    const pileLabels = new Map(), pileCards = new Map();
    let pileTweens = [];
    let pileHover = null, openPile = null, beforePile = null;
    const isPileView = () => Boolean(shell && isBeamsVideoLayout());

    function stopPileTweens() {
        pileTweens.forEach(tween => tween.stop());
        pileTweens = [];
    }

    function tweenPile(target, values, duration, delay = 0, ease = 'cubicInOut') {
        if (!duration) {
            Object.assign(target, values);
            return;
        }
        pileTweens.push(motion.tween(target, values, {
            durationMs: duration, delayMs: delay, ease,
        }));
    }

    function syncPocketBack(label, x, y, z, width, height, opacity, duration, delay) {
        const visible = shell.pileStyle.pileTheme === 'folder';
        let back = label.userData.folderBack;
        if (!back && !visible) return;
        if (!back) {
            back = new THREE.Sprite(new THREE.SpriteMaterial({transparent: true, depthTest: false, depthWrite: false}));
            back.renderOrder = -1;
            back.position.set(x, y + height * .025, z);
            back.material.opacity = opacity;
            back.userData.pocketOwner = label;
            label.userData.folderBack = back;
            scene.add(back);
        }
        const key = label.userData.pocket + ':' + labelTextSize;
        if (visible && back.userData.pocket !== key) {
            back.material.map?.dispose();
            back.material.map = createPocketTexture(label.userData, true);
            back.material.needsUpdate = true;
            back.userData.pocket = key;
        }
        back.visible = visible;
        gsap.killTweensOf(back.scale);
        back.scale.set(width, height * .88, 1);
        tweenPile(back.position, {x, y: y + height * .025, z}, duration);
        tweenPile(back.material, {opacity}, duration * .62, delay);
    }

    function showPiles({ animate = true, restore = null, refit = true } = {}) {
        if (!isPileView()) return;
        stopPileTweens();
        const duration = animate && !shell.reduced ? shell.layoutSeconds * 1000 : 0;
        const s = settingsForView();
        const w = meshHalfWidth * 2 * s.thumbnailScale;
        const h = meshHalfHeight * 2 * s.thumbnailScale;
        const options = layoutOptionsFor('video', s);
        options.columns = 3;
        if (!shell.mobileBeam) options.columnsByCode = {E:4};
        options.horizontalSpacing += 9;
        options.verticalSpacing += 10;
        options.codes = [...new Set(filteredLabels.map(label => label.categoryCode))]
            .sort((a, b) => 'BEAMS'.indexOf(a) - 'BEAMS'.indexOf(b));
        options.stacks = undefined;
        options.itemSizes = new Map(labelSprites.map(sprite => {
            const size = layoutSizeForObject(sprite);
            return [sprite.userData.id, { width: Math.max(size.width, w * 2.25), height: h * 1.48 }];
        }));
        const plan = layoutBeams(filteredLabels, options);
        const bounds = [];
        for (const item of plan.items) {
            const label = pileLabels.get(item.id);
            if (!label) continue;
            const x = item.left + item.cellWidth / 2;
            const y = item.position.y;
            const width = Math.min(item.cellWidth * .94, w * 2.19);
            label.userData.pileHome = {x, y, z: 1.6};
            const tag = (shell.pileStyle ?? pileLookDefaults).pileTheme !== 'folder';
            label.scale.set(width, h * (tag ? .25 : .44), 1);
            label.userData.baseScale.copy(label.scale);
            label.userData.fitHalfWidth = width / 2;
            label.userData.fitHalfHeight = label.scale.y / 2;
            label.userData.layoutFitHalfWidth = width / 2;
            label.userData.layoutFitHalfHeight = label.scale.y / 2;
            if (!duration || !label.userData.pilePlaced) label.position.set(x, y - h * .35, 1.6);
            label.userData.pilePlaced = true;
            bounds.push({...label.userData.pileHome, halfWidth: item.cellWidth / 2, halfHeight: h * .77});
        }
        renderBeamsHeaders(plan.headers);
        if (duration) fadeBeamsHeadersIn({ delay: 0, duration: Math.min(170, duration) });
        else beamsHeaderSprites.forEach(sprite => {sprite.material.opacity = 1;});
        pileViewTransform(duration);
        if (refit && bounds.length) {
            if (openPile) {
                fitOpenPile(duration);
            } else {
                fitCameraToPositions(bounds.concat(beamsHeaderSprites.map(sprite => ({
                    x: sprite.position.x, y: sprite.position.y, z: 0,
                    halfWidth: sprite.userData.fitHalfWidth, halfHeight: sprite.userData.fitHalfHeight,
                }))), { animate: Boolean(duration), duration });
            }
        }
        if (restore) {
            stopCameraTweens();
            const pose = normalizeCameraPose(restore);
            if (pose) {
                tweenPile(camera.position, pose.position, duration);
                tweenPile(controls.target, pose.target, duration);
            }
        }
        applyControlPolicy('video');
        sortActiveObjects();
        renderer.domElement.dataset.piles = String(pileLabels.size);
    }

    let expandedBounds = [];
    function pileViewTransform(duration, closing = false) {
        stopPileTweens();
        const focus = openPile && pileLabels.get(openPile)?.userData.pileHome;
        for (const [id, cards] of pileCards) {
            const label = pileLabels.get(id);
            if (!label?.userData.pileHome) continue;
            const home = label.userData.pileHome;
            const expanded = openPile === id;
            delete label.userData.newToFilter;
            const recede = Boolean(openPile && !expanded);
            const wasExpanded = label.userData.expanded;
            label.userData.expanded = expanded;
            const sizes = cards.map(layoutSizeForObject);
            const height = 2 * meshHalfHeight * settingsForView().thumbnailScale;
            const dx = recede && focus ? (home.x - focus.x) * .12 : 0;
            const dy = recede && focus ? (home.y - focus.y) * .12 : 0;
            const pocketOpacity = expanded ? 0 : recede ? .12 : 1;
            const fadeDelay = closing ? duration * (wasExpanded ? .12 : .35) : 0;
            syncPocketBack(label, home.x + dx, home.y + dy, recede ? -43 : -2,
                label.scale.x, height, pocketOpacity, duration, fadeDelay);
            const gap = settingsForView().beamsWithinGridGap;
            const grid = expanded
                ? spreadGrid(sizes, Math.min(cards.length, innerWidth < 720 ? 3 : 5), gap)
                : [];
            if (expanded) expandedBounds = [];
            cards.forEach((card, i) => {
                card.userData.fanTween?.kill();
                card.userData.fanRoll?.kill();
                const isNew = card.userData.newToFilter;
                delete card.userData.newToFilter;
                const size = sizes[i];
                const fan = pileHover === id ? shell.pileSpread : 1;
                const offset = folderCardPose(card.userData.instanceId, i, size, fan, shell.pileStyle);
                const x = home.x + (expanded ? grid[i].x : offset.x) + dx;
                const y = home.y + (expanded ? grid[i].y : offset.y) + dy;
                const z = expanded ? 1 : Math.min(i, 12) * .09 - (recede ? 41 : 0);
                if (expanded) {
                    expandedBounds.push({x, y, z, halfWidth: size.width / 2, halfHeight: size.height / 2});
                }
                const visible = expanded || i >= cards.length - 4;
                const isLeaving = card.visible && !visible;
                card.visible = visible || (isLeaving && Boolean(duration));
                if (!visible && !isLeaving) {
                    card.material.opacity = 0;
                    card.position.set(x, y, z);
                    return;
                }
                const centerDelay = expanded && duration
                    ? (Math.min(4, Math.hypot(grid[i].x / size.width, grid[i].y / size.height))
                        + stableUnit(card.userData.instanceId, 79) * .32) * shell.pileStyle.pileStagger * 1000
                    : 0;
                tweenPile(card.position, {x, y, z}, isNew ? 0 : duration, centerDelay);
                const roll = expanded ? 0 : offset.rotation;
                tweenPile(card.userData, {pileRotation:roll}, duration, centerDelay);
                if (isLeaving && duration) {
                    pileTweens.push(motion.tween(card.material, {opacity: 0}, {
                        durationMs: duration * 0.48, ease: MOTION.fadeEase,
                        onComplete: () => {card.visible = false;},
                    }));
                } else {
                    tweenPile(card.material, {opacity: visible ? (recede ? .12 : 1) : 0}, duration * .59, !wasExpanded ? fadeDelay : 0);
                }
            });
            label.visible = true;
            tweenPile(label.material, {opacity: pocketOpacity}, duration * .62, fadeDelay);
            tweenPile(label.position, {
                x: home.x + dx, y: home.y + dy - height * .37, z: recede ? -39 : 1.6,
            }, duration);
        }
        for (const sprite of beamsHeaderSprites) {
            tweenPile(sprite.material, {opacity: openPile ? .10 : 1}, duration * .54, closing ? duration * .42 : 0);
        }
    }

    function fitOpenPile(duration) {
        fitCameraToPositions(expandedBounds, {
            animate: Boolean(duration), duration, easing: MOTION.focusEase,
            toolbarSpace: innerWidth <= 720 ? 162 : 150,
        });
    }

    function togglePile(id) {
        if (!isPileView() || (id && !pileCards.has(id))) return false;
        const next = id === openPile ? null : id;
        if (next === openPile) return false;
        const duration = shell.reduced ? 0 : shell.pileStyle.pileSeconds * 1000;
        shell.pickAfter = performance.now() + duration;
        setHighlightedMesh(null);
        if (next) {
            beforePile = { camera: snapshotCameraForFocus(), panBounds };
            openPile = next;
            stopViewTweens();
            pileHover = null;
            pileViewTransform(duration);
            fitOpenPile(duration);
            renderer.domElement.dataset.expandedPile = next;
        } else {
            openPile = null;
            stopViewTweens();
            pileHover = null;
            pileViewTransform(duration, true);
            if (beforePile) {
                panBounds = beforePile.panBounds;
                keepCameraInBounds = false;
                restoreCameraFromFocusSnapshot(beforePile.camera, {animate: Boolean(duration), duration});
            }
            delete renderer.domElement.dataset.expandedPile;
            beforePile = null;
        }
        sortActiveObjects();
        shell.onPile(openPile);
        return true;
    }

    const retiringObjects = new Map();

    function detachObject(object) {
        scene.remove(object);
        if (object.isSprite) {
            object.material.map?.dispose();
            const back = object.userData.folderBack;
            if (back) {
                scene.remove(back);
                back.material.map?.dispose();
                back.material.dispose();
            }
        } else disposeColorizeOverlay(object);
        tiltedCards.delete(object);
        object.material.dispose();
    }

    function reclaimObject(key) {
        const departure = retiringObjects.get(key);
        if (!departure) return null;
        retiringObjects.delete(key);
        departure.scale.kill();
        departure.fade.kill();
        const object = departure.object;
        delete object.userData.reelRetiring;
        return object;
    }

    function clearRetiringObjects() {
        for (const key of retiringObjects.keys()) detachObject(reclaimObject(key));
    }

    function retireObject(object) {
        if (!object.visible || object.material.opacity < .01) return detachObject(object);
        const key = objectLayoutId(object);
        object.userData.reelRetiring = true;
        const back = object.userData.folderBack;
        const seconds = shell.motionStyle?.retire ?? .4;
        retiringObjects.set(key, {
            object,
            scale: gsap.to(object.scale, {x: 0, y: 0, z: 0, duration: seconds, ease: 'power2.inOut'}),
            fade: gsap.to([object.material, ...(back ? [back.material] : [])], {
                opacity: 0, duration: seconds, ease: 'power2.out', onComplete: () => {
                    retiringObjects.delete(key);
                    detachObject(object);
                },
            }),
        });
        if (back) gsap.to(back.scale, {x: 0, y: 0, duration: seconds, ease: 'power2.inOut'});
    }

    function reconcileFilter() {
        const labelsUsed = isBeamsVideoLayout() || representationUsesLabelNodes(viewState.representation);
        const rows = labelsUsed ? filteredLabels : [];
        const placements = !labelsUsed || isBeamsVideoLayout() ? videoPlacements() : [];
        const byId = new Map(activeObjects().map(object => [objectLayoutId(object), object]));
        const reuse = (id) => {
            const object = byId.get(id) ?? reclaimObject(id);
            byId.delete(id);
            if (object) gsap.to(object.material, {opacity: 1, duration: .24, overwrite: 'auto'});
            return object;
        };
        const retainedLabels = rows.map(row => reuse(row.id));
        const retainedClips = placements.map(({video, instanceId}) => reuse(instanceId ?? video.id));
        for (const object of byId.values()) retireObject(object);
        labelSprites = retainedLabels.filter(Boolean);
        videoMeshes = retainedClips.filter(Boolean);
        for (const label of labelSprites) {
            if (isPileView()) pileLabels.set(label.userData.id, label);
        }
        for (const card of videoMeshes) {
            const id = card.userData.pile;
            if (id) {
                if (!pileCards.has(id)) pileCards.set(id, []);
                pileCards.get(id).push(card);
            }
        }
        const countLabels = labelSprites.length, countClips = videoMeshes.length;
        createLabelSprites(rows.filter((_, index) => !retainedLabels[index]));
        createVideoMeshes(placements.filter((_, index) => !retainedClips[index]));
        for (const object of [...labelSprites.slice(countLabels), ...videoMeshes.slice(countClips)]) {
            object.userData.newToFilter = true;
            object.material.opacity = 0;
        }
    }

    let noteFade;
    function fadeSavedView() {
        noteFade?.kill();
        canvasContainer.querySelector('.saved-view-fade')?.remove();
        const frame = document.createElement('canvas');
        const scale = Math.min(1,1000/innerWidth);
        frame.width = Math.round(innerWidth*scale);
        frame.height = Math.round(innerHeight*scale);
        frame.className = 'saved-view-fade';
        frame.setAttribute('aria-hidden','true');
        renderer.render(scene,camera);
        frame.getContext('2d').drawImage(renderer.domElement,0,0,frame.width,frame.height);
        canvasContainer.append(frame);
        noteFade = gsap.to(frame,{opacity:0,duration:.42,ease:'power2.out',onComplete:()=>frame.remove()});
    }

    // The public shell drives this same scene. Legacy site/index.html keeps its
    // original control listeners for regression checks and the guided tour.
    if (shell) {
        mouse.set(2, 2);
        let selectionKey;
        return ensureExplorerData().then(async () => {
            await startApplication('free');
            document.addEventListener('visibilitychange', () => motion.resetClock());
            controls.addEventListener('start', () => {
                stopCameraTweens();
                cameraGesture = true;
                keepCameraInBounds = true;
                panKeyboardUntil = 0;
                shell.onDirty(true);
            });
            controls.addEventListener('end', () => {
                cameraGesture = false;
            });
            renderer.domElement.addEventListener('webglcontextlost', () => shell.onContext(true));
            renderer.domElement.addEventListener('webglcontextrestored', () => shell.onContext(false));
            const archive = {
                videos, labels, taxonomy: beamsTaxonomy, edges: similarityEdgesByRepresentation,
                axes: pixelFeatureNames,
            };
            const archiveFeatures = pixelFeaturesById;
            return {
                ...archive,
                switchCollection(collection) {
                    clearRetiringObjects();
                    if (localAxisStorage) {
                        for (const record of videos) {
                            thumbnails.get(record.id)?.dispose();
                            thumbnails.delete(record.id);
                            THREE.Cache.remove(`image:${record.thumbnailPath}`);
                        }
                    }
                    const next = collection ?? archive;
                    const axisValues = new Map();
                    localAxisStorage = collection ? {
                        getItem: (key) => axisValues.get(key),
                        setItem: (key, value) => axisValues.set(key, value),
                        removeItem: (key) => axisValues.delete(key),
                    } : null;
                    videos = next.videos;
                    labels = next.labels;
                    beamsTaxonomy = next.taxonomy;
                    similarityEdgesByRepresentation = next.edges;
                    pixelFeatureNames = next.axes;
                    pixelFeaturesById = collection
                        ? new Map(videos.map(({id, pixelFeatures}) => [id, pixelFeatures]))
                        : archiveFeatures;
                    selectionKey = undefined;
                    stopViewTweens();
                    return { videos, labels, taxonomy: beamsTaxonomy, edges: similarityEdgesByRepresentation,
                        axes: pixelFeatureNames, local: Boolean(collection) };
                },
                getAxes: () => readPixelXyAxes(localAxisStorage ?? getBrowserStorage(), pixelFeatureNames),
                setPresentation({minZoom = 10,maxZoom = 1500,language,xyLabels,xyInset,xyBottom,mobileBeam,links,pileStyle,motionStyle}) {
                    zoomPercentageInput.min = String(minZoom);
                    zoomPercentageInput.max = String(maxZoom);
                    applyViewZoomBounds();
                    const next = JSON.stringify([language,xyLabels,xyInset,xyBottom,mobileBeam,
                        pileStyle?.pileTheme, pileStyle?.folderColor, pileStyle?.folderReveal]);
                    if (next !== shell.presentationKey) {
                        shell.presentationKey = next;
                        shell.presentationChanged = true;
                    }
                    Object.assign(shell,{language,xyLabels,xyInset,xyBottom,mobileBeam,links,motionStyle, pileStyle: pileStyle ?? pileLookDefaults});
                },
                exportKnobs() {
                    return {views:structuredClone(viewSettingsByKey),camera:{panStep:Number(panStepInput.value),crosshair:crosshairEnabled},
                        axes:readPixelXyAxes(localAxisStorage ?? getBrowserStorage(),pixelFeatureNames)};
                },
                resetKnobs() {
                    const store = getBrowserStorage();
                    try {
                        (localAxisStorage ?? store)?.removeItem('ui.pixelXyAxes');
                    } catch {}
                    initializeViewSettings(true);
                    persistViewSettings();
                    panStepInput.value = panStepInput.defaultValue;
                    setCrosshairPreference(store,false);
                    setCrosshairEnabled(false);
                    shell.onCrosshair(false);
                    transformView(viewState.layout,{animate:false});
                    shell.onDirty(false);
                },
                show(active) {
                    const entering = active && !shell.active;
                    if (active !== shell.active) motion.resetClock();
                    shell.active = active;
                    if (entering && !shell.entered) {
                        shell.entered = true;
                        approachView(.58);
                    }
                    if (!active) {
                        cameraGesture = false;
                        keepCameraInBounds = false;
                        mouse.set(2, 2);
                        setHighlightedMesh(null);
                        clearHoverVideoPreview();
                    }
                    controls.enabled = active;
                },
                update([representation, layout], ids, axes, reduced, seconds, restore, beam) {
                    shell.reduced = reduced;
                    shell.layoutSeconds = seconds;
                    shell.pileSpread ??= 1.85;
                    const kind = representation === 'video-pixel' ? 'video' : representation;
                    const key = JSON.stringify([kind, ids, beam]);
                    const replace = selectionKey !== key;
                    const axesChanged = axes && JSON.stringify(axes) !== JSON.stringify(
                        readPixelXyAxes(localAxisStorage ?? getBrowserStorage(), pixelFeatureNames));
                    if (axesChanged) writePixelXyAxes(axes, localAxisStorage ?? getBrowserStorage(), pixelFeatureNames);
                    const presentationChanged = shell.presentationChanged;
                    shell.presentationChanged = false;
                    if (!replace && !axesChanged && viewState.representation === representation && viewState.layout === layout && !restore
                        && !(presentationChanged && (layout === 'xy-axis' || representation === 'beams'))) return;
                    if (restore && !reduced && shell.active) fadeSavedView();
                    stopViewTweens();
                    setHighlightedMesh(null);
                    // A missing selectionKey must yield false, not undefined:
                    // transformView defaults undefined animation flags to true.
                    const filterMotion = Boolean(selectionKey && replace && shell.active && !reduced && !restore
                        && representation === viewState.representation && layout === viewState.layout);
                    const newView = representation !== viewState.representation || layout !== viewState.layout;
                    if (replace) {
                        const wanted = new Set(ids.videos), words = new Set(ids.labels);
                        shell.fitEmbeddingCloud = kind === 'label' ? words.size < labels.length : wanted.size < videos.length;
                        filteredVideos = videos.filter(v => wanted.has(v.id));
                        filteredLabels = labels.filter(l => words.has(l.id)
                            && (representation !== 'beams' || ((!beam || l.categoryCode === beam)
                                && l.matchingVideoIds.some(id => wanted.has(id)))));
                        viewState = createViewState({representation, layout});
                        syncActiveViewSettings();
                        if (filterMotion && !openPile) {
                            stopPileTweens();
                            pileCards.clear();
                            pileLabels.clear();
                            reconcileFilter();
                        } else {
                            clearRetiringObjects();
                            renderActiveNodes();
                        }
                    } else if (viewState.representation !== representation) {
                        viewState = createViewState({representation, layout});
                        syncActiveViewSettings();
                    }
                    selectionKey = key;
                    shell.filterMotion = filterMotion;
                    if (filterMotion) shell.pickAfter = performance.now() + 480;
                    const animate = (!replace || filterMotion) && !reduced && !restore;
                    transformView(layout, {animate, fitAnimate: animate, duration: Math.max(filterMotion ? 480 : 0, seconds * 1000)});
                    shell.filterMotion = false;
                    if (restore) setCameraPose(restore);
                    else if (newView) approachView(animate ? seconds + .08 : .21);
                    shell.onDirty(Boolean(restore));
                    renderer.domElement.dataset.layout = layout;
                    renderer.domElement.dataset.space = representation;
                    renderer.domElement.dataset.nodes = String(activeObjects().length);
                },
                similarityThreshold(space) {
                    const layout = viewState.representation === space ? viewState.layout : '3d';
                    return settingsForView(space, layout).similarityThreshold;
                },
                getKnobs() { return {...settingsForView(), panStep: Number(panStepInput.value),
                    zoom: Number(zoomPercentageInput.value), crosshair: crosshairEnabled}; },
                getViewKnobs() { return structuredClone(viewSettingsByKey); },
                tuneView(representation, layout, name, value) {
                    const settings = settingsForView(representation, layout);
                    settings[name] = normalizeViewSetting(name, value);
                    persistViewSettings();
                    if (representation === viewState.representation && layout === viewState.layout) {
                        syncActiveViewSettings();
                        if (name.startsWith('similarity')) {
                            if (highlightedMesh) applyLabelHoverState(highlightedMesh);
                        } else transformView(viewState.layout, {animate: false, fitAnimate: false});
                    }
                    return settings[name];
                },
                tune(name, value) {
                    if (name === 'panStep') return void (panStepInput.value = String(value));
                    if (name === 'zoom') { setZoomPercentage(value); shell.onDirty(true); return; }
                    if (name === 'crosshair') {
                        setCrosshairPreference(getBrowserStorage(), value);
                        setCrosshairEnabled(value);
                        shell.onCrosshair(value);
                        return;
                    }
                    updateActiveViewSetting(name, value);
                    if (name.startsWith('similarity')) {
                        if (highlightedMesh) applyLabelHoverState(highlightedMesh);
                    } else transformView(viewState.layout, {animate: false, fitAnimate: false});
                },
                quality(pixelLimit) {
                    if (shell.pixelLimit === pixelLimit) return;
                    shell.pixelLimit = pixelLimit;
                    resizeRenderer();
                },
                openPile: togglePile,
                holdRecord(kind, id) {
                    const object = pickableObjects().find(candidate =>
                        candidate.userData.kind === kind && candidate.userData.id === id);
                    if (!object) return null;
                    const rect = recordFlight(object);
                    if (!rect || rect.left >= innerWidth || rect.top >= innerHeight
                        || rect.left + rect.width <= 0 || rect.top + rect.height <= 0) return null;
                    const material = object.material;
                    const wasVisible = material.visible;
                    material.visible = false;
                    shell.returningRecord = true;
                    shell.heldRecord = object;
                    controls.enabled = false;
                    return {
                        rect,
                        release() {
                            material.visible = wasVisible;
                            // Paint the restored tile before removing the overlaid frame.
                            renderer.render(scene, camera);
                            motion.resetClock();
                            shell.returningRecord = false;
                            shell.heldRecord = null;
                            controls.enabled = shell.active;
                        },
                    };
                },

                playback(orbit, muted, speed, tint, wiggle, goo, spread, labelColors, letterMotion, gooAmount = 1) {
                    shell.letterMotion = letterMotion;
                    shell.pileSpread = spread;
                    shell.goo = goo;
                    shell.gooAmount = gooAmount;
                    shell.wiggle = wiggle;
                    shell.muted = muted;
                    if (hoverPreviewVideo) hoverPreviewVideo.muted = muted;
                    controls.autoRotateSpeed = speed;
                    autoRotateToggle.checked = orbit;
                    applyControlPolicy(viewState.layout);
                    if (colorizeMode !== (tint || 'off')) applyColorizeMode(tint || 'off');
                    const sourceByVideo = tint === 'source' ? new Map(videos.map(({id, source}) => [id, source])) : null;
                    for (const sprite of labelSprites) {
                        const record = sprite.userData;
                        const sources = sourceByVideo
                            ? new Set(record.matchingVideoIds.map(id => sourceByVideo.get(id)))
                            : new Set();

                        const sourceFill = sources.size === 1
                            ? COLORIZE_SOURCE_FILLS[[...sources][0]] : '#ffffff';
                        const color = isPileView() ? '#ffffff'
                            : tint === 'source' ? sourceFill
                            : tint === 'category' || labelColors ? getCategoryColor(record.categoryCode) : '#ffffff';
                        sprite.material.color.set(color);
                    }
                },
                pose() {
                    syncNavigationZoom();
                    // GSAP decorates animated vectors with circular _gsap references.
                    return normalizeCameraPose({position: camera.position, target: controls.target,
                        zoomPercentage: Number(zoomPercentageInput.value)});
                },
                fit(animate) { fitView({animate}); shell.onDirty(false); },
                pan(direction) { panCamera(direction); shell.onDirty(true); },
                zoom(amount) {
                    stopCameraTweens();
                    setZoomPercentage(Number(zoomPercentageInput.value) * amount, !shell.reduced);
                    shell.onDirty(true);
                },
            };
        });
    }
}
