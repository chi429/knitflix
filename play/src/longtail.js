// Casting on with a long tail: where the needle, the two fingers and the two ends of the yarn are at every instant.
//
// All of it happens on one needle, in the right hand. Of the left hand you see two fingers. The thumb, in front, holds the tail; the
// forefinger, behind, holds the yarn from the ball. The tail lies round the thumb as a loop, and that loop does what the old loop on the
// left needle does when you knit: the needle goes into it, catches the yarn from the ball behind it, and comes out again with a new loop.
// So most of the ways the needle and the yarn go are those of a knit stitch, see paths.js. Then the thumb lets its loop go. It closes round
// the foot of the new stitch, and the thumb picks up the tail again.
//
// The first loop is a slip knot. That is the same thing without fingers: a ring of yarn instead of the loop round the thumb.
//
//   knot  loop   lay a ring                     long  under  into the loop round the thumb
//         dip    into it, behind the yarn             catch  over the yarn on the forefinger, and behind it
//         draw   out again, with a loop               fetch  out again, with a loop
//         knot   pull the knot tight                  snug   the thumb lets go, and pulls it tight
//
// This file and paths.js use each other, so nothing here may be worked out before both are loaded: only inside functions.
import {
  pace, smooth, keyframe, lerp, mix, add, unit, hang, live, ring, polar, inFrame, finished, finishedRow, strand, leading, waiting, comingOut, startEdge, drape, deep, focus, flatten,
  holdYarn, ballAt, needles, PARTING, FINGER, RING, RING_KEYS, DEPTH, DROP, ROW, NEEDLE, needleRadius, HAND,
} from './paths.js';
import { MOVES } from './stitches.js';

const DEG = Math.PI / 180;

// ── THE NEEDLE ──────────────────────────────────────────────────────────────

//             v     tip x  y      z      direction towards the tip
const NEEDLE_POSE = [
  [0.00, 0.40, -0.16, 0.50, -1.00, 0.30, 0.12],    // resting in front
  [0.40, 0.12, -0.46, 0.42, -0.85, 0.44, -0.26],  // under the strand in front of the thumb
  [0.70, -0.50, -0.05, -0.80, -0.74, 0.46, -0.52],
  [1.00, -1.27, 0.56, -1.27, -0.68, 0.53, -0.52],  // through the loop
  [1.36, -1.62, 0.92, -1.66, -0.70, 0.44, -0.56],  // over the yarn on the forefinger
  [1.66, -1.86, 0.40, -1.74, -0.76, 0.24, -0.60],
  [2.00, -1.75, -0.36, -1.50, -0.82, -0.07, -0.57], // down behind it: now it lies across the needle
  [2.33, -1.10, -0.50, -1.22, -0.80, 0.14, -0.62],
  [2.65, -0.88, -0.53, -0.54, -0.89, 0.31, -0.38], // from here on as in knitting: under the thumb,
  [2.83, -0.38, -0.73, 0.07, -0.97, 0.13, -0.07],
  [3.00, -0.42, -0.42, 0.62, -0.95, 0.33, 0.10],   // and out in front, carrying the new loop
  [4.00, 0.40, -0.16, 0.50, -1.00, 0.30, 0.12],
];
const ASIDE = 1.15; // while the ring is laid, the needle waits a little further to the right
function needleAt(v, aside = 0) {
  const pose = keyframe(NEEDLE_POSE, v), tip = pose.slice(0, 3), dir = unit(pose.slice(3));
  return { tip: add(tip, dir, -ASIDE * aside), dir };
}

// ── THE TWO FINGERS ─────────────────────────────────────────────────────────

