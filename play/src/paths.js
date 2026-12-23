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

import { LOOSE } from './stitches.js';

export const KEYS = 12;
export const NEEDLE = 0.34;       // needle radius
export const YARN = 0.19;         // yarn radius
export const ROW = 0.54;          // height of a finished row
export const TAPER = 1.15;        // length of the needle's point
const RING = NEEDLE + YARN + 0.01;
const LOOP = 0.42;                // half the height of a finished loop
const NECK = 0.2;                 // how far a loop narrows at its neck
const DEPTH = 0.21;               // how far the yarn weaves in front and behind
const DROP = 1.15;                // from a needle down to the feet of its stitches
const DEG = Math.PI / 180;

const add = (a, b, t = 1) => [a[0] + b[0] * t, a[1] + b[1] * t, a[2] + b[2] * t];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a) => { const n = Math.hypot(...a); return [a[0] / n, a[1] / n, a[2] / n]; };
const lerp = (a, b, t) => a + (b - a) * t;
const mix = (a, b, t) => a.map((v, i) => lerp(v, b[i], t));
export const smooth = (lo, hi, v) => {
  const t = Math.min(1, Math.max(0, (v - lo) / (hi - lo)));
  return t * t * (3 - 2 * t);
};

/** Value at time u from a list of [time, value...] keyframes, without stopping dead at each one. */
function keyframe(frames, u) {
  let i = 0;
  while (i < frames.length - 2 && u > frames[i + 1][0]) i++;
  const [a, b] = [frames[i], frames[i + 1]];
  const t = Math.min(1, Math.max(0, (u - a[0]) / (b[0] - a[0])));
  return mix(a.slice(1), b.slice(1), lerp(t, t * t * (3 - 2 * t), 0.6));
}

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

