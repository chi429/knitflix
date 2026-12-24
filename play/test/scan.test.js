// Reading a chart from a picture. The pictures are drawn by paper-chart.js.
import test from 'node:test';
import assert from 'node:assert/strict';
import { findGrid, readCells, countSquares, between, meanings } from '../src/scan.js';
import { read } from './scan-help.js';
import { photo, turned, DIAMOND, DOTS, LACE, HEART } from '../tools/paper-chart.js';

const CHARTS = [DIAMOND, DOTS, LACE, HEART], small = { width: 640, height: 640 }; // a smaller picture is drawn faster
test('a clean picture of each kind of chart', () => {
  for (const rows of CHARTS) assert.deepEqual(read(photo(rows, small), rows).text, rows);
});

test('a big chart with small squares', () => {
  const rows = Array.from({ length: 50 }, (_, r) => Array.from({ length: 38 }, (_, c) => ((r * 7 + c * 5) % 11 < 3 ? '-' : '|')).join(''));
  assert.deepEqual(read(photo(rows, { width: 1000, height: 1300, line: 0.07 }), rows).text, rows);
});

test('nothing to be found: no chart', () => {
  const plain = photo([' '], { lineInk: 0.96 });
  assert.equal(findGrid(plain), null);
  assert.equal(findGrid(photo([' '], { lineInk: 0.96, grain: 0.2 })), null);
});

test('corners that you put there yourself are counted', () => {
  const corners = turned(5), picture = photo(DIAMOND, { corners });
  assert.deepEqual(countSquares(picture, corners), { columns: 9, rows: 10 });
  const { cells, groups } = readCells(picture, { H: between(corners, 9, 10), columns: 9, rows: 10 });
  assert.deepEqual(cells.map((row) => row.map(({ group }) => groups[group].shape).join('')), DIAMOND);
});

test('what the signs mean depends on the other signs', () => {
  const of = (...shapes) => meanings(shapes.map(([shape, fill = 0]) => ({ shape, fill }))).map((g) => g.means).join('');
  assert.equal(of(['|'], ['-']), 'kp');
  assert.equal(of([''], ['-']), 'kp');
  assert.equal(of([''], ['.']), 'kp');
  assert.equal(of(['|'], ['']), 'kp', 'only knit stitches have a sign');
  assert.equal(of([''], ['', 0.8]), 'kp', 'two colours');
  assert.equal(of([''], ['/'], ['o'], ['', 0.4]), 'k/o?', 'a grey square in lace: no stitch there');
  assert.equal(of(['|'], ['\\'], ['x'], ['?0']), 'k/??', 'one decrease for both ways to lean');
});
