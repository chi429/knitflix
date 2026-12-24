// A chart of your own: what the game makes of it, how wide it can be, and that a whole piece can be knitted from it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { knittable, withBackRows, chartOf, isChart, isLace, widths, timesIn, fabricOf, WIDEST } from '../src/own.js';
import { Knitting, FABRICS, learn, swatch, howAt, purlAt } from '../src/stitches.js';
import { drawChart, chartIcon, shownStitches } from '../src/chart.js';

const TEXTURE = ['kkkkk', 'kkpkk', 'kpkpk', 'kkpkk', 'kkkkk']; // five rows: an odd number
const PAPER = ['kkkkkkk', 'kk/okkk', 'kkkkkkk', 'kkkko/k']; // the top row first
const LACE = knittable(withBackRows(['kko/kkk', 'kkkko/k'])).rows, EDGE = ['kkkk', 'kko/'];
const again = (k) => JSON.parse(JSON.stringify(k.save()));

/** So many rows, knitted by the chart. */
function whole(fabric, stitches, rows) {
  const k = new Knitting({ stitches, fabric });
  for (let r = 0; r <= rows; r++) {
    if (r) k.nextRow('knit');
    for (let i = 0; i < stitches * 12 && !k.waiting && k.done < stitches; i++) k.advance(1.001);
    k.finishRow();
  }
  return k;
}

