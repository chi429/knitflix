// The rules of the game: which stitch, which move, how tight it is.
// No drawing in here, so it can be tested on its own (npm test).
//
// A piece goes through these phases:
//   cast  knitted cast-on: make a loop as in knitting, but put it on the left needle.
//         Or with a long tail (`long`): a slip knot, then loops made on the right needle, with two fingers. See longtail.js
//   knit  row after row, turning the work in between
//   bind  one last row; each loop is passed over the next one and off the needle
//   ends  one loop left, waiting for the yarn to be cut
//   done  finished
//
// Mistakes happen while knitting a row, and every one can be put right. A stitch can have a `kind`:
//   turned  the yarn went round the needle the wrong way, so the loop sits back to front.
//           Knitted as usual in the next row, it stays twisted.
//   double  the yarn went round twice: an extra loop, and later one big loose stitch
//   gap     no stitch here: it was dropped. The yarn runs straight past, one rung of a ladder
//   off     a loop that slipped off the needle, but has not come undone
//
// Every stitch is a knit stitch or a purl stitch (`purl: true`). A purl stitch is a knit stitch seen from the
// other side, made with the yarn in front of the needles. The fabric says which one comes next. When the player
// reads it from a chart, the hands decide instead: the yarn in front makes a purl stitch, whatever the chart says.
//
// Lace has two more, `how` a stitch is made. They stand side by side, so a row never has more or fewer stitches:
//   two  the needle goes through two loops at once and makes one stitch of them: a decrease
//   yo   the yarn goes once round the needle, without a loop: a stitch more, with a hole below it
// The `two` comes first. Its second loop lies where the `yo` comes, so every column stays where it is.
//
// A piece does not have to be the same fabric all the way up: from any row on it can be another one, see change().

import { areColours } from './colour.js';
import { fabricOf, isChart, WIDEST } from './own.js';

export const MOVES = {
  cast: ['in', 'wrap', 'pull', 'place'],
  knot: ['loop', 'dip', 'draw', 'knot'], long: ['under', 'catch', 'fetch', 'snug'], // casting on with a long tail: the slip knot, and every other loop
  knit: ['in', 'wrap', 'pull', 'off'],
  bind: ['in', 'wrap', 'pull', 'off', 'over'],
};
const YARN_OVER = ['yo']; // all in one move
const HEART = ['...#...', '..###..', '.#####.', '.#####.', '#######', '#######', '###.###', '.##.##.']; // from the bottom up
const HOLES = [[0], [-1, 1], [-2, 2], [-1, 1]]; // where the holes of lace are in each row from the front, counted from the middle
/**
 * The fabrics, as a chart shows them: always seen from the front. `at(r, c, stitches)` says if a purl stitch shows
 * in row `r` (from 1, bottom up) at stitch `c` (from 0, right to left). `rows` = after how many rows it repeats.
 * `chart: true`: the player reads it from the chart. Its rows repeat after an even number, so that the odd ones are always knitted
 * from the front. `ends(r)`: after row `r` the pattern is complete, a good moment to bind off. Pieces have 4, 8, 12... stitches.
 * `how(r, c, stitches)`: 'two' or 'yo', only in rows from the front, a 'yo' always right after a 'two', and neither at an edge.
 * `led: true`: there is a chart, but the game says what comes next. A stitch forgotten in lace would change every row after it.
 */
