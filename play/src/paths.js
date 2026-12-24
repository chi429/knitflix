// Where the needles and the yarn are at every instant. Plain maths, no 3D library.
//
// 1 unit = the width of one stitch. x points right, y up, z towards the knitter.
// The stitch being made is at x = 0. Finished stitches sit on the right needle at
// x = 1, 2, 3..., stitches still to knit on the left needle at x = -1, -2, -3...
// The yarn is described by KEYS points per stitch; yarn.js draws a smooth thread through them.
//
// `side` is +1 for a row worked on the side facing us and -1 for the row before it,
// which was worked on the other side and is seen from behind. That alternation is
// what makes garter stitch.
//
// A purl stitch is a knit stitch seen from behind. Its yarn runs the same way along the row, and it
// sits on the needle the same way, but its loop comes through to the back: `face` is the side on which
// it looks like a V, +1 = towards us.
//
// Lace (`how`, see stitches.js): a `two` pulls the tops of two loops together, so the second one leans over to the first.
// The place it leaves is the hole. The `yo` above it is only an arch: there is no loop for its legs to come out of.

import { LOOSE, AIRY, FABRICS, rowIn } from './stitches.js';
import { CLOCKS } from './pace.js';
import { longPicture, longHandle } from './longtail.js'; // and that one uses this file: see there

export const KEYS = 12;
export const NEEDLE = 0.34;       // needle radius
export const YARN = 0.19;         // yarn radius
export let ROW = 0.54;            // height of the row that is being knitted, from the feet of the one below it to its own
export const TAPER = 1.15;        // length of the needle's point
export const RING = NEEDLE + YARN + 0.01;
const NECK = 0.2;                 // how far a loop narrows at its neck
export const DEPTH = 0.21;               // how far the yarn weaves in front and behind
export const DROP = 1.15;                // from a needle down to the feet of its stitches
const DEG = Math.PI / 180;

/** How high a row is. Ridges draw the rows together. A fabric with columns of knit stitches has taller ones. */
export const HEIGHT = { garter: 0.54, stockinette: 0.7, rib: 0.7, moss: 0.6, doubleMoss: 0.65, blocks: 0.68, diamond: 0.7, heart: 0.7, lace: 0.7 };
/** A chart of your own says it itself. */
export const high = (name) => HEIGHT[name] ?? FABRICS[name].high;
/** Half the height of a finished loop: it reaches into the row above it, which is so high. */
const loopIn = (row) => row - 0.12;
/** How high is row `r` of a piece of `n` stitches? `parts`: see rowIn(). Where one fabric follows another, that depends on how many stitches look like the one they were made in. */
export function rowHeight(parts, r, n) {
  const [fabric, own] = rowIn(parts, r), [under, ownUnder] = rowIn(parts, r - 1);
  if (r < 2 || fabric === under) return high(fabric);
  let same = 0;
  for (let c = 0; c < n; c++) if (FABRICS[fabric].at(own, c, n) === FABRICS[under].at(ownUnder, c, n)) same++;
  return HEIGHT.garter + (HEIGHT.stockinette - HEIGHT.garter) * (same / n);
}
/** And how far are its feet above those of the cast-on? */
export const heightOf = (parts, r, n) => parts.reduce((sum, [from, fabric], i) => {
  const rows = Math.min(r + 1, parts[i + 1]?.[0] ?? Infinity) - from; // so many of them are in this part
  return rows > 0 ? sum + rowHeight(parts, from, n) + (rows - 1) * high(fabric) : sum;
}, 0);

let heights = () => HEIGHT.garter; // how high is the row that is so many rows below the one being knitted?
/** Row `row` is on the needles now: from here on, everything is drawn as it hangs from that. */
export function setRow(parts, row, n) {
  heights = (down) => rowHeight(parts, row - down, n);
  ROW = heights(0);
}
/** One fabric all the way. */
export const setFabric = (name) => setRow([[1, name]], 1);
/** From the feet of the row on the left needle to those of the row so many rows below it. */
export const depth = (down) => { let sum = 0; for (let i = 1; i <= down; i++) sum += heights(i); return sum; };

