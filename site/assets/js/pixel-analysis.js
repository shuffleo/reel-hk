/**
 * Pixel Information → Analysis layout.
 * Charts are Observable Plot 0.6 (pinned ESM). HTML cards own title + caption.
 */
export const PLOT_VERSION = '0.6.17';
export const PLOT_ESM = `https://cdn.jsdelivr.net/npm/@observablehq/plot@${PLOT_VERSION}/+esm`;

const SOURCE_RANGE = Object.freeze(['#3d7eff', '#f5d547']);
const SOURCE_DOMAIN = Object.freeze(['AI', 'Human']);
/** White tip box, dark gray text. Do not change plot `style.color` (axes stay light). */
export const ANALYSIS_TIP = Object.freeze({
  fill: '#ffffff',
  stroke: '#333333',
});
export const ANALYSIS_LOCALE_STORAGE_KEY = 'ui.analysisLocale';

export function normalizeAnalysisLocale(value) {
  return value === 'zh' ? 'zh' : 'en';
}

export function readAnalysisLocale(storage = globalThis.localStorage) {
  try {
    return normalizeAnalysisLocale(storage?.getItem(ANALYSIS_LOCALE_STORAGE_KEY));
  } catch {
    return 'en';
  }
}

export function writeAnalysisLocale(locale, storage = globalThis.localStorage) {
  try {
    storage?.setItem(
      ANALYSIS_LOCALE_STORAGE_KEY,
      normalizeAnalysisLocale(locale),
    );
  } catch {
    // Ignore quota / private-mode failures, same as other UI prefs.
  }
}

export function cardCopy(card, locale = 'en') {
  const zh = normalizeAnalysisLocale(locale) === 'zh';
  return {
    title: `${card.order}. ${zh ? card.titleZh : card.title}`,
    caption: zh
      ? `${card.findingZh} ${card.meaningZh}`
      : `${card.finding} ${card.meaning}`,
  };
}

let plotModule = null;
let resizeObserver = null;
let resizeTimer = 0;

export function validatePixelAnalysisArtifact(artifact) {
  if (
    artifact?.schemaVersion !== 1
    || artifact.analysisVersion !== 'pixel-analysis-v1'
    || artifact.nAI !== 140
    || artifact.nHuman !== 60
    || !Array.isArray(artifact.cards)
    || artifact.cards.length !== 12
    || !Array.isArray(artifact.points)
  ) {
    throw new Error('Pixel analysis artifact metadata is invalid');
  }
  artifact.cards.forEach((card, index) => {
    if (
      !card
      || card.order !== index + 1
      || typeof card.id !== 'string'
      || typeof card.title !== 'string'
      || typeof card.finding !== 'string'
      || typeof card.meaning !== 'string'
      || typeof card.titleZh !== 'string'
      || typeof card.findingZh !== 'string'
      || typeof card.meaningZh !== 'string'
      || card.titleZh.length === 0
      || card.findingZh.length === 0
      || card.meaningZh.length === 0
    ) {
      throw new Error(`Pixel analysis card ${index + 1} is invalid`);
    }
  });
  return artifact;
}

function plotDefaults(width) {
  const chartWidth = Math.max(260, Math.min(520, Math.floor(width)));
  return {
    width: chartWidth,
    height: 220,
    marginTop: 16,
    marginRight: 16,
    marginBottom: 36,
    marginLeft: 48,
    style: {
      background: 'transparent',
      color: 'var(--ui-fg)',
      fontSize: '11px',
      overflow: 'visible',
    },
    color: {
      domain: [...SOURCE_DOMAIN],
      range: [...SOURCE_RANGE],
    },
  };
}

function sourceDots(Plot, points, y, width) {
  return Plot.plot({
    ...plotDefaults(width),
    x: { label: null },
    y: { label: y, grid: true },
    marks: [
      Plot.dot(points, {
        x: 'source',
        y,
        fill: 'source',
        fillOpacity: 0.72,
        r: 4,
        tip: ANALYSIS_TIP,
        title: (d) => `${d.id}\n${d.source}\n${y}: ${d[y]}`,
      }),
    ],
  });
}

