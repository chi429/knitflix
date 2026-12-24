// Makes src/pace.js: how to get through the poses of paths.js at an even speed. After changing a pose, run:
//   node play/tools/pace.js
//
// From one pose to the next can be a long way, or a short one. What you see moving most should go at the same speed
// all the way through a movement, only a little slower round a corner, as a hand does. That can be a needle's tip or its
// other end, the hand with the yarn, or a loop that slips off.
import { writeFileSync } from 'node:fs';
import { CLOCKS } from '../src/pace.js';
import { picture, handle, REACH } from '../src/paths.js';
import { MOVES as STEPS } from '../src/stitches.js';

const PARTS = 56, LOOKS = 336;
const COUNTS = { hand: 1, tip: 1, middle: 0.45, end: 0.3, yarn: 0.7, swing: 0.5, thumb: 0.8 }; // the eye is on the stitch
const DEPTH = 0.4;                // coming towards us is hard to see, but it is the way through the loop: give it some time...
const CORNER = 1.5, ROUND = 0.16; // how much slower round a corner, and how close to it
const MOVES = ['in', 'inTwo', 'yo', 'wrap', 'miswrap', 'pull', 'off', 'inP', 'wrapP', 'miswrapP', 'pullP', 'offP', 'front', 'place', 'reach', 'over',
  'loop', 'dip', 'draw', 'knot', 'under', 'catch', 'fetch', 'snug'];

// A wide screen shows the needles as far as this from their tips, in stitch widths.
const ALONG = { tip: 0, middle: 3, end: 6 };
/** Where a point is on the screen: the camera of scene.js, close by. And how far it is from us. */
const { cos, sin } = Math, YAW = 0.05, PITCH = 0.13, FAR = 5 / 2 / Math.tan(13 * Math.PI / 180);
const AXES = [[cos(YAW), 0, -sin(YAW)], [-sin(YAW) * sin(PITCH), cos(PITCH), -cos(YAW) * sin(PITCH)], [sin(YAW) * cos(PITCH), sin(PITCH), cos(YAW) * cos(PITCH)]];
function onScreen([x, y, z]) {
  const [right, up, near] = AXES.map((a) => a[0] * (x + 0.3) + a[1] * (y - 0.1) + a[2] * z), size = FAR / (FAR - near);
  return [right * size, up * size, near];
}

const row = (n) => Array.from({ length: n }, () => ({ size: 1 }));
/** The picture at moment `t`, 0..1, of a movement. */
function pictureOf(route, t) {
  const purl = route.endsWith('P'), move = purl ? route.slice(0, -1) : route;
  for (const [i, steps] of [STEPS.knot, STEPS.long].entries()) if (steps.includes(route)) return picture({ long: true, stitches: 6, done: 3 * i, above: row(3 * i) }, Math.min(3.999999, steps.indexOf(route) + t));
  if (move === 'place') return picture({ cast: true, stitches: 4, done: 0, below: row(4), above: [] }, 3 + Math.max(t, 1e-6));
  if (move === 'over' || move === 'reach') return picture({ stitches: 6, done: 4, below: row(6), above: row(4), bound: 2, over: move === 'over' ? REACH + (1 - REACH) * t : REACH * t }, 0);
  if (move === 'front') return picture({ stitches: 6, done: 3, below: row(6), above: row(3), front: t }, 0);
  const like = { purl, wrong: move === 'miswrap', how: { inTwo: 'two', yo: 'yo' }[move] };
  return picture({ stitches: 6, done: 3, below: row(6), above: row(3), ...like }, ({ wrap: 1, miswrap: 1, pull: 2, off: 3 }[move] ?? 0) + t);
}
/** What you hold. The left needle gets into place by itself. */
const held = (route, t) => (route === 'reach' ? pictureOf(route, t).needles.left.tip : handle(route, t));
/** Everything in it that can move, on the screen. The yarn only close to the stitch, and as far as the hand that holds it. `swing` = all the yarn, and in space. */
function moving(route, t) {
  const { needles, fingers, below, above } = pictureOf(route, t), yarn = [...below, null, ...above.slice(0, -2)], at = (s) => Object.values(needles).map(({ tip, dir }) => onScreen(tip.map((v, i) => v - s * dir[i])));
  return {
    hand: [onScreen(held(route, t))], thumb: [fingers ? onScreen(fingers.thumb.tip) : null], tip: at(ALONG.tip), middle: at(ALONG.middle), end: at(ALONG.end),
    yarn: yarn.map((p) => (p && Math.abs(p[0] + 0.3) < 1.9 && Math.abs(p[1]) < 1.9 ? onScreen(p) : null)), swing: yarn.map((p) => (p && Math.abs(p[0]) < 3.5 ? p : null)),
  };
}
const apart = (a, b, depth) => (a && b ? Math.hypot(a[0] - b[0], a[1] - b[1], (a[2] - b[2]) * depth) : 0);
/** How fast does each of them go, in every one of `n` equal parts of a movement? In stitch widths for the whole movement. */
export function speeds(route, n, depth = 0) {
  const shots = Array.from({ length: n + 1 }, (_, i) => moving(route, i / n));
  return shots.slice(1).map((shot, i) => Object.fromEntries(Object.keys(shot).map((what) => [what, n * Math.max(...shot[what].map((p, k) => apart(p, shots[i][what][k], what === 'swing' ? 1 : depth)))])));
}

function clockOf(route) {
  const steps = speeds(route, LOOKS, DEPTH).map((v) => Math.max(...Object.keys(v).map((what) => COUNTS[what] * v[what])));
  const add = (list) => list.reduce((sums, v) => [...sums, sums.at(-1) + v], [0]);
  const hand = Array.from({ length: LOOKS + 1 }, (_, i) => onScreen(held(route, i / LOOKS))), along = add(hand.slice(1).map((p, i) => apart(p, hand[i], DEPTH)));
  const at = add(steps.map((_, i) => {
    let sum = 0, a = i, b = i;
    for (let k = -7; k <= 7; k++) sum += (8 - Math.abs(k)) * (steps[i + k] ?? steps[i]) / 64; // one bit of yarn that jumps should not stop everything
    while (a > 0 && along[i] - along[a] < ROUND) a--;
    while (b < LOOKS && along[b] - along[i] < ROUND) b++;
    const way = along[b] - along[a];
    return way > 0.1 ? sum / Math.max(0.4, 1 - CORNER * (1 - apart(hand[a], hand[b], DEPTH) / way)) : sum;
  }));
  return Array.from({ length: PARTS + 1 }, (_, k) => {
    const d = (at.at(-1) * k) / PARTS, i = Math.max(1, at.findIndex((v) => v >= d - 1e-9));
    return Math.round((1000 * (i - 1 + (d - at[i - 1]) / (at[i] - at[i - 1]))) / LOOKS);
  });
}

if (process.argv[1] === import.meta.filename) {
  for (const route of Object.keys(CLOCKS)) delete CLOCKS[route]; // without a clock, a movement goes by the times of its poses
  const lines = MOVES.map((route) => `  ${route}: [${clockOf(route).join(', ')}],\n`).join('');
  writeFileSync(new URL('../src/pace.js', import.meta.url), `// Made by tools/pace.js, do not change it by hand.
// For each movement: which moment of its poses (in thousandths) is due after equal parts of the way?
export const CLOCKS = {
${lines}};
`);
}
