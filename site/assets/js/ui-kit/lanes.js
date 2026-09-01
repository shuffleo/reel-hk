/**
 * UI Kit experiment lanes.
 *
 * The explorer stays vanilla Three r128. Named lanes (except Floaters) mount
 * vendored Codrops / VFX-JS islands as a single iframe under
 * `site/assets/experiments/`. Steal their interaction; only media URLs,
 * HashRouter / basePath, and test-harness ids were changed.
 *
 * One island at a time. Unmount removes the iframe (RAF, Rapier, VFX, extra
 * canvases die with the child document). Morph/Fade still leave UI Kit.
 */

const EXPERIMENT_SRC = Object.freeze({
    infinite: 'assets/experiments/infinite/index.html',
    chrome: 'assets/experiments/chrome/index.html',
    voxels: 'assets/experiments/voxels/index.html',
    waves: 'assets/experiments/waves/index.html#/experiment4',
    kinetic: 'assets/experiments/kinetic/index.html',
    bloom: 'assets/experiments/bloom/index.html',
    sort: 'assets/experiments/sort/index.html',
    figma: 'assets/experiments/figma/index.html',
});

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

function hideExplorer(ctx) {
    if (ctx.renderer?.domElement) {
        ctx.renderer.domElement.style.visibility = 'hidden';
    }
}

function showExplorer(ctx) {
    if (ctx.renderer?.domElement) {
        ctx.renderer.domElement.style.visibility = '';
        ctx.renderer.domElement.style.opacity = '';
    }
}

function addSubToggle(stage, { id, label, onClick }) {
    const button = document.createElement('button');
    button.type = 'button';
    button.id = id;
    button.className = 'ui-kit-subtoggle';
    button.textContent = label;
    button.addEventListener('click', onClick);
    stage.append(button);
    return button;
}

function mountIframe(stage, src) {
    const frame = document.createElement('iframe');
    frame.id = 'ui-kit-experiment-frame';
    frame.title = 'UI Kit experiment';
    frame.setAttribute('allow', 'autoplay; encrypted-media');
    frame.src = src;
    stage.append(frame);
    return frame;
}

function mountIsland(ctx, {
    src,
    title,
    body,
    setup,
} = {}) {
    hideExplorer(ctx);
    showStage(ctx.stage);
    ctx.stage.classList.add('ui-kit-island');
    const frame = mountIframe(ctx.stage, src);
    setup?.({ frame, stage: ctx.stage });
    setNotes(ctx, title, body);
    return () => {
        frame.remove();
        showExplorer(ctx);
        clearStage(ctx.stage);
        if (ctx.notes) ctx.notes.hidden = true;
    };
}

export async function mountFloaters(ctx) {
    clearStage(ctx.stage);
    showExplorer(ctx);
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
    // Compat: iframe R3F island. Extensible as a later Video Embedding pan mode. Cost: one extra WebGL context while mounted.
    return mountIsland(ctx, {
        src: EXPERIMENT_SRC.infinite,
        title: 'Infinite',
        body: 'Vendored MIT edoardolunardi/infinite-canvas (Codrops). Chunked infinite pan of our portrait thumbs. Morph/Fade leave UI Kit for Video Embedding. Island is disposed by removing the iframe.',
    });
}

export async function mountChrome(ctx) {
    // Compat: iframe of the shoe-finder chrome (sidebar / minimap / liquid glass / bottom bar / filters). Cost: one R3F context.
    return mountIsland(ctx, {
        src: EXPERIMENT_SRC.chrome,
        title: 'Chrome',
        body: 'Vendored MatthewGreenberg/shoe-finder UI (Dynamic Island, minimap, Leva params, filters) with our thumbs as the grid. Test ids: ui-kit-sidebar, ui-kit-minimap, ui-kit-bottom-bar, ui-kit-filters, ui-kit-thumb-field. Not added to the explorer package.json.',
    });
}