const THUMB_WAY = [1, 0.95, -0.12], FINGER_WAY = [0.86, 0.46, 0.16];
//             v     x      y      z     where its end is
const THUMB_POSE = [
  [3.00, 0.11, 0.70, 0.20],
  [3.22, -0.80, -0.20, 0.30],  // out of its loop
  [3.42, -0.90, -1.35, 0.10],
  [3.60, -0.20, -1.75, -0.20], // behind the tail
  [3.72, 0.10, -1.20, -0.15],
  [4.00, 0.11, 0.70, 0.20],    // and up again, with the tail round it
];
const AWAY = [-4.2, -1.6, 0.3]; // out of the picture
/** Where the thumb is. `there` 0..1: 0 = out of the picture. */
function thumbAt(v, there = 1) {
  const tip = v > 3 ? keyframe(THUMB_POSE, v) : THUMB_POSE[0].slice(1);
  return { tip: mix(add(tip, AWAY, 1), tip, there), dir: unit(THUMB_WAY), finger: true };
}
/** Where the yarn from the ball lies on the forefinger. */
export const HOLD = [-2.3, 0.72, -1.1];
const fingerAt = (there = 1) => ({ tip: add(add(HOLD, [0.2, -0.16, -0.53]), [-3.2, 0.6, -1.2], 1 - there), dir: unit(FINGER_WAY), finger: true });
/** Where to write their names: on the thumb, and above the end of the forefinger. */
export const NAMES = { thumb: [-1.95, -1.27, 0.4], finger: [-2.5, 1.05, -1.65] };
const OFF = [-4.6, -0.6, -1.7]; // from there it runs along the finger to the hand, and to the ball
const ABOVE = [-3, 9, -3]; // after the last loop it swings to the right hand, over the top of the picture
const PALM = [-0.5, -5.6, 1.2]; // where the hand holds the tail

// ── THE EDGE ────────────────────────────────────────────────────────────────

/**
 * What the tail becomes is one more row, below the loops on the needle: each time that it went round the thumb, that made a loop with its
 * legs crossed, and the loop on the needle comes out of it as in a column of knit stitches.
 */
const CROSSED = { kind: 'turned', flat: true, behind: true };

/** The end of the tail, once the hand has let go of it: it hangs from the last stitch. From the last foot of that row. */
const LOOSE_END = [[0, 0, -0.21], [-0.12, -0.3, -0.12], [-0.16, -0.7, 0], [-0.1, -1.15, 0.06], [-0.08, -1.6, 0.08], [-0.16, -2.05, 0.06]];

/** All of that row, once everything is cast on: x from the middle of the fabric, y from the feet of the loops above it, which are `row` higher. */
export function longEdge(n, row = ROW) {
  const [, , , ...keys] = finishedRow(Array.from({ length: n }, () => ({ size: 1, ...CROSSED })), false, 1, row, row), end = keys.pop();
  const all = [...keys, ...LOOSE_END.map(([x, y, z]) => [end[0] + x, y, z, z, 0])].map(([x, y, ...p]) => [x, y - row, ...p]);
  return [[n / 2 + 0.24, -0.62 * row, 0.06, 0.06, 0], [n / 2, -row, DEPTH, DEPTH, 0], ...all]; // it overlaps the row above a little, so that you do not see where they meet
}

// ── THE YARN FROM THE BALL ──────────────────────────────────────────────────

/**
 * Pulled straight from `a` to `b`, past the front of the needle: seven points where it is closest, or where it lies on it. When it is held
 * back on both sides, that is an arc: `angles` says from where to where, and how far down the needle.
 * `there` 0..1: the needle is only just getting there. The yarn gives way little by little.
 */
function across(needle, a, b, there) {
  const [p, q] = [polar(needle, a), polar(needle, b)], steps = Array.from({ length: 41 }, (_, i) => i / 40), far = (t) => polar(needle, mix(a, b, t))[1];
  const near = steps.reduce((best, t) => (far(t) < far(best) ? t : best), 0.5), SPREAD = 0.18; // the seven points are never all in one place
  const radius = lerp(Math.min(RING, far(near)), RING, there), touches = (d) => Math.acos(Math.min(1, radius / d)) / DEG;
  const A = ((p[0] - 180) % 360 + 360) % 360 + 180, round = ((q[0] - p[0]) % 360 + 360) % 360, first = A + touches(p[1]), last = A + round - touches(q[1]);
  if (round > 180 || last <= first) { // it does not touch
    const t = lerp(0.55, near, there);
    return { points: RING_KEYS.map((r) => mix(a, b, t + (r - 0.5) * SPREAD)), angles: null };
  }
  const [u, w, x] = [Math.sqrt(p[1] ** 2 - radius ** 2), radius * (last - first) * DEG, Math.sqrt(q[1] ** 2 - radius ** 2)], all = u + w + x;
  const back = (s) => p[2] + (q[2] - p[2]) * (s / all), on = (s) => inFrame(needle, [lerp(first, last, (s - u) / w), radius, back(s)]);
  const at = (s) => (s < u ? mix(a, on(u), s / u) : s > u + w ? mix(on(u + w), b, (s - u - w) / x) : on(s)), middle = lerp(0.55 * all, u + w / 2, there);
  return { points: RING_KEYS.map((r) => at(middle + (r - 0.5) * Math.max(w, SPREAD * all))), angles: [first, last, back(u + w / 2)] };
}

