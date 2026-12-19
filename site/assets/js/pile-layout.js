// Deterministic offsets keep a pile recognisable after filtering and on re-entry.
export function stableUnit(key, salt = 0) {
  let hash = 2166136261 ^ salt;
  for (const char of key) {
    hash = Math.imul(hash ^ char.codePointAt(0), 16777619);
  }
  hash ^= hash >>> 16;
  return (hash >>> 0) / 4294967296;
}

export function pileOffset(key, index, width, height) {
  const direction = index % 2 === 0 ? -1 : 1;
  return {
    x: direction * (0.09 + stableUnit(key, 7) * 0.33) * width,
    y: (stableUnit(key, 22) - 0.5) * height * 0.28,
    rotation: direction * (0.07 + stableUnit(key, 40) * 0.21),
  };
}

export function spreadGrid(sizes, columns, gap) {
  if (!sizes.length) return [];
  const width = Math.max(...sizes.map((size) => size.width)) + gap;
  const height = Math.max(...sizes.map((size) => size.height)) + gap;
  const rows = Math.ceil(sizes.length / columns);
  return sizes.map((_, index) => {
    const row = Math.floor(index / columns);
    const rowCount = Math.min(sizes.length - row * columns, columns);
    return {
      x: ((index % columns) - (rowCount - 1) / 2) * width,
      y: ((rows - 1) / 2 - row) * height,
    };
  });
}

export function scenePixelRatio(dpr, width, height, limit = 2) {
  return Math.min(
    dpr || 1,
    limit,
    Math.max(1, Math.sqrt(5400000 / (width * height))),
  );
}

export const pileLookDefaults = Object.freeze({
  pileTheme: 'folder',
  folderColor: 0.62,
  folderReveal: 0.43,
  pileSeconds: 0.54,
  pileStagger: 0.024,
  videoTilt: 6,
});

export function folderCardPose(key, index, size, spread, style) {
  const offset = pileOffset(key, index, size.width, size.height);
  const fan = spread > 1;
  if (style.pileTheme !== 'folder') {
    return { x: offset.x * spread, y: offset.y * spread, rotation: offset.rotation * (fan ? 1.32 : 1) };
  }
  const lifted = fan ? style.folderReveal * spread * (.32 + stableUnit(key, 67) * .28) : 0;
  return {
    x: offset.x * spread * .74,
    y: size.height * (.075 + lifted) + offset.y * (fan ? 1.06 : .52),
    rotation: offset.rotation * (fan ? 1.27 : .72),
  };
}

export function videoTiltAt(u, v, degrees) {
  const signed = (value) => Math.max(-1, Math.min(1, value * 2 - 1));
  const angle = degrees * Math.PI / 180;
  return { x: signed(v) * angle, y: -signed(u) * angle };
}