test('signs that the game does not know become knit stitches, and are counted', () => {
  assert.deepEqual(knittable(['kpk?', '?xpk']), { rows: ['kpkk', 'kkpk'], changed: 3, moved: 0 });
});
test('a hole needs a decrease right before it, in a row from the front', () => {
  assert.deepEqual(knittable(['kkkkk', 'kko/k']), { rows: ['kkkkk', 'kko/k'], changed: 0, moved: 0 }, 'from the right: first the decrease, then the hole');
  assert.deepEqual(knittable(['kkkkk', 'kk/ok']), { rows: ['kkkkk', 'kko/k'], changed: 0, moved: 1 }, 'the other way round the two change places');
  assert.deepEqual(knittable(['kkkkk', 'ko/o/']).rows, ['kkkkk', 'ko/o/']);
  assert.deepEqual(knittable(['kkkkk', '/kkok']), { rows: ['kkkkk', 'kkkkk'], changed: 2, moved: 0 }, 'a decrease and a hole that are not side by side');
  assert.equal(knittable(['ko/kk', 'kkkkk']).changed, 2, 'not in a row from the back');
});
test('lace has an even number of rows, so that it begins again from the front', () => {
  assert.deepEqual(knittable(['kko/k']).rows, ['kkkkk', 'kko/k']);
  assert.equal(knittable(TEXTURE).rows.length, 5);
});
test('what the game can knit stays the same the second time', () => {
  for (const rows of [TEXTURE, PAPER, LACE, EDGE]) { const once = knittable(rows).rows; assert.deepEqual(knittable(once), { rows: once, changed: 0, moved: 0 }); }
});
test('rows from the back are put in between, above each row from the front', () => {
  assert.deepEqual(withBackRows(['ab', 'cd'].map((r) => r.replace(/./g, 'p'))), ['kk', 'pp', 'kk', 'pp']);
});
test('a piece is a number of whole charts wide', () => {
  assert.deepEqual(widths(chartOf('', TEXTURE)).map((w) => w.stitches), [10, 15, 20, 25, 30, 35, 40]);
  assert.deepEqual(widths(chartOf('', EDGE)).map((w) => w.stitches), [6, 10, 14, 18, 22, 26, 30, 34, 38], 'a hole at the edge gets a stitch beside it');
  assert.deepEqual(widths(chartOf('', ['k'.repeat(WIDEST)])).map((w) => w.stitches), [WIDEST]);
  for (const rows of [TEXTURE, EDGE]) for (const { times, stitches } of widths(chartOf('', rows))) assert.equal(timesIn(chartOf('', rows), stitches), times);
});
test('the fabric looks like the paper: its lowest row first, seen from the front, and again and again', () => {
  const chart = chartOf('a', knittable(PAPER).rows), { at, how } = fabricOf(chart), wide = 7, tall = 4;
  for (const stitches of [7, 14, 16]) for (let r = 1; r <= 2 * tall; r++) for (let c = 0; c < stitches; c++) {
    const times = Math.floor(stitches / wide), x = c - Math.floor((stitches - times * wide) / 2);
    const sign = x < 0 || x >= times * wide ? 'k' : chart.rows[tall - 1 - ((r - 1) % tall)][wide - 1 - (x % wide)];
    assert.deepEqual([at(r, c, stitches), how(r, c, stitches)], [sign === 'p', { '/': 'two', o: 'yo' }[sign]]);
  }
});
test('only a real chart is taken from what was saved', () => {
  const chart = chartOf('a', TEXTURE);
  assert.ok(isChart(chart) && isChart(chartOf('b', LACE)) && isChart(chartOf('c', EDGE)));
  assert.ok(!isLace(chart) && isLace(chartOf('b', LACE)));
  for (const bad of [null, {}, { ...chart, id: 'heart' }, { ...chart, rows: [] }, { ...chart, rows: ['kk', 'k'] }, { ...chart, rows: ['<b>'] }, { ...chart, name: 3 }, chartOf('x', ['kkkko', 'kkkkk']), chartOf('x', ['k'.repeat(WIDEST + 1)])]) assert.ok(!isChart(bad), JSON.stringify(bad));
});
for (const [name, rows, stitches] of [['a texture', TEXTURE, 15], ['lace', LACE, 14], ['lace up to the edge', EDGE, 18], ['the widest there is', ['pk'.repeat(20), 'kp'.repeat(20)], 40]]) {
  test(`${name} can be knitted by the chart, kept and read again`, () => {
    const chart = chartOf(name, rows), fabric = learn(chart), k = whole(fabric, stitches, 7);
    assert.deepEqual([k.row, k.waiting], [7, true]);
    for (let r = 1; r <= 7; r++) {
      assert.deepEqual(k.misreads(r), [], `row ${r}`);
      k.rowOf(r).forEach((s, i) => assert.deepEqual([!!s.purl, s.how], [purlAt(fabric, r, i, stitches), howAt(fabric, r, i, stitches)], `row ${r}, stitch ${i}`));
    }
    const kept = again(k);
    assert.deepEqual(kept.own, [chart]);
    delete FABRICS[fabric]; // another day: the game has never seen this chart
    assert.equal(Knitting.load(kept)?.fabric, fabric);
    assert.deepEqual(FABRICS[fabric].own, chart);
    assert.ok(drawChart(k, 12, 5, shownStitches(k, 340)).startsWith('<svg') && chartIcon(fabric).startsWith('<svg'));
    assert.equal(swatch(fabric, 'merino', null, stitches).stitches, stitches);
  });
}
test('a piece whose chart was changed by hand is not loaded', () => {
  const chart = chartOf('mine', ['kpkpkp', 'pkpkpk', 'kkkkkk']), kept = again(whole(learn(chart), 12, 2));
  delete FABRICS[chart.id];
  assert.equal(Knitting.load({ ...kept, own: [{ ...chart, rows: ['kkkkkk'] }] }), null);
  assert.equal(Knitting.load({ ...kept, own: undefined }), null);
  assert.ok(Knitting.load(kept));
});
test('of a wide chart you see a part, with the stitch to make now in it', () => {
  const fabric = learn(chartOf('wide', ['pk'.repeat(20), 'kp'.repeat(20)])), k = new Knitting({ stitches: 40, fabric });
  Object.assign(k, { phase: 'knit', finished: [Array.from({ length: 40 }, () => ({ size: 1 }))], current: [] });
  for (const row of [1, 2]) for (let done = 0; done < 40; done++) {
    Object.assign(k, { row, done });
    const [from, to] = shownStitches(k, 356), c = row === 1 ? done : 39 - done;
    assert.ok(from >= 0 && to <= 40 && to - from === 20 && c >= from && c < to, `row ${row}, stitch ${done}: ${from}-${to}`);
  }
  assert.deepEqual(shownStitches(k, 900), [0, 40]);
  assert.deepEqual(shownStitches(new Knitting({ stitches: 20 }), 288), [0, 20]);
});
