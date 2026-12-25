export const layouts = {
  video: ['grid', 'globe', 'similarity'],
  pixel: ['grid', 'globe', 'similarity', 'xy'],
  label: ['grid', 'globe', 'similarity', 'beams'],
};
export function visibleModes(type, showBeams = false) {
  return (layouts[type] ?? []).filter((mode) => mode !== 'beams' || showBeams);
}
export function sizeKnobsFor(type, mode) {
  if (mode === 'beams') {
    return [
      'thumbnailScale',
      'labelSize',
      'beamsInterGridGap',
      'beamsWithinGridGap',
      'beamsHeaderGap',
      'beamsTitleSize',
    ];
  }
  const size = type === 'label' ? ['labelSize'] : ['thumbnailScale'];
  if (mode === 'grid') return [...size, 'gridGap', 'gridColumns'];
  if (mode === 'similarity' || mode === 'xy') return [...size, 'scatterScale'];
  return size;
}
export const select = (view, type) => ({
  ...view,
  type,
  color: type === 'label' ? '' : view.color,
  mode: layouts[type].includes(view.mode) ? view.mode : 'globe',
});
export const engineMode = ({ type, mode }) =>
  mode === 'beams'
    ? ['beams', 'video']
    : [
        type === 'pixel' ? 'video-pixel' : type,
        {
          globe: '3d',
          grid: '2d-grid',
          similarity: '2d-scatter',
          xy: 'xy-axis',
        }[mode],
      ];
export function visible(
  { videos, labels },
  { source, terms = [], date = [0, 1] },
) {
  const selected = videos.filter(
    (v) =>
      (!source || v.source === source) &&
      (!terms.length || terms.some((t) => v.labels.includes(t))) &&
      (v.source === 'Human' ? date[0] === 0 : date[1] === 1),
  );
  const ids = new Set(selected.map((x) => x.id));
  return {
    videos: [...ids],
    labels: labels
      .filter(
        (l) =>
          selected.length === videos.length ||
          l.matchingVideoIds.some((id) => ids.has(id)),
      )
      .map((l) => l.id),
  };
}
export function publicationId(hash) {
  return /^#\/dataset\/([a-f0-9-]{36})(?:\/|$)/.exec(hash)?.[1];
}

export function route(hash, index) {
  if (!hash || hash === '#/') return { kind: 'landing' };
  const parts = hash.split('/');
  const [kind, slug] = parts.slice(publicationId(hash) ? 3 : 1);
  const id = slug?.split('--').at(-1);
  return ['video', 'label'].includes(kind) && index[kind].has(id)
    ? { kind, id }
    : { kind: 'explore' };
}
export const link = (kind, row) =>
  (row.publicationId ? '#/dataset/' + row.publicationId + '/' : '#/') +
  kind +
  '/' +
  encodeURIComponent(
    (row.text || row.title || row.id).trim().replace(/\s+/g, '-'),
  ) +
  '--' +
  row.id;
export function nearest(edges, id) {
  return edges
    .filter((e) => e.sourceId === id || e.targetId === id)
    .map((e) => ({
      id: e.sourceId === id ? e.targetId : e.sourceId,
      score: e.similarity,
    }))
    .sort((a, b) => b.score - a.score)
    .slice(0, 3);
}

export const zoomDefaults = Object.fromEntries(
  Object.entries(layouts).flatMap(([type, modes]) => modes.flatMap(mode => [
    [`min_${type}_${mode}`, 50], [`max_${type}_${mode}`, 1500],
  ]))
);
export function zoomBounds(settings, {type, mode}) {
  const k = type + '_' + mode;
  const min = Number(settings['min_'+k]), max = Number(settings['max_'+k]);
  return {
    min: Number.isFinite(min) ? Math.max(10, Math.min(100,min)) : 50,
    max: Number.isFinite(max) ? Math.min(1500, Math.max(100,max)) : 1500,
  };
}
