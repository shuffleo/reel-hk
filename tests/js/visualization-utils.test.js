import test from 'node:test';
import assert from 'node:assert/strict';

import {
  BEAMS_CODES,
  LAYOUTS,
  REPRESENTATIONS,
  VIEW_SETTING_DEFAULTS,
  VIEW_SETTING_RANGES,
  canvasPixelRatio,
  MOTION,
  FOCUS_PRESENTATION_SCREEN,
  calculateBounds,
  cameraDistanceForZoom,
  calculateRobustBounds,
  computeFitDistance,
  coordinateKeyForRepresentation,
  createViewState,
  filterVisualizationNodes,
  fitCameraLimits,
  minDistanceForMaxZoom,
  MAX_ZOOM_PERCENT,
  stampLayoutFitExtents,
  fitExtentsForUserData,
  meshTintFromImageplotMeans,
    focusScalePolicy,
    focusPresentationForViewport,
    focusRelatedHeaderCopy,
    focusBadgePosition,
  unitScaleForImageAspect,
  gridCellAssignments,
  getControlPolicy,
  isLayoutCompatibleWithRepresentation,
  defaultLayoutForRepresentation,
  isTaxonomyLayout,
  isAnalysisLayout,
  analysisLayoutShouldExit,
  layoutBeams,
  beamsVideoKeywordHoverContext,
  layoutFocusColumn,
  layoutNodes,
  migrateStoredViewSettings,
  migrateViewState,
  panDeltaForDirection,
  parseCameraPose,
  cameraPoseMatches,
  normalizeCameraPose,
  serializeCameraPose,
  planViewTransition,
  representationUsesLabelNodes,
  similarityKeyForRepresentation,
  similarityDistance,
  viewSettingsFor,
  viewSettingsKey,
  worldHeightForScreenPixels,
  normalizeViewSetting,
  zoomPercentageForDistance,
} from '../../site/assets/js/visualization-utils.js';

const nodes = [
  {
    id: 'gai0001',
    coordinates: [1, 2, 3],
    category: 'A 藝術和創造',
    categoryCode: 'A',
    label: '雕塑',
    source: 'AI',
    pipelineSlug: 'recraft-kling',
    pipelineLabel: 'Recraft → Kling',
  },
  {
    id: 'pev0001',
    coordinates: [-2, 4, 0],
    categories: ['M', 'S'],
    categoryCodes: ['M', 'S'],
    labels: ['唐樓', '密集'],
    source: 'Human',
  },
];

test('createViewState supplies validated video and 3D defaults', () => {
  assert.deepEqual(createViewState(), {
    representation: 'video',
    layout: '3d',
  });
  assert.deepEqual(createViewState({ layout: '2d-grid' }), {
    representation: 'video',
    layout: '2d-grid',
  });
});

test('createViewState rejects unsupported representation or layout', () => {
  assert.throws(
    () => createViewState({ representation: 'image' }),
    /unsupported representation/,
  );
  assert.throws(
    () => createViewState({ layout: '2d-plane' }),
    /unsupported layout/,
  );
});

test('space contract maps representations to layouts, coordinates, and edges', () => {
  assert.deepEqual(REPRESENTATIONS, ['video', 'video-pixel', 'label', 'beams']);
  assert.deepEqual(LAYOUTS, ['3d', '2d-grid', '2d-scatter', 'keyword', 'video', 'analysis']);
  assert.equal(coordinateKeyForRepresentation('video', '3d'), 'coordinates');
  assert.equal(coordinateKeyForRepresentation('video', '2d-grid'), 'coordinates2d');
  assert.equal(
    coordinateKeyForRepresentation('video-pixel', '3d'),
    'coordinatesPixel',
  );
  assert.equal(
    coordinateKeyForRepresentation('video-pixel', '2d-scatter'),
    'coordinatesPixel2d',
  );
  assert.equal(coordinateKeyForRepresentation('label', '2d-grid'), 'coordinates2d');
  assert.equal(similarityKeyForRepresentation('video'), 'video');
  assert.equal(similarityKeyForRepresentation('video-pixel'), 'video-pixel');
  assert.equal(similarityKeyForRepresentation('label'), 'label');
  assert.equal(similarityKeyForRepresentation('beams'), 'label');
  assert.equal(isTaxonomyLayout('keyword'), true);
  assert.equal(isTaxonomyLayout('video'), true);
  assert.equal(isTaxonomyLayout('3d'), false);
  assert.equal(isAnalysisLayout('analysis'), true);
  assert.equal(isAnalysisLayout('3d'), false);
  assert.equal(analysisLayoutShouldExit('analysis', '3d'), true);
  assert.equal(analysisLayoutShouldExit('analysis', '2d-scatter'), true);
  assert.equal(analysisLayoutShouldExit('analysis', 'analysis'), false);
  assert.equal(analysisLayoutShouldExit('3d', 'analysis'), false);
  assert.equal(analysisLayoutShouldExit('3d', '2d-grid'), false);
  assert.equal(isLayoutCompatibleWithRepresentation('analysis', 'video-pixel'), true);
  assert.equal(isLayoutCompatibleWithRepresentation('analysis', 'video'), false);
  assert.equal(isLayoutCompatibleWithRepresentation('analysis', 'label'), false);
  assert.equal(isLayoutCompatibleWithRepresentation('analysis', 'beams'), false);
  assert.equal(defaultLayoutForRepresentation('video-pixel', 'analysis'), 'analysis');
  assert.equal(defaultLayoutForRepresentation('video', 'analysis'), '3d');
  assert.equal(defaultLayoutForRepresentation('label', 'analysis'), '3d');
  assert.equal(defaultLayoutForRepresentation('beams', 'analysis'), 'keyword');
  assert.equal(
    analysisLayoutShouldExit('analysis', defaultLayoutForRepresentation('video', 'analysis')),
    true,
  );
  assert.equal(
    analysisLayoutShouldExit('analysis', defaultLayoutForRepresentation('label', 'analysis')),
    true,
  );
  assert.equal(
    analysisLayoutShouldExit('analysis', defaultLayoutForRepresentation('beams', 'analysis')),
    true,
  );
  assert.equal(representationUsesLabelNodes('beams'), true);
  assert.equal(representationUsesLabelNodes('video'), false);
  assert.throws(
    () => coordinateKeyForRepresentation('beams', 'keyword'),
    /do not use embedding coordinates/,
  );
  assert.throws(
    () => coordinateKeyForRepresentation('video-pixel', 'analysis'),
    /Analysis layout does not use embedding coordinates/,
  );
  assert.throws(
    () => createViewState({ representation: 'video', layout: 'analysis' }),
    /only available for video-pixel/,
  );
  assert.deepEqual(
    createViewState({ representation: 'video-pixel', layout: 'analysis' }),
    { representation: 'video-pixel', layout: 'analysis' },
  );
  assert.deepEqual(layoutNodes([], 'analysis', { representation: 'video-pixel' }), []);
});

