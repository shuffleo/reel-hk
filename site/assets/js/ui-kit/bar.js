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
    storage,
} = {}) {
    let unmount = null;
    let generation = 0;
    let activeId = 'floaters';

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
    }

    async function unmountLane() {
        generation += 1;
        if (typeof unmount === 'function') {
            const fn = unmount;
            unmount = null;
            await fn();
        }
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
        if (typeof unmount === 'function') {
            const fn = unmount;
            unmount = null;
            await fn();
        }
        if (gen !== generation) return;
        const mounter = LANE_MOUNTERS[next] || LANE_MOUNTERS.floaters;
        const ctx = getContext?.() ?? {};
        ctx.stage = stageEl;
        ctx.notes = notesEl;
        if (stageEl) stageEl.dataset.uiKitLane = next;
        const result = await mounter(ctx);
        if (gen !== generation) {
            await result?.();
            return;
        }
        unmount = result;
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
