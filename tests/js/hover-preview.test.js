import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  MIN_VIDEO_READY_STATE_FOR_TEXTURE,
  VIDEO_READY_STATES,
  createPreviewSession,
  formatDurationSeconds,
  formatHoverDetail,
  shouldApplyHoverSourceAspect,
  shouldAttachHtmlVideoPreview,
  shouldAttachVideoTexture,
  shouldHandlePreviewMediaError,
  shouldRestoreThumbnail,
} from '../../site/assets/js/hover-preview.js';
test('video texture attaches only for the active request after first frame', () => {
  assert.equal(MIN_VIDEO_READY_STATE_FOR_TEXTURE, VIDEO_READY_STATES.HAVE_CURRENT_DATA);
  assert.equal(shouldAttachVideoTexture({
    requestId: 2,
    activeRequestId: 2,
    readyState: VIDEO_READY_STATES.HAVE_CURRENT_DATA,
    kind: 'video',
  }), true);
  assert.equal(shouldAttachVideoTexture({
    requestId: 2,
    activeRequestId: 3,
    readyState: VIDEO_READY_STATES.HAVE_ENOUGH_DATA,
    kind: 'video',
  }), false);
  assert.equal(shouldAttachVideoTexture({
    requestId: 2,
    activeRequestId: 2,
    readyState: VIDEO_READY_STATES.HAVE_METADATA,
    kind: 'video',
  }), false);
  assert.equal(shouldAttachVideoTexture({
    requestId: 2,
    activeRequestId: 2,
    readyState: VIDEO_READY_STATES.HAVE_ENOUGH_DATA,
    kind: 'label',
  }), false);
});

test('thumbnail restore only happens when leaving an attached preview', () => {
  assert.equal(shouldRestoreThumbnail({ leaving: true, attached: true }), true);
  assert.equal(shouldRestoreThumbnail({ leaving: true, attached: false }), false);
  assert.equal(shouldRestoreThumbnail({ leaving: false, attached: true }), false);
});

test('stale empty-src load errors do not cancel the next hover preview', () => {
  assert.equal(shouldHandlePreviewMediaError({
    requestId: 4,
    activeRequestId: 4,
    src: 'https://example.test/clip.webm',
  }), true);
  assert.equal(shouldHandlePreviewMediaError({
    requestId: 4,
    activeRequestId: 4,
    src: '',
  }), false);
  assert.equal(shouldHandlePreviewMediaError({
    requestId: 3,
    activeRequestId: 4,
    src: 'https://example.test/clip.webm',
  }), false);
});

test('hover applies WebM pixel aspect even when a still texture exists', () => {
  assert.equal(shouldApplyHoverSourceAspect({
    videoWidth: 480,
    videoHeight: 640,
  }), true);
  assert.equal(shouldApplyHoverSourceAspect({
    hasThumbnailTexture: true,
    videoWidth: 480,
    videoHeight: 640,
  }), true);
  assert.equal(shouldApplyHoverSourceAspect({ videoWidth: 0, videoHeight: 640 }), false);
  assert.equal(shouldApplyHoverSourceAspect({}), false);
});

test('HTML HUD previews attach only for the current video request', () => {
  assert.equal(shouldAttachHtmlVideoPreview({
    requestId: 2,
    activeRequestId: 2,
    videoPath: 'https://example.test/video.webm',
  }), true);
  assert.equal(shouldAttachHtmlVideoPreview({
    requestId: 2,
    activeRequestId: 3,
    videoPath: 'https://example.test/video.webm',
  }), false);
  assert.equal(shouldAttachHtmlVideoPreview({
    requestId: 2,
    activeRequestId: 2,
    videoPath: '',
  }), false);
});

test('preview session generation invalidates stale hover loads', () => {
  const session = createPreviewSession(0);
  assert.equal(session.currentId(), 0);
  assert.equal(session.nextId(), 1);
  assert.equal(session.nextId(), 2);
  assert.equal(session.invalidate(), 3);
  assert.equal(session.currentId(), 3);
});

