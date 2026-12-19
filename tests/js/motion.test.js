import test from 'node:test';
import assert from 'node:assert/strict';

import { gsap } from 'gsap';

import { MOTION_EASE_GSAP, createMotion } from '../../site/assets/js/motion.js';
import { MOTION } from '../../site/assets/js/visualization-utils.js';

const TWEEN_JS_EASES = {
  quadraticOut: (t) => t * (2 - t),
  cubicOut: (t) => 1 - (1 - t) ** 3,
};

function started(motion, at = 1000) {
  motion.update(at);
  return at;
}

test('every motion token ease maps to a GSAP curve identical to Tween.js', () => {
  const tokens = new Set(
    Object.entries(MOTION).filter(([key]) => key.endsWith('Ease')).map(([, value]) => value),
  );
  assert.ok(tokens.size >= 2);
  for (const token of tokens) {
    const reference = TWEEN_JS_EASES[token];
    assert.ok(reference, `no Tween.js reference for ${token}`);
    const ease = gsap.parseEase(MOTION_EASE_GSAP[token]);
    for (let step = 0; step <= 20; step += 1) {
      const t = step / 20;
      assert.ok(Math.abs(ease(t) - reference(t)) < 1e-6, `${token} differs at t=${t}`);
    }
  }
});

test('unknown ease tokens fail loudly instead of falling back', () => {
  const motion = createMotion(gsap);
  assert.throws(() => motion.tween({ x: 0 }, { x: 1 }, { durationMs: 100, ease: 'bounce' }), /bounce/);
});

test('tween reaches the eased midpoint and lands exactly on target at durationMs', () => {
  const motion = createMotion(gsap);
  const t0 = started(motion);
  const target = { x: 0 };
  motion.tween(target, { x: 100 }, { durationMs: 720, ease: 'cubicOut' });
  motion.update(t0 + 360);
  assert.ok(Math.abs(target.x - 100 * TWEEN_JS_EASES.cubicOut(0.5)) < 1e-3, `midpoint ${target.x}`);
  motion.update(t0 + 720);
  assert.equal(target.x, 100);
});

test('values only move when the render loop calls update()', () => {
  const motion = createMotion(gsap);
  const target = { opacity: 1 };
  started(motion);
  motion.tween(target, { opacity: 0 }, { durationMs: 160, ease: 'quadraticOut' });
  assert.equal(target.opacity, 1);
});

test('delayMs holds the start value, then animates over durationMs', () => {
  const motion = createMotion(gsap);
  const t0 = started(motion);
  const state = { opacity: 0 };
  motion.tween(state, { opacity: 1 }, { durationMs: 360, delayMs: 720, ease: 'quadraticOut' });
  motion.update(t0 + 700);
  assert.equal(state.opacity, 0);
  motion.update(t0 + 720 + 180);
  assert.ok(Math.abs(state.opacity - TWEEN_JS_EASES.quadraticOut(0.5)) < 1e-3);
  motion.update(t0 + 720 + 360);
  assert.equal(state.opacity, 1);
});

test('onUpdate fires while running and onComplete fires exactly once', () => {
  const motion = createMotion(gsap);
  const t0 = started(motion);
  let updates = 0;
  let completes = 0;
  motion.tween({ x: 0 }, { x: 1 }, {
    durationMs: 100,
    ease: 'quadraticOut',
    onUpdate: () => { updates += 1; },
    onComplete: () => { completes += 1; },
  });
  motion.update(t0 + 50);
  motion.update(t0 + 100);
  motion.update(t0 + 200);
  assert.ok(updates >= 2);
  assert.equal(completes, 1);
});

test('stop() freezes the value and suppresses onComplete', () => {
  const motion = createMotion(gsap);
  const t0 = started(motion);
  const target = { x: 0 };
  let completed = false;
  const handle = motion.tween(target, { x: 10 }, {
    durationMs: 100,
    ease: 'quadraticOut',
    onComplete: () => { completed = true; },
  });
  motion.update(t0 + 50);
  const frozen = target.x;
  handle.stop();
  handle.stop();
  motion.update(t0 + 500);
  assert.equal(target.x, frozen);
  assert.equal(completed, false);
});

test('tweens on Vector3-like objects animate several properties together', () => {
  const motion = createMotion(gsap);
  const t0 = started(motion);
  const position = { x: 0, y: 0, z: 0 };
  motion.tween(position, { x: 3, y: -6, z: 9 }, { durationMs: 1500, ease: 'quadraticOut' });
  motion.update(t0 + 1500);
  assert.deepEqual([position.x, position.y, position.z], [3, -6, 9]);
});

test('a previously tweened object can be the destination of another tween', () => {
  const motion = createMotion(gsap);
  const t0 = started(motion);
  const source = { x: 0, y: 0, z: 0 };
  motion.tween(source, { x: 5, y: 5, z: 5 }, { durationMs: 100, ease: 'cubicOut' });
  motion.update(t0 + 100);
  assert.ok('_gsap' in source, 'GSAP caches state on tween targets');
  const camera = { x: 1, y: 1, z: 1 };
  motion.tween(camera, source, { durationMs: 100, ease: 'cubicOut' });
  motion.update(t0 + 200);
  assert.deepEqual([camera.x, camera.y, camera.z], [5, 5, 5]);
});

test('a new tween restarts from the current value after stop(), like Tween.js', () => {
  const motion = createMotion(gsap);
  const t0 = started(motion);
  const target = { x: 0 };
  const first = motion.tween(target, { x: 100 }, { durationMs: 100, ease: 'quadraticOut' });
  motion.update(t0 + 50);
  const midway = target.x;
  first.stop();
  motion.tween(target, { x: 0 }, { durationMs: 100, ease: 'quadraticOut' });
  motion.update(t0 + 50.001);
  assert.ok(Math.abs(target.x - midway) < 0.1, `jumped from ${midway} to ${target.x}`);
  motion.update(t0 + 150);
  assert.equal(target.x, 0);
});

test('killAll() stops every running tween without completing them', () => {
  const motion = createMotion(gsap);
  const t0 = started(motion);
  const a = { x: 0 };
  const b = { x: 0 };
  let completes = 0;
  const onComplete = () => { completes += 1; };
  motion.tween(a, { x: 1 }, { durationMs: 100, ease: 'cubicOut', onComplete });
  motion.tween(b, { x: 1 }, { durationMs: 100, ease: 'cubicOut', onComplete });
  motion.killAll();
  motion.update(t0 + 500);
  assert.deepEqual([a.x, b.x, completes], [0, 0, 0]);
});

test('separate motion drivers do not share time', () => {
  const left = createMotion(gsap);
  const right = createMotion(gsap);
  const t0 = started(left);
  started(right);
  const a = { x: 0 };
  const b = { x: 0 };
  left.tween(a, { x: 1 }, { durationMs: 100, ease: 'quadraticOut' });
  right.tween(b, { x: 1 }, { durationMs: 100, ease: 'quadraticOut' });
  left.update(t0 + 100);
  assert.equal(a.x, 1);
  assert.equal(b.x, 0);
});
