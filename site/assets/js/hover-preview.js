/**
 * Pure helpers for seamless hover video preview and metadata HUD copy.
 * Keeps first-frame / cancel-token rules out of main.js.
 */

export const VIDEO_READY_STATES = Object.freeze({
  HAVE_NOTHING: 0,
  HAVE_METADATA: 1,
  HAVE_CURRENT_DATA: 2,
  HAVE_FUTURE_DATA: 3,
  HAVE_ENOUGH_DATA: 4,
});

/** First decoded frame is available once readyState >= HAVE_CURRENT_DATA. */
export const MIN_VIDEO_READY_STATE_FOR_TEXTURE = VIDEO_READY_STATES.HAVE_CURRENT_DATA;

export function createPreviewSession(initialRequestId = 0) {
  let activeRequestId = Number.isFinite(initialRequestId) ? initialRequestId : 0;
  return {
    currentId() {
      return activeRequestId;
    },
    nextId() {
      activeRequestId += 1;
      return activeRequestId;
    },
    invalidate() {
      activeRequestId += 1;
      return activeRequestId;
    },
  };
}

export function shouldAttachVideoTexture({
  requestId,
  activeRequestId,
  readyState,
  kind,
}) {
  if (kind !== 'video') return false;
  if (requestId !== activeRequestId) return false;
  return Number(readyState) >= MIN_VIDEO_READY_STATE_FOR_TEXTURE;
}

export function shouldRestoreThumbnail({ leaving, attached }) {
  return Boolean(leaving && attached);
}

/**
 * Ignore media errors from a reset (`removeAttribute('src'); load()`) that
 * fire after a new preview has already bound handlers on a reused element.
 */
export function shouldHandlePreviewMediaError({
  requestId,
  activeRequestId,
  src,
} = {}) {
  return requestId === activeRequestId && Boolean(src);
}

/**
 * Playing WebM uses its pixel aspect. Stills size the rest state; locking
 * the still silhouette stretches any clip whose DAR does not match the JPEG.
 */
export function shouldApplyHoverSourceAspect({ videoWidth, videoHeight } = {}) {
  return Number.isFinite(videoWidth)
    && videoWidth > 0
    && Number.isFinite(videoHeight)
    && videoHeight > 0;
}

export function shouldAttachHtmlVideoPreview({
  requestId,
  activeRequestId,
  videoPath,
}) {
  return Boolean(
    videoPath
    && requestId === activeRequestId,
  );
}

export function formatDurationSeconds(seconds) {
  if (!Number.isFinite(seconds) || seconds < 0) return null;
  const total = Math.round(seconds);
  const minutes = Math.floor(total / 60);
  const remainder = total % 60;
  return `${minutes}:${String(remainder).padStart(2, '0')}`;
}

function formatPixelFeature(value, suffix = '') {
  return `${Number(value).toFixed(3)}${suffix}`;
}

export function formatHoverDetail(node) {
  if (!node || typeof node !== 'object') {
    return null;
  }
  if (node.kind === 'label') {
    const matching = Array.isArray(node.matchingVideos)
      ? node.matchingVideos
      : [];
    const matchingVideos = matching
      .filter((video) => video && typeof video === 'object')
      .map((video) => {
        const result = {
          id: video.id ?? '',
          title: video.title ?? video.id ?? '',
          thumbnailPath: video.thumbnailPath ?? video.thumbnail ?? '',
        };
        if (video.videoPath) result.videoPath = video.videoPath;
        return result;
      });
    return {
      kind: 'label',
      id: node.id ?? '',
      space: node.space ?? 'label',
      title: node.text ?? '',
      lines: [
        node.id ? `ID: ${node.id}` : null,
        node.category ? `Category: ${node.category}` : null,
        Number.isFinite(node.matchingVideoCount)
          ? `Matching videos: ${node.matchingVideoCount}`
          : null,
      ].filter(Boolean),
      matchingVideos,
    };
  }

  if (node.kind === 'video') {
    const categories = node.categories ?? (node.category ? [node.category] : []);
    const labels = node.labels ?? (node.label ? [node.label] : []);
    const duration = formatDurationSeconds(node.durationSeconds);
    const pixelFeatures = node.space === 'video-pixel' && node.pixelFeatures
      ? [
        Number.isFinite(node.pixelFeatures.IP_BrtMed)
          ? `Brightness median: ${formatPixelFeature(node.pixelFeatures.IP_BrtMed)}`
          : null,
        Number.isFinite(node.pixelFeatures.IP_SatMed)
          ? `Saturation median: ${formatPixelFeature(node.pixelFeatures.IP_SatMed)}`
          : null,
        Number.isFinite(node.pixelFeatures.IP_HueMean)
          ? `Mean hue: ${formatPixelFeature(node.pixelFeatures.IP_HueMean, '°')}`
          : null,
        Number.isFinite(node.pixelFeatures.IP_EdgeDen)
          ? `Edge density: ${formatPixelFeature(node.pixelFeatures.IP_EdgeDen)}`
          : null,
        Number.isFinite(node.pixelFeatures.IP_LocCon)
          ? `Local contrast: ${formatPixelFeature(node.pixelFeatures.IP_LocCon)}`
          : null,
      ].filter(Boolean)
      : [];
    return {
      kind: 'video',
      id: node.id ?? '',
      space: node.space ?? 'video',
      title: labels.length
        ? `最油麻地的 ${labels.join(', ')}`
        : (node.title ?? ''),
      lines: [
        node.id ? `ID: ${node.id}` : null,
        categories.length ? `Category: ${categories.join(', ')}` : null,
        node.source ? `Source: ${node.source}` : null,
        node.pipelineLabel ? `Pipeline: ${node.pipelineLabel}` : null,
        duration ? `Duration: ${duration}` : null,
        ...pixelFeatures,
      ].filter(Boolean),
    };
  }

  return null;
}
