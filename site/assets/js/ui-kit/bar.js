export const UI_KIT_STORAGE_KEY = 'ui.uiKitExperiment';

export function createUiKitController({ barEl, notesEl, body, scene, THREE, storage }) {
    let active = false;
    let previousBackground;

    return {
        show() {
            if (active) return;
            active = true;
            previousBackground = scene.background;
            scene.background = new THREE.Color(0x121212);
            if (barEl) barEl.hidden = false;
            if (notesEl) notesEl.hidden = false;
            body.dataset.uiKitLane = 'floaters';
            try {
                storage?.setItem(UI_KIT_STORAGE_KEY, 'floaters');
            } catch {
                // Floaters is available even when browser storage is blocked.
            }
        },
        hide() {
            if (!active) return;
            active = false;
            scene.background = previousBackground;
            if (barEl) barEl.hidden = true;
            if (notesEl) notesEl.hidden = true;
            delete body.dataset.uiKitLane;
        },
    };
}
