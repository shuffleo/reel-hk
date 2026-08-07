import { buildMediaUrl, validateAssetRecord } from './asset-utils.js';
import { SITE_CONFIG } from './site-config.js';

document.addEventListener('DOMContentLoaded', () => {
    // Global variables
    let scene, camera, renderer, controls, raycaster;
    let videos = [];
    let filteredVideos = [];
    let videoMeshes = [];
    const mouse = new THREE.Vector2();
    let highlightedMesh = null;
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
        updateCameraToFitContent();
        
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
        const baseWidth = 16;
        const baseHeight = baseWidth * (455/256); // Maintain aspect ratio
        const geometry = new THREE.PlaneGeometry(baseWidth * 2, baseHeight * 2); // 200% of base size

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

            // Scale up the coordinates but make them closer in 3D space
            const scale = 2.5; // Reduced from 5 to 2.5 to make thumbnails much closer together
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
        document.getElementById('auto-rotate-toggle').addEventListener('change', (e) => {
            controls.autoRotate = e.target.checked;
        });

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
            
            // Re-apply the current visualization mode
            transformView(currentMode);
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
        debugLog(`Transforming to ${type} view`);
        const duration = 1500; // ms

        videoMeshes.forEach((mesh, i) => {
            let targetPosition;
            const video = mesh.userData;

            if (type === '3d') {
                const scale = 2.5;
                targetPosition = new THREE.Vector3(
                    video.coordinates[0] * scale,
                    video.coordinates[1] * scale,
                    video.coordinates[2] * scale
                );
            } else if (type === '2d-grid') {
                const cols = Math.ceil(Math.sqrt(filteredVideos.length));
                const horizontalSpacing = 40;
                const verticalSpacing = 80; // Doubled vertical spacing
                const row = Math.floor(i / cols);
                targetPosition = {
                    x: (i % cols) * horizontalSpacing - (cols * horizontalSpacing) / 2,
                    y: -row * verticalSpacing + (Math.floor(filteredVideos.length / cols) * verticalSpacing) / 2,
                    z: -row * 0.01
                };
            } else { // scatter
                const scale = 10;
                targetPosition = new THREE.Vector3(
                    video.coordinates[0] * scale,
                    video.coordinates[1] * scale,
                    -i * 0.01
                );
            }

            new TWEEN.Tween(mesh.position)
                .to(targetPosition, duration)
                .easing(TWEEN.Easing.Quadratic.Out)
                .start();
        });

        // Calculate optimal camera position based on content
        const { center, distance } = updateCameraToFitContent();
        // Different zoom levels for each view type
        let targetZ;
        if (type === '3d') {
            // Make it 400% more zoomed in than scatter view (1/5 of scatter's distance)
            targetZ = distance * 0.044; // Keep 3D view at current zoom
        } else if (type === '2d-grid') {
            // Make it 250% more zoomed in than scatter view (1/3.5 of scatter's distance)
            targetZ = distance * 0.114; // 0.4 / 3.5 for 250% more zoom
        } else { // 2d scatter
            targetZ = distance * 0.4; // Keep scatter view at current reduction
        }

        // Calculate the center of mass for the current filtered videos
        const centerOfMass = new THREE.Vector3();
        let totalWeight = 0;
        videoMeshes.forEach(mesh => {
            if (mesh.visible) {
                centerOfMass.add(mesh.position);
                totalWeight++;
            }
        });
        if (totalWeight > 0) {
            centerOfMass.divideScalar(totalWeight);
        }

        // Adjust camera position to center on the visible thumbnails
        const targetPosition = {
            x: centerOfMass.x,
            y: centerOfMass.y,
            z: centerOfMass.z + targetZ
        };

        // Animate camera to new position
        new TWEEN.Tween(camera.position)
            .to(targetPosition, duration)
            .easing(TWEEN.Easing.Quadratic.Out)
            .start();

        // Look at center of visible content
        new TWEEN.Tween(controls.target)
            .to({ x: centerOfMass.x, y: centerOfMass.y, z: centerOfMass.z }, duration)
            .easing(TWEEN.Easing.Quadratic.Out)
            .start();
    }

    // Add new function to calculate bounds and update camera
    function updateCameraToFitContent() {
        if (videoMeshes.length === 0) return;

        // Calculate bounding box of all meshes
        const bbox = new THREE.Box3();
        videoMeshes.forEach(mesh => bbox.expandByObject(mesh));

        // Get the center and size of the content
        const center = new THREE.Vector3();
        bbox.getCenter(center);
        const size = new THREE.Vector3();
        bbox.getSize(size);

        // Calculate the radius of the bounding sphere
        const radius = Math.max(size.x, size.y, size.z) * 0.5;

        // Calculate required distance based on FOV and size
        const fov = camera.fov * (Math.PI / 180);
        const distance = (radius * 4.2) / Math.tan(fov * 0.5); // Reduced by 200% from 12.6 to 4.2

        // Update camera position for each view type
        return { center, distance };
    }

    // --- UTILITIES ---
    function onWindowResize() {
        camera.aspect = window.innerWidth / window.innerHeight;
        camera.updateProjectionMatrix();
        renderer.setSize(window.innerWidth, window.innerHeight);
        
        // Update camera position when window is resized
        const { distance } = updateCameraToFitContent();
        camera.position.z = distance;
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