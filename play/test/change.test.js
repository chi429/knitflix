// Another fabric halfway: when it begins, what stays as it is, and how the piece is kept.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Knitting, FABRICS, SIZES, purlAt } from '../src/stitches.js';
import { chartRow, drawChart } from '../src/chart.js';

const NAMES = Object.keys(FABRICS), CHARTS = NAMES.filter((f) => FABRICS[f].chart), PLAIN = NAMES.filter((f) => !FABRICS[f].chart);
const again = (k) => Knitting.load(JSON.parse(JSON.stringify(k.save())));
/** Do whatever comes next, until the row is finished or `done` stitches are. */
function knit(k, done = k.stitches) {
  for (let i = 0; i < 400 && !k.waiting && k.moves.length && k.done < done; i++) k.advance(1.001);
  if (k.done === k.stitches) k.finishRow();
  return k;
}
/** `rows` finished rows in `fabric`, then `done` stitches of the next one. Without `done` it waits after the last row. */
function piece(fabric, rows, done, stitches = 8) {
  const k = knit(new Knitting({ stitches, fabric }));
  for (let r = 1; r <= rows; r++) { k.nextRow('knit'); knit(k); }
  if (done !== undefined) { k.nextRow('knit'); knit(k, done); }
  return k;
}
function more(k, rows) { for (let i = 0; i < rows; i++) { if (k.waiting) k.nextRow('knit'); knit(k); } return k; }
/** Row `r` as it looks from the front, from right to left. */
const seen = (k, r) => (r % 2 ? k.finished[r] ?? k.current : [...(k.finished[r] ?? k.current)].reverse()).map((s) => (s.how === 'yo' ? 'o' : s.how === 'two' ? '/' : (r % 2 ? !!s.purl : !s.purl) ? '—' : '|')).join('');
const drawn = (fabric, r, n = 8) => Array.from({ length: n }, (_, c) => { const { at, how } = FABRICS[fabric], h = how?.(r, c, n); return h === 'yo' ? 'o' : h === 'two' ? '/' : at(r, c, n) ? '—' : '|'; }).join('');

// ── WHEN IT BEGINS ──────────────────────────────────────────────────────────

test('while casting on, the fabric changes at once and every loop stays', () => {
  const k = new Knitting({ stitches: 8 });
  while (k.done < 4) k.advance(1.001);
  k.advance(1.001);
  const loops = JSON.stringify(k.current), { move, total } = k;
  for (const fabric of [...NAMES].reverse()) {
    assert.equal(k.startOf(fabric), 1);
    assert.ok(k.change(fabric));
    assert.deepEqual([k.parts, k.fabric, k.done, k.move, k.total, JSON.stringify(k.current)], [[[1, fabric]], fabric, 4, move, total, loops]);
    assert.deepEqual(again(k).save(), k.save());
  }
  k.change('heart');
  knit(k);
  assert.equal(k.change('moss'), true, 'and after the last loop too');
  more(k, 8);
  for (let r = 1; r <= 8; r++) assert.equal(seen(k, r), drawn('moss', r));
});

test('a row that has been begun is finished first, and the rows below do not change', () => {
  const k = piece('garter', 4, 3), before = JSON.stringify(k.finished), current = JSON.stringify(k.current);
  assert.equal(k.startOf('stockinette'), 6);
  k.change('stockinette');
  assert.deepEqual([k.fabric, k.coming, k.parts], ['garter', { from: 6, fabric: 'stockinette' }, [[1, 'garter'], [6, 'stockinette']]]);
  assert.deepEqual([JSON.stringify(k.finished), JSON.stringify(k.current), k.done], [before, current, 3]);
  knit(k);
  assert.equal(seen(k, 5), '||||||||');
  assert.equal(k.fabric, 'garter', 'still the row that is on the needles');
  more(k, 3);
  assert.deepEqual([k.fabric, k.coming], ['stockinette', null]);
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7, 8].map((r) => seen(k, r)[0]).join(''), '|—|—||||');
});

test('before the first stitch of a row, that row is already in the new fabric, with the yarn where it is needed', () => {
  const k = piece('garter', 5, 0);
  assert.deepEqual([k.row, k.front, k.startOf('stockinette')], [6, false, 6]);
  k.change('stockinette');
  assert.deepEqual([k.fabric, k.front, k.purl, k.carry, k.coming], ['stockinette', true, true, null, null]);
  k.change('garter');
  assert.deepEqual([k.parts, k.front, k.purl], [[[1, 'garter']], false, false]);
  k.change('rib');
  assert.equal(k.front, k.purl);
  k.advance(0.4); // only just begun: that does not count
  assert.equal(k.startOf('garter'), 6);
  k.change('garter');
  assert.equal(k.progress, 0);
  k.advance(1.001);
  assert.equal(k.startOf('rib'), 7, 'but now the needle is in');
});

