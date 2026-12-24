// A thin line on top of the knitting, with a bead at the end you drag: what to move, and where to.
// It has to be quiet: the yarn and the needles underneath are what you came to see.
import { handle, ROUTES } from './paths.js';

const NS = 'http://www.w3.org/2000/svg';
const STEPS = 28;
// The word "behind" or "front", beside the arrow's end
const TAG_AT = {
  in: [-30, -24, 'back'], inTwo: [-30, -24, 'back'], yo: [0, -20, 'back'], wrap: [14, 32, 'front'], pull: [-66, 14, 'front'],
  inP: [-30, -24, 'front'], wrapP: [30, 26, 'front'], pullP: [-66, 14, 'back'], front: [0, 24, 'front'], back: [0, -22, 'back'],
  under: [-30, -24, 'back'], dip: [-30, -24, 'back'], catch: [-34, 10, 'back'], fetch: [-66, 14, 'front'], draw: [-66, 14, 'front'],
};

const make = (tag, cls, parent) => {
  const el = document.createElementNS(NS, tag);
  el.setAttribute('class', cls);
  return parent.appendChild(el);
};
const at = (p) => `${p[0].toFixed(1)} ${p[1].toFixed(1)}`;
/** A smooth line through the points: it bends round every point and passes halfway between them. */
const smoothLine = (pts) => (pts.length < 2 ? '' : `M${at(pts[0])}${pts.slice(1, -1).map((p, i) => {
  const next = pts[i + 2];
  return `Q${at(p)} ${at([(p[0] + next[0]) / 2, (p[1] + next[1]) / 2])}`;
}).join('')}L${at(pts.at(-1))}`);

const place = (p) => `translate(${p[0].toFixed(1)}px, ${p[1].toFixed(1)}px)`;

/** Is this part of the movement behind the needles, as we look at them? */
const isBehind = (move, progress, z) => (move === 'wrap' ? progress < 0.52 : move === 'wrapP' ? progress > 0.38 && progress < 0.66
  : move === 'yo' ? z < 0.1 : move === 'catch' ? progress > 0.4 : /^(in|pull|front|back|under|dip|fetch|draw)/.test(move) && z < -0.05);

export class Guide {
  constructor(svg, words, names) {
    this.svg = svg;
    this.words = words; // where a line goes: { front, back }
    this.names = names; // what a line is for: { in, inP, front, back }
    this.all = make('g', 'g-all', svg); // fades in by itself; the page decides whether the svg is seen at all
    this.other = this.#line(); // only when there are two ways to go on
    this.main = this.#line();
    this.bead = this.main.bead;
    this.called = {}; // names of things, see call()
    this.routes = null;
  }

