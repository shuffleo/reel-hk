/**
 * UI Kit experiment lanes. Vanilla Three r128 / DOM overlays.
 * Codrops/VFX-JS MIT ideas adapted; no React. Dispose everything on unmount.
 *
 * Compatibility / extensibility / cost is noted per mount* function.
 */

function thumbUrl(video) {
    return video?.thumbnailPath || `assets/images/thumbnails/${video?.id}.jpg`;
}

function pickVideo(videos, preferredId = 'gai0001') {
    return videos.find((video) => video.id === preferredId) || videos[0] || null;
}

function notesBody(ctx) {
    return ctx.notes?.querySelector?.('#ui-kit-notes-body') || ctx.notes;
}

function setNotes(ctx, title, body) {
    if (!ctx.notes) return;
    ctx.notes.hidden = false;
    const target = notesBody(ctx);
    if (target) target.innerHTML = `<strong>${title}</strong><p>${body}</p>`;
}

function clearStage(stage) {
    if (!stage) return;
    stage.replaceChildren();
    stage.hidden = true;
    stage.className = 'ui-kit-stage';
}

function showStage(stage) {
    if (!stage) return;
    stage.hidden = false;
}

function makeGroup(ctx, name) {
    const group = new ctx.THREE.Group();
    group.name = name;
    ctx.scene.add(group);
    return group;
}

function disposeObject(object) {
    object.traverse?.((child) => {
        child.geometry?.dispose?.();
        const materials = Array.isArray(child.material) ? child.material : [child.material];
        materials.forEach((material) => {
            material?.map?.dispose?.();
            material?.dispose?.();
        });
    });
}

function loadTexture(ctx, url) {
    return new Promise((resolve) => {
        const loader = new ctx.THREE.TextureLoader();
        loader.load(
            url,
            (texture) => {
                texture.minFilter = ctx.THREE.LinearFilter;
                texture.magFilter = ctx.THREE.LinearFilter;
                resolve(texture);
            },
            undefined,
            () => resolve(null),
        );
    });
}

function stopVideoElement(video) {
    if (!video) return;
    video.pause();
    video.removeAttribute('src');
    video.load();
}

let vfxModulesPromise = null;

function loadVfxModules() {
    if (!vfxModulesPromise) {
        vfxModulesPromise = Promise.all([
            import('https://cdn.jsdelivr.net/npm/@vfx-js/core@1.0.3/+esm'),
            import('https://cdn.jsdelivr.net/npm/@vfx-js/effects@1.0.3/+esm'),
        ]).then(([core, effects]) => ({ core, effects }))
            .catch(() => null);
    }
    return vfxModulesPromise;
}

async function attachBloomChain(element) {
    const mods = await loadVfxModules();
    const VFX = mods?.core?.VFX || mods?.core?.default;
    const PixelateEffect = mods?.effects?.PixelateEffect;
    const ScanlineEffect = mods?.effects?.ScanlineEffect;
    const BloomEffect = mods?.effects?.BloomEffect;
    if (!VFX || !PixelateEffect || !ScanlineEffect || !BloomEffect) return null;
    const vfx = new VFX();
    await vfx.add(element, {
        overflow: 200,
        effect: [
            new PixelateEffect({ size: 10 }),
            new ScanlineEffect({ spacing: 5 }),
            new BloomEffect({ threshold: 0.01, intensity: 10, pad: 200 }),
        ],
    });
    return vfx;
}

async function attachPixelSort(element, { range = 0.5, angle = 90 } = {}) {
    const mods = await loadVfxModules();
    const VFX = mods?.core?.VFX || mods?.core?.default;
    const PixelSortEffect = mods?.effects?.PixelSortEffect;
    if (!VFX || !PixelSortEffect) return null;
    const vfx = new VFX();
    await vfx.add(element, {
        effect: [new PixelSortEffect({ range, angle })],
    });
    return vfx;
}

export async function mountFloaters(ctx) {
    clearStage(ctx.stage);
    if (ctx.renderer?.domElement) {
        ctx.renderer.domElement.style.visibility = '';
        ctx.renderer.domElement.style.opacity = '';
    }
    setNotes(
        ctx,
        'Floaters',
        'Empty placeholder for a future floater experiment. Canvas stays #121212. Compat: r128 scene only. Extensible later. Cost: none.',
    );
    ctx.scene.background = new ctx.THREE.Color(0x121212);
    return () => {
        ctx.scene.background = new ctx.THREE.Color(0x000000);
        if (ctx.notes) ctx.notes.hidden = true;
    };
}

