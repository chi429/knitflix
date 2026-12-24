import test from 'node:test';
import assert from 'node:assert/strict';
import { Knitting, MOVES, LOOSE, SIZES, evenness } from '../src/stitches.js';
import { pathPoint, traceStep, isTug, Thumb } from '../src/trace.js';

function knitOne(k) {
  const events = [];
  for (let i = 0; i < 8; i++) events.push(...k.advance(0.5));
  return events;
}

test('a stitch is four moves in order', () => {
  const k = new Knitting({ phase: 'knit' });
  const events = knitOne(k);
  assert.deepEqual(events.filter((e) => e.type === 'move').map((e) => e.move), MOVES.knit);
  assert.equal(events.at(-1).type, 'stitch');
  assert.equal(k.done, 1);
  assert.equal(k.total, 4);
});

test('going backwards stops at the start of the move', () => {
  const k = new Knitting({ phase: 'knit' });
  k.advance(0.4);
  k.advance(-2);
  assert.equal(k.total, 0);
  k.advance(1); k.advance(0.3); k.advance(-1);
  assert.equal(k.total, 1);
});

test('the stitch count stays the same row after row', () => {
  const k = new Knitting({ stitches: 12, phase: 'knit' });
  for (let row = 1; row <= 5; row++) {
    for (let i = 0; i < 12; i++) knitOne(k);
    assert.deepEqual(k.advance(0.5), [], 'there is no 13th stitch');
    assert.deepEqual(k.finishRow(), [{ type: 'row', row }]);
    assert.deepEqual(k.advance(0.5), [], 'nothing moves until the work is turned');
    k.nextRow();
    assert.equal(k.row, row + 1);
    assert.equal(k.finished.at(-1).length, 12);
  }
  assert.equal(k.finished.length, 6); // cast-on + 5 rows
});

test('a new stitch is loose; pulling the yarn makes it right, then tight, and it can be let out again', () => {
  const k = new Knitting({ phase: 'knit' });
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
  const k = new Knitting({ stitches: 2, phase: 'knit' });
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
  assert.ok(way('in', 0, 1)[0] < -1, 'in: to the left');
  assert.ok(way('wrap', 0, 0.4)[0] < -1 && way('wrap', 0.6, 1)[0] > 1, 'wrap: left over the back, then right');
  assert.ok(way('pull', 0, 1)[1] > 0.7, 'pull: down');
  assert.ok(way('off', 0, 1)[0] > 0.6, 'off: to the right');
  assert.ok(way('place', 0, 1)[1] < -0.6 && Math.abs(way('place', 0, 1)[0]) < 0.3, 'place: straight up');
  assert.ok(way('over', 0, 0.35)[1] < -0.6 && way('over', 0.3, 1)[0] < -1, 'over: up, then left');
});

const AFTER = { in: 'wrap', wrap: 'pull', pull: 'off', off: 'in', place: 'in', over: 'in' };
const ALL = Object.keys(AFTER);

/** Draw one arrow, once, with a wobbly, scaled, tilted thumb. Returns how far the step got (1 = finished). */
function drawArrow(move, { scale = 1, wobble = 0, tilt = 0 }) {
  let progress = 0, prev = null;
  for (let i = 0; i <= 60 && progress < 1; i++) {
    const p = pathPoint(move, i / 60);
    const x = (p.x * Math.cos(tilt) - p.y * Math.sin(tilt)) * scale + Math.sin(i * 1.7) * wobble;
    const y = (p.x * Math.sin(tilt) + p.y * Math.cos(tilt)) * scale + Math.cos(i * 2.3) * wobble;
    if (prev) progress = Math.max(0, progress + traceStep(move, progress, x - prev[0], y - prev[1], AFTER[move]));
    prev = [x, y];
  }
  return progress;
}

test('drawing an arrow once finishes that step, even with a sloppy thumb', () => {
  for (const move of ALL) for (const scale of [0.9, 1, 1.25, 1.5]) for (const tilt of [-0.35, 0, 0.35]) for (const wobble of [0, 0.02]) {
    const got = drawArrow(move, { scale, tilt, wobble });
    assert.ok(got > 0.93, `${move}, scale ${scale}, tilt ${tilt}, wobble ${wobble}: only ${got.toFixed(2)}`);
  }
});

