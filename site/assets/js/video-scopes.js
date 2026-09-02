/**
 * Focus-HUD picture scopes. Rec.709 math in-house; no GPLv2/PolyForm copies.
 * Sample only the active scope from an already-playing preview video.
 */

export const VIDEO_SCOPE_STORAGE_KEY = 'ui.videoScope';
export const VIDEO_SCOPE_IDS = Object.freeze([
    'waveform',
    'parade',
    'vectorscope',
    'histogram',
]);
export const VIDEO_SCOPE_SAMPLE_WIDTH = 200;

export function normalizeVideoScope(value) {
    return VIDEO_SCOPE_IDS.includes(value) ? value : 'waveform';
}

export function readVideoScope(storage = globalThis.localStorage) {
    try {
        return normalizeVideoScope(storage?.getItem?.(VIDEO_SCOPE_STORAGE_KEY));
    } catch {
        return 'waveform';
    }
}

export function writeVideoScope(value, storage = globalThis.localStorage) {
    const next = normalizeVideoScope(value);
    try {
        storage?.setItem?.(VIDEO_SCOPE_STORAGE_KEY, next);
    } catch {
        // Scope choice remains usable without persistence.
    }
    return next;
}

/** Rec.709 luma, 0–255 inputs → 0–255. */
export function luma709(r, g, b) {
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** Rec.709 Cb/Cr in −0.5…0.5 from 0–255 RGB. */
export function rgbToCbCr709(r, g, b) {
    const red = r / 255;
    const green = g / 255;
    const blue = b / 255;
    const y = 0.2126 * red + 0.7152 * green + 0.0722 * blue;
    return {
        y,
        cb: (blue - y) / 1.8556,
        cr: (red - y) / 1.5748,
    };
}

export function histogramRgb(imageData) {
    const r = new Uint32Array(256);
    const g = new Uint32Array(256);
    const b = new Uint32Array(256);
    const data = imageData.data;
    for (let i = 0; i < data.length; i += 4) {
        r[data[i]] += 1;
        g[data[i + 1]] += 1;
        b[data[i + 2]] += 1;
    }
    return { r, g, b };
}

export function histogramSum(bins) {
    let total = 0;
    for (let i = 0; i < bins.length; i += 1) total += bins[i];
    return total;
}

/** Per-column luma-bin counts: width × 256, row-major (col, luma). */
export function waveformColumnDensity(imageData) {
    const { width, height, data } = imageData;
    const counts = new Uint32Array(width * 256);
    for (let x = 0; x < width; x += 1) {
        for (let y = 0; y < height; y += 1) {
            const i = (y * width + x) * 4;
            const luma = Math.max(0, Math.min(255, Math.round(luma709(data[i], data[i + 1], data[i + 2]))));
            counts[x * 256 + luma] += 1;
        }
    }
    return counts;
}

export function downsampleVideoFrame(video, targetWidth = VIDEO_SCOPE_SAMPLE_WIDTH) {
    const sourceW = video.videoWidth || video.width || targetWidth;
    const sourceH = video.videoHeight || video.height || Math.round(targetWidth * 9 / 16);
    const width = Math.max(32, Math.min(targetWidth, sourceW || targetWidth));
    const height = Math.max(18, Math.round(width * (sourceH / sourceW || 9 / 16)));
    const canvas = downsampleVideoFrame._canvas || (downsampleVideoFrame._canvas = document.createElement('canvas'));
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(video, 0, 0, width, height);
    return ctx.getImageData(0, 0, width, height);
}

function fillDark(ctx, width, height) {
    ctx.fillStyle = '#101114';
    ctx.fillRect(0, 0, width, height);
}

function graticuleH(ctx, width, height, color = 'rgba(255,255,255,0.18)') {
    ctx.strokeStyle = color;
    ctx.lineWidth = 1;
    [0.0, 0.5, 1.0].forEach((t) => {
        const y = Math.round((1 - t) * (height - 1)) + 0.5;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(width, y);
        ctx.stroke();
    });
}

function plotWaveform(ctx, imageData, channel, x0, sliceWidth) {
    const { width, height, data } = imageData;
    const destH = ctx.canvas.height;
    ctx.fillStyle = channel === 'luma'
        ? 'rgba(180, 220, 160, 0.22)'
        : channel === 'r'
            ? 'rgba(255, 80, 80, 0.22)'
            : channel === 'g'
                ? 'rgba(80, 220, 80, 0.22)'
                : 'rgba(80, 140, 255, 0.22)';
    for (let x = 0; x < width; x += 1) {
        const dx = x0 + Math.floor((x / width) * sliceWidth);
        for (let y = 0; y < height; y += 1) {
            const i = (y * width + x) * 4;
            const value = channel === 'luma'
                ? luma709(data[i], data[i + 1], data[i + 2])
                : channel === 'r'
                    ? data[i]
                    : channel === 'g'
                        ? data[i + 1]
                        : data[i + 2];
            const dy = Math.round((1 - value / 255) * (destH - 1));
            ctx.fillRect(dx, dy, 1, 1);
        }
    }
}

function drawWaveform(ctx, imageData) {
    const { width, height } = ctx.canvas;
    fillDark(ctx, width, height);
    graticuleH(ctx, width, height);
    plotWaveform(ctx, imageData, 'luma', 0, width);
}

function drawParade(ctx, imageData) {
    const { width, height } = ctx.canvas;
    fillDark(ctx, width, height);
    const slice = Math.floor(width / 3);
    graticuleH(ctx, width, height);
    plotWaveform(ctx, imageData, 'r', 0, slice);
    plotWaveform(ctx, imageData, 'g', slice, slice);
    plotWaveform(ctx, imageData, 'b', slice * 2, width - slice * 2);
}

function drawVectorscope(ctx, imageData) {
    const { width, height } = ctx.canvas;
    fillDark(ctx, width, height);
    const cx = width / 2;
    const cy = height / 2;
    const radius = Math.min(width, height) * 0.42;
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.beginPath();
    ctx.arc(cx, cy, radius, 0, Math.PI * 2);
    ctx.stroke();
    // Skin-tone / I-line (~123°).
    const skin = (123 * Math.PI) / 180;
    ctx.strokeStyle = 'rgba(232, 180, 120, 0.55)';
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(skin) * radius, cy - Math.sin(skin) * radius);
    ctx.stroke();
    ctx.fillStyle = 'rgba(220, 220, 255, 0.35)';
    const data = imageData.data;
    const srcW = imageData.width;
    const srcH = imageData.height;
    const step = Math.max(1, Math.floor((srcW * srcH) / 4000));
    for (let p = 0; p < srcW * srcH; p += step) {
        const i = p * 4;
        const { cb, cr } = rgbToCbCr709(data[i], data[i + 1], data[i + 2]);
        const x = cx + cb * 2 * radius;
        const y = cy - cr * 2 * radius;
        ctx.fillRect(x, y, 1, 1);
    }
}

