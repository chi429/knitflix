// Lace: two loops knitted together, and a yarn over beside them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { Knitting, FABRICS, SIZES, howAt, evenness, swatch, LOOSE } from '../src/stitches.js';
import { picture, finishedRow, interlock, setFabric, handle, needleRadius, thread, STRIDE, KEYS, ROW, YARN } from '../src/paths.js';
import { pathPoint, traceStep, isTug, tugWay, routeOf, routeNow, Thumb } from '../src/trace.js';
import { chartRow, drawChart, chartIcon } from '../src/chart.js';
import { TEXT } from '../src/text.js';

const { how, rows, ends } = FABRICS.lace;
const start = (stitches = 8) => new Knitting({ stitches, phase: 'knit', fabric: 'lace' });
/** Do whatever comes next until the row is finished. Returns the moves in order. */
function wholeRow(k) {
  const moves = [];
  for (let i = 0; i < 400 && !k.waiting && k.moves.length; i++) {
    moves.push(...k.advance(1.001).filter((e) => e.type === 'move').map((e) => e.move));
    if (k.done === k.stitches) k.finishRow();
  }
  return moves;
}
/** `rows` finished rows and `done` stitches of the next one. */
function piece(rowsDone, done = 0, stitches = 8) {
  const k = start(stitches);
  for (let i = 0; i < rowsDone; i++) { wholeRow(k); k.nextRow('knit'); }
  while (k.done < done) k.advance(1.001);
  return k;
}
const again = (k) => Knitting.load(JSON.parse(JSON.stringify(k.save())));
const SIGN = { two: '/', yo: 'o' };
const signs = (row) => row.map((s) => SIGN[s.how] ?? (s.purl ? '-' : '|')).join('');

// ── THE RULES ───────────────────────────────────────────────────────────────

test('the chart: diamonds of holes, and a decrease beside every hole', () => {
  const look = (r, n) => Array.from({ length: n }, (_, x) => SIGN[how(r, n - 1 - x, n)] ?? '|').join(''); // x from the left
  assert.deepEqual([1, 2, 3, 5, 7, 9].map((r) => look(r, 8)), ['|||o/|||', '||||||||', '||o/o/||', '|o/||o/|', '||o/o/||', '|||o/|||']);
  assert.equal(look(5, 12), '|||o/||o/|||');
  assert.equal(look(5, 16), '|o/||o/||o/||o/|');
  assert.equal(look(5, 20), '|||o/||o/||o/||o/|||');
  for (const n of SIZES) for (let r = 1; r <= 24; r++) {
    assert.equal(look(r, n), look(r + rows, n), 'it repeats');
    if (r % 2 === 0) assert.equal(look(r, n), '|'.repeat(n), 'every other row is a restful one');
    assert.match(look(r, n), /^\|(\||o\/)*\|$/, 'they come in pairs, and never at an edge');
  }
  assert.deepEqual(Array.from({ length: 26 }, (_, i) => i + 1).filter(ends), [10, 18, 26], 'a diamond is closed');
});

test('a yarn over is one move, a decrease has the same moves as any stitch, and no row has more or fewer stitches', () => {
  for (const n of SIZES) {
    const k = start(n), stitch = ['in', 'wrap', 'pull', 'off'];
    for (let r = 1; r <= 10; r++) {
      const expected = Array.from({ length: n }, (_, i) => (howAt('lace', r, i, n) === 'yo' ? ['yo'] : stitch)).flat();
      assert.deepEqual(wholeRow(k), expected, `row ${r}: the yarn never has to be moved to the other side`);
      assert.equal(k.current.length, n);
      assert.equal(signs(k.current), Array.from({ length: n }, (_, i) => (r % 2 ? SIGN[howAt('lace', r, i, n)] ?? '|' : '-')).join(''));
      k.nextRow('knit');
    }
  }
});

test('total, begin, beyond and at() agree when some stitches are shorter', () => {
  const k = start();
  for (let r = 1; r <= 6; r++) {
    let before = -1;
    while (!k.waiting) {
      const { done, u } = k.at(k.total);
      if (k.done < k.stitches) assert.deepEqual([done, Math.round(u * 1000)], [k.done, Math.round((k.move + k.progress) * 1000)], `row ${r}, ${k.total}`);
      assert.ok(k.total > before && k.begin <= k.total && k.total < k.beyond, `row ${r}, ${k.begin} ${k.total} ${k.beyond}`);
      before = k.total;
      k.advance(0.3);
      if (k.done === k.stitches) { assert.equal(k.total, k.end); k.finishRow(); }
    }
    k.nextRow('knit');
  }
});

