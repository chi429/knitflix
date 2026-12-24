// One fabric above another: every row has its own height, and still nothing jumps or comes apart.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Knitting, FABRICS } from '../src/stitches.js';
import { picture, finishedRow, interlock, setRow, setFabric, rowHeight, heightOf, depth, handle, smooth, thread, needleRadius, BEND, HEIGHT, KEYS, ROW, STRIDE } from '../src/paths.js';

const NAMES = Object.keys(FABRICS), N = 8;
const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const near = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-9, `${what}: ${a}, not ${b}`);
function knit(k) {
  for (let i = 0; i < 400 && !k.waiting && k.moves.length; i++) { k.advance(1.001); if (k.done === k.stitches) k.finishRow(); }
  return k;
}
/** `below` rows of one fabric, then the other one, `rows` in all. */
function piece(a, b, below, rows, stitches = N) {
  const k = knit(new Knitting({ stitches, fabric: a }));
  while (k.finished.length + 1 <= rows + 1) { if (k.waiting && k.row === below && k.phase === 'knit') k.change(b); k.nextRow('knit'); knit(k); }
  return k;
}
const rowsOf = (k) => [...k.finished, k.current];
/** Every fabric after every other one, begun after an odd and after an even number of rows. */
const PAIRS = NAMES.flatMap((a) => NAMES.filter((b) => b !== a).flatMap((b) => [3, 4].map((below) => [a, b, below])));
const inTurn = (name, f) => test(name, () => { try { f(); } finally { setFabric('garter'); } });

inTurn('in one fabric every row is as high as it always was', () => {
  for (const name of NAMES) for (const r of [-3, 0, 1, 2, 7, 40]) near(rowHeight([[1, name]], r, N), HEIGHT[name], `${name}, row ${r}`);
  near(heightOf([[1, 'garter']], 10, N), 5.4, 'ten rows of garter stitch');
  setFabric('stockinette');
  near(ROW, 0.7, 'on the needles'); near(depth(3), 2.1, 'three rows down');
});

inTurn('where two fabrics meet, the row is as high as in a fabric where it would look the same', () => {
  const at = (a, b, from, n = N) => rowHeight([[1, a], [from, b]], from, n);
  near(at('garter', 'stockinette', 7), HEIGHT.garter, 'knitted into a ridge: one more ridge');
  near(at('garter', 'stockinette', 6), HEIGHT.stockinette, 'purled back over a knitted row: smooth');
  near(at('stockinette', 'garter', 7), HEIGHT.stockinette, 'the last smooth row');
  near(at('stockinette', 'garter', 6), HEIGHT.garter, 'and here the ridges begin at once');
  near(at('garter', 'rib', 7), (HEIGHT.garter + HEIGHT.stockinette) / 2, 'half and half');
  for (const [a, b, below] of PAIRS) {
    const { parts } = piece(a, b, below, below + 3), from = parts[1][0], h = rowHeight(parts, from, N);
    assert.ok(h >= HEIGHT.garter && h <= HEIGHT.stockinette, `${a}, ${b}: ${h}`);
    near(rowHeight(parts, from - 1, N), HEIGHT[a], `${a} below`); near(rowHeight(parts, from + 1, N), HEIGHT[b], `${b} above`);
  }
});

inTurn('the feet of a row are as high as all the rows below it together, seen from below and from above', () => {
  const parts = [[1, 'garter'], [5, 'heart'], [12, 'stockinette'], [13, 'lace'], [17, 'garter']];
  let sum = 0;
  for (let r = 0; r <= 24; r++) {
    if (r) sum += rowHeight(parts, r, N);
    near(heightOf(parts, r, N), sum, `row ${r}`);
    if (!r) continue;
    setRow(parts, r, N);
    near(ROW, rowHeight(parts, r, N), `row ${r} on the needles`);
    for (let down = 0; down < r; down++) near(depth(down), heightOf(parts, r - 1, N) - heightOf(parts, r - 1 - down, N), `${down} below row ${r}`);
  }
});