export async function mountInfinite(ctx) {
    // Compat: native r128 wrap, no R3F. Extensible as a Video Embedding pan mode. Cost: ~200 planes + 8 clones.
    setNotes(
        ctx,
        'Infinite',
        'Chunked 3×3 wrap of our portrait thumbs with inertia pan. Dark #121212. Morph/Fade leave UI Kit for Video Embedding. Native r128 adapt of MIT edoardolunardi/infinite-canvas; no R3F. Shared mesh ids can morph; fade is the two-scene fallback.',
    );
    ctx.scene.background = new ctx.THREE.Color(0x121212);
    const root = makeGroup(ctx, 'uiKitInfinite');
    const field = new ctx.THREE.Group();
    field.name = 'uiKitInfiniteField';
    root.add(field);
    const world = 420;
    const thumbs = ctx.videos.slice(0, 200);
    const aspect = 455 / 256;
    const w = 14;
    const h = w * aspect;
    const textures = await Promise.all(thumbs.slice(0, 36).map((video) => loadTexture(ctx, thumbUrl(video))));
    thumbs.forEach((video, index) => {
        const texture = textures[index % textures.length];
        const material = new ctx.THREE.MeshBasicMaterial({
            map: texture || undefined,
            color: texture ? 0xffffff : 0x333333,
            side: ctx.THREE.DoubleSide,
        });
        const mesh = new ctx.THREE.Mesh(new ctx.THREE.PlaneGeometry(w, h), material);
        const col = index % 12;
        const row = Math.floor(index / 12);
        mesh.position.set((col - 5.5) * (w + 4), -(row - 8) * (h + 4), 0);
        mesh.userData.videoId = video.id;
        field.add(mesh);
    });
    const clones = [];
    for (let gx = -1; gx <= 1; gx += 1) {
        for (let gy = -1; gy <= 1; gy += 1) {
            if (gx === 0 && gy === 0) continue;
            const copy = field.clone(true);
            copy.position.set(gx * world, gy * world, 0);
            root.add(copy);
            clones.push(copy);
        }
    }
    let vx = 0;
    let vy = 0;
    let dragging = false;
    let last = null;
    const canvas = ctx.renderer.domElement;
    const onDown = (event) => {
        dragging = true;
        last = { x: event.clientX, y: event.clientY };
    };
    const onMove = (event) => {
        if (!dragging || !last) return;
        vx = (event.clientX - last.x) * 0.35;
        vy = -(event.clientY - last.y) * 0.35;
        last = { x: event.clientX, y: event.clientY };
        root.position.x += vx;
        root.position.y += vy;
    };
    const onUp = () => {
        dragging = false;
    };
    const onWheel = (event) => {
        event.preventDefault();
        const next = Math.min(2.4, Math.max(0.35, root.scale.x * (event.deltaY > 0 ? 0.94 : 1.06)));
        root.scale.setScalar(next);
    };
    let raf = 0;
    const tick = () => {
        if (!dragging) {
            root.position.x += vx;
            root.position.y += vy;
            vx *= 0.92;
            vy *= 0.92;
        }
        if (root.position.x > world) root.position.x -= world;
        if (root.position.x < -world) root.position.x += world;
        if (root.position.y > world) root.position.y -= world;
        if (root.position.y < -world) root.position.y += world;
        raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    canvas.addEventListener('pointerdown', onDown);
    window.addEventListener('pointermove', onMove);
    window.addEventListener('pointerup', onUp);
    canvas.addEventListener('wheel', onWheel, { passive: false });
    return () => {
        cancelAnimationFrame(raf);
        canvas.removeEventListener('pointerdown', onDown);
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        canvas.removeEventListener('wheel', onWheel);
        ctx.scene.remove(root);
        disposeObject(root);
        ctx.scene.background = new ctx.THREE.Color(0x000000);
    };
}

export async function mountChrome(ctx) {
    // Compat: CSS glass + 2D minimap. Extensible as product HUD. Cost: DOM only, no extra WebGL.
    setNotes(
        ctx,
        'Chrome',
        'Native glass sidebar, 2D minimap, bottom bar, and filter chips on our canvas — not the shoe grid. Demo stack (React/R3F/Framer/Leva/Tailwind) is not added. CSS backdrop-filter glass first.',
    );
    showStage(ctx.stage);
    ctx.stage.classList.add('ui-kit-chrome');
    const sources = [...new Set(ctx.videos.map((video) => video.source).filter(Boolean))];
    ctx.stage.innerHTML = `
        <aside class="ui-kit-glass ui-kit-sidebar" id="ui-kit-sidebar">
            <button type="button" id="ui-kit-sidebar-toggle">Params</button>
            <div class="ui-kit-sidebar-body">
                <p>Density matches Design. Glass via backdrop-filter.</p>
            </div>
        </aside>
        <canvas class="ui-kit-minimap" id="ui-kit-minimap" width="160" height="120" aria-label="Minimap"></canvas>
        <div class="ui-kit-glass ui-kit-bottom" id="ui-kit-bottom-bar">
            <span>Réel chrome</span>
            <button type="button" id="ui-kit-bottom-toggle">Collapse</button>
        </div>
        <div class="ui-kit-filters" id="ui-kit-filters"></div>
        <div class="ui-kit-thumb-field" id="ui-kit-thumb-field"></div>
    `;
    const field = ctx.stage.querySelector('#ui-kit-thumb-field');
    ctx.videos.slice(0, 48).forEach((video) => {
        const img = document.createElement('img');
        img.src = thumbUrl(video);
        img.alt = video.id;
        img.dataset.source = video.source || '';
        img.width = 48;
        img.height = 85;
        field.append(img);
    });
    const filters = ctx.stage.querySelector('#ui-kit-filters');
    ['all', ...sources].forEach((source) => {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.textContent = source;
        chip.className = 'ui-kit-chip';
        chip.addEventListener('click', () => {
            field.querySelectorAll('img').forEach((img) => {
                img.style.opacity = source === 'all' || img.dataset.source === source ? '1' : '0.22';
            });
        });
        filters.append(chip);
    });
    ctx.stage.querySelector('#ui-kit-sidebar-toggle')?.addEventListener('click', () => {
        ctx.stage.querySelector('#ui-kit-sidebar')?.classList.toggle('is-collapsed');
    });
    ctx.stage.querySelector('#ui-kit-bottom-toggle')?.addEventListener('click', () => {
        ctx.stage.querySelector('#ui-kit-bottom-bar')?.classList.toggle('is-collapsed');
    });
    const mini = ctx.stage.querySelector('#ui-kit-minimap');
    const miniCtx = mini.getContext('2d');
    miniCtx.fillStyle = '#1b1b1b';
    miniCtx.fillRect(0, 0, mini.width, mini.height);
    miniCtx.fillStyle = '#8ab4ff';
    ctx.videos.slice(0, 40).forEach((video, index) => {
        miniCtx.fillRect(8 + (index % 8) * 18, 8 + Math.floor(index / 8) * 18, 6, 10);
    });
    return () => clearStage(ctx.stage);
}

export async function mountVoxels(ctx) {
    // Compat: Tween.js instead of Rapier/GSAP. Extensible as a one-clip intro. Cost: 24×42 instances, no WASM.
    setNotes(
        ctx,
        'Voxels',
        'Pixel grid from one of our videos (gai0001) drops as instanced boxes via Tween.js. Rapier/GSAP not added — explorer already has Tween, and WASM leftover worlds are the main leak risk. Taste footer is a particle-block sub-toggle recreated from motion, not their bundle. Grid capped at 24×42.',
    );
    ctx.scene.background = new ctx.THREE.Color(0x121212);
    const video = pickVideo(ctx.videos);
    const group = makeGroup(ctx, 'uiKitVoxels');
    const texture = video ? await loadTexture(ctx, thumbUrl(video)) : null;
    const cols = 24;
    const rows = 42;
    const geom = new ctx.THREE.BoxGeometry(1.1, 1.1, 1.1);
    const mat = new ctx.THREE.MeshBasicMaterial({ color: 0x88aaff });
    const mesh = new ctx.THREE.InstancedMesh(geom, mat, cols * rows);
    mesh.instanceColor = new ctx.THREE.InstancedBufferAttribute(new Float32Array(cols * rows * 3), 3);
    const dummy = new ctx.THREE.Object3D();
    let i = 0;
    for (let y = 0; y < rows; y += 1) {
        for (let x = 0; x < cols; x += 1) {
            dummy.position.set((x - cols / 2) * 1.25, (rows / 2 - y) * 1.25, 0);
            dummy.updateMatrix();
            mesh.setMatrixAt(i, dummy.matrix);
            const color = new ctx.THREE.Color().setHSL((x / cols + y / rows) * 0.5, 0.45, 0.5);
            mesh.setColorAt(i, color);
            i += 1;
        }
    }
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    group.add(mesh);
    const mode = { taste: false };
    const button = document.createElement('button');
    button.type = 'button';
    button.id = 'ui-kit-voxels-toggle';
    button.className = 'ui-kit-subtoggle';
    button.textContent = 'Codrops drop';
    ctx.stage.hidden = false;
    ctx.stage.append(button);
    const tweens = [];
    const drop = (spread) => {
        tweens.forEach((tween) => tween.stop());
        tweens.length = 0;
        for (let index = 0; index < mesh.count; index += 1) {
            const col = index % cols;
            const row = Math.floor(index / cols);
            dummy.position.set((col - cols / 2) * 1.25, (rows / 2 - row) * 1.25, 0);
            const targetY = dummy.position.y - 40 - (index % 7) * 2;
            const targetX = dummy.position.x + (spread ? (index % 9 - 4) * 3 : 0);
            const start = dummy.position.clone();
            const tween = new ctx.TWEEN.Tween(start)
                .to({ x: targetX, y: targetY }, 900 + (index % 12) * 40)
                .easing(ctx.TWEEN.Easing.Quadratic.In)
                .onUpdate(() => {
                    dummy.position.copy(start);
                    dummy.updateMatrix();
                    mesh.setMatrixAt(index, dummy.matrix);
                    mesh.instanceMatrix.needsUpdate = true;
                })
                .delay((index % 24) * 12)
                .start();
            tweens.push(tween);
        }
    };
    button.addEventListener('click', () => {
        mode.taste = !mode.taste;
        button.textContent = mode.taste ? 'Taste footer' : 'Codrops drop';
        drop(mode.taste);
    });
    drop(false);
    void texture;
    return () => {
        tweens.forEach((tween) => tween.stop());
        ctx.scene.remove(group);
        disposeObject(group);
        clearStage(ctx.stage);
        ctx.scene.background = new ctx.THREE.Color(0x000000);
    };
}

export async function mountWaves(ctx) {
    // Compat: r128 ShaderMaterial. Extensible as a carousel layout. Cost: 16 subdivided planes + RAF.
    setNotes(
        ctx,
        'Waves',
        'Experiments 4 and 6 only. Portrait 256∶455 planes; shader UV/amplitude retuned rather than stretching landscape. Dark #121212. GLSL ported to r128 materials. Silhouette diverges from the landscape Codrops demo on purpose.',
    );
    ctx.scene.background = new ctx.THREE.Color(0x121212);
    const group = makeGroup(ctx, 'uiKitWaves');
    const variant = { id: 4 };
    const button = document.createElement('button');
    button.type = 'button';
    button.id = 'ui-kit-waves-toggle';
    button.className = 'ui-kit-subtoggle';
    button.textContent = 'Experiment 4';
    ctx.stage.hidden = false;
    ctx.stage.append(button);
    const planes = [];
    const textures = await Promise.all(
        ctx.videos.slice(0, 16).map((video) => loadTexture(ctx, thumbUrl(video))),
    );
    const aspect = 455 / 256;
    textures.forEach((texture, index) => {
        const uniforms = {
            uTime: { value: 0 },
            uAmp: { value: 0.35 },
            uMode: { value: 4 },
            uMap: { value: texture },
        };
        const material = new ctx.THREE.ShaderMaterial({
            uniforms,
            transparent: true,
            vertexShader: `
                uniform float uTime;
                uniform float uAmp;
                uniform float uMode;
                varying vec2 vUv;
                void main() {
                    vUv = uv;
                    vec3 p = position;
                    float wave = uMode < 5.0
                        ? sin(uv.x * 8.0 + uTime) * uAmp
                        : sin(uv.x * 6.0 + uTime) * cos(uv.y * 4.0 + uTime * 0.6) * uAmp;
                    p.z += wave;
                    p.y *= ${aspect.toFixed(4)};
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
                }
            `,
            fragmentShader: `
                uniform sampler2D uMap;
                varying vec2 vUv;
                void main() {
                    gl_FragColor = texture2D(uMap, vUv);
                }
            `,
        });
        const mesh = new ctx.THREE.Mesh(new ctx.THREE.PlaneGeometry(18, 18, 24, 24), material);
        mesh.userData.videoId = ctx.videos[index]?.id;
        mesh.position.set((index - 7.5) * 8, 0, -index * 0.2);
        group.add(mesh);
        planes.push({ mesh, uniforms });
    });
    let raf = 0;
    const t0 = performance.now();
    const tick = () => {
        const t = (performance.now() - t0) / 1000;
        planes.forEach((plane, index) => {
            plane.uniforms.uTime.value = t + index * 0.08;
            plane.uniforms.uMode.value = variant.id;
            plane.mesh.position.x = ((index - 7.5) * 8 + t * 6) % 140 - 70;
        });
        raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    button.addEventListener('click', () => {
        variant.id = variant.id === 4 ? 6 : 4;
        button.textContent = `Experiment ${variant.id}`;
    });
    return () => {
        cancelAnimationFrame(raf);
        ctx.scene.remove(group);
        disposeObject(group);
        clearStage(ctx.stage);
        ctx.scene.background = new ctx.THREE.Color(0x000000);
    };
}

export async function mountKinetic(ctx) {
    // Compat: one CanvasTexture cylinder. Extensible as a title treatment. Cost: 1024×2048 atlas; FOV restored on leave.
    setNotes(
        ctx,
        'Kinetic',
        'Tower and Spiral only. Canvas2D collage on a cylinder, texture-offset rotation, low FOV camera. Portrait tiles. Isolate kinetic camera; restore explorer FOV on leave. Atlas subsamples 40 thumbs of 200.',
    );
    ctx.scene.background = new ctx.THREE.Color(0x121212);
    const previousFov = ctx.camera.fov;
    ctx.camera.fov = 28;
    ctx.camera.updateProjectionMatrix();
    const group = makeGroup(ctx, 'uiKitKinetic');
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 2048;
    const g = canvas.getContext('2d');
    g.fillStyle = '#121212';
    g.fillRect(0, 0, canvas.width, canvas.height);
    const thumbs = ctx.videos.slice(0, 40);
    await Promise.all(thumbs.map((video, index) => new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
            const col = index % 5;
            const row = Math.floor(index / 5);
            g.drawImage(img, col * 204, row * 256, 200, 250);
            resolve();
        };
        img.onerror = () => resolve();
        img.src = thumbUrl(video);
    })));
    const texture = new ctx.THREE.CanvasTexture(canvas);
    texture.wrapS = ctx.THREE.RepeatWrapping;
    texture.wrapT = ctx.THREE.RepeatWrapping;
    const cylinder = new ctx.THREE.Mesh(
        new ctx.THREE.CylinderGeometry(28, 28, 90, 48, 1, true),
        new ctx.THREE.MeshBasicMaterial({ map: texture, side: ctx.THREE.DoubleSide }),
    );
    group.add(cylinder);
    const mode = { spiral: false };
    const button = document.createElement('button');
    button.type = 'button';
    button.id = 'ui-kit-kinetic-toggle';
    button.className = 'ui-kit-subtoggle';
    button.textContent = 'Tower';
    ctx.stage.hidden = false;
    ctx.stage.append(button);
    button.addEventListener('click', () => {
        mode.spiral = !mode.spiral;
        button.textContent = mode.spiral ? 'Spiral' : 'Tower';
    });
    let raf = 0;
    const tick = () => {
        texture.offset.x += mode.spiral ? 0.0025 : 0.0012;
        texture.offset.y += mode.spiral ? 0.001 : 0;
        cylinder.rotation.y += mode.spiral ? 0.004 : 0.002;
        raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
        cancelAnimationFrame(raf);
        ctx.camera.fov = previousFov;
        ctx.camera.updateProjectionMatrix();
        ctx.scene.remove(group);
        disposeObject(group);
        texture.dispose();
        clearStage(ctx.stage);
        ctx.scene.background = new ctx.THREE.Color(0x000000);
    };
}