test('view settings keep explicit per-space and per-layout defaults', () => {
  assert.equal(VIEW_SETTING_RANGES.thumbnailScale.min, 0.5);
  assert.equal(VIEW_SETTING_RANGES.thumbnailScale.max, 2.5);
  assert.equal(VIEW_SETTING_RANGES.thumbnailScale.step, 0.05);
  assert.equal(VIEW_SETTING_RANGES.gridGap.min, 4);
  assert.equal(VIEW_SETTING_RANGES.scatterScale.max, 60);
  assert.equal(VIEW_SETTING_RANGES.beamsTitleSize.min, 12);
  assert.equal(VIEW_SETTING_RANGES.beamsTitleSize.max, 64);
  assert.equal(VIEW_SETTING_DEFAULTS.video['3d'].thumbnailScale, 1);
  assert.equal(VIEW_SETTING_DEFAULTS.video['2d-grid'].thumbnailScale, 0.7);
  assert.equal(VIEW_SETTING_DEFAULTS.video['2d-scatter'].thumbnailScale, 0.85);
  assert.equal(VIEW_SETTING_DEFAULTS['video-pixel']['3d'].thumbnailScale, 1);
  assert.equal(VIEW_SETTING_DEFAULTS['video-pixel']['2d-grid'].thumbnailScale, 1);
  assert.equal(VIEW_SETTING_DEFAULTS['video-pixel']['2d-grid'].gridColumns, 20);
  assert.equal(VIEW_SETTING_DEFAULTS['video-pixel']['2d-scatter'].thumbnailScale, 0.5);
  assert.equal(VIEW_SETTING_DEFAULTS['video-pixel']['2d-scatter'].scatterScale, 20);
  assert.equal(VIEW_SETTING_DEFAULTS['video-pixel'].analysis.thumbnailScale, 1);
  assert.equal(viewSettingsKey('video-pixel', 'analysis'), 'video-pixel/analysis');
  assert.equal(VIEW_SETTING_DEFAULTS.label['3d'].labelSize, 24);
  assert.equal(VIEW_SETTING_DEFAULTS.label['2d-grid'].labelSize, 32);
  assert.equal(VIEW_SETTING_DEFAULTS.label['2d-scatter'].labelSize, 24);
  assert.equal(VIEW_SETTING_DEFAULTS.label['2d-scatter'].scatterScale, 16);
  assert.equal(VIEW_SETTING_DEFAULTS.beams.keyword.labelSize, 40);
  assert.equal(VIEW_SETTING_DEFAULTS.beams.keyword.beamsTitleSize, 34);
  assert.equal(VIEW_SETTING_DEFAULTS.beams.keyword.beamsInterGridGap, 16);
  assert.equal(VIEW_SETTING_DEFAULTS.beams.keyword.beamsWithinGridGap, 4);
  assert.equal(VIEW_SETTING_DEFAULTS.beams.video.thumbnailScale, 0.5);
  assert.equal(VIEW_SETTING_DEFAULTS.beams.video.labelSize, 24);
  assert.equal(VIEW_SETTING_DEFAULTS.beams.video.beamsTitleSize, 32);
  assert.equal(VIEW_SETTING_DEFAULTS.beams.video.beamsInterGridGap, 24);
  assert.equal(VIEW_SETTING_DEFAULTS.beams.video.beamsWithinGridGap, 2);
  assert.equal(viewSettingsKey('video-pixel', '2d-scatter'), 'video-pixel/2d-scatter');
  assert.equal(viewSettingsKey('beams', 'keyword'), 'beams/keyword');
  assert.deepEqual(viewSettingsFor('video', '2d-grid'), {
    thumbnailScale: 0.7,
    gridGap: 4,
    gridColumns: 15,
    scatterScale: 45,
    beamsInterGridGap: 12,
    beamsWithinGridGap: 2,
    labelSize: 56,
    similarityThreshold: 0.8,
    similarityDim: 0.65,
  });
  assert.equal(normalizeViewSetting('thumbnailScale', 0.73), 0.75);
  assert.equal(normalizeViewSetting('thumbnailScale', 4), 2.5);
  assert.equal(normalizeViewSetting('gridColumns', 12.8), 13);
  assert.equal(normalizeViewSetting('beamsTitleSize', 70), 64);
  assert.throws(() => viewSettingsFor('video', 'keyword'), /only available for beams/);
  assert.throws(() => viewSettingsFor('beams', '3d'), /only available for beams/);
});

test('motion tokens lock layout, focus, overlay, fade, and pan durations', () => {
  assert.equal(MOTION.layoutMs, 1500);
  assert.equal(MOTION.layoutEase, 'quadraticOut');
  assert.equal(MOTION.focusMs, 720);
  assert.equal(MOTION.focusEase, 'cubicOut');
  assert.equal(MOTION.fadeMs, 360);
  assert.equal(MOTION.fadeEase, 'quadraticOut');
  assert.equal(MOTION.overlayMs, 160);
  assert.equal(MOTION.overlayEase, 'quadraticOut');
  assert.equal(MOTION.panMs, 280);
  assert.equal(MOTION.entranceStartScale, undefined);
  assert.equal(MOTION.entranceMapTimeoutMs, undefined);
  assert.equal(MOTION.entranceMs, undefined);
});

test('mesh tint uses ImagePlot RGB means and never falls back to gray', () => {
  assert.deepEqual(
    meshTintFromImageplotMeans({ IP_RMean: 0.2, IP_GMean: 0.4, IP_BMean: 0.6 }),
    { r: 0.2, g: 0.4, b: 0.6 },
  );
  assert.deepEqual(meshTintFromImageplotMeans(null), { r: 1, g: 1, b: 1 });
  assert.deepEqual(
    meshTintFromImageplotMeans({ IP_RMean: 1.4, IP_GMean: -0.2, IP_BMean: 0.5 }),
    { r: 1, g: 0, b: 0.5 },
  );
});

test('canvas pixel ratio covers retina and focus headroom without exceeding 4', () => {
  assert.equal(canvasPixelRatio(1, 2), 4);
  assert.equal(canvasPixelRatio(2, 2), 4);
  assert.equal(canvasPixelRatio(3, 2), 4);
  assert.equal(canvasPixelRatio(0, 2), 4);
});

test('legacy Pixel layout state migrates to the first-class Pixel space', () => {
  assert.deepEqual(createViewState({ layout: 'pixel' }), {
    representation: 'video-pixel',
    layout: '2d-scatter',
  });
  assert.deepEqual(createViewState({
    representation: 'label',
    layout: 'pixel',
  }), {
    representation: 'video-pixel',
    layout: '2d-scatter',
  });
  assert.throws(
    () => createViewState({ representation: 'video-pixel', layout: 'keyword' }),
    /only available for beams/,
  );
});