test('what comes next is known, for the words and for the way of the thumb', () => {
  const k = piece(2, 2);
  assert.deepEqual([k.how, k.purl, k.carry, k.following], ['two', false, null, { name: 'wrap', purl: false, how: 'two' }]);
  while (k.moveName !== 'off') k.advance(1.001);
  assert.deepEqual(k.following, { name: 'yo', purl: false, how: 'yo' });
  k.advance(1.001);
  assert.deepEqual([k.done, k.how, k.moves, k.following], [3, 'yo', ['yo'], { name: 'in', purl: false, how: 'two' }]);
  assert.equal(k.checking, true, 'the decrease can be pulled tight');
  k.advance(1.001);
  assert.deepEqual([k.done, k.how, k.checking], [4, 'two', false], 'nobody pulls a yarn over');
  assert.deepEqual(piece(2, 5).following, { name: 'in', purl: false }, 'after the last hole: a plain stitch');
});

test('a yarn over keeps its size, whatever is pulled later, and does not count for evenness', () => {
  const k = piece(2, 4), { size } = k.current[3];
  k.advance(1.001);
  assert.equal(k.current[3].size, size);
  const same = (n) => Array.from({ length: n }, () => ({ size: 1 }));
  assert.equal(evenness([...same(7), { size: 1.5, how: 'yo' }]), 'even');
});

test('lace is saved at every step, and carries on exactly where it was', () => {
  for (const n of [8, 12]) {
    const k = start(n);
    for (let r = 1; r <= 5; r++) {
      while (!k.waiting) {
        const c = again(k);
        assert.ok(c, `row ${r}, ${k.total}`);
        assert.deepEqual(c.save(), k.save());
        assert.deepEqual([c.begin + c.move, c.moveName, c.how, c.following], [k.begin + k.move, k.moveName, k.how, k.following]);
        k.advance(0.45);
        if (k.done === k.stitches) k.finishRow();
      }
      k.nextRow(r === 5 ? 'bind' : 'knit');
    }
    while (!k.waiting && k.moves.length) { assert.deepEqual(again(k).save(), k.save()); k.advance(1.001); if (k.done === k.stitches) k.finishRow(); }
    k.fasten();
    assert.deepEqual(again(k).save(), k.save());
  }
  const sample = swatch('lace', 'mohair');
  assert.deepEqual(again(sample).save(), sample.save());
});

test('lace that could not be drawn is refused', () => {
  const whole = piece(4, 4).save(), change = (f) => { const d = JSON.parse(JSON.stringify(whole)); f(d); return Knitting.load(d); };
  assert.ok(change(() => {}));
  for (const [what, f] of Object.entries({
    'a yarn over without a decrease': (d) => { d.finished[3][2] = 1; },
    'a decrease without a yarn over': (d) => { d.finished[3][3] = 1; },
    'a yarn over at the start of a row': (d) => { d.finished[3][0] = '1+'; },
    'a decrease at the end of a row': (d) => { d.finished[3][7] = '1/'; },
    'holes in a row from the back': (d) => { d.finished[2][3] = '1/'; d.finished[2][4] = '1+'; },
    'holes in the cast-on': (d) => { d.finished[0][3] = '1/'; d.finished[0][4] = '1+'; },
    'a yarn over right after another one in this row': (d) => { d.current[3] = '1+'; },
    'holes in another fabric': (d) => { d.fabric = 'stockinette'; },
  })) assert.equal(change(f), null, what);
});

test('un-knitting goes back through a decrease and a yarn over', () => {
  const states = [], k = piece(2);
  while (k.done < 7) { if (!k.move) states.push(JSON.stringify([k.done, k.how, signs(k.current)])); k.advance(1.001); }
  for (const move of [0, 2]) {
    const c = piece(2, 7);
    while (c.move < move) c.advance(1.001);
    if (move) c.back(); // the one that was only begun
    for (const before of states.slice().reverse()) { assert.ok(c.back()); assert.equal(JSON.stringify([c.done, c.how, signs(c.current)]), before); assert.ok(again(c)); }
    assert.equal(c.canGoBack, false);
  }
});

// ── MISTAKES ────────────────────────────────────────────────────────────────