test('a chart begins with a row from the front, at its own first row', () => {
  for (const chart of CHARTS) for (const rows of [1, 2, 3, 4, 5]) for (const done of [undefined, 0, 2]) {
    const k = piece('garter', rows, done), begun = done !== 0, first = done === undefined ? rows + 1 : rows + 1 + (begun ? 1 : 0), from = first + (first % 2 ? 0 : 1), what = `${chart}, ${rows} rows and ${done}`;
    assert.equal(k.startOf(chart), from, what);
    k.change(chart);
    while (k.row < from + 5 || !k.waiting) more(k, 1);
    for (let r = 1; r < from; r++) assert.equal(seen(k, r), drawn('garter', r), `${what}: row ${r}`);
    for (let r = from; r <= from + 5; r++) {
      assert.equal(seen(k, r), drawn(chart, r - from + 1), `${what}: row ${r}`);
      assert.deepEqual(k.misreads(r), []);
    }
  }
});

test('any fabric after any other, at any moment, on any width', () => {
  for (const stitches of SIZES) for (const a of NAMES) for (const b of NAMES) for (const rows of [3, 4]) {
    if (a === b) continue;
    const k = piece(a, rows, undefined, stitches), from = k.startOf(b), what = `${a} to ${b} after row ${rows}, ${stitches}`;
    assert.ok(from === rows + 1 || (from === rows + 2 && (FABRICS[a].how || FABRICS[b].chart)), what);
    k.change(b);
    more(k, 6);
    for (let r = 1; r <= rows + 6; r++) assert.equal(seen(k, r), r < from ? drawn(a, r, stitches) : drawn(b, r - 2 * Math.floor((from - 1) / 2), stitches), `${what}: row ${r}`);
    assert.deepEqual(again(k)?.save(), k.save(), what);
  }
});

test('holes are closed by the row back before lace becomes something else', () => {
  for (const fabric of NAMES.filter((f) => f !== 'lace')) {
    assert.equal(piece('lace', 2, 0).startOf(fabric), 3);
    assert.equal(piece('lace', 2, 1).startOf(fabric), 5);
    assert.equal(piece('lace', 3).startOf(fabric), 5);
    assert.equal(piece('lace', 3, 0).startOf(fabric), 5);
    assert.equal(piece('lace', 4).startOf(fabric), 5);
  }
});

test('it is too late once the piece is being bound off, and what was still to come is forgotten', () => {
  const k = piece('garter', 4);
  k.change('heart');
  assert.deepEqual(k.coming, { from: 5, fabric: 'heart' });
  k.nextRow('bind');
  assert.deepEqual([k.parts, k.coming, k.startOf('moss'), k.change('moss')], [[[1, 'garter']], null, null, false]);
  knit(k); k.fasten();
  assert.deepEqual([k.startOf('moss'), k.change('moss'), k.fabrics], [null, false, ['garter']]);
});

// ── CHANGING YOUR MIND ──────────────────────────────────────────────────────

test('the fabric on the needles again: then nothing changes. Another one takes the place of what was to come', () => {
  const k = piece('garter', 4, 3);
  k.change('heart');
  k.change('moss');
  assert.deepEqual(k.parts, [[1, 'garter'], [7, 'moss']]);
  k.change('rib');
  assert.deepEqual(k.parts, [[1, 'garter'], [6, 'rib']]);
  k.change('garter');
  assert.deepEqual([k.parts, k.coming], [[[1, 'garter']], null]);
});

test('a row that can not wait for a chart stays in the fabric that is on the needles', () => {
  const k = piece('garter', 4);
  k.change('stockinette');
  more(k, 1);
  k.nextRow('knit');
  assert.deepEqual([k.row, k.fabric], [6, 'stockinette']);
  k.change('heart');
  assert.deepEqual(k.parts, [[1, 'garter'], [5, 'stockinette'], [7, 'heart']]);
});

test('back to a fabric that was there before: a part of its own', () => {
  const k = piece('garter', 4);
  k.change('stockinette'); more(k, 4);
  k.change('garter'); more(k, 4);
  assert.deepEqual([k.parts, k.fabrics], [[[1, 'garter'], [5, 'stockinette'], [9, 'garter']], ['garter', 'stockinette']]);
  assert.equal([5, 6, 7, 8, 9, 10, 11, 12].map((r) => seen(k, r)[0]).join(''), '|||||—|—');
});

// ── CHARTS AND MISTAKES ─────────────────────────────────────────────────────

/** The next stitch, made with the yarn on the other side than the chart says. */
function mistake(k) {
  k.choose(k.wanted === k.front ? 'carry' : 'in');
  k.advance(1.001);
  if (!k.move) { k.choose('in'); k.advance(1.001); }
  const { done } = k;
  while (k.done === done) k.advance(1.001);
}