test('a step does not finish before the thumb has done most of it', () => {
  for (const move of ALL) assert.ok(drawArrow(move, { scale: 0.45 }) < 1, move);
});

test('scribbling back and forth does not knit', () => {
  const k = new Knitting({ phase: 'knit' });
  for (let i = 0; i < 200; i++) k.advance(traceStep(k.moveName, k.progress, i % 2 ? 0.05 : -0.05, 0, k.following.name));
  assert.equal(k.done, 0);
});

test('after a stitch, up or right pulls the yarn; left, or up-left, starts the next stitch', () => {
  for (const [x, y] of [[0, -1], [1, 0], [1, -1], [0.4, -0.9]]) assert.ok(isTug(x, y), `${x},${y} should pull`);
  for (const [x, y] of [[-1, 0], [-1, -1], [-1, -0.5], [-1, 0.4]]) assert.ok(!isTug(x, y), `${x},${y} should knit`);
  for (const scale of [0.1, 1]) { // the start of the 入針 arrow itself, tilted by a sloppy thumb
    for (const tilt of [-0.35, 0, 0.35]) {
      const a = pathPoint('in', 0), b = pathPoint('in', 0.1 + 0.9 * scale), [x, y] = [b.x - a.x, b.y - a.y];
      assert.ok(!isTug(x * Math.cos(tilt) - y * Math.sin(tilt), x * Math.sin(tilt) + y * Math.cos(tilt)), `arrow, ${scale}, ${tilt}`);
    }
  }
});

test('lifting the thumb finishes a step that is nearly done, and only then', () => {
  const k = new Knitting({ phase: 'knit' });
  k.advance(0.6);
  assert.deepEqual(k.settle(), []);
  assert.equal(k.move, 0);
  k.advance(0.3);
  assert.deepEqual(k.settle().map((e) => e.type), ['move']);
  assert.equal(k.move, 1);
  assert.ok(k.progress < 0.01);
  assert.deepEqual(k.settle(), []);
});

/** Do whatever comes next until the row is finished. Returns the moves in order. */
function wholeRow(k) {
  const moves = [];
  for (let i = 0; i < 400 && !k.waiting && k.moves.length; i++) {
    moves.push(...k.advance(1.001).filter((e) => e.type === 'move').map((e) => e.move));
    if (k.done === k.stitches) k.finishRow();
  }
  return moves;
}

test('casting on: the slip knot is the first stitch, the others are knitted onto the left needle', () => {
  for (const stitches of SIZES) {
    const k = new Knitting({ stitches });
    assert.equal(k.done, 1);
    assert.equal(wholeRow(k).filter((m) => m === 'place').length, stitches - 1);
    assert.ok(k.waiting);
    k.nextRow();
    assert.deepEqual([k.phase, k.row, k.done, k.finished.length, k.finished[0].length], ['knit', 1, 0, 1, stitches]);
  }
});

test('binding off: every loop but the last is passed over, then the yarn is cut', () => {
  const k = new Knitting({ stitches: 8, phase: 'knit' });
  wholeRow(k);
  k.nextRow('bind');
  assert.equal(k.row, 2);
  const moves = wholeRow(k);
  assert.deepEqual(moves.slice(0, 9), ['in', 'wrap', 'pull', 'off', 'in', 'wrap', 'pull', 'off', 'over']);
  assert.equal(moves.filter((m) => m === 'over').length, 7);
  assert.equal(k.phase, 'ends');
  assert.deepEqual(k.advance(1), []);
  k.fasten();
  assert.deepEqual([k.phase, k.finished.length], ['done', 3]);
});