function buildChart(Plot, card, points, width) {
  const defaults = plotDefaults(width);
  if (card.chart === 'source-counts') {
    const rows = SOURCE_DOMAIN.map((source) => ({
      source,
      count: card.sourceCounts[source],
    }));
    return Plot.plot({
      ...defaults,
      x: { label: null },
      y: { label: 'clips', grid: true },
      marks: [
        Plot.barY(rows, {
          x: 'source',
          y: 'count',
          fill: 'source',
          tip: ANALYSIS_TIP,
        }),
        Plot.text(rows, {
          x: 'source',
          y: 'count',
          text: 'count',
          dy: -8,
          fill: 'var(--ui-fg)',
        }),
      ],
    });
  }
  if (card.chart === 'source-dots') {
    return sourceDots(Plot, points, card.y, width);
  }
  if (card.chart === 'edge-scatter') {
    return Plot.plot({
      ...defaults,
      x: { label: 'IP_PctHor' },
      y: { label: 'IP_PctVer', grid: true },
      marks: [
        Plot.dot(points, {
          x: 'IP_PctHor',
          y: 'IP_PctVer',
          fill: 'source',
          fillOpacity: 0.75,
          r: 4,
          tip: ANALYSIS_TIP,
          title: (d) => `${d.id}\n${d.source}`,
        }),
      ],
    });
  }
  if (card.chart === 'margin-bars') {
    return Plot.plot({
      ...defaults,
      x: { label: 'CLIP within−across cosine' },
      y: { label: null },
      color: undefined,
      marks: [
        Plot.barX(card.bars, {
          x: 'margin',
          y: 'label',
          fill: 'var(--ui-accent)',
          tip: ANALYSIS_TIP,
        }),
      ],
    });
  }
  if (card.chart === 'purity-bars') {
    const rows = Object.entries(card.knnPurityAt10).map(([source, purity]) => ({
      source,
      purity,
    }));
    return Plot.plot({
      ...defaults,
      color: {
        domain: ['AI', 'Human', 'all'],
        range: ['#3d7eff', '#f5d547', '#9da3ad'],
      },
      x: { label: null },
      y: { label: 'kNN source purity (k=10)', domain: [0, 1], grid: true },
      marks: [
        Plot.barY(rows, {
          x: 'source',
          y: 'purity',
          fill: 'source',
          tip: ANALYSIS_TIP,
        }),
      ],
    });
  }
  if (card.chart === 'keyword-cosine') {
    const rows = card.keywords
      .filter((row) => Number.isFinite(row.meanCosine))
      .sort((left, right) => left.meanCosine - right.meanCosine);
    return Plot.plot({
      ...defaults,
      height: 280,
      marginBottom: 72,
      x: { label: null, tickRotate: -60 },
      y: { label: 'AI–Human CLIP cosine', domain: [0.4, 0.85], grid: true },
      color: undefined,
      marks: [
        Plot.barY(rows, {
          x: 'label',
          y: 'meanCosine',
          fill: 'var(--ui-accent)',
          tip: ANALYSIS_TIP,
          title: (d) => `${d.label}\n${d.meanCosine} (n_H=${d.nHuman})`,
        }),
      ],
    });
  }
  if (card.chart === 'overlap-bars') {
    const rows = Object.values(card.knnOverlap).flatMap((row) => ([
      { label: `k=${row.k} overlap`, value: row.meanOverlap },
      { label: `k=${row.k} chance`, value: row.chance },
    ]));
    return Plot.plot({
      ...defaults,
      color: undefined,
      x: { label: null },
      y: { label: 'kNN overlap', domain: [0, 0.2], grid: true },
      marks: [
        Plot.barY(rows, {
          x: 'label',
          y: 'value',
          fill: 'var(--ui-accent)',
          tip: ANALYSIS_TIP,
        }),
      ],
    });
  }
  if (card.chart === 'extra-neighbors') {
    return Plot.plot({
      ...defaults,
      x: { label: 'BGE cosine to nearest official' },
      y: { label: null },
      color: undefined,
      marks: [
        Plot.dot(card.crossBoxSample, {
          x: 'cosine',
          y: 'label',
          fill: 'var(--ui-accent)',
          r: 5,
          tip: ANALYSIS_TIP,
          title: (d) => `${d.label} → ${d.nearestOfficial} (${d.category}→${d.nearestCategory})`,
        }),
      ],
    });
  }
  if (card.chart === 'duration-dots') {
    return Plot.plot({
      ...defaults,
      x: { label: null },
      y: { label: 'duration (s)', grid: true },
      marks: [
        Plot.dot(points, {
          x: 'source',
          y: 'durationSeconds',
          fill: 'source',
          fillOpacity: 0.72,
          r: 4,
          tip: ANALYSIS_TIP,
          title: (d) => `${d.id}\n${d.durationSeconds}s`,
        }),
      ],
    });
  }
  if (card.chart === 'source-cosine') {
    const rows = Object.entries(card.sourceMean).map(([pair, cosine]) => ({
      pair,
      cosine,
    }));
    return Plot.plot({
      ...defaults,
      color: undefined,
      x: { label: null },
      y: { label: 'mean CLIP cosine', domain: [0.5, 0.7], grid: true },
      marks: [
        Plot.barY(rows, {
          x: 'pair',
          y: 'cosine',
          fill: 'var(--ui-accent)',
          tip: ANALYSIS_TIP,
        }),
      ],
    });
  }
  if (card.chart === 'three-space-summary') {
    const rows = [
      { label: 'CLIP kNN purity', value: card.summary.clipKnnPurityAt10 },
      { label: 'Pixel∩CLIP k=10', value: card.summary.pixelClipOverlapAt10 },
      { label: 'CLIP keyword margin', value: card.summary.clipKeywordMargin },
      { label: 'CLIP BEAMS margin', value: card.summary.clipBeamsMargin },
      { label: 'BGE BEAMS margin', value: card.summary.bgeBeamsMargin },
    ];
    return Plot.plot({
      ...defaults,
      color: undefined,
      x: { label: null },
      y: { label: null },
      marks: [
        Plot.barX(rows, {
          x: 'value',
          y: 'label',
          fill: 'var(--ui-accent)',
          tip: ANALYSIS_TIP,
        }),
      ],
    });
  }
  return Plot.plot({
    ...defaults,
    marks: [Plot.frame()],
  });
}