test('only the rows of a chart are compared with it, each with its own', () => {
  const k = piece('garter', 4);
  k.change('heart');
  more(k, 2);
  k.nextRow('knit'); knit(k, 2); mistake(k); knit(k);
  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map((r) => k.misreads(r)), [[], [], [], [], [], [], [2]]);
  k.change('stockinette');
  more(k, 2);
  assert.deepEqual([k.free, k.chartAt(7), k.chartAt(8), k.misreads(7), k.misreads(8)], [false, true, false, [2], []]);
  assert.deepEqual([again(k).misreads(7), again(k).misreads(9)], [[2], []]);
});

test('in a chart the hands decide, before and after it the game does', () => {
  const k = piece('stockinette', 4, 0);
  k.change('moss');
  assert.deepEqual([k.row, k.free, k.choosing, k.front], [5, true, true, false]);
  knit(k);
  k.change('stockinette');
  k.nextRow('knit');
  assert.deepEqual([k.free, k.choosing, k.front, k.purl], [false, false, true, true], 'a purl row again, with the yarn in front already');
  k.change('moss'); // from row 7
  knit(k);
  assert.equal(k.frontAfter('knit'), false, 'with a chart you find out yourself');
});

test('the chart shows every row as it is in this piece', () => {
  const k = piece('garter', 4), look = (r) => chartRow(k, r).map((s) => (s.how ? { two: '/', yo: 'o' }[s.how] : s.purl ? '—' : '|')).join('');
  k.change('diamond');
  assert.deepEqual([3, 4, 5, 6, 7].map(look), ['||||||||', '————————', ...[1, 2, 3].map((r) => drawn('diamond', r))]);
  k.nextRow('knit'); knit(k, 3);
  assert.equal(chartRow(k, 5).filter((s) => s.state === 'made').length, 3);
  k.change('lace');
  assert.equal(look(7), drawn('lace', 1));
  assert.ok(!/NaN|undefined/.test(drawChart(k, 14, 5)));
});

test('a stitch dropped in one fabric comes undone into the one below, and is picked up as each of them has it', () => {
  for (const [a, b] of [['heart', 'garter'], ['garter', 'heart'], ['stockinette', 'garter'], ['garter', 'stockinette'], ['doubleMoss', 'blocks'], ['lace', 'garter'], ['lace', 'moss']]) for (const done of [1, 2, 3, 4, 5]) {
    const k = piece(a, 4);
    k.change(b);
    assert.equal(k.coming.from, 5);
    k.nextRow('knit'); knit(k); // row 5 in b
    k.nextRow('knit'); knit(k, done);
    const column = 7 - done, before = [4, 5].map((r) => seen(k, r));
    while (k.moveName !== 'pull') k.advance(1.001);
    const [{ runs }] = k.slip(1), what = `${a}, ${b}, stitch ${done}`;
    assert.equal(runs, 2, what);
    assert.deepEqual(k.ladder, [4, 5], what);
    assert.deepEqual(again(k)?.save(), k.save(), what);
    while (k.ladder) k.advance(1.001);
    assert.deepEqual([4, 5].map((r) => seen(k, r)), before, `${what}, column ${column}`);
  }
});

test('lace waits until every dropped stitch has been picked up', () => {
  const drop = (k) => { while (k.moveName !== 'pull') k.advance(1.001); k.slip(1); k.skip(); };
  const k = piece('garter', 5, 2);
  k.change('lace'); // from row 7
  drop(k);
  knit(k);
  assert.deepEqual([k.dropped, k.coming.from], [1, 7]);
  k.nextRow('knit');
  assert.deepEqual([k.row, k.fabric, k.coming], [7, 'garter', { from: 9, fabric: 'lace' }], 'not with a stitch missing');
  assert.equal(k.startOf('lace'), 9);
  assert.ok(again(k));
  while (!k.waiting) { while (k.ladder) k.advance(1.001); knit(k, k.done + 1); }
  assert.equal(k.dropped, 0);
  more(k, 1);
  k.nextRow('knit');
  assert.deepEqual([k.row, k.fabric], [9, 'lace']);
  knit(k);
  assert.equal(seen(k, 9), drawn('lace', 1));

  const early = piece('garter', 5, 2); // and not in a row that has not been begun either
  drop(early); knit(early); early.nextRow('knit');
  assert.deepEqual([early.row, early.startOf('lace'), early.startOf('heart')], [7, 9, 7]);
});

test('a stitch is left out again once lace is behind you', () => {
  const k = piece('lace', 6);
  k.change('garter');
  more(k, 1);
  k.nextRow('knit'); knit(k, 3);
  while (k.moveName !== 'pull') k.advance(1.001);
  k.slip(1);
  assert.equal(k.canSkip, true);
  k.skip();
  for (let i = 0; i < 40 && !k.waiting; i++) { knit(k, k.done + 1); assert.deepEqual(again(k)?.save(), k.save(), `stitch ${k.done}`); }
  assert.equal(k.dropped, 1);
});