test('BEAMS is its own space with Keyword and Video layouts', () => {
  assert.ok(LAYOUTS.includes('keyword'));
  assert.ok(LAYOUTS.includes('video'));
  assert.deepEqual(BEAMS_CODES, ['B', 'E', 'A', 'M', 'S']);
  assert.equal(isLayoutCompatibleWithRepresentation('keyword', 'beams'), true);
  assert.equal(isLayoutCompatibleWithRepresentation('video', 'beams'), true);
  assert.equal(isLayoutCompatibleWithRepresentation('keyword', 'label'), false);
  assert.equal(isLayoutCompatibleWithRepresentation('3d', 'beams'), false);
  assert.equal(isLayoutCompatibleWithRepresentation('video', 'video'), false);
  assert.equal(defaultLayoutForRepresentation('beams', '3d'), 'keyword');
  assert.equal(defaultLayoutForRepresentation('video', 'keyword'), '3d');
  assert.equal(defaultLayoutForRepresentation('video', '3d'), '3d');
  assert.deepEqual(createViewState({ representation: 'label', layout: 'beams' }), {
    representation: 'beams',
    layout: 'keyword',
  });
  assert.deepEqual(migrateViewState({ representation: 'label', layout: 'beams' }), {
    representation: 'beams',
    layout: 'keyword',
  });
  assert.deepEqual(
    migrateStoredViewSettings({
      'label/beams': { labelSize: 28, beamsInterGridGap: 40 },
      'video/3d': { thumbnailScale: 1 },
    }),
    {
      'beams/keyword': { labelSize: 28, beamsInterGridGap: 40 },
      'video/3d': { thumbnailScale: 1 },
    },
  );
  assert.throws(
    () => createViewState({ representation: 'video', layout: 'keyword' }),
    /only available for beams/,
  );
});

test('BEAMS layout preserves taxonomy order and wraps at three labels per row', () => {
  const result = layoutBeams([
    { id: 'b1', text: '信仰', categoryCode: 'B' },
    { id: 'b2', text: '同鄉', categoryCode: 'B' },
    { id: 'b3', text: '校園', categoryCode: 'B' },
    { id: 'b4', text: '種族', categoryCode: 'B' },
    { id: 'e1', text: '甜品', categoryCode: 'E' },
  ], {
    taxonomy: {
      B: {
        nameZh: '信念和價值觀',
        nameEn: 'Belief',
        labels: ['同鄉', '種族', '信仰', '校園'],
      },
      E: {
        nameZh: '日常生活風格',
        nameEn: 'Everyday life',
        labels: ['甜品'],
      },
      A: { nameZh: '藝術和創造', nameEn: 'Arts', labels: [] },
      M: { nameZh: '記憶', nameEn: 'Memories', labels: [] },
      S: { nameZh: '主觀體驗概念', nameEn: 'Subjective', labels: [] },
    },
    columns: 3,
    horizontalSpacing: 8,
    verticalSpacing: 8,
    interGridGap: 24,
  });

  assert.deepEqual(result.items.map((item) => item.id), ['b2', 'b4', 'b1', 'b3', 'e1']);
  assert.equal(result.headers.map((header) => header.code).join(''), 'BEAMS');
  assert.deepEqual(
    result.items.filter((item) => item.categoryCode === 'B').map((item) => item.row),
    [0, 0, 0, 1],
  );
  assert.equal(result.items.length, 5);
});

test('BEAMS arranges five category grids horizontally left to right', () => {
  const taxonomy = Object.fromEntries(BEAMS_CODES.map((code) => [code, {
    nameZh: code,
    nameEn: code,
    labels: [`${code}-1`, `${code}-2`],
  }]));
  const nodes = BEAMS_CODES.flatMap((code) => ([
    { id: `${code}-1`, text: `${code}-1`, categoryCode: code },
    { id: `${code}-2`, text: `${code}-2`, categoryCode: code },
  ]));
  const result = layoutBeams(nodes, {
    taxonomy,
    columns: 3,
    horizontalSpacing: 4,
    verticalSpacing: 4,
    interGridGap: 20,
    itemSizes: Object.fromEntries(nodes.map((node) => [
      node.id,
      { width: 10, height: 10 },
    ])),
  });

  assert.equal(result.items.length, nodes.length);
  const headerXs = result.headers.map((header) => header.position.x);
  assert.deepEqual(
    headerXs,
    [...headerXs].sort((left, right) => left - right),
  );
  const categoryXs = BEAMS_CODES.map((code) => (
    result.items.find((item) => item.categoryCode === code).position.x
  ));
  assert.deepEqual(
    categoryXs,
    [...categoryXs].sort((left, right) => left - right),
  );
  assert.ok(
    result.headers.every((header, index) => (
      index === 0 || header.position.x > result.headers[index - 1].position.x
    )),
  );
});

test('BEAMS layout rejects an unknown category code', () => {
  assert.throws(
    () => layoutBeams([
      { id: 'unknown', text: 'unknown', categoryCode: 'X' },
    ], { taxonomy: {} }),
    /unsupported BEAMS category/,
  );
});

test('planViewTransition exposes BEAMS headers', () => {
  const taxonomy = Object.fromEntries(BEAMS_CODES.map((code) => [code, {
    nameZh: code,
    nameEn: code,
    labels: [],
  }]));
  const transition = planViewTransition(
    { representation: 'beams', layout: 'keyword' },
    'keyword',
    [{ id: 'b1', text: '信仰', categoryCode: 'B' }],
    { taxonomy },
  );
  assert.equal(transition.headers.length, 5);
  assert.equal(transition.positions[0].id, 'b1');
  const videoTransition = planViewTransition(
    { representation: 'beams', layout: 'video' },
    'video',
    [{ id: 'b1', text: '信仰', categoryCode: 'B' }],
    {
      taxonomy,
      stacks: {
        b1: [{ id: 'v1', videoId: 'v1', width: 6, height: 10 }],
      },
    },
  );
  assert.equal(videoTransition.headers.length, 5);
  assert.ok(videoTransition.positions.some((item) => item.id === 'b1:v1'));
});