export const add = (a, b, t = 1) => [a[0] + b[0] * t, a[1] + b[1] * t, a[2] + b[2] * t];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = (a) => { const n = Math.hypot(...a); return [a[0] / n, a[1] / n, a[2] / n]; };
export const lerp = (a, b, t) => a + (b - a) * t;
export const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
export const smooth = (lo, hi, v) => {
  const t = Math.min(1, Math.max(0, (v - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
};

/** Value at time u from a list of [time, value...] keyframes, without stopping dead at each one. */
export function keyframe(frames, u) {
  let i = 0;
  while (i < frames.length - 2 && u > frames[i + 1][0]) i++;
  const [a, b] = [frames[i], frames[i + 1]];
  const t = Math.min(1, Math.max(0, (u - a[0]) / (b[0] - a[0])));
  return mix(a.slice(1), b.slice(1), lerp(t, t * t * (3 - 2 * t), 0.6));
}

// The poses below say where everything is. How fast it gets there is another matter: from one to the next can be a long way, or a
// short one. So every movement has a clock (pace.js), that takes it through its poses at an even speed.
/** When a movement is `progress` done (0..1), which moment of its poses is that? */
export function pace(route, progress) {
  if (route === 'back') return 1 - pace('front', 1 - progress);
  const clock = CLOCKS[route];
  if (!clock) return progress;
  const at = Math.min(1, Math.max(0, progress)) * (clock.length - 1), i = Math.min(clock.length - 2, Math.floor(at));
  return lerp(clock[i], clock[i + 1], at - i) / 1000;
}
/** The same for a whole stitch, u 0..4. */
function paced(u, { cast, purl, how, wrong }) {
  const i = Math.min(3, Math.floor(u)), move = ['in', wrong ? 'miswrap' : 'wrap', 'pull', cast ? 'place' : 'off'][i];
  return i + pace(how === 'yo' ? how : how === 'two' && !i ? 'inTwo' : purl ? `${move}P` : move, u - i);
}

/** A finger is thicker than a needle, and its end is round. In longtail.js one takes the place of the left needle. */
export const FINGER = 0.36;
export const fingerRadius = (s) => (s <= 0 ? 0 : s < FINGER ? Math.sqrt(FINGER * FINGER - (FINGER - s) ** 2) : FINGER);
const radiusOf = (needle, s) => (needle.finger ? fingerRadius(s) : needleRadius(s));
/** Needle radius at distance s from the tip. */
export function needleRadius(s) {
  if (s <= 0) return 0;
  return NEEDLE * Math.min(1, 0.22 + 0.78 * Math.sin(Math.min(1, s / TAPER) * Math.PI / 2)) * Math.min(1, Math.sqrt(s / 0.07));
}

// ── NEEDLES ─────────────────────────────────────────────────────────────────

const LEFT = { slope: 0.36, tip: 0.55 };
//                 u     tip x  y      z      direction towards the tip
const RIGHT_POSE = [
  [0.00, 0.40, -0.16, 0.50, -1.00, 0.30, 0.12],   // resting in front
  [0.40, 0.12, -0.46, 0.42, -0.85, 0.44, -0.26], // at the opening of the loop
  [0.70, -0.50, -0.05, -0.80, -0.74, 0.46, -0.52], // coming out behind the left needle
  [1.00, -1.78, 0.96, -1.66, -0.68, 0.53, -0.52], // through it, well out behind the left needle
  [2.00, -1.74, 1.00, -1.68, -0.67, 0.54, -0.53],
  [2.33, -1.03, -0.42, -1.38, -0.73, 0.21, -0.74], // dipping, well clear of the left needle
  [2.65, -0.88, -0.53, -0.54, -0.89, 0.31, -0.38], // drawing back, new loop in the opening
  [2.83, -0.38, -0.73, 0.07, -0.97, 0.13, -0.07], // under the left needle
  [3.00, -0.42, -0.42, 0.62, -0.95, 0.33, 0.10], // out in front, carrying the new loop
  [4.00, 0.40, -0.16, 0.50, -1.00, 0.30, 0.12],
];

// Purling: the tip goes in behind the front of the loop and comes out in front of the left needle; later it takes the new loop to the back.
const RIGHT_POSE_PURL = [
  [0.00, 0.40, -0.16, 0.50, -1.00, 0.30, 0.12],
  [0.22, 0.66, -0.46, 0.14, -0.97, 0.34, -0.02], // round the front of the loop
  [0.45, 0.26, -0.52, -0.30, -0.86, 0.44, 0.24], // behind it
  [0.70, -0.46, -0.08, 0.66, -0.74, 0.46, 0.50], // coming out in front of the left needle
  [1.00, -1.62, 0.92, 1.44, -0.68, 0.53, 0.50],
  [2.00, -1.58, 0.96, 1.46, -0.67, 0.54, 0.51],
  [2.33, -1.03, -0.42, 1.30, -0.73, 0.21, 0.70], // dipping, well clear of the left needle
  [2.65, -0.88, -0.53, 0.54, -0.89, 0.31, 0.38], // drawing back, new loop in the opening
  [2.83, -0.38, -0.73, -0.07, -0.97, 0.13, 0.07], // under the left needle
  [3.00, -0.42, -0.42, -0.62, -0.95, 0.33, -0.10], // out at the back, carrying the new loop
  [3.40, 0.42, -0.44, -0.55, -0.97, 0.30, -0.07], // out of the way of the old loop, which slips off in front of it
  [3.80, 0.40, -0.10, -0.10, -0.99, 0.30, 0.04],  // and then it comes forward, over that loop
  [4.00, 0.40, -0.16, 0.50, -1.00, 0.30, 0.12],
];

// Two loops at once: the tip passes in front of the first one, goes into the second, and through both.
const RIGHT_POSE_TWO = [
  [0.00, 0.40, -0.16, 0.50, -1.00, 0.30, 0.12],
  [0.16, 0.16, -0.40, 0.66, -0.97, 0.32, 0.06],
  [0.34, -0.08, -0.55, 0.66, -0.93, 0.36, -0.04],  // in front of the first loop
  [0.50, -0.28, -0.56, 0.40, -0.86, 0.44, -0.24],  // at the opening of the second
  [0.66, -0.60, -0.26, -0.30, -0.79, 0.46, -0.40],
  [0.80, -0.95, 0.06, -0.92, -0.74, 0.46, -0.52],  // coming out behind the left needle
  ...RIGHT_POSE.filter(([u]) => u >= 1),
];

export function needles(u, neutral = 0, purl = false, two = false) {
  const open = smooth(0.2, 1, u) * (1 - smooth(2.4, 3, u)); // the left needle helps
  const slope = LEFT.slope + 0.12 * open;
  const left = {
    tip: [LEFT.tip, slope * (LEFT.tip + 0.6) - 0.05 * open, -0.05 + (purl ? -0.16 : 0.16) * open],
    dir: unit([1, slope, -0.08]),
  };
  const pose = keyframe(purl ? RIGHT_POSE_PURL : two ? RIGHT_POSE_TWO : RIGHT_POSE, u);
  // `neutral` is the left needle seen from behind, ready for turning the work.
  const flat = [1 - LEFT.tip, LEFT.slope * (LEFT.tip + 0.6), 0.05, -1, LEFT.slope, 0.08];
  const at = mix(pose, flat, neutral);
  return { left, right: { tip: at.slice(0, 3), dir: unit(at.slice(3)) } };
}

/** A yarn over: the tips part, the yarn goes round the right one, and they come together again. */
function apart(u) {
  const { left, right } = needles(0), part = smooth(0, 0.22, u) * (1 - smooth(0.74, 1, u));
  return { left: { tip: add(left.tip, left.dir, -0.95 * part), dir: left.dir }, right: { tip: add(right.tip, [-0.12, -0.02, 0.05], part), dir: right.dir } };
}

// Casting on: the new loop is lifted (`rise`), and the left needle draws back to let it in front, then goes through it.
const PLACE_LEFT = [[3, 0.55], [3.3, -0.35], [3.45, -0.35], [3.75, 0.55], [4, 0.55]]; // x of its tip
const PLACE_RIGHT = [
  [3.00, -0.42, -0.42, 0.62, -0.95, 0.33, 0.10],
  [3.35, -0.26, 0.21, 0.32, -0.68, 0.45, -0.42],
  [3.60, -0.12, 0.46, -0.02, -0.60, 0.42, -0.62], // both needles are in the loop
  [3.82, 0.46, 0.02, 0.66, -0.92, 0.36, 0.06],    // drawn out again, towards us
  [4.00, 0.40, -0.16, 0.50, -1.00, 0.30, 0.12],
];
function placing(u) {
  const x = keyframe(PLACE_LEFT, u)[0], { slope } = LEFT;
  const dir = unit([1, slope, -0.08]), at = keyframe(PLACE_RIGHT, u);
  return {
    left: { tip: [x, slope * (x + 0.6), -0.05 - 0.08 * (x - LEFT.tip)], dir },
    right: { tip: at.slice(0, 3), dir: unit(at.slice(3)) },
  };
}

// Binding off: the left needle reaches into the older loop, lifts it over the newer one and lets go.
//                w     tip x  y      z      direction towards the tip
const OVER_LEFT = [
  [0.00, 0.55, 0.414, -0.05, 1, 0.36, -0.08],
  [0.14, 0.95, 0.55, 0.95, 1, 0.20, -0.10],  // in front of the newer loop
  [0.30, 2.22, -0.05, 1.10, 1, 0.00, -0.12], // under the front of the older one
  [0.40, 2.20, 0.30, 1.15, 1, 0.08, -0.10],
  [0.50, 1.95, 0.84, 1.00, 1, 0.20, -0.04],  // lifted
  [0.72, 0.52, 0.70, 0.72, 1, 0.32, 0.06],   // over the other loop and past the tip
  [0.84, 0.36, 0.50, 0.30, 1, 0.36, 0.02],   // and out of it
  [1.00, 0.55, 0.414, -0.05, 1, 0.36, -0.08],
];
const OVER_RIGHT = [
  [0.00, 0.40, -0.16, 0.50, -1.00, 0.30, 0.12],
  [0.30, 0.34, 0.06, 0.34, -1.00, 0.18, -0.10],
  [0.60, 0.40, 0.02, 0.34, -1.00, 0.18, -0.10],
  [1.00, 0.40, -0.16, 0.50, -1.00, 0.30, 0.12],
];
export const REACH = 0.3;  // up to here the left needle only gets into place
const HOOK = 0.3;          // how far behind its tip it holds the loop
function passing(w) {
  const [l, r] = [keyframe(OVER_LEFT, w), keyframe(OVER_RIGHT, w)];
  return { left: { tip: l.slice(0, 3), dir: unit(l.slice(3)) }, right: { tip: r.slice(0, 3), dir: unit(r.slice(3)) } };
}

/** Point on the needle's centre line at a given x. */
export function onNeedle(needle, x) {
  return add(needle.tip, needle.dir, (x - needle.tip[0]) / needle.dir[0]);
}

/** The fabric hangs from both needles, so it follows them. Same formula in yarn.js for the GPU. */
export function drape(needle) {
  const [ky, kz] = [needle.dir[1] / needle.dir[0], needle.dir[2] / needle.dir[0]];
  return [needle.tip[1] - ky * needle.tip[0] - LEFT.slope * 0.6, ky, needle.tip[2] - kz * needle.tip[0], kz];
}

export const BEND = [-1.5, 2.5];   // the fabric passes from one needle to the other over this stretch

export function hang([x, y, z], pose) {
  const [l, r] = [pose.hangLeft, pose.hangRight];
  const w = smooth(...BEND, x); // 0 = follows the left needle, 1 = the right one
  return [
    x,
    y + lerp(l[0] + l[1] * x, r[0] + r[1] * x, w) - ROW * lerp(w, pose.level, pose.neutral), // the right side is one row longer
    z + lerp(l[2] + l[3] * x, r[2] + r[3] * x, w),
    z, // kept for shading: yarn at the back of the fabric is darker
    0, // 1 = part of the stitch being made
  ];
}

// ── ONE STITCH ──────────────────────────────────────────────────────────────

/** Point on a loop round a needle. angle 0 = the side the row was worked from, 90 = over the top. */
export function ring(needle, centre, angle, side, radius = RING, slant = 0) {
  const front = unit(add([0, 0, 1], needle.dir, -needle.dir[2]));
  const e1 = front.map((v) => v * side);
  const e2 = cross(needle.dir, e1);
  const [c, s] = [Math.cos(angle * DEG), Math.sin(angle * DEG)];
  let p = add(add(centre, e1, radius * c), e2, radius * s);
  if (slant) p = add(p, needle.dir, (side * slant * c) / needle.dir[0]);
  return p;
}

/** Near the thin point of a needle a loop still has its full size, so it hangs a little lower. */
function ringCentre(needle, x) {
  const c = onNeedle(needle, x);
  const s = (needle.tip[0] - x) / needle.dir[0];
  return [c[0], c[1] - (NEEDLE - radiusOf(needle, s)), c[2]];
}

/** How big the ring of a loop is. A loose one hangs down from the needle; a tight one cannot get smaller than it. */
const slack = (size) => Math.max(0.96, 1 + (size - 1) * 0.9);

export const RING_KEYS = [0, 1, 2, 3, 4, 5, 6].map((i) => i / 6);
export const deep = (p) => (p.length === 5 ? p : [p[0], p[1], p[2], p[2], 0]);
export const focus = (keys, amount) => keys.map((p) => [p[0], p[1], p[2], p[3], amount]);
export const flatten = (p) => p.slice(0, 3);

// The last number of a point says how much it is part of what we look at: its colour is full, and the yarn there is
// under tension. Below 0: full colour in any case, and the tension is 1 more than the number.
const LIT = -1;
const tension = (f) => (f < 0 ? 1 + f : Math.min(1, f));
/** How full the colour is, 0..1. */
export const strength = (f) => (f < 0 ? 1 : f);

// A loop with an extra wrap goes round twice; the two rounds lie side by side along the needle.
const TWICE = Array.from({ length: 14 }, (_, i) => i / 13), PITCH = 0.42;
/** Along the needle (towards +x), for a point `t` of the way round. */
const beside = (t, extra, side) => side * (0.5 - t) * PITCH * extra;

/**
 * A stitch waiting on a needle. `open` 0..1 = pushed apart by the other needle, which comes from the front, or
 * from behind (`from` -1) for a purl stitch.
 * `like` { kind, extra, flip, purl, how, to }: turned = back to front, until `flip` is 1; double = `extra` 1..0 more round.
 * `to`: it was pushed along the needle by so much; its feet stay where they are.
 */
export function live(needle, x, foot, side, size, pose, open = 0, back = 0, like = {}, from = 1) {
  const face = like.purl ? -side : side, purled = from < 0;
  const turned = like.kind === 'turned', extra = like.kind === 'double' ? like.extra ?? 1 : 0, arch = like.how === 'yo';
  const to = like.to ?? 0, c = ringCentre(needle, x - back + to), loose = slack(size);
  c[1] -= RING * (loose - 1);
  const leg = lerp(arch ? 0.34 : 0.2 * Math.min(size, 1.3), 0.53, open);
  const low = lerp(arch ? 0.46 : 0.26, 0.44, open);
  const top = to * lerp(0.1, 1, open), bottom = to * 0.3 * open;
  const behind = arch ? lerp(-1.6, 1, open) : 1; // an arch comes up in front and goes down behind, with nothing to go through
  const y2 = lerp(foot + 0.4, -0.28, open);
  // Both changes happen while the needle is drawn back (see makingRoom).
  const flip = smooth(0.24, 0.7, like.flip ?? 0), more = smooth(0.3, 0.76, extra);
  const mirror = turned ? -1 : 1; // back to front: the leg that was behind is now in front
  // Purling into one that sits back to front, the needle passes behind its left leg, which is in front, and before its right one.
  const crossed = purled && turned, hooks = purled && !turned ? 1 : -1;
  const z2 = lerp(mirror * side * DEPTH, crossed ? 0.95 : 0, open);
  const start = lerp(-25, crossed ? 10 : purled ? -40 : -50, open), end = lerp(205, crossed ? 220 : purled ? 172 : 268, open);
  const once = (t) => {
    const angle = lerp(start, end, t);
    return ring(needle, c, turned ? 180 - angle : angle, side, RING * loose, lerp(0.1, 0.26, open) * mirror);
  };
  const twice = (t) => {
    const angle = lerp(start, end + 360, t), p = ring(needle, add(c, needle.dir, beside(t, 1, side) / needle.dir[0]), angle, side, RING * loose, 0);
    // Halfway, the yarn goes under the needle, and under the other one too when that comes in.
    const under = open * smooth(0, 1, -Math.sin(angle * DEG)) * smooth(0.2, 0.35, t) * (1 - smooth(0.65, 0.8, t));
    // When purling, that one lies in front of the left needle: go round the front of it as well.
    const round = purled ? 0.42 * open * smooth(130, 190, angle) * (1 - smooth(230, 290, angle)) : 0;
    return [p[0], p[1] - 0.55 * under, p[2] - 0.28 * from * under + round];
  };
  const keys = [
    hang([x + side * 0.5, foot, -face * DEPTH], pose),
    hang([x + bottom + side * low, foot + 0.15, face * DEPTH * 0.5 * (arch ? lerp(0.2, 1, open) : 1)], pose),
    hang([x + top + side * leg, y2, z2], pose),
    ...(extra > 0 ? TWICE.map((t) => deep(more === 1 ? twice(t) : mix(once(t), twice(t), more))) : RING_KEYS.map((t) => deep(once(t)))),
    // when pushed apart, this leg hooks behind the needle that comes in, or in front of it when purling
    hang([x + top - side * lerp(leg, 0.6, open), lerp(y2, -0.36, open), lerp(mirror * z2 * (arch ? -1 : 1), 0.52 * hooks, open)], pose),
    hang([x + bottom - side * low, foot + 0.16, lerp(face * DEPTH * 0.5 * behind, 0.36 * hooks, open)], pose),
  ];
  if (!flip) return keys;
  // Turned about the vertical: the right leg passes on the right, the left one on the left.
  const well = live(needle, x, foot, side, size, pose, open, back, { purl: like.purl, to }, from), [cx, , cz] = c;
  return keys.map((p, i) => {
    const q = mix(p, well[i], flip), way = i < KEYS / 2 ? side : -side;
    if (i === KEYS / 2) return q;
    const angle = (v) => Math.atan2(v[2] - cz, way * (v[0] - cx)), far = (v) => Math.hypot(v[0] - cx, v[2] - cz);
    const [a, r] = [lerp(angle(p), angle(well[i]), flip), lerp(far(p), far(well[i]), flip)];
    return [cx + way * r * Math.cos(a), q[1], cz + r * Math.sin(a), q[3], q[4]];
  });
}

/** Two loops that are knitted together: how far each one (`mate` = the second) is pushed along the left needle, from its place at `x`. */
function together(u, x, mate) {
  const close = smooth(0.02, 0.5, u), leave = smooth(3, 3.7, u); // they slide together, and later off the tip together
  const at = mate ? lerp(lerp(-1, -0.36, close), LEFT.tip + 0.26, leave) : lerp(0.14 * close, LEFT.tip + 0.38, leave);
  return at - x;
}

const LONG = 1.55; // how big a loop gets when an extra wrap is let go into it

/**
 * A finished stitch, held by the row above it. Its foot is behind and its legs in front. Where its top goes depends on
 * the stitch that was made in it: `flat` = one that looks the same from this side, which comes out over the top of the
 * loop, as in a column of knit stitches. Otherwise the top is pushed to the front: the ridge of garter stitch.
 * `like` { kind, up, purl, flat }: a turned one has its legs crossed, a double
 * one is long and loose. A gap is only a rung: the yarn runs straight past, until it is pulled `up` into a loop.
 * `aside`: moved over by a ladder next to it, see spread(). `lit`: in full colour. `behind`: turned, and the first of the two legs that cross lies behind.
 * `lean`: its top is pulled over to a loop beside it, by a `two`; `before` = and lies so far in front of the other one, seen from the other side.
 * `into`: how high the row above it is.
 */
export function finished(x, foot, side, size, pose, like = {}, into = ROW) {
  const { kind, lean = 0, before = 0 } = like, up = kind === 'gap' ? like.up ?? 0 : 1, face = like.purl ? -side : side, arch = like.how === 'yo';
  if (kind === 'double') size = LONG;
  return Array.from({ length: KEYS }, (_, k) => {
    const t = (k / KEYS) * 2 * Math.PI, neck = Math.sin(2 * t);
    let across = arch ? 0.5 * Math.cos(t / 2) : 0.5 - k / KEYS - NECK * size * neck, z = -Math.cos((like.flat ? 2 : 3) * t);
    if (kind === 'turned') {
      const half = Math.min(k, KEYS - k) / (KEYS / 2), over = smooth(0.12, 0.62, half); // 0 at the foot, 1 at the top
      across = lerp(across, -across * 1.15, over);
      z += (k < KEYS / 2 ? 0.9 : -0.9) * (like.behind ? -1 : 1) * Math.sin(Math.PI * Math.min(1, half * 1.4));
    }
    if (up < 1) { across = lerp(0.5 - k / KEYS, across, up); z = lerp(-1, z, up); }
    const sag = kind === 'gap' ? 0.05 * (1 - up) * Math.sin(t / 2) : 0;
    const high = (1 - Math.cos(t)) / 2;
    const p = hang([x + side * (across + (like.aside ?? 0) + lean * high), foot + 2 * loopIn(into) * size * high * up - sag, face * DEPTH * z - side * before * high], pose);
    if (like.lit) p[4] = LIT;
    return p;
  });
}

/** Two loops that are knitted together: how their tops move. The second one leans far over, and lies in front. */
const FIRST = { lean: 0.1, before: -0.07 }, SECOND = { lean: -0.8, before: 0.15 };
/** Rows as they are stored: is each stitch of `row` flat, and does it lean, with `above` the row that was knitted into it, from the other side? See finished(). */
export const interlock = (row, above) => row.map((s, i) => {
  const at = row.length - 1 - i, { how } = above[at] ?? {}, on = above[how === 'yo' ? at - 1 : at]; // the loop below a yarn over went into the stitch before it
  if (!on) return s;
  const flat = !!s.purl !== !!on.purl;
  return flat || how ? { ...s, ...(flat && { flat }), ...(how === 'two' ? FIRST : how === 'yo' ? SECOND : {}) } : s;
});

/** Where a stitch was dropped, the ones beside it give way, so the ladder stands open. Beside a hole in lace too: at the `yo`, and at the loop that leans away below it. */
const GIVE = [0, 0.26, 0.12], GIVE_HOLE = [0, 0.12, 0];
const opens = (s) => (s?.kind === 'gap' ? GIVE : s?.how === 'yo' || s?.lean === SECOND.lean ? GIVE_HOLE : null);
function spread(row) {
  if (!row.some(opens)) return row;
  return row.map((s, i) => {
    let aside = 0;
    for (let d = 1; d < GIVE.length; d++) for (const way of [-1, 1]) {
      const other = row[i + way * d], give = opens(other);
      if (give) aside += way * give[d] * (1 - (other.up ?? 0)); // the row runs towards -side
    }
    return aside && s.kind !== 'gap' ? { ...s, aside } : s;
  });
}

/** A stitch that is bound off: its loop lies along the edge and goes round the neck of the next one. */
function bound(x, foot, side, size, pose, reach = 1) {
  const k = 0.9 + 0.1 * size, to = (dx, up, z) => hang([x + side * dx, foot + up, side * z], pose);
  return [
    to(0.5, 0, -DEPTH), to(0.3, 0.12, 0.02), to(0.16, 0.24 * k, 0.24),
    to(-0.2 * reach, 0.34 * k, 0.33), to(-0.62 * reach, 0.37 * k, 0.33), to(-1.02 * reach, 0.34 * k, 0.26),
    to(-1.24 * reach, 0.33 * k, 0),
    to(-1.02 * reach, 0.36 * k, -0.27), to(-0.6 * reach, 0.38 * k, -0.32), to(-0.12 * reach, 0.32 * k, -0.27),
    to(-0.1, 0.2 * k, -0.12), to(-0.3, 0.1, -0.16),
  ];
}

/** Binding off, 0..1: the older loop, from its place on the right needle over the newer one. */
function lifted(w, x, foot, size, pose) {
  const held = live(pose.right, x, foot, 1, size, pose), after = bound(x, foot, 1, size, pose);
  const { left, right } = pose, c = onNeedle(left, w < REACH ? 2.22 - HOOK : left.tip[0] - HOOK), loop = RING * 1.02;
  const near = onNeedle(right, Math.max(right.tip[0], Math.min(c[0] + 0.45, x)));
  // Its two legs stay either side of the right needle and of the loop it passes over.
  const past = smooth(0.54, 0.72, w), front = Math.max(near[2] + 0.8, c[2] + 0.2), rear = near[2] - 0.78;
  const legX = lerp(x, c[0], 0.5), legY = lerp(foot, c[1], 0.5) - 0.12;
  const end = lerp(-140, -198, smooth(0.5, 0.75, w)); // first over the right needle, later all the way round
  const onLeft = [
    held[0], mix(held[1], deep([legX + 0.5, legY - 0.3, front * 0.7]), 0.6), deep([legX + 0.1, legY, front]),
    ...RING_KEYS.map((t) => deep(ring(left, c, lerp(18, end, t), 1, loop))),
    deep([legX - 0.02, legY + 0.02, rear]), mix(held[11], deep([legX + 0.3, legY - 0.3, rear * 0.8]), 0.6),
  ];
  const grip = smooth(0.12, 0.28, w), fall = smooth(0.72, 1, w);
  return held.map((p, i) => mix(mix(p, onLeft[i], grip), after[i], Math.max(fall, past * 0.12)));
}

/** Casting on: the middle of the new loop while it is lifted onto the left needle, u 3..4. */
const RISE = [[3, 0.112, -0.605, 0.564], [3.32, 0.12, -0.02, 0.56], [3.5, 0.08, 0.2, 0.16], [3.72, 0, 0.18, -0.01], [4, 0, 0.05, -0.006]];
const rise = (u) => keyframe(RISE, u);
const swing = ([x, y, z], degrees) => { // about the vertical
  const [c, s] = [Math.cos(degrees * DEG), Math.sin(degrees * DEG)];
  return [x * c + z * s, y, z * c - x * s];
};

// ── PICKING UP A DROPPED STITCH ─────────────────────────────────────────────

/** The foot of the row that is `down` rows below the one on the left needle. */
const footOf = (down) => -DROP - depth(down);
/** The hook comes from the side where the stitch is a V: from the front (1) for a knit stitch of a row worked on this side, from behind (-1) one row up or down. */
export const hookSide = (down, purl = false) => (!!(down % 2) !== !!purl ? 1 : -1);

/** The rung that the hook pulls up, `up` 0..1 into a loop. Its middle is where the hook holds it. `like` { purl, flat }: see finished(). */
const pulledUp = (down, up, pose, { purl, flat } = {}) => finished(0, footOf(down), hookSide(down), 1, pose, { kind: 'gap', up, purl, flat }, heights(down));
const MIDDLE = KEYS / 2;

/** The left needle draws back, so that a loop can be put on it or turned round: the first one, or the one `behind` it. */
const MAKE_ROOM = [[0, 0.55], [0.28, -0.42], [0.66, -0.42], [1, 0.55]];
function makingRoom(pose, t, behind = 0) {
  const x = keyframe(MAKE_ROOM.map(([when, at]) => [when, at < 0 ? at - behind : at]), t)[0], { left } = pose;
  return { ...pose, left: { tip: add(left.tip, left.dir, (x - left.tip[0]) / left.dir[0]), dir: left.dir } };
}

/** A loop that is lifted back onto the left needle, `on` 0..1. */
const LIFT = 1.25;
function lifting(on, x, size, pose, home, { purl, flat, how } = {}) {
  const off = finished(x, footOf(0), -1, size, pose, { purl, flat, how }), to = live(home, x, footOf(0), -1, size, pose, 0, 0, { purl, how });
  const w = smooth(0, 0.72, on), bow = 0.75 * Math.sin(Math.PI * smooth(0, 0.8, on)); // up in front of the needle, then onto it
  return off.map((p, i) => {
    const q = mix(p, to[i], w), high = Math.min(i, KEYS - i) / (KEYS / 2);
    return [q[0], q[1], q[2] + bow * high, q[3], Math.min(-0.001, smooth(0.75, 1, on) - 1)];
  });
}

/** Where the hook is: { down, up } in a ladder, or { on } on the way to the needle; `out` 0..1 = drawn away. `like`: that stitch. */
function hookPose({ down = 0, up = 0, on, out = 0, like = {} }, pose, home) {
  const side = on === undefined ? hookSide(down, like.purl) : 1;
  const held = (on === undefined ? pulledUp(down, up, pose, like) : lifting(on, 0, 1, pose, home, like))[MIDDLE];
  const dir = unit([-0.42, 0.46, -0.78 * side]);
  return { at: add(held, dir, -7 * out * out), dir };
}

// ── THE WORKING YARN ────────────────────────────────────────────────────────

export const HAND = [1.15, 1.3, -1.25];
const HAND_FRONT = [1.0, -0.7, 1.6];
/** From the back to the front, 0..1: over the gap between the two tips and down. */
const CARRY = [HAND, [0.72, 1.35, -0.7], [0.6, 1.1, 0.7], [0.8, 0.2, 1.5], HAND_FRONT];
const handHome = (front) => (front <= 0 ? HAND : front >= 1 ? HAND_FRONT : curve(CARRY, front));

export const ballAt = (u, extra = 0, wrong = false) => { // off screen; lifted out of the way while the yarn goes round
  if (wrong) {
    const lifted = smooth(1.2, 1.6, u) * (1 - smooth(1.6, 2, u)), forward = smooth(1, 1.25, u) * (1 - smooth(1.55, 1.85, u));
    return [3.6, 3.0 + 2.6 * lifted, lerp(-1.9, 1.8, forward)];
  }
  const lifted = smooth(1.05, 1.4, u) * (1 - smooth(1.5, 2, u)), forward = Math.max(smooth(1.5, 1.9, u) * (1 - smooth(2, 2.8, u)), extra * (1 - smooth(1, 1.7, u)));
  return [3.6 - 2.6 * lifted, 3.0 + 1.8 * lifted, lerp(-1.9, -0.2, forward)];
};

/** For yarn in front of the needles: always beyond the hand, seen from the middle of its way round, so it never crosses the stitch. */
const ballInFront = ([x, y], [cx, cy] = [-0.5, 0.55]) => {
  const [dx, dy] = [x - cx, y - cy], far = 7 / Math.hypot(dx, dy, 0.3);
  return [dx * far + cx, dy * far + cy, 2.2];
};

// Wrapping: once round the right needle, near its tip. Seen along the needle, the hand goes
// from above (90) over the back (180) and under (270) to the front (360) and up again.
// For a purl stitch it comes from the front, so it goes over the top first; the direction is the same.
// Each point: angle round the needle, distance from it, how far behind the tip.
const sides = (needle) => {
  const front = unit(add([0, 0, 1], needle.dir, -needle.dir[2]));
  return [front, cross(needle.dir, front)];
};
export function polar(needle, p) {
  const v = add(p, needle.tip, -1), [front, up] = sides(needle);
  const [x, y] = [dot(v, front), dot(v, up)];
  return [Math.atan2(y, x) / DEG, Math.hypot(x, y), -dot(v, needle.dir)];
}
function curve(pts, t) { // smooth curve through all the points, at an even speed per point
  const at = Math.min(1, Math.max(0, t)) * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(at)), f = at - i;
  const [a, b, c, d] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]];
  return b.map((v, k) => 0.5 * (2 * v + (c[k] - a[k]) * f + (2 * a[k] - 5 * v + 4 * c[k] - d[k]) * f * f + (3 * v - a[k] - 3 * c[k] + d[k]) * f * f * f));
}
export const inFrame = (needle, [angle, far, behind]) => {
  const [front, up] = sides(needle);
  return add(add(add(needle.tip, needle.dir, -behind), front, far * Math.cos(angle * DEG)), up, far * Math.sin(angle * DEG));
};
/** The hand moves at an even speed: time (0..1) for each of 40 equal lengths of the way round. */
const evenly = (way, purl) => {
  const { right } = needles(1.5, 0, purl), at = [0], FINE_STEPS = 400, PARTS = 40;
  let last = inFrame(right, way[0]);
  for (let i = 1; i <= FINE_STEPS; i++) {
    const p = inFrame(right, curve(way, i / FINE_STEPS));
    at.push(at[i - 1] + Math.hypot(...add(p, last, -1)));
    last = p;
  }
  return Array.from({ length: PARTS + 1 }, (_, k) => at.findIndex((d) => d >= (at.at(-1) * k) / PARTS - 1e-9) / FINE_STEPS);
};
const later = ([angle, ...rest], turns) => [angle + 360 * turns, ...rest];

