import test from 'node:test';
import assert from 'node:assert/strict';
import { Knitting, MOVES, LOOSE, evenness } from '../src/stitches.js';
import { pathPoint, traceStep, isTug } from '../src/trace.js';

function knitOne(k) {
  const events = [];
  for (let i = 0; i < 8; i++) events.push(...k.advance(0.5));
  return events;
}

test('a stitch is four moves in order', () => {
  const k = new Knitting();
  const events = knitOne(k);
  assert.deepEqual(events.filter((e) => e.type === 'move').map((e) => e.move), MOVES);
  assert.equal(events.at(-1).type, 'stitch');
  assert.equal(k.done, 1);
  assert.equal(k.total, 4);
});

test('going backwards stops at the start of the move', () => {
  const k = new Knitting();
  k.advance(0.4);
  k.advance(-2);
  assert.equal(k.total, 0);
  k.advance(1); k.advance(0.3); k.advance(-1);
  assert.equal(k.total, 1);
});

test('the stitch count stays the same row after row', () => {
  const k = new Knitting({ stitches: 12 });
  for (let row = 1; row <= 5; row++) {
    for (let i = 0; i < 12; i++) knitOne(k);
    assert.deepEqual(k.advance(0.5), [], 'there is no 13th stitch');
    assert.deepEqual(k.finishRow(), [{ type: 'row', row }]);
    assert.deepEqual(k.advance(0.5), [], 'nothing moves until the work is turned');
    k.turn();
    assert.equal(k.row, row + 1);
    assert.equal(k.finished.at(-1).length, 12);
  }
  assert.equal(k.finished.length, 6); // cast-on + 5 rows
});

test('a new stitch is loose; pulling the yarn makes it right, then tight, and it can be let out again', () => {
  const k = new Knitting();
  assert.equal(k.pull(0.5), null, 'nothing to pull yet');
  knitOne(k);
  assert.equal(k.feel, 'loose');
  assert.equal(k.pull(0.6), 'right');
  assert.equal(k.pull(0.4), 'tight');
  assert.equal(k.pull(-0.4), 'right');
  const { size } = k.current[0];
  k.advance(0.5);
  assert.equal(k.current[0].size, size, 'it stays as it was pulled');
  assert.equal(k.pull(0.4), null, 'too late once the next stitch has begun');
});

test('pulling is optional: knitting on takes up most of the slack', () => {
  const k = new Knitting({ stitches: 2 });
  knitOne(k);
  assert.equal(k.current[0].size, LOOSE);
  knitOne(k);
  assert.ok(k.current[0].size < 1.15);
  k.finishRow();
  assert.ok(k.current[1].size < 1.15);
});

test('evenness', () => {
  assert.equal(evenness(Array(12).fill({ size: 1.1 })), 'even');
  assert.equal(evenness(Array.from({ length: 12 }, (_, i) => ({ size: i % 2 ? 0.86 : 1.14 }))), 'lively');
});

test('each move has a clear direction of its own', () => {
  const way = (m, a, b) => { const p = pathPoint(m, a), q = pathPoint(m, b); return [q.x - p.x, q.y - p.y]; };
  assert.ok(way(0, 0, 1)[0] < -1, 'in: to the left');
  assert.ok(way(1, 0, 0.4)[0] < -1 && way(1, 0.6, 1)[0] > 1, 'wrap: left over the back, then right');
  assert.ok(way(2, 0, 1)[1] > 0.7, 'pull: down');
  assert.ok(way(3, 0, 1)[0] > 0.6, 'off: to the right');
});

/** Draw one arrow, once, with a wobbly, scaled, tilted thumb. Returns how far the step got (1 = finished). */
function drawArrow(move, { scale = 1, wobble = 0, tilt = 0 }) {
  let progress = 0, prev = null;
  for (let i = 0; i <= 60 && progress < 1; i++) {
    const p = pathPoint(move, i / 60);
    const x = (p.x * Math.cos(tilt) - p.y * Math.sin(tilt)) * scale + Math.sin(i * 1.7) * wobble;
    const y = (p.x * Math.sin(tilt) + p.y * Math.cos(tilt)) * scale + Math.cos(i * 2.3) * wobble;
    if (prev) progress = Math.max(0, progress + traceStep(move, progress, x - prev[0], y - prev[1]));
    prev = [x, y];
  }
  return progress;
}

test('drawing an arrow once finishes that step, even with a sloppy thumb', () => {
  for (let move = 0; move < 4; move++) for (const scale of [0.9, 1, 1.25, 1.5]) for (const tilt of [-0.35, 0, 0.35]) for (const wobble of [0, 0.02]) {
    const got = drawArrow(move, { scale, tilt, wobble });
    assert.ok(got > 0.93, `${MOVES[move]}, scale ${scale}, tilt ${tilt}, wobble ${wobble}: only ${got.toFixed(2)}`);
  }
});

test('a step does not finish before the thumb has done most of it', () => {
  for (let move = 0; move < 4; move++) assert.ok(drawArrow(move, { scale: 0.45 }) < 1, MOVES[move]);
});

test('scribbling back and forth does not knit', () => {
  const k = new Knitting();
  for (let i = 0; i < 200; i++) k.advance(traceStep(k.move, k.progress, i % 2 ? 0.05 : -0.05, 0));
  assert.equal(k.done, 0);
});

test('after a stitch, up or right pulls the yarn; left, or up-left, starts the next stitch', () => {
  for (const [x, y] of [[0, -1], [1, 0], [1, -1], [0.4, -0.9]]) assert.ok(isTug(x, y), `${x},${y} should pull`);
  for (const [x, y] of [[-1, 0], [-1, -1], [-1, -0.5], [-1, 0.4]]) assert.ok(!isTug(x, y), `${x},${y} should knit`);
  for (const scale of [0.1, 1]) { // the start of the 入針 arrow itself, tilted by a sloppy thumb
    for (const tilt of [-0.35, 0, 0.35]) {
      const a = pathPoint(0, 0), b = pathPoint(0, 0.1 + 0.9 * scale), [x, y] = [b.x - a.x, b.y - a.y];
      assert.ok(!isTug(x * Math.cos(tilt) - y * Math.sin(tilt), x * Math.sin(tilt) + y * Math.cos(tilt)), `arrow, ${scale}, ${tilt}`);
    }
  }
});

test('lifting the thumb finishes a step that is nearly done, and only then', () => {
  const k = new Knitting();
  k.advance(0.6);
  assert.deepEqual(k.settle(), []);
  assert.equal(k.move, 0);
  k.advance(0.3);
  assert.deepEqual(k.settle().map((e) => e.type), ['move']);
  assert.equal(k.move, 1);
  assert.ok(k.progress < 0.01);
  assert.deepEqual(k.settle(), []);
});