test('BEAMS Video layout wraps matching thumbs under each keyword', () => {
  const taxonomy = {
    B: { nameZh: '信念', nameEn: 'Belief', labels: ['信仰'] },
    E: { nameZh: '日常', nameEn: 'Everyday', labels: [] },
    A: { nameZh: '藝術', nameEn: 'Arts', labels: [] },
    M: { nameZh: '記憶', nameEn: 'Memories', labels: [] },
    S: { nameZh: '主觀', nameEn: 'Subjective', labels: [] },
  };
  const result = layoutBeams(
    [{ id: 'b1', text: '信仰', categoryCode: 'B' }],
    {
      taxonomy,
      columns: 3,
      horizontalSpacing: 4,
      verticalSpacing: 4,
      itemSizes: { b1: { width: 10, height: 8 } },
      stacks: {
        b1: [
          { id: 'v1', videoId: 'v1', width: 6, height: 10 },
          { id: 'v2', videoId: 'v2', width: 6, height: 10 },
          { id: 'v3', videoId: 'v3', width: 6, height: 10 },
          { id: 'v4', videoId: 'v4', width: 6, height: 10 },
        ],
      },
    },
  );
  assert.equal(result.items[0].id, 'b1');
  assert.deepEqual(result.stackItems.map((item) => item.videoId), ['v1', 'v2', 'v3', 'v4']);
  assert.deepEqual(result.stackItems.map((item) => item.row), [0, 0, 0, 1]);
  assert.ok(result.stackItems.every((item) => item.position.y < result.items[0].position.y));
  const videoLayout = layoutNodes(
    [{ id: 'b1', text: '信仰', categoryCode: 'B' }],
    'video',
    {
      representation: 'beams',
      taxonomy,
      stacks: {
        b1: [
          { id: 'v1', videoId: 'v1', width: 6, height: 10 },
          { id: 'v2', videoId: 'v2', width: 6, height: 10 },
        ],
      },
    },
  );
  assert.ok(videoLayout.some((item) => item.id === 'b1'));
  assert.ok(videoLayout.some((item) => item.id === 'b1:v1'));
});

test('BEAMS labels and titles left-align in their column bounds', () => {
  const taxonomy = {
    B: { nameZh: '信念', nameEn: 'Belief', labels: ['同鄉', '種族', '信仰', '校園'] },
    E: { nameZh: '日常', nameEn: 'Everyday', labels: ['甜品'] },
    A: { nameZh: '藝術', nameEn: 'Arts', labels: [] },
    M: { nameZh: '記憶', nameEn: 'Memories', labels: [] },
    S: { nameZh: '主觀', nameEn: 'Subjective', labels: [] },
  };
  const nodes = [
    { id: 'b2', text: '同鄉', categoryCode: 'B' },
    { id: 'b4', text: '種族', categoryCode: 'B' },
    { id: 'b1', text: '信仰', categoryCode: 'B' },
    { id: 'b3', text: '校園', categoryCode: 'B' },
    { id: 'e1', text: '甜品', categoryCode: 'E' },
  ];
  const result = layoutBeams(nodes, {
    taxonomy,
    columns: 3,
    horizontalSpacing: 8,
    verticalSpacing: 8,
    interGridGap: 16,
    itemSizes: {
      b2: { width: 8, height: 10 },
      b4: { width: 30, height: 10 },
      b1: { width: 8, height: 10 },
      b3: { width: 12, height: 10 },
      e1: { width: 10, height: 10 },
    },
    stacks: {
      b1: [
        { id: 'v1', videoId: 'v1', width: 6, height: 10 },
        { id: 'v2', videoId: 'v2', width: 6, height: 10 },
      ],
    },
  });
  result.items.forEach((item) => {
    assert.equal(item.position.x, item.left + item.width / 2);
    assert.ok(item.position.x <= item.left + (item.cellWidth ?? item.width) / 2 + 1e-9);
  });
  const firstColumn = result.items.filter((item) => item.column === 0 && item.categoryCode === 'B');
  assert.equal(firstColumn.length, 2);
  assert.equal(firstColumn[0].left, firstColumn[1].left);
  assert.ok(firstColumn[0].position.x < firstColumn[1].position.x
    || firstColumn[1].position.x < firstColumn[0].position.x);
  result.headers.forEach((header) => {
    assert.ok(Number.isFinite(header.left));
    assert.equal(header.position.x, header.left + header.width / 2);
  });
  result.stackItems.forEach((item) => {
    assert.ok(item.position.x >= item.left - 1e-9);
  });
  assert.equal(result.headers.length, 5);
});

test('BEAMS Video pack with locked defaults keeps AABB gaps and column left edges', () => {
  const taxonomy = {
    B: { nameZh: '信念', nameEn: 'Belief', labels: ['信仰', '同鄉'] },
    E: { nameZh: '日常', nameEn: 'Everyday', labels: [] },
    A: { nameZh: '藝術', nameEn: 'Arts', labels: [] },
    M: { nameZh: '記憶', nameEn: 'Memories', labels: [] },
    S: { nameZh: '主觀', nameEn: 'Subjective', labels: [] },
  };
  const video = VIEW_SETTING_DEFAULTS.beams.video;
  assert.equal(video.thumbnailScale, 0.5);
  assert.equal(video.labelSize, 24);
  assert.equal(video.beamsTitleSize, 32);
  assert.equal(video.beamsInterGridGap, 24);
  assert.equal(video.beamsWithinGridGap, 2);
  const portrait = {
    width: 32 * video.thumbnailScale,
    height: 32 * (455 / 256) * video.thumbnailScale,
  };
  const landscape = {
    width: portrait.height * 2,
    height: portrait.width,
  };
  const options = {
    taxonomy,
    columns: 3,
    horizontalSpacing: video.beamsWithinGridGap,
    verticalSpacing: video.beamsWithinGridGap,
    interGridGap: video.beamsInterGridGap,
    headerHeight: video.beamsTitleSize * 2,
    itemSizes: {
      b1: { width: video.labelSize, height: video.labelSize },
      b2: { width: video.labelSize, height: video.labelSize },
    },
    stacks: {
      b1: [
        { id: 'wide', videoId: 'wide', ...landscape },
        { id: 'p1', videoId: 'p1', ...portrait },
        { id: 'p2', videoId: 'p2', ...portrait },
        { id: 'p3', videoId: 'p3', ...portrait },
      ],
      b2: [
        { id: 'p4', videoId: 'p4', ...portrait },
      ],
    },
  };
  const packedPortrait = layoutBeams(
    [
      { id: 'b1', text: '信仰', categoryCode: 'B' },
      { id: 'b2', text: '同鄉', categoryCode: 'B' },
    ],
    {
      ...options,
      stacks: {
        b1: options.stacks.b1.map((item) => (
          item.videoId === 'wide' ? { ...item, ...portrait } : item
        )),
        b2: options.stacks.b2,
      },
    },
  );
  const staleWide = packedPortrait.stackItems.find((item) => item.videoId === 'wide');
  const neighbor = packedPortrait.stackItems.find((item) => item.videoId === 'p1');
  const staleLeft = staleWide.position.x - landscape.width / 2;
  const staleRight = staleWide.position.x + landscape.width / 2;
  const neighborLeft = neighbor.position.x - neighbor.width / 2;
  const neighborRight = neighbor.position.x + neighbor.width / 2;
  const overlapX = staleLeft < neighborRight - 1e-6 && staleRight > neighborLeft + 1e-6;
  const overlapY = Math.abs(staleWide.position.y - neighbor.position.y)
    < (landscape.height + neighbor.height) / 2 - 1e-6;
  assert.ok(overlapX && overlapY, 'stale portrait pack must overlap after a landscape still');

  const result = layoutBeams(
    [
      { id: 'b1', text: '信仰', categoryCode: 'B' },
      { id: 'b2', text: '同鄉', categoryCode: 'B' },
    ],
    options,
  );
  const boxes = [
    ...result.headers.map((item) => ({
      id: `h:${item.code}`,
      left: item.position.x - item.width / 2,
      right: item.position.x + item.width / 2,
      bottom: item.position.y - item.height / 2,
      top: item.position.y + item.height / 2,
    })),
    ...result.items.map((item) => ({
      id: item.id,
      left: item.position.x - item.width / 2,
      right: item.position.x + item.width / 2,
      bottom: item.position.y - item.height / 2,
      top: item.position.y + item.height / 2,
    })),
    ...result.stackItems.map((item) => ({
      id: item.id,
      left: item.position.x - item.width / 2,
      right: item.position.x + item.width / 2,
      bottom: item.position.y - item.height / 2,
      top: item.position.y + item.height / 2,
    })),
  ];
  for (let i = 0; i < boxes.length; i += 1) {
    for (let j = i + 1; j < boxes.length; j += 1) {
      const a = boxes[i];
      const b = boxes[j];
      const hitX = a.left < b.right - 1e-6 && a.right > b.left + 1e-6;
      const hitY = a.bottom < b.top - 1e-6 && a.top > b.bottom + 1e-6;
      assert.ok(!(hitX && hitY), `${a.id} overlaps ${b.id}`);
    }
  }
  const firstColumn = result.items.filter((item) => item.column === 0 && item.categoryCode === 'B');
  assert.ok(firstColumn.length >= 1);
  result.items.forEach((item) => {
    assert.ok(Math.abs((item.position.x - item.width / 2) - item.left) < 1e-6);
  });
  const labelB1 = result.items.find((item) => item.id === 'b1');
  const stackColumn = result.stackItems.filter((item) => item.column === 0 && item.labelId === 'b1');
  const stackLeft = stackColumn[0].position.x - stackColumn[0].width / 2;
  stackColumn.forEach((item) => {
    assert.ok(Math.abs((item.position.x - item.width / 2) - stackLeft) < 1e-6);
  });
  assert.ok(Math.abs(stackLeft - labelB1.left) < 1e-6);
});