// ── KEEPING IT ──────────────────────────────────────────────────────────────

test('a piece of several fabrics is saved at every step, from the cast-on to the shelf', () => {
  const plan = { 2: 'heart', 5: 'stockinette', 7: 'lace', 10: 'rib', 13: 'moss' };
  const k = new Knitting({ stitches: 8 });
  const same = (what) => {
    const c = again(k);
    assert.ok(c, what);
    assert.deepEqual(c.save(), k.save(), what);
    assert.deepEqual([c.fabric, c.coming, c.moveName, c.purl, c.how, c.front, c.wanted, c.total], [k.fabric, k.coming, k.moveName, k.purl, k.how, k.front, k.wanted, k.total], what);
  };
  for (const phase of [...Array(16).fill('knit'), 'bind', null]) {
    for (let i = 0; i < 400 && !k.waiting && k.moves.length; i++) {
      k.advance(1.001);
      if (k.done === k.stitches) k.finishRow();
      if (plan[k.row] && k.phase === 'knit' && k.done === 3 && !k.move) k.change(plan[k.row]);
      same(`row ${k.row}, ${k.total}`);
    }
    if (phase) k.nextRow(phase);
    same(`before row ${k.row}`);
  }
  k.fasten();
  same('finished');
  assert.deepEqual(k.parts, [[1, 'garter'], [3, 'heart'], [6, 'stockinette'], [9, 'lace'], [11, 'rib'], [15, 'moss']]);
  assert.deepEqual(again(k).fabrics, ['garter', 'heart', 'stockinette', 'lace', 'rib', 'moss']);
});

test('a piece of one fabric is saved as it always was', () => {
  for (const fabric of NAMES) {
    const data = piece(fabric, 3, 2).save();
    assert.equal(data.parts, undefined);
    assert.equal(data.fabric, fabric === 'garter' ? undefined : fabric);
    assert.deepEqual(Knitting.load(data).parts, [[1, fabric]]);
  }
  const k = piece('garter', 4, 3);
  k.change('heart'); k.change('garter');
  assert.deepEqual(k.save(), piece('garter', 4, 3).save(), 'also after changing your mind');
});

test('fabrics that can not follow each other like that are refused', () => {
  const k = piece('garter', 4);
  k.change('stockinette');
  more(k, 4);
  const data = JSON.stringify(k.save());
  assert.ok(Knitting.load(JSON.parse(data)));
  const bad = {
    empty: [], 'not a list': 'garter', 'not from row 1': [[2, 'garter']], 'unknown': [[1, 'garter'], [5, 'cable']], 'the wrong way round': [[1, 'garter'], [5, 'rib'], [3, 'garter']],
    'twice the same': [[1, 'garter'], [5, 'garter']], 'a chart from the back': [[1, 'garter'], [6, 'heart']], 'no number': [[1, 'garter'], ['5', 'rib']], 'half a row': [[1, 'garter'], [4.5, 'rib']],
    'nothing in it': [[1, 'garter'], null], 'something more': [[1, 'garter', 3]],
  };
  for (const [what, parts] of Object.entries(bad)) assert.equal(Knitting.load({ ...JSON.parse(data), parts }), null, what);
  const lace = piece('garter', 2);
  lace.change('lace'); more(lace, 3);
  const { parts } = lace.save();
  assert.deepEqual(parts, [[1, 'garter'], [3, 'lace']]);
  assert.equal(Knitting.load({ ...lace.save(), parts: [[1, 'garter']] }), null, 'holes outside lace');
  assert.equal(Knitting.load({ ...lace.save(), parts: [[1, 'garter'], [3, 'lace'], [6, 'rib']] }), null, 'lace that is not finished by the row back');
});

test('purl stitches are counted from the first row of their own fabric', () => {
  const k = piece('garter', 4);
  k.change('blocks');
  assert.deepEqual([4, 5, 6, 9].map((r) => k.rowIn(r)), [['garter', 4], ['blocks', 1], ['blocks', 2], ['blocks', 5]]);
  assert.equal(PLAIN.length + CHARTS.length, NAMES.length);
  more(k, 1);
  assert.deepEqual(k.finished.concat([k.current])[5].map((s) => !!s.purl), Array.from({ length: 8 }, (_, i) => purlAt('blocks', 1, i, 8)));
  const plain = piece('garter', 5);
  plain.change('stockinette'); // begins with a row from the back
  assert.deepEqual([6, 7].map((r) => plain.rowIn(r)), [['stockinette', 2], ['stockinette', 3]]);
});
