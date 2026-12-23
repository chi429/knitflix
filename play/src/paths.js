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
  [1.00, -1.22, 0.52, -1.24, -0.68, 0.53, -0.54], // through it, crossed behind the left needle
  [2.00, -1.17, 0.59, -1.27, -0.67, 0.54, -0.55],
  [2.33, -0.86, -0.32, -1.23, -0.85, 0.39, -0.73], // dipping, well clear of the left needle
  [2.65, -0.66, -0.34, -0.20, -0.72, 0.43, -0.33], // drawing back, new loop in the opening
  [2.83, -0.48, -0.60, 0.14, -0.90, 0.34, -0.08], // under the left needle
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

const RING_KEYS = [0, 1, 2, 3, 4, 5, 6].map((i) => i / 6);
const deep = (p) => (p.length === 5 ? p : [p[0], p[1], p[2], p[2], 0]);
const focus = (keys, amount) => keys.map((p) => [p[0], p[1], p[2], p[3], amount]);
const flatten = (p) => p.slice(0, 3);

/** A stitch waiting on a needle. `open` 0..1 = pushed apart by the other needle. */
function live(needle, x, foot, side, size, pose, open = 0) {
  const c = ringCentre(needle, x);
  const leg = lerp(0.2 * size, 0.53, open);
  const low = lerp(0.26, 0.44, open);
  const y2 = lerp(foot + 0.4, -0.28, open);
  const z2 = side * DEPTH * (1 - open);
  return [
    hang([x + side * 0.5, foot, -side * DEPTH], pose),
    hang([x + side * low, foot + 0.15, side * DEPTH * 0.5], pose),
    hang([x + side * leg, y2, z2], pose),
    ...RING_KEYS.map((t) => deep(ring(needle, c, lerp(lerp(-25, -50, open), lerp(205, 268, open), t), side, RING * lerp(1, size, 0.5), lerp(0.1, 0.26, open)))),
    // when pushed apart, this leg hooks behind the needle that comes in
    hang([x - side * lerp(leg, 0.6, open), lerp(y2, -0.36, open), lerp(z2, -0.52, open)], pose),
    hang([x - side * low, foot + 0.16, lerp(side * DEPTH * 0.5, -0.36, open)], pose),
  ];
}

/** A finished stitch, held by the row above it. */
function finished(x, foot, side, size, pose) {
  return Array.from({ length: KEYS }, (_, k) => {
    const t = (k / KEYS) * 2 * Math.PI;
    return hang([
      x + side * (0.5 - k / KEYS - NECK * size * Math.sin(2 * t)),
      foot + LOOP * size * (1 - Math.cos(t)),
      -side * DEPTH * Math.cos(3 * t),
    ], pose);
  });
}

// ── THE WORKING YARN ────────────────────────────────────────────────────────

const HAND = [1.15, 1.3, -1.25];
const ballAt = (u) => { // off screen; comes forward while the yarn passes between the needles
  const forward = smooth(1.25, 1.55, u) * (1 - smooth(2, 2.8, u));
  return [3.6, 3.0, lerp(-1.9, -0.2, forward)];
};

// Once round the tip of the right needle, anticlockwise: over the back, then to the front
// between the two needles.
const WRAP = [HAND, [0.1, 1.72, -1.45], [-1.2, 1.55, -1.5], [-1.9, 0.75, -1.25], [-1.35, 0.05, -0.5], [-0.3, 0.3, -0.4], [0.8, 0.9, -0.5]];

function curve(pts, t) { // smooth curve through all the points, at an even speed per point
  const at = Math.min(0.9999, Math.max(0, t)) * (pts.length - 1), i = Math.floor(at), f = at - i;
  const [a, b, c, d] = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]];
  return b.map((v, k) => 0.5 * (2 * v + (c[k] - a[k]) * f + (2 * a[k] - 5 * v + 4 * c[k] - d[k]) * f * f + (3 * v - a[k] - 3 * c[k] + d[k]) * f * f * f));
}

/** Where the hand holds the yarn. */
function hand(u) {
  if (u <= 1 || u >= 3) return HAND;
  return u >= 2 ? mix(WRAP.at(-1), HAND, smooth(2, 2.8, u)) : curve(WRAP, u - 1);
}

/** The thing being moved in each step: the needle's tip, or the yarn while wrapping. */
export function handle(move, progress) {
  return move === 1 ? hand(1 + progress) : needles(move + progress).right.tip;
}

