// The thumb gesture. One stitch is one closed loop on the screen:
// up-left (in), round anticlockwise (wrap), down (pull through), right (slip off).
// Units are "guide units"; y points down, like the screen.

const deg = Math.PI / 180;

function line(from, to, n = 12) {
  return Array.from({ length: n + 1 }, (_, i) => [
    from[0] + (to[0] - from[0]) * (i / n),
    from[1] + (to[1] - from[1]) * (i / n),
  ]);
}

/** Anticlockwise arc that starts at `from` heading `a0` and ends heading `a1` (degrees, y up). */
function arc(from, radius, a0, a1, n = 28) {
  return Array.from({ length: n + 1 }, (_, i) => {
    const a = (a0 + (a1 - a0) * (i / n)) * deg;
    return [
      from[0] + radius * (Math.sin(a) - Math.sin(a0 * deg)),
      from[1] + radius * (Math.cos(a) - Math.cos(a0 * deg)),
    ];
  });
}

const inward = line([0, 0], [-1, -0.9]);
const wrap = arc(inward.at(-1), 0.5, 135, 360);
const pull = line(wrap.at(-1), [wrap.at(-1)[0], wrap.at(-1)[1] + 0.62]);
const off = line(pull.at(-1), [0, 0]);

export const PATH = [inward, wrap, pull, off].map((points) => {
  const at = [0];
  for (let i = 1; i < points.length; i++) {
    at.push(at[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  }
  return { points, at, length: at.at(-1) };
});

/** Position on the path, and the direction to go from there. */
export function pathPoint(move, progress) {
  const { points, at, length } = PATH[move];
  const d = Math.min(Math.max(progress, 0), 1) * length;
  let i = 1;
  while (i < points.length - 1 && at[i] < d) i++;
  const seg = at[i] - at[i - 1];
  const t = (d - at[i - 1]) / seg;
  const [a, b] = [points[i - 1], points[i]];
  return {
    x: a[0] + (b[0] - a[0]) * t,
    y: a[1] + (b[1] - a[1]) * t,
    dx: (b[0] - a[0]) / seg,
    dy: (b[1] - a[1]) / seg,
  };
}

const LOOK_AHEAD = [0, 0.08, 0.16, 0.26]; // cutting a corner still counts
const FORGIVING = 1.15;
const CATCH_UP = 3;       // how fast a small thumb circle catches up on the curve...
const CORNER = 7;         // ...and at a corner

/**
 * How far a small finger movement (in guide units) pushes the current move.
 * Direction counts as well as distance, so big and small thumb circles both work.
 */
export function traceStep(move, progress, dx, dy) {
  const size = Math.hypot(dx, dy);
  if (!size) return 0;
  const { length } = PATH[move];
  const along = (m, p) => {
    const at = pathPoint(m, Math.min(1, p));
    return (dx * at.dx + dy * at.dy) / size; // 1 = same direction, -1 = opposite
  };

  let step = 0;
  for (const ahead of LOOK_AHEAD) step = Math.max(step, along(move, progress + ahead) * size * FORGIVING);

  // The thumb already points further round the curve: catch up with it.
  if (move === 1) {
    for (let ahead = 0.1; ahead <= 0.4; ahead += 0.05) {
      if (progress + ahead <= 1 && along(move, progress + ahead) > 0.97) {
        step = Math.max(step, Math.min(ahead * length, size * CATCH_UP));
      }
    }
  }
  // The thumb has turned the corner into the next move: finish this one.
  if (progress > 0.4) {
    const following = (move + 1) % PATH.length;
    const next = Math.max(along(following, 0.05), along(following, 0.2));
    if (next > 0.8 && next > along(move, progress) + 0.2) step = Math.max(step, size * CORNER);
  }

  if (step > 0) return step / length;
  // Clearly going backwards takes the needle back; anything else is ignored.
  const back = along(move, progress);
  return back < -0.85 ? (back * size) / length : 0;
}
