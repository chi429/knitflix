// Casting on with a long tail: a slip knot, then loops between thumb and forefinger.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Knitting, MOVES } from '../src/stitches.js';
import { picture, handle, thread, setFabric, needleRadius, fingerRadius, STRIDE } from '../src/paths.js';
import { pathPoint, traceStep, Thumb, routeNow } from '../src/trace.js';
import { isNew } from '../src/lesson.js';
import { CLOCKS } from '../src/pace.js';
import { TEXT } from '../src/text.js';

const N = 6, MINE = [...MOVES.knot, ...MOVES.long], even = (n) => Array.from({ length: n }, () => ({ size: 1 }));
const start = (options = {}) => new Knitting({ stitches: N, long: true, ...options });
/** As far as this move of this loop. */
function piece(done, move = 0) {
  const k = start();
  while (k.done < done || k.move < move) k.advance(1.001);
  return k;
}
const at = (done, u) => picture({ long: true, stitches: N, done, above: even(done) }, u);
const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

// ── THE RULES ───────────────────────────────────────────────────────────────

test('it begins with nothing on the needle: a slip knot, then the other loops, and no pulling in between', () => {
  const k = start(), seen = [];
  assert.deepEqual([k.done, k.current.length, k.slinging, isNew(k)], [0, 0, true, true]);
  while (!k.waiting) {
    seen.push(k.moveName);
    assert.ok(!k.checking);
    const events = k.advance(1.001);
    assert.equal(events[0].type, 'move');
    if (k.waiting) assert.deepEqual(events.map((e) => e.type), ['move', 'stitch', 'row']);
  }
  assert.deepEqual(seen, [...MOVES.knot, ...Array(N - 1).fill(MOVES.long).flat()]);
  assert.deepEqual([k.done, k.current.map((s) => s.size)], [N, even(N).map((s) => s.size)]);
  assert.equal(k.total, k.end);
  k.nextRow('knit');
  assert.deepEqual([k.phase, k.row, k.done, k.finished.length, k.slinging, k.moveName], ['knit', 1, 0, 1, false, 'in']);
});

test('a knitted cast-on is as it was', () => {
  const k = new Knitting({ stitches: N });
  assert.deepEqual([k.done, k.slinging, k.moves], [1, false, MOVES.cast]);
  assert.ok(!('long' in k.save()));
});

test('one loop back, also the slip knot', () => {
  const k = piece(2, 1);
  assert.ok(k.back());
  assert.deepEqual([k.done, k.move], [2, 0]);
  assert.ok(k.back() && k.back());
  assert.deepEqual([k.done, k.move, k.current.length, k.moveName], [0, 0, 0, 'loop']);
  assert.ok(!k.canGoBack);
});

test('it can be put away at every moment, and taken up again', () => {
  for (let done = 0; done <= N; done++) for (let move = 0; move < (done === N ? 1 : 4); move++) {
    const k = piece(done, move), again = Knitting.load(JSON.parse(JSON.stringify(k.save())));
    assert.ok(again, `${done}, ${move}`);
    for (const what of ['done', 'move', 'moveName', 'waiting', 'checking', 'long', 'slinging', 'total']) assert.deepEqual(again[what], k[what], `${what} at ${done}, ${move}`);
  }
  assert.equal(Knitting.load({ ...start().save(), long: 'yes' }), null);
  assert.equal(Knitting.load({ ...start().save(), long: undefined }), null, 'a knitted cast-on has its first loop already');
});

test('another fabric can be chosen before row 1', () => {
  for (const fabric of ['stockinette', 'rib', 'lace', 'heart']) {
    const k = start({ stitches: 12 });
    for (let i = 0; i < 9; i++) k.advance(1.001);
    k.change(fabric);
    assert.deepEqual([k.fabric, k.long, k.phase, k.slinging, k.done], [fabric, true, 'cast', true, 2], fabric);
    while (!k.waiting) k.advance(1.001);
    k.nextRow('knit');
    assert.equal(k.row, 1);
  }
});

