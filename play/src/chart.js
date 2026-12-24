// The chart: a drawing of the fabric as it looks from the front, one square for each stitch.
//   | a knit stitch    — a purl stitch    / two loops knitted together    ○ a yarn over    the same signs as in the app
// It is read from the bottom up. Rows that are knitted from the front go from right to left, the others from left to
// right, and there every stitch is made the other way round. No drawing on the page in here, only the text of an SVG.
import { FABRICS } from './stitches.js';

export const fromBack = (r) => r % 2 === 0;
/** The row to read now, or next. */
export const rowToRead = (work) => (work.phase === 'cast' ? 1 : work.waiting ? work.row + 1 : work.row);

/** Row `r` of the piece, in whichever fabric it is, from right to left: { purl, how: the sign, state: 'made' | 'now' | 'todo', wrong: something else was made }. */
export function chartRow(work, r) {
  const { stitches } = work, [fabric, own] = work.rowIn(r), { at, how } = FABRICS[fabric], made = work.rowOf(r)?.length ?? 0, wrong = new Set(work.misreads(r));
  return Array.from({ length: stitches }, (_, c) => {
    const i = fromBack(r) ? stitches - 1 - c : c; // in the order of knitting
    return { purl: at(own, c, stitches), how: how?.(own, c, stitches), state: i < made ? 'made' : i === made && r === work.row && work.phase === 'knit' ? 'now' : 'todo', wrong: wrong.has(i) };
  });
}

/** Which rows are shown when there is room for `many`: one or two that are done, the one to read, and what comes next. Room for one: only the one to read. */
export const shownRows = (now, many) => { const low = Math.max(1, now - (many > 3 ? 2 : many > 1 ? 1 : 0)); return Array.from({ length: many }, (_, i) => low + i); };

const NUMBERS = 22; // room for the row numbers on both sides
/** The size of one square, so that the whole row fits. */
export const cellSize = (stitches, width, most = 18) => Math.min(most, Math.floor(((width - 2 * NUMBERS) / stitches) * 2) / 2);

const SMALLEST = 12; // any smaller, and the signs cannot be told apart
/** Which stitches are shown, counted from the right: all of them, or a part round the one to make now, a little larger. It moves on five at a time, so that it lies still most of the time. */
export function shownStitches(work, width) {
  const n = work.stitches, inner = width - 2 * NUMBERS, room = Math.floor(inner / 15);
  if (inner / n >= SMALLEST) return [0, n];
  const now = rowToRead(work), i = work.phase === 'knit' && !work.waiting ? Math.min(work.done, n - 1) : 0, c = fromBack(now) ? n - 1 - i : i;
  const first = Math.max(0, Math.min(n - room, 5 * Math.round((c - room / 2) / 5)));
  return [first, first + room];
}