/** A baked row, as scene.js stores it and yarn.js hangs it from the needles while `row` is knitted. */
function baked(k, index, row, p, { level = 0, neutral = 0 } = {}, change = (s) => s) {
  const { parts, stitches } = k, rows = rowsOf(k), side = index % 2 ? -1 : 1, way = row % 2 ? -1 : 1, { left: l, right: r } = p.hang;
  const keys = finishedRow(interlock(rows[index].map(change), rows[index + 1]), !!rows[index - 1]?.at(-1).purl, 1, rowHeight(parts, index, stitches), rowHeight(parts, index + 1, stitches));
  return keys.map(([x, y, z]) => {
    const px = x * side * way + p.centre, pz = z * side * way, w = smooth(...BEND, px), mix = (a, b, t) => a + (b - a) * t;
    return [px, y + heightOf(parts, index, stitches) + p.low - heightOf(parts, row - 1, stitches) + mix(l[0] + l[1] * px, r[0] + r[1] * px, w) - rowHeight(parts, row, stitches) * mix(w, level, neutral), pz + mix(l[2] + l[3] * px, r[2] + r[3] * px, w)];
  });
}
/** The picture while row `r` is knitted, with `done` stitches: what scene.draw() asks for. */
function shot(k, r, done, u = 0, turn, extra = {}) {
  const rows = rowsOf(k), row = rows[r];
  setRow(k.parts, r, k.stitches);
  const s = row[done], next = row[done + 1], front = done < k.stitches ? !!s.purl : false;
  return picture({ stitches: k.stitches, done, below: rows[r - 1], above: row.slice(0, done), purl: front, front: front ? 1 : 0, corner: !!rows[r - 2]?.at(-1).purl, how: s?.how, coming: next?.how, ...extra }, u, turn);
}

inTurn('a row looks the same on the left needle, once it is knitted, and when it is one of the finished ones', () => {
  for (const [a, b, below] of PAIRS) {
    const k = piece(a, b, below, below + 4);
    for (let r = below; r <= below + 4; r++) { // all of row r is knitted: the row below it hangs from it, as it will be baked
      const p = shot(k, r, N, 0, { neutral: 1, angle: Math.PI }), stored = baked(k, r - 1, r, p, { level: 1, neutral: 1 });
      stored.slice(0, 2 + N * KEYS).forEach((q, i) => assert.ok(gap(q, p.below[i]) < 1e-6, `${a}, ${b} after row ${below}, row ${r - 1}, key ${i}: ${gap(q, p.below[i]).toFixed(3)}`));
    }
  }
});

inTurn('turning the work: neither the row on the needle nor those below it jump', () => {
  const flip = ([x, y, z]) => [1 - x, y, -z];
  for (const [a, b, below] of PAIRS) {
    const k = piece(a, b, below, below + 4);
    for (let r = below; r < below + 4; r++) {
      const before = shot(k, r, N, 0, { neutral: 1, angle: Math.PI }), was = [r - 1, r - 2].map((q) => baked(k, q, r, before, { level: 1, neutral: 1 }));
      const after = shot(k, r + 1, 0, 0, { neutral: 1, angle: 0 }), is = [r - 1, r - 2].map((q) => baked(k, q, r + 1, after, { level: 0, neutral: 1 })), what = `${a}, ${b} after row ${below}, turning after row ${r}`;
      for (let i = 1; i < N * KEYS + 2; i++) assert.ok(gap(flip(before.above[i + 1]), after.below[i]) < 0.05, `${what}: key ${i} of the row on the needle, ${gap(flip(before.above[i + 1]), after.below[i]).toFixed(3)}`);
      was.forEach((row, j) => row.forEach((q, i) => assert.ok(gap(flip(q), is[j][i]) < 1e-6, `${what}: key ${i} of row ${r - 1 - j}`)));
    }
  }
});