/** The way round for one kind of stitch. `after` = where the hand ends up, in front of the right needle. */
function wayRound(purl, home, after, points, wrongPoints) {
  const [first, last] = [polar(needles(1, 0, purl).right, home), polar(needles(2, 0, purl).right, after)];
  const right = [first, ...points, later(last, 1)], wrong = [first, ...wrongPoints, later(first, -1)];
  return { home, after, right, wrong, even: evenly(right, purl), evenWrong: evenly(wrong, purl) };
}
const ROUND = {
  knit: wayRound(false, HAND, [0.95, 1.2, -0.7],
    [[182, 0.95, -0.6], [268, 0.8, 0.3], [352, 0.95, 1.6]],
    [[48, 1.0, 2.45], [-25, 1.1, 1.9], [-95, 0.8, 0.7], [-170, 0.95, -0.4]]), // the wrong way: over the top to the front, under, and up behind
  purl: wayRound(true, HAND_FRONT, HAND_FRONT,
    [[40, 1.5, 1.7], [95, 1.15, 0.4], [178, 0.95, -0.5], [262, 0.85, 0.2], [318, 1.1, 1.5]],
    [[-75, 1.0, 1.4], [-140, 0.9, 0.2], [-205, 0.95, -0.4], [-275, 1.15, 0.5], [-325, 1.5, 1.7]]), // under, up behind, and over the top to the front
};
const kindOf = (purl) => ROUND[purl ? 'purl' : 'knit'];
function onTheWay(u, wrong = false, purl = false) {
  const way = kindOf(purl), even = wrong ? way.evenWrong : way.even;
  const f = Math.min(1, Math.max(0, u - 1)) * (even.length - 1), i = Math.min(even.length - 2, Math.floor(f));
  return curve(wrong ? way.wrong : way.right, lerp(even[i], even[i + 1], f - i));
}
for (const purl of [false, true]) kindOf(purl).afterWrong = inFrame(needles(2, 0, purl).right, onTheWay(2, true, purl)); // where it is after going the wrong way