const TAIL = 8;
function strand(a, b, t) { // sags a little on its way
  const [from, to] = [flatten(a), flatten(b)];
  const sag = [lerp(from[0], to[0], 0.35), lerp(from[1], to[1], 0.35) - 0.25, Math.min(from[2], to[2]) - 0.12];
  return mix(mix(from, sag, t), mix(sag, to, t), t);
}

/** The stitch being made: KEYS points, then the yarn that runs to the ball. */
function making(u, from, pose, foot, handAt, ball) {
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
  const back = keyframe([[0, 0.62], [2, 0.62], [2.65, 0.6], [3, 0.56], [4, 0.63]], u)[0];
  const [a0, a1] = keyframe([[0, 100, 104], [1, 100, 104], [2, 100, 415], [2.65, 262, 480], [3, 282, 558], [4, 335, 565]], u);
  const at = (s) => add(right.tip, right.dir, -s);
  const centre = at(back);
  centre[1] -= (NEEDLE - needleRadius(back)) * smooth(3, 4, u); // as in ringCentre
  const loop = RING_KEYS.map((t) => deep(ring(right, centre, lerp(a0, a1, t), 1, RING, 0.1 * smooth(2.4, 3, u))));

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
    return resting.map((p, i) => mix(p, wrapped[i], w));
  }

  // Pulled through the old loop: the legs run from the back of the fabric to the needle in front.
  const slip = smooth(3, 4, u);
  const x = pose.shift;
  const done = live(right, 1, foot, 1, 1, pose);
  const nextFoot = hang([x - 0.5, foot, -DEPTH], pose);
  const leg = (...frames) => deep(keyframe(frames, u)); // behind the fabric, then out to the front
  const through = [
    from,
    leg([2.65, 0.34, -0.98, -0.5], [3, 0.26, -0.9, -0.32]),
    leg([2.65, 0.24, -1.0, -0.42], [3, 0.18, -1.06, 0.08]),
    ...loop,
    leg([2.65, -0.1, -0.22, -0.72], [3, -0.17, -0.98, 0.0]),
    leg([2.65, -0.22, -0.5, -0.74], [3, -0.25, -0.86, -0.34]),
    ...tailFrom([-0.3, -0.72, -0.42]),
  ];
  if (u >= 3) {
    const landed = [from, ...done.slice(1, 3), ...loop, ...done.slice(10), ...tailFrom(nextFoot)];
    return through.map((p, i) => mix(p, landed[i], slip));
  }
  const leave = loop.at(-1);
  const wrapped = [
    from,
    deep(add(mix(start, ring(right, at(back + 0.85), 125, 1, RING + 0.03), 0.55), [0, 0, -0.12])),
    deep(ring(right, at(back + 0.55), lerp(118, 235, smooth(2, 2.6, u)), 1, RING + 0.02)),
    ...loop,
    deep(strand(leave, handAt, 0.12)), deep(strand(leave, handAt, 0.24)),
    ...lead(leave, 0.36),
  ];
  const w = smooth(2, 2.75, u);
  return wrapped.map((p, i) => (i >= 3 && i <= 9 ? p : mix(p, through[i], w)));
}

// ── THE WHOLE PICTURE ───────────────────────────────────────────────────────

/**
 * @param work   { stitches, done, below: sizes of the row on the left needle, above: sizes made so far }
 *               (both in the order they were knitted)
 * @param u      0..4, how far the current stitch is
 * @param turn   { neutral: 0..1, angle } while the work is being turned
 */