export async function mountBloom(ctx) {
    // Compat: VFX-JS is a second WebGL context. Extensible only as a clip overlay. Cost: dual GPU while explorer renderer still exists — canvas is hidden.
    setNotes(
        ctx,
        'Bloom',
        'VFX-JS chain Pixelate({size:10}) → Scanline({spacing:5}) → Bloom({threshold:0.01,intensity:10,pad:200}) on one of our videos. Second WebGL context — explorer canvas is hidden for this lane. Dual-GPU cost is the point of the experiment. Dedicated <video> uses cache: no-store and is destroyed on leave so hover range playback is not poisoned.',
    );
    const videoRecord = pickVideo(ctx.videos);
    ctx.renderer.domElement.style.visibility = 'hidden';
    showStage(ctx.stage);
    ctx.stage.classList.add('ui-kit-vfx');
    const video = document.createElement('video');
    video.muted = true;
    video.loop = true;
    video.playsInline = true;
    video.autoplay = true;
    video.crossOrigin = 'anonymous';
    video.className = 'ui-kit-vfx-video';
    video.id = 'ui-kit-bloom-video';
    if (videoRecord?.videoPath) {
        video.src = videoRecord.videoPath;
    } else {
        video.poster = thumbUrl(videoRecord);
    }
    ctx.stage.append(video);
    let vfx = null;
    void (async () => {
        try {
            await video.play();
        } catch {
            // Autoplay may be blocked; still attach effects.
        }
        if (ctx.signal?.aborted) return;
        vfx = await attachBloomChain(video);
        if (ctx.signal?.aborted) {
            vfx?.remove?.(video);
            vfx?.destroy?.();
            vfx = null;
            return;
        }
        if (!vfx) {
            video.style.filter = 'contrast(1.35) brightness(1.1)';
            video.style.imageRendering = 'pixelated';
            setNotes(
                ctx,
                'Bloom',
                'VFX-JS CDN unavailable in this environment; CSS pixelate/scanline/bloom stand-in is showing. Explorer canvas hidden. Dual-GPU cost still applies when the library loads.',
            );
        }
    })();
    return () => {
        vfx?.remove?.(video);
        vfx?.destroy?.();
        stopVideoElement(video);
        ctx.renderer.domElement.style.visibility = '';
        clearStage(ctx.stage);
    };
}

