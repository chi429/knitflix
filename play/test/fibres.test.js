// The 8 yarns: the same ones as in the app's Wiki, each with its own look, kept with the piece.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { Knitting, FABRICS, FIBRES, swatch } from '../src/stitches.js';
import { YARNS } from '../src/fibres.js';
import { TEXT } from '../src/text.js';
import { YARN } from '../src/paths.js';
import { fromBack } from '../src/chart.js';

const wiki = (() => {
  const window = {};
  vm.runInNewContext(fs.readFileSync(new URL('../../public/assets/js/data/fibers.js', import.meta.url), 'utf8'), { window });
  return window.FIBERS;
})();

test('the yarns are those of the Wiki, in its order and by its names', () => {
  assert.deepEqual(Object.keys(YARNS), FIBRES);
  assert.equal(wiki.length, FIBRES.length);
  wiki.forEach((w, i) => {
    assert.ok(w.nz.includes(TEXT.zh.fibre[FIBRES[i]][0]), `${w.nz} / ${TEXT.zh.fibre[FIBRES[i]][0]}`);
    assert.ok(w.ne.includes(TEXT.en.fibre[FIBRES[i]][0]), w.ne);
  });
});

test('every yarn has a name and one short line, in both languages', () => {
  for (const [lang, most] of [['zh', 18], ['en', 40]]) {
    assert.deepEqual(Object.keys(TEXT[lang].fibre), FIBRES);
    for (const [name, line] of Object.values(TEXT[lang].fibre)) assert.ok(name.length <= 8 && line.length > 5 && line.length <= most, `${line} (${line.length})`);
  }
});

test('no two yarns look alike, and none is too thick for the way it lies round the needles', () => {
  const looks = FIBRES.map((f) => YARNS[f]);
  assert.equal(new Set(looks.map((y) => JSON.stringify([y.plies, y.twist, y.rough, y.hair, y.halo]))).size, FIBRES.length);
  for (const [name, y] of Object.entries(YARNS)) {
    const thick = y.offset + y.radius;
    assert.ok(thick > 0.09 && thick < YARN + 0.015, `${name}: ${thick}`);
    assert.equal(y.plyTint.length, y.plies, name);
  }
});

test('a piece keeps its yarn when it is saved', () => {
  for (const fibre of FIBRES) {
    const k = new Knitting({ stitches: 8, fibre }), again = Knitting.load(JSON.parse(JSON.stringify(k.save())));
    assert.equal((again ?? k).fibre, fibre);
    while (!k.waiting) { k.advance(1.001); if (k.checking) k.pull(0.6); if (k.done === k.stitches) k.finishRow(); }
    assert.equal(Knitting.load(JSON.parse(JSON.stringify(k.save()))).fibre, fibre);
  }
});

test('pieces from before there were yarns are merino, and an unknown yarn is refused', () => {
  const row = Array(8).fill(1), old = { v: 1, stitches: 8, phase: 'knit', row: 1, done: 0, move: 0, finished: [row], current: [] };
  assert.equal(Knitting.load(old).fibre, 'merino');
  assert.ok(!('fibre' in Knitting.load(old).save()));
  for (const fibre of ['wire', 'constructor', null, 3]) assert.equal(Knitting.load({ ...old, fibre }), null);
});

test('the sample is a real finished piece, right in every stitch and seen from the front', () => {
  for (const fabric of Object.keys(FABRICS)) for (const fibre of ['merino', 'angora']) {
    const k = swatch(fabric, fibre), again = Knitting.load(JSON.parse(JSON.stringify(k.save())));
    assert.ok(again, fabric);
    assert.deepEqual([again.phase, again.fabric, again.fibre, again.finished.length], ['done', fabric, fibre, k.finished.length]);
    assert.ok(!fromBack(k.row), `${fabric} ends with a row from the back, so the picture would turn over`);
    if (FABRICS[fabric].chart) k.finished.forEach((_, r) => assert.deepEqual(k.misreads(r), [], `${fabric} row ${r}`));
  }
});