test('total and at() agree, in every phase', () => {
  for (const phase of ['cast', 'knit', 'bind']) {
    const k = new Knitting({ stitches: 8, phase });
    for (let i = 0; i < 300 && k.moves.length && k.done < 8; i++) {
      const { done, u } = k.at(k.total);
      assert.equal(done, k.done, `${phase} ${k.total}`);
      assert.ok(Math.abs(u - k.move - k.progress) < 1e-6);
      k.advance(0.26);
    }
    if (phase !== 'bind') assert.equal(k.total, k.end);
  }
});

test('a saved piece carries on exactly where it was', () => {
  const again = (k) => Knitting.load(JSON.parse(JSON.stringify(k.save())));
  const plan = [['cast'], ['knit'], ['knit'], ['bind']];
  const k = new Knitting({ stitches: 8 });
  for (const [phase] of plan) {
    if (k.waiting) k.nextRow(phase);
    for (let i = 0; i < 400 && !k.waiting && k.moves.length; i++) {
      k.advance(1.001);
      if (i % 3 === 0) k.pull(0.5);
      const copy = again(k);
      assert.ok(copy, `${phase} ${k.total}`);
      assert.deepEqual(copy.save(), k.save());
      if (k.done === k.stitches) k.finishRow();
    }
    assert.deepEqual(again(k).save(), k.save());
  }
  k.fasten();
  assert.deepEqual(again(k).save(), k.save());
});

test('damaged save data is refused, not drawn', () => {
  const good = new Knitting({ stitches: 8, phase: 'knit' }).save();
  assert.ok(Knitting.load(good));
  for (const bad of [null, 5, {}, { ...good, v: 9 }, { ...good, stitches: 1e9 }, { ...good, finished: [] }, { ...good, finished: [[1, 2]] },
    { ...good, current: ['x'] }, { ...good, done: 3 }, { ...good, move: 7 }, { ...good, phase: 'cast' }, { ...good, waiting: true }]) {
    assert.equal(Knitting.load(bad), null, JSON.stringify(bad));
  }
});

test('plain straight strokes are enough, nobody follows the arrow exactly', () => {
  const strokes = { // stitch widths, y down
    in: [[-2.4, -1.7]], wrap: [[-1.8, 0.2], [0.1, 1.5], [2.4, -0.2]], pull: [[1.7, 1.9]], off: [[1.6, 0]],
    place: [[0, -1.3]], over: [[0, -1.2], [-2.4, 0]],
  };
  for (const [move, list] of Object.entries(strokes)) for (const turn of [-12, 0, 12]) {
    const [c, s] = [Math.cos(turn * Math.PI / 180), Math.sin(turn * Math.PI / 180)];
    let progress = 0;
    for (const [x, y] of list) for (let i = 0; i < 40; i++) {
      progress += traceStep(move, progress, (x * c - y * s) / 40, (x * s + y * c) / 40, AFTER[move]);
    }
    assert.ok(progress >= 0.88, `${move}, ${turn} degrees off: only ${progress.toFixed(2)}`); // from here it finishes by itself
  }
});

// ── MISTAKES, AND PUTTING THEM RIGHT ────────────────────────────────────────

/** A piece of 8 stitches: `rows` finished rows and `done` stitches of the next one, about to do `move`. */
function piece({ rows = 4, done = 3, move = 'in' } = {}) {
  const k = new Knitting({ stitches: 8, phase: 'knit' });
  for (let i = 0; i < rows; i++) { wholeRow(k); k.nextRow('knit'); }
  while (k.done < done || k.moveName !== move) k.advance(1.001);
  return k;
}
const kinds = (row) => row.map((s) => s.kind?.[0] ?? '.').join('');
const drop = (k) => k.slip(1);
/** One touch along these lines (stitch widths, y down). Stops when something has happened, like the game does. */
function touch(k, ...lines) {
  const thumb = new Thumb(), events = [];
  for (const [x, y] of lines) for (let i = 0; i < 60 && !events.length; i++) events.push(...thumb.move(k, x / 60, y / 60));
  return events.length ? events : thumb.end(k);
}
const circle = (size, start, way) => Array.from({ length: 48 }, (_, i) => {
  const at = (n) => { const a = (start + way * 7.5 * n) * Math.PI / 180; return [1.5 * size * Math.cos(a), size * Math.sin(a)]; };
  const [a, b] = [at(i), at(i + 1)];
  return [b[0] - a[0], b[1] - a[1]];
});
const mistake = (events) => events.find((e) => e.type === 'mistake')?.kind ?? null;