/** `many` rows of the chart, with the row to read marked. Stitches `from` up to `to`, counted from the right. */
export function drawChart(work, cell, many, [from, to] = [0, work.stitches]) {
  const now = rowToRead(work), rows = shownRows(now, many), n = to - from, w = n * cell, h = rows.length * cell;
  const top = (r) => (rows.at(-1) - r) * cell, sign = cell * 0.27, f = (v) => +v.toFixed(2);
  const signs = {
    knit: (x, y) => `M${f(x)} ${f(y - sign)}v${f(2 * sign)}`, purl: (x, y) => `M${f(x - sign)} ${f(y)}h${f(2 * sign)}`,
    two: (x, y) => `M${f(x + 0.8 * sign)} ${f(y - sign)}L${f(x - 0.8 * sign)} ${f(y + sign)}`,
    yo: (x, y) => `M${f(x)} ${f(y - sign)}a${f(sign)} ${f(sign)} 0 1 1 -.01 0z`,
  };
  const out = [];
  for (const r of rows) {
    const y = top(r), mid = y + cell / 2, back = fromBack(r), on = r === now;
    chartRow(work, r).slice(from, to).forEach(({ purl, how, state, wrong }, c) => {
      const x = NUMBERS + w - (c + 1) * cell, cx = x + cell / 2;
      if (state === 'made') out.push(`<rect class="c-made${r % 2 ? ' odd' : ''}" x="${f(x)}" y="${f(y)}" width="${f(cell)}" height="${f(cell)}"/>`);
      out.push(`<path class="c-sign${on || state === 'made' ? '' : ' later'}" d="${signs[how ?? (purl ? 'purl' : 'knit')](cx, mid)}"/>`);
      if (wrong) out.push(`<circle class="c-wrong" cx="${f(back ? x + 2.5 : x + cell - 2.5)}" cy="${f(y + 2.5)}" r="3"/>`); // in the corner that is read first
      if (state === 'now') out.push(`<rect class="c-now" x="${f(x)}" y="${f(y)}" width="${f(cell)}" height="${f(cell)}" rx="3"/>`);
    });
    // The number stands where the row begins, with an arrow in the direction of reading.
    const at = back ? NUMBERS - 8 : NUMBERS + w + 8, edge = back ? NUMBERS - 6 : NUMBERS + w + 6, step = back ? 4 : -4;
    if (on) out.push(`<path class="c-arrow" d="M${f(edge)} ${f(mid - 3.5)}l${step} 3.5l${-step} 3.5z"/>`);
    out.push(`<text class="c-row${on ? ' on' : ''}" x="${at}" y="${f(mid)}" text-anchor="${back ? 'end' : 'start'}">${r}</text>`);
  }
  // There is more on this side
  const more = [[to < work.stitches, NUMBERS, 1], [from > 0, NUMBERS + w, -1]].filter(([on]) => on).map(([, x, way]) => `<path class="c-more" d="M${f(x)} 0${Array.from({ length: Math.round(h / 6) }, (_, i) => `L${f(x + (i % 2 ? 0 : way * 3))} ${f(((i + 0.5) * h) / Math.round(h / 6))}`).join('')}L${f(x)} ${f(h)}"/>`);
  const lines = [...Array.from({ length: n + 1 }, (_, i) => `M${f(NUMBERS + i * cell)} 0v${f(h)}`), ...Array.from({ length: rows.length + 1 }, (_, i) => `M${NUMBERS} ${f(i * cell)}h${f(w)}`)].join('');
  const marks = out.filter((s) => /c-(now|wrong)/.test(s)), rest = out.filter((s) => !marks.includes(s)); // on top of the lines
  return `<svg id="chartSvg" width="${f(w + 2 * NUMBERS)}" height="${f(h + 4)}" viewBox="0 -2 ${f(w + 2 * NUMBERS)} ${f(h + 4)}" aria-hidden="true">`
    + `<path class="c-grid" d="${lines}"/>${rest.join('')}<rect class="c-band" x="${NUMBERS}" y="${f(top(now))}" width="${f(w)}" height="${f(cell)}" rx="2"/>${marks.join('')}${more.join('')}</svg>`;
}

/** A small picture of a chart, for choosing one: 8 stitches and 8 rows, dark where a purl stitch shows, or where lace has a hole. */
export function chartIcon(fabric) {
  const { at, how, rows, own } = FABRICS[fabric], from = rows > 8 ? rows - 7 : 1, dark = [];
  if (own) return ownIcon(own);
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) {
    const x = 1 + (7 - c) * 3, y = 1 + (7 - r) * 3;
    if (at(from + r, c, 8)) dark.push(`M${x} ${y}h3v3h-3z`);
    if (how?.(from + r, c, 8) === 'yo') dark.push(`M${x + 1.5} ${y - 0.2}a1.7 1.7 0 1 1 -.01 0z`);
  }
  return `<svg class="mini" width="26" height="26" viewBox="0 0 26 26" aria-hidden="true"><path class="m-grid" d="M1 1h24v24h-24z"/><path class="m-dark" d="${dark.join('')}"/></svg>`;
}
/** The same for a chart of your own: all of it, or as much as can be seen in so small a picture. */
function ownIcon({ rows }) {
  const size = Math.min(12, Math.max(8, rows.length, rows[0].length)), cell = 24 / size, dark = [], f = (v) => +v.toFixed(2);
  const pick = (i, all) => (all > size ? Math.floor(((i + 0.5) * all) / size) : i % all);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    const sign = rows[pick(y, rows.length)][pick(x, rows[0].length)];
    if (sign === 'p') dark.push(`M${f(1 + x * cell)} ${f(1 + y * cell)}h${f(cell)}v${f(cell)}h${f(-cell)}z`);
    if (sign === 'o') dark.push(`M${f(1 + (x + 0.5) * cell)} ${f(1 + (y + 0.1) * cell)}a${f(0.4 * cell)} ${f(0.4 * cell)} 0 1 1 -.01 0z`);
  }
  return `<svg class="mini" width="26" height="26" viewBox="0 0 26 26" aria-hidden="true"><path class="m-grid" d="M1 1h24v24h-24z"/><path class="m-dark" d="${dark.join('')}"/></svg>`;
}
