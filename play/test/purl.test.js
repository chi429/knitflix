// Purl stitches, and the fabrics that use them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Knitting, FABRICS } from '../src/stitches.js';
import { pathPoint, traceStep, isTug, tugWay, routeOf, routeNow, Thumb } from '../src/trace.js';
import { handle } from '../src/paths.js';

const start = (fabric, stitches = 8) => { const k = new Knitting({ stitches, phase: 'knit', fabric }); k.front = k.purl; return k; };
/** Do whatever comes next until the row is finished. Returns the moves in order. */
function wholeRow(k) {
  const moves = [];
  for (let i = 0; i < 400 && !k.waiting && k.moves.length; i++) {
    moves.push(...k.advance(1.001).filter((e) => e.type === 'move').map((e) => e.move));
    if (k.done === k.stitches) k.finishRow();
  }
  return moves;
}
/** `rows` finished rows and `done` stitches of the next one, about to do `move`. */
function piece({ fabric = 'rib', rows = 2, done = 2, move = 'in' } = {}) {
  const k = start(fabric);
  for (let i = 0; i < rows; i++) { wholeRow(k); k.nextRow('knit'); }
  while (k.done < done || k.moveName !== move) k.advance(1.001);
  return k;
}
const again = (k) => Knitting.load(JSON.parse(JSON.stringify(k.save())));
const purls = (row) => row.map((s) => (s.purl ? '-' : '|')).join('');

test('garter stitch never needs a purl stitch, and is saved as it always was', () => {
  const k = start('garter');
  for (let row = 0; row < 3; row++) { assert.ok(wholeRow(k).every((m) => ['in', 'wrap', 'pull', 'off'].includes(m))); k.nextRow(); }
  assert.ok(!('fabric' in k.save()) && !('front' in k.save()));
  assert.ok(k.save().finished.flat().every((s) => typeof s === 'number'));
});

test('the yarn is moved between the needles only where knit and purl meet', () => {
  const k = start('rib');
  const stitch = ['in', 'wrap', 'pull', 'off'];
  assert.deepEqual(wholeRow(k), [...stitch, ...stitch, 'front', ...stitch, ...stitch, 'back', ...stitch, ...stitch, 'front', ...stitch, ...stitch]);
  const plain = start('stockinette');
  for (let row = 1; row <= 3; row++) {
    assert.equal(plain.front, row % 2 === 0, 'after turning, the yarn is where it is needed');
    assert.ok(!wholeRow(plain).some((m) => m === 'front' || m === 'back'));
    plain.nextRow();
  }
});

test('moving the yarn takes one stroke of its own and does not count as part of the stitch', () => {
  const k = piece({ move: 'front' });
  assert.deepEqual([k.carry, k.purl, k.front, k.total], ['front', true, false, 8]);
  assert.deepEqual(k.following, { name: 'in', purl: true });
  assert.deepEqual(k.advance(0.6), []);
  assert.deepEqual([k.total, k.at(k.total).done], [8, 2]);
  assert.deepEqual(k.settle(), [], 'not far enough');
  assert.deepEqual(k.advance(0.5), [{ type: 'move', move: 'front' }]);
  assert.deepEqual([k.carry, k.front, k.move, k.progress, k.total], [null, true, 0, 0, 8]);
  k.advance(1);
  assert.equal(k.total, 9);
});

test('binding off never needs the yarn in front', () => {
  for (const fabric of Object.keys(FABRICS)) {
    const k = start(fabric);
    for (let row = 0; row < 3; row++) { wholeRow(k); if (row < 2) k.nextRow(); }
    assert.equal(k.frontAfter('bind'), false);
    k.nextRow('bind');
    assert.ok(!wholeRow(k).some((m) => m === 'front' || m === 'back'));
    k.fasten();
    assert.equal(k.phase, 'done');
    assert.equal(again(k).fabric, fabric);
  }
});

