import test from 'node:test';
import assert from 'node:assert/strict';
import { LOOSE, TIGHT } from '../src/stitches.js';
import { picture, finishedRow, castOnEdge, interlock, setFabric, handle, needleRadius, smooth, thread, BEND, STRIDE, KEYS, ROW, REACH, YARN } from '../src/paths.js';

const N = 12;
const even = (n) => Array.from({ length: n }, () => ({ size: 1 }));
/** The newest stitch is still loose, as it is just after it was made. */
const made = (done) => Array.from({ length: done }, (_, i) => ({ size: i === done - 1 ? LOOSE : 1 }));
const at = (done, u, turn, above = even(done)) => picture({ stitches: N, done, below: even(N), above }, u, turn);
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
    const end = at(done, 4), start = at(done + 1, 0, undefined, made(done + 1));
    for (const side of ['left', 'right']) assert.ok(gap(end.needles[side].tip, start.needles[side].tip) < 1e-9);
    end.below.forEach((p, k) => assert.ok(gap(p, start.below[k]) < 0.03, `below key ${k}: ${gap(p, start.below[k])}`));
    const finished = 3 + (done + 1) * KEYS;
    for (let k = 0; k < finished; k++) assert.ok(gap(end.above[k], start.above[k]) < 0.06, `above key ${k % KEYS}: ${gap(end.above[k], start.above[k])}`);
  }
});