test('BEAMS Video keyword hover keeps the cell and dims with empty edges', () => {
  const context = beamsVideoKeywordHoverContext(
    'b1',
    ['b1:v1', 'b1:v2', 'b2:v1', null],
    0.65,
  );
  assert.deepEqual(context.nodeIds, ['b1', 'b1:v1', 'b1:v2']);
  assert.deepEqual(context.edges, []);
  assert.equal(context.dimStrength, 0.65);
  assert.deepEqual(beamsVideoKeywordHoverContext('', ['b1:v1']).nodeIds, []);
});

test('filterVisualizationNodes matches arrays and scalar compatibility fields', () => {
  assert.deepEqual(
    filterVisualizationNodes(nodes, { source: ['Human'] }).map((node) => node.id),
    ['pev0001'],
  );
  assert.deepEqual(
    filterVisualizationNodes(nodes, { category: ['S'] }).map((node) => node.id),
    ['pev0001'],
  );
  assert.deepEqual(
    filterVisualizationNodes(nodes, { label: ['雕塑'] }).map((node) => node.id),
    ['gai0001'],
  );
  assert.deepEqual(
    filterVisualizationNodes(nodes, { category: ['B'] }).map((node) => node.id),
    [],
  );
  assert.deepEqual(
    filterVisualizationNodes(nodes, { pipeline: ['recraft-kling'] }).map((node) => node.id),
    ['gai0001'],
  );
  assert.deepEqual(
    filterVisualizationNodes(nodes, { pipeline: ['Recraft → Kling'] }).map((node) => node.id),
    ['gai0001'],
  );
  assert.deepEqual(
    filterVisualizationNodes(nodes, { pipeline: ['missing'] }).map((node) => node.id),
    [],
  );
  assert.deepEqual(
    filterVisualizationNodes(nodes, { pipeline: [] }).map((node) => node.id),
    ['gai0001', 'pev0001'],
  );
});

test('layoutNodes creates centered grid positions and preserves 3D coordinates', () => {
  const grid = layoutNodes(nodes, '2d-grid', {
    horizontalSpacing: 40,
    verticalSpacing: 80,
  });
  assert.deepEqual(grid.map((item) => item.position), [
    { x: -20, y: 0, z: 0 },
    { x: 20, y: 0, z: -0.01 },
  ]);

  const threeD = layoutNodes(nodes, '3d', { scale: 2.5 });
  assert.deepEqual(threeD[0].position, { x: 2.5, y: 5, z: 7.5 });
  assert.deepEqual(threeD[1].position, { x: -5, y: 10, z: 0 });
});

test('layoutNodes requires separate 2D projection coordinates for scatter', () => {
  assert.throws(
    () => layoutNodes(nodes, '2d-scatter', { scale: 10 }),
    /requires a validated .*2d projection/i,
  );
});

test('layoutNodes prefers separately reduced 2D coordinates when available', () => {
  const projected = nodes.map((node, index) => ({
    ...node,
    coordinates2d: [index + 10, index + 20],
  }));
  assert.deepEqual(
    layoutNodes(projected, '2d-scatter', { scale: 2 }).map((item) => item.position),
    [
      { x: 20, y: 40, z: 0 },
      { x: 22, y: 42, z: -0.01 },
    ],
  );
});

test('layoutNodes separates variable-width grid items without collisions', () => {
  const grid = layoutNodes(nodes, '2d-grid', {
    horizontalSpacing: 10,
    verticalSpacing: 12,
    itemSizes: new Map([
      ['gai0001', { width: 30, height: 20 }],
      ['pev0001', { width: 50, height: 40 }],
    ]),
  });
  assert.deepEqual(grid.map((item) => item.position), [
    { x: -30, y: 0, z: 0 },
    { x: 20, y: 0, z: -0.01 },
  ]);
});

test('projection-aware grid keeps nearby projected nodes in nearby cells', () => {
  const projected = [
    { id: 'a', coordinates2d: [0, 0] },
    { id: 'b', coordinates2d: [0.1, 0.1] },
    { id: 'c', coordinates2d: [10, 10] },
    { id: 'd', coordinates2d: [10.1, 10.1] },
  ];
  const assignments = gridCellAssignments(projected, 2);
  const distance = (left, right) => (
    Math.abs(left.row - right.row) + Math.abs(left.column - right.column)
  );
  assert.equal(distance(assignments.get('a'), assignments.get('b')), 1);
  assert.equal(distance(assignments.get('c'), assignments.get('d')), 1);
  assert.deepEqual(
    layoutNodes(projected, '2d-grid', { columns: 2 }).map((item) => item.id),
    ['a', 'b', 'c', 'd'],
  );
});