export function needles(u, neutral = 0) {
  const open = smooth(0.2, 1, u) * (1 - smooth(2.4, 3, u)); // the left needle helps
  const slope = LEFT.slope + 0.12 * open;
  const left = {
    tip: [LEFT.tip, slope * (LEFT.tip + 0.6) - 0.05 * open, -0.05 + 0.16 * open],
    dir: unit([1, slope, -0.08]),
  };
  const pose = keyframe(RIGHT_POSE, u);
  // `neutral` is the left needle seen from behind, ready for turning the work.
  const flat = [1 - LEFT.tip, LEFT.slope * (LEFT.tip + 0.6), 0.05, -1, LEFT.slope, 0.08];
  const at = mix(pose, flat, neutral);
  return { left, right: { tip: at.slice(0, 3), dir: unit(at.slice(3)) } };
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

function hang([x, y, z], pose) {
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
function ring(needle, centre, angle, side, radius = RING, slant = 0) {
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
  return [c[0], c[1] - (NEEDLE - needleRadius(s)), c[2]];
}

/** How big the ring of a loop is. A loose one hangs down from the needle; a tight one cannot get smaller than it. */
const slack = (size) => Math.max(0.96, 1 + (size - 1) * 0.9);

const RING_KEYS = [0, 1, 2, 3, 4, 5, 6].map((i) => i / 6);
const deep = (p) => (p.length === 5 ? p : [p[0], p[1], p[2], p[2], 0]);
const focus = (keys, amount) => keys.map((p) => [p[0], p[1], p[2], p[3], amount]);
const flatten = (p) => p.slice(0, 3);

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
 * A stitch waiting on a needle. `open` 0..1 = pushed apart by the other needle.
 * `like` { kind, extra, flip }: turned = back to front, until `flip` is 1; double = `extra` 1..0 more round.
 */
function live(needle, x, foot, side, size, pose, open = 0, back = 0, like = {}) {
  const turned = like.kind === 'turned', extra = like.kind === 'double' ? like.extra ?? 1 : 0;
  const c = ringCentre(needle, x - back), loose = slack(size);
  c[1] -= RING * (loose - 1);
  const leg = lerp(0.2 * Math.min(size, 1.3), 0.53, open);
  const low = lerp(0.26, 0.44, open);
  const y2 = lerp(foot + 0.4, -0.28, open);
  // Both changes happen while the needle is drawn back (see makingRoom).
  const flip = smooth(0.24, 0.7, like.flip ?? 0), more = smooth(0.3, 0.76, extra);
  const mirror = turned ? -1 : 1; // back to front: the leg that was behind is now in front
  const z2 = mirror * side * DEPTH * (1 - open);
  const from = lerp(-25, -50, open), to = lerp(205, 268, open);
  const once = (t) => {
    const angle = lerp(from, to, t);
    return ring(needle, c, turned ? 180 - angle : angle, side, RING * loose, lerp(0.1, 0.26, open) * mirror);
  };
  const twice = (t) => {
    const angle = lerp(from, to + 360, t), p = ring(needle, add(c, needle.dir, beside(t, 1, side) / needle.dir[0]), angle, side, RING * loose, 0);
    // Halfway, the yarn goes under the needle, and under the other one too when that comes in.
    const under = open * smooth(0, 1, -Math.sin(angle * DEG)) * smooth(0.2, 0.35, t) * (1 - smooth(0.65, 0.8, t));
    return [p[0], p[1] - 0.55 * under, p[2] - 0.28 * under];
  };
  const keys = [
    hang([x + side * 0.5, foot, -side * DEPTH], pose),
    hang([x + side * low, foot + 0.15, side * DEPTH * 0.5], pose),
    hang([x + side * leg, y2, z2], pose),
    ...(extra > 0 ? TWICE.map((t) => deep(more === 1 ? twice(t) : mix(once(t), twice(t), more))) : RING_KEYS.map((t) => deep(once(t)))),
    // when pushed apart, this leg hooks behind the needle that comes in
    hang([x - side * lerp(leg, 0.6, open), lerp(y2, -0.36, open), lerp(mirror * z2, -0.52, open)], pose),
    hang([x - side * low, foot + 0.16, lerp(side * DEPTH * 0.5, -0.36, open)], pose),
  ];
  if (!flip) return keys;
  // Turned about the vertical: the right leg passes on the right, the left one on the left.
  const well = live(needle, x, foot, side, size, pose, open, back), [cx, , cz] = c;
  return keys.map((p, i) => {
    const q = mix(p, well[i], flip), way = i < KEYS / 2 ? side : -side;
    if (i === KEYS / 2) return q;
    const angle = (v) => Math.atan2(v[2] - cz, way * (v[0] - cx)), far = (v) => Math.hypot(v[0] - cx, v[2] - cz);
    const [a, r] = [lerp(angle(p), angle(well[i]), flip), lerp(far(p), far(well[i]), flip)];
    return [cx + way * r * Math.cos(a), q[1], cz + r * Math.sin(a), q[3], q[4]];
  });
}

const LONG = 1.55; // how big a loop gets when an extra wrap is let go into it

/**
 * A finished stitch, held by the row above it. `like` { kind, up }: a turned one has its legs crossed, a double
 * one is long and loose. A gap is only a rung: the yarn runs straight past, until it is pulled `up` into a loop.
 * `aside`: moved over by a ladder next to it, see spread(). `lit`: in full colour.
 */
function finished(x, foot, side, size, pose, like = {}) {
  const { kind } = like, up = kind === 'gap' ? like.up ?? 0 : 1;
  if (kind === 'double') size = LONG;
  return Array.from({ length: KEYS }, (_, k) => {
    const t = (k / KEYS) * 2 * Math.PI, neck = Math.sin(2 * t);
    let across = 0.5 - k / KEYS - NECK * size * neck, z = -Math.cos(3 * t);
    if (kind === 'turned') {
      const half = Math.min(k, KEYS - k) / (KEYS / 2), over = smooth(0.12, 0.62, half); // 0 at the foot, 1 at the top
      across = lerp(across, -across * 1.15, over);
      z += (k < KEYS / 2 ? 0.9 : -0.9) * Math.sin(Math.PI * Math.min(1, half * 1.4));
    }
    if (up < 1) { across = lerp(0.5 - k / KEYS, across, up); z = lerp(-1, z, up); }
    const sag = kind === 'gap' ? 0.05 * (1 - up) * Math.sin(t / 2) : 0;
    const p = hang([x + side * (across + (like.aside ?? 0)), foot + LOOP * size * (1 - Math.cos(t)) * up - sag, side * DEPTH * z], pose);
    if (like.lit) p[4] = LIT;
    return p;
  });
}

/** Where a stitch was dropped, the ones beside it give way, so the ladder stands open. */
const GIVE = [0, 0.26, 0.12];
function spread(row) {
  if (!row.some((s) => s.kind === 'gap')) return row;
  return row.map((s, i) => {
    let aside = 0;
    for (let d = 1; d < GIVE.length; d++) for (const way of [-1, 1]) {
      const other = row[i + way * d];
      if (other?.kind === 'gap') aside += way * GIVE[d] * (1 - (other.up ?? 0)); // the row runs towards -side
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
const footOf = (down) => -DROP - down * ROW;
/** Rows take turns, so the hook does too: from the front (1) for rows worked on this side, from behind (-1) for the others. */
export const hookSide = (down) => (down % 2 ? 1 : -1);

/** The rung that the hook pulls up, `up` 0..1 into a loop. Its middle is where the hook holds it. */
const pulledUp = (down, up, pose) => finished(0, footOf(down), hookSide(down), 1, pose, { kind: 'gap', up });
const MIDDLE = KEYS / 2;

/** The left needle draws back, so that a loop can be put on it or turned round. */
const MAKE_ROOM = [[0, 0.55], [0.28, -0.42], [0.66, -0.42], [1, 0.55]];
function makingRoom(pose, t) {
  const x = keyframe(MAKE_ROOM, t)[0], { left } = pose;
  return { ...pose, left: { tip: add(left.tip, left.dir, (x - left.tip[0]) / left.dir[0]), dir: left.dir } };
}

/** A loop that is lifted back onto the left needle, `on` 0..1. */
const LIFT = 1.25;
function lifting(on, x, size, pose, home) {
  const off = finished(x, footOf(0), -1, size, pose), to = live(home, x, footOf(0), -1, size, pose);
  const w = smooth(0, 0.72, on), bow = 0.75 * Math.sin(Math.PI * smooth(0, 0.8, on)); // up in front of the needle, then onto it
  return off.map((p, i) => {
    const q = mix(p, to[i], w), high = Math.min(i, KEYS - i) / (KEYS / 2);
    return [q[0], q[1], q[2] + bow * high, q[3], Math.min(-0.001, smooth(0.75, 1, on) - 1)];
  });
}

/** Where the hook is: { down, up } in a ladder, or { on } on the way to the needle; `out` 0..1 = drawn away. */
function hookPose({ down = 0, up = 0, on, out = 0 }, pose, home) {
  const side = on === undefined ? hookSide(down) : 1;
  const held = (on === undefined ? pulledUp(down, up, pose) : lifting(on, 0, 1, pose, home))[MIDDLE];
  const dir = unit([-0.42, 0.46, -0.78 * side]);
  return { at: add(held, dir, -7 * out * out), dir };
}

// ── THE WORKING YARN ────────────────────────────────────────────────────────

const HAND = [1.15, 1.3, -1.25];
const ballAt = (u, extra = 0, wrong = false) => { // off screen; lifted out of the way while the yarn goes round
  if (wrong) {
    const lifted = smooth(1.2, 1.6, u) * (1 - smooth(1.6, 2, u)), forward = smooth(1, 1.25, u) * (1 - smooth(1.55, 1.85, u));
    return [3.6, 3.0 + 2.6 * lifted, lerp(-1.9, 1.8, forward)];
  }
  const lifted = smooth(1.05, 1.4, u) * (1 - smooth(1.5, 2, u)), forward = Math.max(smooth(1.5, 1.9, u) * (1 - smooth(2, 2.8, u)), extra * (1 - smooth(1, 1.7, u)));
  return [3.6 - 2.6 * lifted, 3.0 + 1.8 * lifted, lerp(-1.9, -0.2, forward)];
};

// Wrapping: once round the right needle, near its tip. Seen along the needle, the hand goes
// from above (90) over the back (180) and under (270) to the front (360) and up again.
// Each point: angle round the needle, distance from it, how far behind the tip.
const sides = (needle) => {
  const front = unit(add([0, 0, 1], needle.dir, -needle.dir[2]));
  return [front, cross(needle.dir, front)];
};
function polar(needle, p) {
  const v = add(p, needle.tip, -1), [front, up] = sides(needle);
  const [x, y] = [dot(v, front), dot(v, up)];
  return [Math.atan2(y, x) / DEG, Math.hypot(x, y), -dot(v, needle.dir)];
}
const WRAPPED = [0.95, 1.2, -0.7]; // where the hand ends up, in front of the right needle
const WRAP = [polar(needles(1).right, HAND), [182, 0.95, -0.6], [268, 0.8, 0.3], [352, 0.95, 1.6],
  polar(needles(2).right, WRAPPED).map((v, i) => (i ? v : v + 360))];

// The wrong way round: over the top to the front, under, and up behind.
const WRAP_WRONG = [WRAP[0], [48, 1.0, 2.45], [-25, 1.1, 1.9], [-95, 0.8, 0.7], [-170, 0.95, -0.4], WRAP[0].map((v, i) => (i ? v : v - 360))];

function curve(pts, t) { // smooth curve through all the points, at an even speed per point
  const at = Math.min(1, Math.max(0, t)) * (pts.length - 1), i = Math.min(pts.length - 2, Math.floor(at)), f = at - i;
  const [a, b, c, d] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]];
  return b.map((v, k) => 0.5 * (2 * v + (c[k] - a[k]) * f + (2 * a[k] - 5 * v + 4 * c[k] - d[k]) * f * f + (3 * v - a[k] - 3 * c[k] + d[k]) * f * f * f));
}

// The hand moves at an even speed: time (0..1) for each of 40 equal lengths of the way round.
const inFrame = (needle, [angle, far, behind]) => {
  const [front, up] = sides(needle);
  return add(add(add(needle.tip, needle.dir, -behind), front, far * Math.cos(angle * DEG)), up, far * Math.sin(angle * DEG));
};
const evenly = (way) => {
  const { right } = needles(1.5), at = [0], FINE_STEPS = 400, PARTS = 40;
  let last = inFrame(right, way[0]);
  for (let i = 1; i <= FINE_STEPS; i++) {
    const p = inFrame(right, curve(way, i / FINE_STEPS));
    at.push(at[i - 1] + Math.hypot(...add(p, last, -1)));
    last = p;
  }
  return Array.from({ length: PARTS + 1 }, (_, k) => at.findIndex((d) => d >= (at.at(-1) * k) / PARTS - 1e-9) / FINE_STEPS);
};
const EVEN = evenly(WRAP), EVEN_WRONG = evenly(WRAP_WRONG);
function onTheWay(u, wrong = false) {
  const even = wrong ? EVEN_WRONG : EVEN;
  const f = Math.min(1, Math.max(0, u - 1)) * (even.length - 1), i = Math.min(even.length - 2, Math.floor(f));
  return curve(wrong ? WRAP_WRONG : WRAP, lerp(even[i], even[i + 1], f - i));
}

const HAND_BEHIND = inFrame(needles(2).right, onTheWay(2, true)); // where it is after going the wrong way

/** Where the hand holds the yarn. `extra` = this is the second time round. */
function hand(u, wrong = false, extra = 0) {
  if (u <= 1 && !extra) return HAND;
  if (u >= 3) return HAND;
  if (u > 2) return mix(wrong ? HAND_BEHIND : WRAPPED, HAND, smooth(2, wrong ? 2.4 : 2.8, u));
  const at = inFrame(needles(extra ? 2 : u).right, onTheWay(u, wrong));
  return extra ? mix(WRAPPED, at, smooth(1, 1.55, u)) : at;
}

/** Yarn leaves the needle straight towards the hand: at which angle is that? */
function yarnAngle(u, wrong = false) {
  const [angle, far] = onTheWay(u, wrong), side = Math.acos(Math.min(1, RING / far)) / DEG;
  return wrong ? angle + side : angle - side;
}

export const PULL = [0.34, 0.8, -0.1]; // the way the yarn is pulled to tighten a stitch

const WHEN = { in: 0, wrap: 1, pull: 2, off: 3 };
/** The thing being moved in each step: a needle's tip, the yarn, or the loop that is lifted. */
const STILL = (() => { // as things hang when nothing moves
  const pose = needles(0);
  return { ...pose, neutral: 0, level: 0, hangLeft: drape(pose.left), hangRight: drape(pose.right) };
})();
export function handle(move, progress, down = 0) {
  if (move === 'tug') return add(HAND, PULL, progress);
  if (move === 'hook') return flatten(pulledUp(down, progress, STILL)[MIDDLE]); // each rung: straight up
  if (move === 'lift') return add(flatten(pulledUp(0, 1, STILL)[MIDDLE]), [0, LIFT, 0.5], progress);
  if (move === 'wrap') return hand(1 + progress);
  if (move === 'miswrap') return hand(1 + progress, true);
  // At the end the loop settles down and the needle swings back by itself. The thumb just goes on the way it was going.
  if (move === 'place') {
    const [x, y, z] = rise(3 + progress), past = Math.max(0, progress - 0.5);
    return [x, 0.45 + (past ? 0.2 + 0.2 * past : y), z + 0.1];
  }
  if (move === 'over') {
    const w = lerp(REACH, 1, progress), past = Math.max(0, w - 0.84);
    return add(passing(Math.min(w, 0.84)).left.tip, [-1.2 * past, -0.3 * past, 0]);
  }
  return needles(WHEN[move] + progress).right.tip;
}

const TAIL = 8;
let taut = 0; // 1 = the yarn is being pulled straight
function strand(a, b, t) { // sags a little on its way
  const [from, to] = [flatten(a), flatten(b)];
  const sag = [lerp(from[0], to[0], 0.35), lerp(from[1], to[1], 0.35) - 0.25, Math.min(from[2], to[2]) - 0.12];
  return mix(mix(mix(from, sag, t), mix(sag, to, t), t), mix(from, to, t), taut);
}

/** The stitch being made: KEYS points, then the yarn that runs to the ball. */
function making(u, from, pose, foot, handAt, ball, like = {}) {
  const { wrong = false, extra = 0 } = like;
  const start = flatten(from);
  const right = pose.right;
  const rest = (t) => deep(strand(start, handAt, t));
  // The yarn from t0 along the strand, round the hand and off to the ball.
  const lead = (a, t0) => [
    ...Array.from({ length: TAIL - 3 }, (_, i) => deep(strand(a, handAt, lerp(t0, 0.82, i / (TAIL - 4))))),
    deep(mix(mix(strand(a, handAt, 0.82), mix(handAt, ball, 0.16), 0.5), handAt, 0.5)),
    deep(mix(handAt, ball, 0.2)),
    deep(ball),
  ];
  const tailFrom = (a) => lead(a, 0);
  const resting = Array.from({ length: KEYS }, (_, k) => rest(0.5 * k / KEYS)).concat(lead(start, 0.5));
  if (u <= 0.45) return resting;

  // Everything below is attached to the right needle, `back` behind its tip.
  const slid = wrong ? 1.1 * smooth(1, 1.2, u) * (1 - smooth(1.4, 1.95, u)) : 0; // drawn along the needle by the hand in front
  const back = keyframe([[0, 0.86], [2, 0.86], [2.65, 0.6], [3, 0.56], [4, 0.63]], u)[0] + slid;
  const [first, last] = wrong
    ? keyframe([[0, 100, 104], [1, 100, 104], [1.12, 100, 96], [2, 100, 96], [2, 100, yarnAngle(2, true)], [2.4, 115, -85], [2.87, 155, -48], [3, 200, -30], [4, 205, -25]], u)
    : keyframe([[0, 100, 104], [2, 100, 104], [2, 100, yarnAngle(2)], [2.65, 262, 480], [3, 282, 558], [4, 335, 565]], u);
  const a0 = first, round = u <= 2 && (u > 1 || extra > 0);
  const at = (s) => add(right.tip, right.dir, -s);
  let a1 = !round ? last : wrong ? Math.min(last, yarnAngle(u, true)) : Math.max(last, yarnAngle(u));
  if (extra) a1 = round ? Math.max(yarnAngle(2), yarnAngle(u) + 360) : a1 + 360;
  const centre = at(back);
  const landing = smooth(3, 4, u), loose = lerp(1, slack(LOOSE), landing);
  centre[1] -= (NEEDLE - needleRadius(back)) * landing + RING * (loose - 1); // as in live()
  const twice = extra ? Math.min(1, (a1 - a0) / 360 - 0.6) : 0; // the second round lies next to the first
  const loop = (extra ? TWICE : RING_KEYS).map((t) => deep(ring(right,
    twice > 0 ? add(centre, right.dir, beside(t, twice, 1) / right.dir[0]) : centre, lerp(a0, a1, t), 1, RING * loose, (wrong ? -0.1 : 0.1) * smooth(2.4, 3, u))));
  const more = loop.length - RING_KEYS.length; // points that a single round does not have
  // Pictures with one round and with two are mixed point by point: repeat the end of the shorter one.
  const spread = (keys) => (more ? [...keys.slice(0, 3), ...TWICE.map((t) => sample(keys.slice(3, 10), t)), ...keys.slice(10)] : keys);

  if (u <= 2) {
    const wrapped = [
      from,
      deep(add(mix(start, ring(right, at(back + 0.85), 125, 1, RING + 0.03), 0.55), [0, 0, -0.12])),
      deep(ring(right, at(back + 0.55), 118, 1, RING + 0.02)),
      ...loop,
    ];
    const leave = loop.at(-1);
    wrapped.push(deep(strand(leave, handAt, 0.12)), deep(strand(leave, handAt, 0.24)));
    wrapped.push(...lead(leave, 0.36));
    const w = smooth(0.45, 1, u);
    return spread(resting).map((p, i) => mix(p, wrapped[i], w));
  }

  // Pulled through the old loop: the legs run from the back of the fabric to the needle in front.
  const slip = smooth(3, 4, u);
  const x = pose.shift;
  const done = live(right, 1, foot, 1, LOOSE, pose, 0, 0, { kind: wrong ? 'turned' : extra ? 'double' : undefined });
  const nextFoot = hang([x - 0.5, foot, -DEPTH], pose);
  const leg = (...frames) => deep(keyframe(frames, u)); // behind the fabric, then out to the front
  const through = [
    from,
    leg([2.65, 0.34, -0.98, -0.5], [3, 0.26, -0.9, -0.32]),
    leg([2.65, 0.24, -1.0, -0.42], [3, 0.18, -1.06, wrong ? -0.1 : 0.08]),
    ...loop,
    wrong ? leg([2.65, 0.1, -0.4, -0.43], [3, -0.17, -0.98, 0.16]) : leg([2.65, -0.1, -0.22, -0.72], [3, -0.17, -0.98, 0.0]),
    wrong ? leg([2.65, -0.38, -0.47, -0.45], [3, -0.25, -0.86, -0.34]) : leg([2.65, -0.22, -0.5, -0.74], [3, -0.25, -0.86, -0.34]),
    ...tailFrom([-0.3, -0.72, -0.42]),
  ];
  if (u >= 3) {
    const landed = [from, ...done.slice(1, 3), ...loop, ...done.slice(10 + more), ...tailFrom(nextFoot)];
    return through.map((p, i) => mix(p, landed[i], slip));
  }
  const leave = loop.at(-1);
  const wrapped = [
    from,
    deep(add(mix(start, ring(right, at(back + 0.85), 125, 1, RING + 0.03), 0.55), [0, 0, -0.12])),
    deep(ring(right, at(back + 0.55), lerp(118, wrong ? 160 : 235, smooth(2, 2.6, u)), 1, RING + 0.02)),
    ...loop,
    deep(strand(leave, handAt, 0.12)), deep(strand(leave, handAt, 0.24)),
    ...lead(leave, 0.36),
  ];
  const w = smooth(2, 2.75, u);
  return wrapped.map((p, i) => (i >= 3 && i <= 9 + more ? p : mix(p, through[i], w)));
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

// ── THE WHOLE PICTURE ───────────────────────────────────────────────────────

/**
 * @param work   { stitches, done, below: sizes of the row on the left needle, above: sizes made so far }
 *               (both in the order they were knitted), and one of
 *               cast: true   casting on; `stitches` = loops on the left needle so far
 *               bound: n     binding off; so many stitches have been passed over, `over` 0..1 = the next one is
 *               ending: 0..1 the yarn is cut
 *               Stitches can have a `kind` (see stitches.js). For the one being made: `wrong` = the yarn goes round the
 *               wrong way, `extra` 1 = for the second time, `slip` 0..1 = the needles are pulled apart too early.
 *               For the next one on the left needle, 0..1: `fall` while it drops, `up`, `on`, `flip` or `extra` while
 *               it is put right.
 *               hook: where the crochet hook is, see hookPose
 * @param u      0..4, how far the current stitch is
 * @param turn   { neutral: 0..1, angle } while the work is being turned
 * @param pull   0..1 while the yarn is pulled to tighten the last stitch
 */
export function picture(work, u, turn = { neutral: 0, angle: 0 }, pull = 0) {
  const { stitches: n, done } = work, rowBelow = spread(work.below), rowAbove = spread(work.above);
  taut = pull;
  const next = done < n && !work.cast ? work.below[n - 1 - done] : null;
  // Nothing is knitted here: the work only moves on, and the yarn runs past.
  const skipped = !!next && u > 0 && (work.above[done]?.kind === 'gap' || next.kind === 'gap' || next.kind === 'off');
  const lying = skipped ? undefined : next?.on ?? (next?.kind === 'off' ? 0 : undefined); // off the needle, or on its way back
  const by = skipped ? smooth(0, 4, u) : 0;
  if (skipped) u = 0;
  const placed = work.cast && u > 3, over = work.over ?? 0;
  // The work moves along by one stitch: to the right, or to the left while casting on.
  const shift = placed ? -smooth(3, 3.36, u) : smooth(3, 4, u) * 0.5 + Math.max(0, u - 3) * 0.5 + by;
  let pose = placed ? placing(u) : over > 0 && over < 1 ? passing(over) : needles(work.extra && u < 2 ? 2 : u, turn.neutral);
  const slip = work.slip ?? 0, home = pose.left;
  if (slip) pose.right.tip = add(pose.right.tip, [0.62, 0.16, 0.22], slip);
  if (lying > 0 && lying < 1) pose = makingRoom(pose, lying);
  else if (next?.flip) pose = makingRoom(pose, next.flip);
  else if (next?.extra < 1) pose = makingRoom(pose, 1 - next.extra);
  pose.shift = shift;
  pose.neutral = turn.neutral;
  pose.level = done === n ? 1 : 0;
  pose.hangLeft = drape(pose.left);
  pose.hangRight = drape(pose.right);
  const low = -DROP, high = -DROP + ROW; // feet of the row below, and of the row being made
  const xOf = (col) => done + shift - col; // col 0 = first stitch of this row, on the right

  // The row below, in the order it was knitted: from our left to our right.
  const room = smooth(0.3, 1, u) * (1 - smooth(2.6, 3.4, u));
  const soon = skipped ? smooth(0.85, 1, by) : smooth(3.5, 4, u); // the stitch after this one is about to be the one we look at
  const below = [];
  const startEdge = (x, foot, side) => [
    hang([x + side * 0.5, foot - ROW, side * DEPTH], pose),
    hang([x + side * 0.8, foot - ROW * 0.45, 0], pose),
  ];
  below.push(...startEdge(xOf(n - 1), low, -1));
  for (let col = n - 1; col >= 0; col--) {
    const x = xOf(col), stitch = rowBelow[n - 1 - col], { size, kind } = stitch;
    if (col > done && kind !== 'gap') below.push(...focus(live(home, x, low, -1, size, pose, 0, 0.26 * room, stitch), col === done + 1 && !work.cast ? soon : 0));
    else if (col !== done || skipped || kind === 'gap') below.push(...finished(x, low, -1, size, pose, stitch));
    else if (lying !== undefined) below.push(...(lying < 1 ? lifting(lying, x, size, pose, home) : focus(live(home, x, low, -1, size, pose), 1)));
    else {
      const open = smooth(0.15, 0.8, u) * (1 - 0.35 * smooth(2.9, 3.2, u)) * (1 - smooth(3.1, placed ? 3.36 : 3.5, u));
      const onIt = live(home, placed ? x : Math.min(x + 0.5 * slip, LEFT.tip + 0.2), low, -1, size, pose, open, 0, stitch);
      if (placed) { below.push(...focus(onIt, 1 - smooth(3.5, 4, u))); continue; }
      const fallen = finished(x, low, -1, size, pose, stitch);
      const fall = Math.max(smooth(3.62, 4, u), stitch.fall ?? 0); // once it is past the tip
      const drop = smooth(3.2, 3.5, u); // it falls behind the right needle, not over it
      const tucked = onIt.map(([px, py, pz, d]) => {
        const behind = Math.min(pz, onNeedle(pose.right, px)[2] - RING);
        return [px, py, lerp(pz, behind, drop), d, 0];
      });
      const ends = tucked.length === fallen.length ? fallen : tucked.map((_, i) => sample(fallen, i / (tucked.length - 1)));
      const away = stitch.fall ? 0.7 * Math.sin(Math.PI * stitch.fall) : 0; // falling, it passes behind the right needle
      const last = tucked.length - 1, high = (i) => 1 - Math.abs((2 * i) / last - 1);
      below.push(...focus(tucked.map((p, i) => add(mix(p, ends[i], fall), [0, 0, -1], away * high(i)).concat(mix(p, ends[i], fall).slice(3))), 1 - Math.max(smooth(3.5, 4, u), stitch.fall ?? 0)));
    }
  }
  if (n > done) below.push(hang([xOf(0) + 0.5, low, DEPTH], pose));

  // The row being made, from the right edge to the ball. It starts a little inside the
  // row below, so the two pieces of yarn read as one.
  const tuck = (p) => [p[0] - 0.2, p[1] + 0.03, p[2] - 0.05, p[3], 0];
  const above = [];
  const firstX = xOf(0);
  for (let col = 0; col < done; col++) {
    if (col === 0) { const edge = startEdge(firstX, high, 1); above.push(tuck(edge[0]), ...edge); }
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
  const like = { wrong: !!work.wrong, extra: work.extra ?? 0 };
  const handAt = toWork(add(hand(u, like.wrong, like.extra), PULL, pull)), ball = toWork(ballAt(u, u <= 2 ? like.extra : 0, like.wrong));
  const foot = hang([shift + 0.5 - by, high, -DEPTH], pose);
  if (by && done) above.push(...[0, 0.25, 0.5, 0.75].map((t) => hang([0.5 + by * (1 - t), high - 0.05 * Math.sin(Math.PI * t), -DEPTH], pose)));
  const lit = (keys) => keys.map((p) => [p[0], p[1], p[2], p[3], 1]);
  if (placed) {
    above.push(...lit(settling(u, pose, low, high, -shift, handAt, ball)));
  } else if (work.ending > 0) {
    above.push(...lit(ending(work.ending, high, pose, handAt, ball)));
  } else if (work.cast) {
    above.push(...lit(making(u, hang([0.5, low, DEPTH], pose), pose, high, handAt, ball)));
  } else if (done === 0) {
    const [edge, side] = startEdge(shift, high, 1);
    above.push(tuck(edge));
    const settle = smooth(0.45, 1, u);
    above.push(edge, mix(deep(strand(edge, handAt, 0.06)), side, settle));
    const from = mix(deep(strand(edge, handAt, 0.1)), foot, settle);
    above.push(...lit(making(u, from, pose, high, handAt, ball, like)));
  } else {
    above.push(...lit(making(u, foot, pose, high, handAt, ball, like)));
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
    parting: slip ? { below: (x) => PARTING.below(x, 0, 0.5 * slip), above: PARTING.above } : PARTING,
    shift,
    low,
    below,
    above,
  };
}

/** A finished row on its own: x from the middle of the fabric, y from its own feet. */
export function finishedRow(row, side = 1) {
  const n = row.length;
  const flat = { hangLeft: [0, 0, 0, 0], hangRight: [0, 0, 0, 0], neutral: 0, level: 0 };
  const lift = (p) => [p[0] - 100, p[1], p[2], p[3], p[4]]; // far from x = 0, where nothing bends
  const keys = [];
  const x0 = -100 + side * (n - 1) / 2;
  keys.push(hang([x0 + side * 0.5, -ROW, side * DEPTH], flat), hang([x0 + side * 0.8, -ROW * 0.45, 0], flat));
  spread(row).forEach((s, i) => keys.push(...finished(x0 - side * i, 0, side, s.size, flat, s)));
  keys.push(hang([x0 - side * (n - 0.5), 0, -side * DEPTH], flat));
  return keys.map((p) => lift([p[0] + 200, p[1], p[2], p[3], p[4]]));
}

// ── FROM KEY POINTS TO A SMOOTH THREAD ──────────────────────────────────────

/** Yarn never goes through a needle: push a sample out to the surface. */
function around(out, i, needle, parting) {
  const v = [out[i] - needle.tip[0], out[i + 1] - needle.tip[1], out[i + 2] - needle.tip[2]];
  const s = -dot(v, needle.dir);
  if (s <= 0) return;
  const off = add(v, needle.dir, s);
  if (parting) {
    const way = parting(out[i], Math.hypot(off[0], off[1], off[2]) / NEEDLE);
    off[0] += way; off[2] -= way;
  }
  const far = Math.hypot(off[0], off[1], off[2]), need = needleRadius(s) + YARN * 0.92;
  if (far >= need || far < 1e-4) return;
  const at = add(needle.tip, needle.dir, -s);
  for (let c = 0; c < 3; c++) out[i + c] = at[c] + off[c] * (need / far);
}

/** Which way yarn gives when the right needle comes through (+ = right and behind it). */
export const PARTING = {
  below: (x, away, seam = 0) => (x > seam ? 0.12 : -0.12), // it opens the old loop: right leg behind, left leg in front
  // The working yarn is always behind it, but may lie anywhere on its surface.
  above: (x, away) => 0.12 * (1 - smooth(0.4, 1, away)),
};

/**
 * Yarn under tension: every point is drawn to the middle of its neighbours, and pushed out of
 * the needles again. What is left lies smooth round them. Only where `focus` is above 0.
 */
const TENSION = 14;
function tighten(out, count, needleList, parting) {
  let from = 0, to = count - 1;
  while (from < count && tension(out[from * STRIDE + 4]) <= 0.01) from++;
  while (to > from && tension(out[to * STRIDE + 4]) <= 0.01) to--;
  from = Math.max(1, from); to = Math.min(count - 2, to);
  for (let pass = 0; pass < TENSION; pass++) {
    for (const start of [from, from + 1]) for (let i = start; i <= to; i += 2) {
      const o = i * STRIDE, pull = 0.6 * tension(out[o + 4]);
      for (let c = 0; c < 3; c++) out[o + c] += pull * ((out[o - STRIDE + c] + out[o + STRIDE + c]) / 2 - out[o + c]);
    }
    needleList.forEach((needle, which) => {
      for (let i = from; i <= to; i++) around(out, i * STRIDE, needle, which === 1 ? parting : null);
    });
  }
}

const FINE = 4;
let fine = new Float32Array(0), along = new Float32Array(0);

/** Numbers per sample: x, y, z, depth, focus. */
export const STRIDE = 5;

/**
 * Smooth, evenly spaced samples along the key points, STRIDE numbers for each.
 * Returns how many samples were written to `out`.
 */
export function thread(keys, out, needleList = [], parting = null) {
  // Points on top of each other have no direction, so drop them.
  const pts = keys.filter((p, i) => i === 0 || Math.hypot(p[0] - keys[i - 1][0], p[1] - keys[i - 1][1], p[2] - keys[i - 1][2]) > 0.02);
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
  for (let i = 0, j = 0; i < count; i++) {
    const d = Math.min(i * SPACING, along[n - 1]);
    while (j < n - 2 && along[j + 1] < d) j++;
    const t = (d - along[j]) / (along[j + 1] - along[j] || 1);
    for (let c = 0; c < STRIDE; c++) out[i * STRIDE + c] = lerp(fine[j * STRIDE + c], fine[(j + 1) * STRIDE + c], Math.min(1, t));
  }
  if (needleList.length) tighten(out, count, needleList, parting);
  for (let pass = 0; pass < (needleList.length ? 3 : 0); pass++) {
    needleList.forEach((needle, which) => {
      for (let i = 0; i < count; i++) around(out, i * STRIDE, needle, which === 1 ? parting : null);
    });
    if (pass < 2) for (let i = 1; i < count - 1; i++) for (let c = 0; c < 3; c++) { // ease the bends that pushing made
      out[i * STRIDE + c] = out[i * STRIDE + c] * 0.5 + (out[(i - 1) * STRIDE + c] + out[(i + 1) * STRIDE + c]) * 0.25;
    }
  }
  return count;
}
export const SPACING = 0.1;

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
