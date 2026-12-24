// Following a chart: what it shows, how it is read, and the hands that decide.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Knitting, FABRICS, SIZES } from '../src/stitches.js';
import { chartRow, shownRows, rowToRead, cellSize, drawChart, chartIcon, fromBack } from '../src/chart.js';
import { pathPoint, routeOf, isTug, tugWay, heading, choices, Thumb } from '../src/trace.js';

const CHARTS = Object.keys(FABRICS).filter((f) => FABRICS[f].chart), FREE = CHARTS.filter((f) => !FABRICS[f].led);
const start = (fabric = 'heart', stitches = 8) => { const k = new Knitting({ stitches, phase: 'knit', fabric }); k.front = !k.free && k.purl; return k; };
/** Knit until the row is finished, or until `done` stitches. */
function wholeRow(k, done = k.stitches) {
  for (let i = 0; i < 400 && !k.waiting && k.done < done; i++) k.advance(1.001);
  if (k.done === k.stitches) k.finishRow();
}
function piece(fabric, stitches, rows, done = 0) {
  const k = start(fabric, stitches);
  for (let i = 0; i < rows; i++) { wholeRow(k); k.nextRow('knit'); }
  wholeRow(k, done);
  return k;
}
const again = (k) => Knitting.load(JSON.parse(JSON.stringify(k.save())));
const sign = (purl) => (purl ? '—' : '|');
/** The next stitch, made with the yarn on the other side than the chart says. */
function mistake(k) {
  k.choose(k.wanted === k.front ? 'carry' : 'in');
  k.advance(1.001);
  if (!k.move) { k.choose('in'); k.advance(1.001); }
  const { done } = k;
  while (k.done === done) k.advance(1.001);
}

test('every fabric looks from the front the way its chart is drawn', () => {
  const looks = {
    garter: ['||||||||', '————————'], stockinette: ['||||||||', '||||||||'], rib: ['——||——||', '——||——||'],
    moss: ['—|—|—|—|', '|—|—|—|—'], doubleMoss: ['——||——||', '——||——||', '||——||——', '||——||——', '——||——||'],
    blocks: ['————||||', '————||||', '————||||', '————||||', '||||————'],
    diamond: ['|||——|||', '||—||—||', '|—||||—|', '—||||||—', '—||||||—', '|—||||—|', '||—||—||', '|||——|||', '|||——|||'],
    heart: ['||||||||', '||||||||', '||||—|||', '|||———||', '||—————|', '||—————|', '|———————', '|———————', '|———|———', '||——|——|', '||||||||', '||||||||', '||||—|||'],
  };
  for (const [fabric, rows] of Object.entries(looks)) rows.forEach((look, r) => {
    const { at } = FABRICS[fabric];
    assert.equal(Array.from({ length: 8 }, (_, x) => sign(at(r + 1, 7 - x, 8))).join(''), look, `${fabric}, row ${r + 1}`); // x from the left
  });
  for (const fabric of Object.keys(FABRICS)) for (const stitches of SIZES) {
    const k = piece(fabric, stitches, 14);
    for (let r = 1; r <= 14; r++) {
      // Turned to the front, an even row runs the other way, and its purl stitches are knit stitches.
      const seen = fromBack(r) ? [...k.finished[r]].reverse().map((s) => !s.purl) : k.finished[r].map((s) => !!s.purl);
      assert.deepEqual(seen, Array.from({ length: stitches }, (_, c) => FABRICS[fabric].at(r, c, stitches)), `${fabric} ${stitches}, row ${r}`);
      assert.deepEqual(k.misreads(r), []);
    }
  }
});

test('a chart repeats after an even number of rows, and says when the pattern is complete', () => {
  for (const fabric of CHARTS) for (const stitches of SIZES) {
    const { rows, at, ends } = FABRICS[fabric];
    assert.equal(rows % 2, 0);
    for (let r = 1; r <= rows; r++) for (let c = 0; c < stitches; c++) assert.equal(at(r, c, stitches), at(r + rows, c, stitches));
    assert.ok(Array.from({ length: 24 }, (_, i) => i + 1).some(ends));
  }
  assert.deepEqual([10, 11, 12, 13, 22].map(FABRICS.heart.ends), [false, false, true, false, true]);
  assert.deepEqual([4, 7, 8, 9, 16].map(FABRICS.diamond.ends), [false, false, true, false, true]);
  assert.deepEqual([4, 8, 9, 10].map(FABRICS.doubleMoss.ends), [false, true, false, true], 'the other two rows as well');
});