test('a piece has rows, and is not thrown away without asking, once its first row is finished', () => {
  const k = new Knitting({ stitches: 8 }), row = () => { while (!k.waiting) { k.advance(1.001); if (k.done === k.stitches) k.finishRow(); } };
  assert.equal(k.hasRows, false, 'the slip knot');
  row();
  assert.equal(k.hasRows, false, 'only cast on');
  k.nextRow();
  knitOne(k);
  assert.equal(k.hasRows, false, 'in the middle of row 1');
  row();
  assert.equal(k.hasRows, true, 'row 1 is finished');
  assert.equal(Knitting.load(k.save()).hasRows, true, 'also after opening the page again');
  k.nextRow();
  assert.equal(k.hasRows, true, 'row 2 begins');
  row();
  k.nextRow('bind');
  assert.equal(k.hasRows, true, 'binding off');
});

test('a stitch dropped too early comes undone two rows down, in its own column', () => {
  const k = piece({ rows: 5, done: 2, move: 'pull' });
  assert.deepEqual(drop(k), [{ type: 'mistake', kind: 'gap', runs: 2 }]);
  assert.deepEqual([k.done, k.move, k.moveName, k.ladder], [2, 0, 'hook', [4, 5]]);
  assert.equal(kinds(k.finished[5]), '.....g..', 'the row below was knitted the other way');
  assert.equal(kinds(k.finished[4]), '..g.....');
  assert.equal(k.total, 8, 'the stitch starts again');
});

test('the cast-on never comes undone', () => {
  const first = piece({ rows: 0, done: 2, move: 'pull' });
  drop(first);
  assert.deepEqual([first.ladder, first.moveName], [[], 'lift']);
  const second = piece({ rows: 1, done: 2, move: 'pull' });
  drop(second);
  assert.deepEqual(second.ladder, [1]);
});

test('picking up: one rung after the other, then back on the needle, and knitting goes on', () => {
  const k = piece({ rows: 5, done: 2, move: 'pull' });
  drop(k);
  const seen = [];
  for (let i = 0; i < 9 && k.ladder; i++) seen.push(...k.advance(1.001).map((e) => e.move ?? e.type));
  assert.deepEqual(seen, ['hook', 'hook', 'lift', 'mended']);
  assert.ok(k.finished.flat().every((s) => !s.kind));
  assert.equal(k.moveName, 'in');
  knitOne(k);
  assert.equal(k.done, 3);
});

test('a dropped stitch can wait: the ladder grows a rung each row, and can still be picked up', () => {
  const k = piece({ rows: 3, done: 2, move: 'pull' });
  drop(k);
  k.skip();
  assert.deepEqual([k.done, k.ladder, kinds(k.current)], [3, null, '..g']);
  wholeRow(k);
  assert.equal(k.dropped, 1);
  k.nextRow('bind');
  assert.equal(k.phase, 'knit', 'no binding off with a stitch missing');
  k.nextRow('knit');
  while (!k.ladder) k.advance(1.001);
  assert.deepEqual([k.done, k.ladder, k.checking], [5, [2, 3, 4], false]);
  while (k.ladder) k.advance(1.001);
  wholeRow(k);
  assert.equal(k.dropped, 0);
  k.nextRow('bind');
  assert.equal(k.phase, 'bind');
});

test('leaving out the last stitch of a row still finishes the row', () => {
  const k = piece({ rows: 2, done: 7, move: 'pull' });
  drop(k);
  k.skip();
  assert.equal(k.pull(0.5), null, 'nothing there to pull');
  assert.equal(k.finishRow()[0].type, 'row');
  assert.equal(evenness(k.current), evenness(k.current.slice(0, 7)));
});

