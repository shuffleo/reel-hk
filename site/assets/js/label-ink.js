import { glyphsFor } from './letter-motion.js';

// Store sharp ink and two Gaussian fields in RGB. The shader combines the
// moving fields before applying an alpha threshold, like the detail SVG filter.
export function makeLabelInk(word, font, size, ratio) {
    const canvas = document.createElement('canvas');
    const paint = canvas.getContext('2d', { willReadFrequently: true });
    const glyphs = glyphsFor(word);
    paint.font = font;
    const advance = Math.max(1, ...glyphs.map(glyph => paint.measureText(glyph).width)) + size * .015;
    const span = advance + size * .88;
    // Bound atlas size for long labels imported with custom datasets.
    const columnLimit = Math.floor(4096 / Math.max(1, glyphs.length));
    ratio = Math.min(ratio, columnLimit / span);
    const cell = Math.min(columnLimit, Math.ceil(span * ratio));
    const height = Math.ceil((size + 2 * Math.max(22, size * .46)) * ratio);
    const margin = size * .30;
    canvas.width = cell * glyphs.length;
    canvas.height = height;

    const mask = document.createElement('canvas');
    mask.width = cell;
    mask.height = height;
    const ctx = mask.getContext('2d', { willReadFrequently: true });
    const blurred = document.createElement('canvas');
    blurred.width = cell;
    blurred.height = height;
    const blur = blurred.getContext('2d', { willReadFrequently: true });
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.font = font;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff';

    const w = cell / ratio, h = height / ratio;
    const ink = ctx.createImageData(cell, height);
    glyphs.forEach((glyph, index) => {
        ctx.clearRect(0, 0, w, h);
        ctx.fillText(glyph, w / 2, h / 2);
        const fields = [ctx.getImageData(0, 0, cell, height).data];
        for (const strength of [.052, .086]) {
            blur.clearRect(0, 0, cell, height);
            blur.filter = `blur(${strength * size * ratio}px)`;
            blur.drawImage(mask, 0, 0);
            fields.push(blur.getImageData(0, 0, cell, height).data);
        }
        for (let i = 0; i < ink.data.length; i += 4) {
            ink.data[i] = fields[0][i + 3];
            ink.data[i + 1] = fields[1][i + 3];
            ink.data[i + 2] = fields[2][i + 3];
            ink.data[i + 3] = 255;
        }
        paint.putImageData(ink, index * cell, 0);
    });
    const width = advance * glyphs.length + 2 * margin;
    return { canvas, count: glyphs.length, aspect: width / h,
        width: width / advance, margin: margin / advance,
        cell: w / advance, height: h / advance, emHeight: size / h };
}