test('Pixel grid ordering uses Pixel projection coordinates', () => {
  const projected = [
    {
      id: 'pixel-a',
      coordinates2d: [0, 0],
      coordinatesPixel2d: [10, 10],
    },
    {
      id: 'pixel-b',
      coordinates2d: [10, 10],
      coordinatesPixel2d: [0, 0],
    },
  ];
  const layout = layoutNodes(projected, '2d-grid', {
    representation: 'video-pixel',
    columns: 2,
    itemSizes: new Map(projected.map((node) => [
      node.id,
      { width: 10, height: 10 },
    ])),
    horizontalSpacing: 0,
    verticalSpacing: 0,
  });
  assert.deepEqual(layout.map((item) => item.position.x), [5, -5]);
});

test('Pixel 3D and 2D layouts use Pixel coordinate fields', () => {
  const pixelNodes = [
    {
      id: 'a',
      coordinates: [100, 100, 100],
      coordinatesPixel: [1, 2, 3],
      coordinates2d: [100, 100],
      coordinatesPixel2d: [4, 5],
    },
    {
      id: 'b',
      coordinates: [-100, -100, -100],
      coordinatesPixel: [-2, 0, 1],
      coordinates2d: [-100, -100],
      coordinatesPixel2d: [-3, 2],
    },
  ];
  assert.deepEqual(
    layoutNodes(pixelNodes, '3d', {
      representation: 'video-pixel',
      scale: 2,
    }).map((item) => item.position),
    [
      { x: 2, y: 4, z: 6 },
      { x: -4, y: 0, z: 2 },
    ],
  );
  assert.deepEqual(
    layoutNodes(pixelNodes, '2d-scatter', {
      representation: 'video-pixel',
      scale: 2,
    }).map((item) => item.position),
    [
      { x: 8, y: 10, z: 0 },
      { x: -6, y: 4, z: -0.01 },
    ],
  );
});

test('custom grid columns determine the number of items in each row', () => {
  const projected = Array.from({ length: 5 }, (_, index) => ({
    id: `node${index}`,
    coordinates2d: [index, 0],
  }));
  const layout = layoutNodes(projected, '2d-grid', {
    columns: 3,
    itemSizes: new Map(projected.map((node) => [
      node.id,
      { width: 10, height: 10 },
    ])),
    horizontalSpacing: 2,
    verticalSpacing: 2,
  });
  assert.deepEqual(
    layout.map((item) => item.position.y).sort((left, right) => right - left),
    [6, 6, 6, -6, -6],
  );
});

test('calculateBounds handles empty and populated point collections', () => {
  assert.equal(calculateBounds([]), null);
  assert.deepEqual(calculateBounds([
    { x: -2, y: 1, z: 4 },
    { x: 6, y: 5, z: -2 },
  ]), {
    min: { x: -2, y: 1, z: -2 },
    max: { x: 6, y: 5, z: 4 },
    center: { x: 2, y: 3, z: 1 },
    size: { x: 8, y: 4, z: 6 },
  });
});

test('robust bounds use a majority-cluster center while retaining outlier extents', () => {
  const bounds = calculateRobustBounds([
    { x: 0, y: 0, z: 0 },
    { x: 1, y: 1, z: 1 },
    { x: 2, y: 2, z: 2 },
    { x: 100, y: 100, z: 100 },
  ]);
  assert.deepEqual(bounds.center, { x: 1.5, y: 1.5, z: 1.5 });
  assert.deepEqual(bounds.max, { x: 100, y: 100, z: 100 });
  assert.equal(bounds.extent.x, 98.5);
});

test('view transition planning does not commit an invalid layout', () => {
  const current = { representation: 'video', layout: '3d' };
  assert.throws(
    () => planViewTransition(current, '2d-scatter', [
      { id: 'missing-projection', coordinates: [1, 2, 3] },
    ]),
    /requires a validated .*2d projection/i,
  );
  assert.deepEqual(current, { representation: 'video', layout: '3d' });
});

test('computeFitDistance accounts for vertical and horizontal field of view', () => {
  const bounds = calculateBounds([
    { x: -10, y: -5, z: 0 },
    { x: 10, y: 5, z: 0 },
  ]);
  const portraitDistance = computeFitDistance(bounds, Math.PI / 3, 0.5, 1.1);
  const landscapeDistance = computeFitDistance(bounds, Math.PI / 3, 2, 1.1);
  assert.ok(portraitDistance > landscapeDistance);
  assert.throws(
    () => computeFitDistance(null, Math.PI / 3, 1, 1.1),
    /bounds are required/,
  );
});

test('fitCameraLimits expands the camera range for large scatter layouts', () => {
  assert.deepEqual(fitCameraLimits(4000), {
    maxDistance: 5000,
    far: 5100,
  });
  assert.throws(
    () => fitCameraLimits(0),
    /fit distance must be positive/,
  );
});

test('layout fit extents ignore later visual scale growth', () => {
  const userData = stampLayoutFitExtents({
    fitHalfWidth: 16,
    fitHalfHeight: 28,
  });
  const layoutExtents = fitExtentsForUserData(userData);
  const corners = (extents) => ([
    { x: -40 - extents.halfWidth, y: -10 - extents.halfHeight, z: 0 },
    { x: 40 + extents.halfWidth, y: 10 + extents.halfHeight, z: 0 },
  ]);
  const fov = Math.PI / 3;
  const aspect = 16 / 9;
  const firstDistance = computeFitDistance(
    calculateBounds(corners(layoutExtents)),
    fov,
    aspect,
    1.15,
  );
  userData.fitHalfWidth = layoutExtents.halfWidth * 3;
  userData.fitHalfHeight = layoutExtents.halfHeight * 3;
  const secondExtents = fitExtentsForUserData(userData);
  assert.deepEqual(secondExtents, layoutExtents);
  const secondDistance = computeFitDistance(
    calculateBounds(corners(secondExtents)),
    fov,
    aspect,
    1.15,
  );
  assert.equal(secondDistance, firstDistance);
  const poisonedDistance = computeFitDistance(
    calculateBounds(corners({
      halfWidth: userData.fitHalfWidth,
      halfHeight: userData.fitHalfHeight,
    })),
    fov,
    aspect,
    1.15,
  );
  assert.ok(poisonedDistance > firstDistance);
  assert.throws(() => stampLayoutFitExtents({}), /layout fit extents must be positive/);
});