function drawHistogram(ctx, imageData) {
    const { width, height } = ctx.canvas;
    fillDark(ctx, width, height);
    const { r, g, b } = histogramRgb(imageData);
    const peak = Math.max(
        1,
        ...r,
        ...g,
        ...b,
    );
    const plot = (bins, color) => {
        ctx.strokeStyle = color;
        ctx.beginPath();
        for (let i = 0; i < 256; i += 1) {
            const x = (i / 255) * (width - 1);
            const y = height - 1 - (bins[i] / peak) * (height - 2);
            if (i === 0) ctx.moveTo(x, y);
            else ctx.lineTo(x, y);
        }
        ctx.stroke();
    };
    plot(r, 'rgba(255,90,90,0.9)');
    plot(g, 'rgba(90,220,90,0.9)');
    plot(b, 'rgba(90,140,255,0.9)');
}

export function drawVideoScope(ctx, imageData, scopeId) {
    const scope = normalizeVideoScope(scopeId);
    if (scope === 'parade') drawParade(ctx, imageData);
    else if (scope === 'vectorscope') drawVectorscope(ctx, imageData);
    else if (scope === 'histogram') drawHistogram(ctx, imageData);
    else drawWaveform(ctx, imageData);
}

export function canvasHasSignal(ctx) {
    try {
        const { width, height } = ctx.canvas;
        const pixels = ctx.getImageData(0, 0, width, height).data;
        for (let i = 0; i < pixels.length; i += 4) {
            if (pixels[i] > 24 || pixels[i + 1] > 24 || pixels[i + 2] > 28) return true;
        }
        return false;
    } catch {
        return false;
    }
}