/** The yarn from the ball, in the points of making() in paths.js, v 0..4. */
function newLoop(v, from, pose, foot, handAt, ball) {
  const start = flatten(from), needle = pose.right;
  const straight = (w) => {
    const { points, angles } = across(needleAt(w), start, handAt, smooth(1.3, 1.6, w)), leave = points.at(-1);
    return { angles, points, keys: [from, ...[0.35, 0.7].map((t) => mix(start, points[0], t)), ...points, ...[0.12, 0.24].map((t) => strand(leave, handAt, t)), ...leading(leave, 0.36, handAt, ball)].map(deep) };
  };
  if (v <= 2) return straight(v).keys;
  const { angles, points } = straight(2), [a, b, s] = angles ?? [280, 380, 0.8];
  const [first, last] = keyframe([[2, a, b], [2.65, 262, 480], [3, 282, 558], [4, 335, 565]], v), [back] = keyframe([[2, s], [2.65, 0.6], [3, 0.56], [4, 0.63]], v);
  const landing = smooth(3, 4, v);
  const round = (at, i, from, to, back) => {
    const centre = add(at.tip, at.dir, -back);
    centre[1] -= (NEEDLE - needleRadius(back)) * landing; // as in making(), but this loop is not loose any more: it is pulled tight at the same time
    return ring(at, centre, lerp(from, to, RING_KEYS[i]), 1, RING, 0.1 * smooth(2.4, 3, v));
  };
  // It lay across the needle at a slant. That goes away while the needle takes it along.
  const loop = RING_KEYS.map((_, i) => deep(add(round(needle, i, first, last, back), add(points[i], round(needleAt(2), i, a, b, s), -1), 1 - smooth(2, 2.6, v))));
  const leave = loop.at(-1), tail = (p) => leading(p, 0, handAt, ball);
  const wrapped = [from, ...[0.35, 0.7].map((t) => deep(mix(start, loop[0], t))), ...loop, ...[0.12, 0.24].map((t) => deep(strand(leave, handAt, t))), ...leading(leave, 0.36, handAt, ball)];
  return comingOut(v, wrapped, from, pose, foot, loop, tail, { size: 1 });
}

// ── THE TAIL ────────────────────────────────────────────────────────────────

/** Along a list of points, with their lengths. */
function lengths(points) {
  const at = [0];
  for (let i = 1; i < points.length; i++) at.push(at[i - 1] + Math.hypot(...add(points[i], points[i - 1], -1)));
  return at;
}

const RINGS = 12; // points for each time that it goes round something
/** How far the needle opens the loop that it goes into, 0..1. */
const opened = (v) => smooth(0.15, 0.8, v) * (1 - 0.35 * smooth(2.9, 3.2, v));

/**
 * Round the thumb: up behind it from the last stitch, over the top, and down in front of it to the hand that holds the tail. That hand is
 * further to the left, so in front the yarn slants down along the thumb.
 */
function roundThumb(v, thumb, foot, pose) {
  const open = opened(v), of = (a, b) => lerp(a, b, open);
  return [
    flatten(hang([0.5, foot - ROW, -DEPTH], pose)),
    flatten(hang([of(0.42, 0.46), foot - 0.1, of(0.12, 0.06)], pose)),
    [of(0.1, 0.22), of(-0.12, -0.2), of(-0.24, -0.6)],
    ...RING_KEYS.map((t) => inFrame(thumb, [lerp(of(145, 160), 388, t), FINGER + 0.2, lerp(0.5, of(0.85, 0.95), t)])),
    [of(-0.52, -0.7), -0.66, 0.74], [of(-0.6, -0.74), -1.16, 0.78],
  ];
}
/** The ring that the slip knot is made of, lying in front of the yarn from the ball. */
let laid = null;
const circle = () => laid ??= Array.from({ length: RINGS }, (_, i) => {
  const angle = (-52 + (296 * i) / (RINGS - 1)) * DEG, t = i / (RINGS - 1);
  return [-0.08 + 0.72 * Math.cos(angle), -0.42 + 0.78 * Math.sin(angle), lerp(-0.12, 0.34, smooth(0.1, 0.9, t))];
});
function openRing(v, foot, pose) {
  const open = opened(v);
  return circle().map((p, i) => (i ? add(p, [0, 0, i < RINGS / 2 ? -0.35 : 0.2], open * Math.sin(Math.PI * i / (RINGS - 1))) : flatten(hang([0.5, foot - ROW, DEPTH], pose))));
}