// ── THE THUMB ───────────────────────────────────────────────────────────────

const AFTER = { loop: 'dip', dip: 'draw', draw: 'knot', knot: 'under', under: 'catch', catch: 'fetch', fetch: 'snug', snug: 'under' };
const turned = (x, y, tilt) => [x * Math.cos(tilt) - y * Math.sin(tilt), x * Math.sin(tilt) + y * Math.cos(tilt)];
function line(route, { scale = 1, tilt = 0, wobble = 0 } = {}) {
  const spot = (i) => { const p = pathPoint(route, i / 60), [x, y] = turned(p.x, p.y, tilt); return [x * scale + Math.sin(i * 1.7) * wobble, y * scale + Math.cos(i * 2.3) * wobble]; };
  return Array.from({ length: 60 }, (_, i) => { const [a, b] = [spot(i), spot(i + 1)]; return [b[0] - a[0], b[1] - a[1]]; });
}
const SLOPPY = [0.9, 1, 1.25, 1.5].flatMap((scale) => [-0.35, 0, 0.35].flatMap((tilt) => [0, 0.02].map((wobble) => ({ scale, tilt, wobble }))));
/** One touch along these lines (stitch widths, y down), until something happens. */
function touch(k, ...lines) {
  const thumb = new Thumb(), events = [];
  for (const [x, y] of lines) for (let i = 0; i < 60 && !events.length; i++) events.push(...thumb.move(k, x / 60, y / 60));
  return events.length ? events : thumb.end(k);
}
const begun = (move) => (MOVES.knot.includes(move) ? piece(0, MOVES.knot.indexOf(move)) : piece(3, MOVES.long.indexOf(move)));

test('drawing the line once finishes each move, but not half of it', () => {
  for (const [route, next] of Object.entries(AFTER)) {
    const draw = (how) => line(route, how).reduce((p, [x, y]) => Math.max(0, p + traceStep(route, p, x, y, next)), 0);
    for (const how of SLOPPY) assert.ok(draw(how) > 0.93, `${route} ${JSON.stringify(how)}: ${draw(how).toFixed(2)}`);
    assert.ok(draw({ scale: 0.4 }) < 1, route);
  }
});

test('plain straight strokes are enough', () => {
  const strokes = { // stitch widths, y down
    loop: [[-1.2, -0.8], [-0.2, 1.8]], dip: [[-2.4, -1.3], [-0.2, 1.6]], draw: [[1.7, 0.8]], knot: [[-0.6, 1.7]],
    under: [[-1.9, -1.2]], catch: [[-0.8, -0.8], [-0.2, 1.6]], fetch: [[1.7, 0.8]], snug: [[-0.6, 1.7]],
  };
  for (const [move, list] of Object.entries(strokes)) for (const tilt of [-0.2, 0, 0.2]) {
    const k = begun(move), events = touch(k, ...list.map(([x, y]) => turned(x, y, tilt)));
    assert.equal(events[0]?.move, move, `${move}, ${tilt}: only ${k.progress.toFixed(2)}`);
  }
});

test('one straight drag from the beginning of the line to its arrow makes the step, where the line does not turn', () => {
  for (const move of ['under', 'fetch', 'snug', 'draw', 'knot']) for (const tilt of [-0.1, 0, 0.1]) for (const far of [0.95, 1, 1.1]) {
    const k = begun(move), route = routeNow(k), [a, b] = [handle(route, 0), handle(route, 1)];
    assert.equal(touch(k, turned(far * (b[0] - a[0]), far * (a[1] - b[1]), tilt))[0]?.move, move, `${route}, ${far} of the way, ${tilt}: only ${k.progress.toFixed(2)}`);
  }
});

// ── THE PICTURE ─────────────────────────────────────────────────────────────