export function picture(work, u, turn = { neutral: 0, angle: 0 }) {
  const { stitches: n, done } = work;
  const shift = smooth(3, 4, u) * 0.5 + Math.max(0, u - 3) * 0.5; // the work moves along by one stitch
  const pose = needles(u, turn.neutral);
  pose.shift = shift;
  pose.neutral = turn.neutral;
  pose.level = done === n ? 1 : 0;
  pose.hangLeft = drape(pose.left);
  pose.hangRight = drape(pose.right);
  const low = -DROP, high = -DROP + ROW; // feet of the row below, and of the row being made
  const xOf = (col) => done + shift - col; // col 0 = first stitch of this row, on the right

  // The row below, in the order it was knitted: from our left to our right.
  const below = [];
  const startEdge = (x, foot, side) => [
    hang([x + side * 0.5, foot - ROW, side * DEPTH], pose),
    hang([x + side * 0.8, foot - ROW * 0.45, 0], pose),
  ];
  below.push(...startEdge(xOf(n - 1), low, -1));
  for (let col = n - 1; col >= 0; col--) {
    const x = xOf(col), size = work.below[n - 1 - col].size;
    if (col > done) below.push(...focus(live(pose.left, x, low, -1, size, pose), col === done + 1 ? smooth(3.5, 4, u) : 0));
    else if (col < done) below.push(...finished(x, low, -1, size, pose));
    else {
      const open = smooth(0.15, 0.8, u) * (1 - 0.35 * smooth(2.9, 3.2, u)) * (1 - smooth(3.1, 3.5, u));
      const onIt = live(pose.left, Math.min(x, LEFT.tip + 0.2), low, -1, size, pose, open);
      const fallen = finished(x, low, -1, size, pose);
      const fall = smooth(3.62, 4, u); // once it is past the tip
      const drop = smooth(3.2, 3.5, u); // it falls behind the right needle, not over it
      const tucked = onIt.map(([px, py, pz, d]) => {
        const behind = Math.min(pz, onNeedle(pose.right, px)[2] - RING);
        return [px, py, lerp(pz, behind, drop), d, 0];
      });
      below.push(...focus(tucked.map((p, i) => mix(p, fallen[i], fall)), 1 - smooth(3.5, 4, u)));
    }
  }
  below.push(hang([xOf(0) + 0.5, low, DEPTH], pose));

  // The row being made, from the right edge to the ball. It starts a little inside the
  // row below, so the two pieces of yarn read as one.
  const tuck = (p) => [p[0] - 0.2, p[1] + 0.03, p[2] - 0.05, p[3], 0];
  const above = [];
  const firstX = xOf(0);
  for (let col = 0; col < done; col++) {
    if (col === 0) { const edge = startEdge(firstX, high, 1); above.push(tuck(edge[0]), ...edge); }
    above.push(...live(pose.right, xOf(col), high, 1, work.above[col].size, pose));
  }
  const toWork = ([x, y, z]) => { // the hand and the ball stay put while the work turns
    const [c, s] = [Math.cos(turn.angle), Math.sin(turn.angle)];
    return [0.5 + (x - 0.5) * c - z * s, y, (x - 0.5) * s + z * c];
  };
  const handAt = toWork(hand(u)), ball = toWork(ballAt(u));
  const foot = hang([shift + 0.5, high, -DEPTH], pose);
  const lit = (keys) => keys.map((p, i) => [p[0], p[1], p[2], p[3], i < KEYS ? 1 - smooth(3.5, 4, u) * (1 - i / KEYS) : 1]);
  if (done === 0) {
    const [edge, side] = startEdge(shift, high, 1);
    above.push(tuck(edge));
    const settle = smooth(0.45, 1, u);
    above.push(edge, mix(deep(strand(edge, handAt, 0.06)), side, settle));
    const from = mix(deep(strand(edge, handAt, 0.1)), foot, settle);
    above.push(...lit(making(u, from, pose, high, handAt, ball)));
  } else {
    above.push(...lit(making(u, foot, pose, high, handAt, ball)));
  }

  return {
    needles: { left: pose.left, right: pose.right },
    hang: { left: pose.hangLeft, right: pose.hangRight },
    centre: done + shift - (n - 1) / 2, // x of the middle of the fabric
    low,
    below,
    above,
  };
}

/** A finished row on its own: x from the middle of the fabric, y from its own feet. */
export function finishedRow(row, side = 1) {
  const n = row.length;
  const flat = { hangLeft: [0, 0, 0, 0], hangRight: [0, 0, 0, 0], neutral: 0, level: 0 };
  const lift = (p) => [p[0] - 100, p[1], p[2], p[3], 0]; // far from x = 0, where nothing bends
  const keys = [];
  const x0 = -100 + side * (n - 1) / 2;
  keys.push(hang([x0 + side * 0.5, -ROW, side * DEPTH], flat), hang([x0 + side * 0.8, -ROW * 0.45, 0], flat));
  row.forEach((s, i) => keys.push(...finished(x0 - side * i, 0, side, s.size, flat)));
  keys.push(hang([x0 - side * (n - 0.5), 0, -side * DEPTH], flat));
  return keys.map((p) => lift([p[0] + 200, p[1], p[2], p[3]]));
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
  below: (x) => (x > 0 ? 0.12 : -0.12), // it opens the old loop: right leg behind, left leg in front
  // The working yarn is always behind it, but may lie anywhere on its surface.
  above: (x, away) => 0.12 * (1 - smooth(0.4, 1, away)),
};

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