/** From the loop to the hand that holds the tail. There are enough points for one more loop, and the way from there. */
const BEYOND = 6;
const toPalm = (from, palm, n = RINGS + BEYOND) => Array.from({ length: n }, (_, i) => mix(from, palm, (i + 1) / n));

/** Being laid, 0..1: so much of the ring lies there already. The rest hangs from the fingers that lay it. */
function laying(p, points) {
  const at = lengths(points), end = at[RINGS - 1], here = p * end, held = sampleAt(points, at, here);
  return points.map((q, i) => (at[i] <= here ? q : mix([held[0] + 0.05 * Math.sin(at[i] - here), held[1] - (at[i] - here), held[2] + 0.34 * smooth(0, 0.5, at[i] - here)], q, smooth(0.8, 1, p))));
}
function sampleAt(points, at, d) {
  let i = 1;
  while (i < points.length - 1 && at[i] < d) i++;
  return mix(points[i - 1], points[i], Math.min(1, Math.max(0, (d - at[i - 1]) / (at[i] - at[i - 1] || 1))));
}

// ── ALL OF IT ───────────────────────────────────────────────────────────────

const EMPTY = { tip: [-60, 0, 0], dir: [1, 0, 0] }; // no finger there
/** From 0..4 through a stitch, to the moment of the poses above. The needle goes into a ring and behind the yarn in one movement. */
function moment(u, done) {
  const i = Math.min(3, Math.floor(u)), t = pace((done ? MOVES.long : MOVES.knot)[i], u - i);
  return done ? { v: i + t, lay: 1 } : i === 0 ? { v: 0, lay: t } : { v: i === 1 ? 2 * t : i + t, lay: 1 };
}

/**
 * The same as picture() in paths.js, and it is that function that calls this one.
 * @param work { stitches: how many there will be, done: how many are on the needle, above: their sizes }
 */
