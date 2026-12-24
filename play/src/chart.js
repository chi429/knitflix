// The chart: a drawing of the fabric as it looks from the front, one square for each stitch.
//   | a knit stitch    — a purl stitch    the same signs as in the app
// It is read from the bottom up. Rows that are knitted from the front go from right to left, the others from left to
// right, and there every stitch is made the other way round. No drawing on the page in here, only the text of an SVG.
import { FABRICS } from './stitches.js';

export const fromBack = (r) => r % 2 === 0;
/** The row to read now, or next. */
export const rowToRead = (work) => (work.phase === 'cast' ? 1 : work.waiting ? work.row + 1 : work.row);

/** Row `r` from right to left: { purl: the sign, state: 'made' | 'now' | 'todo', wrong: something else was made }. */
export function chartRow(work, r) {
  const { stitches, fabric } = work, made = work.rowOf(r)?.length ?? 0, wrong = new Set(work.misreads(r));
  return Array.from({ length: stitches }, (_, c) => {
    const i = fromBack(r) ? stitches - 1 - c : c; // in the order of knitting
    return { purl: FABRICS[fabric].at(r, c, stitches), state: i < made ? 'made' : i === made && r === work.row && work.phase === 'knit' ? 'now' : 'todo', wrong: wrong.has(i) };
  });
}

/** Which rows are shown when there is room for `many`: one or two that are done, the one to read, and what comes next. */
export const shownRows = (now, many) => { const low = Math.max(1, now - (many > 3 ? 2 : 1)); return Array.from({ length: many }, (_, i) => low + i); };

const NUMBERS = 22; // room for the row numbers on both sides
/** The size of one square, so that the whole row fits. */
export const cellSize = (stitches, width, most = 18) => Math.min(most, Math.floor(((width - 2 * NUMBERS) / stitches) * 2) / 2);

/** `many` rows of the chart, with the row to read marked. */
export function drawChart(work, cell, many) {
  const now = rowToRead(work), rows = shownRows(now, many), n = work.stitches, w = n * cell, h = rows.length * cell;
  const top = (r) => (rows.at(-1) - r) * cell, sign = cell * 0.27, f = (v) => +v.toFixed(2);
  const out = [];
  for (const r of rows) {
    const y = top(r), mid = y + cell / 2, back = fromBack(r), on = r === now;
    chartRow(work, r).forEach(({ purl, state, wrong }, c) => {
      const x = NUMBERS + w - (c + 1) * cell, cx = x + cell / 2;
      if (state === 'made') out.push(`<rect class="c-made${r % 2 ? ' odd' : ''}" x="${f(x)}" y="${f(y)}" width="${f(cell)}" height="${f(cell)}"/>`);
      out.push(`<path class="c-sign${on || state === 'made' ? '' : ' later'}" d="${purl ? `M${f(cx - sign)} ${f(mid)}h${f(2 * sign)}` : `M${f(cx)} ${f(mid - sign)}v${f(2 * sign)}`}"/>`);
      if (wrong) out.push(`<circle class="c-wrong" cx="${f(back ? x + 2.5 : x + cell - 2.5)}" cy="${f(y + 2.5)}" r="3"/>`); // in the corner that is read first
      if (state === 'now') out.push(`<rect class="c-now" x="${f(x)}" y="${f(y)}" width="${f(cell)}" height="${f(cell)}" rx="3"/>`);
    });
    // The number stands where the row begins, with an arrow in the direction of reading.
    const at = back ? NUMBERS - 8 : NUMBERS + w + 8, edge = back ? NUMBERS - 6 : NUMBERS + w + 6, step = back ? 4 : -4;
    if (on) out.push(`<path class="c-arrow" d="M${f(edge)} ${f(mid - 3.5)}l${step} 3.5l${-step} 3.5z"/>`);
    out.push(`<text class="c-row${on ? ' on' : ''}" x="${at}" y="${f(mid)}" text-anchor="${back ? 'end' : 'start'}">${r}</text>`);
  }
  const lines = [...Array.from({ length: n + 1 }, (_, i) => `M${f(NUMBERS + i * cell)} 0v${f(h)}`), ...Array.from({ length: rows.length + 1 }, (_, i) => `M${NUMBERS} ${f(i * cell)}h${f(w)}`)].join('');
  const marks = out.filter((s) => /c-(now|wrong)/.test(s)), rest = out.filter((s) => !marks.includes(s)); // on top of the lines
  return `<svg id="chartSvg" width="${f(w + 2 * NUMBERS)}" height="${f(h + 4)}" viewBox="0 -2 ${f(w + 2 * NUMBERS)} ${f(h + 4)}" aria-hidden="true">`
    + `<path class="c-grid" d="${lines}"/>${rest.join('')}<rect class="c-band" x="${NUMBERS}" y="${f(top(now))}" width="${f(w)}" height="${f(cell)}" rx="2"/>${marks.join('')}</svg>`;
}

/** A small picture of a chart, for choosing one: 8 stitches and 8 rows, dark where a purl stitch shows. */
export function chartIcon(fabric) {
  const { at, rows } = FABRICS[fabric], from = rows > 8 ? rows - 7 : 1, dark = [];
  for (let r = 0; r < 8; r++) for (let c = 0; c < 8; c++) if (at(from + r, c, 8)) dark.push(`M${1 + (7 - c) * 3} ${1 + (7 - r) * 3}h3v3h-3z`);
  return `<svg class="mini" width="26" height="26" viewBox="0 0 26 26" aria-hidden="true"><path class="m-grid" d="M1 1h24v24h-24z"/><path class="m-dark" d="${dark.join('')}"/></svg>`;
}