test('wrapped the wrong way: the loop sits back to front, and can be unwrapped or turned round later', () => {
  const k = piece({ move: 'wrap' });
  k.wrong = true;
  assert.equal(mistake(k.advance(1.001)), 'turned');
  k.unwrap();
  assert.deepEqual([k.moveName, k.wrong], ['wrap', false]);
  k.wrong = true;
  while (k.done < 4) k.advance(1.001);
  assert.equal(kinds(k.current), '...t');
  assert.equal(k.wrong, false, 'the next stitch is not wrong');
  wholeRow(k); k.nextRow();
  while (k.done < 4) k.advance(1.001);
  assert.equal(k.next.kind, 'turned');
  assert.equal(k.fixNext(), 'turned');
  assert.equal(k.next.kind, undefined);
  assert.equal(k.fixNext(), null);
});

test('wrapped twice: an extra loop, which can be taken off now or let out in the next row', () => {
  const k = piece({ move: 'pull' });
  assert.ok(k.wrapAgain());
  assert.equal(k.moveName, 'wrap');
  assert.equal(mistake(k.advance(1.001)), 'double');
  assert.ok(!k.wrapAgain(), 'not a third time');
  k.unwrap();
  assert.deepEqual([k.moveName, k.wraps], ['pull', 1]);
  k.wrapAgain();
  while (k.done < 4) k.advance(1.001);
  assert.equal(kinds(k.current), '...d');
  wholeRow(k); k.nextRow();
  while (k.done < 4) k.advance(1.001);
  assert.equal(k.fixNext(), 'double');
  assert.ok(k.next.size > 1.1 && !k.next.kind);
});

test('un-knitting goes back one stitch at a time, mistakes included', () => {
  const k = piece({ done: 0, move: 'wrap' });
  k.wrong = true;
  while (k.done < 2) k.advance(1.001);
  k.advance(1.001);
  assert.ok(k.back());
  assert.deepEqual([k.done, k.total], [2, 8], 'first the stitch that was begun');
  k.back(); k.back();
  assert.deepEqual([k.done, k.current.length], [0, 0]);
  assert.ok(!k.back());
});

test('going back to a stitch that was left out: it is still lying there', () => {
  const k = piece({ rows: 0, done: 2, move: 'pull' });
  drop(k);
  k.skip();
  assert.ok(k.back());
  assert.deepEqual([k.done, k.moveName, k.current.length], [2, 'lift', 2]);
});

test('dropping a loop that was wrong already: only the drop is left to put right', () => {
  const k = piece({ rows: 2, done: 2, move: 'pull' });
  k.next.kind = 'turned';
  assert.deepEqual(drop(k), [{ type: 'mistake', kind: 'gap', runs: 2, was: 'turned' }]);
  while (k.ladder) k.advance(1.001);
  assert.equal(k.next.kind, undefined);
});

test('a piece with mistakes is saved as it is', () => {
  const again = (k) => Knitting.load(JSON.parse(JSON.stringify(k.save())));
  const k = piece({ rows: 3, done: 1, move: 'pull' });
  k.wrapAgain();
  assert.deepEqual([again(k).moveName, again(k).wraps], ['pull', 1], 'a second round that was only begun');
  k.advance(1.001);
  assert.equal(again(k).wraps, 2);
  k.unwrap(); drop(k);
  assert.deepEqual(again(k).ladder, k.ladder);
  k.advance(1.001);
  assert.deepEqual(again(k).ladder, k.ladder, 'half picked up');
  k.skip();
  while (!k.waiting) { k.advance(1.001); if (k.done === 8) k.finishRow(); assert.deepEqual(again(k).save(), k.save()); }
  const first = piece({ rows: 0, done: 1, move: 'pull' });
  drop(first);
  assert.equal(again(first).moveName, 'lift');
  assert.equal(Knitting.load({ ...k.save(), phase: 'bind', waiting: false }), null, 'no binding off with a gap');
  assert.equal(Knitting.load({ ...k.save(), current: k.save().current.map(() => '1x') }), null);
});