const until = (k, name) => { while (k.moveName !== name) k.advance(1.001); return k; };

test('two loops together never slip off by accident; a plain stitch in lace does', () => {
  const two = until(piece(2, 2), 'pull');
  assert.equal(two.canSlip, false);
  assert.deepEqual(two.slip(1.2), []);
  assert.equal(two.slipping, 0);
  const plain = until(piece(2, 1), 'pull');
  assert.ok(plain.canSlip);
  assert.equal(plain.slip(1.2)[0]?.kind, 'gap');
});

test('a dropped stitch only runs down through plain stitches, and is picked up again', () => {
  for (const [rowsDone, done] of [[3, 0], [3, 2], [3, 3], [3, 4], [3, 5], [5, 1], [5, 2], [5, 3], [5, 6]]) {
    const k = until(piece(rowsDone, done), 'pull'), before = JSON.stringify(piece(rowsDone, done).finished.map(signs)), loops = [1, 2].map((q) => k.finished[k.row - q]?.[q % 2 ? 7 - done : done]);
    const [{ runs }] = k.slip(1.2), stop = loops.findIndex((s) => !s || s.how);
    assert.equal(runs, stop < 0 ? 2 : stop, `row ${k.row}, stitch ${done}: ${signs(loops)}`);
    assert.ok(k.ladder && again(k), 'saved while it lies there');
    assert.equal(k.canSkip, false, 'the next row may need this loop for a decrease');
    assert.deepEqual(k.skip(), []);
    for (let i = 0; i < 9 && k.ladder; i++) { k.advance(1.001); assert.ok(again(k)); }
    assert.equal(k.ladder, null);
    assert.equal(JSON.stringify(k.finished.map(signs)), before, 'as it was');
    wholeRow(k);
    assert.equal(k.current.length, 8);
  }
});

test('before two loops are knitted together, both are put right', () => {
  const odd = (...kinds) => { const k = piece(2, 2); kinds.forEach((kind, i) => { if (kind) k.finished.at(-1)[5 - i].kind = kind; }); return k; };
  const kinds = (k) => k.finished.at(-1).map((s) => s.kind ?? '').join();
  for (const [a, b, order] of [['turned', null, [0]], [null, 'turned', [1]], ['double', 'turned', [0, 1]], [null, 'double', [1]]]) {
    const k = odd(a, b);
    assert.ok(again(k));
    for (const which of order) { assert.equal(k.odd, which); assert.equal(k.fixNext(), [a, b][which]); }
    assert.deepEqual([k.odd, k.fixNext(), kinds(k)], [-1, null, ',,,,,,,']);
    const by = odd(a, b); // the hands went on without looking
    by.advance(0.3);
    assert.deepEqual([by.odd, by.progress, kinds(by)], [-1, 0.3, ',,,,,,,']);
  }
  const later = piece(2, 1); // a plain stitch is knitted as it is, and nobody touches the loops after it
  later.finished.at(-1)[6].kind = 'turned'; later.finished.at(-1)[5].kind = 'turned';
  later.advance(0.5);
  assert.equal(kinds(later), ',,,,,turned,turned,');
});

test('a decrease can be wrapped the wrong way or twice, like any stitch', () => {
  const k = until(piece(2, 2), 'wrap');
  k.wrong = true;
  k.advance(1.001);
  k.advance(1.001); k.advance(1.001);
  assert.deepEqual([k.current[2].kind, k.current[2].how], ['turned', 'two']);
  assert.deepEqual(again(k).save(), k.save());
  assert.ok(k.back());
  assert.deepEqual([k.done, k.how, k.moveName], [2, 'two', 'in']);
});

// ── THE THUMB ───────────────────────────────────────────────────────────────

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
const names = (events) => events.filter((e) => e.type !== 'stitch').map((e) => e.move ?? e.kind);

test('only the needle going into two loops has a way of its own', () => {
  assert.deepEqual(['in', 'wrap', 'pull', 'off', 'tug'].map((m) => routeOf(m, false, 'two')), ['inTwo', 'wrap', 'pull', 'off', 'tug']);
  assert.equal(routeOf('yo', false, 'yo'), 'yo');
  assert.deepEqual([routeNow(piece(2, 2)), routeNow(piece(2, 3)), routeNow(piece(2, 1))], ['inTwo', 'yo', 'in']);
});