test('a piece with purl stitches is saved at every step', () => {
  for (const fabric of ['stockinette', 'rib']) {
    const k = new Knitting({ stitches: 8, fabric });
    for (const phase of ['knit', 'knit', 'knit', 'bind']) {
      for (let i = 0; i < 400 && !k.waiting && k.moves.length; i++) {
        k.advance(1.001);
        if (k.done === k.stitches) k.finishRow();
        const copy = again(k);
        assert.ok(copy, `${fabric} ${k.phase} ${k.total}`);
        assert.deepEqual(copy.save(), k.save());
        assert.deepEqual([copy.moveName, copy.purl, copy.front], [k.moveName, k.purl, k.front]);
      }
      k.nextRow(phase);
    }
  }
  assert.equal(Knitting.load({ ...start('rib').save(), fabric: 'nonsense' }), null);
  assert.equal(Knitting.load({ ...start('rib').save(), fabric: 'toString' }), null);
});

test('mistakes in a purl stitch: made, kept, put right and undone as in a knit stitch', () => {
  const wrong = piece({ move: 'wrap' });
  assert.ok(wrong.purl);
  wrong.wrong = true;
  while (wrong.done === 2) wrong.advance(1.001);
  assert.deepEqual(wrong.current[2], { size: wrong.current[2].size, kind: 'turned', purl: true });
  assert.deepEqual(again(wrong).current[2].kind, 'turned');

  const k = piece({ move: 'pull' });
  assert.deepEqual(k.slip(1).map((e) => e.kind), ['gap']);
  assert.equal(k.moveName, 'hook');
  assert.equal(k.carry, null, 'the stitch first, then the yarn');
  assert.deepEqual(again(k).ladder, k.ladder);
  while (k.ladder) k.advance(1.001);
  assert.deepEqual(k.finished.map(purls), piece({ move: 'pull' }).finished.map(purls), 'picked up, every stitch is what it was');
  while (k.done === 2) k.advance(1.001);
  assert.equal(k.current[2].purl, true);

  const left = piece({ move: 'pull' });
  left.slip(1);
  left.skip();
  assert.deepEqual(left.current[2], { size: 1, kind: 'gap', purl: true });
  assert.equal(left.carry, null, 'the next one is a purl stitch too');
  while (left.done < 4) left.advance(1.001);
  assert.equal(left.carry, 'back');
});

test('un-knitting brings the yarn back too', () => {
  const k = piece({ done: 4, move: 'in' });
  assert.deepEqual([k.purl, k.front], [false, false]);
  for (const [done, front] of [[3, true], [2, true], [1, false], [0, false]]) {
    assert.ok(k.back());
    assert.deepEqual([k.done, k.front, k.purl, k.carry], [done, front, front, null]);
  }
});

// ── THE THUMB ───────────────────────────────────────────────────────────────

const PURLING = { front: 'inP', back: 'in', inP: 'wrapP', wrapP: 'pullP', pullP: 'offP', offP: 'inP' };
const turned = (x, y, tilt) => [x * Math.cos(tilt) - y * Math.sin(tilt), x * Math.sin(tilt) + y * Math.cos(tilt)];
/** The line of a move, drawn by a sloppy thumb, as small strokes. */
function line(route, { scale = 1, tilt = 0, wobble = 0 } = {}) {
  const at = (i) => { const p = pathPoint(route, i / 60), [x, y] = turned(p.x, p.y, tilt); return [x * scale + Math.sin(i * 1.7) * wobble, y * scale + Math.cos(i * 2.3) * wobble]; };
  return Array.from({ length: 60 }, (_, i) => { const [a, b] = [at(i), at(i + 1)]; return [b[0] - a[0], b[1] - a[1]]; });
}
const SLOPPY = [0.9, 1, 1.25, 1.5].flatMap((scale) => [-0.35, 0, 0.35].flatMap((tilt) => [0, 0.02].map((wobble) => ({ scale, tilt, wobble }))));
function touch(k, ...lines) {
  const thumb = new Thumb(), events = [];
  for (const [x, y] of lines) for (let i = 0; i < 60 && !events.length; i++) events.push(...thumb.move(k, x / 60, y / 60));
  return events.length ? events : thumb.end(k);
}