test('hearts are in the middle, as many as there is room for', () => {
  const widest = (n) => Array.from({ length: n }, (_, c) => sign(FABRICS.heart.at(7, c, n))).join('');
  assert.equal(widest(8), '———————|');
  assert.equal(widest(12), '||———————|||');
  assert.equal(widest(16), '———————|———————|');
  assert.equal(widest(20), '||———————|———————|||');
});

test('diamonds are in the middle, and their lines go one stitch further in every row', () => {
  const { at } = FABRICS.diamond, row = (r, n) => Array.from({ length: n }, (_, c) => sign(at(r, c, n))).join('');
  assert.deepEqual(SIZES.map((n) => row(1, n)), ['|||——|||', '|||||——|||||', '|||——||||||——|||', '|||||——||||||——|||||']);
  assert.deepEqual(SIZES.map((n) => row(4, n)), ['—||||||—', '|——||||||——|', '—||||||——||||||—', '|——||||||——||||||——|']);
  for (const n of SIZES) for (let r = 1; r <= 16; r++) {
    assert.equal(row(r, n), [...row(r, n)].reverse().join(''), `${n}, row ${r}: the same on both sides`);
    for (let c = 0; c < n; c++) if (at(r, c, n)) assert.ok(c === 0 || c === n - 1 || [-1, 0, 1].some((d) => at(r + 1, c + d, n)), `${n}, row ${r}, stitch ${c}: the line goes on`);
  }
});

test('with a chart the hands decide which stitch is made', () => {
  const k = piece('heart', 8, 3); // row 4 is made from the back, and starts with a purl stitch
  assert.deepEqual([k.choosing, k.wanted, k.front, k.carry], [true, true, false, 'front'], 'nothing is prepared: the yarn hangs behind');
  k.choose('in');
  assert.deepEqual([k.moveName, k.purl, k.carry], ['in', false, null]);
  assert.equal(k.misread, false, 'not begun yet');
  k.advance(0.5);
  assert.equal(k.total, 12 * 0 + 0.5);
  k.advance(0.6);
  assert.deepEqual([k.move, k.misread, k.purl, k.wanted], [1, true, false, true]);
  while (!k.done) k.advance(1.001);
  assert.deepEqual([!!k.current[0].purl, k.misreads(4), k.misread], [false, [0], false]);
  assert.equal(k.carry, 'front', 'the chart still says the next one is a purl stitch');
  k.advance(1.001);
  while (k.done < 2) k.advance(1.001);
  assert.deepEqual(k.misreads(4), [0]);
});

test('the yarn can be moved to and fro, and a choice can change until the needle is in', () => {
  const k = piece('heart', 8, 3);
  for (const front of [true, false, true]) { k.choose('carry'); k.advance(1.001); assert.deepEqual([k.front, k.move, k.done], [front, 0, 0]); }
  k.choose('carry');
  k.advance(0.7);
  assert.deepEqual([k.choosing, k.carry, k.progress], [true, 'back', 0.7]);
  k.choose('carry');
  assert.equal(k.progress, 0.7, 'the same again changes nothing');
  k.choose('in');
  assert.deepEqual([k.carry, k.moveName, k.progress, k.front], [null, 'in', 0, true]);
  k.choose('carry');
  k.choose();
  assert.deepEqual([k.carry, k.choice], [null, null], 'back to what the chart says');
  k.advance(1.001);
  k.choose('carry');
  assert.deepEqual([k.choosing, k.moveName], [false, 'wrap'], 'too late');
});

test('without a chart there is nothing to choose', () => {
  for (const fabric of ['garter', 'stockinette', 'rib']) {
    const k = piece(fabric, 8, 2, 2), before = JSON.stringify(k.save()), { moveName } = k;
    k.choose('carry'); k.choose('in');
    assert.deepEqual([k.choosing, k.misread, k.moveName, JSON.stringify(k.save()), k.misreads(1)], [false, false, moveName, before, []]);
  }
});

test('a misread stitch can be taken back, before and after it is finished', () => {
  const k = piece('moss', 8, 1, 3), front = k.front;
  mistake(k);
  assert.deepEqual(k.misreads(2), [3]);
  assert.ok(k.back());
  assert.deepEqual([k.done, k.misreads(2)], [3, []]);
  k.choose(k.wanted === k.front ? 'carry' : 'in');
  if (k.carry) { k.advance(1.001); k.choose('in'); }
  k.advance(1.001);
  assert.ok(k.misread);
  k.back();
  assert.deepEqual([k.move, k.misread, k.choice, k.done], [0, false, null, 3]);
  assert.equal(typeof front, 'boolean');
});