test('numeric zoom uses the latest fit as a 100 percent baseline', () => {
  assert.equal(MAX_ZOOM_PERCENT, 1500);
  assert.equal(minDistanceForMaxZoom(300), 20);
  assert.equal(minDistanceForMaxZoom(1500), 100);
  assert.equal(cameraDistanceForZoom(200, 100, 70, 1400), 200);
  assert.equal(cameraDistanceForZoom(200, 200, 70, 1400), 100);
  assert.equal(cameraDistanceForZoom(200, 10, 70, 1400), 1400);
  assert.equal(
    cameraDistanceForZoom(300, 1500, minDistanceForMaxZoom(300), 1400),
    20,
  );
  assert.equal(zoomPercentageForDistance(200, 100), 200);
  assert.throws(
    () => cameraDistanceForZoom(0, 100),
    /fit distance must be positive/,
  );
  assert.throws(
    () => minDistanceForMaxZoom(0),
    /fit distance must be positive/,
  );
});

test('camera pose round-trips through a pasteable line', () => {
  const pose = {
    position: { x: 12.4, y: -3.1, z: 280 },
    target: { x: 0.2, y: 1.5, z: 0 },
    zoomPercentage: 142.4,
  };
  const line = serializeCameraPose(pose);
  assert.equal(line, 'p:12.40,-3.10,280.00 t:0.20,1.50,0.00 z:142');
  assert.deepEqual(parseCameraPose(line), {
    position: { x: 12.4, y: -3.1, z: 280 },
    target: { x: 0.2, y: 1.5, z: 0 },
    zoomPercentage: 142,
  });
  assert.deepEqual(parseCameraPose(serializeCameraPose(parseCameraPose(line))), {
    position: { x: 12.4, y: -3.1, z: 280 },
    target: { x: 0.2, y: 1.5, z: 0 },
    zoomPercentage: 142,
  });
});

test('camera pose parse rejects incomplete input and accepts objects', () => {
  assert.equal(parseCameraPose(''), null);
  assert.equal(parseCameraPose('p:1,2,3'), null);
  assert.equal(parseCameraPose('zoom 120'), null);
  assert.equal(normalizeCameraPose({ position: { x: 1, y: 2, z: 3 } }), null);
  const fromObject = normalizeCameraPose({
    position: { x: '1', y: 2, z: 3 },
    target: { x: 4, y: 5, z: 6 },
  });
  assert.deepEqual(fromObject, {
    position: { x: 1, y: 2, z: 3 },
    target: { x: 4, y: 5, z: 6 },
  });
  assert.equal(serializeCameraPose({ position: { x: 1 }, target: { x: 0, y: 0, z: 0 } }), '');
  assert.equal(
    cameraPoseMatches(
      { position: { x: 1, y: 2, z: 3 }, target: { x: 0, y: 0, z: 0 } },
      { position: { x: 1.01, y: 2, z: 3 }, target: { x: 0, y: 0, z: 0 } },
      0.05,
    ),
    true,
  );
  assert.equal(
    cameraPoseMatches(
      { position: { x: 1, y: 2, z: 3 }, target: { x: 0, y: 0, z: 0 } },
      { position: { x: 2, y: 2, z: 3 }, target: { x: 0, y: 0, z: 0 } },
      0.05,
    ),
    false,
  );
});

test('pan steppers move along the camera screen basis', () => {
  const right = { x: 1, y: 0, z: 0 };
  const up = { x: 0, y: 1, z: 0 };
  assert.deepEqual(panDeltaForDirection('right', 12, right, up), {
    x: 12,
    y: 0,
    z: 0,
  });
  assert.deepEqual(panDeltaForDirection('down', 5, right, up), {
    x: 0,
    y: -5,
    z: 0,
  });
});

test('getControlPolicy disables orbit rotation in both 2D layouts', () => {
  assert.deepEqual(getControlPolicy('3d', true), {
    showOrbit: true,
    showFit: true,
    enableRotate: true,
    enablePan: true,
    enableZoom: true,
    screenSpacePanning: false,
    primaryMouseAction: 'rotate',
    autoRotate: true,
  });
  assert.deepEqual(getControlPolicy('2d-grid', true), {
    showOrbit: false,
    showFit: true,
    enableRotate: false,
    enablePan: true,
    enableZoom: true,
    screenSpacePanning: true,
    primaryMouseAction: 'pan',
    autoRotate: false,
  });
  assert.deepEqual(getControlPolicy('2d-scatter', false), {
    showOrbit: false,
    showFit: true,
    enableRotate: false,
    enablePan: true,
    enableZoom: true,
    screenSpacePanning: true,
    primaryMouseAction: 'pan',
    autoRotate: false,
  });
  assert.deepEqual(getControlPolicy('keyword', true), {
    showOrbit: false,
    showFit: true,
    enableRotate: false,
    enablePan: true,
    enableZoom: true,
    screenSpacePanning: true,
    primaryMouseAction: 'pan',
    autoRotate: false,
  });
  assert.deepEqual(getControlPolicy('video', true), getControlPolicy('keyword', true));
  assert.deepEqual(getControlPolicy('analysis', true), {
    showOrbit: false,
    showFit: false,
    enableRotate: false,
    enablePan: false,
    enableZoom: false,
    screenSpacePanning: true,
    primaryMouseAction: 'pan',
    autoRotate: false,
  });
  assert.deepEqual(getControlPolicy('3d', true, { focusLocked: true }), {
    showOrbit: false,
    showFit: false,
    enableRotate: false,
    enablePan: false,
    enableZoom: false,
    screenSpacePanning: false,
    primaryMouseAction: 'rotate',
    autoRotate: false,
  });
});

test('focus column anchors the hero and ranks four neighbors vertically', () => {
  const layout = layoutFocusColumn(
    { x: 0, y: 0, z: 4 },
    ['near', 'mid', 'far', 'last'],
    new Map([
      ['near', 0.9],
      ['mid', 0.8],
      ['far', 0.7],
      ['last', 0.6],
    ]),
    {
      focusHalfWidth: 40,
      focusHalfHeight: 60,
      relatedHalfWidth: 12,
      relatedHalfHeight: 16,
      columnGap: 20,
      rowGap: 8,
      distanceSpan: 30,
    },
  );
  assert.ok(layout.focusPosition.x < layout.neighbors[0].position.x);
  assert.equal(layout.focusPosition.x, 0);
  assert.ok(layout.bounds.center.x > layout.focusPosition.x);
  assert.deepEqual(layout.neighbors.map((item) => item.id), [
    'near',
    'mid',
    'far',
    'last',
  ]);
  assert.ok(layout.neighbors[0].position.y > layout.neighbors[1].position.y);
  assert.ok(layout.neighbors[0].position.x < layout.neighbors[1].position.x);
  assert.equal(layout.neighbors[0].similarity, 0.9);
  assert.ok(Math.abs(layout.neighbors[0].distance - 0.1) < 1e-9);
  assert.ok(Math.abs(layout.neighbors[3].distance - 0.4) < 1e-9);
  const solo = layoutFocusColumn({ x: 10, y: 4, z: 0 }, [], new Map());
  assert.equal(solo.focusPosition.x, 10);
  assert.equal(solo.focusPosition.y, 4);
});

