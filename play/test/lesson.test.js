import test from 'node:test';
import assert from 'node:assert/strict';
import { Knitting } from '../src/stitches.js';
import { LESSON_STITCHES, PARTS, part, isNew, timeToDrop, canFinishRow } from '../src/lesson.js';
import { TEXT } from '../src/text.js';

const stitch = (k) => { const { done } = k; while (k.done === done) k.advance(1.001); };
const row = (k) => { while (k.done < k.stitches) stitch(k); k.finishRow(); };

test('the lesson goes through its parts in order, and drops one stitch in row 2', () => {
  const k = new Knitting({ stitches: LESSON_STITCHES }), parts = [part(k)];
  assert.ok(isNew(k));
  let drops = 0, practised = false;
  const see = () => { if (part(k) !== parts.at(-1)) parts.push(part(k)); };
  row(k);
  assert.ok(!isNew(k));
  for (const phase of ['knit', 'knit', 'bind']) {
    k.nextRow(phase); see();
    while (k.done < k.stitches) {
      if (timeToDrop(k, practised)) {
        drops++;
        assert.deepEqual([k.row, k.done], [2, 1]);
        k.advance(1.001); k.advance(1.001);
        assert.equal(k.slip(1)[0].kind, 'gap');
        assert.equal(k.ladder.length, 1);
        assert.ok(!canFinishRow(k, practised));
        k.advance(1.001);
        assert.ok(k.advance(1.001).some((e) => e.type === 'mended'));
        assert.equal(k.ladder, null);
        practised = true;
      }
      stitch(k);
    }
    k.finishRow(); see();
  }
  k.fasten();
  assert.equal(drops, 1);
  assert.deepEqual(parts, [1, 2, 3, 4]);
  assert.equal(parts.length, PARTS);
  assert.equal(k.phase, 'done');
  assert.ok(Knitting.load(k.save()));
});

test('the dropped stitch comes even when row 2 was knitted past its first stitches', () => {
  const k = new Knitting({ stitches: LESSON_STITCHES });
  row(k); k.nextRow('knit');
  assert.ok(!timeToDrop(k, false), 'not in row 1');
  row(k); k.nextRow('knit');
  assert.ok(!timeToDrop(k, false), 'not before the first stitch');
  stitch(k); stitch(k); stitch(k);
  assert.ok(timeToDrop(k, false));
  assert.ok(!timeToDrop(k, true));
  k.advance(0.5);
  assert.ok(!timeToDrop(k, false), 'not in the middle of a stitch');
});

test('the game offers to finish a row only after some stitches by hand', () => {
  const k = new Knitting({ stitches: LESSON_STITCHES });
  assert.ok(!canFinishRow(k, false));
  row(k); k.nextRow('knit');
  stitch(k); stitch(k);
  assert.ok(!canFinishRow(k, false));
  stitch(k);
  assert.ok(canFinishRow(k, false));
  stitch(k); stitch(k);
  assert.ok(!canFinishRow(k, false), 'the last stitch is yours');
  row(k); k.nextRow('knit');
  stitch(k); stitch(k); stitch(k);
  assert.ok(!canFinishRow(k, false), 'first the dropped stitch');
  assert.ok(canFinishRow(k, true));
});

test('both languages have the same words for the lesson', () => {
  const shape = (o) => Object.entries(o).map(([key, v]) => `${key}:${Array.isArray(v) ? v.length : typeof v}`);
  assert.deepEqual(shape(TEXT.zh.learn), shape(TEXT.en.learn));
  assert.deepEqual(Object.keys(TEXT.zh.trouble), Object.keys(TEXT.en.trouble));
});