/** Where the hand holds the yarn. `extra` = this is the second time round. `front` 0..1: on which side it waits. */
function hand(u, wrong = false, extra = 0, purl = false, front = purl ? 1 : 0) {
  const way = kindOf(purl);
  if ((u <= 1 && !extra) || u >= 3) return handHome(front);
  if (u > 2) return mix(wrong ? way.afterWrong : way.after, way.home, smooth(2, wrong ? 2.4 : 2.8, u));
  const at = inFrame(needles(extra ? 2 : u, 0, purl).right, onTheWay(u, wrong, purl));
  return extra ? mix(way.after, at, smooth(1, purl ? 1.7 : 1.55, u)) : at;
}

/** Yarn leaves the needle straight towards the hand: at which angle is that? */
function yarnAngle(u, wrong = false, purl = false) {
  const [angle, far] = onTheWay(u, wrong, purl), side = Math.acos(Math.min(1, RING / far)) / DEG;
  return wrong ? angle + side : angle - side;
}

// A yarn over: once round the right needle as well, but near the stitches, and there is no loop to pull through.
// Between the two tips to the front, under the needle, up in front of it, and over the top to the back.
const OVER = [HAND, [0.5, 1.3, -0.8], [-0.06, 0.8, 0.25], [-0.16, -0.1, 1.2], [0.3, -0.8, 1.6], [1.06, -0.76, 1.7], [1.62, -0.1, 1.4], [1.76, 0.6, 0.5], [1.74, 1.05, -0.6]];
const OVER_MIDDLE = [-1.2, 1.2]; // see ballInFront
const OVER_EVEN = (() => { // at an even speed, like evenly()
  const at = [0], FINE_STEPS = 400, PARTS = 40;
  for (let i = 1; i <= FINE_STEPS; i++) at.push(at[i - 1] + Math.hypot(...add(curve(OVER, i / FINE_STEPS), curve(OVER, (i - 1) / FINE_STEPS), -1)));
  return Array.from({ length: PARTS + 1 }, (_, k) => at.findIndex((d) => d >= (at.at(-1) * k) / PARTS - 1e-9) / FINE_STEPS);
})();
function wayOver(t) {
  const f = Math.min(1, Math.max(0, t)) * (OVER_EVEN.length - 1), i = Math.min(OVER_EVEN.length - 2, Math.floor(f));
  return curve(OVER, lerp(OVER_EVEN[i], OVER_EVEN[i + 1], f - i));
}
const ROUND_BY = 0.86; // then the hand goes back to its place by itself, and the thumb just goes on the way it was going
const handOver = (u) => mix(wayOver(u / ROUND_BY), HAND, smooth(ROUND_BY, 1, u));

export const PULL = [0.34, 0.8, -0.1], PULL_FRONT = [0.56, -0.58, 0.1]; // the way the yarn is pulled to tighten a stitch: behind the needles, and in front of them

const WHEN = { in: 0, wrap: 1, pull: 2, off: 3 };
/** Every movement that `handle` knows. Those with a P belong to a purl stitch, or to yarn that hangs in front; 'inTwo' goes into two loops. */
export const ROUTES = ['in', 'inTwo', 'yo', 'wrap', 'miswrap', 'pull', 'off', 'tug', 'inP', 'wrapP', 'miswrapP', 'pullP', 'offP', 'tugP', 'front', 'back', 'place', 'over', 'hook', 'lift',
  'loop', 'dip', 'draw', 'knot', 'under', 'catch', 'fetch', 'snug']; // these are in longtail.js
const LONG_ROUTES = new Set(ROUTES.slice(-8));
/** The thing being moved in each step: a needle's tip, the yarn, or the loop that is lifted. `down`, `like`: which dropped stitch the hook picks up. */
const STILL = (() => { // as things hang when nothing moves
  const pose = needles(0);
  return { ...pose, neutral: 0, level: 0, hangLeft: drape(pose.left), hangRight: drape(pose.right) };
})();
const THROUGH = 0.7; // when the needle of a purl stitch comes out of the loop
export function handle(route, progress, down = 0, like = {}) {
  const purl = route.endsWith('P'), move = purl ? route.slice(0, -1) : route;
  progress = pace(route, progress);
  if (LONG_ROUTES.has(route)) return longHandle(route, progress);
  if (route === 'yo') return add(wayOver(progress / ROUND_BY), [0, 0.3, -0.5], Math.max(0, progress - ROUND_BY) / (1 - ROUND_BY));
  if (route === 'inTwo') return needles(progress, 0, false, true).right.tip;
  if (move === 'tug') return purl ? add(HAND_FRONT, PULL_FRONT, progress) : add(HAND, PULL, progress);
  if (move === 'front' || move === 'back') { // the yarn swings between the needles; the thumb goes nearly straight down, or up
    const p = move === 'front' ? progress : 1 - progress, [x, y, z] = handHome(p), [a, b] = [handHome(0), handHome(1)];
    return [lerp(x, lerp(a[0], b[0], (a[1] - y) / (a[1] - b[1])), 0.6), y, z];
  }
  if (move === 'hook') return flatten(pulledUp(down, progress, STILL, like)[MIDDLE]); // each rung: straight up
  if (move === 'lift') return add(flatten(pulledUp(0, 1, STILL, like)[MIDDLE]), [0, LIFT, 0.5], progress);
  if (move === 'wrap') return hand(1 + progress, false, 0, purl);
  if (move === 'miswrap') return hand(1 + progress, true, 0, purl);
  // At the end the loop settles down and the needle swings back by itself. The thumb just goes on the way it was going.
  if (move === 'place') {
    const [x, y, z] = rise(3 + progress), past = Math.max(0, progress - 0.5);
    return [x, 0.45 + (past ? 0.2 + 0.2 * past : y), z + 0.1];
  }
  if (move === 'over') {
    const w = lerp(REACH, 1, progress), past = Math.max(0, w - 0.84);
    return add(passing(Math.min(w, 0.84)).left.tip, [-1.2 * past, -0.3 * past, 0]);
  }
  const tipAt = (u) => needles(u, 0, purl).right.tip, tip = tipAt(WHEN[move] + progress);
  // Purling, the tip makes two detours. The thumb goes there in one bend, from `a` to `b`.
  const bend = (a, b, t, dip) => [...dip.map((d, i) => lerp(lerp(a[i], d, t), lerp(d, b[i], t), t)), tip[2]];
  // It dodges round the front of the loop first. The thumb just goes left, into the loop: going right would pull the yarn.
  if (route === 'inP' && progress < THROUGH) return bend(tipAt(0), tipAt(THROUGH), progress / THROUGH, [-0.05, -0.52]);
  if (route === 'offP') return bend(tipAt(3), tipAt(4), progress, [0.2, -0.5]); // it hurries out of the way of the old loop
  return tip;
}