test('drawing the line once finishes each purl move, but not half of it', () => {
  for (const [route, next] of Object.entries(PURLING)) {
    const draw = (how) => line(route, how).reduce((p, [x, y]) => Math.max(0, p + traceStep(route, p, x, y, next)), 0);
    for (const how of SLOPPY) assert.ok(draw(how) > 0.93, `${route} ${JSON.stringify(how)}: ${draw(how).toFixed(2)}`);
    assert.ok(draw({ scale: 0.4 }) < 1, route);
  }
});

test('sloppy lines are never mistakes in a purl stitch', () => {
  for (const move of ['front', 'in', 'wrap', 'pull', 'off']) for (const how of SLOPPY) {
    const k = piece({ move });
    assert.deepEqual(touch(k, ...line(routeNow(k), how)).filter((e) => e.type !== 'stitch').map((e) => e.move ?? e.kind), [move], `${move} ${JSON.stringify(how)}`);
  }
});

test('plain straight strokes are enough for a purl stitch', () => {
  const strokes = { front: [[-0.6, 0], [0, 2.2]], in: [[-2.4, -1.4]], wrap: [[-2, -1.8], [0, 1.6], [2.2, 0.6]], pull: [[1.7, 1.9]], off: [[1.6, 0]] }; // stitch widths, y down
  for (const [move, list] of Object.entries(strokes)) for (const tilt of [-0.2, 0, 0.2]) {
    const k = piece({ move });
    assert.equal(touch(k, ...list.map(([x, y]) => turned(x, y, tilt)))[0]?.move, move, `${move}, ${tilt}`);
  }
});

test('one straight drag from the beginning of the line to its arrow makes the step, knit or purl', () => {
  for (const rows of [2, 3]) for (const move of ['in', 'pull', 'off']) for (const tilt of [-0.1, 0, 0.1]) for (const long of [0.95, 1, 1.1]) {
    const k = piece({ fabric: 'stockinette', rows, move }), route = routeNow(k), [a, b] = [handle(route, 0), handle(route, 1)];
    assert.equal(touch(k, turned(long * (b[0] - a[0]), long * (a[1] - b[1]), tilt))[0]?.move, move, `${route}, ${long} of the way, ${tilt}: only ${k.progress.toFixed(2)}`);
  }
  for (const rows of [2, 3]) { // but pulling through halfway is not enough
    const k = piece({ fabric: 'stockinette', rows, move: 'pull' }), route = routeNow(k), [a, b] = [handle(route, 0), handle(route, 1)];
    assert.deepEqual(touch(k, [0.6 * (b[0] - a[0]), 0.6 * (a[1] - b[1])]), [], route);
  }
});

test('after a stitch, going on is never mistaken for pulling the yarn, on either side of the needles', () => {
  const after = [['garter', 1], ['rib', 2], ['rib', 3], ['rib', 4], ['stockinette', 3]]; // the next move: in, front, inP, back, inP
  const seen = new Set();
  for (const [fabric, done] of after) {
    const k = start(fabric);
    if (fabric === 'stockinette') { wholeRow(k); k.nextRow(); }
    while (k.done < done) k.advance(1.001);
    assert.ok(k.checking);
    const route = routeNow(k);
    seen.add(route);
    for (const how of SLOPPY) for (const far of [6, 12, 60]) { // from the first bit of the line to all of it
      const [x, y] = line(route, how).slice(0, far).reduce(([a, b], [c, d]) => [a + c, b + d], [0, 0]);
      assert.ok(!isTug(x, y, k), `${fabric} ${done}, ${route}, ${JSON.stringify(how)}, ${far}`);
    }
    for (const tilt of [-0.35, 0, 0.35]) assert.ok(isTug(...turned(...tugWay(k.front), tilt), k), `${fabric} ${done}: pulling, ${tilt}`);
  }
  assert.deepEqual([...seen].sort(), ['back', 'front', 'in', 'inP']);
});

test('only the moves of the needle and the yarn have a purl version', () => {
  assert.deepEqual(['in', 'wrap', 'pull', 'off', 'tug', 'front', 'back', 'hook', 'lift', 'over'].map((m) => routeOf(m, true)), ['inP', 'wrapP', 'pullP', 'offP', 'tugP', 'front', 'back', 'hook', 'lift', 'over']);
});
