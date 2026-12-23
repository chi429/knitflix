// The thumb gesture. Each move follows the thing being moved on the screen: the tip of
// the right needle, or the yarn while wrapping. Units are stitch widths; y points down.
import { handle, PULL } from './paths.js';

const STEPS = 28;

const NAMES = ['in', 'wrap', 'miswrap', 'pull', 'off', 'place', 'over', 'hook', 'lift'];
export const PATH = Object.fromEntries(NAMES.map((move) => {
  const points = Array.from({ length: STEPS + 1 }, (_, i) => {
    const [x, y] = handle(move, i / STEPS);
    return [x, -y];
  });
  const at = [0];
  for (let i = 1; i < points.length; i++) {
    at.push(at[i - 1] + Math.hypot(points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]));
  }
  return [move, { points, at, length: at.at(-1) }];
}));

/** Position on the path, and the direction to go from there. */
export function pathPoint(move, progress) {
  const { points, at, length } = PATH[move];
  const d = Math.min(Math.max(progress, 0), 1) * length;
  let i = 1;
  while (i < points.length - 1 && at[i] < d) i++;
  const seg = at[i] - at[i - 1] || 1;
  const t = (d - at[i - 1]) / seg;
  const [a, b] = [points[i - 1], points[i]];
  return {
    x: a[0] + (b[0] - a[0]) * t,
    y: a[1] + (b[1] - a[1]) * t,
    dx: (b[0] - a[0]) / seg,
    dy: (b[1] - a[1]) / seg,
  };
}

const way = (x, y) => [x / Math.hypot(x, y), y / Math.hypot(x, y)];
/** Which way the yarn is pulled. */
export const TUG_WAY = way(PULL[0], -PULL[1]);
const NEXT_WAY = (() => {
  const { points } = PATH.in, [a, b] = [points[0], points.at(-1)];
  return way(b[0] - a[0], b[1] - a[1]);
})();
/** After a stitch: is the thumb pulling the yarn, or starting the next stitch? Whichever way is closer. */
export const isTug = (dx, dy) => dx * TUG_WAY[0] + dy * TUG_WAY[1] > dx * NEXT_WAY[0] + dy * NEXT_WAY[1];

const LOOK_AHEAD = [0, 0.08, 0.16, 0.26]; // cutting a corner still counts
const EASE = { wrap: 1.4, miswrap: 1.4 };  // the wrap is a long way round, so it needs less thumb
const CATCH_UP = 1.8;       // how fast a small thumb circle catches up on the curve...
const CORNER = 7;         // ...and at a corner

/**
 * How far a small finger movement (in guide units) pushes the current move.
 * Direction counts as well as distance, so big and small thumb circles both work.
 * `following` is the move that comes next.
 */
export function traceStep(move, progress, dx, dy, following) {
  const size = Math.hypot(dx, dy);
  if (!size) return 0;
  const { length } = PATH[move];
  const along = (m, p) => {
    const at = pathPoint(m, Math.min(1, p));
    return (dx * at.dx + dy * at.dy) / size; // 1 = same direction, -1 = opposite
  };

  let step = 0;
  for (const ahead of LOOK_AHEAD) step = Math.max(step, along(move, progress + ahead) * size * (EASE[move] ?? 1.2));

  // The thumb already points further round the curve: catch up with it.
  if (move === 'wrap' || move === 'miswrap') {
    for (let ahead = 0.1; ahead <= 0.4; ahead += 0.05) {
      if (progress + ahead <= 1 && along(move, progress + ahead) > 0.97) {
        step = Math.max(step, Math.min(ahead * length, size * CATCH_UP));
      }
    }
  }
  // The thumb has turned the corner into the next move: finish this one.
  if (following && progress > 0.4) {
    const next = Math.max(along(following, 0.05), along(following, 0.2));
    if (next > 0.8 && next > along(move, progress) + 0.2) step = Math.max(step, size * CORNER);
  }

  if (step > 0) return step / length;
  // Clearly going backwards takes the needle back; anything else is ignored.
  const back = along(move, progress);
  return back < -0.85 ? (back * size) / length : 0;
}