const TAIL = 8;
let taut = 0;     // 1 = the yarn is being pulled straight
let inFront = 0; // 1 = it hangs in front of the needles, not behind them
/** How the yarn that comes next is held: see above. */
export const holdYarn = (tension, front) => { taut = tension; inFront = front; };
export function strand(a, b, t) { // sags a little on its way
  const [from, to] = [flatten(a), flatten(b)];
  const sag = [lerp(from[0], to[0], 0.35), lerp(from[1], to[1], 0.35) - 0.25, lerp(Math.min(from[2], to[2]) - 0.12, Math.max(from[2], to[2]) + 0.12, inFront)];
  return mix(mix(mix(from, sag, t), mix(sag, to, t), t), mix(from, to, t), taut);
}

/** The yarn from t0 along the strand between `a` and the hand, round the hand and off to the ball. */
export const leading = (a, t0, handAt, ball) => [
  ...Array.from({ length: TAIL - 3 }, (_, i) => deep(strand(a, handAt, lerp(t0, 0.82, i / (TAIL - 4))))),
  deep(mix(mix(strand(a, handAt, 0.82), mix(handAt, ball, 0.16), 0.5), handAt, 0.5)),
  deep(mix(handAt, ball, 0.2)),
  deep(ball),
];
/** Nothing is happening yet: the yarn runs from the last stitch to the hand. */
export const waiting = (start, handAt, ball) => Array.from({ length: KEYS }, (_, k) => deep(strand(start, handAt, 0.5 * k / KEYS))).concat(leading(start, 0.5, handAt, ball));

/** The stitch being made: KEYS points, then the yarn that runs to the ball. */
function making(u, from, pose, foot, handAt, ball, like = {}) {
  const { wrong = false, extra = 0, purl = false } = like;
  const start = flatten(from);
  const right = pose.right;
  const lead = (a, t0) => leading(a, t0, handAt, ball), tailFrom = (a) => lead(a, 0);
  const resting = waiting(start, handAt, ball);
  // Behind the needles, the yarn already lies against the right one when that is in the loop. In front of them it
  // only touches it on the way over the tip.
  const touch = extra || u > 2 ? 1 : purl ? smooth(1, 1.4, u) : smooth(0.45, 1, u);
  if (!touch) return resting;

  // Everything below is attached to the right needle, `back` behind its tip.
  const slid = wrong && !purl ? 1.1 * smooth(1, 1.2, u) * (1 - smooth(1.4, 1.95, u)) : 0; // drawn along the needle by the hand in front
  const back = keyframe([[0, 0.86], [2, 0.86], [2.65, 0.6], [3, 0.56], [4, 0.63]], u)[0] + slid;
  const angles = purl ? (wrong
    ? [[0, 340, 336], [2, 340, 336], [2, 340, yarnAngle(2, true, true) + 360], [2.4, 265, 65], [2.87, 228, 25], [3, 210, -20], [4, 205, -25]]
    : [[0, 55, 59], [2, 55, 59], [2, 55, yarnAngle(2, false, true)], [2.65, 60, 278], [3, -18, 258], [4, -25, 205]]) : wrong
    ? [[0, 100, 104], [1, 100, 104], [1.12, 100, 96], [2, 100, 96], [2, 100, yarnAngle(2, true)], [2.4, 115, -85], [2.87, 155, -48], [3, 200, -30], [4, 205, -25]]
    : [[0, 100, 104], [2, 100, 104], [2, 100, yarnAngle(2)], [2.65, 262, 480], [3, 282, 558], [4, 335, 565]];
  const [first, last] = keyframe(angles, u), leaves = () => yarnAngle(u, wrong, purl) + (purl && wrong ? 360 : 0);
  const a0 = first, round = u <= 2 && (u > 1 || extra > 0);
  const at = (s) => add(right.tip, right.dir, -s);
  let a1 = !round ? last : wrong ? Math.min(last, leaves()) : Math.max(last, leaves());
  if (extra) a1 = round ? Math.max(yarnAngle(2, false, purl), leaves() + 360) : a1 + 360;
  const centre = at(back);
  const landing = smooth(3, 4, u), loose = lerp(1, slack(LOOSE), landing);
  centre[1] -= (NEEDLE - needleRadius(back)) * landing + RING * (loose - 1); // as in live()
  const twice = extra ? Math.min(1, (a1 - a0) / 360 - 0.6) : 0; // the second round lies next to the first
  const loop = (extra ? TWICE : RING_KEYS).map((t) => deep(ring(right,
    twice > 0 ? add(centre, right.dir, beside(t, twice, 1) / right.dir[0]) : centre, lerp(a0, a1, t), 1, RING * loose, (wrong ? -0.1 : 0.1) * smooth(2.4, 3, u))));
  const more = loop.length - RING_KEYS.length; // points that a single round does not have
  // Pictures with one round and with two are mixed point by point: repeat the end of the shorter one.
  const spread = (keys) => (more ? [...keys.slice(0, 3), ...TWICE.map((t) => sample(keys.slice(3, 10), t)), ...keys.slice(10)] : keys);

  // From the fabric to the needle: up behind it, or in front of it.
  const near = (turned) => (purl
    ? [deep(add(mix(start, ring(right, at(back + 0.85), 40, 1, RING + 0.03), 0.55), [0, 0, 0.28])),
      deep(ring(right, at(back + 0.55), wrong ? lerp(-25, -70, turned) : 48, 1, RING + 0.02))]
    : [deep(add(mix(start, ring(right, at(back + 0.85), 125, 1, RING + 0.03), 0.55), [0, 0, -0.12])),
      deep(ring(right, at(back + 0.55), lerp(118, wrong ? 160 : 235, turned), 1, RING + 0.02))]);
  const leave = loop.at(-1);
  const wrapped = [
    from, ...near(smooth(2, 2.6, u)), ...loop,
    deep(strand(leave, handAt, 0.12)), deep(strand(leave, handAt, 0.24)),
    ...lead(leave, 0.36),
  ];
  if (u <= 2) return spread(resting).map((p, i) => mix(p, wrapped[i], touch));
  return comingOut(u, wrapped, from, pose, foot, loop, tailFrom, like);
}

/** The new loop is pulled through the old one, u 2..3, and gets its place on the right needle, u 3..4. `loop`: its points round that needle. `wrapped`: all its points before that, at u = 2. */
export function comingOut(u, wrapped, from, pose, foot, loop, tailFrom, { wrong = false, extra = 0, purl = false, size = LOOSE } = {}) {
  const { right } = pose, more = loop.length - RING_KEYS.length;
  // Pulled through the old loop: the legs run from the back of the fabric to the needle in front.
  // For a purl stitch it is the same picture turned half round, and the yarn runs through it the other way.
  const slip = smooth(3, 4, u);
  const x = pose.shift;
  const done = live(right, 1, foot, 1, size, pose, 0, 0, { kind: wrong ? 'turned' : extra ? 'double' : undefined, purl });
  const nextFoot = hang([x - 0.5, foot, purl ? DEPTH : -DEPTH], pose);
  const leg = (...frames) => { const [px, py, pz] = keyframe(frames, u); return deep(purl ? [-px, py, -pz] : [px, py, pz]); };
  const low = [ // behind the fabric, then out to the front
    purl && wrong ? leg([2.65, 0.35, -0.85, -0.62], [3, 0.26, -0.9, -0.32]) : leg([2.65, 0.34, -0.98, -0.5], [3, 0.26, -0.9, -0.32]),
    purl && wrong ? leg([2.65, 0.3, -0.78, -0.78], [3, 0.18, -1.06, -0.1]) : leg([2.65, 0.24, -1.0, -0.42], [3, 0.18, -1.06, wrong ? -0.1 : 0.08]),
  ];
  const over = wrong ? [leg([2.65, 0.1, -0.4, -0.43], [3, -0.17, -0.98, 0.16]), leg([2.65, -0.38, -0.47, -0.45], [3, -0.25, -0.86, -0.34])]
    : [leg([2.65, -0.1, -0.22, -0.72], [3, -0.17, -0.98, 0.0]), leg([2.65, -0.22, -0.5, -0.74], [3, -0.25, -0.86, -0.34])];
  const through = [from, ...(purl ? [...over].reverse() : low), ...loop, ...(purl ? [...low].reverse() : over), ...tailFrom([-0.3, -0.72, purl ? 0.42 : -0.42])];
  if (u >= 3) {
    const landed = [from, ...done.slice(1, 3), ...loop, ...done.slice(10 + more), ...tailFrom(nextFoot)];
    return through.map((p, i) => mix(p, landed[i], slip));
  }
  const w = smooth(2, 2.75, u);
  return wrapped.map((p, i) => (i >= 3 && i <= 9 + more ? p : mix(p, through[i], w)));
}

/** A yarn over, u 0..1: the same points as in making(), but the yarn only goes round the needle. */
function overing(u, from, pose, foot, handAt, ball) {
  const start = flatten(from), resting = waiting(start, handAt, ball), touch = smooth(0.42, 0.62, u);
  if (!touch) return resting;
  const { right } = pose, x = lerp(right.tip[0] + 0.42, 1, smooth(0.5, 1, u)), landing = smooth(0.7, 1, u), loose = lerp(1, slack(AIRY), landing);
  const centre = ringCentre(right, x);
  centre[1] -= RING * (loose - 1);
  // It comes from behind the needle, touches it below, and leaves it where it runs straight to the hand.
  const [angle, far] = polar(right, handAt), leaves = angle - Math.acos(Math.min(1, RING / far)) / DEG;
  const a0 = lerp(-80, -25, landing), a1 = lerp(Math.max(a0 + 4, leaves), 205, landing);
  const loop = RING_KEYS.map((t) => deep(ring(right, centre, lerp(a0, a1, t), 1, RING * loose, 0.1 * landing))), leave = loop.at(-1);
  const wrapped = [
    from, deep(mix(start, loop[0], 0.35)), deep(mix(start, loop[0], 0.7)), ...loop,
    deep(strand(leave, handAt, 0.12)), deep(strand(leave, handAt, 0.24)), ...leading(leave, 0.36, handAt, ball),
  ];
  const done = live(right, 1, foot, 1, AIRY, pose, 0, 0, { how: 'yo' });
  const landed = [from, ...done.slice(1, 3), ...loop, ...done.slice(10), ...leading(hang([pose.shift - 0.5, foot, -DEPTH], pose), 0, handAt, ball)];
  return resting.map((p, i) => mix(p, mix(wrapped[i], landed[i], landing), touch));
}

