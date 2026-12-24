// The colours of the yarn. You choose, and this file sees to it that you can still tell which strand lies in front.
// Only sums with colours in here, so it can be tested on its own.
//
// Rows take turns in two colours, so the loop you are making never has the colour of the loop it goes through. What the eye
// needs to tell them apart is a difference in light and dark, not in hue: that also works for someone who is colour-blind.
// Everything is therefore measured in OKLCH, where `l` is how light a colour looks: 0 = black, 1 = white.

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const toLinear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
const toGamma = (v) => (v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055);

export const isHex = (v) => typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v);

/** '#c9563a' → { l, c, h }: how light, how strong, and which hue (in degrees). */
export function oklch(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => toLinear(parseInt(hex.slice(i, i + 2), 16) / 255));
  const [l, m, s] = [0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b, 0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b, 0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b].map(Math.cbrt);
  const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return { l: 0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, c: Math.hypot(A, B), h: ((Math.atan2(B, A) * 180) / Math.PI + 360) % 360 };
}
function linearOf({ l, c, h }) {
  const A = c * Math.cos((h * Math.PI) / 180), B = c * Math.sin((h * Math.PI) / 180);
  const [L, M, S] = [l + 0.3963377774 * A + 0.2158037573 * B, l - 0.1055613458 * A - 0.0638541728 * B, l - 0.0894841775 * A - 1.291485548 * B].map((v) => v ** 3);
  return [4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S, -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S, -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S];
}
/** And back. A colour that no screen can show becomes paler, but stays as light as it was. */
export function hex(colour) {
  const fits = (c) => linearOf({ ...colour, c }).every((v) => v >= -0.0005 && v <= 1.0005);
  let { c } = colour;
  if (!fits(c)) { let lo = 0; for (let i = 0; i < 18; i++) { const mid = (lo + c) / 2; if (fits(mid)) lo = mid; else c = mid; } c = lo; }
  return `#${linearOf({ ...colour, c }).map((v) => Math.round(clamp(toGamma(clamp(v, 0, 1)), 0, 1) * 255).toString(16).padStart(2, '0')).join('')}`;
}

/** The colours of the app, used until you choose others: terracotta for rows knitted by day, marigold by night. */
export const HOUSE = ['#c9563a', '#ffb938'];
/** How light yarn may be. Any darker and it swallows its own shadows, any paler and it has no light left to catch: both look flat. The same by day, on cream, and by night, on dark brown: it stays the same yarn. */
export const RANGE = [0.5, 0.89];
/** So much lighter is one of the two, at least. */
export const GAP = 0.2;
const WELL = 0.24; // and when the game chooses the second one, a little more

/** The basket of colours. The names are in text.js, in the same order. */
export const BASKET = ['#c9563a', '#e2788c', '#a5365a', '#ee8a3c', '#e8bf4a', '#8fae6b', '#2f7d62', '#3f9fa8', '#5b93d6', '#33508f', '#9a7fc7', '#f0e4cd', '#9c6b46', '#8d9096', '#1f1c1e'];

/** The second colour for a yarn, if you leave that to the game: a neighbour on the colour wheel, clearly lighter or darker. */
function partner({ l, c, h }) {
  const [lo, hi] = RANGE;
  const up = hi - l >= WELL || hi - l >= l - lo, grey = c < 0.03;
  // Towards yellow when it is lighter, away from it when it is darker, as in sunlight and shade.
  const way = Math.sign(((90 - h + 540) % 360) - 180) || 1;
  return { l: up ? Math.min(hi, l + WELL) : Math.max(lo, l - WELL), c: grey ? c : clamp(c * (up ? 0.85 : 0.95), 0.05, 0.15), h: grey ? h : h + way * (up ? 28 : -18) };
}