test('drawing the line once finishes a yarn over, and the needle going into two loops', () => {
  for (const [route, next] of [['inTwo', 'wrap'], ['yo', 'in'], ['yo', 'inTwo'], ['off', 'yo'], ['off', 'inTwo']]) {
    const draw = (how) => line(route, how).reduce((p, [x, y]) => Math.max(0, p + traceStep(route, p, x, y, next)), 0);
    for (const how of SLOPPY) assert.ok(draw(how) > 0.93, `${route} ${JSON.stringify(how)}: ${draw(how).toFixed(2)}`);
    assert.ok(draw({ scale: 0.4 }) < 1, route);
  }
});

test('sloppy lines are never mistakes, in every stitch of a row with holes', () => {
  for (let done = 0; done < 8; done++) {
    const { moves } = piece(2, done);
    moves.forEach((move, i) => {
      for (const how of SLOPPY) {
        const k = piece(2, done);
        while (k.move < i) k.advance(1.001);
        assert.deepEqual(names(touch(k, ...line(routeNow(k), how))), [move], `stitch ${done}, ${move} ${JSON.stringify(how)}`);
      }
    });
  }
});

test('plain straight strokes are enough', () => {
  const strokes = { inTwo: [[-2.6, -1.5]], yo: [[-1.4, 0.4], [0.2, 2.2], [1.7, 0.2], [0.2, -2]] }; // stitch widths, y down
  for (const [route, list] of Object.entries(strokes)) for (const tilt of [-0.2, 0, 0.2]) {
    const k = piece(2, route === 'yo' ? 3 : 2);
    assert.equal(touch(k, ...list.map(([x, y]) => turned(x, y, tilt)))[0]?.move, route === 'yo' ? 'yo' : 'in', `${route}, ${tilt}`);
  }
  for (const size of [0.6, 0.8, 1.2]) for (const from of [-0.3, 0, 0.3]) { // a plain circle, small or big: left, down, right and up
    const circle = Array.from({ length: 24 }, (_, i) => { const a = -Math.PI / 2 - from - (i / 24) * 2 * Math.PI, b = a - (2 * Math.PI) / 24; return [size * (Math.cos(b) - Math.cos(a)), size * (Math.sin(b) - Math.sin(a))]; });
    assert.equal(touch(piece(2, 3), ...circle)[0]?.move, 'yo', `a circle of ${size}, from ${from}`);
  }
});

test('one straight stroke never takes the yarn all the way round', () => {
  for (let angle = 0; angle < 2 * Math.PI; angle += 0.1) for (const move of ['yo', 'wrap']) {
    const k = piece(2, move === 'yo' ? 3 : 1);
    while (k.moveName !== move) k.advance(1.001);
    assert.deepEqual(touch(k, [6 * Math.cos(angle), 6 * Math.sin(angle)]).filter((e) => e.type === 'move'), [], `${move}, ${angle.toFixed(1)}`);
  }
});

test('in lace too, going on is never mistaken for pulling the yarn', () => {
  const seen = new Set();
  for (const done of [1, 2, 3, 5]) { // a stitch is finished; what comes next is: a plain one, a decrease, a yarn over
    const k = piece(2, done);
    if (!k.checking) continue; // after a yarn over there is nothing to pull
    const route = routeNow(k);
    seen.add(route);
    for (const how of SLOPPY) for (const far of route === 'yo' ? [3, 6, 12, 20] : [6, 12, 60]) { // a yarn over ends where it began
      const [x, y] = line(route, how).slice(0, far).reduce(([a, b], [c, d]) => [a + c, b + d], [0, 0]);
      assert.ok(!isTug(x, y, k), `${route}, ${JSON.stringify(how)}, ${far}`);
    }
    for (const tilt of [-0.35, 0, 0.35]) assert.ok(isTug(...turned(...tugWay(k.front), tilt), k), `before ${route}: pulling, ${tilt}`);
  }
  assert.deepEqual([...seen].sort(), ['in', 'inTwo', 'yo']);
});

// ── THE CHART AND THE WORDS ─────────────────────────────────────────────────

