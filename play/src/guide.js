// The arrow, grab ring and hand drawn on top of the knitting: what to drag, and where to.
import { handle } from './paths.js';

const NS = 'http://www.w3.org/2000/svg';
const STEPS = 28;
const TAG_AT = { in: [-30, -24], wrap: [14, 32], pull: [-48, 12] }; // the word "back" or "front", beside the arrow's end
const MOVES = ['in', 'wrap', 'pull', 'off', 'place', 'over', 'tug'];

// A pixel hand. # = outline, o = inside; the fingertip is at the top.
const HAND = `
...##......
..#oo#.....
..#oo#.....
..#oo#.....
..#oo###...
..#oo#oo##.
###oo#oo#o#
#oo#oooooo#
#ooooooooo#
.#oooooooo#
..#ooooooo#
..#oooooo#.
...#ooooo#.
...#######.`.trim().split('\n');
const PIXEL = 3, TIP = [3.5 * PIXEL, 0];

const make = (tag, cls, parent) => {
  const el = document.createElementNS(NS, tag);
  el.setAttribute('class', cls);
  return parent.appendChild(el);
};
const join = (pts) => pts.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');

/** Is this part of the movement behind the needles, as we look at them? */
const isBehind = (move, progress, z) => (move === 'wrap' ? progress < 0.52 : (move === 'in' || move === 'pull') && z < -0.05);

export class Guide {
  constructor(svg, words) {
    this.svg = svg;
    this.words = words; // { front, back }
    this.casing = make('polyline', 'g-casing', svg);
    this.behind = make('polyline', 'g-behind', svg);
    this.front = make('polyline', 'g-front', svg);
    this.head = make('polygon', 'g-head', svg);
    this.tag = make('g', 'g-tag', svg);
    this.tagBox = make('rect', 'g-tag-box', this.tag);
    this.tagText = make('text', 'g-tag-text', this.tag);
    this.ring = make('g', 'g-ring', svg);
    make('circle', 'g-ring-out', this.ring).setAttribute('r', 17);
    make('circle', 'g-ring-in', this.ring).setAttribute('r', 17);
    this.hand = make('g', 'g-hand', svg);
    for (const [mark, cls] of [['#', 'g-hand-ink'], ['o', 'g-hand-skin']]) {
      make('path', cls, this.hand).setAttribute('d', HAND.flatMap((line, y) => [...line].map((c, x) => (
        c === mark ? `M${x * PIXEL} ${y * PIXEL}h${PIXEL}v${PIXEL}h-${PIXEL}z` : ''))).join(''));
    }
    this.routes = null;
  }

  /** Where each movement runs on the screen. Needed again whenever the screen changes size. */
  measure(project) {
    this.routes = Object.fromEntries(MOVES.map((move) => [move, Array.from({ length: STEPS + 1 }, (_, i) => {
      const at = handle(move, i / STEPS);
      return [...project(at), isBehind(move, i / STEPS, at[2])];
    })]));
    this.move = null;
  }

  #at(move, progress) {
    const pts = this.routes[move], f = Math.min(progress, 0.9999) * STEPS, i = Math.floor(f);
    const [a, b] = [pts[i], pts[i + 1]];
    return [a[0] + (b[0] - a[0]) * (f - i), a[1] + (b[1] - a[1]) * (f - i), a[2]];
  }

  /** What is still to do in this movement, from the grab ring on. */
  #ahead(move, progress) {
    return [this.#at(move, progress), ...this.routes[move].slice(Math.floor(Math.min(progress, 0.9999) * STEPS) + 1)];
  }

  draw(move, progress, showHand) {
    if (!this.routes) return;
    const ahead = this.#ahead(move, progress), [x, y] = ahead[0], end = ahead.at(-1);
    this.casing.setAttribute('points', join(ahead));
    // Each part starts where the other stops, so the line has no gap.
    const part = (behind) => ahead.filter((p, i) => p[2] === behind || (i > 0 && ahead[i - 1][2] === behind));
    this.behind.setAttribute('points', join(part(true)));
    this.front.setAttribute('points', join(part(false)));
    this.ring.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
    if (showHand) this.#placeHand(x, y);

    if (move === this.move) return;
    this.move = move;
    this.svg.animate([{ opacity: 0 }, { opacity: 0, offset: 0.35 }, { opacity: 1 }], 480); // a breath between two steps
    const route = this.routes[move];
    const from = route.findLast((p) => Math.hypot(end[0] - p[0], end[1] - p[1]) > 16) ?? route[0];
    const size = Math.hypot(end[0] - from[0], end[1] - from[1]) || 1;
    const [dx, dy] = [(end[0] - from[0]) / size, (end[1] - from[1]) / size];
    this.head.setAttribute('points', join([
      [end[0] + dx * 13, end[1] + dy * 13], [end[0] - dx * 5 - dy * 11, end[1] - dy * 5 + dx * 11], [end[0] - dx * 5 + dy * 11, end[1] - dy * 5 - dx * 11]]));

    const offset = TAG_AT[move];
    this.tag.style.display = offset ? '' : 'none';
    if (!offset) return;
    this.tagText.textContent = move === 'in' ? this.words.back : this.words.front;
    this.tag.setAttribute('transform', `translate(${(end[0] + offset[0]).toFixed(1)} ${(end[1] + offset[1]).toFixed(1)})`);
    const width = this.tagText.getComputedTextLength() + 14;
    for (const [k, v] of Object.entries({ x: -width / 2, y: -12, width, height: 24 })) this.tagBox.setAttribute(k, v);
  }

  #placeHand(x, y) { this.hand.style.transform = `translate(${x - TIP[0]}px, ${y - TIP[1]}px)`; }

  /** A hand that shows the movement again and again, until it is touched. */
  beckon(move, progress, still) {
    this.rest();
    if (!this.routes) return;
    const ahead = this.#ahead(move, progress);
    this.#placeHand(...ahead[0]);
    this.hand.classList.add('on');
    if (still) return;
    const place = ([x, y]) => `translate(${x - TIP[0]}px, ${y - TIP[1]}px)`;
    const frames = [{ transform: place(ahead[0]), opacity: 0, offset: 0 }, { transform: place(ahead[0]), opacity: 1, offset: 0.12 }];
    ahead.forEach((p, i) => { if (i) frames.push({ transform: place(p), opacity: 1, offset: 0.12 + 0.63 * (i / (ahead.length - 1)) }); });
    frames.push({ transform: place(ahead.at(-1)), opacity: 1, offset: 0.86 }, { transform: place(ahead.at(-1)), opacity: 0, offset: 1 });
    this.waving = this.hand.animate(frames, { duration: move === 'wrap' || move === 'over' ? 2600 : 1900, iterations: Infinity });
  }

  /** Put the hand away, or keep it on the ring while it demonstrates. */
  rest(demonstrating = false) {
    this.waving?.cancel();
    this.waving = null;
    this.hand.classList.toggle('on', demonstrating);
  }
}