export const FABRICS = {
  garter: { rows: 2, at: (r) => r % 2 === 0 },     // every row knitted: ridges on both sides
  stockinette: { rows: 2, at: () => false },       // a row knitted, a row purled: smooth on this side
  rib: { rows: 2, at: (r, c) => c % 4 > 1 },       // two and two
  moss: { rows: 2, chart: true, ends: (r) => r >= 8 && r % 2 === 0, at: (r, c) => (r + c) % 2 === 0 },
  doubleMoss: { rows: 4, chart: true, ends: (r) => r >= 8 && r % 2 === 0, at: (r, c) => (Math.floor((r - 1) / 2) + Math.floor(c / 2)) % 2 === 1 }, // two and two, for two rows
  blocks: { rows: 8, chart: true, ends: (r) => r >= 8 && r % 4 === 0, at: (r, c) => (Math.floor((r - 1) / 4) + Math.floor(c / 4)) % 2 === 1 },
  diamond: { rows: 8, chart: true, ends: (r) => r % 8 === 0, at: (r, c, stitches) => { // a net of lines, one purl stitch wide: out by one in every row, and back in
    const y = (r - 1) % 8, x = (c + 8 - (stitches % 8) / 2) % 8;
    return Math.abs(x - 3.5) === Math.min(y, 7 - y) + 0.5;
  } },
  heart: { rows: 10, chart: true, ends: (r) => r > 10 && r % 10 === 2, at: (r, c, stitches) => { // two plain rows, then as many hearts as there is room for
    const y = (r - 1) % 10 - 2, x = c - (stitches % 8) / 2;
    return y >= 0 && x >= 0 && x < stitches - (stitches % 8) && HEART[y][x % 8] === '#';
  } },
  lace: { rows: 8, chart: true, led: true, ends: (r) => r > 8 && r % 8 === 2, at: () => false, how: (r, c, stitches) => { // diamonds of holes, one on top of the other
    const holes = r % 2 ? HOLES[((r - 1) / 2) % 4] : [], first = (stitches % 8) / 2;
    const hole = (x) => x >= 0 && x < stitches - (stitches % 8) && holes.includes((x % 8) - 4);
    return hole(c - first) ? 'yo' : hole(c - first + 1) ? 'two' : undefined;
  } },
};
/** A chart of your own becomes a fabric like the others, under its id. `named`: it may have got another name. */
export function learn(chart, named = false) {
  FABRICS[chart.id] ??= fabricOf(chart);
  if (named) FABRICS[chart.id].own = chart;
  return chart.id;
}
const isOwn = (name) => !!FABRICS[name]?.own;
/** Is stitch number `i` of a row to be purled? Rows go back and forth: the even ones are knitted from the back, where every stitch looks the other way round. */
export function purlAt(fabric, row, i, stitches) {
  const { at } = FABRICS[fabric];
  return row % 2 ? at(row, i, stitches) : !at(row, stitches - 1 - i, stitches);
}
/** How is it made: 'two', 'yo', or one stitch in one loop? */
export const howAt = (fabric, row, i, stitches) => (row % 2 ? FABRICS[fabric].how?.(row, i, stitches) : undefined);
/**
 * A piece can be one fabric after the other. `parts` = from which row on it is which: [[1, 'garter'], [7, 'heart']].
 * In which fabric is row `r`, and which row of that fabric is it? One that comes later begins with its own first row. Rows from the back stay even.
 */
export function rowIn(parts, r) {
  const [from, fabric] = parts.findLast(([first]) => first <= r) ?? parts[0];
  return [fabric, r - 2 * Math.floor((from - 1) / 2)];
}
/** The fibres of the app's Wiki, in the same order. They look different (fibres.js), but are all knitted the same way. */
export const FIBRES = ['merino', 'cashmere', 'cotton', 'linen', 'alpaca', 'mohair', 'acrylic', 'angora'];
const MENDING = ['hook', 'lift']; // picking up a dropped stitch: one 'hook' for each rung, then back on the needle
export const SIZES = [8, 12, 16, 20]; // how many stitches a piece can have
export const MOST = WIDEST; // and at most, for a chart of your own

export const LOOSE = 1.3;  // size of a loop that has just come off the needle; 1 = just right
export const TIGHT = 0.8;  // pulled as far as it goes
const LEFT_ALONE = 1.1;    // not pulled: knitting on takes up most of the slack
const NEARLY = 0.88;       // this far through a move, lifting the thumb finishes it
const THROUGH = 0.76;      // the same for pulling through: the new loop has come out, only the needle's little hook is left
const RUNS = 2;            // a dropped stitch comes undone this many rows down, but never past the cast-on
const LET_OUT = 1.2;       // size of a loop after its extra wrap was dropped
export const AIRY = 1.12;         // a yarn over is left as it is: nobody pulls a hole shut

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

// Saved as a number, or as text with the first letter of its kind, a sign for how it was made, and p for purl: 1.1 or "1.1t" or "1.1tp" or "1.1/"
const KINDS = { t: 'turned', d: 'double', g: 'gap', o: 'off' }, HOWS = { '/': 'two', '+': 'yo' }, SIGN = { two: '/', yo: '+' };
const pack = (row) => row.map(({ size, kind, how, purl }) => { const n = Math.round(size * 100) / 100; return kind || how || purl ? `${n}${kind?.[0] ?? ''}${SIGN[how] ?? ''}${purl ? 'p' : ''}` : n; });
const unpack = (row) => row.map((s) => {
  if (typeof s !== 'string') return { size: s };
  const [, size, kind, how, purl] = s.match(STITCH);
  return { size: +size, ...(kind && { kind: KINDS[kind] }), ...(how && { how: HOWS[how] }), ...(purl && { purl: true }) };
});
const STITCH = /^(\d(?:\.\d+)?)([tdgo]?)([/+]?)(p?)$/;
const isStitch = (s) => (typeof s === 'string' ? STITCH.test(s) && isStitch(parseFloat(s)) : typeof s === 'number' && s >= 0.5 && s <= 2);