test('a chart piece is saved at every step, with its mistakes', () => {
  for (const fabric of FREE) {
    const k = new Knitting({ stitches: 8, fabric });
    for (const phase of ['knit', 'knit', 'knit', 'knit', 'bind', null]) {
      for (let i = 0; i < 400 && !k.waiting && k.moves.length; i++) {
        if (k.phase === 'knit' && k.done === 5 && !k.move && k.current.length === 5 && !k.misreads(k.row).length && k.row === 2) mistake(k); else k.advance(1.001);
        if (k.done === k.stitches) k.finishRow();
        const copy = again(k);
        assert.ok(copy, `${fabric} ${k.phase} ${k.total}`);
        assert.deepEqual(copy.save(), k.save());
        assert.deepEqual([copy.moveName, copy.purl, copy.front, copy.wanted, copy.misread], [k.moveName, k.purl, k.front, k.wanted, k.misread]);
      }
      if (phase) k.nextRow(phase);
    }
    k.fasten();
    assert.equal(k.phase, 'done');
    assert.deepEqual([1, 2, 3, 4].map((r) => again(k).misreads(r)), [[], [5], [], []], 'the bind-off row is not in the chart');
  }
});

test('a dropped stitch is picked up the way the chart has it, whatever it was', () => {
  const k = piece('heart', 8, 3, 2);
  while (k.moveName !== 'pull') k.advance(1.001);
  delete k.under(3).purl; k.under(3).purl = true; // was misread in row 3
  assert.equal(k.misreads(3).length, 1);
  k.slip(1);
  assert.equal(k.choosing, false, 'first the stitch');
  assert.ok(again(k));
  while (k.ladder) k.advance(1.001);
  assert.deepEqual([k.misreads(3), k.misreads(2), k.choosing], [[], [], true]);
});

// ── THE DRAWING ─────────────────────────────────────────────────────────────

test('the chart shows where you are: from the right on the front, from the left on the back', () => {
  const states = (k, r) => chartRow(k, r).map((s) => ({ made: 'x', now: 'o', todo: '.' })[s.state]).reverse().join(''); // as it is drawn
  assert.equal(states(piece('heart', 8, 2, 3), 3), '....oxxx');
  assert.equal(states(piece('heart', 8, 3, 3), 4), 'xxxo....');
  assert.equal(states(piece('heart', 8, 3, 3), 3), 'xxxxxxxx');
  assert.equal(states(piece('heart', 8, 3, 3), 5), '........');
  const k = piece('heart', 8, 3, 2);
  mistake(k);
  assert.deepEqual(chartRow(k, 4).map((s) => s.wrong).reverse(), [false, false, true, false, false, false, false, false]);
  const cast = new Knitting({ stitches: 8, fabric: 'heart' });
  assert.equal(rowToRead(cast), 1);
  assert.equal(rowToRead(k), 4);
  wholeRow(k);
  assert.equal(rowToRead(k), 5, 'between rows: the next one');
  assert.deepEqual([1, 3, 4, 9].map((r) => shownRows(r, 5)), [[1, 2, 3, 4, 5], [1, 2, 3, 4, 5], [2, 3, 4, 5, 6], [7, 8, 9, 10, 11]]);
  assert.ok([1, 2, 3, 9].every((r) => shownRows(r, 3).includes(r)));
});

