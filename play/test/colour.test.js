// The colours of the yarn: whatever you choose, the two can be told apart by how light they are, and from the needles too.
import test from 'node:test';
import assert from 'node:assert/strict';
import { outfit, oklch, hex, isHex, areColours, apart, HOUSE, BASKET, RANGE, GAP, WOODS } from '../src/colour.js';
import { Knitting } from '../src/stitches.js';
import { TEXT } from '../src/text.js';

const LOOKS = ['day', 'night'], light = (colour) => oklch(colour).l;
// Colours all over the place: every hue, from black to white
const ANY = ['#000000', '#ffffff', '#808080', ...Array.from({ length: 60 }, (_, i) => hex({ l: 0.1 + 0.85 * ((i * 7) % 11) / 10, c: 0.04 + 0.05 * (i % 5), h: i * 6 }))];

test('without a choice the yarn has the colours of the app', () => {
  for (const look of LOOKS) assert.deepEqual([outfit(null, look).yarns, outfit({ main: HOUSE[0], second: null }, look).yarns], [HOUSE, HOUSE]);
});
test('any one colour gets a second one that is clearly lighter or darker', () => {
  for (const look of LOOKS) for (const main of [...BASKET, ...ANY]) {
    const { yarns } = outfit({ main, second: null }, look), [a, b] = yarns.map(light);
    assert.ok(Math.abs(a - b) >= GAP - 0.01, `${main} ${look}: ${a.toFixed(2)} ${b.toFixed(2)}`);
    for (const l of [a, b]) assert.ok(l >= RANGE[0] - 0.01 && l <= RANGE[1] + 0.01, `${main} ${look}: ${l.toFixed(2)}`);
  }
});
test('any two colours are moved apart as far as needed, also two that are the same', () => {
  for (const look of LOOKS) for (const main of ANY) for (const second of [...ANY, main]) {
    const [a, b] = outfit({ main, second }, look).yarns.map(light);
    assert.ok(Math.abs(a - b) >= GAP - 0.01, `${main} ${second} ${look}: ${a.toFixed(2)} ${b.toFixed(2)}`);
  }
});
test('two colours that are fine together stay as they are, and nothing is said about it', () => {
  const { yarns, note } = outfit({ main: '#2f7d62', second: '#e8bf4a' }, 'day');
  assert.deepEqual([yarns, note], [['#2f7d62', '#e8bf4a'], null]);
  assert.equal(outfit({ main: '#3f9fa8', second: '#5b93d6' }, 'day').note, 'apart');
  assert.equal(outfit({ main: '#000000', second: null }, 'day').note, 'lighter');
  assert.equal(outfit({ main: '#ffffff', second: null }, 'day').note, 'darker');
});
test('the yarn is the same by day and by night', () => {
  for (const main of BASKET) assert.deepEqual(outfit({ main, second: null }, 'day').yarns, outfit({ main, second: null }, 'night').yarns);
});
test('the needles and the crochet hook never have the colour of the yarn', () => {
  for (const look of LOOKS) for (const main of [...BASKET, ...ANY]) {
    const { yarns, wood, hook } = outfit({ main, second: null }, look);
    for (const yarn of yarns) for (const tool of [WOODS[wood], hook]) assert.ok(apart(tool, yarn) > (BASKET.includes(main) ? 0.1 : 0.085), `${main} ${look}: ${tool} on ${yarn}`);
  }
});
test('every colour in the basket has a name', () => {
  for (const { colour } of Object.values(TEXT)) assert.equal(colour.names.length, BASKET.length);
});
test('a piece keeps its colours, and nonsense is not loaded', () => {
  const colours = { main: '#3f9fa8', second: '#e8bf4a' }, k = new Knitting({ stitches: 8, colours });
  k.advance(1.001);
  assert.deepEqual(Knitting.load(k.save()).colours, colours);
  assert.equal(Knitting.load({ ...k.save(), colours: { main: 'red' } }), null);
  const { colours: gone, ...before } = k.save(); // from before there was a choice
  assert.equal(Knitting.load(before)?.colours ?? null, null);
  assert.ok(gone && isHex('#ABCDEF') && !isHex('#abc') && !areColours(null) && !areColours({ main: '#abcdef', second: 3 }));
});