test('the chart shows the signs, and the game says what comes next', () => {
  const k = piece(2, 3), row = chartRow(k, 3);
  assert.deepEqual(row.map(({ how, state }) => `${SIGN[how] ?? '|'}${state[0]}`), ['|m', '|m', '/m', 'on', '/t', 'ot', '|t', '|t'], 'from right to left: made, now, to do');
  assert.ok(row.every(({ wrong, purl }) => !wrong && !purl));
  assert.deepEqual([k.chartAt(3), k.free, k.choosing, k.misread, k.misreads(3)], [true, false, false, false, []]);
  const svg = drawChart(k, 18, 5), signs = (part) => svg.split(part).length - 1;
  assert.ok(!/NaN|undefined/.test(svg));
  assert.equal(signs('a4.86 4.86'), 5, 'rows 1 to 5 have five circles');
  assert.ok(!/NaN|undefined/.test(chartIcon('lace')) && chartIcon('lace').includes('a1.7'));
});

test('both languages have a word for everything in lace', () => {
  for (const t of Object.values(TEXT)) {
    for (const word of [t.two, t.yo, t.fabric.lace, t.castNote.lace, t.hint.yo, ...['front', 'back'].map((s) => t.nextLace[s]), ...['two', 'yo'].map((s) => t.comes[s])]) assert.ok(word && typeof word === 'string');
    for (const text of Object.values(t.twoHint)) assert.ok(text.includes('{old ') || text.includes('{new '), text);
  }
  assert.deepEqual(Object.keys(TEXT.zh.twoHint), Object.keys(TEXT.en.twoHint));
});

// ── THE DRAWING ─────────────────────────────────────────────────────────────

const gap = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const near = (p) => Math.abs(p[0]) < 3.5 && Math.abs(p[1]) < 5; // on the screen
/** Stitch number `done` of the row that `k` is in, at `u`: what scene.draw() asks for. */
function shot(k, done, u, extra = {}) {
  const purl = k.row % 2 === 0;
  return picture({
    stitches: k.stitches, done, below: k.finished.at(-1), above: k.current.slice(0, done), purl, front: purl ? 1 : 0, corner: !!k.finished.at(-2)?.at(-1).purl,
    how: k.howOf(done), coming: k.howOf(done + 1), ...extra,
  }, u);
}
const length = (k, done) => k.movesOf(done).length;
/** Every stitch of rows 3 to 6, on 8 stitches: decreases, yarn overs, and what comes before, after, above and below them. */
const ROWS = [3, 4, 5, 6].map((r) => { const k = piece(r - 1); wholeRow(k); return k; });
const film = (k, done, steps = 40) => Array.from({ length: length(k, done) * steps + 1 }, (_, i) => [i / steps, shot(k, done, i / steps)]);

/** Smooth, out of the needles, and never in a lump: the same limits as for the other stitches in paths.test.js. */
const out = new Float32Array(STRIDE * 4000);
function rough(p, what, bad) {
  const both = [p.needles.left, p.needles.right], LONG = 8;
  for (const row of ['below', 'above']) {
    const count = thread(p[row], out, both, p.parting[row]), P = (k) => [out[k * STRIDE], out[k * STRIDE + 1], out[k * STRIDE + 2]];
    for (let k = 1; k < count; k++) {
      assert.ok(P(k).every(Number.isFinite), what);
      const step = gap(P(k), P(k - 1)), where = () => `in ${row} at ${P(k).map((v) => v.toFixed(1))}, ${what}`;
      if (step > 0.5) bad.push([step, `gap ${step.toFixed(2)} ${where()}`]);
      if (k >= LONG && out[k * STRIDE + 4] > 0.99 && out[(k - LONG) * STRIDE + 4] > 0.99) {
        let long = 0;
        for (let j = k - LONG; j < k; j++) long += gap(P(j), P(j + 1));
        const open = gap(P(k), P(k - LONG)) / long;
        if (open < 0.42) bad.push([1 - open, `folded to ${open.toFixed(2)} ${where()}`]);
      }
      for (const needle of both) {
        const v = [0, 1, 2].map((c) => needle.tip[c] - P(k)[c]), s = v[0] * needle.dir[0] + v[1] * needle.dir[1] + v[2] * needle.dir[2];
        const inside = s < 0 ? 0 : needleRadius(s) - Math.hypot(...[0, 1, 2].map((c) => v[c] - needle.dir[c] * s));
        if (inside > 0.1) bad.push([inside, `${inside.toFixed(2)} inside a needle ${where()}`]);
      }
    }
  }
}
const inLace = (name, f) => test(name, () => { setFabric('lace'); try { f(); } finally { setFabric('garter'); } });

