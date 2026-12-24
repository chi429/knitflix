// The thumb gesture. Each move follows the thing being moved on the screen: the tip of
// the right needle, or the yarn while wrapping. Units are stitch widths; y points down.
import { handle, ROUTES, PULL, PULL_FRONT } from './paths.js';

const STEPS = 28;

export const PATH = Object.fromEntries(ROUTES.map((move) => {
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

/** The name of a movement's path: some moves of a purl stitch go another way, and so does the needle into two loops. */
const PURLED = new Set(['in', 'wrap', 'miswrap', 'pull', 'off', 'tug']);
export const routeOf = (name, purl, how) => (purl && PURLED.has(name) ? `${name}P` : how === 'two' && name === 'in' ? 'inTwo' : name);
/** The path of the move that the piece waits for, and of the one after it. */
export const routeNow = (work) => routeOf(work.moveName, work.purl, work.how);
const routeNext = ({ following }) => following && routeOf(following.name, following.purl, following.how);

const way = (x, y) => [x / Math.hypot(x, y), y / Math.hypot(x, y)];
/** Which way the yarn is pulled: when it hangs behind the needles, or in front of them. */
export const tugWay = (front) => (front ? way(PULL_FRONT[0], -PULL_FRONT[1]) : way(PULL[0], -PULL[1]));
/** What can be done before a stitch, with the yarn behind the needles or in front of them: the needle goes in, or the yarn goes to the other side. */
export const choices = (front) => (front ? { in: 'inP', carry: 'back' } : { in: 'in', carry: 'front' });
/** After a stitch: is the thumb pulling the yarn, or starting the next stitch? Whichever way is closer: how that move begins, how it goes on, or where it ends (a yarn over goes all the way round: where it is a little later). */
export function isTug(dx, dy, work) {
  const tug = tugWay(work?.front);
  return (work?.choosing ? Object.values(choices(work.front)) : [work ? routeNow(work) : 'in']).every((route) => {
    const { points } = PATH[route], [a, b] = [points[0], points[route === 'yo' ? STEPS >> 2 : STEPS]], first = pathPoint(route, 0.1);
    return [way(b[0] - a[0], b[1] - a[1]), [first.dx, first.dy], way(first.x - a[0], first.y - a[1])].every(([x, y]) => dx * tug[0] + dy * tug[1] > dx * x + dy * y);
  });
}

const LOOK_AHEAD = [0, 0.08, 0.16, 0.26]; // cutting a corner still counts
const EASE = { wrap: 1.4, miswrap: 1.4, wrapP: 1.6, miswrapP: 1.6, yo: 1.55, loop: 1.4, dip: 1.4, catch: 1.4, draw: 1.35, fetch: 1.35 }; // the wrap is a long way round, so it needs less thumb
const CATCH_UP = 1.8;       // how fast a small thumb circle catches up on the curve...
const CORNER = 7;         // ...and at a corner
const HOOK = { pull: 0.78, pullP: 0.78, draw: 0.78, fetch: 0.78 }; // from here on the needle comes round a little hook. A thumb that goes straight on finishes that too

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

  if (progress > HOOK[move]) step = Math.max(step, along(move, HOOK[move]) * size * (EASE[move] ?? 1.2));

  // The thumb already points further round the curve: catch up with it.
  if (/wrap|yo|loop|catch|dip/.test(move)) {
    for (let ahead = 0.1; ahead <= 0.4; ahead += 0.05) {
      if (progress + ahead <= 1 && along(move, progress + ahead) > 0.97) {
        step = Math.max(step, Math.min(ahead * length, size * CATCH_UP));
      }
    }
  }
  // The thumb has turned the corner into the next move: finish this one. Not a yarn over: that begins the same way as what
  // comes after it, so one stroke down would send the yarn all the way round.
  if (following && progress > 0.4 && move !== 'yo') {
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

/**
 * Reading a chart: does the thumb take the needle 'in' (to the left), or 'carry' the yarn to the other side (straight down or up)?
 * `dx`, `dy` = the whole way of this touch. It may still turn out to be the other one, but a small wobble does not change it.
 */
export function heading(dx, dy, work) {
  const angle = degrees(dx, dy), [lo, hi] = work.front ? [-126, -40] : [40, 126], sure = work.progress ? (work.carry ? 9 : -9) : 0;
  return angle > lo - sure && angle < hi + sure ? 'carry' : 'in';
}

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
    return work.advance(traceStep(routeNow(work), work.progress, dx, dy, routeNext(work)));
  }

  /** The yarn goes left first, over the back. Down first, then left, is the wrong way round; down, then right, is just a circle that began further on. */
  #wrap(work, angle, dx, dy) {
    const down = angle > 55 && angle < 125, left = Math.abs(angle) >= 125, right = Math.abs(angle) < 40;
    const [route, wrongRoute] = [routeNow(work), routeOf('miswrap', work.purl)], next = routeNext(work);
    this.right = Math.max(0, this.right + traceStep(route, this.right, dx, dy, next));
    if (angle !== null && this.way !== 'on' && this.way !== 'wrong') {
      if (!this.way && left) this.way = 'on';
      else if (!this.way && down && work.progress < 0.3) { this.way = 'maybe'; work.wrong = true; work.progress = 0; }
      else if (this.way === 'maybe' && left) this.way = 'wrong';
      else if (this.way === 'maybe' && right) { this.way = 'on'; work.wrong = false; work.progress = 0; return work.advance(this.right); }
    }
    if (!work.wrong) return work.advance(traceStep(route, work.progress, dx, dy, next));
    const step = traceStep(wrongRoute, work.progress, dx, dy, null);
    return work.advance(this.way === 'maybe' ? Math.min(step, 0.4 - work.progress) : step);
  }

  /** At 挑出 (pull through): off to the right pulls the needle away too early, and left goes round again. */
  #leave(work, angle) {
    if (work.progress > 0.5) return 'on';
    if (angle > -75 && angle < -3) return work.canSlip ? 'slip' : 'on';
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
