import {
    buildMediaUrl,
    validateAssetRecord,
    validateLabelRecord,
} from './asset-utils.js';
import { getCategoryColor, getRepresentationFilterVisibility, matchingVideosForLabel } from './label-utils.js';
import { SITE_CONFIG } from './site-config.js';
import {
    calculateBounds,
    computeFitDistance,
    createViewState,
    filterVisualizationNodes,
    fitCameraLimits,
    getControlPolicy,
    layoutNodes,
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
    let viewState = createViewState();
    const mouse = new THREE.Vector2();
    let highlightedMesh = null;
    const meshHalfWidth = 16;
    const meshHalfHeight = meshHalfWidth * (455 / 256);
    const defaultLabelFontSize = 36;
    const defaultLabelSpriteHeight = 30;
    let labelTextSize = defaultLabelFontSize;
    let objectPositionTweens = [];
    let cameraPositionTween = null;
    let targetTween = null;
    const visualizationSettings = {
        scatterScale: 2.5,
        gridGap: 40,
        scatterAxes: [0, 1],
    };
    let activeFilters = {
        category: [],
        label: [],
        source: []
    };

    // DOM Elements
    const preloader = document.getElementById('preloader-modal');
    const startButton = document.getElementById('start-button');
    const canvasContainer = document.getElementById('canvas-container');
    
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
    const scatterSettingsGroup = document.getElementById('scatter-settings-group');
    const scatterScaleSlider = document.getElementById('scatter-scale-slider');
    const scatterScaleValue = document.getElementById('scatter-scale-value');
    const scatterXAxis = document.getElementById('scatter-x-axis');
    const scatterYAxis = document.getElementById('scatter-y-axis');
    const orbitControlGroup = document.getElementById('orbit-control-group');
    const autoRotateToggle = document.getElementById('auto-rotate-toggle');
    const fitViewButton = document.getElementById('fit-view-button');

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
    const debugContent = document.getElementById('debug-content');
    const debugOpenBtn = document.getElementById('debug-open-btn');
    const debugToggleBtn = document.getElementById('debug-toggle-btn');
    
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

    // --- INITIALIZATION ---
    startButton.addEventListener('click', async () => {
        preloader.style.opacity = 0;
        setTimeout(() => preloader.style.display = 'none', 500);
        
        await init();
        animate();
    });

    async function init() {
        debugLog('Application starting...');
        
        // Basic Scene Setup
        scene = new THREE.Scene();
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

        // Setup UI
        setupFilters();
        setupEventListeners();
        updateVideoCount();

        // Create the active representation's objects
        renderActiveNodes();
        
        // Initial camera positioning
        fitView({ animate: false });
        
        debugLog('Initialization complete.');
    }

    // --- DATA HANDLING ---
    async function loadVideoData() {
        try {
            debugLog('Loading runtime index manifest');
            const manifestResponse = await fetch('assets/data/index-manifest.json');
            if (!manifestResponse.ok) {
                throw new Error(`HTTP error! Status: ${manifestResponse.status}`);
            }
            const manifest = await manifestResponse.json();
            const indexPath = (filename) => {
                if (!/^[a-z0-9.-]+\.json$/.test(filename ?? '')) {
                    throw new Error(`unsafe runtime index filename: ${filename}`);
                }
                return `assets/data/${filename}`;
            };
            const [videoResponse, labelResponse] = await Promise.all([
                fetch(indexPath(manifest.videoIndex)),
                fetch(indexPath(manifest.labelIndex)),
            ]);
            if (!videoResponse.ok || !labelResponse.ok) {
                throw new Error('runtime index artifact failed to load');
            }
            const [videoData, labelData] = await Promise.all([
                videoResponse.json(),
                labelResponse.json(),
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
            filteredVideos = [...videos];
            filteredLabels = [...labels];
            debugLog(`Loaded and processed ${videos.length} videos and ${labels.length} labels.`);
        } catch (error) {
            debugLog('ERROR loading video data', { message: error.message });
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
    }

    function updateFilterVisibility() {
        const visibility = getRepresentationFilterVisibility(viewState.representation);
        labelFilterGroup.hidden = !visibility.showLabel;
        sourceFilterGroup.hidden = !visibility.showSource;
        labelSizeGroup.hidden = !visibility.showLabelSize;
        gridSettingsGroup.hidden = viewState.layout !== '2d-grid';
        scatterSettingsGroup.hidden = viewState.layout !== '2d-scatter';
    }

    // --- 3D MESH CREATION ---
    function clearSceneObjects() {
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
        scatterScaleSlider.addEventListener('input', (event) => {
            visualizationSettings.scatterScale = Number(event.target.value);
            scatterScaleValue.textContent = `${visualizationSettings.scatterScale}×`;
            if (viewState.layout === '2d-scatter') {
                transformView(viewState.layout, { animate: false, fitAnimate: false });
            }
        });
        const updateScatterAxes = () => {
            let xAxis = Number(scatterXAxis.value);
            let yAxis = Number(scatterYAxis.value);
            if (xAxis === yAxis) {
                yAxis = (xAxis + 1) % 3;
                scatterYAxis.value = String(yAxis);
            }
            visualizationSettings.scatterAxes = [xAxis, yAxis];
            if (viewState.layout === '2d-scatter') {
                transformView(viewState.layout, { animate: false, fitAnimate: false });
            }
        };
        scatterXAxis.addEventListener('change', updateScatterAxes);
        scatterYAxis.addEventListener('change', updateScatterAxes);

        // Orbit toggle
        autoRotateToggle.addEventListener('change', (e) => {
            controls.autoRotate = viewState.layout === '3d' && e.target.checked;
        });
        fitViewButton.addEventListener('click', () => fitView());

        // Filter changes
        categoryFilter.addEventListener('change', () => handleFilterChange('category', categoryFilter));
        labelFilter.addEventListener('change', () => handleFilterChange('label', labelFilter));
        sourceFilter.addEventListener('change', () => handleFilterChange('source', sourceFilter));

        // Clear filters
        document.getElementById('clear-filters').addEventListener('click', () => {
            // Get current visualization mode
            const currentMode = document.querySelector('input[name="visualization"]:checked').value;
            
            // Clear all selections
            categoryFilter.querySelectorAll('option').forEach(opt => opt.selected = false);
            labelFilter.querySelectorAll('option').forEach(opt => opt.selected = false);
            sourceFilter.querySelectorAll('option').forEach(opt => opt.selected = false);
            
            // Reset active filters
            activeFilters.category = [];
            activeFilters.label = [];
            activeFilters.source = [];
            
            // Update label filter and apply changes
            updateLabelFilter();
            applyFilters();
            
            // applyFilters reapplies the current layout after rebuilding meshes.
            debugLog(`Current layout preserved: ${currentMode}`);
        });

        // Mouse interaction
        window.addEventListener('mousemove', onMouseMove);
        window.addEventListener('click', onMouseClick);
        
        // Window resize
        window.addEventListener('resize', onWindowResize);

        // Overlay close
        overlayClose.addEventListener('click', closeVideoOverlay);
        
        // Debug panel
        debugOpenBtn.addEventListener('click', () => {
            debugPanel.style.display = 'flex';
            debugOpenBtn.style.display = 'none';
        });
        debugToggleBtn.addEventListener('click', () => {
            debugPanel.style.display = 'none';
            debugOpenBtn.style.display = 'block';
        });

        // Add escape key handler for closing modal
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && videoOverlay.style.display === 'flex') {
                closeVideoOverlay();
            }
        });

        // Add click handler for overlay background
        videoOverlay.addEventListener('click', (e) => {
            if (e.target === videoOverlay) {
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
        viewState = createViewState({ ...viewState, representation });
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
        updateFilterVisibility();
        applyFilters();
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
        videoOverlay.style.display = 'flex';
        document.body.classList.add('modal-open');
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
        videoOverlay.style.display = 'flex';
        document.body.classList.add('modal-open');
        requestAnimationFrame(() => overlayClose.focus());
    }

    function closeVideoOverlay() {
        videoOverlay.style.display = 'none';
        overlayVideo.pause();
        overlayVideo.src = '';
        overlayVideo.hidden = false;
        labelOverlayDetails.hidden = true;
        document.body.classList.remove('modal-open');
        if (previousFocusedElement && typeof previousFocusedElement.focus === 'function') {
            previousFocusedElement.focus();
        }
        previousFocusedElement = null;
    }

    function onMouseClick(event) {
        if (
            event.target !== renderer.domElement
            || !highlightedMesh
            || document.body.classList.contains('modal-open')
        ) {
            return;
        }
        if (highlightedMesh.userData.kind === 'label') {
            openLabelOverlay(highlightedMesh.userData);
        } else {
            openVideoOverlay(highlightedMesh.userData);
        }
    }
    
    function checkIntersections() {
        raycaster.setFromCamera(mouse, camera);
        const intersects = raycaster.intersectObjects(activeObjects());

        if (highlightedMesh) {
            highlightedMesh.scale.copy(highlightedMesh.userData.baseScale);
            highlightedMesh = null;
        }

        if (intersects.length > 0) {
            highlightedMesh = intersects[0].object;
            highlightedMesh.scale.copy(highlightedMesh.userData.baseScale).multiplyScalar(1.2);
        }
    }
    
    // --- VIEW TRANSFORMATIONS ---
    function layoutOptionsFor(layout) {
        const options = {
            scale: layout === '2d-scatter' ? visualizationSettings.scatterScale : 2.5,
            horizontalSpacing: 40,
            verticalSpacing: 80,
            scatterAxes: visualizationSettings.scatterAxes,
        };
        if (layout === '2d-grid') {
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
        viewState = createViewState({ ...viewState, layout: type });
        applyControlPolicy(type);
        updateFilterVisibility();
        debugLog(`Transforming to ${type} view`);
        const nodes = viewState.representation === 'label' ? filteredLabels : filteredVideos;
        const objects = activeObjects();
        const objectsById = new Map(objects.map((object) => [object.userData.id, object]));
        const positions = layoutNodes(nodes, type, layoutOptionsFor(type));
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

        fitCameraToPositions(
            positions.map((item) => {
                const object = objectsById.get(item.id);
                return {
                    ...item.position,
                    halfWidth: object?.userData.fitHalfWidth,
                    halfHeight: object?.userData.fitHalfHeight,
                };
            }),
            { animate: fitAnimate, duration },
        );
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
        return calculateBounds(points);
    }

    function fitCameraToPositions(positions, { animate = true, duration = 500 } = {}) {
        if (!camera || !controls || positions.length === 0) return false;
        const bounds = expandedBoundsForPositions(positions);
        if (!bounds) return false;

        const fov = camera.fov * (Math.PI / 180);
        const distance = computeFitDistance(bounds, fov, camera.aspect, 1.15);
        const center = new THREE.Vector3(
            bounds.center.x,
            bounds.center.y,
            bounds.center.z,
        );
        const targetPosition = {
            x: center.x,
            y: center.y,
            z: center.z + distance,
        };
        const cameraLimits = fitCameraLimits(distance);
        controls.maxDistance = Math.max(controls.maxDistance, cameraLimits.maxDistance);
        camera.far = Math.max(camera.far, cameraLimits.far);
        camera.updateProjectionMatrix();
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
        stopViewTweens();
        return fitCameraToPositions(positions, fitOptions);
    }

    // --- UTILITIES ---
    function onWindowResize() {
        if (!camera || !renderer) return;
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
        fitView({ animate: false });
    }

    // --- RENDER LOOP ---
    function animate() {
        requestAnimationFrame(animate);
        
        try {
            TWEEN.update();
            controls.update();

            // Update active object sorting on each frame
            sortActiveObjects();
            
            checkIntersections();
            renderer.render(scene, camera);
        } catch (error) {
            debugLog('ERROR in animate loop', { message: error.message, stack: error.stack });
            // To prevent crashing the browser with continuous errors, we stop the loop
            // by not requesting the next frame if an error occurs.
            return;
        }
    }
});