function cardNote(card) {
  if (card.id === 'closed-deck' && Array.isArray(card.unusedOfficialKeywords)) {
    return `Unused official keywords: ${card.unusedOfficialKeywords.join('、')}`;
  }
  if (card.kruskalRejects) {
    return `Kruskal–Wallis BH rejects: ${card.kruskalRejects} curated Pixel features.`;
  }
  if (card.id === 'extra-vocabulary') {
    return `${card.nExtra} extra labels; ${card.nExtraCrossCategoryNearest} have a nearest official word in another BEAMS box.`;
  }
  return '';
}

export async function loadPlotModule() {
  if (plotModule) return plotModule;
  plotModule = await import(PLOT_ESM);
  return plotModule;
}

function drawCards(Plot, panel, artifact) {
  const points = artifact.points;
  panel.querySelectorAll('.analysis-chart').forEach((slot) => {
    const cardId = slot.getAttribute('data-card');
    const card = artifact.cards.find((item) => item.id === cardId);
    if (!card) return;
    const width = slot.clientWidth || 320;
    if (slot.dataset.drawnWidth === String(width) && slot.childElementCount > 0) {
      return;
    }
    const node = buildChart(Plot, card, points, width);
    slot.dataset.drawnWidth = String(width);
    slot.replaceChildren(node);
  });
}