test('hover detail formatting covers video and label metadata', () => {
  assert.equal(formatHoverDetail(null), null);
  assert.deepEqual(formatHoverDetail({
    kind: 'video',
    id: 'gai0001',
    title: 'Clip A',
    categories: ['Belief'],
    labels: ['tag', 'neon'],
    source: 'AI',
    pipelineLabel: 'Recraft → Kling',
    durationSeconds: 65,
  }), {
    kind: 'video',
    id: 'gai0001',
    space: 'video',
    title: '最油麻地的 tag, neon',
    lines: [
      'ID: gai0001',
      'Category: Belief',
      'Source: AI',
      'Pipeline: Recraft → Kling',
      'Duration: 1:05',
    ],
  });
  assert.deepEqual(formatHoverDetail({
    kind: 'label',
    id: 'lbl0001',
    text: '希望',
    category: 'Belief',
    matchingVideoCount: 2,
    matchingVideos: [
      {
        title: 'One',
        thumbnail: 'assets/images/thumbnails/one.jpg',
        videoPath: 'https://example.test/one.webm',
      },
      { title: 'Two' },
      { title: 'Three' },
      { title: 'Four' },
      { title: 'Five' },
      { title: 'Six' },
      { title: 'Seven' },
    ],
  }), {
    kind: 'label',
    id: 'lbl0001',
    space: 'label',
    title: '希望',
    lines: [
      'ID: lbl0001',
      'Category: Belief',
      'Matching videos: 2',
    ],
    matchingVideos: [
      {
        id: '',
        title: 'One',
        thumbnailPath: 'assets/images/thumbnails/one.jpg',
        videoPath: 'https://example.test/one.webm',
      },
      { id: '', title: 'Two', thumbnailPath: '' },
      { id: '', title: 'Three', thumbnailPath: '' },
      { id: '', title: 'Four', thumbnailPath: '' },
      { id: '', title: 'Five', thumbnailPath: '' },
      { id: '', title: 'Six', thumbnailPath: '' },
      { id: '', title: 'Seven', thumbnailPath: '' },
    ],
  });
});

test('Pixel HUD formats only the curated still-frame fields', () => {
  assert.deepEqual(formatHoverDetail({
    kind: 'video',
    space: 'video-pixel',
    title: 'Pixel clip',
    pixelFeatures: {
      IP_BrtMed: 0.2686,
      IP_SatMed: 0.4123,
      IP_HueMean: 187.2345,
      IP_EdgeDen: 0.525,
      IP_LocCon: 0.0812,
      IP_BrtEnt: 4.56,
    },
  }).lines, [
    'Brightness median: 0.269',
    'Saturation median: 0.412',
    'Mean hue: 187.234°',
    'Edge density: 0.525',
    'Local contrast: 0.081',
  ]);
});

test('duration formatting uses m:ss', () => {
  assert.equal(formatDurationSeconds(0), '0:00');
  assert.equal(formatDurationSeconds(9.4), '0:09');
  assert.equal(formatDurationSeconds(65), '1:05');
  assert.equal(formatDurationSeconds(-1), null);
});

test('hover-to-play is a Playwright mouse interaction, not a unit-only stub', () => {
  const root = join(fileURLToPath(new URL('../..', import.meta.url)));
  const script = readFileSync(join(root, 'scripts/check_hover_preview_ui.mjs'), 'utf8');
  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
  assert.equal(pkg.scripts['test:hover-ui'], 'node scripts/check_hover_preview_ui.mjs');
  assert.match(pkg.scripts['test:ui'], /test:hover-ui/);
  assert.match(pkg.scripts['test:ci-ui'], /test:hover-ui/);
  assert.match(script, /page\.mouse\.move/);
  assert.match(script, /video\.currentTime > 0\.5/);
  assert.match(script, /!video\.paused/);
  assert.match(script, /THREE\.VideoTexture/);
  assert.match(script, /label\[for="mode-pixel"\]/);
  assert.match(script, /label\[for="viz-analysis"\]/);
  assert.match(script, /label\[for="mode-video"\]/);
  assert.match(script, /after leaving Analysis/);
  assert.match(script, /Hover preview stretched WebM/);
  assert.match(script, /padded still/);
});