for (const k of ROWS) inLace(`row ${k.row} (${signs(k.current)}): nothing jumps, not even from one stitch to the next`, () => {
  let last = null;
  for (let done = 0; done < 8; done++) for (const [u, p] of film(k, done)) {
    if (last) for (const row of ['below', 'above']) {
      const [a, b] = [last[row], p[row]];
      if (a.length !== b.length) continue; // the stitch became one of the finished ones: checked below
      const worst = a.reduce((w, q, i) => { const d = near(q) ? gap(q, b[i]) * (row === 'above' && i >= a.length - 2 ? 0.5 : 1) : 0; return d > w[0] ? [d, i] : w; }, [0]);
      assert.ok(worst[0] < 0.4, `stitch ${done} ${k.howOf(done) ?? ''}, ${u}: ${row} key ${worst[1]} of ${a.length} moved ${worst[0].toFixed(2)}`);
    }
    last = p;
  }
});

for (const k of ROWS) inLace(`row ${k.row} (${signs(k.current)}): the yarn is smooth, stays out of the needles and never bunches up`, () => {
  const bad = [];
  for (let done = 0; done < 8; done++) for (const [u, p] of film(k, done)) rough(p, `stitch ${done} ${k.howOf(done) ?? ''}, ${u}`, bad);
  bad.sort((a, b) => b[0] - a[0]);
  assert.equal(bad.length, 0, `${bad.length} rough spots, worst: ${bad[0]?.[1]}`);
});

/** The yarn as it is drawn: x, y, z and how full its colour is. */
const drawn = (p) => ['below', 'above'].flatMap((row) => {
  const count = thread(p[row], out, [p.needles.left, p.needles.right], p.parting[row]);
  return Array.from({ length: count }, (_, k) => [out[k * STRIDE], out[k * STRIDE + 1], out[k * STRIDE + 2], out[k * STRIDE + 4]]).filter(near);
});

inLace('each stitch begins exactly where the last one ended', () => {
  for (const k of ROWS) for (let done = 0; done < 7; done++) {
    const loose = k.current.map((s, i) => (i === done && s.how !== 'yo' ? { ...s, size: LOOSE } : s));
    const a = shot(k, done, length(k, done)), b = shot(k, done + 1, 0, { above: loose.slice(0, done + 1) }), lines = [drawn(a), drawn(b)], what = `row ${k.row}, after stitch ${done} ${k.howOf(done) ?? ''}`;
    for (const [x, y] of [lines, [lines[1], lines[0]]]) for (const p of x) {
      const [d, q] = y.reduce((best, v) => { const e = gap(p, v); return e < best[0] ? [e, v] : best; }, [9]);
      assert.ok(d < 0.12, `${what}: ${d.toFixed(3)} away at ${p.slice(0, 3).map((v) => v.toFixed(2))}`);
      assert.ok(Math.abs(p[3] - q[3]) < 0.4, `${what}: colour ${p[3].toFixed(2)} became ${q[3].toFixed(2)} at ${p.slice(0, 3).map((v) => v.toFixed(2))}`);
    }
    for (const side of ['left', 'right']) assert.ok(gap(a.needles[side].tip, b.needles[side].tip) < 1e-6, `${what}: ${side} needle`);
  }
});

/** Row 3 or 4 of a piece, with something special about some loops: { number in the row below: what }. */
const with_ = (k, odd) => k.finished.at(-1).map((s, i) => ({ ...s, ...odd[i] }));
const [LACE_ROW, PURL_ROW] = ROWS, FIRST_TWO = 2; // `||/o/o||`: the decrease is stitch 2, into loops 5 and 4 of the row below

