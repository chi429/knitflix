// Every movement goes at an even speed, so that you can see where the yarn and the needles go.
import test from 'node:test';
import assert from 'node:assert/strict';
import { CLOCKS } from '../src/pace.js';
import { picture, handle, pace, thread, setFabric, LetGo, ROUTES, STRIDE } from '../src/paths.js';
import { Knitting } from '../src/stitches.js';
import { speeds } from '../tools/pace.js';

const N = 12, even = (n) => Array.from({ length: n }, () => ({ size: 1 })), purled = (n) => even(n).map((s) => ({ ...s, purl: true }));
const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const TOLD = 'the poses have changed: run node play/tools/pace.js';

test('a clock only goes forward, from the beginning of a movement to its end', () => {
  for (const [route, clock] of Object.entries(CLOCKS)) {
    assert.ok(route === 'reach' || ROUTES.includes(route), route);
    assert.deepEqual([clock[0], clock.at(-1)], [0, 1000], route);
    clock.slice(1).forEach((v, i) => assert.ok(v > clock[i], `${route}: ${clock[i]}, ${v}`));
    assert.deepEqual([pace(route, 0), pace(route, 1)], [0, 1]);
  }
});

test('what you see moving is never much faster than the rest of that movement, and never stands still', () => {
  // On the screen, in stitch widths for the whole movement. The hand and the tips count in full, the yarn a little less.
  const seen = (v) => Math.max(v.hand, v.tip, 0.8 * v.thumb, 0.7 * v.yarn, 0.45 * v.middle, 0.3 * v.end);
  for (const route of Object.keys(CLOCKS)) {
    const list = speeds(route, 28).map(seen), mean = list.reduce((a, b) => a + b, 0) / list.length;
    assert.ok(Math.max(...list) < 1.45 * mean, `${route}: ${(Math.max(...list) / mean).toFixed(2)} times the average; ${TOLD}`);
    assert.ok(Math.min(...list) > 0.25 * mean, `${route}: ${(Math.min(...list) / mean).toFixed(2)} of the average; ${TOLD}`);
  }
});

test('the thumb holds the tip of the needle all the way', () => {
  const at = (u, purl) => picture({ stitches: N, done: 5, below: even(N), above: purl ? purled(5) : even(5), purl, front: purl ? 1 : 0 }, u);
  // Purling, the needle dodges round the front of the loop first, and the thumb does not.
  for (const [route, from, purl, start = 0] of [['in', 0, false], ['pull', 2, false], ['pullP', 2, true], ['inP', 0, true, 0.75]]) for (let p = start; p < 1; p += 0.05) {
    const far = gap(handle(route, p), at(from + p, purl).needles.right.tip);
    assert.ok(far < 0.02, `${route}, ${p.toFixed(2)}: ${far.toFixed(3)}`);
  }
});

/** The yarn as it is drawn, 60 pictures a second, when a movement takes 2 seconds. */
const lace = (() => {
  const k = new Knitting({ stitches: 8, fabric: 'lace' });
  for (let row = 0; row < 4; row++) {
    while (!k.waiting) { k.advance(1.001); if (k.checking) k.pull(0.6); if (k.done === k.stitches) k.finishRow(); }
    if (row < 3) k.nextRow('knit');
  }
  return (done) => (t) => picture({ stitches: 8, done, below: k.finished.at(-1), above: k.current.slice(0, done), front: 0, corner: !!k.finished.at(-2).at(-1).purl, how: k.howOf(done), coming: k.howOf(done + 1) }, t);
})();
const FILMS = {
  'casting on': [4, (t) => picture({ cast: true, stitches: 5, done: 0, below: even(5), above: [] }, t)],
  knitting: [4, (t) => picture({ stitches: N, done: 5, below: even(N), above: even(5) }, t)],
  purling: [4, (t) => picture({ stitches: N, done: 5, below: even(N), above: purled(5), purl: true, front: 1 }, t)],
  'passing over': [1, (t) => picture({ stitches: N, done: 7, below: even(N), above: even(7), bound: 5, over: t }, 0)],
  'two together': [4, lace(2), 'lace'],
  'the slip knot': [4, (t) => picture({ long: true, stitches: 6, done: 0, above: [] }, Math.min(t, 3.9999))],
  'casting on with a long tail': [4, (t) => picture({ long: true, stitches: 6, done: 3, above: even(3) }, Math.min(t, 3.9999))],
  'the last loop of a long tail': [4, (t) => picture({ long: true, stitches: 6, done: 5, above: even(5) }, Math.min(t, 3.9999))],
};
for (const [name, [length, film, fabric = 'garter']] of Object.entries(FILMS)) test(`${name}: where a needle lets go, the drawn yarn does not jump`, () => {
  setFabric(fabric);
  try {
    const out = new Float32Array(STRIDE * 4000), ease = { below: new LetGo(), above: new LetGo() }, STEPS = 120;
    let was = null, worst = [0];
    for (let i = 0; i <= length * STEPS; i++) {
      const p = film(i / STEPS), now = {};
      for (const row of ['below', 'above']) {
        const count = thread(p[row], out, [p.needles.left, p.needles.right], p.parting[row]);
        ease[row].ease(out, count, p[row].length, 1 / 60, 1 / STEPS);
        now[row] = Array.from({ length: count }, (_, k) => [out[k * STRIDE], out[k * STRIDE + 1], out[k * STRIDE + 2]]).filter(([x, y]) => Math.abs(x) < 2.2 && Math.abs(y) < 1.7);
        // How far is each bit of yarn from where any yarn is in the next picture?
        if (was) for (const q of was[row]) {
          if (Math.abs(q[0]) > 1.9 || Math.abs(q[1]) > 1.4) continue;
          let near = 9;
          for (const r of now[row]) near = Math.min(near, (q[0] - r[0]) ** 2 + (q[1] - r[1]) ** 2 + 0.16 * (q[2] - r[2]) ** 2); // seen on the screen, depth counts less
          near = Math.sqrt(near);
          if (near > worst[0]) worst = [near, `${row} at ${q.map((v) => v.toFixed(1))}, ${(i / STEPS).toFixed(3)}`];
        }
      }
      was = now;
    }
    assert.ok(worst[0] < 0.27, `moved ${worst[0].toFixed(2)} in one picture: ${worst[1]}`);
  } finally { setFabric('garter'); }
});