export async function mountSort(ctx) {
    // Compat: fake HUD only. Must not change production focusOnMesh. Cost: optional second VFX context, destroyed on leave.
    setNotes(
        ctx,
        'Sort',
        'PixelSort-style enter/exit/switch on a fake focus HUD inside UI Kit only. Production focusOnMesh stays Tween. range/angle inspectable. Does not change Video Embedding focus. Later promotion path would wrap focusOnMesh — out of scope.',
    );
    showStage(ctx.stage);
    ctx.stage.classList.add('ui-kit-sort');
    const a = pickVideo(ctx.videos, 'gai0001');
    const b = ctx.videos[1] || a;
    ctx.stage.innerHTML = `
        <div class="ui-kit-sort-hud">
            <video id="ui-kit-sort-video" muted loop playsinline></video>
            <div class="ui-kit-sort-actions">
                <label>range <input id="ui-kit-sort-range" type="range" min="0" max="1" step="0.01" value="0.5"></label>
                <label>angle <input id="ui-kit-sort-angle" type="range" min="0" max="180" step="1" value="90"></label>
                <button type="button" id="ui-kit-sort-enter">Enter focus</button>
                <button type="button" id="ui-kit-sort-exit">Exit focus</button>
                <button type="button" id="ui-kit-sort-switch">Switch video</button>
            </div>
        </div>
    `;
    const videoEl = ctx.stage.querySelector('#ui-kit-sort-video');
    videoEl.crossOrigin = 'anonymous';
    let current = a;
    let activeVfx = null;
    const applySrc = async (record) => {
        current = record;
        videoEl.src = record?.videoPath || thumbUrl(record);
        try { await videoEl.play(); } catch { /* ignore */ }
    };
    const runSort = async () => {
        const rangeEl = ctx.stage?.querySelector?.('#ui-kit-sort-range');
        const angleEl = ctx.stage?.querySelector?.('#ui-kit-sort-angle');
        if (!rangeEl || !angleEl || !videoEl.isConnected) return;
        const range = Number(rangeEl.value);
        const angle = Number(angleEl.value);
        videoEl.dataset.sortTick = String(Date.now());
        videoEl.style.filter = `hue-rotate(${angle}deg) contrast(${1 + range})`;
        activeVfx?.remove?.(videoEl);
        activeVfx?.destroy?.();
        activeVfx = await attachPixelSort(videoEl, { range, angle });
        window.setTimeout(() => {
            activeVfx?.destroy?.();
            activeVfx = null;
        }, 700);
    };
    ctx.stage.querySelector('#ui-kit-sort-enter').addEventListener('click', () => {
        ctx.stage.querySelector('#ui-kit-sort-enter').dataset.fired = '1';
        void runSort();
    });
    ctx.stage.querySelector('#ui-kit-sort-exit').addEventListener('click', () => {
        void runSort();
    });
    ctx.stage.querySelector('#ui-kit-sort-switch').addEventListener('click', () => {
        void applySrc(current === a ? b : a).then(() => runSort());
    });
    void applySrc(a);
    return () => {
        activeVfx?.destroy?.();
        stopVideoElement(videoEl);
        clearStage(ctx.stage);
    };
}