export class Knitting {
  constructor({ stitches = 12, phase = 'cast', fabric = 'garter', fibre = 'merino', colours = null, long = false } = {}) {
    this.stitches = stitches;
    this.parts = [[1, fabric]]; // see rowIn(). The last one may still have to begin
    this.fibre = fibre;
    this.colours = colours; // { main, second }, or null for those of the app: see colour.js
    this.long = long;      // cast on with a long tail
    this.phase = phase;
    this.row = 1;          // the row being knitted; row 0 is the cast-on
    this.done = 0;         // stitches finished in this row
    this.move = 0;         // index into this phase's moves
    this.progress = 0;     // 0..1 through the current move
    this.checking = false; // a stitch is finished: time to pull the yarn, or look at it, or go on
    this.pulled = 0;       // 0..1, how far the yarn has been pulled for this stitch
    this.waiting = false;  // the row is finished: what next?
    this.wraps = 1;        // how often the yarn goes round for this stitch
    this.wrong = false;    // the yarn goes round the wrong way
    this.slipping = 0;     // 0..1, the needles are pulled apart too early
    this.front = false;    // the yarn hangs in front of the needles, as it must for a purl stitch
    this.choice = null;    // reading a chart: 'in' or 'carry', when the hands do something else than the chart says; see choose()
    this.finished = [];    // rows, each a list of stitches in the order they were made
    this.current = [];
    if (phase === 'cast') { if (!long) { this.current.push({ size: 1 }); this.done = 1; } } // the slip knot; for a long tail you make it yourself
    else this.finished.push(Array.from({ length: stitches }, () => ({ size: 1 })));
  }