/** Needles that stand out from the yarn, and from what is behind them: the look's own, unless one of the yarns is too much like it. */
export const WOODS = { walnut: '#6b3d2b', blush: '#e6b0a1', steel: '#8ea3b4', bamboo: '#d9b25c', teal: '#2c6e6a', ink: '#3b4a6b' };
const WOOD = { day: ['walnut', 'teal', 'steel', 'ink', 'bamboo'], night: ['blush', 'bamboo', 'steel'] };
const HOOKS = ['#4f8f86', '#8a5a9c', '#c0603f'];
const lab = (colour) => { const { l, c, h } = oklch(colour); return [l, c * Math.cos((h * Math.PI) / 180), c * Math.sin((h * Math.PI) / 180)]; };
/** How different do two colours look? 0.1 is easy to see, 0.02 hardly. */
export const apart = (a, b) => { const [p, q] = [lab(a), lab(b)]; return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
const nearest = (one, yarns) => Math.min(...yarns.map((yarn) => apart(one, yarn)));
const CLEAR = 0.14;

/** Yarn that is not being worked is quieter: by day a paler yarn, by night it sinks into the dark. This is what it goes towards, for each look. */
const QUIET = { day: '#f3e2c8', night: '#41281f' };
/** The same for a colour of your own, but of its own hue, or blue would turn to mud. Dark yarn does not sink as far: it would be gone. */
function quiet({ l, c, h }, look) {
  const to = oklch(QUIET[look]).l;
  return hex({ l: look === 'day' ? to : to + 0.8 * Math.max(0, 0.62 - l), c: Math.min(c * 0.4, 0.05), h });
}
/** The same for loops that were cast on with a long tail. By day they are darker yarn, and going towards cream that would turn grey. */
const quietCasting = (casting, look, other) => { const { c, h } = oklch(casting); return look === 'day' ? hex({ l: 0.76, c: Math.min(c, 0.1), h }) : other; };

/**
 * What everything is dyed for the yarn you chose, by 'day' or by 'night'. `chosen` = { main, second }, or null for the colours of
 * the app; without a `second` one, the game chooses it.
 * Returns { yarns: the two colours, quiet: what they go towards when they rest, casting: the loop being cast on, made: what that one goes towards when it rests, wood, hook, swatches: the yarns as they come out under the light,
 * note: what had to be changed: 'lighter' | 'darker' | 'apart' | null }.
 */
export function outfit(chosen, look) {
  const [lo, hi] = RANGE, [own] = WOOD[look], day = look === 'day';
  if (!chosen || (chosen.main === HOUSE[0] && !chosen.second)) return { yarns: HOUSE, quiet: [QUIET[look], QUIET[look]], casting: day ? '#7c2a19' : '#ffb48f', made: quietCasting('#7c2a19', look, QUIET[look]), wood: own, hook: HOOKS[0], swatches: ['#B1492C', '#F0AE2B'], note: null };
  const a = oklch(chosen.main), asked = a.l;
  a.l = clamp(a.l, lo, hi);
  let note = a.l > asked + 0.02 ? 'lighter' : a.l < asked - 0.02 ? 'darker' : null, b;
  if (chosen.second) {
    b = oklch(chosen.second);
    b.l = clamp(b.l, lo, hi);
    const gap = Math.abs(a.l - b.l);
    if (gap < GAP) { // both give way, and whichever was lighter stays so
      const [dark, light] = a.l <= b.l ? [a, b] : [b, a], middle = clamp((a.l + b.l) / 2, lo + GAP / 2, hi - GAP / 2);
      dark.l = middle - GAP / 2;
      light.l = middle + GAP / 2;
      note = 'apart';
    }
  } else {
    b = partner(a);
    const short = GAP - Math.abs(a.l - b.l); // in the middle there may be too little room on either side: then the first one gives way a little
    if (short > 0) a.l += Math.sign(a.l - b.l) * short;
  }
  const yarns = [a, b].map(hex);
  // The loop being cast on is the same yarn as the one it comes from, so it is drawn darker by day and paler at night, until it is on the needle.
  const casting = hex(look === 'day' ? { ...a, l: a.l > 0.6 ? a.l - 0.22 : a.l - 0.17 } : { ...a, l: a.l < 0.76 ? a.l + 0.2 : a.l - 0.24, c: a.c * 0.8 });
  const order = WOOD[look], wood = order.find((name) => nearest(WOODS[name], yarns) >= CLEAR) ?? order.reduce((best, name) => (nearest(WOODS[name], yarns) > nearest(WOODS[best], yarns) ? name : best));
  const hook = HOOKS.reduce((best, one) => (nearest(one, yarns) > nearest(best, yarns) + (best === HOOKS[0] ? 0.05 : 0) ? one : best));
  return { yarns, quiet: [a, b].map((one) => quiet(one, look)), casting, made: quietCasting(casting, look, quiet(a, look)), wood, hook, swatches: yarns.map(underLight), note };
}

/** Under the lamp of the picture a yarn comes out a little deeper than its dye. */
export const underLight = (colour) => { const { l, c, h } = oklch(colour); return hex({ l: l * 0.94, c: c * 0.97, h }); };

/** Can this be what was chosen? */
export const areColours = (v) => !!v && typeof v === 'object' && isHex(v.main) && (v.second === undefined || v.second === null || isHex(v.second));