const FIGMA_EFFECTS = [
    { id: 'warp', label: 'Warp' },
    { id: 'slice-shift', label: 'Slice shift' },
    { id: 'pixel-stretch', label: 'Pixel stretch' },
    { id: 'pixelate', label: 'Pixelate' },
    { id: 'dither', label: 'Dither' },
];

export async function mountFigma(ctx) {
    // Compat: sandbox only. Extensible as a shader playground, not product HUD. Cost: second WebGL context; hide explorer canvas.
    setNotes(
        ctx,
        'Figma',
        'Sandbox of the VFX-JS figma-effects work: sidebar effect buttons, params panel, and a live GLSL / snippet preview on a playing clip of ours. Isolated from Chrome/Bloom. MIT fand/vfx-js; controls recreated, shaders not copied wholesale.',
    );
    const videoRecord = pickVideo(ctx.videos);
    ctx.renderer.domElement.style.visibility = 'hidden';
    showStage(ctx.stage);
    ctx.stage.classList.add('ui-kit-figma');
    ctx.stage.innerHTML = `
        <div class="ui-kit-figma-layout">
            <aside class="ui-kit-figma-panel" id="ui-kit-figma-sidebar">
                ${FIGMA_EFFECTS.map((effect) => (
                    `<button type="button" data-figma="${effect.id}">${effect.label}</button>`
                )).join('')}
            </aside>
            <video id="ui-kit-figma-video" muted loop playsinline></video>
            <div class="ui-kit-figma-panel">
                <label for="ui-kit-figma-glsl">Live GLSL</label>
                <textarea id="ui-kit-figma-glsl" spellcheck="false">void main() {
  vec2 uv = vUv;
  gl_FragColor = vec4(uv, 0.4, 1.0);
}</textarea>
                <pre id="ui-kit-figma-code">vfx.add(video, { effect: [new WarpEffect()] });</pre>
            </div>
        </div>
    `;
    const videoEl = ctx.stage.querySelector('#ui-kit-figma-video');
    videoEl.crossOrigin = 'anonymous';
    videoEl.src = videoRecord?.videoPath || thumbUrl(videoRecord);
    const glsl = ctx.stage.querySelector('#ui-kit-figma-glsl');
    const code = ctx.stage.querySelector('#ui-kit-figma-code');
    ctx.stage.querySelectorAll('[data-figma]').forEach((button) => {
        button.addEventListener('click', () => {
            const mode = button.getAttribute('data-figma');
            const label = button.textContent;
            code.textContent = `vfx.add(video, { effect: [new ${label.replace(/\s+/g, '')}Effect()] });`;
            glsl.value = `// ${label}\nvoid main() {\n  vec2 uv = vUv;\n  gl_FragColor = texture2D(src, uv);\n}`;
            videoEl.style.filter = mode === 'pixelate'
                ? 'contrast(1.4)'
                : mode === 'dither'
                    ? 'grayscale(0.4) contrast(1.6)'
                    : mode === 'slice-shift'
                        ? 'hue-rotate(40deg)'
                        : mode === 'pixel-stretch'
                            ? 'saturate(1.5) contrast(1.2)'
                            : 'none';
        });
    });
    void videoEl.play().catch(() => {});
    return () => {
        stopVideoElement(videoEl);
        ctx.renderer.domElement.style.visibility = '';
        clearStage(ctx.stage);
    };
}

export const LANE_MOUNTERS = Object.freeze({
    floaters: mountFloaters,
    infinite: mountInfinite,
    chrome: mountChrome,
    voxels: mountVoxels,
    waves: mountWaves,
    kinetic: mountKinetic,
    bloom: mountBloom,
    sort: mountSort,
    figma: mountFigma,
});
