import {
    UI_KIT_STRESS_ACTIONS,
    laneAllowsStress,
    readUiKitExperiment,
    writeUiKitExperiment,
} from './registry.js';
import { LANE_MOUNTERS } from './lanes.js';

export function createUiKitController({
    barEl,
    stressEl,
    stageEl,
    notesEl,
    getContext,
    onLeaveToVideo,
    onBarLayout,
    storage,
} = {}) {
    let unmount = null;
    let generation = 0;
    let activeId = 'floaters';
    let abort = null;

    function syncButtons() {
        barEl?.querySelectorAll('[data-ui-kit-lane]')?.forEach((button) => {
            const selected = button.dataset.uiKitLane === activeId;
            button.classList.toggle('is-active', selected);
            button.setAttribute('aria-pressed', selected ? 'true' : 'false');
        });
        if (stressEl) {
            stressEl.hidden = !laneAllowsStress(activeId);
        }
        document.body.dataset.uiKitLane = activeId;
        onBarLayout?.();
    }

    function removeOrphanVfxCanvases() {
        document.querySelectorAll('canvas').forEach((canvas) => {
            if (
                canvas.closest('#canvas-container')
                || canvas.closest('#debug-section')
                || canvas.closest('#hover-detail')
                || canvas.id === 'video-scope-canvas'
            ) return;
            if (canvas.id === 'ui-kit-minimap' || canvas.classList.contains('ui-kit-minimap')) return;
            const z = Number.parseInt(getComputedStyle(canvas).zIndex, 10);
            if (z >= 9999 || canvas.dataset.vfxJs === 'true') {
                canvas.remove();
            }
        });
    }

    async function unmountLane() {
        generation += 1;
        abort?.abort();
        abort = null;
        if (typeof unmount === 'function') {
            const fn = unmount;
            unmount = null;
            await fn();
        }
        removeOrphanVfxCanvases();
        if (notesEl) {
            notesEl.hidden = true;
            const body = notesEl.querySelector('#ui-kit-notes-body');
            if (body) body.replaceChildren();
        }
        if (stageEl) {
            stageEl.replaceChildren();
            stageEl.hidden = true;
            stageEl.className = 'ui-kit-stage';
            delete stageEl.dataset.uiKitLane;
        }
    }

    async function mountLane(laneId) {
        const next = writeUiKitExperiment(laneId, storage);
        activeId = next;
        syncButtons();
        const gen = ++generation;
        abort?.abort();
        abort = new AbortController();
        const signal = abort.signal;
        if (typeof unmount === 'function') {
            const fn = unmount;
            unmount = null;
            await fn();
        }
        removeOrphanVfxCanvases();
        if (stageEl) {
            stageEl.replaceChildren();
            stageEl.hidden = true;
            stageEl.className = 'ui-kit-stage';
        }
        if (gen !== generation || signal.aborted) return;
        const mounter = LANE_MOUNTERS[next] || LANE_MOUNTERS.floaters;
        const ctx = getContext?.() ?? {};
        ctx.stage = stageEl;
        ctx.notes = notesEl;
        ctx.signal = signal;
        if (stageEl) stageEl.dataset.uiKitLane = next;
        const result = await mounter(ctx);
        if (gen !== generation || signal.aborted) {
            await result?.();
            removeOrphanVfxCanvases();
            return;
        }
        unmount = result;
        onBarLayout?.();
    }

    barEl?.querySelectorAll('[data-ui-kit-lane]')?.forEach((button) => {
        button.addEventListener('click', () => {
            void mountLane(button.dataset.uiKitLane);
        });
    });
    stressEl?.querySelectorAll('[data-ui-kit-stress]')?.forEach((button) => {
        button.addEventListener('click', () => {
            const action = UI_KIT_STRESS_ACTIONS.find(
                (item) => item.id === button.dataset.uiKitStress,
            );
            if (!action) return;
            onLeaveToVideo?.(action);
        });
    });

    return {
        show() {
            if (barEl) barEl.hidden = false;
            return mountLane(readUiKitExperiment(storage));
        },
        hide() {
            if (barEl) barEl.hidden = true;
            if (stressEl) stressEl.hidden = true;
            delete document.body.dataset.uiKitLane;
            return unmountLane();
        },
        unmountLane,
        getActiveId: () => activeId,
    };
}