const ODD = Object.fromEntries([['first', 5], ['second', 4]].flatMap(([which, i]) => [
  [`turning the ${which} loop of a decrease round`, [2, (t) => shot(LACE_ROW, FIRST_TWO, 0, { below: with_(LACE_ROW, { [i]: { kind: 'turned', flip: t / 2 } }) })]],
  [`letting the extra round of the ${which} loop go`, [2, (t) => shot(LACE_ROW, FIRST_TWO, 0, { below: with_(LACE_ROW, { [i]: { kind: 'double', extra: 1 - t / 2 } }) })]],
]));
Object.assign(ODD, {
  'wrapped the wrong way': [4, (t) => shot(LACE_ROW, FIRST_TWO, t, { wrong: true })],
  'wrapped twice': [3, (t) => shot(LACE_ROW, FIRST_TWO, 1 + t, { extra: 1 })],
  'a plain stitch beside a hole slips off': [1, (t) => shot(PURL_ROW, 1, 2, { slip: t })],
  'a yarn over slips off': [3, (t) => shot(PURL_ROW, 2, Math.max(0, 2 - t), { slip: Math.min(1, 3 - t), below: with_(PURL_ROW, { 5: { fall: Math.max(0, t - 2) } }) })],
  'a yarn over goes back on the needle': [1, (t) => shot(PURL_ROW, 2, 0, { below: with_(PURL_ROW, { 5: { kind: 'off', on: t } }) })],
  'binding off above holes': [4, (t) => picture({ stitches: 8, done: 4, below: LACE_ROW.current, above: LACE_ROW.current.slice(0, 4).map(() => ({ size: 1 })), bound: 3 }, t)],
  'binding off a yarn over': [4, (t) => picture({ stitches: 8, done: 2, below: LACE_ROW.current, above: [{ size: 1 }, { size: 1 }], bound: 1 }, t)],
});
for (const [name, [length, film]] of Object.entries(ODD)) inLace(`${name}: nothing jumps or tears`, () => {
  const COUNT = length * 40, bad = [];
  let last = null;
  for (let i = 0; i <= COUNT; i++) {
    const p = film((i / COUNT) * length), t = ((i / COUNT) * length).toFixed(3);
    if (last) for (const row of ['below', 'above']) if (last[row].length === p[row].length) last[row].forEach((q, k) => {
      const d = near(q) ? gap(q, p[row][k]) * (row === 'above' && k >= p[row].length - 2 ? 0.5 : 1) : 0;
      if (d > 0.4) bad.push([d, `${row} key ${k} of ${p[row].length} moved ${d.toFixed(2)}, ${t}`]);
    });
    last = p;
    rough(p, t, bad);
  }
  bad.sort((a, b) => b[0] - a[0]);
  assert.equal(bad.length, 0, `${bad.length} rough spots, worst: ${bad[0]?.[1]}`);
});

inLace('turning the work: a row with holes becomes the row on the left needle', () => {
  for (const k of ROWS) {
    const row = k.current, corner = !!k.finished.at(-1).at(-1).purl;
    const before = picture({ stitches: 8, done: 8, below: k.finished.at(-1), above: row }, 0, { neutral: 1, angle: Math.PI });
    const after = picture({ stitches: 8, done: 0, below: row, above: [], corner }, 0, { neutral: 1, angle: 0 });
    for (let i = 2; i < 8 * KEYS + 2; i++) {
      const [x, y, z] = before.above[i + 1];
      assert.ok(gap([1 - x, y, -z], after.below[i]) < 0.05, `row ${k.row}, stitch ${Math.floor((i - 2) / KEYS)} ${row[Math.floor((i - 2) / KEYS)].how ?? ''}, key ${(i - 2) % KEYS}: ${gap([1 - x, y, -z], after.below[i]).toFixed(3)}`);
    }
  }
});

inLace('the holes really are open, and nowhere else in the piece is there one', () => {
  // Rows 1 to 6 as they hang together, seen from the front: the widest circle that fits between the yarns.
  const k = piece(7), lines = [], up = (q) => q * ROW;
  for (let q = 1; q <= 6; q++) {
    const row = interlock(k.finished[q], k.finished[q + 1]), side = q % 2 ? 1 : -1;
    const count = thread(finishedRow(row, !!k.finished[q - 1].at(-1).purl, side), out);
    for (let i = 0; i < count; i++) lines.push([out[i * STRIDE], out[i * STRIDE + 1] + up(q)]);
  }
  const room = (x, y) => Math.min(...lines.map((p) => Math.hypot(p[0] - x, p[1] - y))) - YARN;
  const widest = (x, q) => { let best = -1; for (let dx = -0.4; dx <= 0.4; dx += 0.05) for (let dy = -0.3; dy <= 0.9; dy += 0.05) best = Math.max(best, room(x + dx, up(q) + dy)); return best; };
  for (const q of [3, 5]) k.finished[q].forEach((s, i) => {
    const wide = widest(3.5 - i, q);
    if (s.how === 'yo') assert.ok(wide > 0.12, `row ${q}, stitch ${i}: a hole of only ${wide.toFixed(2)}`);
    else if (!s.how) assert.ok(wide < 0.1, `row ${q}, stitch ${i}: a hole of ${wide.toFixed(2)} where none should be`);
  });
});