/** Point t (0..1) of the way along a list of points. */
function sample(keys, t) {
  const f = t * (keys.length - 1), i = Math.min(keys.length - 2, Math.floor(f));
  return mix(keys[i], keys[i + 1], f - i);
}

/** The same yarn while the finished loop goes onto the left needle, u 3..4. `gone` = how far the older loops have moved along. */
function settling(u, pose, low, high, gone, handAt, ball) {
  const at3 = needles(3), before = making(3, hang([0.5, low, DEPTH], pose), { ...pose, ...at3, shift: 0 }, high, handAt, ball);
  const home = live(pose.left, 0, low, -1, LOOSE, pose);
  const w = smooth(3.05, 3.62, u), last = smooth(3.55, 4, u), c3 = add(at3.right.tip, at3.right.dir, -0.56), c = rise(u);
  const rest = ringCentre({ tip: [LEFT.tip, LEFT.slope * (LEFT.tip + 0.6), -0.05], dir: pose.left.dir }, 0);
  rest[1] -= RING * (slack(LOOSE) - 1);
  const loop = RING_KEYS.map((_, i) => {
    const from = swing(add(flatten(before[3 + i]), c3, -1), -180 * w), to = add(flatten(home[3 + i]), rest, -1);
    return mix(add(c, mix(from, to, w)), flatten(home[3 + i]), last);
  });
  const bow = 0.5 * Math.sin(Math.PI * w); // the legs swap sides: one in front, the other behind
  const leg = (i, to, z) => deep(add(mix(flatten(before[i]), flatten(home[to]), w), [0, 0, z * bow]));
  const base = hang([0.5, low, DEPTH], pose), start = hang([0.5 - gone, low, DEPTH], pose);
  const resting = making(0, base, pose, high, handAt, ball), tail = [0, 5, 10, 13, 16, 17, 18, 19].map((i) => resting[i]);
  return [
    start,
    leg(0, 1, 1), leg(1, 1, 1), leg(2, 2, 1),
    ...loop.map(deep),
    leg(10, 10, -0.4), leg(11, 11, -0.4),
    ...tail.map((p, i) => mix(before[KEYS + i], p, w)),
  ];
}

/** The yarn is cut and its end drawn through the last loop (at x = 1), f 0..1. */
function ending(f, foot, pose, handAt, ball) {
  const start = flatten(hang([0.5, foot, -DEPTH], pose)), y = pose.right.tip[1];
  const by = (dx, dy, z) => [start[0] + dx, start[1] + dy, z];
  const end = keyframe([
    [0, ...ball], [0.2, 1.6, y + 1.7, -0.3], [0.42, 1.5, y - 0.05, 1.6], [0.62, ...by(0.45, 0.2, -1.4)],
    [0.82, ...by(-0.5, 0.9, -1.2)], [1, ...by(-0.5, -1.7, -0.3)],
  ], f);
  const free = [0.2, 0.4, 0.6, 0.8].map((t) => strand(start, end, t));
  // Round to the front, through the loop to the back, and off.
  const through = [by(-0.32, 0.26, 0.12), by(-0.05, 0.75, 0.5), by(0.46, 0.42, 0.3), by(0.5, 0.36, -0.32)];
  const hung = [by(-0.28, 0.22, 0.1), by(0.05, 0.5, 0.42), by(0.44, 0.38, 0.02), by(-0.02, -0.3, -0.42)];
  const inHand = [strand(start, handAt, 0.3), strand(start, handAt, 0.65), mix(mix(strand(start, handAt, 0.82), mix(handAt, ball, 0.16), 0.5), handAt, 0.5), mix(handAt, ball, 0.2)];
  const held = 1 - smooth(0, 0.15, f), w = (i) => smooth(0.2 + 0.09 * i, 0.4 + 0.09 * i, f), falls = smooth(0.8, 1, f);
  const between = free.map((p, i) => mix(mix(mix(p, inHand[i], held), through[i], w(i)), hung[i], falls));
  return [start, ...between, end].map(deep);
}

/** Where a row begins: the yarn comes up from the end of the row before it, with a purl stitch there or not. */
export const startEdge = (pose, x, foot, side, purled, row = ROW) => [
  hang([x + side * 0.5, foot - row, (purled ? -side : side) * DEPTH], pose),
  hang([x + side * 0.8, foot - row * 0.45, 0], pose),
];

// ── THE WHOLE PICTURE ───────────────────────────────────────────────────────

/**
 * @param work   { stitches, done, below: sizes of the row on the left needle, above: sizes made so far }
 *               (both in the order they were knitted), and one of
 *               cast: true   casting on; `stitches` = loops on the left needle so far
 *               bound: n     binding off; so many stitches have been passed over, `over` 0..1 = the next one is
 *               ending: 0..1 the yarn is cut
 *               long: true   casting on with a long tail: see longtail.js. `stitches` = as in a row, `done` = loops on the right needle so far
 *               Stitches can have a `kind` (see stitches.js). For the one being made: `wrong` = the yarn goes round the
 *               wrong way, `extra` 1 = for the second time, `slip` 0..1 = the needles are pulled apart too early.
 *               For the next one on the left needle, 0..1: `fall` while it drops, `up`, `on`, `flip` or `extra` while
 *               it is put right. The last two also for the second loop of a decrease.
 *               hook: where the crochet hook is, see hookPose
 *               purl: the stitch being made is a purl stitch. front: 0..1 the yarn hangs behind the needles, or in front.
 *               `purl` in `below` and `above` says the same of a finished stitch, `corner` of the last one two rows down.
 *               how: 'two' or 'yo', when the stitch being made is one of those, and `coming` the same of the stitch after it.
 * @param u      0..4, how far the current stitch is; a yarn over is only one move, 0..1
 * @param turn   { neutral: 0..1, angle } while the work is being turned
 * @param pull   0..1 while the yarn is pulled to tighten the last stitch
 */