  #line() {
    const all = make('g', 'g-line', this.all), line = { all, casing: make('path', 'g-casing', all), behind: make('path', 'g-behind', all), front: make('path', 'g-front', all), head: make('g', 'g-head', all) };
    for (const cls of ['g-casing', 'g-front']) make('path', cls, line.head).setAttribute('d', 'M-7 -5.5L0 0L-7 5.5');
    line.tag = make('text', 'g-tag', all);
    line.bead = make('g', 'g-bead', all);
    make('circle', 'g-dot', line.bead).setAttribute('r', 5.5);
    return line;
  }

  /** Where each movement runs on the screen. Needed again whenever that changes. `down`, `like`: a dropped stitch, see handle(). */
  measure(project, down = 0, like = {}) {
    const edge = this.svg.getBoundingClientRect().width - 18;
    this.routes = Object.fromEntries(ROUTES.map((move) => {
      const line = Array.from({ length: STEPS + 1 }, (_, i) => {
        const at = handle(move, i / STEPS, down, like);
        const [x, y] = project(at);
        // Pulling the loop through ends with a tight turn up to the front: open it, so it reads as a scoop.
        return [x + (/^(pull|draw|fetch)/.test(move) ? 20 * Math.max(0, i / STEPS - 0.8) * 5 : 0), y, isBehind(move, i / STEPS, at[2])];
      });
      // On a narrow phone the way round the right needle is drawn a little narrower, so that it stays on the screen.
      const xs = line.map(([x]) => x), left = Math.min(...xs), right = Math.max(...xs), fit = move === 'yo' && right > edge ? (edge - left) / (right - left) : 1;
      return [move, fit < 1 ? line.map(([x, y, behind]) => [left + (x - left) * fit, y, behind]) : line];
    }));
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

  /** `other` = a second movement that is just as possible. Then each line says what it is for, not where it goes. */
  draw(move, progress, other) {
    if (!this.routes) return;
    const now = `${move} ${other}`, fresh = now !== this.move;
    this.move = now;
    this.#draw(this.main, move, progress, fresh, !!other);
    if (other) this.#draw(this.other, other, 0, fresh, true);
    if (!fresh) return;
    this.other.all.style.display = other ? '' : 'none';
    this.all.animate([{ opacity: 0 }, { opacity: 0, offset: 0.35 }, { opacity: 1 }], 480); // a breath between two steps
  }

  #draw(line, move, progress, fresh, named) {
    const ahead = this.#ahead(move, progress), end = ahead.at(-1);
    line.casing.setAttribute('d', smoothLine(ahead));
    // Each part starts where the other stops, so the line has no gap. It can go behind more than once.
    const parts = (behind) => {
      const runs = [];
      ahead.forEach((p, i) => {
        const mine = p[2] === behind, after = i > 0 && ahead[i - 1][2] === behind;
        if (mine && !after) runs.push([]);
        if (mine || after) runs.at(-1).push(p);
      });
      return runs.map(smoothLine).join('');
    };
    line.behind.setAttribute('d', parts(true));
    line.front.setAttribute('d', parts(false));
    line.bead.style.transform = place(ahead[0]);

    if (!fresh) return;
    const route = this.routes[move];
    const from = route.findLast((p) => Math.hypot(end[0] - p[0], end[1] - p[1]) > 12) ?? route[0];
    const turn = Math.atan2(end[1] - from[1], end[0] - from[0]) * 180 / Math.PI;
    line.head.setAttribute('transform', `translate(${at(end)}) rotate(${turn.toFixed(1)})`);

    const beside = named && (move === 'front' || move === 'back'), offset = beside ? [28, 0] : TAG_AT[move], spot = beside ? ahead[0] : end;
    line.tag.textContent = offset ? named ? this.names[move] : this.words[offset[2]] : '';
    if (offset) line.tag.setAttribute('transform', `translate(${at([Math.max(20, spot[0] + offset[0]), spot[1] + offset[1]])})`); // never off the screen
  }

  /** Names of things on the picture, for as long as they are new: { name: [word, x, y] }. */
  call(things) {
    for (const [name, [word, x, y]] of Object.entries(things)) {
      const el = this.called[name] ??= make('text', 'g-tag g-name', this.svg);
      el.textContent = word;
      el.setAttribute('transform', `translate(${at([Math.max(20, x), y])})`);
    }
    for (const [name, el] of Object.entries(this.called)) el.classList.toggle('on', name in things);
  }

  /** The bead runs along the line twice, smaller and paler where it goes behind. Resolves when it is done. */
  beckon(move, progress, still) {
    this.rest();
    if (!this.routes?.[move] || still) return null;
    const ahead = this.#ahead(move, progress), last = ahead.length - 1;
    const frame = (p, offset, seen = 1) => ({ transform: `${place(p)} scale(${p[2] ? 0.75 : 1})`, opacity: seen * (p[2] ? 0.55 : 1), offset });
    this.running = this.bead.animate([
      frame(ahead[0], 0, 0), frame(ahead[0], 0.12), ...ahead.slice(1).map((p, i) => frame(p, 0.12 + 0.63 * ((i + 1) / last))),
      frame(ahead[last], 0.82), frame(ahead[last], 0.92, 0), frame(ahead[last], 1, 0),
    ], { duration: /wrap|over|yo|loop|dip/.test(move) ? 2600 : 1900, iterations: 2 });
    return this.running.finished.catch(() => null); // stopped by a touch
  }

  /** Put the bead back at the start of the line. */
  rest() {
    this.running?.cancel();
    this.running = null;
  }
}