inTurn('the crochet hook finds every rung, in whichever fabric it is', () => {
  for (const [a, b, below] of PAIRS.filter(([, , n]) => n === 4)) {
    const k = piece(a, b, below, below + 3), done = 3, r = below + 3;
    for (let down = 1; down <= 4; down++) {
      const q = r - 1 - down, column = (r - q) % 2 ? N - 1 - done : done, stitch = rowsOf(k)[q][column];
      if (stitch.how || rowsOf(k)[q + 1].some((s) => s.how)) continue; // no stitch comes undone there
      for (const up of [0, 0.5, 1]) {
        const p = shot(k, r, done, 0, undefined, { front: 0 }), like = { purl: stitch.purl, flat: undefined };
        const above = rowsOf(k)[q + 1][(r - q - 1) % 2 ? N - 1 - done : done];
        like.flat = !!stitch.purl !== !!above.purl;
        const yarn = baked(k, q, r, p, {}, (s) => (s === stitch ? { ...s, size: 1, kind: 'gap', up } : s))[2 + column * KEYS + KEYS / 2];
        assert.ok(gap(yarn, handle('hook', up, down, like)) < 1e-6, `${a}, ${b}, ${down} down, ${up}: ${gap(yarn, handle('hook', up, down, like)).toFixed(3)}`);
      }
    }
  }
});

/** The first rows of the new fabric, stitch by stitch: the same limits as for one fabric in paths.test.js and lace.test.js. */
for (const [a, b] of [['garter', 'stockinette'], ['stockinette', 'garter'], ['garter', 'lace'], ['lace', 'garter'], ['rib', 'heart'], ['heart', 'moss'], ['moss', 'rib'], ['lace', 'blocks']]) inTurn(`${a}, then ${b}: nothing jumps, tears, or goes into a needle`, () => {
  const out = new Float32Array(STRIDE * 4000), seen = (p) => Math.abs(p[0]) < 3.5 && Math.abs(p[1]) < 5;
  const k = piece(a, b, 4, 7), first = k.parts[1][0];
  for (const r of [first, first + 1]) for (const done of [0, 2, 3, 6, 7]) {
    let last = null;
    const { how, purl } = rowsOf(k)[r][done], moves = how === 'yo' ? 1 : 4;
    const wide = purl ? 1.1 : 0.55; // where a purl stitch stands beside a knit stitch, the needle spreads the yarn: in one fabric as well
    for (let i = 0; i <= moves * 40; i++) {
      const u = i / 40, p = shot(k, r, done, u), what = `row ${r}, stitch ${done}, ${u}`;
      for (const part of ['below', 'above']) {
        if (last) last[part].slice(0, -2).forEach((q, j) => { const d = seen(q) ? gap(q, p[part][j]) : 0; assert.ok(d < 0.4, `${what}: ${part} key ${j} moved ${d.toFixed(2)}`); });
        const both = [p.needles.left, p.needles.right], count = thread(p[part], out, both, p.parting[part]);
        for (let j = 1; j < count; j++) {
          const at = [0, 1, 2].map((c) => out[j * STRIDE + c]), step = gap(at, [0, 1, 2].map((c) => out[(j - 1) * STRIDE + c]));
          assert.ok(step < wide, `${what}: gap of ${step.toFixed(2)} in ${part}`);
          for (const { tip, dir } of both) {
            const v = tip.map((t, c) => t - at[c]), s = v[0] * dir[0] + v[1] * dir[1] + v[2] * dir[2];
            const inside = s < 0 ? 0 : needleRadius(s) - Math.hypot(...v.map((t, c) => t - dir[c] * s));
            assert.ok(inside < 0.1, `${what}: ${inside.toFixed(2)} inside a needle, in ${part}`);
          }
        }
      }
      last = p;
    }
  }
});
