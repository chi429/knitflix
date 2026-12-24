// Reading a chart from a photo with something wrong. In a file of its own, because it takes long: the files are tested side by side.
import test from 'node:test';
import assert from 'node:assert/strict';
import { read } from './scan-help.js';
import { photo, turned, DIAMOND, DOTS, LACE, HEART } from '../tools/paper-chart.js';

const CHARTS = [DIAMOND, DOTS, LACE, HEART];
const askew = [[120, 160], [770, 90], [820, 800], [70, 760]];
const WAYS = {
  turned: { corners: turned(5) }, 'turned the other way': { corners: turned(-7) }, 'seen from the side': { corners: askew }, 'dark on one side': { shade: 0.5 }, grainy: { grain: 0.09 }, 'with words round it': { words: true },
  'with a thick line every five': { bold: 5 }, 'with pale lines': { lineInk: 0.78 }, 'with black lines': { lineInk: 0.1 }, 'on a page that is not flat': { curl: 26 },
};
Object.entries(WAYS).forEach(([name, how], i) => test(`a chart ${name}`, () => {
  for (const rows of [CHARTS[i % 4], CHARTS[(i + 1) % 4]]) assert.deepEqual(read(photo(rows, how), rows).text, rows);
}));
test('and everything at once', () => {
  for (const rows of CHARTS) assert.deepEqual(read(photo(rows, { corners: askew, shade: 0.4, grain: 0.06, words: true, bold: 5 }), rows).text, rows);
});