const out = new Float32Array(30000 * STRIDE);
const points = (keys, p, row) => Array.from({ length: thread(keys, out, [p.fingers.thumb, p.needles.right], p.parting[row]) }, (_, i) => [...out.subarray(i * STRIDE, i * STRIDE + 3)]);

test('the yarn, the needle and the fingers never go through each other', () => {
  setFabric('garter');
  const from = (q, thing, radius) => {
    const v = q.map((c, i) => c - thing.tip[i]), s = -(v[0] * thing.dir[0] + v[1] * thing.dir[1] + v[2] * thing.dir[2]);
    return s <= 0 ? 9 : Math.hypot(...v.map((c, i) => c + thing.dir[i] * s)) - radius(s);
  };
  for (const done of [0, 1, 3, N - 1]) for (let i = 0; i <= 40; i++) {
    const u = Math.min(3.9999, i / 10), p = at(done, u), { thumb, finger } = p.fingers, { right } = p.needles;
    for (const row of ['below', 'above']) for (const q of points(p[row], p, row)) {
      if (Math.abs(q[0]) > 3 || q[1] < -3) continue; // out of the picture
      for (const [name, thing, radius] of [['needle', right, needleRadius], ['thumb', thumb, fingerRadius], ['finger', finger, fingerRadius]]) {
        assert.ok(from(q, thing, radius) > 0.12, `${row} is ${from(q, thing, radius).toFixed(2)} from the ${name}, loop ${done}, ${u}`);
      }
    }
    for (let s = 0; s < 5; s += 0.2) for (const [name, f] of Object.entries({ thumb, finger })) for (let r = 0; r < 5; r += 0.2) {
      const far = gap(f.tip.map((c, k) => c - f.dir[k] * s), right.tip.map((c, k) => c - right.dir[k] * r)) - fingerRadius(s) - needleRadius(r);
      assert.ok(far > 0, `the needle goes ${(-far).toFixed(2)} into the ${name}, loop ${done}, ${u}`);
    }
  }
});

test('one loop ends where the next begins', () => {
  for (const done of [0, 1, 3, N - 1]) {
    const [a, b] = [at(done, 3.99999), at(done + 1, 0)], end = points(a.above, a, 'above'), begin = points(b.above, b, 'above');
    for (const q of end) if (Math.abs(q[0]) < 2.5 && Math.abs(q[1]) < 2.5) assert.ok(Math.min(...begin.map((r) => gap(q, r))) < 0.12, `after loop ${done}: ${q.map((v) => v.toFixed(2))}`);
    assert.ok(gap(a.needles.right.tip, b.needles.right.tip) < 0.02 || done === N - 1);
  }
});

test('every number is a number, at every moment', () => {
  for (let done = 0; done <= N; done++) for (let i = 0; i < 80; i++) {
    const p = at(done, done === N ? 0 : i / 20);
    for (const q of [...p.below, ...p.above, p.needles.right.tip, p.fingers.thumb.tip]) assert.ok(q.every(Number.isFinite), `loop ${done}, ${i / 20}`);
  }
});

// ── THE WORDS ───────────────────────────────────────────────────────────────

test('every move has its name, its sentence and its speed in both languages', () => {
  for (const [name, t] of Object.entries(TEXT)) {
    for (const move of MINE) {
      assert.ok(t[move] && t.hint[move], `${name}: ${move}`);
      assert.ok(!t.castHint[move], `${name}: ${move}`);
    }
    for (const word of ['yourKnot', 'tail', 'firstTurn', 'ballNote', 'thumb', 'finger']) assert.equal(typeof t[word], 'string', `${name}: ${word}`);
    assert.deepEqual(Object.keys(t.ways), ['ask', 'knitted', 'long']);
    assert.equal(t.learn.castLong.length, t.learn.cast.length);
  }
  for (const move of MINE) assert.ok(CLOCKS[move], move);
});
