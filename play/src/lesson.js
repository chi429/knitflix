// The lesson: a first small piece, knitted together. It is a normal piece, only with more help on the way.
// No drawing and no words in here (those are in text.js), so it can be tested on its own.
//
//   1  cast on      watch one loop, make the next ones. With a long tail: watch the slip knot, make it yourself, then the same with the first loop after it
//   2  row 1        the knit stitch, and pulling the yarn
//   3  row 2        the game drops a stitch on purpose, and you pick it up
//   4  bind off     then the yarn is cut, and the piece goes on the shelf
//
// After a few stitches by hand the game offers to finish the row, so it stays short.

export const LESSON_STITCHES = 6, PARTS = 4;
const BY_HAND = 3;

export const part = ({ phase, row }) => (phase === 'cast' ? 1 : phase === 'knit' ? Math.min(row, 2) + 1 : 4);

/** Nothing has been knitted yet: time to say what comes first. */
export const isNew = ({ phase, long, done, move, progress }) => phase === 'cast' && done === (long ? 0 : 1) && !move && !progress;

/** Between two stitches of row 2 or later, with a sound loop up next: a good moment to drop it. `practised` = that has been done. */
export const timeToDrop = (work, practised) => !practised && work.phase === 'knit' && work.row >= 2 && !work.waiting
  && work.done >= 1 && work.done < work.stitches - 1 && !work.move && !work.progress && !work.next.kind;

/** May the game offer to finish this row? Not for the last stitch: that one you do yourself. */
export const canFinishRow = (work, practised) => (work.phase === 'knit' || work.phase === 'bind') && !work.waiting && !work.ladder
  && work.done >= BY_HAND && work.done < work.stitches - 1 && (practised || work.binding || work.row < 2);
