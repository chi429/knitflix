// For both tests of scan.js
import assert from 'node:assert/strict';
import { findGrid, readCells } from '../src/scan.js';

/** What it read, in the signs of the picture. */
export function read(picture, rows) {
  const grid = findGrid(picture);
  assert.ok(grid, 'found');
  assert.deepEqual([grid.columns, grid.rows], [rows[0].length, rows.length], 'so many squares');
  const { groups, cells } = readCells(picture, grid);
  return { groups, text: cells.map((row) => row.map(({ group }) => { const { shape, fill } = groups[group]; return shape === '' ? (fill > 0.4 ? '#' : ' ') : shape; }).join('')) };
}