  get moves() { return this.ladder ? MENDING : this.movesOf(this.done); }
  /** The moves of stitch number `i` of this row. */
  /** Casting on with a long tail, between two fingers. */
  get slinging() { return this.phase === 'cast' && this.long; }
  movesOf(i) { return this.slinging ? (i ? MOVES.long : MOVES.knot) : this.howOf(i) === 'yo' ? YARN_OVER : MOVES[this.phase] ?? []; }
  get moveName() { const { ladder } = this; return ladder ? MENDING[ladder.length ? 0 : 1] : this.carry ?? this.moves[this.move]; }
  /** The move after this one, whatever stitch it belongs to: { name, purl, how }. */
  get following() {
    if (this.ladder) return null;
    const { how } = this, next = this.howOf(this.done + 1);
    if (this.carry) return { name: 'in', purl: this.purl, ...(how && { how }) };
    if (this.move + 1 < this.#length(this.done)) return { name: this.moves[this.move + 1], purl: this.purl, ...(how && { how }) };
    const purl = this.#planned(this.done + 1);
    return { name: purl === this.front ? this.movesOf(this.done + 1)[0] : purl ? 'front' : 'back', purl, ...(next && { how: next }) };
  }

  /** How is stitch number `i` of this row made, and the one that is being made or comes next? See howAt(). */
  howOf(i) { return this.phase === 'knit' && i < this.stitches ? howAt(...this.rowIn(this.row), i, this.stitches) : undefined; }
  get how() { return this.howOf(this.done); }

  /** Is stitch number `i` of this row a purl stitch? After the last one nothing changes any more. */
  #planned(i) { return this.phase === 'knit' && (i < this.stitches ? purlAt(...this.rowIn(this.row), i, this.stitches) : this.front); }
  /** Does the fabric want a purl stitch now? */
  get wanted() { return this.#planned(this.done); }
  /** Is the stitch that is being made, or comes next, a purl stitch? Once it is begun, that depends on where the yarn hangs. */
  get purl() {
    if (this.phase !== 'knit') return false;
    return this.move || this.choice === 'in' ? this.front : this.choice === 'carry' ? !this.front : this.wanted;
  }
  /** Where the yarn is needed once the work has been turned, for a row that is knitted, or bound off. With a chart you have to find out yourself. */
  frontAfter(phase) { const next = this.phase === 'cast' ? 1 : this.row + 1; return phase === 'knit' && !this.freeAt(next) && purlAt(...this.rowIn(next), 0, this.stitches); }
  /** The yarn hangs on the wrong side for it: bring it to the 'front' or to the 'back' first, between the needles. */
  get carry() { return this.phase === 'knit' && !this.move && !this.waiting && this.purl !== this.front && !this.ladder ? (this.purl ? 'front' : 'back') : null; }

  // ── ONE FABRIC AFTER THE OTHER ────────────────────────────────────────────

  rowIn(r) { return rowIn(this.parts, r); }
  fabricOf(r) { return this.rowIn(r)[0]; }
  /** The fabric on the needles now. */
  get fabric() { return this.fabricOf(this.row); }
  /** All the fabrics in this piece, each one once. */
  get fabrics() { return [...new Set(this.parts.map(([, fabric]) => fabric))]; }

  /**
   * From which row on can it be this fabric? The loops of the cast-on are good for all of them, and a row that has been begun is
   * finished first. A chart begins with a row from the front, and so does whatever comes after lace: its holes are closed by the
   * row back. Lace has to wait until every dropped stitch is picked up. Null: too late, it is being bound off.
   */
  startOf(fabric) {
    if (this.phase === 'cast') return 1;
    if (this.phase !== 'knit') return null;
    const r = this.row + (this.untouched ? 0 : 1), { chart, how } = FABRICS[fabric];
    if (r % 2 === 0 && (chart || FABRICS[this.fabric].how)) return r + 1;
    return how && this.untouched && this.dropped ? r + 2 : r;
  }
  /** Nothing of this row has been knitted yet. */
  get untouched() { return !this.waiting && !this.done && !this.move; }
  /** Another fabric, as soon as it can begin. What has been knitted stays as it is. Choosing the one on the needles again takes back a change that has not come yet. */
  change(fabric) {
    const from = this.startOf(fabric);
    if (!from) return false;
    this.parts = this.parts.filter(([first]) => first <= this.row && first < from);
    if (this.parts.at(-1)?.[1] !== fabric) this.parts.push([from, fabric]);
    if (this.phase === 'knit' && from === this.row) this.#beginRow();
    return true;
  }
  /** What comes after the fabric on the needles, if it will be another one: { from, fabric }. */
  get coming() {
    const [from, fabric] = this.parts.at(-1);
    return from > this.row ? { from, fabric } : null;
  }

  // ── READING A CHART ───────────────────────────────────────────────────────

  /** Is there a chart for row `r`? */
  chartAt(r) { return !!FABRICS[this.fabricOf(r)].chart; }
  /** And does the game leave it to the player to read it? */
  freeAt(r) { return this.chartAt(r) && !FABRICS[this.fabricOf(r)].led; }
  get free() { return this.freeAt(this.row); }
  /** Before a stitch is begun it is up to the hands: straight 'in', or first the yarn to the other side ('carry'). */
  get choosing() { return this.free && this.phase === 'knit' && !this.waiting && !this.move && !this.ladder && this.done < this.stitches; }
  /** The hands do this now. Without an argument: what the chart says. */
  choose(what) {
    if (!this.choosing) return;
    const choice = !what || (what === 'carry') === (this.wanted !== this.front) ? null : what;
    if (choice !== this.choice) Object.assign(this, { choice, progress: 0 });
  }
  /** Is the stitch that has been begun another one than in the chart? */
  get misread() { return this.free && this.phase === 'knit' && !this.waiting && this.move > 0 && this.front !== this.wanted; }
  /** The rows of the chart that are on the needles or below: 1, 2, 3... Not the cast-on, nor the bind-off. */
  rowOf(r) { return r < 1 || (this.binding && r >= this.row) ? undefined : r === this.row && this.phase === 'knit' ? this.current : this.finished[r]; }
  /** Which stitches of row `r` are not as in the chart? Counted from the needle's tip, as they were knitted. */
  misreads(r) {
    if (!this.freeAt(r)) return [];
    return (this.rowOf(r) ?? []).flatMap(({ purl, kind }, i) => (kind !== 'gap' && !!purl !== purlAt(...this.rowIn(r), i, this.stitches) ? [i] : []));
  }

  /** The stitch of row `q` that is right below the one being knitted. Rows go back and forth. */
  under(q) { return this.finished[q][(this.row - q) % 2 ? this.stitches - 1 - this.done : this.done]; }
  /** The loop on the left needle that is knitted next. A yarn over does not need one. */
  get next() { return (this.phase === 'knit' || this.phase === 'bind') && this.done < this.stitches && this.how !== 'yo' ? this.under(this.row - 1) : null; }
  /** All the loops it goes into: two for a decrease. */
  get loops() { const { next } = this; return !next ? [] : this.how === 'two' ? [next, this.finished.at(-1)[this.stitches - 2 - this.done]] : [next]; }
  /** One of them came out wrong in the row below: which one, or -1. */
  get odd() { return this.loops.findIndex(({ kind }) => kind === 'turned' || kind === 'double'); }
  /** Was the next one dropped? Then: the rows in which it came undone, lowest first. */
  get ladder() {
    const kind = this.next?.kind;
    if (kind !== 'gap' && kind !== 'off') return null;
    const rows = [];
    for (let q = this.row - 1; q > 0 && this.under(q).kind === 'gap'; q--) rows.unshift(q);
    return rows;
  }
  /** Dropped stitches that still have to be picked up. */
  get dropped() { return (this.done ? this.current : this.finished.at(-1) ?? []).filter((s) => s.kind === 'gap').length; }

  /** How many moves stitch number `i` of this row takes. The first one of a bind-off has nothing to pass over. */
  #length(i) { return this.howOf(i) === 'yo' ? 1 : this.binding && i > 0 ? 5 : 4; }
  get binding() { return this.phase !== 'cast' && this.phase !== 'knit'; }

  /** Moves done in this row, as one number: 2 stitches and half a wrap = 9.5 */
  get total() { return this.#before(this.done) + (this.ladder || this.carry ? 0 : this.move + this.progress); }
  /** The same, where the stitch that is being made began, and where it will end. */
  get begin() { return this.#before(this.done); }
  get beyond() { return this.#before(this.done + 1); }
  #before(i) {
    if (this.binding) return i > 0 ? 5 * i - 1 : 0;
    let sum = 4 * i;
    if (FABRICS[this.fabric].how) for (let k = 0; k < i; k++) if (this.howOf(k) === 'yo') sum -= 3;
    return sum;
  }

  /** The other way round: which stitch and how far through it is `total`? */
  at(total) {
    let i = this.binding ? Math.max(0, Math.floor((total + 1 + 1e-9) / 5)) : Math.floor(total / 4 + 1e-9);
    while (!this.binding && i < this.stitches && this.#before(i + 1) <= total + 1e-9) i++;
    i = Math.min(i, this.stitches);
    return { done: i, u: Math.max(0, total - this.#before(i)) };
  }
  get end() { return this.#before(this.stitches); }

  /** Push the current move forward (or back, down to its start). Returns what happened. */
  advance(amount) {
    if (this.waiting || !this.moves.length || !amount || this.done === this.stitches) return [];
    if (this.checking) {
      if (amount < 0) return [];
      this.checking = false; // on to the next stitch
    }
    if (this.how === 'two') while (!this.move && this.odd >= 0) this.fixNext(); // two loops are only knitted together when both sit as they should
    this.progress = Math.max(0, this.progress + amount);
    if (this.ladder) return this.#mend();
    if (this.move === 0) this.#takeUpSlack(this.carry ? 1 : this.progress);
    if (this.carry) return this.#bring();
    if (this.moveName === 'over') this.current.at(-1).size = LOOSE + (1 - LOOSE) * Math.min(1, this.progress);
    if (this.progress < 1) return [];

    const events = [{ type: 'move', move: this.moveName }];
    if (this.moveName === 'wrap' && (this.wrong || this.wraps > 1)) events.push({ type: 'mistake', kind: this.#kind });
    this.progress = 0;
    this.choice = null;
    this.move += 1;
    const { how } = this;
    if (this.move === (how === 'yo' ? 1 : 4)) {
      this.current.push({ size: how === 'yo' ? AIRY : this.slinging ? 1 : LOOSE, ...(this.#kind && { kind: this.#kind }), ...(how && { how }), ...(this.purl && { purl: true }) });
      this.pulled = 0; this.wraps = 1; this.wrong = false;
    }
    if (this.move === this.#length(this.done)) {
      this.move = 0;
      this.done += 1;
      this.checking = this.phase !== 'bind' && !this.ladder && how !== 'yo' && !this.slinging; // no pulling when the next thing to do is picking up a stitch, nor with a long tail: that is its last move
      if (this.ladder) this.#takeUpSlack(1);
      events.push({ type: 'stitch' });
      if (this.slinging && this.done === this.stitches) {
        this.waiting = true;
        events.push({ type: 'row', row: 0 });
      }
      if (this.phase === 'bind' && this.done === this.stitches) {
        this.phase = 'ends';
        events.push({ type: 'ends' });
      }
    }
    return events;
  }

  /** The yarn is brought to the other side of the needles. */
  #bring() {
    if (this.progress < 1) return [];
    const move = this.carry;
    Object.assign(this, { front: !this.front, progress: 0, choice: null });
    return [{ type: 'move', move }];
  }

  get #kind() { return this.wrong ? 'turned' : this.wraps > 1 ? 'double' : undefined; }

  // ── MISTAKES, AND PUTTING THEM RIGHT ──────────────────────────────────────

  /** Wrapping again, although the yarn is already round the needle. */
  wrapAgain() {
    if (this.phase !== 'knit' || this.moveName !== 'pull' || this.wrong || this.wraps > 1) return false;
    Object.assign(this, { move: 1, progress: 0, wraps: 2 });
    return true;
  }
  /** Back to a yarn that goes round once, the right way. An extra round that was only begun does not count either. */
  unwrap() {
    if (this.wraps > 1) Object.assign(this, { move: 2, progress: 0, wraps: 1 });
    else if (this.wrong) Object.assign(this, { move: 1, progress: 0, wrong: false });
  }

  /** The needles are pulled apart before the new loop is through. All the way, and the old loop slips off. Two together hold on. */
  get canSlip() { return this.phase === 'knit' && this.moveName === 'pull' && !this.how; }
  slip(amount) {
    if (!this.canSlip) return [];
    this.slipping = clamp(this.slipping + amount, 0, 1);
    if (this.slipping < 1) return [];
    this.#startAgain();
    const was = this.next.kind;
    let runs = 0; // in lace it stops at a yarn over, which has no loop below, and at two loops that hold each other
    while (runs < RUNS && runs < this.row - 1 && !this.under(this.row - 1 - runs).how) runs++;
    if (runs) delete this.next.kind; else Object.assign(this.next, { size: 1, kind: 'off' });
    for (let i = 1; i <= runs; i++) {
      const q = this.row - i, stitch = this.under(q);
      stitch.kind = 'gap';
      if (this.freeAt(q)) { // it will be picked up the way the chart has it
        delete stitch.purl;
        if (purlAt(...this.rowIn(q), this.finished[q].indexOf(stitch), this.stitches)) stitch.purl = true;
      }
    }
    return [{ type: 'mistake', kind: 'gap', runs, ...(was && { was }) }];
  }
  #startAgain() { Object.assign(this, { move: 0, progress: 0, slipping: 0, wraps: 1, wrong: false, choice: null }); }

  /** Picking up: the loop is pulled through one rung after the other, then goes back on the needle. */
  #mend() {
    if (this.progress < 1) return [];
    this.progress = 0;
    const [q] = this.ladder;
    const stitch = q === undefined ? this.next : this.under(q);
    stitch.size = 1;
    if (q === this.row - 1) stitch.kind = 'off'; else delete stitch.kind;
    return q === undefined ? [{ type: 'move', move: 'lift' }, { type: 'mended' }] : [{ type: 'move', move: 'hook' }];
  }

  /** Leave a dropped stitch for later. The yarn runs past it, and the ladder gets one more rung. Not in lace: the next row may need that loop for a decrease. */
  get canSkip() { return !!this.ladder && !FABRICS[this.fabric].how; }
  skip() {
    if (!this.canSkip) return [];
    if (this.next.kind === 'off') delete this.next.kind;
    this.front = this.purl; // it runs past on the side where the stitch would have it
    this.current.push({ size: 1, kind: 'gap', ...(this.purl && { purl: true }) });
    Object.assign(this, { done: this.done + 1, progress: 0, pulled: 0 });
    this.checking = this.done === this.stitches;
    return [{ type: 'stitch' }];
  }

  /** A loop that came out wrong in the row below, before it is knitted: turn it round, or drop its extra wrap. */
  fixNext() {
    const loop = this.loops[this.odd];
    if (this.move || !loop) return null;
    const { kind } = loop;
    delete loop.kind;
    if (kind === 'double') loop.size = LET_OUT;
    this.progress = 0;
    return kind;
  }

  /** Has a row been knitted? Then this piece is not thrown away without asking. */
  get hasRows() { return this.phase !== 'cast' && (this.row > 1 || this.waiting); }

  get canGoBack() { return (this.phase === 'knit' || this.slinging) && !this.waiting && (this.done > 0 || this.move > 0) && !this.ladder; }
  /** Un-knit: first the stitch that was begun, then the last finished one. */
  back() {
    if (!this.canGoBack) return false;
    if (!this.move) {
      const { kind, purl } = this.current.pop();
      this.done -= 1;
      this.front = !!purl;
      if (kind === 'gap' && !this.next.kind) this.next.kind = 'off'; // it was left lying here
    }
    this.checking = false;
    this.pulled = 0;
    this.#startAgain();
    return true;
  }

  // ── TENSION, AND THE END OF A ROW ─────────────────────────────────────────

  /** Pull the yarn to tighten the new stitch, or give some back. Returns how it feels now. */
  pull(amount) {
    if (!this.checking || this.current.at(-1).kind === 'gap') return null;
    this.pulled = clamp(this.pulled + amount, 0, 1);
    this.current.at(-1).size = LOOSE + (TIGHT - LOOSE) * this.pulled;
    return this.feel;
  }

  /** 'loose', 'right' or 'tight': the newest stitch. */
  get feel() { return this.current.length ? feel(this.current.at(-1).size) : null; }

  /** The thumb is lifted: a move that is nearly done finishes itself. */
  settle() {
    return this.progress >= (this.moveName === 'pull' ? THROUGH : NEARLY) ? this.advance(1.001 - this.progress) : [];
  }

  /** The last stitch has been looked at: the row is done. */
  finishRow() {
    if (!this.checking || this.done < this.stitches) return [];
    this.#takeUpSlack(1);
    this.checking = false;
    this.waiting = true;
    return [{ type: 'row', row: this.phase === 'cast' ? 0 : this.row }];
  }

  /** On to the next row. After casting on that is row 1; later the work is turned first. */
  nextRow(phase = 'knit') {
    if (!this.waiting || (phase === 'bind' && this.dropped)) return;
    const { coming } = this;
    if (coming && phase === 'bind') this.parts.pop(); // it will not come any more
    else if (coming?.from === this.row + 1 && FABRICS[coming.fabric].how && this.dropped) this.parts.at(-1)[0] += 2; // see startOf()
    this.finished.push(this.current);
    this.current = [];
    if (this.phase !== 'cast') this.row += 1;
    this.phase = phase;
    this.done = 0;
    this.waiting = false;
    this.pulled = 0;
    this.#beginRow();
  }
  /** Nothing of this row has been knitted. While the work is turned, the yarn goes round its edge to where it is needed. */
  #beginRow() {
    this.#startAgain();
    this.front = !this.free && this.purl;
  }

  /** Cut the yarn and draw the end through the last loop. */
  fasten() {
    if (this.phase !== 'ends') return;
    this.finished.push(this.current);
    this.phase = 'done';
  }

  #takeUpSlack(progress) {
    const last = this.current.at(-1);
    if (last && !this.pulled && last.how !== 'yo') last.size = Math.min(last.size, LOOSE + (LEFT_ALONE - LOOSE) * Math.min(1, progress));
  }

  /** Everything needed to carry on later. A move that was half done starts again. */
  save() {
    const { stitches, phase, row, done, checking, waiting, pulled } = this;
    const again = this.move === 1 && this.wraps > 1, move = again ? 2 : this.move; // an extra round that was only begun
    return {
      v: 1, stitches, phase, row, done, move, checking, waiting, pulled: Math.round(pulled * 100) / 100,
      ...(this.parts.length > 1 ? { parts: this.parts.map((part) => [...part]), front: this.front } : this.fabric !== 'garter' && { fabric: this.fabric, front: this.front }),
      ...(this.fibre !== 'merino' && { fibre: this.fibre }),
      ...(this.long && { long: true }),
      ...(this.colours && { colours: this.colours }),
      ...(this.fabrics.some(isOwn) && { own: this.fabrics.filter(isOwn).map((name) => FABRICS[name].own) }), // so it can always be read again
      ...(move > 1 && !again && (this.wrong || this.wraps > 1) ? { wraps: this.wraps, wrong: this.wrong } : {}),
      finished: this.finished.map(pack), current: pack(this.current),
    };
  }

  /** Returns null when the saved data cannot be a piece of knitting. */
  static load(data) {
    try {
      const { v, stitches, phase, row, done, move, finished, current, fabric = 'garter', parts = [[1, fabric]], fibre = 'merino', colours = null, own = [], long = false } = data;
      if (!Array.isArray(own) || !own.every(isChart)) return null;
      own.forEach(learn);
      const whole = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
      const sizes = (list, n) => Array.isArray(list) && list.length === n && list.every(isStitch);
      if (v !== 1 || !whole(stitches, 2, MOST) || !['cast', 'knit', 'bind', 'ends', 'done'].includes(phase) || !arePlanned(parts) || !FIBRES.includes(fibre) || (colours && !areColours(colours))) return null;
      const rows = { cast: 0, done: row + 1 }[phase] ?? row;
      if (!whole(row, 1, 5000) || !whole(done, 0, stitches) || finished.length !== rows || !finished.every((r) => sizes(r, stitches))) return null;
      if (!whole(move, 0, 4) || !sizes(current, move === 4 ? done + 1 : done)) return null;
      if (typeof long !== 'boolean' || (phase === 'cast' && done === 0 && !long)) return null;
      const k = new Knitting({ stitches, phase, fibre, colours, long });
      Object.assign(k, {
        parts: parts.map((part) => [...part]), row, done, move, pulled: clamp(+data.pulled || 0, 0, 1), checking: !!data.checking, waiting: !!data.waiting,
        finished: finished.map(unpack), current: unpack(current),
        wraps: move > 1 && data.wraps === 2 ? 2 : 1, wrong: move > 1 && data.wrong === true,
      });
      if (k.finished[0]?.some((s) => s.kind && !(s.kind === 'off' && row === 1)) || (phase !== 'knit' && [...(k.finished.at(-1) ?? []), ...k.current].some((s) => s.kind === 'gap' || s.kind === 'off'))) return null;
      k.front = phase === 'knit' && data.front === true;
      if (k.move && !k.waiting && !k.free) k.front = k.wanted;
      if (!isLace(k)) return null;
      if (k.ladder && move) return null;
      if (k.move >= Math.max(1, k.moves.length) || (k.waiting && k.done < stitches)) return null;
      // A finished row always waits for something, or nothing could happen any more.
      if (k.moves.length && k.done === stitches && !k.waiting) { if (k.slinging) k.waiting = true; else k.checking = true; }
      return k;
    } catch { return null; }
  }
}

/** A small finished piece, to see what a yarn looks like in a fabric. Knitted from the front, so an even number of rows. Of a chart of your own you see all of it, or a good part. */
export function swatch(fabric, fibre, colours = null, stitches = 8) {
  const k = new Knitting({ stitches, phase: 'done', fabric, fibre, colours }), tall = FABRICS[fabric].own ? 2 * Math.ceil(FABRICS[fabric].rows / 2) : 0, rows = fabric === 'garter' ? 12 : Math.min(48, Math.max(10, tall));
  k.finished = Array.from({ length: rows + 2 }, (_, r) => Array.from({ length: stitches }, (_, i) => ({
    size: 1 + 0.05 * Math.sin(r * 7.3 + i * 4.1), // by hand, so not all the same
    ...(r > 0 && r <= rows && howAt(fabric, r, i, stitches) && { how: howAt(fabric, r, i, stitches) }),
    ...(r > 0 && r <= rows && purlAt(fabric, r, i, stitches) && { purl: true }),
  })));
  Object.assign(k, { current: k.finished.at(-1), row: rows + 1, done: stitches });
  return k;
}

/** Can this be how the fabrics follow each other? The first one from row 1, always another one than before, and see startOf(). */
const arePlanned = (parts) => Array.isArray(parts) && parts.length > 0 && parts.every(([from, fabric, ...more], i) => {
  const [first, before] = parts[i - 1] ?? [];
  return Number.isInteger(from) && Object.hasOwn(FABRICS, fabric) && !more.length
    && (!i ? from === 1 : from > first && fabric !== before && (from % 2 === 1 || !(FABRICS[fabric].chart || FABRICS[before].how)));
});

/** Can it be drawn? A `yo` belongs right after a `two`, never at the end of a row, and only in lace, in rows from the front; and there nothing is left hanging. */
function isLace(k) {
  const lace = (r) => !!FABRICS[k.fabricOf(r)].how, signs = (row) => row.map((s) => SIGN[s.how] ?? '.').join('');
  const fits = (row, r) => (!lace(r) || r % 2 === 0 || (k.binding && r >= k.row) ? /^\.*$/ : row.length === k.stitches ? /^(\.|\/\+)*\.$/ : /^(\.|\/\+)*\/?$/).test(signs(row));
  const loose = (s) => s.kind === 'gap' || s.kind === 'off';
  return k.finished.every(fits) && fits(k.current, k.row)
    && !k.finished.some((row) => row.some((s) => (s.how && s.kind === 'gap') || (s.how === 'yo' && s.kind && s.kind !== 'off')))
    && !(lace(k.row) && (k.current.some(loose) || k.finished.some((row, r) => row.some((s) => loose(s) && s !== k.under(r)))));
}

export const feel = (size) => (size > 1.07 ? 'loose' : size < 0.93 ? 'tight' : 'right');

export function evenness(all) {
  const row = all.filter((s) => s.kind !== 'gap' && s.how !== 'yo');
  if (!row.length) return 'even';
  const mean = row.reduce((sum, s) => sum + s.size, 0) / row.length;
  const spread = Math.sqrt(row.reduce((sum, s) => sum + (s.size - mean) ** 2, 0) / row.length);
  return spread < 0.05 ? 'even' : spread < 0.09 ? 'good' : 'lively';
}