test('a folded chart is only the row to read, with its number and the stitch you are at', () => {
  assert.deepEqual([1, 2, 7].map((now) => shownRows(now, 1)), [[1], [2], [7]]);
  for (const fabric of CHARTS) for (const stitches of SIZES) for (const rows of [2, 3]) {
    const k = piece(fabric, stitches, rows, 2), svg = drawChart(k, cellSize(stitches, 288, 20), 1), what = `${fabric}, ${stitches} stitches, row ${k.row}`;
    assert.deepEqual(svg.match(/>\d+<\/text>/g), [`>${rows + 1}</text>`], what);
    assert.equal(svg.match(/class="c-sign/g).length, stitches, what);
    assert.equal(svg.match(/class="c-now"/g).length, 1, what);
    assert.ok(+svg.match(/width="([\d.]+)"/)[1] <= 288, `${what}: fits on the smallest phone`);
  }
});

test('the chart fits on a small phone and has every sign', () => {
  for (const stitches of SIZES) {
    const cell = cellSize(stitches, 320 - 56);
    assert.ok(cell >= 10 && cell * stitches + 44 <= 264, `${stitches}: ${cell}`);
    const svg = drawChart(piece('heart', stitches, 3, 2), cell, 5);
    assert.equal(svg.match(/c-sign/g).length, 5 * stitches);
    assert.equal(svg.match(/c-now/g).length, 1);
    assert.equal(svg.match(/c-made/g).length, 2 * stitches + 2);
    assert.ok(!/NaN|undefined/.test(svg));
  }
  for (const fabric of CHARTS) assert.match(chartIcon(fabric), /m-dark" d="M/);
});

// ── THE THUMB ───────────────────────────────────────────────────────────────

const turned = (x, y, tilt) => [x * Math.cos(tilt) - y * Math.sin(tilt), x * Math.sin(tilt) + y * Math.cos(tilt)];
function line(route, { scale = 1, tilt = 0, wobble = 0 } = {}) {
  const at = (i) => { const p = pathPoint(route, i / 60), [x, y] = turned(p.x, p.y, tilt); return [x * scale + Math.sin(i * 1.7) * wobble, y * scale + Math.cos(i * 2.3) * wobble]; };
  return Array.from({ length: 60 }, (_, i) => { const [a, b] = [at(i), at(i + 1)]; return [b[0] - a[0], b[1] - a[1]]; });
}
const SLOPPY = [0.9, 1, 1.25, 1.5].flatMap((scale) => [-0.3, -0.15, 0, 0.15, 0.3].flatMap((tilt) => [0, 0.02].map((wobble) => ({ scale, tilt, wobble }))));
/** One touch, the way main.js reads it. */
function touch(k, lines) {
  const thumb = new Thumb();
  let drift = [0, 0], begun = false;
  for (const [x, y] of lines) for (let i = 0; i < 4; i++) {
    let [dx, dy] = [x / 4, y / 4];
    drift = [drift[0] + dx, drift[1] + dy];
    if (!begun && Math.hypot(...drift) < 0.11) continue;
    if (!begun) { begun = true; if (k.checking && isTug(...drift, k)) return 'tug'; [dx, dy] = drift; }
    const { choice } = k;
    k.choose(heading(...drift, k));
    if (k.choice !== choice) [dx, dy] = drift;
    const [first] = thumb.move(k, dx, dy);
    if (first) return first.move;
  }
  return thumb.end(k)[0]?.move ?? null;
}
/** Every place where a choice has to be made: the yarn behind or in front, before the first stitch or after one, a knit or a purl stitch to come. */
const PLACES = [0, 1, 2, 3, 4, 5].flatMap((done) => [false, true].map((moved) => {
  const k = piece('heart', 8, 3, done);
  if (moved) { k.choose('carry'); k.advance(1.001); }
  return k;
}));

test('the direction of the thumb decides: to the left the needle, straight down or up the yarn', () => {
  const strokes = { false: { in: [-2.6, -1.4], carry: [0, 2.4] }, true: { in: [-2.6, -1.4], carry: [0, -2.4] } };
  for (const what of ['in', 'carry']) PLACES.forEach((place, i) => {
    for (const how of SLOPPY) {
      const k = again(place), { front } = k, route = choices(front)[what];
      assert.equal(touch(k, line(route, how)), what === 'in' ? 'in' : route, `place ${i}, ${route}, ${JSON.stringify(how)}`);
    }
    for (const tilt of [-0.25, 0, 0.25]) {
      const k = again(place), { front } = k, [x, y] = turned(...strokes[front][what], tilt);
      assert.equal(touch(k, Array.from({ length: 40 }, () => [x / 40, y / 40])), what === 'in' ? 'in' : front ? 'back' : 'front', `place ${i}, straight ${what}, ${tilt}`);
    }
  });
});

test('pulling the yarn is still something else than both', () => {
  for (const place of PLACES.filter((p) => p.checking)) for (const tilt of [-0.3, 0, 0.3]) {
    const k = again(place), [x, y] = turned(...tugWay(k.front), tilt);
    assert.equal(touch(k, Array.from({ length: 20 }, () => [x / 20, y / 20])), 'tug', `${k.done} ${k.front} ${tilt}`);
  }
  assert.deepEqual([routeOf('in', false), routeOf('in', true)], [choices(false).in, choices(true).in]);
});