test('turning the work: loops that came out wrong stay as they are', () => {
  for (const kind of ['turned', 'double', 'gap']) {
    const row = even(N).map((s, i) => (i === 4 ? { ...s, kind } : s));
    const [before, after] = [at(N, 0, { neutral: 1, angle: Math.PI }, row), picture({ stitches: N, done: 0, below: row, above: [] }, 0, { neutral: 1, angle: 0 })];
    for (let k = 0; k < N * KEYS + 2; k++) {
      const [x, y, z] = before.above[k + 1];
      assert.ok(gap([1 - x, y, -z], after.below[k]) < 0.05, `${kind}, key ${k}`);
    }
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
      const count = thread(p[row], out, both, p.parting[row]);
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
      const count = thread(p[row], out, [p.needles.left, p.needles.right], p.parting[row]);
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

test('the strand that the first loops stand on goes behind their feet, not through them', () => {
  const n = 6, points = (keys, ...needles) => {
    const out = new Float32Array(3000 * STRIDE), count = thread(keys, out, ...needles);
    return Array.from({ length: count }, (_, i) => [...out.subarray(i * STRIDE, i * STRIDE + 3)]);
  };
  const check = (name, strand, loops) => {
    const away = strand.map((p) => Math.min(...loops.map((q) => gap(p, q)))), pressed = away.filter((d) => d < 1.8 * YARN).length / away.length;
    assert.ok(Math.min(...away) > 1.6 * YARN, `${name}: ${Math.min(...away).toFixed(2)} from the middle of a loop`);
    assert.ok(pressed < 0.3, `${name}: pressed into the loops along ${Math.round(100 * pressed)}% of its length`);
  };
  try {
    for (const fabric of ['garter', 'stockinette', 'lace']) {
      setFabric(fabric);
      const strand = points(castOnEdge(n)).filter(([x]) => Math.abs(x) < 2);
      check(`${fabric}, once it is knitted`, strand, points(finishedRow(interlock(even(n), even(n).map((s) => ({ ...s, purl: fabric !== 'garter' }))))));
      // While casting on it is seen from the other side, and all of it hangs from the needles.
      const p = picture({ cast: true, stitches: n, done: 0, below: even(n), above: [] }, 0), { left, right } = p.hang;
      const loops = points(p.below, [p.needles.left, p.needles.right], p.parting.below).map(([x, y, z]) => {
        const w = smooth(...BEND, x), low = (k) => (left[k] + left[k + 1] * x) * (1 - w) + (right[k] + right[k + 1] * x) * w;
        return [x, y - low(0) - p.low, z - low(2)];
      });
      check(`${fabric}, casting on`, strand.map(([x, y, z]) => [1 - n / 2 - 0.5 - x, y, -z]), loops);
    }
  } finally { setFabric('garter'); }
});

test('while casting on, that strand grows with the loops, and the rest of it stays where it is', () => {
  const n = 8, points = (keys) => {
    const out = new Float32Array(3000 * STRIDE), count = thread(keys, out);
    return Array.from({ length: count }, (_, i) => [...out.subarray(i * STRIDE, i * STRIDE + 3)]);
  };
  const whole = points(castOnEdge(n));
  for (let loops = 1; loops <= n; loops += 0.05) {
    const strand = points(castOnEdge(n, loops)), end = n / 2 - loops;
    assert.ok(Math.abs(strand.at(-1)[0] - end) < 1e-6, `${loops.toFixed(2)} loops: it ends at ${strand.at(-1)[0].toFixed(2)}, not at ${end.toFixed(2)}`);
    for (const p of strand) if (p[0] > end + 0.6) assert.ok(Math.min(...whole.map((q) => gap(p, q))) < 0.08, `${loops.toFixed(2)} loops: it moved at ${p[0].toFixed(2)}`);
  }
});

test('yarn never curls up into a lump', () => {
  // For every stretch of 0.8 along the stitch being made: how far apart are its two ends?
  const out = new Float32Array(STRIDE * 4000), LONG = 8;
  let worst = [9];
  for (const u of STEPS) {
    const p = at(5, u);
    for (const row of ['below', 'above']) {
      const count = thread(p[row], out, [p.needles.left, p.needles.right], p.parting[row]);
      for (let i = LONG; i < count; i++) {
        const a = (i - LONG) * STRIDE, b = i * STRIDE;
        if (out[a + 4] < 0.99 || out[b + 4] < 0.99) continue;
        let long = 0;
        for (let k = a; k < b; k += STRIDE) long += Math.hypot(out[k + STRIDE] - out[k], out[k + STRIDE + 1] - out[k + 1], out[k + STRIDE + 2] - out[k + 2]);
        const open = Math.hypot(out[b] - out[a], out[b + 1] - out[a + 1], out[b + 2] - out[a + 2]) / long;
        if (open < worst[0]) worst = [open, `${row} at ${[0, 1, 2].map((c) => out[(i - LONG / 2) * STRIDE + c].toFixed(2))}, u ${u}`];
      }
    }
  }
  assert.ok(worst[0] > 0.45, `folded to ${worst[0].toFixed(2)} of its length: ${worst[1]}`);
});

test('the needle tip stays in sight while the yarn goes round it', () => {
  const out = new Float32Array(STRIDE * 4000);
  for (const u of STEPS.filter((v) => v >= 1.7 && v <= 2)) {
    const p = at(5, u), { tip, dir } = p.needles.right;
    const count = thread(p.above, out, [p.needles.left, p.needles.right], p.parting.above);
    for (let i = 0; i < count; i++) {
      const [x, y] = [out[i * STRIDE] - (tip[0] - dir[0] * 0.2), out[i * STRIDE + 1] - (tip[1] - dir[1] * 0.2)];
      assert.ok(Math.hypot(x, y) > 0.25, `yarn over the tip at u ${u}`);
    }
  }
});

test('pulling the yarn makes the last loop smaller', () => {
  const height = (size) => {
    const out = new Float32Array(STRIDE * 4000), p = at(3, 0, undefined, [{ size: 1 }, { size: 1 }, { size }]);
    const count = thread(p.above, out, [p.needles.left, p.needles.right], p.parting.above);
    const ys = [];
    for (let i = 0; i < count; i++) if (Math.abs(out[i * STRIDE] - 1) < 0.5 && out[i * STRIDE + 4] > 0.99) ys.push([out[i * STRIDE], out[i * STRIDE + 2]]);
    return Math.max(...ys.map((p) => p[1])) - Math.min(...ys.map((p) => p[1]));
  };
  assert.ok(height(LOOSE) > height(1) + 0.1 && height(1) >= height(TIGHT));
});

// ── CASTING ON, BINDING OFF, THE END ────────────────────────────────────────

/** The row on the left needle, with something special about the stitch that is knitted sixth. */
const odd = (stitch) => even(N).map((s, i) => (i === N - 1 - 5 ? { ...s, ...stitch } : s));
const purled = (n) => even(n).map((s) => ({ ...s, purl: true })), ribbed = even(N).map((s, i) => (i % 4 > 1 ? { ...s, purl: true } : s));
const PURLING = { stitches: N, done: 5, below: even(N), above: purled(5), purl: true, front: 1 };
/** Passing a loop over is two movements: first the left needle gets into place. */
const passed = (t) => (t < 1 ? REACH * t : REACH + (1 - REACH) * (t - 1));
const FILMS = {
  'casting on, 2nd loop': [4, (t) => picture({ cast: true, stitches: 1, done: 0, below: made(1), above: [] }, t)],
  'casting on, 6th loop': [4, (t) => picture({ cast: true, stitches: 5, done: 0, below: made(5), above: [] }, t)],
  'passing over, first': [2, (t) => picture({ stitches: N, done: 2, below: even(N), above: made(2), bound: 0, over: passed(t) }, 0)],
  'passing over, later': [2, (t) => picture({ stitches: N, done: 7, below: even(N), above: made(7), bound: 5, over: passed(t) }, 0)],
  'passing over, last': [2, (t) => picture({ stitches: N, done: N, below: even(N), above: made(N), bound: N - 2, over: passed(t) }, 0)],
  'knitting while binding off': [4, (t) => picture({ stitches: N, done: 6, below: even(N), above: even(6), bound: 5 }, t)],
  'wrapping the wrong way': [4, (t) => picture({ stitches: N, done: 5, below: even(N), above: even(5), wrong: true }, t)],
  'wrapping again': [3, (t) => picture({ stitches: N, done: 5, below: even(N), above: even(5), extra: 1 }, 1 + t)],
  'knitting a loop that sits back to front': [4, (t) => picture({ stitches: N, done: 5, below: odd({ kind: 'turned' }), above: even(5) }, t)],
  'knitting a double loop': [4, (t) => picture({ stitches: N, done: 5, below: odd({ kind: 'double' }), above: even(5) }, t)],
  'turning a loop round': [2, (t) => picture({ stitches: N, done: 5, below: odd({ kind: 'turned', flip: t / 2 }), above: even(5) }, 0)],
  'letting the extra round go': [2, (t) => picture({ stitches: N, done: 5, below: odd({ kind: 'double', extra: 1 - t / 2 }), above: even(5) }, 0)],
  'pulling the needles apart': [1, (t) => picture({ stitches: N, done: 5, below: even(N), above: even(5), slip: t }, 2)],
  'putting a loop back on the needle': [1, (t) => picture({ stitches: N, done: 5, below: odd({ kind: 'off', on: t }), above: even(5) }, 0)],
  'dropping a stitch': [3, (t) => picture({ stitches: N, done: 5, below: odd({ fall: Math.max(0, t - 2) }), above: even(5), slip: Math.min(1, 3 - t) }, Math.max(0, 2 - t))],
  'a stitch comes undone': [1, (t) => picture({ stitches: N, done: 5, below: odd({ kind: 'gap', up: 1 - t }), above: even(5) }, 0)],
  'going past a dropped stitch': [4, (t) => picture({ stitches: N, done: 5, below: odd({ kind: 'gap' }), above: even(5) }, t)],
  'knitting next to a dropped stitch': [4, (t) => picture({ stitches: N, done: 6, below: odd({ kind: 'gap' }), above: [...even(5), { size: 1, kind: 'gap' }] }, t)],
  'purling the first stitch': [4, (t) => picture({ ...PURLING, done: 0, above: [] }, t)],
  'purling': [4, (t) => picture(PURLING, t)],
  'purling a stitch that looks like a purl stitch': [4, (t) => picture({ ...PURLING, below: purled(N), corner: true }, t)],
  'purling the last stitch': [4, (t) => picture({ ...PURLING, done: N - 1, above: purled(N - 1) }, t)],
  'knitting a stitch that was purled': [4, (t) => picture({ stitches: N, done: 5, below: purled(N), above: even(5) }, t)],
  'purling, wrapped the wrong way': [4, (t) => picture({ ...PURLING, wrong: true }, t)],
  'purling, wrapped again': [3, (t) => picture({ ...PURLING, extra: 1 }, 1 + t)],
  'purling a loop that sits back to front': [4, (t) => picture({ ...PURLING, below: odd({ kind: 'turned' }) }, t)],
  'purling a double loop': [4, (t) => picture({ ...PURLING, below: odd({ kind: 'double' }) }, t)],
  'dropping a stitch while purling': [3, (t) => picture({ ...PURLING, below: odd({ fall: Math.max(0, t - 2) }), slip: Math.min(1, 3 - t) }, Math.max(0, 2 - t))],
  'the yarn comes to the front': [2, (t) => picture({ ...PURLING, below: ribbed, above: ribbed.slice(0, 6), done: 6, purl: true, front: t / 2 }, 0)],
  'the yarn goes to the back': [2, (t) => picture({ ...PURLING, below: ribbed, above: ribbed.slice(0, 8), done: 8, purl: false, front: 1 - t / 2 }, 0)],
  'putting a purled loop back on the needle': [1, (t) => picture({ ...PURLING, below: odd({ kind: 'off', purl: true, on: t }) }, 0)],
  'the end': [1, (t) => picture({ stitches: N, done: N, below: even(N), above: even(N), bound: N - 1, ending: t }, 0)],
};
const near = (p) => Math.abs(p[0]) < 3.5 && Math.abs(p[1]) < 5; // on the screen

for (const [name, [length, film]] of Object.entries(FILMS)) {
  const COUNT = name === 'the end' ? 120 : length * 40;
  const pictures = Array.from({ length: COUNT + 1 }, (_, i) => film((i / COUNT) * length));

  test(`${name}: nothing jumps`, () => {
    let worst = [0];
    for (let i = 1; i <= COUNT; i++) for (const row of ['below', 'above']) {
      const [a, b] = [pictures[i - 1][row], pictures[i][row]];
      if (a.length !== b.length) continue; // checked below, on the drawn yarn
      a.forEach((p, k) => { // beyond the hand the yarn swings round, faster than the hand itself
        const d = near(p) ? gap(p, b[k]) * (row === 'above' && k >= a.length - 2 ? 0.5 : 1) : 0;
        if (d > worst[0]) worst = [d, `${row} key ${k} of ${a.length}, ${((i / COUNT) * length).toFixed(3)}`];
      });
    }
    assert.ok(worst[0] < 0.4, `moved ${worst[0].toFixed(3)}: ${worst[1]}`); // in space; what you see of it is in pace.test.js
  });

  test(`${name}: the yarn is smooth, stays out of the needles and never bunches up`, () => {
    const out = new Float32Array(STRIDE * 4000), LONG = 8, bad = [];
    pictures.forEach((p, i) => {
      const t = ((i / COUNT) * length).toFixed(3), both = name === 'the end' ? [] : [p.needles.left, p.needles.right];
      for (const row of ['below', 'above']) {
        if (p[row].length < 2) continue;
        const count = thread(p[row], out, both, p.parting[row]);
        const P = (k) => [out[k * STRIDE], out[k * STRIDE + 1], out[k * STRIDE + 2]];
        for (let k = 1; k < count; k++) {
          assert.ok(P(k).every(Number.isFinite));
          const step = gap(P(k), P(k - 1));
          if (step > 0.5) bad.push([step, `gap ${step.toFixed(2)} in ${row} at ${P(k).map((v) => v.toFixed(1))}, ${t}`]);
          if (k >= LONG && out[k * STRIDE + 4] > 0.99 && out[(k - LONG) * STRIDE + 4] > 0.99) {
            let long = 0;
            for (let j = k - LONG; j < k; j++) long += gap(P(j), P(j + 1));
            const open = gap(P(k), P(k - LONG)) / long;
            if (open < 0.42) bad.push([1 - open, `folded to ${open.toFixed(2)} in ${row} at ${P(k - 4).map((v) => v.toFixed(1))}, ${t}`]);
          }
          for (const needle of both) {
            const v = [0, 1, 2].map((c) => needle.tip[c] - P(k)[c]), s = v[0] * needle.dir[0] + v[1] * needle.dir[1] + v[2] * needle.dir[2];
            const inside = s < 0 ? 0 : needleRadius(s) - Math.hypot(...[0, 1, 2].map((c) => v[c] - needle.dir[c] * s));
            if (inside > 0.1) bad.push([inside, `${inside.toFixed(2)} inside a needle, ${row} at ${P(k).map((c) => c.toFixed(1))}, ${t}`]);
          }
        }
      }
    });
    bad.sort((a, b) => b[0] - a[0]);
    assert.equal(bad.length, 0, `${bad.length} rough spots, worst: ${bad[0]?.[1]}`);
  });
}

test('each new part begins exactly where the last one ended', () => {
  const same = (a, b, what, most = 0.06) => {
    const out = [new Float32Array(STRIDE * 4000), new Float32Array(STRIDE * 4000)];
    const lines = [a, b].map((p, i) => { // both rows as one piece of yarn, as they are seen
      const all = [];
      for (const row of ['below', 'above']) {
        const n = p[row].length > 1 ? thread(p[row], out[i], [p.needles.left, p.needles.right], p.parting[row]) : 0;
        for (let k = 0; k < n; k++) all.push([out[i][k * STRIDE], out[i][k * STRIDE + 1], out[i][k * STRIDE + 2]]);
      }
      return all.filter(near);
    });
    for (const [x, y] of [lines, [lines[1], lines[0]]]) {
      let worst = [0];
      for (const p of x) { const d = Math.min(...y.map((q) => gap(p, q))); if (d > worst[0]) worst = [d, p]; }
      assert.ok(worst[0] < most, `${what}: ${worst[0].toFixed(3)} away at ${worst[1]?.map((v) => v.toFixed(2))}`);
    }
    for (const side of ['left', 'right']) assert.ok(gap(a.needles[side].tip, b.needles[side].tip) < 0.02, `${what}: ${side} needle`);
  };
  const cast = (n, u, below = made(n)) => picture({ cast: true, stitches: n, done: 0, below, above: [] }, u);
  same(cast(4, 3), cast(4, 3.0001), 'lifting the loop', 0.12);
  same(cast(4, 4, even(4)), cast(5, 0), 'after placing a loop', 0.19); // the yarn's radius: one covered corner
  const bind = (done, extra, u = 0) => picture({ stitches: N, done, below: even(N), above: made(done), ...extra }, u);
  same(bind(5, { bound: 3 }), bind(5, { bound: 3, over: 0.0001 }), 'reaching for the loop');
  same(bind(5, { bound: 3, over: 0.9999 }), bind(5, { bound: 4, over: 0 }), 'after passing it over');
  same(bind(N, { bound: N - 1 }), bind(N, { bound: N - 1, ending: 0.0001 }), 'cutting the yarn', 0.15);
  const row = (u, extra = {}, done = 5, above = even(done)) => picture({ stitches: N, done, below: even(N), above, ...extra }, u);
  const with6 = (kind) => [...even(5), { size: LOOSE, kind }];
  same(row(1.0001, { wrong: true }), row(1.0001), 'setting off the wrong way', 0.12);
  same(row(4, { wrong: true }), row(0, {}, 6, with6('turned')), 'after wrapping the wrong way', 0.12);
  same(row(2), row(1, { extra: 1 }), 'setting off for a second round', 0.12);
  same(row(4, { extra: 1 }), row(0, {}, 6, with6('double')), 'after wrapping twice', 0.12);
  same(row(0, { below: odd({ kind: 'turned', flip: 0.9999 }) }), row(0), 'after turning a loop round');
  same(row(0, { below: odd({ kind: 'double', extra: 0.0001, size: 1.2 }) }), row(0, { below: odd({ size: 1.2 }) }), 'after letting the extra round go', 0.12);
  same(row(0, { below: odd({ kind: 'off', on: 0.9999 }) }), row(0), 'after putting a loop back', 0.09);
  const purl = (u, extra = {}, done = 5, above = purled(done)) => picture({ ...PURLING, done, above, ...extra }, u);
  const purl6 = (kind) => [...purled(5), { size: LOOSE, kind, purl: true }];
  same(purl(4), purl(0, {}, 6, purl6()), 'after a purl stitch', 0.12);
  same(purl(1.0001, { wrong: true }), purl(1.0001), 'purling: setting off the wrong way', 0.12);
  same(purl(4, { wrong: true }), purl(0, {}, 6, purl6('turned')), 'purling: after wrapping the wrong way', 0.12);
  same(purl(2), purl(1, { extra: 1 }), 'purling: setting off for a second round', 0.12);
  same(purl(4, { extra: 1 }), purl(0, {}, 6, purl6('double')), 'purling: after wrapping twice', 0.12);
  same(row(4), row(0, { front: 0.0001, purl: true }, 6, made(6)), 'before the yarn comes to the front', 0.12);
  same(purl(0), purl(0, { front: 0.9999 }), 'after the yarn has come to the front');
  same(purl(4), purl(0, { front: 0.9999, purl: false }, 6, purl6()), 'before the yarn goes to the back', 0.12);
  same(row(0, { below: ribbed }), row(0, { below: ribbed, front: 0.0001 }), 'after the yarn has gone to the back');
  const lying = row(0, { below: odd({ kind: 'off' }) });
  same(row(2, { slip: 1 }), row(2, { slip: 1, below: odd({ fall: 0 }) }), 'when it begins to fall');
  same(row(0, { below: odd({ fall: 0.9999 }) }), lying, 'after falling', 0.09);
  same(row(0, { below: odd({ kind: 'gap', up: 0.9999 }) }), lying, 'before it comes undone');
  same(row(4, { below: odd({ kind: 'gap' }) }), row(0, { below: odd({ kind: 'gap' }) }, 6, [...even(5), { size: 1, kind: 'gap' }]), 'after going past a gap', 0.12);
});

test('a purl stitch is a knit stitch seen from behind', () => {
  // The same row, looked at from the other side: every stitch the other way round, in the opposite order.
  const mixed = even(N).map((s, i) => (i % 3 === 1 ? { ...s, purl: true } : s));
  const keys = finishedRow(mixed).slice(2), mirrored = finishedRow(mixed.map((s) => ({ ...s, purl: !s.purl })), true).slice(2);
  keys.forEach(([x, y, z], k) => assert.ok(gap([x, y, -z], mirrored[k]) < 1e-9, `key ${k}`));
});

test('the legs of a column of knit stitches lie on top, and in garter stitch the tops do', () => {
  const zAt = (row, above, k) => finishedRow(interlock(row, above))[2 + 5 * KEYS + k][2];
  const top = KEYS / 2, leg = KEYS / 4;
  assert.ok(zAt(even(N), purled(N), top) < 0 && zAt(even(N), purled(N), leg) > 0, 'V');
  assert.ok(zAt(even(N), even(N), top) > 0, 'ridge');
});

for (const fabric of ['stockinette', 'rib']) test(`${fabric}: taller rows do not make anything jump, or push yarn into a needle`, () => {
  const kind = (row) => (i) => (fabric === 'rib' ? i % 4 > 1 : row % 2 === 0), of = (n, row) => even(n).map((s, i) => (kind(row)(i) ? { ...s, purl: true } : s));
  setFabric(fabric);
  try {
    const out = new Float32Array(STRIDE * 4000);
    for (const row of [5, 6]) for (const done of [0, 1, 5, 6, N - 1]) {
      const purl = kind(row)(done), film = STEPS.map((u) => picture({ stitches: N, done, below: of(N, row - 1), above: of(done, row), purl, front: purl ? 1 : 0, corner: kind(row - 2)(N - 1) }, u));
      film.forEach((p, i) => {
        for (const part of ['below', 'above']) {
          if (i) p[part].slice(0, -2).forEach((q, k) => { const d = near(q) ? gap(q, film[i - 1][part][k]) : 0; assert.ok(d < 0.35, `row ${row}, done ${done}, u ${STEPS[i]}: ${part} key ${k} moved ${d.toFixed(2)}`); });
          const count = thread(p[part], out, [p.needles.left, p.needles.right], p.parting[part]);
          for (let k = 1; k < count; k++) {
            const a = out.subarray((k - 1) * STRIDE, k * STRIDE), b = out.subarray(k * STRIDE, (k + 1) * STRIDE);
            assert.ok(gap(a, b) < 0.55, `row ${row}, done ${done}, u ${STEPS[i]}: gap of ${gap(a, b).toFixed(2)} in ${part}`);
          }
        }
      });
    }
  } finally { setFabric('garter'); }
});

test('the hook holds the yarn that it pulls up, and the thumb goes the same way', () => {
  const rung = (down, up) => picture({ stitches: N, done: 5, below: odd({ kind: 'gap', up }), above: even(5), hook: { down, up } }, 0);
  for (const up of [0, 0.4, 1]) {
    const p = rung(0, up), yarn = p.below[2 + (N - 1 - 5) * KEYS + KEYS / 2];
    assert.ok(gap(p.hook.at, yarn) < 1e-6);
    for (const down of [0, 1, 4]) assert.ok(gap(rung(down, up).hook.at, handle('hook', up, down)) < 1e-6);
  }
  assert.ok(rung(1, 0).hook.dir[2] < 0 && rung(0, 0).hook.dir[2] > 0, 'from the front and from behind in turns');
  const other = (down) => picture({ stitches: N, done: 5, below: odd({ kind: 'gap', purl: true, up: 0.4 }), above: even(5), hook: { down, up: 0.4, like: { purl: true, flat: true } } }, 0);
  assert.ok(gap(other(0).hook.at, other(0).below[2 + (N - 1 - 5) * KEYS + KEYS / 2]) < 1e-6 && gap(other(0).hook.at, handle('hook', 0.4, 0, { purl: true, flat: true })) < 1e-6);
  assert.ok(other(0).hook.dir[2] < 0 && other(1).hook.dir[2] > 0, 'a purl stitch is picked up from its own knit side');
  const lifted = (on) => picture({ stitches: N, done: 5, below: odd({ kind: 'off', on }), above: even(5), hook: { on } }, 0).hook.at;
  assert.ok(gap(lifted(0), rung(0, 1).hook.at) < 0.01, 'it carries on where the last rung ended');
  assert.ok(lifted(1)[1] - lifted(0)[1] > 1);
});
