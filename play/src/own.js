// A chart of your own: read from a picture (scan.js), put right by you (importer.js), and knitted like the game's own ones.
// Only rules in here, no drawing. A chart is { id, name, rows }: `rows` as you see them on paper, the top one first, each one from left to right.
//
//   k  knit   p  purl   /  two loops together   o  a yarn over     all as they look from the front
//
// The game can make a hole only where a yarn over comes right after a decrease, in a row from the front (see stitches.js).
// On paper it is often the other way round, first the yarn over: then the two change places, and the hole moves by one stitch.
// Anything else that is on paper becomes a knit stitch. Both are counted, so that you can be told.

export const SIGNS = 'kp/o', WIDEST = 40, TALLEST = 200;
const LACE = /[/o]/;

/** What the game can knit of these rows, how many signs it had to change into a knit stitch, and how many holes had to move. */
export function knittable(rows) {
  let changed = 0, moved = 0;
  const tidy = rows.map((row, i) => {
    const front = (rows.length - i) % 2 === 1; // row 1 is the lowest one
    const line = [...row].map((s) => { if (SIGNS.includes(s)) return s; changed++; return 'k'; }).reverse(); // in the order of knitting, from the front
    for (let c = 0; c < line.length; c++) {
      if (!LACE.test(line[c])) continue;
      const pair = front && line[c] + line[c + 1];
      if (pair === '/o') { c++; continue; }
      if (pair === 'o/') { line[c] = '/'; line[c + 1] = 'o'; c++; moved++; continue; }
      line[c] = 'k';
      changed++;
    }
    return line.reverse().join('');
  });
  // Lace begins again with a row from the front, so it needs an even number of rows.
  if (tidy.some((row) => LACE.test(row)) && tidy.length % 2) tidy.unshift('k'.repeat(tidy[0].length));
  return { rows: tidy, changed, moved };
}
/** Only the rows from the front were drawn, as in many lace charts: put a row in between that is purled back, and looks like knitting. */
export const withBackRows = (rows) => rows.flatMap((row) => ['k'.repeat(row.length), row]);

const hash = (text) => { let h = 5381; for (const ch of text) h = ((h * 33) ^ ch.charCodeAt(0)) >>> 0; return h.toString(36); };
/** Made of rows that the game can knit. The same rows always give the same id. */
export const chartOf = (name, rows) => ({ id: `my-${hash(rows.join('|'))}`, name, rows });

export const isLace = ({ rows }) => rows.some((row) => LACE.test(row));
/** Can this be a chart? For what was saved. */
export function isChart(data) {
  const { id, name, rows } = data ?? {};
  return typeof name === 'string' && name.length <= 40 && Array.isArray(rows) && rows.length > 0 && rows.length <= TALLEST + 1
    && rows.every((row) => typeof row === 'string' && row.length === rows[0].length && /^[kp/o]+$/.test(row))
    && widths(data, 1).length > 0 && id === chartOf(name, rows).id && knittable(rows).rows.join() === rows.join();
}

const edges = ({ rows }) => (rows.some((row) => LACE.test(row[0] + row.at(-1))) ? 2 : 0); // a hole needs a stitch beside it, so then there is one more at both ends
/** How often does it fit side by side in so many stitches? */
export const timesIn = (chart, stitches) => Math.floor((stitches - edges(chart)) / chart.rows[0].length);
/** How wide can a piece be? In whole charts: [{ times, stitches }]. The narrowest that still looks like something, up to the widest. */
export function widths(chart, least = 6) {
  const out = [], width = chart.rows[0].length;
  for (let times = 1; times * width + edges(chart) <= WIDEST; times++) if (times * width + edges(chart) >= least) out.push({ times, stitches: times * width + edges(chart) });
  return out;
}

/** The same kind of thing as in FABRICS. As many whole charts as there is room for, in the middle, with knit stitches beside them. */
export function fabricOf(chart) {
  const { rows } = chart, wide = rows[0].length, tall = rows.length, lace = isLace(chart);
  const sign = (r, c, stitches) => {
    const times = timesIn(chart, stitches), first = Math.floor((stitches - times * wide) / 2), x = c - first;
    return x < 0 || x >= times * wide ? 'k' : rows[tall - 1 - ((((r - 1) % tall) + tall) % tall)][wide - 1 - (x % wide)];
  };
  let same = 0; // stitches that look like the one below them: columns of those stand taller than ridges do
  for (let y = 0; y < tall; y++) for (let x = 0; x < wide; x++) if ((rows[y][x] === 'p') === (rows[(y + 1) % tall][x] === 'p')) same++;
  return {
    own: chart, rows: tall, chart: true, led: lace, high: 0.58 + 0.12 * (same / (wide * tall)),
    ends: (r) => r % tall === 0,
    at: (r, c, stitches) => sign(r, c, stitches) === 'p',
    ...(lace && { how: (r, c, stitches) => { const s = sign(r, c, stitches); return s === '/' ? 'two' : s === 'o' ? 'yo' : undefined; } }),
  };
}