function applyAnalysisCopy(panel, artifact, locale) {
  const resolved = normalizeAnalysisLocale(locale);
  panel.querySelectorAll('.analysis-card').forEach((article) => {
    const card = artifact.cards.find((item) => item.id === article.dataset.card);
    if (!card) return;
    const copy = cardCopy(card, resolved);
    const title = article.querySelector('h2');
    const caption = article.querySelector('.analysis-caption');
    if (title) title.textContent = copy.title;
    if (caption) caption.textContent = copy.caption;
  });
  const en = panel.querySelector('#analysis-locale-en');
  const zh = panel.querySelector('#analysis-locale-zh');
  if (en) en.checked = resolved === 'en';
  if (zh) zh.checked = resolved === 'zh';
}

function createLocaleCluster(artifact, panel) {
  const cluster = document.createElement('div');
  cluster.className = 'control-cluster';
  cluster.id = 'analysis-locale-cluster';
  const toggle = document.createElement('div');
  toggle.className = 'representation-toggle';
  const enInput = document.createElement('input');
  enInput.type = 'radio';
  enInput.id = 'analysis-locale-en';
  enInput.name = 'analysis-locale';
  enInput.value = 'en';
  const enLabel = document.createElement('label');
  enLabel.htmlFor = 'analysis-locale-en';
  enLabel.textContent = 'EN';
  const zhInput = document.createElement('input');
  zhInput.type = 'radio';
  zhInput.id = 'analysis-locale-zh';
  zhInput.name = 'analysis-locale';
  zhInput.value = 'zh';
  const zhLabel = document.createElement('label');
  zhLabel.htmlFor = 'analysis-locale-zh';
  zhLabel.textContent = 'CN';
  const onChange = (event) => {
    const locale = normalizeAnalysisLocale(event.target.value);
    writeAnalysisLocale(locale);
    applyAnalysisCopy(panel, artifact, locale);
  };
  enInput.addEventListener('change', onChange);
  zhInput.addEventListener('change', onChange);
  toggle.append(enInput, enLabel, zhInput, zhLabel);
  cluster.append(toggle);
  return cluster;
}

export async function renderPixelAnalysis(panel, artifact) {
  if (!panel) return;
  const valid = validatePixelAnalysisArtifact(artifact);
  const locale = readAnalysisLocale();
  panel.replaceChildren();
  panel.append(createLocaleCluster(valid, panel));
  const grid = document.createElement('div');
  grid.className = 'analysis-grid';
  valid.cards.forEach((card) => {
    const article = document.createElement('article');
    article.className = 'analysis-card';
    article.dataset.card = card.id;
    if (card.id === 'three-spaces' || card.id === 'same-word') {
      article.dataset.span = '2';
    }
    const copy = cardCopy(card, locale);
    const title = document.createElement('h2');
    title.textContent = copy.title;
    const caption = document.createElement('p');
    caption.className = 'analysis-caption';
    caption.textContent = copy.caption;
    const noteText = cardNote(card);
    const chart = document.createElement('div');
    chart.className = 'analysis-chart';
    chart.dataset.card = card.id;
    article.append(title, caption);
    if (noteText) {
      const note = document.createElement('p');
      note.className = 'analysis-note';
      note.textContent = noteText;
      article.append(note);
    }
    article.append(chart);
    grid.append(article);
  });
  panel.append(grid);
  applyAnalysisCopy(panel, valid, locale);

  const Plot = await loadPlotModule();
  drawCards(Plot, panel, valid);

  resizeObserver?.disconnect();
  resizeObserver = new ResizeObserver(() => {
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(() => {
      drawCards(Plot, panel, valid);
    }, 80);
  });
  resizeObserver.observe(panel);
}

export function unmountPixelAnalysis(panel) {
  resizeObserver?.disconnect();
  resizeObserver = null;
  clearTimeout(resizeTimer);
  if (panel) panel.replaceChildren();
}