// A bit of yarn that goes to and fro from one picture to the next is far from the middle between where it was and where it will be.
for (const name of ['knitting', 'purling', 'two together']) test(`${name}: the yarn does not shake`, () => {
  const [length, film, fabric = 'garter'] = FILMS[name], STEPS = 100;
  setFabric(fabric);
  try {
    const out = new Float32Array(STRIDE * 4000), pictures = Array.from({ length: length * STEPS + 1 }, (_, i) => {
      const p = film(i / STEPS);
      return ['below', 'above'].map((row) => Float32Array.from(out.subarray(0, STRIDE * thread(p[row], out, [p.needles.left, p.needles.right], p.parting[row]))));
    });
    const closest = (line, at) => { // the closest place on the line, not only the closest sample
      let near = 0.25, found = null;
      for (let k = 0; k + STRIDE < line.length; k += STRIDE) {
        if (Math.abs(line[k] - at[0]) > 0.6 || Math.abs(line[k + 1] - at[1]) > 0.6) continue;
        const a = [line[k], line[k + 1], line[k + 2]], b = [line[k + STRIDE] - a[0], line[k + STRIDE + 1] - a[1], line[k + STRIDE + 2] - a[2]];
        const t = Math.min(1, Math.max(0, a.reduce((sum, v, c) => sum + (at[c] - v) * b[c], 0) / (b[0] ** 2 + b[1] ** 2 + b[2] ** 2 || 1)));
        const place = a.map((v, c) => v + t * b[c]), far = gap(place, at) ** 2;
        if (far < near) { near = far; found = place; }
      }
      return found;
    };
    let shaking = 0;
    for (let i = 1; i < pictures.length - 1; i++) shaking += pictures[i].some((line, row) => {
      for (let k = 0; k < line.length; k += STRIDE) {
        const at = [line[k], line[k + 1], line[k + 2]];
        if (Math.abs(at[0] + 0.3) > 1.6 || Math.abs(at[1]) > 1.4) continue;
        const [a, b] = [closest(pictures[i - 1][row], at), closest(pictures[i + 1][row], at)];
        if (a && b && Math.hypot(at[0] - (a[0] + b[0]) / 2, at[1] - (a[1] + b[1]) / 2, 0.4 * (at[2] - (a[2] + b[2]) / 2)) > 0.03) return true; // depth counts less on the screen
      }
      return false;
    });
    assert.ok(shaking < 0.1 * pictures.length, `in ${shaking} of ${pictures.length} pictures`);
  } finally { setFabric('garter'); }
});

test('yarn that was let go of comes to rest, and then nothing is left to draw', () => {
  const out = new Float32Array(STRIDE * 4000), yarn = new LetGo(), film = FILMS['casting on'][1];
  const draw = (t, dt, moved) => { const p = film(t), count = thread(p.above, out, [p.needles.left, p.needles.right], p.parting.above); yarn.ease(out, count, p.above.length, dt, moved); return out.slice(0, count * STRIDE); };
  let most = 0;
  for (let i = 0; i <= 480; i++) { draw(i / 120, 1 / 60, 1 / 120); most = Math.max(most, yarn.left); }
  assert.ok(most > 0.1, 'something was let go of');
  for (let i = 0; i < 40; i++) draw(4, 1 / 60, 0);
  assert.equal(yarn.left, 0);
  const rested = draw(4, 1 / 60, 0), p = film(4), count = thread(p.above, out, [p.needles.left, p.needles.right], p.parting.above);
  for (let i = 0; i < count * STRIDE; i++) assert.ok(Math.abs(rested[i] - out[i]) < 1e-5);
});
