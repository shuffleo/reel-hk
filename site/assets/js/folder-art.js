// Paper pockets drawn against the scene canvas, independent of DOM pixel density.
export function drawPocket(context, width, height, color, chroma, { back = false, tag = false } = {}) {
  const edge = tag ? Math.min(18, height * .32) : height * .12;
  const inset = Math.max(2, height * .065);
  const right = width - inset;
  const bottom = height - inset;
  const top = back ? height * .25 : inset;
  const light = context.createLinearGradient(0, top, 0, bottom);
  light.addColorStop(0, back ? '#42403a' : tag ? '#333330' : '#5f584c');
  light.addColorStop(1, back ? '#242320' : '#292825');
  context.beginPath();
  if (back) {
    context.moveTo(inset, bottom - edge);
    context.lineTo(inset, height * .14);
    context.quadraticCurveTo(inset, inset, inset + edge, inset);
    context.lineTo(width * .32, inset);
    context.quadraticCurveTo(width * .36, inset, width * .39, top * .76);
    context.quadraticCurveTo(width * .41, top, width * .46, top);
    context.lineTo(right - edge, top);
    context.quadraticCurveTo(right, top, right, top + edge);
    context.lineTo(right, bottom - edge);
    context.quadraticCurveTo(right, bottom, right - edge, bottom);
    context.lineTo(inset + edge, bottom);
    context.quadraticCurveTo(inset, bottom, inset, bottom - edge);
  } else if (tag) {
    context.roundRect(inset, top, width - 2 * inset, height - 2 * inset, edge);
  } else {
    const lip = height * .16;
    context.moveTo(inset, top + lip + edge);
    context.quadraticCurveTo(inset, top + lip, inset + edge, top + lip);
    context.lineTo(right - edge, top);
    context.quadraticCurveTo(right, top, right, top + edge);
    context.lineTo(right - lip, bottom - edge);
    context.quadraticCurveTo(right - lip, bottom, right - lip - edge, bottom);
    context.lineTo(inset + lip + edge, bottom);
    context.quadraticCurveTo(inset + lip, bottom, inset + lip, bottom - edge);
  }
  context.closePath();
  context.fillStyle = light;
  context.fill();
  context.save();
  context.globalAlpha = chroma * (back ? .43 : .34);
  context.fillStyle = color;
  context.fill();
  context.restore();
  context.lineWidth = Math.max(1, height * .024);
  context.strokeStyle = back ? '#ffffff35' : '#fffbec55';
  context.stroke();
  if (!back) {
    context.beginPath();
    context.moveTo(inset + edge, bottom - height * .15);
    context.lineTo(right - edge, bottom - height * .15);
    context.strokeStyle = '#f9efdf2e';
    context.stroke();
  }
}
