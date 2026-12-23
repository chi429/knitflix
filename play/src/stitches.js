// The rules of the game: which stitch, which move, how tight it is.
// No drawing in here, so it can be tested on its own (npm test).

export const MOVES = ['in', 'wrap', 'pull', 'off'];

export const LOOSE = 1.3;  // size of a loop that has just come off the needle; 1 = just right
export const TIGHT = 0.8;  // pulled as far as it goes
const LEFT_ALONE = 1.1;    // not pulled: knitting on takes up most of the slack

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

const NEARLY = 0.88;

export class Knitting {
  constructor({ stitches = 12 } = {}) {
    this.stitches = stitches;
    this.row = 1;          // the row being knitted; row 0 is the cast-on
    this.done = 0;         // stitches finished in this row
    this.move = 0;         // index into MOVES
    this.progress = 0;     // 0..1 through the current move
    this.checking = false; // a stitch is finished: time to pull the yarn, or look at it, or go on
    this.pulled = 0;       // 0..1, how far the yarn has been pulled for this stitch
    this.turning = false;  // the row is finished, waiting for the work to be turned
    this.finished = [Array.from({ length: stitches }, () => ({ size: 1 }))];
    this.current = [];
  }

  /** Moves done in this row, as one number: 2 stitches and half a wrap = 9.5 */
  get total() { return this.done * MOVES.length + this.move + this.progress; }

  /** Push the current move forward (or back, down to its start). Returns what happened. */
  advance(amount) {
    if (this.turning || !amount || this.done === this.stitches) return [];
    if (this.checking) {
      if (amount < 0) return [];
      this.checking = false; // on to the next stitch
    }
    this.progress = Math.max(0, this.progress + amount);
    if (this.move === 0) this.#takeUpSlack(this.progress);
    if (this.progress < 1) return [];

    const events = [{ type: 'move', move: MOVES[this.move] }];
    this.progress = 0;
    this.move += 1;
    if (this.move === MOVES.length) {
      this.move = 0;
      this.done += 1;
      this.current.push({ size: LOOSE });
      this.checking = true;
      this.pulled = 0;
      events.push({ type: 'stitch' });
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
    this.turning = true;
    return [{ type: 'row', row: this.row }];
  }

  /** Turn the work and start the next row. */
  turn() {
    if (!this.turning) return;
    this.finished.push(this.current);
    this.current = [];
    this.row += 1;
    this.done = 0;
    this.turning = false;
    this.pulled = 0;
  }

  #takeUpSlack(progress) {
    const last = this.current.at(-1);
    if (last && !this.pulled) last.size = Math.min(last.size, LOOSE + (LEFT_ALONE - LOOSE) * Math.min(1, progress));
  }
}

export const feel = (size) => (size > 1.07 ? 'loose' : size < 0.93 ? 'tight' : 'right');

export function evenness(row) {
  const mean = row.reduce((sum, s) => sum + s.size, 0) / row.length;
  const spread = Math.sqrt(row.reduce((sum, s) => sum + (s.size - mean) ** 2, 0) / row.length);
  return spread < 0.05 ? 'even' : spread < 0.09 ? 'good' : 'lively';
}
