import { stableUnit } from './pile-layout.js';

const segmenter = globalThis.Intl?.Segmenter && new Intl.Segmenter(undefined, { granularity: 'grapheme' });
// Keep connected scripts as a shaped run rather than cutting letter joins.
const connected = /[\p{Script=Arabic}\p{Script=Syriac}\p{Script=Devanagari}\p{Script=Bengali}\p{Script=Tamil}\p{Script=Mongolian}]/u;
export const glyphsFor = (word) => connected.test(word) ? [word] : segmenter
    ? Array.from(segmenter.segment(word), ({ segment }) => segment)
    : Array.from(word);

export const letterMotionDefaults = Object.freeze({
    letterTempo: 0.76,
    letterDrift: 0.92,
    letterLift: 0.78,
    letterTwist: 0.85,
    letterStretch: 0.58,
    letterPulse: 0.66,
    letterVariety: 0.9,
    letterHover: 0.8,
});

export function letterProfile(word, index) {
    const key = word + ':' + index;
    return {
        phase: stableUnit(key, 19) * Math.PI * 2,
        accent: stableUnit(key, 61) * Math.PI * 2,
        pace: stableUnit(key, 34) - 0.5,
        direction: stableUnit(key, 85) < 0.5 ? -1 : 1,
        reach: stableUnit(key, 37) - 0.5,
    };
}

// The sprite shader follows the same motion vocabulary. The detail typography
// has more room for an expressive gesture than a small label on the stage.
export function sampleLetter(profile, elapsed, settings, response) {
    const strength = settings.goo === 'Still' ? 0 : settings.intensity;
    if (!strength) return { x: 0, y: 0, rotation: 0, stretch: 0 };
    const { letterTempo, letterDrift, letterLift, letterTwist, letterStretch,
        letterPulse, letterVariety, letterHover } = settings;
    const { phase, accent, pace, direction, reach } = profile;
    const t = elapsed * letterTempo * (1.65 + 1.75 * pace * letterVariety);
    const reachScale = 1 + reach * letterVariety;
    const beat = Math.sin(t * 0.44 + accent);
    const pulse = Math.max(0, beat) ** 5 * letterPulse;
    const spring = response * letterHover;
    return {
        x: strength * (letterDrift * reachScale * direction *
            (7 * Math.sin(t + phase) + 3 * Math.sin(t * 1.71 + accent) + 7 * pulse) + 6 * direction * spring),
        y: strength * (letterLift * reachScale *
            (8 * Math.sin(t * 0.78 + accent) + 4 * Math.cos(t * 1.87 + phase) - 12 * pulse) - 9 * spring),
        rotation: strength * letterTwist * direction *
            (7 * Math.sin(t * 0.67 + phase) + 5 * pulse + 9 * spring),
        stretch: strength * letterStretch *
            (0.078 * Math.sin(t * 1.13 + accent) + 0.09 * pulse + 0.075 * spring),
    };
}