export function picture(work, u, turn = { neutral: 0, angle: 0 }, pull = 0) {
  if (work.long) return longPicture(work, u, turn);
  const { stitches: n, done } = work, nowPurl = !!work.purl, two = work.how === 'two', yo = work.how === 'yo';
  const into = Array.from({ length: n }, (_, col) => (col < done ? work.above[col] : { purl: nowPurl })); // what is knitted into each stitch below
  if (work.how) into[done] = { how: work.how };
  if (two) into[done + 1] = { how: 'yo' };
  const rowBelow = spread(work.cast ? work.below : interlock(work.below, into)), rowAbove = spread(work.above);
  const purl = !!work.purl, front = pace('front', work.front ?? (purl ? 1 : 0));
  taut = pull;
  inFront = front;
  const next = done < n && !work.cast && !yo ? work.below[n - 1 - done] : null;
  // Nothing is knitted here: the work only moves on, and the yarn runs past.
  const skipped = !!next && u > 0 && (work.above[done]?.kind === 'gap' || next.kind === 'gap' || next.kind === 'off');
  const lying = skipped ? undefined : next?.on ?? (next?.kind === 'off' ? 0 : undefined); // off the needle, or on its way back
  const by = skipped ? smooth(0, 4, u) : 0;
  u = skipped ? 0 : paced(u, work);
  const placed = work.cast && u > 3;
  const over = work.over > REACH ? lerp(REACH, 1, pace('over', (work.over - REACH) / (1 - REACH))) : work.over ? REACH * pace('reach', work.over / REACH) : 0;
  // The work moves along by one stitch: to the right, or to the left while casting on.
  const shift = placed ? -smooth(3, 3.36, u) : yo ? smooth(0.3, 1, u) : smooth(3, 4, u) * 0.5 + Math.max(0, u - 3) * 0.5 + by;
  let pose = placed ? placing(u) : yo ? apart(u) : over > 0 && over < 1 ? passing(over) : needles(work.extra && u < 2 ? 2 : u, turn.neutral, purl, two);
  const slip = work.slip ?? 0, home = pose.left;
  const gap = u || turn.angle ? 0 : Math.sin(Math.PI * front); // the needles let the yarn pass between their tips
  if (gap > 1e-6) for (const needle of [pose.left, pose.right]) needle.tip = add(needle.tip, needle.dir, -0.36 * gap);
  if (slip) pose.right.tip = add(pose.right.tip, [0.62, 0.16, 0.22], slip);
  if (lying > 0 && lying < 1) pose = makingRoom(pose, lying);
  else for (const [behind, loop] of [next, two ? work.below[n - 2 - done] : null].entries()) {
    if (loop?.flip) pose = makingRoom(pose, loop.flip, behind);
    else if (loop?.extra < 1) pose = makingRoom(pose, 1 - loop.extra, behind);
  }
  pose.shift = shift;
  pose.neutral = turn.neutral;
  pose.level = done === n ? 1 : 0;
  pose.hangLeft = drape(pose.left);
  pose.hangRight = drape(pose.right);
  const low = -DROP, high = -DROP + ROW; // feet of the row below, and of the row being made
  const xOf = (col) => done + shift - col; // col 0 = first stitch of this row, on the right

  // The row below, in the order it was knitted: from our left to our right.
  const room = yo ? 0 : smooth(0.3, 1, u) * (1 - smooth(2.6, 3.4, u));
  // The loops after this one are about to be the ones we look at: one, or two together, or none before a yarn over.
  const soon = skipped ? smooth(0.85, 1, by) : yo ? smooth(0.7, 1, u) : smooth(3.5, 4, u);
  const isNext = (col) => !work.cast && work.coming !== 'yo' && (col === done + 1 || (work.coming === 'two' && col === done + 2));
  const below = [];
  below.push(...startEdge(pose, xOf(n - 1), low, -1, work.corner, heights(1)));
  for (let col = n - 1; col >= 0; col--) {
    const x = xOf(col), stitch = rowBelow[n - 1 - col], { size, kind } = stitch, mate = two && col === done + 1; // the second of two loops
    if (col > done && !mate && kind !== 'gap') below.push(...focus(live(home, x, low, -1, size, pose, 0, 0.26 * room, stitch), isNext(col) ? soon : 0));
    else if ((col !== done && !mate) || yo || skipped || kind === 'gap') below.push(...finished(x, low, -1, size, pose, stitch));
    else if (lying !== undefined) below.push(...(lying < 1 ? lifting(lying, x, size, pose, home, stitch) : focus(live(home, x, low, -1, size, pose, 0, 0, { purl: stitch.purl, how: stitch.how }), 1)));
    else {
      const open = smooth(0.15, 0.8, u) * (1 - 0.35 * smooth(2.9, 3.2, u)) * (1 - smooth(3.1, placed ? 3.36 : 3.5, u));
      const to = two ? together(u, x, mate) : 0;
      const ahead = 0.22 * smooth(3.15, 3.5, u); // all of it is past the tip when it falls, so that it does not catch there and snap
      const onIt = two ? live(home, x, low, -1, size, pose, open, 0, { ...stitch, to })
        : live(home, placed ? x : Math.min(x + 0.5 * slip + ahead, LEFT.tip + 0.24), low, -1, size, pose, open, 0, stitch, purl ? -1 : 1);
      if (placed) { below.push(...focus(onIt, 1 - smooth(3.5, 4, u))); continue; }
      const fallen = finished(x, low, -1, size, pose, stitch);
      const fall = Math.max(purl ? smooth(3.52, 3.82, u) : smooth(3.62, 4, u), stitch.fall ?? 0); // once it is past the tip
      const drop = smooth(3.2, 3.5, u); // it falls behind the right needle, not over it; or in front of it when purling
      const tucked = onIt.map(([px, py, pz, d]) => {
        const [, ny, nz] = onNeedle(pose.right, px);
        if (purl) return [px, py, lerp(pz, stitch.kind === 'turned' ? Math.min(pz, nz - RING) : Math.max(pz, nz + RING), drop * (1 - smooth(0.1, 0.6, py - ny))), d, 0];
        return [px, py, lerp(pz, Math.min(pz, nz - RING), drop), d, 0];
      });
      const ends = tucked.length === fallen.length ? fallen : tucked.map((_, i) => sample(fallen, i / (tucked.length - 1)));
      const away = stitch.fall ? 0.7 * Math.sin(Math.PI * stitch.fall) : 0; // falling, it passes behind the right needle
      const last = tucked.length - 1, high = (i) => 1 - Math.abs((2 * i) / last - 1);
      const keys = focus(tucked.map((p, i) => add(mix(p, ends[i], fall), [0, 0, -1], away * high(i)).concat(mix(p, ends[i], fall).slice(3))), 1 - Math.max(smooth(3.5, 4, u), stitch.fall ?? 0));
      below.push(...(two && u < 3 ? keys.map((p) => [...p, x + to]) : keys)); // the needle opens each of the two loops in its own middle
    }
  }
  if (n > done) {
    const corner = hang([xOf(0) + 0.5, low, work.below[n - 1].purl ? -DEPTH : DEPTH], pose);
    below.push(...(work.cast ? focus([corner], 1) : [corner])); // casting on, the yarn goes on from here to the ball, all in full colour
  }

  // The row being made, from the right edge to the ball. It starts a little inside the
  // row below, so the two pieces of yarn read as one.
  const tuck = (p) => [p[0] - 0.2, p[1] + 0.03, p[2] - 0.05, p[3], 0];
  const above = [];
  const firstX = xOf(0);
  for (let col = 0; col < done; col++) {
    if (col === 0) { const edge = startEdge(pose, firstX, high, 1, work.below[n - 1].purl); above.push(tuck(edge[0]), ...edge); }
    const x = xOf(col), stitch = rowAbove[col], { size } = stitch, newest = col === done - 1 ? 1 - smooth(0.1, 0.8, skipped ? by : u) : 0;
    const last = work.bound === undefined ? -1 : work.bound; // stitches before this one lie along the edge
    if (stitch.kind === 'gap') above.push(...finished(x, high, 1, size, pose, stitch));
    else if (col < last) above.push(...focus(bound(x, high, 1, size, pose), 0));
    else if (col === last && over > 0) above.push(...focus(lifted(over, x, high, size, pose), smooth(0, 0.12, over) * (1 - smooth(0.88, 1, over))));
    else if (newest && work.ending > 0) {
      const w = smooth(0.55, 0.85, work.ending), off = live(pose.right, x, high, 1, size, pose), knot = finished(x, high, 1, 0.8, pose);
      above.push(...focus(off.map((p, i) => mix(p, knot[i], w)), 1));
    } else above.push(...focus(live(pose.right, x, high, 1, size, pose, 0, 0, stitch), newest));
  }
  const toWork = ([x, y, z]) => { // the hand and the ball stay put while the work turns
    const [c, s] = [Math.cos(turn.angle), Math.sin(turn.angle)];
    return [0.5 + (x - 0.5) * c - z * s, y, (x - 0.5) * s + z * c];
  };
  const like = { wrong: !!work.wrong, extra: work.extra ?? 0, purl };
  const holds = yo ? handOver(u) : hand(u, like.wrong, like.extra, purl, front), forward = yo ? smooth(-1.1, 0.5, holds[2]) : front;
  inFront = forward;
  const handAt = toWork(add(holds, front > 0.5 ? PULL_FRONT : PULL, pull));
  const behind = ballAt(purl || yo ? 0 : u, u <= 2 ? like.extra : 0, like.wrong);
  const ball = toWork(forward ? mix(behind, (yo ? ballInFront(holds, OVER_MIDDLE) : ballInFront(hand(u, like.wrong, 0, purl, 1))), forward) : behind);
  const footZ = lerp(-DEPTH, DEPTH, front), foot = hang([shift + 0.5 - by, high, footZ], pose);
  if (by && done) above.push(...[0, 0.25, 0.5, 0.75].map((t) => hang([0.5 + by * (1 - t), high - 0.05 * Math.sin(Math.PI * t), footZ], pose)));
  const lit = (keys) => keys.map((p) => [p[0], p[1], p[2], p[3], 1]);
  if (placed) {
    above.push(...lit(settling(u, pose, low, high, -shift, handAt, ball)));
  } else if (work.ending > 0) {
    above.push(...lit(ending(work.ending, high, pose, handAt, ball)));
  } else if (work.cast) {
    above.push(...lit(making(u, hang([0.5, low, DEPTH], pose), pose, high, handAt, ball)));
  } else if (done === 0) {
    const [edge, side] = startEdge(pose, shift, high, 1, work.below[n - 1].purl);
    above.push(tuck(edge));
    const settle = smooth(0.45, 1, u);
    above.push(edge, mix(deep(strand(edge, handAt, 0.06)), side, settle));
    const from = mix(deep(strand(edge, handAt, 0.1)), foot, settle);
    above.push(...lit(making(u, from, pose, high, handAt, ball, like)));
  } else {
    above.push(...lit(yo ? overing(u, foot, pose, high, handAt, ball) : making(u, foot, pose, high, handAt, ball, like)));
  }
  if (work.cast) { // both pieces are one yarn: let them overlap a little, so the corner where they meet is round
    const before = below.at(-2), after = placed ? mix(above[2], above[1], smooth(3.05, 3.62, u)) : above[1];
    const along = unit(add(flatten(after), flatten(above[0]), -1));
    below.push([...add(flatten(above[0]), along, 0.35), above[0][3], 1]);
    above.unshift(mix(above[0], before, lerp(1, 0.25, smooth(1, 3, u))));
  }

  return {
    needles: { left: pose.left, right: pose.right },
    hook: work.hook ? hookPose(work.hook, pose, home) : null,
    hang: { left: pose.hangLeft, right: pose.hangRight },
    centre: done + shift - (n - 1) / 2, // x of the middle of the fabric
    parting: {
      below: placed ? PARTING.behind(shift) : !purl || yo ? PARTING.below(yo || front > 0.5 ? 0 : 0.5 * slip) : next?.kind === 'double' ? PARTING.none : PARTING.belowPurl(0.5 * slip, next?.kind === 'turned'),
      above: yo || (over > REACH && over < 1) ? PARTING.none : front > 0.5 ? PARTING.aboveFront : PARTING.above,
    },
    shift,
    low,
    below,
    above,
  };
}

/**
 * The strand that the first loops stand on, from the loose end to the last of so many `loops`: x from the middle of the fabric,
 * y from their feet. It runs behind their feet, seen while casting on, and dips and comes forward a little under each loop. It never
 * goes through them. Only its end comes up into the last foot, or it would hang loose there, seen from the side.
 */
export function castOnEdge(n, loops = n) {
  const parts = Math.max(2, Math.round(loops * 4));
  const strand = Array.from({ length: parts + 1 }, (_, i) => {
    const far = (i / parts) * loops, foot = Math.cos(far * 2 * Math.PI); // 1 = at the foot between two loops, -1 = under the middle of one
    return [n / 2 - far, -0.18 + 0.09 * foot, 0.27 + 0.18 * foot, 0.2, 0];
  });
  strand[parts] = [n / 2 - loops, 0.12, 0.12, 0.2, 0];
  return [[n / 2 + 0.45, -2.1, 0.1, 0.1, 0], [n / 2 + 0.2, -1.3, 0.15, 0.1, 0], [n / 2 + 0.25, -0.5, 0.1, 0.1, 0], ...strand];
}

/** A finished row on its own: x from the middle of the fabric, y from its own feet. `corner`: the row before it ended with a purl stitch. `own`, `into`: how high it is, and the row above it. */
export function finishedRow(row, corner = false, side = 1, own = ROW, into = ROW) {
  const n = row.length;
  const flat = { hangLeft: [0, 0, 0, 0], hangRight: [0, 0, 0, 0], neutral: 0, level: 0 };
  const lift = (p) => [p[0] - 100, p[1], p[2], p[3], p[4]]; // far from x = 0, where nothing bends
  const keys = [];
  const x0 = -100 + side * (n - 1) / 2;
  keys.push(hang([x0 + side * 0.5, -own, (corner ? -side : side) * DEPTH], flat), hang([x0 + side * 0.8, -own * 0.45, 0], flat));
  spread(row).forEach((s, i) => keys.push(...finished(x0 - side * i, 0, side, s.size, flat, s, into)));
  keys.push(hang([x0 - side * (n - 0.5), 0, (row[n - 1].purl ? side : -side) * DEPTH], flat));
  return keys.map((p) => lift([p[0] + 200, p[1], p[2], p[3], p[4]]));
}

// ── FROM KEY POINTS TO A SMOOTH THREAD ──────────────────────────────────────

/**
 * Yarn never goes through a needle: push a sample out to the surface, and round to its own side of it, see PARTING.
 * `firm`: all the way round. Otherwise only as far as it is on the wrong side: yarn under tension would shake if it was
 * all or nothing. `seam`: see thread(). This runs some 10,000 times for each picture.
 */
const CLEAR = (NEEDLE + YARN * 0.92 + 0.25) ** 2; // so far away (squared), a needle does nothing, whichever way the yarn is parted
function around(out, i, needle, way, seam, firm) {
  const { tip, dir } = needle;
  const vx = out[i] - tip[0], vy = out[i + 1] - tip[1], vz = out[i + 2] - tip[2];
  const s = -(vx * dir[0] + vy * dir[1] + vz * dir[2]);
  if (s <= 0) return;
  let x = vx + dir[0] * s, z = vz + dir[2] * s;
  const y = vy + dir[1] * s, off = x * x + y * y + z * z;
  if (off > CLEAR) return;
  const need = radiusOf(needle, s) + YARN * 0.92;
  if (way) {
    const [wayX, wayZ] = way(out[i], Math.sqrt(off) / NEEDLE, seam, firm), step = Math.sqrt(wayX * wayX + wayZ * wayZ);
    const wrong = need - Math.sqrt((x + wayX) ** 2 + y * y + (z + wayZ) ** 2);
    if (wrong > 0 && step > 0) { const t = firm ? 1 : Math.min(1, wrong / step); x += wayX * t; z += wayZ * t; }
  }
  const far = Math.sqrt(x * x + y * y + z * z), push = far < 1e-4 ? 1 : Math.max(1, need / far);
  out[i] = tip[0] - dir[0] * s + x * push;
  out[i + 1] = tip[1] - dir[1] * s + y * push;
  out[i + 2] = tip[2] - dir[2] * s + z * push;
}

