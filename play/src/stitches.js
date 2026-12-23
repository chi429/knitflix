// The rules of the game: which stitch, which move, how tight it is.
// No drawing in here, so it can be tested on its own (npm test).
//
// A piece goes through these phases:
//   cast  knitted cast-on: make a loop as in knitting, but put it on the left needle
//   knit  row after row, turning the work in between
//   bind  one last row; each loop is passed over the next one and off the needle
//   ends  one loop left, waiting for the yarn to be cut
//   done  finished

export const MOVES = {
  cast: ['in', 'wrap', 'pull', 'place'],
  knit: ['in', 'wrap', 'pull', 'off'],
  bind: ['in', 'wrap', 'pull', 'off', 'over'],
};
export const SIZES = [8, 12, 16, 20]; // how many stitches a piece can have

export const LOOSE = 1.3;  // size of a loop that has just come off the needle; 1 = just right
export const TIGHT = 0.8;  // pulled as far as it goes
const LEFT_ALONE = 1.1;    // not pulled: knitting on takes up most of the slack
const NEARLY = 0.88;       // this far through a move, lifting the thumb finishes it

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const round = (row) => row.map((s) => Math.round(s.size * 100) / 100);
const sized = (row) => row.map((size) => ({ size }));

export class Knitting {
  constructor({ stitches = 12, phase = 'cast' } = {}) {
    this.stitches = stitches;
    this.phase = phase;
    this.row = 1;          // the row being knitted; row 0 is the cast-on
    this.done = 0;         // stitches finished in this row
    this.move = 0;         // index into this phase's moves
    this.progress = 0;     // 0..1 through the current move
    this.checking = false; // a stitch is finished: time to pull the yarn, or look at it, or go on
    this.pulled = 0;       // 0..1, how far the yarn has been pulled for this stitch
    this.waiting = false;  // the row is finished: what next?
    this.finished = [];    // rows, each a list of stitches in the order they were made
    this.current = [];
    if (phase === 'cast') { this.current.push({ size: 1 }); this.done = 1; } // the slip knot
    else this.finished.push(Array.from({ length: stitches }, () => ({ size: 1 })));
  }

  get moves() { return MOVES[this.phase] ?? []; }
  get moveName() { return this.moves[this.move]; }
  /** The move after this one, whatever stitch it belongs to. */
  get nextName() { return this.moves[this.move + 1 < this.#length(this.done) ? this.move + 1 : 0]; }

  /** How many moves stitch number `i` of this row takes. The first one of a bind-off has nothing to pass over. */
  #length(i) { return this.binding && i > 0 ? 5 : 4; }
  get binding() { return this.phase !== 'cast' && this.phase !== 'knit'; }

  /** Moves done in this row, as one number: 2 stitches and half a wrap = 9.5 */
  get total() { return this.#before(this.done) + this.move + this.progress; }
  #before(i) { return this.binding && i > 0 ? 5 * i - 1 : 4 * i; }

  /** The other way round: which stitch and how far through it is `total`? */
  at(total) {
    let i = this.binding ? Math.max(0, Math.floor((total + 1 + 1e-9) / 5)) : Math.floor(total / 4 + 1e-9);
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
    this.progress = Math.max(0, this.progress + amount);
    if (this.move === 0) this.#takeUpSlack(this.progress);
    if (this.moveName === 'over') this.current.at(-1).size = LOOSE + (1 - LOOSE) * Math.min(1, this.progress);
    if (this.progress < 1) return [];

    const events = [{ type: 'move', move: this.moveName }];
    this.progress = 0;
    this.move += 1;
    if (this.move === 4) { this.current.push({ size: LOOSE }); this.pulled = 0; }
    if (this.move === this.#length(this.done)) {
      this.move = 0;
      this.done += 1;
      this.checking = this.phase !== 'bind';
      events.push({ type: 'stitch' });
      if (this.phase === 'bind' && this.done === this.stitches) {
        this.phase = 'ends';
        events.push({ type: 'ends' });
      }
    }
    return events;
  }

  /** Pull the yarn to tighten the new stitch, or give some back. Returns how it feels now. */
  pull(amount) {
    if (!this.checking) return null;
    this.pulled = clamp(this.pulled + amount, 0, 1);
    this.current.at(-1).size = LOOSE + (TIGHT - LOOSE) * this.pulled;
    return this.feel;
  }

  /** 'loose', 'right' or 'tight': the newest stitch. */
  get feel() { return this.current.length ? feel(this.current.at(-1).size) : null; }

  /** The thumb is lifted: a move that is nearly done finishes itself. */
  settle() {
    return this.progress >= NEARLY ? this.advance(1.001 - this.progress) : [];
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
    if (!this.waiting) return;
    this.finished.push(this.current);
    this.current = [];
    if (this.phase !== 'cast') this.row += 1;
    this.phase = phase;
    this.done = 0;
    this.waiting = false;
    this.pulled = 0;
  }

  /** Cut the yarn and draw the end through the last loop. */
  fasten() {
    if (this.phase !== 'ends') return;
    this.finished.push(this.current);
    this.phase = 'done';
  }

  #takeUpSlack(progress) {
    const last = this.current.at(-1);
    if (last && !this.pulled) last.size = Math.min(last.size, LOOSE + (LEFT_ALONE - LOOSE) * Math.min(1, progress));
  }

  /** Everything needed to carry on later. A move that was half done starts again. */
  save() {
    const { stitches, phase, row, done, move, checking, waiting, pulled } = this;
    return { v: 1, stitches, phase, row, done, move, checking, waiting, pulled: Math.round(pulled * 100) / 100, finished: this.finished.map(round), current: round(this.current) };
  }

  /** Returns null when the saved data cannot be a piece of knitting. */
  static load(data) {
    try {
      const { v, stitches, phase, row, done, move, finished, current } = data;
      const whole = (n, lo, hi) => Number.isInteger(n) && n >= lo && n <= hi;
      const sizes = (list, n) => Array.isArray(list) && list.length === n && list.every((s) => s >= 0.5 && s <= 2);
      if (v !== 1 || !whole(stitches, 2, 40) || !['cast', 'knit', 'bind', 'ends', 'done'].includes(phase)) return null;
      const rows = { cast: 0, done: row + 1 }[phase] ?? row;
      if (!whole(row, 1, 5000) || !whole(done, 0, stitches) || finished.length !== rows || !finished.every((r) => sizes(r, stitches))) return null;
      if (!whole(move, 0, 4) || !sizes(current, move === 4 ? done + 1 : done)) return null;
      if (phase === 'cast' && done === 0) return null;
      const k = new Knitting({ stitches, phase });
      Object.assign(k, {
        row, done, move, pulled: clamp(+data.pulled || 0, 0, 1), checking: !!data.checking, waiting: !!data.waiting,
        finished: finished.map(sized), current: sized(current),
      });
      if (k.move >= Math.max(1, k.moves.length) || (k.waiting && k.done < stitches)) return null;
      // A finished row always waits for something, or nothing could happen any more.
      if (k.moves.length && k.done === stitches && !k.waiting) k.checking = true;
      return k;
    } catch { return null; }
  }
}

export const feel = (size) => (size > 1.07 ? 'loose' : size < 0.93 ? 'tight' : 'right');

export function evenness(row) {
  const mean = row.reduce((sum, s) => sum + s.size, 0) / row.length;
  const spread = Math.sqrt(row.reduce((sum, s) => sum + (s.size - mean) ** 2, 0) / row.length);
  return spread < 0.05 ? 'even' : spread < 0.09 ? 'good' : 'lively';
}
