const pointsFrom = (journey) =>
  journey.flatMap((beat) =>
    [...beat.waypoints, beat.point].map(([x, y]) => [x * 16, y * 9]),
  );

export const trailLength = 224;
export const photoRadius = 78;

export function formatCoord(lat, lng) {
  return `${dms(lat, "N", "S")}　${dms(lng, "E", "W")}`;
}

function dms(value, pos, neg) {
  const hemi = value < 0 ? neg : pos;
  let abs = Math.abs(value);
  let deg = Math.floor(abs);
  let minutesFloat = (abs - deg) * 60;
  let min = Math.floor(minutesFloat);
  let sec = Math.round((minutesFloat - min) * 60);
  if (sec === 60) {
    sec = 0;
    min += 1;
  }
  if (min === 60) {
    min = 0;
    deg += 1;
  }
  return `${deg}°${String(min).padStart(2, "0")}′${String(sec).padStart(2, "0")}″ ${hemi}`;
}

export function blendGeo(from, to, amount) {
  return [
    from[0] + (to[0] - from[0]) * amount,
    from[1] + (to[1] - from[1]) * amount,
  ];
}

export function trailOpacity(distance, stepDistance, trail = trailLength) {
  const behind = distance - stepDistance;
  if (behind < -0.4 || behind > trail) return 0;
  return Math.max(0, 1 - Math.max(0, behind) / trail);
}

export function pinPoint(pin) {
  return [pin.point[0] * 16, pin.point[1] * 9];
}

export function nearPin(walker, pin, radius = photoRadius) {
  const [x, y] = pinPoint(pin);
  return Math.hypot(walker[0] - x, walker[1] - y) <= radius;
}

export function sampleSteps(journey, spacing = 26) {
  const points = pointsFrom(journey);
  const steps = [];
  let traveled = 0;
  let next = spacing;
  for (let i = 1; i < points.length; i += 1) {
    const [x0, y0] = points[i - 1];
    const [x1, y1] = points[i];
    const segment = Math.hypot(x1 - x0, y1 - y0);
    if (!segment) continue;
    while (next <= traveled + segment) {
      const t = (next - traveled) / segment;
      const heading = Math.atan2(y1 - y0, x1 - x0);
      const side = steps.length % 2 === 0 ? -1 : 1;
      const offset = 11.5 * side;
      steps.push({
        d: next,
        x: x0 + (x1 - x0) * t + Math.cos(heading + Math.PI / 2) * offset,
        y: y0 + (y1 - y0) * t + Math.sin(heading + Math.PI / 2) * offset,
        // Prints are drawn toe-up, so add a quarter turn to face the walk.
        angle: (heading * 180) / Math.PI + 90,
        side,
      });
      next += spacing;
    }
    traveled += segment;
  }
  return steps;
}

// Shoe prints: closed sole plus a separate heel. Toe points toward negative Y.
export const leftPrint =
  "M-3.6-12.4c2.4-2.2 8.2-2 9.4 1.4.7 2 .1 4-.8 5.6-.6 2.4-.4 4.8.2 6.6.5 1.7-.7 3.2-2.8 3.2-2.5 0-4.4-1.5-4.6-3.4-.2-2.2.3-4.6-.4-6.8C-3.4-7.8-4.8-10.2-3.6-12.4Z" +
  "M-3.1 10.6a3.3 3.8 0 1 0 6.6 0a3.3 3.8 0 1 0-6.6 0Z";
export const rightPrint =
  "M3.6-12.4c-2.4-2.2-8.2-2-9.4 1.4-.7 2-.1 4 .8 5.6.6 2.4.4 4.8-.2 6.6-.5 1.7.7 3.2 2.8 3.2 2.5 0 4.4-1.5 4.6-3.4.2-2.2-.3-4.6.4-6.8C3.4-7.8 4.8-10.2 3.6-12.4Z" +
  "M-3.5 10.6a3.3 3.8 0 1 0 6.6 0a3.3 3.8 0 1 0-6.6 0Z";
