import { buildMediaUrl, validateAssetRecord } from './asset-utils.js';
import { SITE_CONFIG } from './site-config.js';
import {
    calculateBounds,
    computeFitDistance,
    createViewState,
    getControlPolicy,
    layoutNodes,
} from './visualization-utils.js';

document.addEventListener('DOMContentLoaded', () => {
    // Global variables
    let scene, camera, renderer, controls, raycaster;
    let videos = [];
    let filteredVideos = [];
    let videoMeshes = [];
    let viewState = createViewState();
    const mouse = new THREE.Vector2();
    let highlightedMesh = null;
    const meshHalfWidth = 16;
    const meshHalfHeight = meshHalfWidth * (455 / 256);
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

        // Create 3D objects
        createVideoMeshes();
        
        // Initial camera positioning
        fitView({ animate: false });
        
        debugLog('Initialization complete.');
    }

    // --- DATA HANDLING ---
    async function loadVideoData() {
        try {
            debugLog('Loading AI video index');
            const response = await fetch('assets/data/ai-videos.json');
            if (!response.ok) throw new Error(`HTTP error! Status: ${response.status}`);
            const data = await response.json();

            videos = data.map(video => {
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
            filteredVideos = [...videos];
            debugLog(`Loaded and processed ${videos.length} videos.`);
        } catch (error) {
            debugLog('ERROR loading video data', { message: error.message });
        }
    }

    // --- UI SETUP ---
    function setupFilters() {
        const categories = [...new Set(videos.map(v => v.category))].sort();
        const sources = [...new Set(videos.map(v => v.source))].sort();

        populateSelect(categoryFilter, categories);
        updateLabelFilter(); // Initial population of labels
        populateSelect(sourceFilter, sources);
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
        
        let availableLabels;
        if (selectedCategories.length === 0) {
            // If no category is selected, show all labels
            availableLabels = [...new Set(videos.map(v => v.label))].sort();
        } else {
            // Otherwise, show only labels from the selected categories
            availableLabels = [...new Set(
                videos
                    .filter(v => selectedCategories.includes(v.category))
                    .map(v => v.label)
            )].sort();
        }
        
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
        videoCountEl.textContent = `${videos.length} videos`;
        filteredCountEl.textContent = `${filteredVideos.length} visible`;
    }

    // --- 3D MESH CREATION ---
    function createVideoMeshes() {
        // Clear existing meshes
        videoMeshes.forEach(mesh => scene.remove(mesh));
        videoMeshes = [];

        // Calculate base size based on aspect ratio (256:455)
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

            mesh.userData = video;
            videoMeshes.push(mesh);
            scene.add(mesh);
        });

        // Initial sort of meshes by z-position
        sortMeshesByDistance();
        debugLog(`Created ${videoMeshes.length} meshes.`);
    }

    // Add this new function for sorting meshes
    function sortMeshesByDistance() {
        const cameraPosition = camera.position.clone();
        videoMeshes.sort((a, b) => {
            const distanceA = a.position.distanceTo(cameraPosition);
            const distanceB = b.position.distanceTo(cameraPosition);
            return distanceB - distanceA;
        }).forEach((mesh, i) => {
            mesh.renderOrder = i;
        });
    }

    // --- EVENT LISTENERS ---
    function setupEventListeners() {
        // View controls
        document.querySelectorAll('input[name="visualization"]').forEach(radio => {
            radio.addEventListener('change', (e) => transformView(e.target.value));
        });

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
        overlayClose.addEventListener('click', () => {
            videoOverlay.style.display = 'none';
            overlayVideo.pause();
            overlayVideo.src = '';
            document.body.classList.remove('modal-open');
        });
        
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
                overlayClose.click();
            }
        });

        // Add click handler for overlay background
        videoOverlay.addEventListener('click', (e) => {
            if (e.target === videoOverlay) {
                overlayClose.click();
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
    
    function applyFilters() {
        filteredVideos = videos.filter(video => {
            const categoryMatch = activeFilters.category.length === 0 || activeFilters.category.includes(video.category);
            const labelMatch = activeFilters.label.length === 0 || activeFilters.label.includes(video.label);
            const sourceMatch = activeFilters.source.length === 0 || activeFilters.source.includes(video.source);
            return categoryMatch && labelMatch && sourceMatch;
        });
        
        debugLog('Filters applied', { visible: filteredVideos.length });
        updateVideoCount();
        createVideoMeshes(); // Re-create meshes based on new filtered set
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

    function onMouseClick() {
        if (highlightedMesh && !document.body.classList.contains('modal-open')) {
            const video = highlightedMesh.userData;
            
            // Update overlay content
            overlayTitle.textContent = video.title;
            overlayCategory.textContent = video.category;
            overlayLabel.textContent = video.label;
            overlaySource.textContent = video.source;
            overlayPath.textContent = video.videoPath;
            
            // Set video source and show overlay
            overlayVideo.src = video.videoPath;
            videoOverlay.style.display = 'flex';
            document.body.classList.add('modal-open');
        }
    }
    
    function checkIntersections() {
        raycaster.setFromCamera(mouse, camera);
        const intersects = raycaster.intersectObjects(videoMeshes);

        if (highlightedMesh) {
            highlightedMesh.scale.set(1, 1, 1); // Reset previous
            highlightedMesh = null;
        }

        if (intersects.length > 0) {
            highlightedMesh = intersects[0].object;
            highlightedMesh.scale.set(1.2, 1.2, 1.2); // Scale up
        }
    }
    
    // --- VIEW TRANSFORMATIONS ---
    function transformView(type) {
        viewState = createViewState({ ...viewState, layout: type });
        applyControlPolicy(type);
        debugLog(`Transforming to ${type} view`);
        const duration = 1500;
        const positions = layoutNodes(filteredVideos, type, {
            scale: type === '2d-scatter' ? 10 : 2.5,
            horizontalSpacing: 40,
            verticalSpacing: 80,
        });
        const positionsById = new Map(positions.map((item) => [item.id, item.position]));

        videoMeshes.forEach((mesh) => {
            const target = positionsById.get(mesh.userData.id);
            if (!target) return;
            new TWEEN.Tween(mesh.position)
                .to(target, duration)
                .easing(TWEEN.Easing.Quadratic.Out)
                .start();
        });

        fitCameraToPositions(
            positions.map((item) => item.position),
            { animate: true, duration },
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
    }

    function expandedBoundsForPositions(positions) {
        const points = positions.flatMap((position) => ([
            {
                x: position.x - meshHalfWidth,
                y: position.y - meshHalfHeight,
                z: position.z,
            },
            {
                x: position.x + meshHalfWidth,
                y: position.y + meshHalfHeight,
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

        if (animate) {
            new TWEEN.Tween(camera.position)
                .to(targetPosition, duration)
                .easing(TWEEN.Easing.Quadratic.Out)
                .start();
            new TWEEN.Tween(controls.target)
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
        const positions = videoMeshes
            .filter((mesh) => mesh.visible)
            .map((mesh) => ({
                x: mesh.position.x,
                y: mesh.position.y,
                z: mesh.position.z,
            }));
        return fitCameraToPositions(positions, options);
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

            // Update mesh sorting on each frame
            sortMeshesByDistance();
            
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