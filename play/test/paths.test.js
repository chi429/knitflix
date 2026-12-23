import test from 'node:test';
import assert from 'node:assert/strict';
import { picture, finishedRow, needleRadius, thread, PARTING, STRIDE, KEYS, ROW } from '../src/paths.js';

const N = 12;
const even = (n) => Array.from({ length: n }, () => ({ size: 1 }));
const at = (done, u, turn) => picture({ stitches: N, done, below: even(N), above: even(done) }, u, turn);
const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const STEPS = Array.from({ length: 161 }, (_, i) => i / 40);

test('every point is a real number', () => {
  for (const done of [0, 1, 5, 11]) for (const u of STEPS) {
    const p = at(done, u);
    for (const k of [...p.below, ...p.above]) assert.ok(k.length === 5 && k.every(Number.isFinite), `done ${done}, u ${u}`);
  }
});

test('nothing on screen jumps while a stitch is made', () => {
  let worst = [0];
  for (const done of [0, 1, 6]) for (let i = 1; i < STEPS.length; i++) {
    const a = at(done, STEPS[i - 1]), b = at(done, STEPS[i]);
    for (const row of ['below', 'above']) a[row].forEach((p, k) => {
      if (Math.abs(p[0]) > 3.5) return; // off the screen
      const d = gap(p, b[row][k]);
      if (d > worst[0]) worst = [d, `${row} key ${k - (row === 'above' ? done * KEYS + (done ? 2 : 2) : 0)}, done ${done}, u ${STEPS[i]}`];
    });
  }
  assert.ok(worst[0] < 0.35, `moved ${worst[0].toFixed(3)} in 1/40 of a move: ${worst[1]}`);
});

test('one stitch ends exactly where the next begins', () => {
  for (const done of [0, 3, 10]) {
    const end = at(done, 4), start = at(done + 1, 0);
    for (const side of ['left', 'right']) assert.ok(gap(end.needles[side].tip, start.needles[side].tip) < 1e-9);
    end.below.forEach((p, k) => assert.ok(gap(p, start.below[k]) < 0.03, `below key ${k}: ${gap(p, start.below[k])}`));
    const finished = 3 + (done + 1) * KEYS;
    for (let k = 0; k < finished; k++) assert.ok(gap(end.above[k], start.above[k]) < 0.06, `above key ${k % KEYS}: ${gap(end.above[k], start.above[k])}`);
  }
});

test('turning the work: the back of the right needle becomes the left needle', () => {
  const before = at(N, 0, { neutral: 1, angle: Math.PI }), after = at(0, 0, { neutral: 1, angle: 0 });
  const flip = ([x, y, z]) => [1 - x, y, -z];
  assert.ok(gap(flip(before.needles.right.tip), after.needles.left.tip) < 1e-6);
  for (let k = 0; k < N * KEYS + 2; k++) {
    assert.ok(gap(flip(before.above[k + 1]), after.below[k]) < 0.05, `key ${k}: ${gap(flip(before.above[k + 1]), after.below[k])}`);
  }
});

test('the drawn yarn stays outside the needles', () => {
  const out = new Float32Array(STRIDE * 4000);
  let worst = [0];
  for (const done of [0, 4, 11]) for (const u of STEPS) {
    const p = at(done, u), both = [p.needles.left, p.needles.right];
    for (const row of ['below', 'above']) {
      const count = thread(p[row], out, both, PARTING[row]);
      for (let i = 0; i < count; i++) for (const needle of both) {
        const v = [0, 1, 2].map((c) => needle.tip[c] - out[i * STRIDE + c]);
        const s = v[0] * needle.dir[0] + v[1] * needle.dir[1] + v[2] * needle.dir[2];
        if (s < 0) continue;
        const depth = needleRadius(s) - Math.hypot(...[0, 1, 2].map((c) => v[c] - needle.dir[c] * s));
        if (depth > worst[0]) worst = [depth, `${row} sample ${i}, done ${done}, u ${u}`];
      }
    }
  }
  assert.ok(worst[0] < 0.08, `yarn centre ${worst[0].toFixed(3)} inside: ${worst[1]}`);
});

test('the thread is evenly sampled, without kinks', () => {
  const out = new Float32Array(STRIDE * 4000);
  for (const done of [0, 6]) for (const u of STEPS) {
    const p = at(done, u);
    for (const row of ['below', 'above']) {
      const count = thread(p[row], out, [p.needles.left, p.needles.right], PARTING[row]);
      let sharp = 0;
      for (let i = 1; i < count - 1; i++) {
        const a = [0, 1, 2].map((c) => out[i * STRIDE + c] - out[(i - 1) * STRIDE + c]);
        const b = [0, 1, 2].map((c) => out[(i + 1) * STRIDE + c] - out[i * STRIDE + c]);
        const [la, lb] = [Math.hypot(...a), Math.hypot(...b)];
        assert.ok(la < 0.5, `${row} gap of ${la.toFixed(2)} at sample ${i}, done ${done}, u ${u}`);
        if (la > 0.02 && lb > 0.02 && (a[0] * b[0] + a[1] * b[1] + a[2] * b[2]) / (la * lb) < -0.2) sharp++;
      }
      assert.ok(sharp <= 2, `${sharp} hairpins in ${row}, done ${done}, u ${u}`);
    }
  }
});

test('a finished row is centred and the right height', () => {
  const keys = finishedRow(even(N)).slice(2);
  const xs = keys.map((k) => k[0]);
  assert.ok(Math.abs(Math.min(...xs) + Math.max(...xs)) < 0.1);
  assert.ok(Math.max(...keys.map((k) => k[1])) > ROW, 'loops reach into the next row');
});
