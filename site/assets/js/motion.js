/**
 * GSAP motion driver for the WebGL scene.
 *
 * Tweens live on a paused GSAP timeline that the render loop advances with
 * update(now), so scene tweens apply before controls.update() and render in the
 * same frame. GSAP's global ticker stays free for DOM-only animation.
 */

/** GSAP power1 = Quad and power2 = Cubic: the same curves Tween.js used. */
export const MOTION_EASE_GSAP = Object.freeze({
  quadraticOut: 'power1.out',
  cubicOut: 'power2.out',
  cubicInOut: 'power2.inOut',
  glide: 'power4.inOut',
  spring: 'back.out(1.06)',
  gather: 'expo.inOut',
  retire: 'back.in(1.35)',
});

export function createMotion(gsap) {
  const timeline = gsap.timeline({ paused: true, autoRemoveChildren: true });
  const live = new Set();
  let lastNow = null;

  function tween(target, to, {
    durationMs,
    ease,
    delayMs = 0,
    onUpdate,
    onComplete,
  } = {}) {
    const gsapEase = MOTION_EASE_GSAP[ease];
    if (!gsapEase) throw new Error(`Unknown motion ease: ${ease}`);
    const handle = { stop };
    const child = gsap.to(target, {
      ...to,
      duration: durationMs / 1000,
      ease: gsapEase,
      overwrite: false,
      immediateRender: false,
      // Lazy first renders flush on GSAP's own ticker, a frame after our render.
      lazy: false,
      onUpdate,
      onComplete: () => {
        live.delete(handle);
        onComplete?.();
      },
    });
    timeline.add(child, timeline.time() + delayMs / 1000);
    live.add(handle);

    function stop() {
      if (!live.delete(handle)) return;
      child.kill();
    }
    return handle;
  }

  function update(nowMs) {
    if (lastNow === null) {
      lastNow = nowMs;
      return;
    }
    const deltaMs = Math.max(0, nowMs - lastNow);
    lastNow = nowMs;
    if (deltaMs > 0) timeline.time(timeline.time() + deltaMs / 1000);
  }

  function killAll() {
    [...live].forEach((handle) => handle.stop());
  }

  return { tween, update, killAll, resetClock: () => { lastNow = null; } };
}