// ── MOVEMENTS THAT GO WRONG ─────────────────────────────────────────────────
//
// A mistake is a clear movement for something else: wrapping when the yarn is already round, taking
// the needle off before the loop is through, or going round the other way. A sloppy one is not a mistake.
// Each needs a new touch, so moving the thumb to a better place without lifting it is safe too.

const DECIDE = 0.3;        // stitch widths before the direction counts
const SLIP_WAY = way(1, -0.3), SLIP_LENGTH = 1.3;
const degrees = (x, y) => Math.atan2(y, x) * 180 / Math.PI; // 0 = right, 90 = down, 180 = left

/** Reads one touch. `move` pushes the piece along, whichever way the thumb goes, and returns what happened. */
export class Thumb {
  constructor() { this.begin(); }

  begin() {
    this.steps = 0;       // steps finished in this touch
    this.#look();
  }
  #look() { this.drift = [0, 0]; this.way = null; this.right = 0; }

  move(work, dx, dy) {
    const events = this.#push(work, dx, dy);
    if (events.some((e) => e.type === 'move' || e.type === 'mistake')) { this.steps++; this.#look(); }
    return events;
  }

  #push(work, dx, dy) {
    const name = work.moveName;
    if (work.phase === 'knit' && !this.steps) {
      // Where the thumb is heading now: mostly the last bit of its way.
      const fade = Math.exp(-Math.hypot(dx, dy) / DECIDE);
      this.drift = [this.drift[0] * fade + dx, this.drift[1] * fade + dy];
      const angle = Math.hypot(...this.drift) > DECIDE * 0.6 ? degrees(...this.drift) : null;
      if (name === 'wrap' && work.wraps === 1) return this.#wrap(work, angle, dx, dy);
      if (name === 'pull') {
        if (angle !== null) this.way ??= this.#leave(work, angle);
        if (this.way === 'slip') return work.slip((dx * SLIP_WAY[0] + dy * SLIP_WAY[1]) / SLIP_LENGTH);
      }
    }
    return work.advance(traceStep(work.moveName, work.progress, dx, dy, work.nextName));
  }

  /** The yarn goes left first, over the back. Down first, then left, is the wrong way round; down, then right, is just a circle that began further on. */
  #wrap(work, angle, dx, dy) {
    const down = angle > 55 && angle < 125, left = Math.abs(angle) >= 125, right = Math.abs(angle) < 40;
    this.right = Math.max(0, this.right + traceStep('wrap', this.right, dx, dy, 'pull'));
    if (angle !== null && this.way !== 'on' && this.way !== 'wrong') {
      if (!this.way && left) this.way = 'on';
      else if (!this.way && down && work.progress < 0.3) { this.way = 'maybe'; work.wrong = true; work.progress = 0; }
      else if (this.way === 'maybe' && left) this.way = 'wrong';
      else if (this.way === 'maybe' && right) { this.way = 'on'; work.wrong = false; work.progress = 0; return work.advance(this.right); }
    }
    if (!work.wrong) return work.advance(traceStep('wrap', work.progress, dx, dy, work.nextName));
    const step = traceStep('miswrap', work.progress, dx, dy, null);
    return work.advance(this.way === 'maybe' ? Math.min(step, 0.4 - work.progress) : step);
  }

  /** At 挑出 (pull through): off to the right pulls the needle away too early, and left goes round again. */
  #leave(work, angle) {
    if (work.progress > 0.5) return 'on';
    if (angle > -75 && angle < -3) return 'slip';
    if (Math.abs(angle) > 145 && work.progress < 0.1 && work.wrapAgain()) return 'again';
    return 'on';
  }

  /** The thumb is lifted. What was only begun springs back. */
  end(work) {
    work.slipping = 0;
    const events = work.settle();
    if (!events.length && work.moveName === 'wrap') work.unwrap();
    return events;
  }
}