test('focus scale policy can size the hero and related tiles independently', () => {
  assert.deepEqual(focusScalePolicy(3.2, 1.1), {
    center: 3.2,
    related: 1.1,
  });
  assert.deepEqual(focusScalePolicy(2.5), {
    center: 2.5,
    related: 2.5,
  });
});

test('focus presentation uses 60% hero and 20% related viewport heights', () => {
  const viewport = {
    distance: 200,
    verticalFovRadians: Math.PI / 3,
    viewportHeight: 720,
    neighborCount: 3,
    baseHalfHeight: 16,
  };
  const visibleHeight = 2 * 200 * Math.tan((Math.PI / 3) / 2);
  const video = focusPresentationForViewport(viewport);
  const pixel = focusPresentationForViewport(viewport);
  assert.equal(video.centerScale, pixel.centerScale);
  assert.equal(video.relatedScale, pixel.relatedScale);
  assert.equal(FOCUS_PRESENTATION_SCREEN.centerViewportFraction, 0.6);
  assert.equal(FOCUS_PRESENTATION_SCREEN.relatedViewportFraction, 0.2);
  assert.ok(Math.abs(video.centerScale * 32 - visibleHeight * 0.6) < 1e-6);
  assert.ok(Math.abs(video.relatedScale * 32 - visibleHeight * 0.2) < 1e-6);
  assert.ok(video.centerScale > video.relatedScale);
  assert.equal(video.columnGap, pixel.columnGap);
  assert.ok(video.columnGap > 0);
  assert.ok(video.rowGap > 0);
  const far = focusPresentationForViewport({ ...viewport, distance: 240 });
  const near = focusPresentationForViewport({ ...viewport, distance: 120 });
  assert.ok(Math.abs(far.columnGap / near.columnGap - 2) < 1e-6);
  assert.ok(Math.abs(far.centerScale / near.centerScale - 2) < 1e-6);
  assert.ok(Math.abs(far.columnGap / far.centerScale - near.columnGap / near.centerScale) < 1e-6);
  const solo = focusPresentationForViewport({ ...viewport, neighborCount: 0 });
  assert.equal(solo.centerScale, video.centerScale);
  assert.equal(FOCUS_PRESENTATION_SCREEN.columnGapPx, 24);
});

test('focus 60/20 screen fractions hold at 80% and 1500% zoom', () => {
  const viewportHeight = 720;
  const verticalFovRadians = Math.PI / 3;
  const fitDistance = 400;
  const baseHalfHeight = 16;
  const settled = baseHalfHeight * 2;
  const maxDistance = Math.max(1400, fitDistance * 1.25);
  const fractions = [80, 1500].map((zoomPercent) => {
    const distance = cameraDistanceForZoom(
      fitDistance,
      zoomPercent,
      minDistanceForMaxZoom(fitDistance),
      maxDistance,
    );
    const visibleHeight = 2 * distance * Math.tan(verticalFovRadians / 2);
    const presentation = focusPresentationForViewport({
      distance,
      verticalFovRadians,
      viewportHeight,
      neighborCount: 3,
      baseHalfHeight,
    });
    return {
      zoomPercent,
      centerFraction: (settled * presentation.centerScale) / visibleHeight,
      relatedFraction: (settled * presentation.relatedScale) / visibleHeight,
    };
  });
  fractions.forEach((row) => {
    assert.ok(
      Math.abs(row.centerFraction - FOCUS_PRESENTATION_SCREEN.centerViewportFraction) < 1e-6,
      `hero at ${row.zoomPercent}% was ${row.centerFraction}`,
    );
    assert.ok(
      Math.abs(row.relatedFraction - FOCUS_PRESENTATION_SCREEN.relatedViewportFraction) < 1e-6,
      `related at ${row.zoomPercent}% was ${row.relatedFraction}`,
    );
  });
  assert.ok(
    Math.abs(fractions[0].centerFraction - fractions[1].centerFraction) < 1e-6,
  );
  assert.ok(
    Math.abs(fractions[0].relatedFraction - fractions[1].relatedFraction) < 1e-6,
  );
});

test('focus related header copy is CLOSEST VIDEO or CLOSEST LABEL', () => {
  assert.equal(focusRelatedHeaderCopy('video', '3d'), 'CLOSEST VIDEO');
  assert.equal(focusRelatedHeaderCopy('video-pixel', '2d-grid'), 'CLOSEST VIDEO');
  assert.equal(focusRelatedHeaderCopy('beams', 'video'), 'CLOSEST VIDEO');
  assert.equal(focusRelatedHeaderCopy('label', '3d'), 'CLOSEST LABEL');
  assert.equal(focusRelatedHeaderCopy('beams', 'keyword'), 'CLOSEST LABEL');
});

test('focus badges sit to the right of related thumbs', () => {
  const position = focusBadgePosition({ x: 10, y: 4, z: 1 }, 8, 3, 2);
  assert.equal(position.x, 23);
  assert.equal(position.y, 4);
  assert.ok(position.x > 10 + 8);
});

test('unit scale preserves image aspect against the video plane', () => {
  const square = unitScaleForImageAspect(1, 256 / 455);
  assert.ok(Math.abs(square.x - 455 / 256) < 1e-9);
  assert.equal(square.y, 1);
  const portrait = unitScaleForImageAspect(256 / 455, 256 / 455);
  assert.ok(Math.abs(portrait.x - 1) < 1e-9);
});

test('screen-relative world height is monotonic and viewport-calibrated', () => {
  const oneHundredPixels = worldHeightForScreenPixels(100, 200, Math.PI / 3, 1000);
  assert.ok(oneHundredPixels > 0);
  assert.ok(
    worldHeightForScreenPixels(200, 200, Math.PI / 3, 1000) > oneHundredPixels,
  );
  assert.ok(
    worldHeightForScreenPixels(100, 400, Math.PI / 3, 1000) > oneHundredPixels,
  );
  assert.equal(worldHeightForScreenPixels(100, 0, Math.PI / 3, 1000), 0);
});

test('similarity distance is monotonic and bounded by cosine similarity', () => {
  assert.equal(similarityDistance(1), 0);
  assert.ok(Math.abs(similarityDistance(0.8) - 0.2) < 1e-9);
  assert.equal(similarityDistance(-1), 2);
  assert.equal(similarityDistance(4), 0);
  assert.equal(similarityDistance(-4), 2);
});