export async function mountVoxels(ctx) {
    // Compat: stolen Rapier + GSAP + Tweakpane voxel drop. Taste footer is observation-only. Cost: Rapier WASM in the iframe.
    return mountIsland(ctx, {
        src: EXPERIMENT_SRC.voxels,
        title: 'Voxels',
        body: 'Vendored MIT 1kkaku-KJ/Codrops-Pixel-Voxel-Drop on gai0001. Sub-toggle Codrops drop | Taste footer (recreated from motion, not their bundle). Pause/unload happens when the iframe is removed.',
        setup({ frame, stage }) {
            let taste = false;
            addSubToggle(stage, {
                id: 'ui-kit-voxels-toggle',
                label: 'Codrops drop',
                onClick(event) {
                    taste = !taste;
                    event.currentTarget.textContent = taste ? 'Taste footer' : 'Codrops drop';
                    frame.src = taste
                        ? 'assets/experiments/voxels/taste.html'
                        : EXPERIMENT_SRC.voxels;
                },
            });
        },
    });
}

export async function mountWaves(ctx) {
    // Compat: stolen R3F GLSL carousels 4 and 6. HashRouter so iframe routes stay inside the island.
    return mountIsland(ctx, {
        src: EXPERIMENT_SRC.waves,
        title: 'Waves',
        body: 'Vendored MIT colindmg/r3f-experimental-carousel experiments 4 and 6 only, light overlay intact, our portrait thumbs. Morph/Fade leave UI Kit.',
        setup({ frame, stage }) {
            let experiment = 4;
            addSubToggle(stage, {
                id: 'ui-kit-waves-toggle',
                label: 'Experiment 4',
                onClick(event) {
                    experiment = experiment === 4 ? 6 : 4;
                    event.currentTarget.textContent = `Experiment ${experiment}`;
                    const next = `assets/experiments/waves/index.html#/experiment${experiment}`;
                    try {
                        if (frame.contentWindow) {
                            frame.contentWindow.location.hash = `/experiment${experiment}`;
                            return;
                        }
                    } catch {
                        // Cross-origin would force a src swap; same-origin islands do not.
                    }
                    frame.src = next;
                },
            });
        },
    });
}

export async function mountKinetic(ctx) {
    // Compat: stolen Tower + Spiral. Isolated Next island; explorer FOV untouched.
    return mountIsland(ctx, {
        src: EXPERIMENT_SRC.kinetic,
        title: 'Kinetic',
        body: 'Vendored DGFX/codrops-kinetic-images Tower (home) and Spiral. Portrait collage of our thumbs. Morph/Fade leave UI Kit. Camera lives in the iframe.',
        setup({ frame, stage }) {
            let spiral = false;
            addSubToggle(stage, {
                id: 'ui-kit-kinetic-toggle',
                label: 'Tower',
                onClick(event) {
                    spiral = !spiral;
                    event.currentTarget.textContent = spiral ? 'Spiral' : 'Tower';
                    frame.src = spiral
                        ? 'assets/experiments/kinetic/spiral/index.html'
                        : EXPERIMENT_SRC.kinetic;
                },
            });
        },
    });
}

export async function mountBloom(ctx) {
    // Compat: must use @vfx-js/core + @vfx-js/effects. Cost: second WebGL context inside the iframe.
    return mountIsland(ctx, {
        src: EXPERIMENT_SRC.bloom,
        title: 'Bloom',
        body: 'VFX-JS chain PixelateEffect({ size: 10 }) → ScanlineEffect({ spacing: 5 }) → BloomEffect({ threshold: 0.01, intensity: 10, pad: 200 }) on gai0001. Explorer canvas hidden. Dual-GPU cost is the point of the experiment.',
    });
}

export async function mountSort(ctx) {
    // Compat: stolen pixelsort work plus a small focus HUD. Production focusOnMesh stays Tween.
    return mountIsland(ctx, {
        src: EXPERIMENT_SRC.sort,
        title: 'Sort',
        body: 'Vendored VFX-JS pixelsort example with PixelSortEffect as enter/exit/switch on a fake focus HUD (ids ui-kit-sort-enter / exit / switch). Production focusOnMesh stays Tween. Sort stays a UI Kit island and does not wrap production focus.',
    });
}

export async function mountFigma(ctx) {
    // Compat: stolen figma-effects sandbox. Cost: second WebGL context; hide explorer canvas.
    return mountIsland(ctx, {
        src: EXPERIMENT_SRC.figma,
        title: 'Figma',
        body: 'Vendored VFX-JS figma-effects work: sidebar (Warp, Slice shift, Pixel stretch, TilePixelate, Dither, …), params pane, live GLSL snippet (#ui-kit-figma-glsl) on a playing clip of ours.',
    });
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
