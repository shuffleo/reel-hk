export const DISPLAY_CONTROL_RANGES = Object.freeze({
  scatterScale: Object.freeze({ min: 0.5, max: 30, step: 0.5 }),
  gridGap: Object.freeze({ min: 4, max: 96, step: 1 }),
  labelTextSize: Object.freeze({ min: 6, max: 96, step: 1 }),
});

export function selectedValuesFromFlags(flags) {
  return Object.entries(flags)
    .filter(([, selected]) => Boolean(selected))
    .map(([value]) => value);
}