test('going round the wrong way is a mistake, the right way never is, wherever the circle begins', () => {
  for (const size of [0.6, 0.9, 1.2]) for (let start = -120; start < 240; start += 15) {
    assert.equal(mistake(touch(piece({ move: 'wrap' }), ...circle(size, start, -1))), null, `right way, size ${size}, from ${start}`);
  }
  for (const size of [0.9, 1.2]) for (const start of [-90, -60, -30, 0]) {
    assert.equal(mistake(touch(piece({ move: 'wrap' }), ...circle(size, start, 1.15))), 'turned', `wrong way, size ${size}, from ${start}`);
  }
});

test('at 挑出, right drops the stitch, left wraps again, and the arrow does neither', () => {
  const at = (angle, far = 3) => { const k = piece({ move: 'pull' }); return [touch(k, [far * Math.cos(angle * Math.PI / 180), far * Math.sin(angle * Math.PI / 180)]), k]; };
  for (const angle of [-60, -40, -18, -8]) assert.equal(mistake(at(angle)[0]), 'gap', `${angle}`);
  for (const angle of [5, 25, 47, 70]) assert.deepEqual(at(angle)[0].map((e) => e.move), ['pull'], `${angle}`);
  for (const angle of [90, 120, -90, -120]) assert.equal(mistake(at(angle)[0]), null, `${angle}`);
  for (const angle of [160, 180, -165]) {
    const k = piece({ move: 'pull' }), thumb = new Thumb();
    for (let i = 0; i < 20; i++) thumb.move(k, 0.05 * Math.cos(angle * Math.PI / 180), 0.05 * Math.sin(angle * Math.PI / 180));
    assert.deepEqual([k.moveName, k.wraps], ['wrap', 2], `${angle}`);
    thumb.end(k);
    assert.deepEqual([k.moveName, k.wraps], ['pull', 1], 'only begun: it springs back');
  }
  assert.equal(mistake(touch(piece({ move: 'pull' }), [-1.8, 0.2], [0.1, 1.5], [2.4, -0.2])), 'double');
});

test('a wrong movement that is only begun springs back', () => {
  const k = piece({ move: 'pull' });
  assert.deepEqual(touch(k, [0.9, -0.2]), []);
  assert.deepEqual([k.moveName, k.slipping], ['pull', 0]);
  assert.ok(k.progress < 0.1);
  touch(k, [-0.7, 0]);
  assert.deepEqual([k.moveName, k.wraps], ['pull', 1]);
});

test('moving the thumb to a better place without lifting it is never a mistake', () => {
  const k = piece({ move: 'wrap' }), thumb = new Thumb();
  const go = (x, y) => { for (let i = 0; i < 40; i++) { const e = thumb.move(k, x / 40, y / 40); assert.equal(mistake(e), null); if (e.length) return; } };
  go(-1.8, 0.2); go(0.1, 1.5);
  assert.equal(k.moveName, 'pull');
  go(-2.2, 0); go(0.5, -1); go(1.5, -0.4); go(-2, 0);
  assert.deepEqual([k.wraps, k.slipping, k.ladder], [1, 0, null]);
});

test('sloppy arrows are never mistakes', () => {
  for (const move of ['wrap', 'pull']) for (const scale of [0.9, 1.25, 1.5]) for (const tilt of [-0.35, 0, 0.35]) for (const wobble of [0, 0.02]) {
    const k = piece({ move }), lines = [];
    let prev = null;
    for (let i = 0; i <= 60; i++) {
      const p = pathPoint(move, i / 60);
      const x = (p.x * Math.cos(tilt) - p.y * Math.sin(tilt)) * scale + Math.sin(i * 1.7) * wobble, y = (p.x * Math.sin(tilt) + p.y * Math.cos(tilt)) * scale + Math.cos(i * 2.3) * wobble;
      if (prev) lines.push([x - prev[0], y - prev[1]]);
      prev = [x, y];
    }
    assert.deepEqual(touch(k, ...lines).map((e) => e.move), [move], `${move}, scale ${scale}, tilt ${tilt}, wobble ${wobble}`);
  }
});
