// The rules of the game: which stitch, which move, how even the knitting is.
// No drawing in here, so it can be tested on its own (npm test).

export const MOVES = ['in', 'wrap', 'pull', 'off'];

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));

export class Knitting {
  constructor({ stitches = 12 } = {}) {
    this.stitches = stitches;
    this.row = 1;          // the row being knitted; row 0 is the cast-on
    this.done = 0;         // stitches finished in this row
    this.move = 0;         // index into MOVES
    this.progress = 0;     // 0..1 through the current move
    this.turning = false;  // the row is finished, waiting for the work to be turned
    this.finished = [Array.from({ length: stitches }, () => ({ size: 1 }))];
    this.current = [];
    this.pace = null;      // usual seconds per stitch
    this.startedAt = null;
  }

  /** Moves done in this row, as one number: 2 stitches and half a wrap = 9.5 */
  get total() { return this.done * MOVES.length + this.move + this.progress; }

  /** Push the current move forward (or back, down to its start). Returns what happened. */
  advance(amount, now) {
    if (this.turning || !amount) return [];
    this.startedAt ??= now;
    this.progress = Math.max(0, this.progress + amount);
    if (this.progress < 1) return [];

    const events = [{ type: 'move', move: MOVES[this.move] }];
    this.progress = 0;
    this.move += 1;
    if (this.move === MOVES.length) {
      this.move = 0;
      events.push({ type: 'stitch', ...this.#finishStitch(now) });
      if (this.done === this.stitches) {
        this.turning = true;
        events.push({ type: 'row', row: this.row, evenness: evenness(this.current) });
      }
    }
    return events;
  }

  /** After a demonstration: the next stitch sets the pace. */
  forgetPace() { this.pace = null; this.startedAt = null; }

  /** Turn the work and start the next row. */
  turn() {
    if (!this.turning) return;
    this.finished.push(this.current);
    this.current = [];
    this.row += 1;
    this.done = 0;
    this.turning = false;
    this.startedAt = null;
  }

  #finishStitch(now) {
    const seconds = Math.max(0.05, (now - this.startedAt) / 1000);
    this.startedAt = now;
    const size = stitchSize(seconds, this.pace);
    // A long pause is a rest, not a new pace.
    const counted = this.pace ? Math.min(seconds, this.pace * 3) : seconds;
    this.pace = this.pace ? this.pace + (counted - this.pace) * 0.25 : counted;
    this.current.push({ size });
    this.done += 1;
    return { seconds, size };
  }
}

/** Faster than your usual pace pulls the yarn tight, slower leaves it loose. 1 = even. */
export function stitchSize(seconds, pace) {
  if (!pace || seconds > pace * 3) return 1;
  return 1 + clamp(0.2 * Math.log2(seconds / pace), -0.16, 0.16);
}

export function evenness(row) {
  const mean = row.reduce((sum, s) => sum + s.size, 0) / row.length;
  const spread = Math.sqrt(row.reduce((sum, s) => sum + (s.size - mean) ** 2, 0) / row.length);
  return spread < 0.045 ? 'even' : spread < 0.085 ? 'good' : 'lively';
}
