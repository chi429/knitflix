import test from 'node:test';
import assert from 'node:assert/strict';
import { Knitting, MOVES, stitchSize, evenness } from '../src/stitches.js';
import { PATH, pathPoint, traceStep } from '../src/trace.js';

/** Knit one stitch that takes `ms`. */
function knitOne(k, clock, ms = 1000) {
  const events = [];
  for (let i = 0; i < 4; i++) {
    events.push(...k.advance(0.5, clock.now));
    clock.now += ms / 4;
    events.push(...k.advance(0.5, clock.now));
  }
  return events;
}

test('a stitch is four moves in order', () => {
  const k = new Knitting();
  const events = knitOne(k, { now: 0 });
  assert.deepEqual(events.filter(e => e.type === 'move').map(e => e.move), MOVES);
  assert.equal(events.at(-1).type, 'stitch');
  assert.equal(k.done, 1);
  assert.equal(k.total, 4);
});

test('going backwards stops at the start of the move', () => {
  const k = new Knitting();
  k.advance(0.4, 0);
  k.advance(-2, 10);
  assert.equal(k.total, 0);
  k.advance(1, 20); k.advance(0.3, 30); k.advance(-1, 40);
  assert.equal(k.total, 1);
});

test('the stitch count stays the same row after row', () => {
  const k = new Knitting({ stitches: 12 });
  const clock = { now: 0 };
  for (let row = 1; row <= 5; row++) {
    let last;
    for (let i = 0; i < 12; i++) last = knitOne(k, clock);
    assert.equal(last.at(-1).type, 'row');
    assert.equal(last.at(-1).row, row);
    assert.deepEqual(k.advance(0.5, clock.now), [], 'nothing moves until the work is turned');
    k.turn();
    assert.equal(k.row, row + 1);
    assert.equal(k.finished.at(-1).length, 12);
  }
  assert.equal(k.finished.length, 6); // cast-on + 5 rows
});

test('a steady rhythm is even, rushing is tight, dawdling is loose, a break is neither', () => {
  assert.equal(stitchSize(1, null), 1);
  assert.equal(stitchSize(1, 1), 1);
  assert.ok(stitchSize(0.6, 1) < 0.9);
  assert.ok(stitchSize(1.6, 1) > 1.1);
  assert.equal(stitchSize(30, 1), 1);
  assert.equal(evenness(Array(12).fill({ size: 1 })), 'even');
  assert.equal(evenness(Array.from({ length: 12 }, (_, i) => ({ size: i % 2 ? 0.86 : 1.14 }))), 'lively');
});

test('each move has a clear direction of its own', () => {
  const way = (m, a, b) => { const p = pathPoint(m, a), q = pathPoint(m, b); return [q.x - p.x, q.y - p.y]; };
  assert.ok(way(0, 0, 1)[0] < -1, 'in: to the left');
  assert.ok(way(1, 0, 0.4)[0] < -1 && way(1, 0.6, 1)[0] > 1, 'wrap: left over the back, then right');
  assert.ok(way(2, 0, 1)[1] > 0.7, 'pull: down');
  assert.ok(way(3, 0, 1)[0] > 0.6, 'off: to the right');
});

/** Follow the guide with a wobbly, scaled, tilted thumb. Returns laps per stitch. */
function follow({ scale = 1, wobble = 0, turn = 0, step = 0.05 }) {
  const k = new Knitting({ stitches: 99 });
  const laps = 8;
  // The four moves joined end to end, as one unbroken thumb movement.
  const joined = [];
  let at = [0, 0];
  for (let i = 0; i < laps * 160; i++) {
    const m = Math.floor(i / 40) % 4, a = pathPoint(m, (i % 40) / 40), b = pathPoint(m, (i % 40 + 1) / 40);
    joined.push(at = [at[0] + b.x - a.x, at[1] + b.y - a.y]);
  }
  let prev = [0, 0];
  for (let i = 0; i < joined.length; i++) {
    const p = { x: joined[i][0], y: joined[i][1] };
    const x = (p.x * Math.cos(turn) - p.y * Math.sin(turn)) * scale + Math.sin(i * 1.7) * wobble;
    const y = (p.x * Math.sin(turn) + p.y * Math.cos(turn)) * scale + Math.cos(i * 2.3) * wobble;
    const dx = x - prev[0], dy = y - prev[1];
    const n = Math.max(1, Math.ceil(Math.hypot(dx, dy) / step));
    for (let s = 0; s < n; s++) k.advance(traceStep(k.move, k.progress, dx / n, dy / n), i);
    prev = [x, y];
  }
  return k.done / laps;
}

test('one lap of the guide makes one stitch, whatever the thumb', () => {
  for (const scale of [0.6, 0.75, 0.9, 1, 1.25, 1.5]) {
    for (const turn of [-0.35, 0, 0.35]) {
      for (const wobble of [0, 0.02]) {
        const rate = follow({ scale, turn, wobble });
        assert.ok(rate >= 0.87 && rate <= 1.13, `scale ${scale}, tilt ${turn}, wobble ${wobble}: ${rate} stitches a lap`);
      }
    }
  }
});

test('scribbling back and forth does not knit', () => {
  const k = new Knitting();
  for (let i = 0; i < 200; i++) k.advance(traceStep(k.move, k.progress, i % 2 ? 0.05 : -0.05, 0), i);
  assert.equal(k.done, 0);
});
