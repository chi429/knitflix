// Charts on paper, for testing scan.js: drawn here, with everything that goes wrong in a photo. Turned, seen from the side, a page that is not flat,
// dark on one side, grainy, with words round it. In the browser:  (await import('/play/tools/paper-chart.js')).give(DIAMOND, { ... })  puts one in the open sheet.
import { fit, place } from '../src/scan.js';

const noise = (seed) => { let s = seed; return () => (s = (s * 16807) % 2147483647) / 2147483647; };

/** Draw a chart, given as text, on a sheet of paper. `corners`: where its four corners lie. */
export function photo(rows, { width = 900, height = 900, corners, line = 0.055, ink = 0.15, lineInk = 0.45, bold = 0, grain = 0, shade = 0, blur = 1, words = false, curl = 0, colours = null } = {}) {
  const wide = rows[0].length, tall = rows.length, m = 0.12;
  corners ??= [[width * m, height * m], [width * (1 - m), height * m], [width * (1 - m), height * (1 - m)], [width * m, height * (1 - m)]];
  const pairs = [[0, 0], [wide, 0], [wide, tall], [0, tall]], back = fit(pairs.map(([u, v], i) => [...corners[i], u, v])); // from the picture to the chart
  const seg = (x, y, ax, ay, bx, by) => { const t = Math.min(1, Math.max(0, ((x - ax) * (bx - ax) + (y - ay) * (by - ay)) / ((bx - ax) ** 2 + (by - ay) ** 2))); return Math.hypot(x - ax - t * (bx - ax), y - ay - t * (by - ay)); };
  const signs = {
    '|': (x, y) => seg(x, y, 0.5, 0.25, 0.5, 0.75) < 0.05, '-': (x, y) => seg(x, y, 0.25, 0.5, 0.75, 0.5) < 0.05, '.': (x, y) => Math.hypot(x - 0.5, y - 0.5) < 0.16,
    '/': (x, y) => seg(x, y, 0.25, 0.78, 0.75, 0.22) < 0.05, '\\': (x, y) => seg(x, y, 0.25, 0.22, 0.75, 0.78) < 0.05,
    o: (x, y) => Math.abs(Math.hypot(x - 0.5, y - 0.5) - 0.25) < 0.05, x: (x, y) => Math.min(seg(x, y, 0.25, 0.25, 0.75, 0.75), seg(x, y, 0.25, 0.75, 0.75, 0.25)) < 0.05,
  };
  const light = (px, py) => {
    const [u, v] = place(back, px, py + curl * Math.sin((px / width) * Math.PI)); // the page of a book is not flat
    if (words && v < -0.6 && v > -1.4 && u > 0 && u < wide) return (Math.floor(u * 5) * 7) % 3 ? 0.96 : 0.3; // a title over the chart
    if (words && u > wide + 0.3 && u < wide + 0.9 && v > 0 && v < tall) return Math.abs((v % 1) - 0.5) < 0.25 && Math.floor(u * 9) % 2 ? 0.3 : 0.96; // and numbers beside it
    if (u < -line / 2 || v < -line / 2 || u > wide + line / 2 || v > tall + line / 2) return 0.96;
    const [nu, nv] = [Math.round(u), Math.round(v)], thick = (n) => line * (bold && n % bold === 0 ? 1.8 : 1) / 2;
    if (Math.abs(u - nu) < thick(nu) || Math.abs(v - nv) < thick(nv)) return lineInk;
    const [c, r] = [Math.floor(u), Math.floor(v)], what = rows[r]?.[c];
    if (what === '#') return colours?.['#'] ?? 0.2;
    return signs[what]?.(u - c, v - r) ? ink : 0.96;
  };
  const rnd = noise(31), data = new Uint8ClampedArray(width * height * 4), n = blur + 1;
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    let s = 0;
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) s += light(x + (i + 0.5) / n, y + (j + 0.5) / n);
    const v = (s / n / n) * (1 - shade * (x / width) * 0.7 - shade * (y / height) * 0.3) + (rnd() + rnd() - 1) * grain;
    data.set([v * 255, v * 250, v * 240, 255], (y * width + x) * 4);
  }
  return { data, width, height };
}

export const DIAMOND = ['|||||||||', '||||-||||', '|||-|-|||', '||-|||-||', '|-|||||-|', '||-|||-||', '|||-|-|||', '||||-||||', '|||||||||', '|||||||||'];
export const DOTS = ['          ', ' .  .  .  ', '          ', '. .. .. ..', '          ', '    ..    ', '   .  .   ', '    ..    '];
export const LACE = ['           ', ' o/  o/  / ', '           ', '  o/ \\o   x', '           ', '   o/ \\o   ', '           '];
export const HEART = ['         ', ' ##   ## ', '#### ####', '#########', '#########', ' ####### ', '  #####  ', '   ###   ', '    #    ', '         '];
/** Four corners, turned by so many degrees. */
export const turned = (deg, width = 900, height = 900, size = 0.36) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([x, y]) => { const a = (deg * Math.PI) / 180; return [width / 2 + (x * Math.cos(a) - y * Math.sin(a)) * width * size, height / 2 + (x * Math.sin(a) + y * Math.cos(a)) * height * size]; });

/** As if somebody had chosen this photo. */
export async function give(rows, how) {
  const { data, width, height } = photo(rows, how), canvas = Object.assign(document.createElement('canvas'), { width, height }), input = document.querySelector('.book input[type=file]'), files = new DataTransfer();
  canvas.getContext('2d').putImageData(new ImageData(data, width, height), 0, 0);
  files.items.add(new File([await new Promise((done) => { canvas.toBlob(done, 'image/jpeg', 0.7); })], 'chart.jpg', { type: 'image/jpeg' }));
  input.files = files.files;
  input.dispatchEvent(new Event('change'));
}