export function longPicture(work, u, turn) {
  const { stitches: n, done, above: made } = work, all = done === n, knot = done === 0, last = done === n - 1;
  const { v, lay } = all ? { v: 0, lay: 1 } : moment(u, done), shift = smooth(3, 4, v) * 0.5 + Math.max(0, v - 3) * 0.5;
  holdYarn(all ? 0 : 0.8 * (last ? 1 - smooth(3.12, 4, v) : 1), 0);
  const right = needleAt(v, knot ? 1 - smooth(0, 0.5, v) * (lay < 1 ? 0 : 1) : 0), flat = needles(0, turn.neutral).right;
  if (all) Object.assign(right, flat);
  // The fabric hangs as in knitting, although there is no left needle. The slip knot lies still until it is on the needle.
  const rest = needles(0), hung = knot ? { tip: mix(rest.right.tip, right.tip, smooth(3.4, 4, v)), dir: unit(mix(rest.right.dir, right.dir, smooth(3.4, 4, v))) } : right;
  const pose = { left: rest.left, right, shift, neutral: turn.neutral, level: 1, hangLeft: drape(rest.left), hangRight: drape(hung) };
  const high = -DROP + ROW, xOf = (col) => done + shift - col;

  // The fingers come when the slip knot is made, and go when the last loop is.
  const there = all ? 0 : knot ? smooth(3.55, 4, v) : last ? 1 - smooth(3.2, 3.7, v) : 1;
  const thumb = thumbAt(knot ? Math.max(3.6, v) : v, all ? 0 : knot ? smooth(3.25, 3.6, v) : last ? 1 - smooth(3.22, 3.6, v) : 1), finger = fingerAt(there);

  // The yarn from the ball: the loops on the needle, and the one that is made.
  const toWork = ([x, y, z]) => {
    const [c, s] = [Math.cos(turn.angle), Math.sin(turn.angle)];
    return [0.5 + (x - 0.5) * c - z * s, y, (x - 0.5) * s + z * c];
  };
  const leaves = all ? 1 : last ? smooth(3.12, 4, v) : 0, swing = (a, b, high) => toWork(mix(mix(a, high, leaves), mix(high, b, leaves), leaves)), handAt = toWork(mix(HOLD, HAND, leaves)), ball = swing(OFF, ballAt(0), ABOVE);
  const lit = (keys) => keys.map((p) => [p[0], p[1], p[2], p[3], 1]), foot = hang([shift + 0.5, high, -DEPTH], pose);
  const [begin, side] = startEdge(pose, xOf(0), high, 1, false), settle = smooth(3, 3.9, v), above = knot ? lit([begin, mix(deep(strand(begin, handAt, 0.06)), side, settle)]) : [begin, side];
  for (let col = 0; col < done; col++) above.push(...focus(live(right, xOf(col), high, 1, made[col].size, pose), col === done - 1 ? 1 - smooth(0.1, 0.8, u) : 0));
  const from = knot ? mix(deep(strand(begin, handAt, 0.1)), foot, settle) : foot;
  above.push(...lit(all ? waiting(flatten(from), handAt, ball) : newLoop(v, from, pose, high, handAt, ball)));
  above.push([...deep(swing(add(OFF, unit(FINGER_WAY), -7), add(ballAt(0), [0.02, 0.05, 0]), add(ABOVE, [-1, 4, 0]))).slice(0, 4), 1]); // on a wide screen you see further than that

  // The tail: the edge below those loops, then the loop round the thumb, and on to the hand.
  const crossed = (x) => finished(x, high - ROW, 1, 1, pose, CROSSED), end = (x) => LOOSE_END.map(([dx, y, z]) => hang([x - 0.5 + dx, high - ROW + y, z], pose));
  const below = [hang([xOf(0) + 0.5, high - ROW, DEPTH], pose)];
  for (let col = 0; col < done; col++) below.push(...crossed(xOf(col)).slice(col ? 0 : 1));
  if (all) below.push(...end(1));
  else {
    const loop = knot ? openRing(v, high, pose) : roundThumb(Math.min(v, 3), thumbAt(0), high, pose), palm = PALM;
    let now = loop, next = toPalm(loop.at(-1), palm);
    if (lay < 1) { const hanging = laying(lay, [...now, ...next]); [now, next] = [hanging.slice(0, RINGS), hanging.slice(RINGS)]; }
    if (v > 3) { // it closes round the foot of the new stitch, and the thumb picks up what comes after it
      const x = lerp(0.12, 1, shift), closed = crossed(x).map(flatten), w = smooth(3.12, 3.78, v), falls = Math.sin(Math.PI * w);
      now = loop.map((p, i) => add(mix(p, closed[i], w), [0, 0, i > 1 && i < 6 ? -0.4 : i >= 6 && i < 10 ? 0.25 : 0], falls));
      next = toPalm(now.at(-1), palm);
      if (last) {
        const loose = end(shift).map(flatten), at = lengths(loose), drop = smooth(3.3, 4, v);
        next = next.map((p, i) => mix(p, sampleAt(loose, at, (at.at(-1) * i) / (next.length - 1)), drop));
      } else {
        const up = roundThumb(0, thumb, high, pose), on = smooth(3.62, 3.86, v);
        up[0] = flatten(crossed(x - 1)[0]);
        up.push(...toPalm(up.at(-1), palm, BEYOND));
        next = next.map((p, i) => mix(p, up[i], on));
      }
    }
    const quiet = 1 - smooth(3.2, 3.95, v), looked = (full) => (p) => [...p.slice(0, 3), p[2] * 0.3, full]; // what has been made is not what we look at any more
    below.push(...now.map(looked(quiet)), ...next.map(looked(last ? quiet : 1)));
  }

  // Both pieces are one yarn: let them overlap a little, so that you do not see where they meet.
  const corner = flatten(below[0]), full = knot ? 1 : 0, next = above.find((p) => Math.hypot(...add(p, corner, -1)) > 0.05);
  below[0] = [...corner, below[0][3], full];
  below.unshift([...add(corner, unit(add(next, corner, -1)), 0.4), below[0][3], full]);

  return {
    needles: { left: EMPTY, right }, long: true, hook: null,
    fingers: { thumb, finger, there },
    hang: { left: pose.hangLeft, right: pose.hangRight },
    centre: done + shift - (n - 1) / 2,
    parting: { below: v < 3.2 ? PARTING.below(0) : PARTING.none, above: PARTING.none },
    shift, low: high, below, above, seam: corner,
  };
}

/** What the thumb drags, see handle() in paths.js. */
export function longHandle(route, t) {
  if (route === 'loop') { const at = lengths(circle()); return add(sampleAt(circle(), at, t * at.at(-1)), [0, 0, 0.1]); }
  if (route === 'snug' || route === 'knot') return mix([-0.1, -0.55, 0.6], [-0.75, -2.15, 0.8], t); // the tail is pulled down
  const v = { under: t, dip: 2 * t, catch: 1 + t }[route] ?? 2 + t;
  return needleAt(v, route === 'dip' ? 1 - smooth(0, 0.5, v) : 0).tip;
}