/** 1 = the right half of a loop, -1 = the left half. Not `firm`: little by little from the one to the other. */
const half = (x, firm) => (firm ? (x > 0 ? 1 : -1) : Math.max(-1, Math.min(1, x / 0.3)));
/**
 * Which way yarn gives when the right needle comes through. `way`: [to the right, to the front], for yarn at `x` whose loop
 * has its middle at `seam`, `away` needles from the middle of the needle. `firm` and `more`: see tighten().
 */
export const PARTING = {
  /** It opens the old loop: right leg behind, left leg in front. `middle` of the loop, when it is moved. */
  below: (middle) => ({ way: (x, away, seam, firm) => { const w = 0.12 * half(x - (middle || seam), firm); return [w, -w]; }, firm: 8, more: 10 }),
  /** Coming from behind, the other way round. */
  belowPurl: (middle, turned) => ({ way: (x, away, seam, firm) => [0, (turned ? -0.14 : 0.14) * half(x - middle, firm)], firm: 8 }),
  /** Casting on: it has come out of the old loop, which now stays behind it. */
  behind: (middle) => ({ way: (x) => [0.12 * half(x - middle), -0.12] }),
  /** The working yarn is always behind it, but may lie anywhere on its surface. */
  above: { way: (x, away) => { const w = 0.12 * (1 - smooth(0.4, 1, away)); return [w, -w]; } },
  aboveFront: { way: (x, away) => [0, 0.14 * (1 - smooth(0.4, 1, away))] },
  none: { way: () => [0, 0] },
};

/**
 * Yarn under tension: every point is drawn to the middle of its neighbours, and pushed out of
 * the needles again. What is left lies smooth round them. Only where `focus` is above 0.
 * When a needle opens a loop, that is `firm` for so many turns, until each leg is on its own side. Yarn with little room,
 * as when two loops are knitted together, takes some `more` turns to find its way round the needle.
 */
const TENSION = 14;
function tighten(out, count, needleList, { way, firm = 0, more = 0 }) {
  let from = 0, to = count - 1;
  while (from < count && tension(out[from * STRIDE + 4]) <= 0.01) from++;
  while (to > from && tension(out[to * STRIDE + 4]) <= 0.01) to--;
  from = Math.max(1, from); to = Math.min(count - 2, to);
  const turn = (list, sure) => {
    for (const odd of [0, 1]) for (const i of list) {
      if ((i - from) % 2 !== odd) continue;
      const o = i * STRIDE, pull = 0.6 * tension(out[o + 4]);
      for (let c = 0; c < 3; c++) out[o + c] += pull * ((out[o - STRIDE + c] + out[o + STRIDE + c]) / 2 - out[o + c]);
    }
    needleList.forEach((needle, which) => { for (const i of list) around(out, i * STRIDE, needle, which === 1 ? way : null, seams[i], sure); });
  };
  const all = Array.from({ length: Math.max(0, to - from + 1) }, (_, i) => from + i);
  for (let k = 0; k < TENSION; k++) turn(all, k < firm);
  if (!more) return;
  const { tip, dir } = needleList[1], touching = all.filter((i) => {
    const v = [0, 1, 2].map((c) => out[i * STRIDE + c] - tip[c]), s = -dot(v, dir);
    return s > -0.3 && Math.hypot(...add(v, dir, s)) < 0.62;
  });
  for (let k = 0; k < more; k++) turn(touching, false);
}

/** Every sample to the middle of itself and its neighbours: rounder bends. */
function ease(out, count) {
  for (let c = 0; c < 3; c++) {
    for (let o = STRIDE + c, end = (count - 1) * STRIDE, before = out[c]; o < end; o += STRIDE) {
      const here = out[o];
      out[o] = 0.5 * here + 0.25 * (before + out[o + STRIDE]);
      before = here;
    }
  }
}

const FINE = 4;
let fine = new Float32Array(0), along = new Float32Array(0), seams = new Float32Array(0);
let plain = new Float32Array(0); // for each sample: which key point it is at, and where it would be without the needles. See LetGo.

/** Numbers per sample: x, y, z, depth, focus. */
export const STRIDE = 5;

/**
 * Smooth, evenly spaced samples along the key points, STRIDE numbers for each.
 * Returns how many samples were written to `out`.
 * A key point can have one number more: x of the place where the right needle goes through the loop it belongs to, when that is not 0.
 */
export function thread(keys, out, needleList = [], parting = {}) {
  // Points on top of each other have no direction, so drop them.
  const ids = [], pts = keys.filter((p, i) => (i === 0 || Math.hypot(p[0] - keys[i - 1][0], p[1] - keys[i - 1][1], p[2] - keys[i - 1][2]) > 0.02) && ids.push(i));
  const n = (pts.length - 1) * FINE + 1;
  if (fine.length < n * STRIDE) { fine = new Float32Array(n * STRIDE); along = new Float32Array(n); }
  for (let i = 0; i < n; i++) {
    const seg = Math.min(pts.length - 2, Math.floor(i / FINE)), t = i / FINE - seg;
    const p0 = pts[Math.max(0, seg - 1)], p1 = pts[seg], p2 = pts[seg + 1], p3 = pts[Math.min(pts.length - 1, seg + 2)];
    for (let c = 0; c < STRIDE; c++) {
      fine[i * STRIDE + c] = 0.5 * (2 * p1[c] + (p2[c] - p0[c]) * t
        + (2 * p0[c] - 5 * p1[c] + 4 * p2[c] - p3[c]) * t * t
        + (3 * p1[c] - p0[c] - 3 * p2[c] + p3[c]) * t * t * t);
    }
    along[i] = i === 0 ? 0 : along[i - 1] + Math.hypot(
      fine[i * STRIDE] - fine[(i - 1) * STRIDE], fine[i * STRIDE + 1] - fine[(i - 1) * STRIDE + 1], fine[i * STRIDE + 2] - fine[(i - 1) * STRIDE + 2]);
  }
  const count = Math.min(out.length / STRIDE, Math.ceil(along[n - 1] / SPACING) + 1);
  if (seams.length < count) { seams = new Float32Array(count); plain = new Float32Array(count * 4); }
  for (let i = 0, j = 0; i < count; i++) {
    const d = Math.min(i * SPACING, along[n - 1]);
    while (j < n - 2 && along[j + 1] < d) j++;
    const t = (d - along[j]) / (along[j + 1] - along[j] || 1);
    for (let c = 0; c < STRIDE; c++) out[i * STRIDE + c] = lerp(fine[j * STRIDE + c], fine[(j + 1) * STRIDE + c], Math.min(1, t));
    seams[i] = pts[Math.min(pts.length - 1, Math.round(j / FINE))][STRIDE] ?? 0;
    const at = (j + Math.min(1, t)) / FINE, key = Math.min(pts.length - 2, Math.floor(at));
    plain[i * 4] = lerp(ids[key], ids[key + 1], at - key);
  }
  ease(out, count); // or a sharp bend would look a little different each time the samples fall elsewhere on it
  for (let i = 0; i < count; i++) for (let c = 0; c < 3; c++) plain[i * 4 + 1 + c] = out[i * STRIDE + c];
  if (needleList.length) tighten(out, count, needleList, parting);
  for (let pass = 0; pass < (needleList.length ? 3 : 0); pass++) {
    needleList.forEach((needle, which) => {
      for (let i = 0; i < count; i++) around(out, i * STRIDE, needle, which === 1 ? parting.way : null, seams[i], false);
    });
    if (pass < 2) ease(out, count); // the bends that pushing made
  }
  // The smooth curve swings a little below 0 where the colour ends, and that would mean full colour.
  if (!keys.some((p) => p[4] < 0)) for (let i = 0; i < count; i++) out[i * STRIDE + 4] = Math.min(1, Math.max(0, out[i * STRIDE + 4]));
  return count;
}
export const SPACING = 0.1;

/**
 * Where a needle lets go of the yarn, thread() has it on the needle in one picture and off it in the next. Real yarn takes a
 * moment to come down. So this remembers how far the needles pushed each bit of the thread, and when that suddenly changes,
 * lets it fade.
 */
const FADE = 0.055;                     // seconds
const SUDDEN = 0.12, USUAL = 14;        // in stitch widths: at once, and in a whole movement
const REST = 0.004;                     // so close is there
export class LetGo {
  left = 0; // how far the yarn still is from where it belongs
  #keys = 0; #count = 0;
  #was = new Float32Array(0); #now = new Float32Array(0); // for each sample: which key point it is at, how far it is pushed, and what is left of the last change

  /** The next picture is of something else. */
  forget() { this.#keys = this.#count = this.left = 0; }

  /** Right after thread() made `count` samples in `out` from `keys` points. `dt` = seconds since the last picture, in which so much of a movement was made. */
  ease(out, count, keys, dt, moved) {
    if (this.#now.length < count * 7) { const more = new Float32Array(count * 7 + 700); more.set(this.#was); this.#was = more; this.#now = new Float32Array(more.length); }
    const [was, now] = [this.#was, this.#now], n = this.#count, known = dt > 0 && keys === this.#keys && n > 1, keep = Math.exp(-dt / FADE);
    let most = 0;
    for (let i = 0, j = 0; i < count; i++) {
      const o = i * 7, key = now[o] = plain[i * 4];
      for (let c = 0; c < 3; c++) { now[o + 1 + c] = out[i * STRIDE + c] - plain[i * 4 + 1 + c]; now[o + 4 + c] = 0; }
      if (!known) continue;
      while (j < n - 2 && was[(j + 1) * 7] < key) j++;
      const a = j * 7, t = Math.min(1, Math.max(0, (key - was[a]) / (was[a + 7] - was[a] || 1)));
      let far = 0;
      for (let c = 0; c < 3; c++) {
        const change = lerp(was[a + 1 + c], was[a + 8 + c], t) - now[o + 1 + c];
        far += change * change;
        now[o + 4 + c] = lerp(was[a + 4 + c], was[a + 11 + c], t) * keep;
        out[i * STRIDE + c] = change; // for now
      }
      most = Math.max(most, far);
    }
    const sudden = known && Math.sqrt(most) > SUDDEN + USUAL * moved;
    this.left = 0;
    for (let i = 0; i < count; i++) for (let c = 0; c < 3; c++) {
      const o = i * 7 + 4 + c;
      if (sudden) now[o] += out[i * STRIDE + c];
      if (Math.abs(now[o]) < REST) now[o] = 0;
      this.left = Math.max(this.left, Math.abs(now[o]));
      out[i * STRIDE + c] = plain[i * 4 + 1 + c] + now[o - 3] + now[o];
    }
    [this.#was, this.#now, this.#keys, this.#count] = [now, was, keys, count];
  }
}

/** Twice as many samples along the stitch being made, which is seen from close by. */
export function refine(samples, count, out) {
  let n = 0;
  for (let i = 0; i < count; i++) {
    const o = i * STRIDE;
    for (let c = 0; c < STRIDE; c++) out[n * STRIDE + c] = samples[o + c];
    n++;
    if (i === 0 || i >= count - 2 || Math.max(samples[o + 4], samples[o + STRIDE + 4]) < 0.05) continue;
    for (let c = 0; c < STRIDE; c++) {
      out[n * STRIDE + c] = (9 * (samples[o + c] + samples[o + STRIDE + c]) - samples[o - STRIDE + c] - samples[o + 2 * STRIDE + c]) / 16;
    }
    n++;
  }
  return n;
}
