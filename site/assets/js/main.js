import {
    buildMediaUrl,
    validateAssetRecord,
    validateLabelRecord,
} from './asset-utils.js';
import { getCategoryColor, getRepresentationFilterVisibility, matchingVideosForLabel } from './label-utils.js';
import {
    edgesForThreshold,
    mergeHighlightContexts,
    opacityForDimStrength,
    relatedNodeIds,
    validateSimilarityEdges,
} from './similarity-utils.js';
import {
    canOpenPopover,
    crosshairVisibleForState,
    getCrosshairPreference,
    isPointerDrag,
    setCrosshairPreference,
    syncBillboardQuaternions,
} from './interaction-utils.js';
import { SITE_CONFIG } from './site-config.js';
import { createUiPanes } from './ui-pane.js';
import { createTourController } from './tour-controller.js';
import { DUMMY_TOUR_STEPS } from './tour-steps.js';
import {
    cameraDistanceForZoom,
    calculateRobustBounds,
    computeFitDistance,
    createViewState,
    filterVisualizationNodes,
    fitTargetOffsetForSafeViewport,
    fitCameraLimits,
    getControlPolicy,
    layoutBeams,
    layoutNodes,
    panDeltaForDirection,
    planViewTransition,
    safeViewportForInsets,
    zoomPercentageForDistance,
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
    let similarityLineGroup = null;
    let similarityLines = [];
    let similarityEdgesByRepresentation = {
        video: [],
        label: [],
    };
    let beamsTaxonomy = null;
    const similarityThresholdByRepresentation = {
        video: 0.54,
        label: 0.54,
    };
    const similarityDimByRepresentation = {
        video: 0.65,
        label: 0.65,
    };
    let runtimeManifest = null;
    let uiPanes = null;
    let viewState = createViewState();
    const mouse = new THREE.Vector2();
    let highlightedMesh = null;
    let hoverHighlight = null;
    let tourHighlight = null;
    let tourController = null;
    const meshHalfWidth = 16;
    const meshHalfHeight = meshHalfWidth * (455 / 256);
    const defaultLabelFontSize = 56;
    const defaultLabelSpriteHeight = 30;
    let labelTextSize = defaultLabelFontSize;
    let objectPositionTweens = [];
    let cameraPositionTween = null;
    let targetTween = null;
    const visualizationSettings = {
        scatterScale: 2.5,
        gridGap: 8,
        gridColumns: 15,
    };
    const navigationSettings = {
        fitDistance: null,
        zoomStep: 10,
        panStep: 20,
    };
    const gridColumnsByRepresentation = {
        video: 15,
        label: 10,
    };
    let activeFilters = {
        category: [],
        label: [],
        source: []
    };
    const uiPaneParams = {
        filters: {
            category: [],
            label: [],
            source: [],
        },
        stats: {
            total: 0,
            visible: 0,
        },
        labelTextSize: defaultLabelFontSize,
        gridGap: visualizationSettings.gridGap,
        gridColumns: visualizationSettings.gridColumns,
        scatterScale: visualizationSettings.scatterScale,
        similarityThreshold: 0.54,
        similarityDim: 0.65,
        zoomPercentage: 100,
        panStep: navigationSettings.panStep,
        crosshair: false,
    };
    const uiPaneOptions = {
        representation: 'video',
        layout: '3d',
        hasSimilarityEdges: false,
        filters: {
            category: [],
            label: [],
            source: [],
        },
    };
    const pointerGesture = {
        pointerId: null,
        start: null,
        current: null,
    };

    // DOM Elements
    const preloader = document.getElementById('preloader-modal');
    const startButton = document.getElementById('start-button');
    const guidedTourButton = document.getElementById('guided-tour-button');
    const canvasContainer = document.getElementById('canvas-container');
    const viewToolbar = document.getElementById('view-toolbar');
    const tweakpaneSidebar = document.getElementById('tweakpane-sidebar');
    const tweakpaneNav = document.getElementById('tweakpane-nav');
    const crosshairOverlay = document.getElementById('crosshair-overlay');
    const crosshairHorizontal = document.getElementById('crosshair-horizontal');
    const crosshairVertical = document.getElementById('crosshair-vertical');
    const toolbarVideoButton = document.getElementById('toolbar-video-button');
    const toolbarLabelButton = document.getElementById('toolbar-label-button');
    const toolbar3dButton = document.getElementById('toolbar-3d-button');
    const toolbarGridButton = document.getElementById('toolbar-grid-button');
    const toolbarScatterButton = document.getElementById('toolbar-scatter-button');
    const toolbarBeamsButton = document.getElementById('toolbar-beams-button');
    const toolbarOrbitSwitch = document.getElementById('toolbar-orbit-switch');
    const toolbarFitButton = document.getElementById('toolbar-fit-button');
    
    // Filter UI
    const categoryFilter = document.getElementById('category-filter');
    const labelFilter = document.getElementById('label-filter');
    const sourceFilter = document.getElementById('source-filter');
    const videoCountEl = document.getElementById('video-count');
    const filteredCountEl = document.getElementById('filtered-count');
    const labelFilterGroup = document.getElementById('label-filter-group');
    const sourceFilterGroup = document.getElementById('source-filter-group');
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

    // Video Overlay UI
    const videoOverlay = document.getElementById('video-overlay');
    const overlayClose = document.getElementById('overlay-close');
    const overlayVideo = document.getElementById('overlay-video');
    const overlayTitle = document.getElementById('overlay-title');
    const overlayCategory = document.getElementById('overlay-category');
    const overlayLabel = document.getElementById('overlay-label');
    const overlaySource = document.getElementById('overlay-source');
    const overlayPath = document.getElementById('overlay-path');
    const labelOverlayDetails = document.getElementById('label-overlay-details');
    const matchingVideoCountEl = document.getElementById('matching-video-count');
    const matchingVideoList = document.getElementById('matching-video-list');
    let previousFocusedElement = null;

    // Debug Panel UI
    const debugPanel = document.getElementById('debug-panel');
    const debugStats = document.getElementById('debug-stats');
    const debugContent = document.getElementById('debug-content');
    const debugOpenBtn = document.getElementById('debug-open-btn');
    const debugToggleBtn = document.getElementById('debug-toggle-btn');
    let appStarted = false;
    const performanceStats = {
        lastFrameAt: null,
        lastReportAt: null,
        frameMs: 0,
        fps: 0,
    };
    
    // --- DEBUG LOGGING ---
    function debugLog(message, data = null) {
        if (!debugContent) return;
        const timestamp = new Date().toLocaleTimeString();
        const logEntry = document.createElement('div');
        let logMessage = `[${timestamp}] ${message}`;
        if (data) {
            logMessage += `: ${JSON.stringify(data, null, 2)}`;
        }
        logEntry.textContent = logMessage;
        debugContent.appendChild(logEntry);
        debugContent.scrollTop = debugContent.scrollHeight;
    }

    function performanceNow() {
        return globalThis.performance?.now?.() ?? Date.now();
    }

    function updateDebugPerformanceStats(now) {
        if (!debugStats || !renderer) return;
        if (performanceStats.lastFrameAt !== null) {
            const frameMs = Math.max(0, now - performanceStats.lastFrameAt);
            performanceStats.frameMs = frameMs;
            const instantFps = frameMs > 0 ? 1000 / frameMs : 0;
            performanceStats.fps = performanceStats.fps === 0
                ? instantFps
                : (performanceStats.fps * 0.9) + (instantFps * 0.1);
        }
        performanceStats.lastFrameAt = now;
        if (
            performanceStats.lastReportAt !== null
            && now - performanceStats.lastReportAt < 1000
        ) {
            return;
        }
        performanceStats.lastReportAt = now;
        const memory = renderer.info?.memory ?? {};
        debugStats.textContent = [
            `FPS ${performanceStats.fps.toFixed(1)}`,
            `MS ${performanceStats.frameMs.toFixed(1)}`,
            `MEM geoms ${memory.geometries ?? 0} / textures ${memory.textures ?? 0}`,
        ].join('  ·  ');
    }

    function getBrowserStorage() {
        try {
            return globalThis.localStorage;
        } catch {
            return null;
        }
    }

    function hasSeenTourOnboarding() {
        try {
            return getBrowserStorage()?.getItem('tour.onboardingSeen') === 'true';
        } catch {
            return false;
        }
    }

    function setCrosshairEnabled(enabled) {
        uiPaneParams.crosshair = Boolean(enabled);
        setCrosshairPreference(getBrowserStorage(), uiPaneParams.crosshair);
        updateCrosshairVisibility();
        uiPanes?.refreshValues();
    }

    function updateCrosshairVisibility() {
        if (!crosshairOverlay) return;
        const coarsePointer = globalThis.matchMedia?.('(pointer: coarse)').matches ?? false;
        const visible = crosshairVisibleForState({
            enabled: uiPaneParams.crosshair,
            modalOpen: document.body.classList.contains('modal-open'),
            welcomeOpen: preloader.open !== false,
            coarsePointer,
        });
        crosshairOverlay.hidden = !visible;
        document.body.classList.toggle('crosshair-enabled', visible);
    }

    function selectLegacyRadio(name, value) {
        const radio = document.querySelector(
            `input[name="${name}"][value="${value}"]`,
        );
        if (!radio) return;
        radio.checked = true;
        radio.dispatchEvent(new Event('change', { bubbles: true }));
    }

    function setToolbarButtonState(button, active) {
        if (!button) return;
        button.variant = active ? 'primary' : 'neutral';
    }

    function syncToolbarState() {
        setToolbarButtonState(toolbarVideoButton, viewState.representation === 'video');
        setToolbarButtonState(toolbarLabelButton, viewState.representation === 'label');
        setToolbarButtonState(toolbar3dButton, viewState.layout === '3d');
        setToolbarButtonState(toolbarGridButton, viewState.layout === '2d-grid');
        setToolbarButtonState(toolbarScatterButton, viewState.layout === '2d-scatter');
        setToolbarButtonState(toolbarBeamsButton, viewState.layout === 'beams');
        if (toolbarBeamsButton) toolbarBeamsButton.hidden = viewState.representation !== 'label';
        if (toolbarOrbitSwitch) toolbarOrbitSwitch.checked = autoRotateToggle.checked;
    }

    function createDriver(config) {
        const driverFactory = globalThis.driver?.js?.driver;
        if (typeof driverFactory !== 'function') {
            throw new Error('Driver.js is unavailable');
        }
        return driverFactory(config);
    }

    function endTour() {
        clearTourHighlight();
        document.body.classList.remove('tour-active');
        debugOpenBtn.hidden = false;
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
        preloader.open = false;
        updateCrosshairVisibility();
        await init();
        animate();
        if (mode === 'guided') {
            document.body.classList.add('tour-active');
            await tourController?.start();
        }
    }

    startButton.addEventListener('click', () => startApplication('free'));
    guidedTourButton.addEventListener('click', () => startApplication('guided'));
    if (hasSeenTourOnboarding()) {
        startApplication('free');
    }

    async function init() {
        debugLog('Application starting...');
        
        // Basic Scene Setup
        scene = new THREE.Scene();
        similarityLineGroup = new THREE.Group();
        scene.add(similarityLineGroup);
        beamsHeaderGroup = new THREE.Group();
        scene.add(beamsHeaderGroup);
        camera = new THREE.PerspectiveCamera(60, window.innerWidth / window.innerHeight, 0.1, 2000);
        camera.position.z = 280; // Reduced by 100% from 560
        
        renderer = new THREE.WebGLRenderer({ antialias: true });
        renderer.setSize(window.innerWidth, window.innerHeight);
        canvasContainer.appendChild(renderer.domElement);
        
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
        uiPaneParams.crosshair = getCrosshairPreference(getBrowserStorage(), false);
        updateCrosshairVisibility();

        // Setup UI
        setupFilters();
        setupEventListeners();
        uiPanes = createUiPanes({
            sidebarHost: tweakpaneSidebar,
            navigationHost: tweakpaneNav,
            params: uiPaneParams,
            options: uiPaneOptions,
            callbacks: {
                filterChange: handleUiFilterChange,
                clearFilters: clearFilters,
                labelTextSize: (value) => setLegacyInput(labelSizeSlider, value, 'input'),
                gridGap: (value) => setLegacyInput(gridGapSlider, value, 'input'),
                gridColumns: (value) => setLegacyInput(gridColumnsInput, value, 'change'),
                scatterScale: (value) => setLegacyInput(scatterScaleSlider, value, 'input'),
                similarityThreshold: (value) => setLegacyInput(
                    similarityThresholdSlider,
                    value,
                    'input',
                ),
                similarityDim: (value) => setLegacyInput(similarityDimSlider, value, 'input'),
                zoomChange: (value) => setLegacyInput(
                    zoomPercentageInput,
                    value,
                    'change',
                ),
                panStepChange: (value) => setLegacyInput(panStepInput, value, 'change'),
                zoomOut: () => setZoomPercentage(uiPaneParams.zoomPercentage - navigationSettings.zoomStep),
                zoomIn: () => setZoomPercentage(uiPaneParams.zoomPercentage + navigationSettings.zoomStep),
                pan: panCamera,
                fit: () => fitView(),
                crosshairChange: setCrosshairEnabled,
            },
        });
        refreshUiPaneState();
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
                onTourPopoverRender: () => fitView({
                    animate: false,
                    preserveZoom: true,
                }),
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
    ) {
        if (
            artifact?.schemaVersion !== 1
            || artifact.projectionVersion !== 'projection-2d-v1'
            || artifact.space !== space
            || artifact.vectorSpaceVersion !== vectorVersion
            || artifact.sourceManifestSha256 !== sourceManifestSha256
            || artifact.assetCount !== expectedIds.length
            || !Array.isArray(artifact.coordinates)
        ) {
            throw new Error(`${space} 2D projection metadata is invalid`);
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
                || item.coordinates.length !== 2
                || item.coordinates.some((value) => !Number.isFinite(value))
            ) {
                throw new Error(`${space} 2D projection has an invalid ID join`);
            }
            seen.add(item.id);
            coordinates.set(item.id, item.coordinates.map(Number));
        });
        if (seen.size !== expected.size) {
            throw new Error(`${space} 2D projection is incomplete`);
        }
        return coordinates;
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
    ) {
        const expectedPath = `assets/data/projections/${space}-2d-v1.json`;
        if (
            !spec
            || spec.path !== expectedPath
            || spec.sourceManifestSha256 !== sourceManifestSha256
        ) {
            throw new Error(`${space} 2D projection selection is missing or unsafe`);
        }
        const artifact = await fetchJsonArtifact(spec.path, spec.sha256);
        return validateProjectionData(
            artifact,
            space,
            expectedIds,
            vectorVersion,
            sourceManifestSha256,
        );
    }

    async function loadSimilarityEdges(
        spec,
        space,
        expectedIds,
        vectorVersion,
        sourceManifestSha256,
    ) {
        if (!spec) return [];
        const expectedPath = space === 'video'
            ? 'assets/data/video-similarity-edges.v1.json'
            : 'assets/data/label-similarity-edges.v1.json';
        if (
            spec.path !== expectedPath
            || spec.sourceManifestSha256 !== sourceManifestSha256
        ) {
            throw new Error(`unsafe ${space} similarity edge path`);
        }
        const edgeData = await fetchJsonArtifact(spec.path, spec.sha256);
        const edgeErrors = validateSimilarityEdges(edgeData?.edges, expectedIds);
        if (
            edgeData?.schemaVersion !== 1
            || edgeData.edgeVersion !== `${space}-cosine-edges-v1`
            || (space === 'video' && edgeData.space !== 'video')
            || edgeData.vectorSpaceVersion !== vectorVersion
            || edgeData.metric !== 'cosine'
            || edgeData.sourceManifestSha256 !== sourceManifestSha256
            || edgeErrors.length > 0
        ) {
            throw new Error(
                `invalid ${space} similarity edges: ${edgeErrors.join(', ')}`,
            );
        }
        const recommendedThreshold = Number(
            edgeData.similarityDistribution?.p90,
        );
        if (Number.isFinite(recommendedThreshold)) {
            const min = Number(similarityThresholdSlider.min);
            const max = Number(similarityThresholdSlider.max);
            similarityThresholdByRepresentation[space] = Math.min(
                max,
                Math.max(min, Math.round(recommendedThreshold * 100) / 100),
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
                || typeof manifest.sourceManifests?.video !== 'string'
                || typeof manifest.sourceManifests?.label !== 'string'
            ) {
                throw new Error('runtime requires both selected 2D projections');
            }
            const [videoCoordinates, labelCoordinates] = await Promise.all([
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
            ]);
            videos = videos.map((video) => ({
                ...video,
                coordinates2d: videoCoordinates.get(video.id),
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
            similarityEdgesByRepresentation = {
                video: videoEdges,
                label: labelEdges,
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

        populateSelect(categoryFilter, categories);
        updateLabelFilter(); // Initial population of labels
        populateSelect(sourceFilter, sources);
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
        const total = viewState.representation === 'video' ? videos.length : labels.length;
        const visible = viewState.representation === 'video'
            ? filteredVideos.length
            : filteredLabels.length;
        const noun = viewState.representation === 'video' ? 'videos' : 'labels';
        videoCountEl.textContent = `${total} ${noun}`;
        filteredCountEl.textContent = `${visible} visible`;
        uiPaneParams.stats.total = total;
        uiPaneParams.stats.visible = visible;
        uiPanes?.refreshValues();
    }

    function activeSimilarityEdges() {
        return similarityEdgesByRepresentation[viewState.representation] ?? [];
    }

    function syncSimilarityControlsForRepresentation() {
        const threshold = similarityThresholdByRepresentation[viewState.representation];
        const dimStrength = similarityDimByRepresentation[viewState.representation];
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

    function refreshUiPaneState() {
        uiPaneOptions.representation = viewState.representation;
        uiPaneOptions.layout = viewState.layout;
        uiPaneOptions.hasSimilarityEdges = activeSimilarityEdges().length > 0;
        uiPaneOptions.filters.category = selectedOptionsFor(categoryFilter);
        uiPaneOptions.filters.label = selectedLabelOptions();
        uiPaneOptions.filters.source = selectedOptionsFor(sourceFilter);
        uiPaneParams.filters.category = [...activeFilters.category];
        uiPaneParams.filters.label = [...activeFilters.label];
        uiPaneParams.filters.source = [...activeFilters.source];
        uiPaneParams.labelTextSize = labelTextSize;
        uiPaneParams.gridGap = visualizationSettings.gridGap;
        uiPaneParams.gridColumns = visualizationSettings.gridColumns;
        uiPaneParams.scatterScale = visualizationSettings.scatterScale;
        uiPaneParams.similarityThreshold = (
            similarityThresholdByRepresentation[viewState.representation]
        );
        uiPaneParams.similarityDim = similarityDimByRepresentation[viewState.representation];
        uiPaneParams.zoomPercentage = Number(zoomPercentageInput.value);
        uiPaneParams.panStep = Number(panStepInput.value);
        syncToolbarState();
        uiPanes?.refresh();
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
        }[filterKey];
        syncSelectSelection(select, values);
        if (filterKey === 'category') updateLabelFilter();
        applyFilters();
        refreshUiPaneState();
    }

    function clearFilters() {
        const currentMode = viewState.layout;
        activeFilters.category = [];
        activeFilters.label = [];
        activeFilters.source = [];
        syncSelectSelection(categoryFilter, []);
        syncSelectSelection(labelFilter, []);
        syncSelectSelection(sourceFilter, []);
        updateLabelFilter();
        applyFilters();
        refreshUiPaneState();
        debugLog(`Current layout preserved: ${currentMode}`);
    }

    function syncGridColumnsControl() {
        const count = viewState.representation === 'label'
            ? labels.length
            : videos.length;
        const defaultColumns = Math.max(1, Math.ceil(Math.sqrt(count)));
        const current = gridColumnsByRepresentation[viewState.representation]
            || defaultColumns;
        visualizationSettings.gridColumns = current;
        gridColumnsInput.value = String(current);
        gridColumnsValue.textContent = String(current);
    }

    function updateFilterVisibility() {
        const visibility = getRepresentationFilterVisibility(viewState.representation);
        labelFilterGroup.hidden = !visibility.showLabel;
        sourceFilterGroup.hidden = !visibility.showSource;
        labelSizeGroup.hidden = !visibility.showLabelSize;
        gridSettingsGroup.hidden = viewState.layout !== '2d-grid';
        scatterSettingsGroup.hidden = viewState.layout !== '2d-scatter';
        similaritySettingsGroup.hidden = (
            !visibility.showSimilarityThreshold || activeSimilarityEdges().length === 0
        );
        if (uiPanes) refreshUiPaneState();
    }

    function clearSimilarityLines() {
        similarityLines.forEach(({ line }) => {
            line.geometry.dispose();
            line.material.dispose();
            similarityLineGroup?.remove(line);
        });
        similarityLines = [];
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
        similarityLines.forEach(({ line, sourceId, targetId }) => {
            const source = objectsById.get(sourceId);
            const target = objectsById.get(targetId);
            if (!source || !target) {
                line.visible = false;
                return;
            }
            const values = line.geometry.attributes.position.array;
            values[0] = source.position.x;
            values[1] = source.position.y;
            values[2] = source.position.z;
            values[3] = target.position.x;
            values[4] = target.position.y;
            values[5] = target.position.z;
            line.geometry.attributes.position.needsUpdate = true;
            line.visible = true;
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

    function renderSimilarityHighlights() {
        const contexts = [hoverHighlight, tourHighlight].filter(Boolean);
        const merged = mergeHighlightContexts(contexts);
        const objects = activeObjects();
        clearSimilarityLines();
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
                    color: 0x79c7ff,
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
                ?? similarityThresholdByRepresentation[viewState.representation],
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
                    ?? similarityDimByRepresentation[viewState.representation],
            ),
        };
        renderSimilarityHighlights();
    }

    // --- 3D MESH CREATION ---
    function clearSceneObjects() {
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
                    mesh.material.map = texture;
                    mesh.material.color.set(0xffffff);
                    mesh.material.needsUpdate = true;
                },
                undefined,
                (err) => {
                    debugLog(`Failed to load texture: ${video.thumbnailPath}`, err);
                }
            );

            mesh.userData = {
                ...video,
                kind: 'video',
                baseScale: mesh.scale.clone(),
                fitHalfWidth: meshHalfWidth,
                fitHalfHeight: meshHalfHeight,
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

    function clearBeamsHeaders() {
        beamsHeaderSprites.forEach((sprite) => {
            beamsHeaderGroup?.remove(sprite);
            sprite.material.map?.dispose();
            sprite.material.dispose();
        });
        beamsHeaderSprites = [];
    }

    function createBeamsHeaderTexture(header) {
        const canvas = document.createElement('canvas');
        const context = canvas.getContext('2d');
        const padding = 12;
        const titleFontSize = 22;
        const subtitleFontSize = 13;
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
        headers.forEach((header) => {
            const texture = createBeamsHeaderTexture(header);
            const material = new THREE.SpriteMaterial({
                map: texture,
                transparent: true,
                depthTest: false,
                depthWrite: false,
                opacity: 0.72,
            });
            const sprite = new THREE.Sprite(material);
            const aspect = texture.image.width / texture.image.height;
            const height = 18;
            sprite.scale.set(aspect * height, height, 1);
            sprite.position.set(
                header.position.x,
                header.position.y,
                header.position.z,
            );
            sprite.userData = {
                kind: 'beams-header',
                fitHalfWidth: (aspect * height) / 2,
                fitHalfHeight: height / 2,
            };
            beamsHeaderSprites.push(sprite);
            beamsHeaderGroup.add(sprite);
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
                baseScale: sprite.scale.clone(),
                fitHalfWidth: (aspect * height) / 2,
                fitHalfHeight: height / 2,
            };
            labelSprites.push(sprite);
            scene.add(sprite);
        });
        debugLog(`Created ${labelSprites.length} label sprites.`);
    }

    function updateLabelTextSize(value) {
        const min = Number(labelSizeSlider.min);
        const max = Number(labelSizeSlider.max);
        const nextSize = Math.min(max, Math.max(min, Number(value)));
        if (!Number.isFinite(nextSize)) return;

        labelTextSize = nextSize;
        labelSizeSlider.value = String(nextSize);
        labelSizeValue.textContent = `${nextSize}px`;
        if (viewState.representation !== 'label') return;

        clearLabelHoverState();
        if (highlightedMesh) {
            highlightedMesh.scale.copy(highlightedMesh.userData.baseScale);
            highlightedMesh = null;
        }

        labelSprites.forEach((sprite) => {
            const previousTexture = sprite.material.map;
            const texture = createLabelTexture(sprite.userData);
            const aspect = texture.image.width / texture.image.height;
            const height = labelSpriteHeight();
            sprite.material.map = texture;
            sprite.material.needsUpdate = true;
            previousTexture?.dispose();
            sprite.scale.set(aspect * height, height, 1);
            sprite.userData.baseScale = sprite.scale.clone();
            sprite.userData.fitHalfWidth = (aspect * height) / 2;
            sprite.userData.fitHalfHeight = height / 2;
        });
        transformView(viewState.layout, { animate: false, fitAnimate: false });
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
        // View controls
        toolbarVideoButton.addEventListener('click', () => {
            selectLegacyRadio('representation', 'video');
        });
        toolbarLabelButton.addEventListener('click', () => {
            selectLegacyRadio('representation', 'label');
        });
        toolbar3dButton.addEventListener('click', () => {
            selectLegacyRadio('visualization', '3d');
        });
        toolbarGridButton.addEventListener('click', () => {
            selectLegacyRadio('visualization', '2d-grid');
        });
        toolbarScatterButton.addEventListener('click', () => {
            selectLegacyRadio('visualization', '2d-scatter');
        });
        toolbarBeamsButton.addEventListener('click', () => {
            if (viewState.representation === 'label') {
                selectLegacyRadio('visualization', 'beams');
            }
        });
        toolbarOrbitSwitch.addEventListener('wa-change', (event) => {
            autoRotateToggle.checked = event.target.checked;
            autoRotateToggle.dispatchEvent(new Event('change', { bubbles: true }));
        });
        toolbarFitButton.addEventListener('click', () => fitView());
        document.querySelectorAll('input[name="representation"]').forEach((radio) => {
            radio.addEventListener('change', (event) => {
                setRepresentation(event.target.value);
            });
        });
        document.querySelectorAll('input[name="visualization"]').forEach(radio => {
            radio.addEventListener('change', (e) => transformView(e.target.value));
        });
        labelSizeSlider.addEventListener('input', (event) => {
            updateLabelTextSize(event.target.value);
        });
        gridGapSlider.addEventListener('input', (event) => {
            visualizationSettings.gridGap = Number(event.target.value);
            gridGapValue.textContent = String(visualizationSettings.gridGap);
            if (viewState.layout === '2d-grid') {
                transformView(viewState.layout, { animate: false, fitAnimate: false });
            }
        });
        gridColumnsInput.addEventListener('change', (event) => {
            const min = Number(gridColumnsInput.min);
            const max = Number(gridColumnsInput.max);
            const requested = Number(event.target.value);
            if (!Number.isFinite(requested)) {
                syncGridColumnsControl();
                return;
            }
            const value = Math.min(max, Math.max(min, Math.floor(requested)));
            gridColumnsByRepresentation[viewState.representation] = value;
            visualizationSettings.gridColumns = value;
            gridColumnsInput.value = String(value);
            gridColumnsValue.textContent = String(value);
            if (viewState.layout === '2d-grid') {
                transformView(viewState.layout, { animate: false, fitAnimate: false });
            }
        });
        scatterScaleSlider.addEventListener('input', (event) => {
            visualizationSettings.scatterScale = Number(event.target.value);
            scatterScaleValue.textContent = `${visualizationSettings.scatterScale}×`;
            if (viewState.layout === '2d-scatter') {
                transformView(viewState.layout, { animate: false, fitAnimate: false });
            }
        });
        similarityThresholdSlider.addEventListener('input', (event) => {
            const value = Number(event.target.value);
            similarityThresholdByRepresentation[viewState.representation] = value;
            similarityThresholdValue.textContent = value.toFixed(2);
            if (highlightedMesh) {
                applyLabelHoverState(highlightedMesh);
            } else {
                renderSimilarityHighlights();
            }
        });
        similarityDimSlider.addEventListener('input', (event) => {
            const value = Number(event.target.value);
            similarityDimByRepresentation[viewState.representation] = value;
            similarityDimValue.textContent = `${Math.round(value * 100)}%`;
            if (highlightedMesh) {
                applyLabelHoverState(highlightedMesh);
            } else {
                renderSimilarityHighlights();
            }
        });

        // Orbit toggle
        autoRotateToggle.addEventListener('change', (e) => {
            controls.autoRotate = viewState.layout === '3d' && e.target.checked;
        });
        fitViewButton.addEventListener('click', () => fitView());
        navigationFitButton.addEventListener('click', () => fitView());
        zoomOutButton.addEventListener('click', () => {
            setZoomPercentage(Number(zoomPercentageInput.value) - navigationSettings.zoomStep);
        });
        zoomInButton.addEventListener('click', () => {
            setZoomPercentage(Number(zoomPercentageInput.value) + navigationSettings.zoomStep);
        });
        zoomPercentageInput.addEventListener('change', (event) => {
            setZoomPercentage(event.target.value);
        });
        panStepInput.addEventListener('change', (event) => {
            const value = Number(event.target.value);
            if (Number.isFinite(value) && value >= 0) {
                navigationSettings.panStep = value;
                panStepInput.value = String(value);
                uiPaneParams.panStep = value;
                uiPanes?.refreshValues();
            }
        });
        Object.entries(panButtons).forEach(([direction, button]) => {
            button.addEventListener('click', () => panCamera(direction));
        });
        controls.addEventListener('change', syncNavigationZoom);

        // Filter changes
        categoryFilter.addEventListener('change', () => handleFilterChange('category', categoryFilter));
        labelFilter.addEventListener('change', () => handleFilterChange('label', labelFilter));
        sourceFilter.addEventListener('change', () => handleFilterChange('source', sourceFilter));

        // Clear filters
        document.getElementById('clear-filters').addEventListener('click', clearFilters);

        // Mouse interaction
        window.addEventListener('mousemove', onMouseMove);
        window.addEventListener('pointerdown', onPointerDown);
        window.addEventListener('pointermove', onPointerMove);
        window.addEventListener('pointerup', onPointerUp);
        window.addEventListener('pointercancel', clearPointerGesture);
        
        // Window resize
        window.addEventListener('resize', onWindowResize);

        // Overlay close
        overlayClose.addEventListener('click', closeVideoOverlay);
        
        // Debug panel
        debugOpenBtn.addEventListener('click', () => {
            debugPanel.open = true;
            debugOpenBtn.hidden = true;
        });
        debugToggleBtn.addEventListener('click', () => {
            debugPanel.open = false;
            debugOpenBtn.hidden = false;
        });
        debugPanel.addEventListener('wa-after-hide', () => {
            debugOpenBtn.hidden = false;
        });

        // Add escape key handler for closing modal
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && videoOverlay.open) {
                closeVideoOverlay();
            }
        });

        videoOverlay.addEventListener('wa-after-hide', () => {
            if (document.body.classList.contains('modal-open')) {
                closeVideoOverlay();
            }
        });

        // Add click handler for overlay background
        videoOverlay.addEventListener('click', (e) => {
            if (e.target === videoOverlay) {
                clearPointerGesture();
                setHighlightedMesh(null);
                closeVideoOverlay();
            }
        });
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
        const previousLayout = viewState.layout;
        const nextLayout = representation === 'video' && viewState.layout === 'beams'
            ? '2d-grid'
            : viewState.layout;
        viewState = createViewState({
            ...viewState,
            representation,
            layout: nextLayout,
        });
        if (nextLayout !== previousLayout) {
            const fallbackRadio = document.querySelector(
                'input[name="visualization"][value="2d-grid"]',
            );
            if (fallbackRadio) fallbackRadio.checked = true;
        }
        if (representation === 'label') {
            activeFilters.label = [];
            activeFilters.source = [];
            labelFilter.querySelectorAll('option').forEach((option) => {
                option.selected = false;
            });
            sourceFilter.querySelectorAll('option').forEach((option) => {
                option.selected = false;
            });
        }
        syncGridColumnsControl();
        syncSimilarityControlsForRepresentation();
        updateFilterVisibility();
        applyFilters();
        refreshUiPaneState();
    }

    function applyFilters() {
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
        if (
            event.button !== 0
            || event.target !== renderer.domElement
            || document.body.classList.contains('modal-open')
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
        return raycaster.intersectObjects(activeObjects())[0]?.object ?? null;
    }

    function openObjectOverlay(object) {
        if (!object) return;
        if (object.userData.kind === 'label') {
            openLabelOverlay(object.userData);
        } else {
            openVideoOverlay(object.userData);
        }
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
        const modalOpen = document.body.classList.contains('modal-open');
        if (canOpenPopover({ isTap, targetIsCanvas, modalOpen })) {
            const object = objectAtPointer(event);
            setHighlightedMesh(object);
            openObjectOverlay(object);
        }
        clearPointerGesture();
    }

    function openVideoOverlay(video) {
        previousFocusedElement = document.activeElement;
        overlayTitle.textContent = video.title;
        overlayCategory.textContent = (video.categories ?? [video.category]).join(', ');
        overlayLabel.textContent = (video.labels ?? [video.label]).join(', ');
        overlaySource.textContent = video.source;
        overlayPath.textContent = video.videoPath;
        overlayVideo.hidden = false;
        overlayVideo.src = video.videoPath;
        labelOverlayDetails.hidden = true;
        matchingVideoList.innerHTML = '';
        videoOverlay.open = true;
        document.body.classList.add('modal-open');
        updateCrosshairVisibility();
        requestAnimationFrame(() => overlayClose.focus());
    }

    function openLabelOverlay(label) {
        previousFocusedElement = document.activeElement;
        overlayTitle.textContent = label.text;
        overlayCategory.textContent = label.category;
        overlayLabel.textContent = label.text;
        overlaySource.textContent = 'Label';
        overlayPath.textContent = `${label.matchingVideoCount} matching videos`;
        overlayVideo.pause();
        overlayVideo.src = '';
        overlayVideo.hidden = true;
        matchingVideoCountEl.textContent = label.matchingVideoCount;
        matchingVideoList.innerHTML = '';
        matchingVideosForLabel(label, videos).forEach((video) => {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'matching-video-button';
            button.textContent = `${video.title} (${video.id})`;
            button.addEventListener('click', () => openVideoOverlay(video));
            matchingVideoList.appendChild(button);
        });
        labelOverlayDetails.hidden = false;
        videoOverlay.open = true;
        document.body.classList.add('modal-open');
        updateCrosshairVisibility();
        requestAnimationFrame(() => overlayClose.focus());
    }

    function closeVideoOverlay() {
        clearPointerGesture();
        setHighlightedMesh(null);
        videoOverlay.open = false;
        overlayVideo.pause();
        overlayVideo.src = '';
        overlayVideo.hidden = false;
        labelOverlayDetails.hidden = true;
        document.body.classList.remove('modal-open');
        updateCrosshairVisibility();
        if (previousFocusedElement && typeof previousFocusedElement.focus === 'function') {
            previousFocusedElement.focus();
        }
        previousFocusedElement = null;
    }

    function setHighlightedMesh(nextMesh) {
        if (nextMesh === highlightedMesh) return;
        if (highlightedMesh) {
            highlightedMesh.scale.copy(highlightedMesh.userData.baseScale);
        }
        clearLabelHoverState();
        highlightedMesh = nextMesh;
        if (highlightedMesh) {
            highlightedMesh.scale.copy(highlightedMesh.userData.baseScale).multiplyScalar(1.2);
            if (highlightedMesh.userData.kind === 'label') {
                applyLabelHoverState(highlightedMesh);
            }
        }
    }

    function checkIntersections() {
        raycaster.setFromCamera(mouse, camera);
        const intersects = raycaster.intersectObjects(activeObjects());
        const nextMesh = intersects.length > 0 ? intersects[0].object : null;
        setHighlightedMesh(nextMesh);
    }
    
    // --- VIEW TRANSFORMATIONS ---
    function layoutOptionsFor(layout) {
        const options = {
            scale: layout === '2d-scatter' ? visualizationSettings.scatterScale : 2.5,
            horizontalSpacing: 40,
            verticalSpacing: 80,
        };
        if (layout === '2d-grid' || layout === 'beams') {
            options.columns = layout === 'beams' ? 3 : visualizationSettings.gridColumns;
            options.horizontalSpacing = visualizationSettings.gridGap;
            options.verticalSpacing = visualizationSettings.gridGap;
            options.itemSizes = new Map(
                activeObjects().map((object) => [
                    object.userData.id,
                    {
                        width: object.userData.fitHalfWidth * 2,
                        height: object.userData.fitHalfHeight * 2,
                    },
                ]),
            );
            if (layout === 'beams') options.taxonomy = beamsTaxonomy;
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
        const nodes = viewState.representation === 'label' ? filteredLabels : filteredVideos;
        const objects = activeObjects();
        const objectsById = new Map(objects.map((object) => [object.userData.id, object]));
        let transition;
        try {
            transition = planViewTransition(
                viewState,
                type,
                nodes,
                layoutOptionsFor(type),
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
        applyControlPolicy(type);
        updateFilterVisibility();
        debugLog(`Transforming to ${type} view`);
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
        fitCameraToPositions(
            fitPositions.concat(
                (transition.headers ?? []).map((header) => ({
                    ...header.position,
                    halfWidth: header.width / 2,
                    halfHeight: header.height / 2,
                })),
            ),
            { animate: fitAnimate, duration },
        );
        return true;
    }

    function applyControlPolicy(layout) {
        if (!controls) return;
        const policy = getControlPolicy(layout, autoRotateToggle.checked);
        orbitControlGroup.hidden = !policy.showOrbit;
        controls.enableRotate = policy.enableRotate;
        controls.enablePan = policy.enablePan;
        controls.enableZoom = policy.enableZoom;
        controls.screenSpacePanning = policy.screenSpacePanning;
        controls.autoRotate = policy.autoRotate;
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

    function safeViewportForFloatingChrome() {
        const viewport = {
            width: window.innerWidth,
            height: window.innerHeight,
        };
        const margin = 16;
        const visibleRect = (element) => {
            if (!element || element.hidden || element.open === false) return null;
            const rect = element.getBoundingClientRect();
            return rect.width > 0 && rect.height > 0 ? rect : null;
        };
        const toolbarRect = visibleRect(viewToolbar);
        const sidebarRect = visibleRect(tweakpaneSidebar);
        const navigationRect = visibleRect(tweakpaneNav);
        const debugRect = visibleRect(debugPanel);
        const tourRect = visibleRect(document.querySelector('.driver-popover'));
        const rects = (...values) => values.filter(Boolean);
        const topRects = rects(toolbarRect, sidebarRect);
        const leftRects = rects(toolbarRect, debugRect, tourRect);
        const rightRects = rects(sidebarRect, navigationRect);
        const bottomRects = rects(navigationRect, debugRect, tourRect);
        return safeViewportForInsets(viewport, {
            left: Math.max(
                margin,
                ...leftRects.map((rect) => rect.right + margin),
            ),
            right: Math.max(
                margin,
                ...rightRects.map((rect) => viewport.width - rect.left + margin),
            ),
            top: Math.max(
                margin,
                ...topRects.map((rect) => rect.bottom + margin),
            ),
            bottom: Math.max(
                margin,
                ...bottomRects.map((rect) => viewport.height - rect.top + margin),
            ),
        });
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
        uiPaneParams.zoomPercentage = Math.round(displayed);
        uiPanes?.refreshValues();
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
        uiPaneParams.zoomPercentage = Math.round(percentage);
        uiPanes?.refreshValues();
    }

    function panCamera(direction) {
        const step = Number(panStepInput.value);
        if (!Number.isFinite(step) || step < 0) return;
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
        stopCameraTweens();
        const offset = new THREE.Vector3(delta.x, delta.y, delta.z);
        camera.position.add(offset);
        controls.target.add(offset);
        controls.update();
    }

    function fitCameraToPositions(
        positions,
        {
            animate = true,
            duration = 500,
            preserveZoom = false,
            safeViewport = null,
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
        const viewport = {
            width: window.innerWidth,
            height: window.innerHeight,
        };
        const uncoveredViewport = safeViewport || safeViewportForFloatingChrome();
        const distance = computeFitDistance(
            bounds,
            fov,
            uncoveredViewport.width / uncoveredViewport.height,
            1.15,
        );
        const targetOffset = fitTargetOffsetForSafeViewport(
            uncoveredViewport,
            viewport,
            distance,
            fov,
            { x: 1, y: 0, z: 0 },
            { x: 0, y: 1, z: 0 },
        );
        const center = new THREE.Vector3(
            bounds.center.x,
            bounds.center.y,
            bounds.center.z,
        ).add(new THREE.Vector3(
            targetOffset.x,
            targetOffset.y,
            targetOffset.z,
        ));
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
        uiPaneParams.zoomPercentage = 100;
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
        return fitCameraToPositions(positions.concat(headerPositions), fitOptions);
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
        if (step.view?.representation !== viewState.representation) {
            setRepresentation(step.view.representation);
        }
        if (step.view?.layout !== viewState.layout) {
            if (!transformView(step.view.layout, {
                animate: false,
                fitAnimate: false,
            })) {
                throw new Error(`tour could not enter ${step.view.layout}`);
            }
        }
        setTourHighlight(step);
        if (step.camera?.fit === 'focus') {
            fitFocus(step.focusIds);
        } else {
            fitView({ animate: false });
        }
        if (Number.isFinite(step.camera?.zoomPercentage)) {
            setZoomPercentage(step.camera.zoomPercentage);
        }
        const pan = step.camera?.pan;
        if (pan) {
            const horizontal = Number(pan.x) || 0;
            const vertical = Number(pan.y) || 0;
            const panDirection = (direction, amount) => {
                if (amount <= 0) return;
                panStepInput.value = String(amount);
                panCamera(direction);
            };
            panDirection(horizontal >= 0 ? 'right' : 'left', Math.abs(horizontal));
            panDirection(vertical >= 0 ? 'up' : 'down', Math.abs(vertical));
        }
    }

    // --- UTILITIES ---
    function onWindowResize() {
        if (!camera || !renderer) return;
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
        fitView({ animate: false, preserveZoom: true });
    }

    // --- RENDER LOOP ---
    function animate() {
        requestAnimationFrame(animate);
        
        try {
            TWEEN.update();
            controls.update();
            syncBillboardQuaternions(videoMeshes, camera);

            // Update active object sorting on each frame
            sortActiveObjects();
            updateSimilarityLines();
            
            checkIntersections();
            renderer.render(scene, camera);
            updateDebugPerformanceStats(performanceNow());
        } catch (error) {
            debugLog('ERROR in animate loop', { message: error.message, stack: error.stack });
            // To prevent crashing the browser with continuous errors, we stop the loop
            // by not requesting the next frame if an error occurs.
            return;
        }
    }
});