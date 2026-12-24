// Reads a knitting chart from a picture: a photo of a book, a scan or a screenshot. Everything happens on this device.
// Plain sums on pixels, no page and no canvas in here, so it can be tested on its own.
//
//   1  findGrid()   where are the lines, and how does the paper lie? A grid { H, columns, rows, bend }, or null when there is none to be found
//   2  readCells()  what is drawn in each square? Squares that look the same come in one group, with a guess what it means
//
// A picture is { data: RGBA, width, height }, as canvas gives it. `H`, the lattice, takes (column, row) of a crossing to a point in the picture,
// as if the paper were flat, and `bend` says for each crossing how far it is from there. Columns count from the left, rows from the top.

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const median = (list) => { const s = Float32Array.from(list).sort(); return s.length ? s[s.length >> 1] : 0; };
const share = (list, p) => { const s = Float32Array.from(list).sort(); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : 0; };

// ── FROM SQUARES TO THE PICTURE ─────────────────────────────────────────────

export const place = (H, u, v) => { const w = H[6] * u + H[7] * v + 1; return [(H[0] * u + H[1] * v + H[2]) / w, (H[3] * u + H[4] * v + H[5]) / w]; };
/** Solve A x = b, for a few unknowns. */
function solve(A, b) {
  const n = b.length, M = A.map((row, i) => [...row, b[i]]);
  for (let i = 0; i < n; i++) {
    let best = i;
    for (let r = i + 1; r < n; r++) if (Math.abs(M[r][i]) > Math.abs(M[best][i])) best = r;
    [M[i], M[best]] = [M[best], M[i]];
    if (Math.abs(M[i][i]) < 1e-12) return null;
    for (let r = 0; r < n; r++) if (r !== i) { const f = M[r][i] / M[i][i]; if (f) for (let c = i; c <= n; c++) M[r][c] -= f * M[i][c]; }
  }
  return M.map((row, i) => row[n] / row[i]);
}
/** The lattice that fits these pairs best: [[column, row, x, y], ...], four or more. */
export function fit(pairs) {
  const mean = (i) => pairs.reduce((s, p) => s + p[i], 0) / pairs.length;
  const [mu, mv, mx, my] = [0, 1, 2, 3].map(mean), size = (i, m) => pairs.reduce((s, p) => s + Math.abs(p[i] - m), 0) / pairs.length || 1;
  const [su, sv, sp] = [size(0, mu), size(1, mv), Math.max(size(2, mx), size(3, my))]; // in the middle and of size 1, or the sums lose their precision
  const A = Array.from({ length: 8 }, () => new Array(8).fill(0)), b = new Array(8).fill(0);
  for (const [cu, cv, cx, cy] of pairs) {
    const u = (cu - mu) / su, v = (cv - mv) / sv, x = (cx - mx) / sp, y = (cy - my) / sp;
    for (const [row, to] of [[[u, v, 1, 0, 0, 0, -u * x, -v * x], x], [[0, 0, 0, u, v, 1, -u * y, -v * y], y]]) {
      for (let i = 0; i < 8; i++) { b[i] += row[i] * to; for (let j = 0; j < 8; j++) A[i][j] += row[i] * row[j]; }
    }
  }
  const h = solve(A, b);
  if (!h) return null;
  // And back to where it was.
  const N = [[h[0], h[1], h[2]], [h[3], h[4], h[5]], [h[6], h[7], 1]], T = [[1 / su, 0, -mu / su], [0, 1 / sv, -mv / sv], [0, 0, 1]], P = [[sp, 0, mx], [0, sp, my], [0, 0, 1]];
  const times = (a, c) => a.map((row) => [0, 1, 2].map((j) => row[0] * c[0][j] + row[1] * c[1][j] + row[2] * c[2][j]));
  const R = times(times(P, N), T).flat();
  return R.slice(0, 8).map((v) => v / R[8]);
}
/** The lattice for a chart of `columns` x `rows` squares between four corners: top left, top right, bottom right, bottom left. */
export const between = ([a, b, c, d], columns, rows) => fit([[0, 0, ...a], [columns, 0, ...b], [columns, rows, ...c], [0, rows, ...d]]);

// ── 1  THE LINES ────────────────────────────────────────────────────────────

const LARGE = 1000; // the picture is made this small to look for lines
/** How light each point is, 0..1, `step` times smaller. */
export function greyOf({ data, width, height }, step = 1) {
  const w = Math.floor(width / step), h = Math.floor(height / step), out = new Float32Array(w * h);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    let sum = 0, n = 0;
    const [x0, x1, y0, y1] = [Math.floor(x * step), Math.max(Math.floor(x * step) + 1, Math.floor((x + 1) * step)), Math.floor(y * step), Math.max(Math.floor(y * step) + 1, Math.floor((y + 1) * step))];
    for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) { const i = (yy * width + xx) * 4; sum += 0.3 * data[i] + 0.59 * data[i + 1] + 0.11 * data[i + 2]; n++; }
    out[y * w + x] = sum / n / 255;
  }
  return { v: out, w, h };
}
/** How much does each point look like a thin line, dark or light, that runs along x (`along` = 0) or along y (1)? */
function lineness({ v, w, h }, along) {
  const out = new Float32Array(w * h), step = along ? 1 : w, most = 0.35;
  for (let y = 10; y < h - 10; y++) for (let x = 10; x < w - 10; x++) {
    const i = y * w + x, here = v[i];
    let best = 0;
    for (const [d, on] of [[2, 3], [4, 6], [7, 10]]) { // both sides must be different from it, also a little further on: the edge of a dark square is no line, nor is the white between two lines
      const a = v[i - d * step] - here, b = v[i + d * step] - here, c = v[i - on * step] - here, e = v[i + on * step] - here;
      if (a > 0 ? b > 0 && c > 0 && e > 0 : a < 0 && b < 0 && c < 0 && e < 0) best = Math.max(best, Math.min(Math.abs(a), Math.abs(b), Math.abs(c), Math.abs(e)));
    }
    out[i] = Math.max(0, Math.min(most, best) - 0.02);
  }
  return out;
}

/** The same, and the border between a light and a dark square as well, where no line can be seen: it is weaker, so that a line that is there wins. */
function edges({ v, w, h }, along, R) {
  const out = Float32Array.from(R), step = along ? 1 : w;
  for (let y = 10; y < h - 10; y++) for (let x = 10; x < w - 10; x++) {
    const i = y * w + x, border = Math.min(0.12, 0.25 * Math.abs(v[i - 2 * step] - v[i + 2 * step])) - 0.03;
    if (border <= out[i]) continue;
    let line = 0;
    for (let d = -7; d <= 7; d++) line = Math.max(line, R[i + d * step]);
    if (line < 0.05) out[i] = border;
  }
  return out;
}

/**
 * Where do lines run along one direction, leaning by `lean` (sideways per point)? It counts how much of a stretch is covered, not how black it is:
 * a line goes on and on, and the signs in the squares, one above the other, leave gaps.
 */
function profile(R, w, h, along, lean) {
  const [across, length] = along ? [w, h] : [h, w], out = new Float32Array(across), run = Math.max(24, Math.round(length / 7));
  const ring = new Float32Array(run);
  for (let q = 0; q < across; q++) {
    let sum = 0, total = 0;
    ring.fill(0);
    for (let p = 0; p < length; p++) {
      const at = Math.round(q + (p - length / 2) * lean), value = at < 0 || at >= across ? 0 : Math.min(1, R[along ? p * w + at : at * w + p] / 0.05), k = p % run;
      sum += value - ring[k];
      ring[k] = value;
      total += Math.max(0, sum / run - 0.6) ** 2;
    }
    out[q] = total / length;
  }
  return out;
}

/** Which way do the lines run, how far are they apart, and where do they lie? { lean, pitch, first, clear: how much they stand out }, or null. */
function comb(R, w, h, along) {
  let best = null;
  const sharp = (lean) => { const p = profile(R, w, h, along, lean); let s = 0; for (const v of p) s += v * v; return { lean, p, s }; };
  for (let a = -10; a <= 10; a++) { const one = sharp(Math.tan((a * Math.PI) / 180)); if (!best || one.s > best.s) best = one; }
  for (const d of [0.5, 0.25]) for (const way of [-1, 1]) { const one = sharp(best.lean + (way * d * Math.PI) / 180); if (one.s > best.s) best = one; }
  const n = best.p.length, line = new Float32Array(n);
  let top = 0;
  for (let i = 1; i < n - 1; i++) { line[i] = Math.sqrt(Math.sqrt((best.p[i - 1] + 2 * best.p[i] + best.p[i + 1]) / 4)); top = Math.max(top, line[i]); }
  if (top < 0.1) return null;
  const low = share(line, 0.3);
  for (let i = 0; i < n; i++) line[i] = Math.max(0, line[i] - low);
  // The same pattern again, so many points further on.
  const most = Math.floor(n / 3), again = new Float32Array(most + 1);
  for (let lag = 5; lag <= most; lag++) { let s = 0, a = 0, b = 0; for (let i = 0; i + lag < n; i++) { s += line[i] * line[i + lag]; a += line[i] ** 2; b += line[i + lag] ** 2; } again[lag] = s / (Math.sqrt(a * b) || 1); }
  const peaks = [];
  for (let lag = 6; lag < most; lag++) if (again[lag] >= again[lag - 1] && again[lag] > again[lag + 1]) peaks.push(lag);
  if (!peaks.length) return null;
  const height = Math.max(...peaks.map((lag) => again[lag]));
  let pitch = peaks.find((lag) => again[lag] > 0.62 * height);
  // Short strokes in the middle of the squares look like lines halfway. Then twice as far fits clearly better.
  const near = (lag) => peaks.filter((l) => Math.abs(l - lag) <= Math.max(2, lag * 0.06)).sort((a, b) => again[b] - again[a])[0];
  const twice = near(2 * pitch);
  if (twice && again[twice] > again[pitch] * 1.12) pitch = twice;
  // Finer: the comb that catches the most.
  let fine = null;
  for (let p = pitch - 1; p <= pitch + 1; p += 0.05) for (let first = 0; first < p; first += 0.5) {
    let s = 0, c = 0;
    for (let q = first; q < n - 1; q += p) { const i = Math.floor(q), t = q - i; s += line[i] * (1 - t) + line[i + 1] * t; c++; }
    s /= Math.sqrt(c);
    if (!fine || s > fine.s) fine = { s, pitch: p, first };
  }
  // Lines far apart stand out from what is between them. In a picture of a carpet they do not.
  const mean = line.reduce((a, b) => a + b, 0) / n, there = fine.s / Math.sqrt(Math.max(1, (n - fine.first) / fine.pitch));
  return there > 1.5 * mean ? { lean: best.lean, pitch: fine.pitch, first: fine.first, clear: there / mean } : null;
}

/**
 * The grid of the chart: { H, columns, rows, bend }, or null. Starts from one crossing in the middle and walks from crossing to crossing,
 * so the paper may lie askew, or be seen from the side.
 */
export function findGrid(picture) {
  const step = Math.max(1, Math.max(picture.width, picture.height) / LARGE), grey = greyOf(picture, step), { w, h } = grey;
  const thin = [lineness(grey, 0), lineness(grey, 1)], across = edges(grey, 0, thin[0]), down = edges(grey, 1, thin[1]);
  // Seen from the side, lines are nowhere near parallel over the whole picture, but they are in a part of it. Begin with the part where they are clearest.
  const parts = [[0, 0, 1], [0.25, 0.25, 0.5], [0.05, 0.05, 0.5], [0.45, 0.05, 0.5], [0.05, 0.45, 0.5], [0.45, 0.45, 0.5]].map(([left, top, size]) => {
    const part = { x: Math.round(left * w), y: Math.round(top * h), w: Math.floor(size * w), h: Math.floor(size * h) };
    const [rows, columns] = thin.map((R, along) => { const cut = new Float32Array(part.w * part.h); for (let y = 0; y < part.h; y++) cut.set(R.subarray((part.y + y) * w + part.x, (part.y + y) * w + part.x + part.w), y * part.w); return comb(cut, part.w, part.h, along); });
    return rows && columns && { ...part, rows, columns };
  }).filter(Boolean).sort((a, b) => Math.min(b.rows.clear, b.columns.clear) - Math.min(a.rows.clear, a.columns.clear));
  for (const part of parts.slice(0, 4)) for (let round = 0; round < 3; round++) {
    const found = lattice(across, down, w, h, step, part);
    if (!found) break;
    if (found.H) return found;
    part.columns.pitch *= found.i;
    part.rows.pitch *= found.j;
  }
  return null;
}
/** The grid with about these distances: the one from findGrid(), or { i, j } when these turn out to be twice too small (2) or too large (0.5). */
function lattice(across, down, w, h, step, { columns, rows, ...part }) {
  const at = (R, x, y) => { const i = Math.round(x), j = Math.round(y); return i < 0 || j < 0 || i >= w || j >= h ? 0 : R[j * w + i]; };
  /** Along a line that may be a point off: the best of three. */
  const near = (R, x, y, dx, dy) => Math.max(at(R, x, y), at(R, x + dx, y + dy), at(R, x - dx, y - dy));
  /** How much of a line runs from here, to (ax, ay)? The middle one of its points, so that one stroke across does not count. */
  const arm = (R, x, y, ax, ay, dx, dy) => { let s = 0; for (let i = 1; i <= 8; i++) s += Math.min(0.2, near(R, x + (ax * i) / 9, y + (ay * i) / 9, dx, dy)); return s / 8; };
  const arms = (x, y, a, b) => [arm(across, x, y, a[0], a[1], 0, 1), arm(across, x, y, -a[0], -a[1], 0, 1), arm(down, x, y, b[0], b[1], 1, 0), arm(down, x, y, -b[0], -b[1], 1, 0)];
  const add = (l) => l[0] + l[1] + l[2] + l[3];
  /** The best crossing close by, and which way its lines run there: { x, y, l, a, b }. */
  const settle = (x, y, a, b, reach) => {
    let best = null;
    const look = (far, by) => {
      const [cx, cy] = best ? [best.x, best.y] : [x, y];
      for (let dy = -far; dy <= far; dy += by) for (let dx = -far; dx <= far; dx += by) { const l = arms(cx + dx, cy + dy, a, b), s = add(l) - 0.004 * (Math.hypot(cx + dx - x, cy + dy - y) / reach); if (!best || s > best.s) best = { x: cx + dx, y: cy + dy, l, s }; }
    };
    look(reach, Math.max(1, reach / 4));
    for (let round = 0; round < 2; round++) {
      let [ta, tb, most] = [0, 0, -1];
      for (let t = -0.06; t < 0.07; t += 0.03) { const s = add(arms(best.x, best.y, [a[0], a[1] + t * a[0]], b)) - 0.01 * Math.abs(t); if (s > most) [ta, most] = [t, s]; }
      most = -1;
      for (let t = -0.06; t < 0.07; t += 0.03) { const s = add(arms(best.x, best.y, a, [b[0] + t * b[1], b[1]])) - 0.01 * Math.abs(t); if (s > most) [tb, most] = [t, s]; }
      a = [a[0], a[1] + ta * a[0]];
      b = [b[0] + tb * b[1], b[1]];
      best.s = -1;
      look(round ? 1 : 2, round ? 0.5 : 1);
    }
    return { ...best, a, b };
  };
  // One step to the right, and one step down.
  const A = [columns.pitch, columns.pitch * rows.lean], B = [rows.pitch * columns.lean, rows.pitch];
  // Begin where the crossings are clearest.
  let seed = null;
  for (let j = 0; j * rows.pitch < 2 * part.h; j++) for (let i = 0; i * columns.pitch < 2 * part.w; i++) {
    const v = columns.first + (i * columns.pitch) / 2, u = rows.first + (j * rows.pitch) / 2; // where the two lines cross; halfway as well, to be sure
    const x = part.x + v + (u - part.h / 2) * columns.lean, y = part.y + u + (v - part.w / 2) * rows.lean;
    if (x < 0.1 * w || x > 0.9 * w || y < 0.1 * h || y > 0.9 * h) continue;
    const l = arms(x, y, A, B), s = Math.min(...l) + 0.2 * add(l);
    if (!seed || s > seed.s) seed = { x, y, s };
  }
  if (!seed) return null;
  const start = settle(seed.x, seed.y, A, B, Math.min(A[0], B[1]) * 0.25), enough = Math.max(0.006, 0.3 * median(start.l));
  // On the edge of the chart a crossing has three arms, in its corner two.
  const crossing = ({ l: [right, left, below, above] }) => Math.max(right, left) >= enough && Math.max(below, above) >= enough;
  // Between the words of a text there are lines too. They do not lie as far apart, and lean any way.
  const likely = ({ a, b }) => [a[0] / A[0], b[1] / B[1]].every((v) => v > 0.6 && v < 1.6) && Math.abs(a[1] / a[0] - rows.lean) < 0.2 && Math.abs(b[0] / b[1] - columns.lean) < 0.2;
  // Round a text the count could go wrong, and come back into the chart with it. So one place is only one crossing.
  const room = 0.4 * Math.min(A[0], B[1]), places = new Map(), taken = ({ x, y }, put) => {
    const [p, q] = [Math.floor(x / room), Math.floor(y / room)];
    for (let k = -1; k <= 1; k++) for (let l = -1; l <= 1; l++) { const other = places.get(`${p + k} ${q + l}`); if (other && Math.hypot(other.x - x, other.y - y) < room) return true; }
    if (put) places.set(`${p} ${q}`, { x, y });
    return false;
  };
  taken(start, true);
  const known = new Map([['0 0', { ...start, i: 0, j: 0 }]]), queue = [known.get('0 0')];
  while (queue.length && known.size < 20000) {
    const n = queue.shift();
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const key = `${n.i + di} ${n.j + dj}`;
      if (known.has(key)) continue;
      const way = di ? n.a : n.b, sign = di + dj, next = settle(n.x + way[0] * sign, n.y + way[1] * sign, n.a, n.b, Math.max(1.5, Math.hypot(...way) * 0.2));
      const [right, left, below, above] = next.l, came = di > 0 ? left : di < 0 ? right : dj > 0 ? above : below; // the arm along which we came has to be there
      const went = [(next.x - n.x) * sign, (next.y - n.y) * sign], longer = (di ? went[0] : went[1]) / (di ? way[0] : way[1]), node = { ...next, i: n.i + di, j: n.j + dj };
      if (di) node.a = next.a.map((v) => v * (0.5 + 0.5 * longer)); else node.b = next.b.map((v) => v * (0.5 + 0.5 * longer));
      if (came < enough || longer < 0.8 || longer > 1.25 || !crossing(next) || !likely(node) || taken(node, true)) continue;
      known.set(key, node);
      queue.push(node);
    }
  }
  let nodes = [...known.values()];
  if (nodes.length < 9) return null;
  // Lines of text round the chart may have been taken along: a row or a column counts when most of it is there.
  const count = (key) => { const m = new Map(); for (const n of nodes) m.set(n[key], (m.get(n[key]) ?? 0) + 1); return m; };
  const stretch = (m) => { const full = share([...m.values()], 0.8) * 0.5, has = (k) => (m.get(k) ?? 0) >= full, there = [...m.keys()].filter(has).sort((a, b) => a - b); let lo = there[there.length >> 1], hi = lo; while (has(lo - 1)) lo--; while (has(hi + 1)) hi++; return [lo, hi]; };
  let [i0, i1] = stretch(count('i')), [j0, j1] = stretch(count('j')), H = null, sheet = null;
  const inside = () => nodes.filter((n) => n.i >= i0 && n.i <= i1 && n.j >= j0 && n.j <= j1);
  /** Where should this crossing be? */
  const spot = (i, j) => { const [x, y] = place(H, i, j); if (!sheet) return [x, y]; const [p, q] = sheet(clamp(i, i0, i1) - i0, clamp(j, j0, j1) - j0); return [x + p, y + q]; };
  /** A flat sheet that fits the crossings, without the ones that are far off, and how the paper bends away from it. */
  const flat = () => {
    let use = inside();
    for (let round = 0; round < 3; round++) {
      if (i1 - i0 < 2 || j1 - j0 < 2 || use.length < 6) return false;
      H = fit(use.map((n) => [n.i, n.j, n.x, n.y]));
      if (!H) return false;
      const off = (n) => { const [x, y] = place(H, n.i, n.j); return Math.hypot(x - n.x, y - n.y); }, most = Math.max(1.5, 2.5 * median(use.map(off)));
      use = inside().filter((n) => off(n) <= most);
    }
    sheet = curve(inside().map((n) => { const [x, y] = place(H, n.i, n.j); return [n.i - i0, n.j - j0, n.x - x, n.y - y]; }), i1 - i0, j1 - j0, Math.min(columns.pitch, rows.pitch));
    // A sheet of paper in a photo is not folded, and does not reach to the horizon.
    return use.length >= 6 && [[i0 - 1, j0 - 1], [i1, j0 - 1], [i0 - 1, j1], [i1, j1]].every(([i, j]) => {
      const [x, y] = place(H, i, j), [r, d] = [place(H, i + 1, j), place(H, i, j + 1)], [p, q] = [(r[0] - x) / columns.pitch, (d[1] - y) / rows.pitch];
      return p > 0.3 && p < 3 && q > 0.3 && q < 3;
    });
  };
  if (!flat()) return null;
  const seen = new Map();
  /** Now that it is known where every crossing should be: look there, one line further too, for what was missed on the way. */
  const look = () => {
    for (let j = j0 - 1; j <= j1 + 1; j++) for (let i = i0 - 1; i <= i1 + 1; i++) {
      const old = seen.get(`${i} ${j}`) ?? known.get(`${i} ${j}`), [x, y] = spot(i, j), [r, d] = [spot(i + (i < i1 ? 1 : -1), j), spot(i, j + (j < j1 ? 1 : -1))], a = (i < i1 ? [r[0] - x, r[1] - y] : [x - r[0], y - r[1]]), b = (j < j1 ? [d[0] - x, d[1] - y] : [x - d[0], y - d[1]]);
      const close = old && Math.hypot(old.x - x, old.y - y) < 0.2 * Math.min(Math.hypot(...a), Math.hypot(...b)), node = close ? old : settle(x, y, a, b, Math.max(1.5, Math.hypot(...a) * 0.12));
      if (close || crossing(node)) seen.set(`${i} ${j}`, { ...node, i, j }); else seen.delete(`${i} ${j}`);
    }
    nodes = [...seen.values()];
  };
  /** How much of a line is there, from the first crossing to the last? */
  const whole = (key, k, beside = 0) => {
    const [other, from, to, R, dx, dy] = key === 'i' ? ['j', j0, j1, down, 1, 0] : ['i', i0, i1, across, 0, 1];
    let s = 0;
    for (let n = from; n < to; n++) {
      const [p, q] = [n, n + 1].map((o) => { const node = seen.get(key === 'i' ? `${k} ${o}` : `${o} ${k}`); return node && !beside ? [node.x, node.y] : spot(...(key === 'i' ? [k + beside, o] : [o, k + beside])); });
      for (let t = 1; t < 10; t++) s += near(R, p[0] + ((q[0] - p[0]) * t) / 10, p[1] + ((q[1] - p[1]) * t) / 10, dx, dy) > 0.5 * enough ? 1 : 0;
    }
    return s / 9 / (to - from);
  };
  /** And of the lines that cross between this line and the next one? Beside a column of numbers there are none. */
  const crossed = (key, k) => {
    const [from, to, R, dx, dy] = key === 'i' ? [j0, j1, across, 0, 1] : [i0, i1, down, 1, 0];
    let s = 0;
    for (let n = from; n <= to; n++) for (let t = 1; t < 10; t++) s += near(R, ...spot(...(key === 'i' ? [k + t / 10, n] : [n, k + t / 10])), dx, dy) > 0.5 * enough ? 1 : 0;
    return s / 9 / (to - from + 1);
  };
  for (let round = 0; round < 100; round++) { // it grows as long as there are more lines
    look();
    const usual = (key, lo, hi) => {
      const each = Array.from({ length: hi - lo + 1 }, (_, k) => whole(key, lo + k)), [none, halfway] = [0.27, 0.5].map((beside) => median(each.slice(1).map((_, k) => whole(key, lo + k, beside)))), line = median(each), [even, odd] = [0, 1].map((p) => median(each.filter((_, k) => k % 2 === p)));
      return { least: none + 0.5 * (line - none), by: halfway > none + 0.85 * (line - none) ? 0.5 : hi - lo > 3 && Math.min(even, odd) < none + 0.85 * (Math.max(even, odd) - none) ? 2 : 1 };
    };
    const i = usual('i', i0, i1), j = usual('j', j0, j1), was = `${i0} ${i1} ${j0} ${j1}`;
    if (i.by !== 1 || j.by !== 1) return { i: i.by, j: j.by };
    /** One line further, if there is one, with lines that cross between. Or else back, to the last one like that. */
    const reach = (key, lo, hi, least) => {
      const between = Array.from({ length: hi - lo + 2 }, (_, k) => crossed(key, lo - 1 + k)), usually = 0.65 * median(between.slice(1, -1)), good = (strip, line) => between[strip - lo + 1] >= usually && whole(key, line) >= least;
      let [a, b] = [lo, hi];
      if (good(lo - 1, lo - 1)) a--; else while (b - a > 2 && !good(a, a)) a++;
      if (good(hi, hi + 1)) b++; else while (b - a > 2 && !good(b - 1, b)) b--;
      return [a, b];
    };
    [[i0, i1], [j0, j1]] = [reach('i', i0, i1, i.least), reach('j', j0, j1, j.least)];
    if (was === `${i0} ${i1} ${j0} ${j1}`) break;
    if (!flat()) return null;
  }
  if (!flat()) return null;
  // Is there really more to see on the lines than next to them? In a picture of something else there is not.
  let on = 0, off = 0;
  for (const n of inside()) for (const [R, u, v] of [[across, 0.5, 0], [down, 0, 0.5]]) for (const t of [-0.3, -0.1, 0.1, 0.3]) for (const s of [0, 0.27, -0.27]) {
    const [x, y] = spot(n.i + u + (u ? t : s), n.j + v + (v ? t : s)), value = Math.max(0, s ? at(R, x, y) : near(R, x, y, u ? 0 : 1, u ? 1 : 0));
    if (s) off += value / 2; else on += value;
  }
  if (on < 2 * off) return null;
  const wide = i1 - i0 + 1, tall = j1 - j0 + 1;
  const corners = [[i0, j0], [i1, j0], [i1, j1], [i0, j1]].map(([i, j]) => place(H, i, j).map((v) => (v + 0.5) * step));
  return { H: between(corners, i1 - i0, j1 - j0), columns: i1 - i0, rows: j1 - j0, bend: sheet && Array.from({ length: wide * tall }, (_, k) => sheet(k % wide, Math.floor(k / wide)).map((v) => v * step)) };
}

/** The page of a book is not flat. A smooth sheet through how far each crossing is from where it would be on a flat one: [[column, row, x, y], ...]. */
function curve(points, columns, rows, pitch) {
  let sheet = null;
  // First roughly, then finer. A crossing that is a whole square off was counted wrongly: it must not pull the sheet along.
  for (const [degree, least, near] of [[2, 20, 0.45], [3, 40, 0.3], [4, 60, 0.3], [4, 60, 0]]) {
    if (points.length < least) break;
    const terms = (u, v) => { const [x, y] = [(2 * u) / columns - 1, (2 * v) / rows - 1], out = []; for (let a = 0; a <= degree; a++) for (let b = 0; a + b <= degree; b++) out.push(x ** a * y ** b); return out; };
    const off = ([u, v, x, y]) => { const [a, b] = sheet?.(u, v) ?? [0, 0]; return Math.hypot(a - x, b - y); }, most = near * pitch || Math.max(0.7, 2.5 * median(points.map(off)));
    const n = terms(0, 0).length, A = Array.from({ length: n }, (_, i) => Array.from({ length: n }, (_, j) => (i === j ? 1e-6 * points.length : 0))), X = new Array(n).fill(0), Y = new Array(n).fill(0);
    for (const p of points) { if (off(p) > most) continue; const [u, v, x, y] = p, t = terms(u, v); for (let i = 0; i < n; i++) { X[i] += t[i] * x; Y[i] += t[i] * y; for (let j = 0; j < n; j++) A[i][j] += t[i] * t[j]; } }
    const [p, q] = [solve(A, X), solve(A, Y)];
    if (!p || !q) break;
    sheet = (u, v) => { const t = terms(u, v); return [p, q].map((c) => t.reduce((sum, value, i) => sum + value * c[i], 0)); };
  }
  return sheet;
}

/** Where is (column, row) of a grid in the picture? */
export function whereabouts({ H, columns, rows, bend }) {
  if (!bend) return (u, v) => place(H, u, v);
  const wide = columns + 1;
  return (u, v) => {
    const [x, y] = place(H, u, v), i = clamp(Math.floor(u), 0, columns - 1), j = clamp(Math.floor(v), 0, rows - 1), s = clamp(u - i, 0, 1), t = clamp(v - j, 0, 1), k = j * wide + i;
    const at = (c) => (bend[k][c] * (1 - s) + bend[k + 1][c] * s) * (1 - t) + (bend[k + wide][c] * (1 - s) + bend[k + wide + 1][c] * s) * t;
    return [x + at(0), y + at(1)];
  };
}

/** How many squares lie between four corners that you put there yourself? { columns, rows }, or null. */
export function countSquares(picture, corners) {
  const [a, b, c, d] = corners, far = (p, q) => Math.hypot(p[0] - q[0], p[1] - q[1]);
  const wide = (far(a, b) + far(d, c)) / 2, tall = (far(a, d) + far(b, c)) / 2, scale = Math.min(1, 900 / Math.max(wide, tall)), w = Math.round(wide * scale), h = Math.round(tall * scale);
  if (w < 40 || h < 40) return null;
  const H = between(corners, w, h), v = new Float32Array(w * h), { data, width, height } = picture;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const [px, py] = place(H, x, y), i = (clamp(Math.round(py), 0, height - 1) * width + clamp(Math.round(px), 0, width - 1)) * 4; v[y * w + x] = (0.3 * data[i] + 0.59 * data[i + 1] + 0.11 * data[i + 2]) / 255; }
  const flat = { v, w, h }, rows = comb(lineness(flat, 0), w, h, 0), columns = comb(lineness(flat, 1), w, h, 1);
  return rows && columns ? { columns: Math.max(1, Math.round(w / columns.pitch)), rows: Math.max(1, Math.round(h / rows.pitch)) } : null;
}

// ── 2  THE SQUARES ──────────────────────────────────────────────────────────

const S = 18, INSET = 0.13; // points across one square, and how much of its edge is left out, where the lines are
const T = 13;               // points across a sign, made as big as fits

/** The signs it knows, each drawn as big as fits. `|` knit, `-` purl, `.` a dot, `o` a ring, `/` and `\` leaning lines, `#` a filled square, and more that only have to be told apart from those. */
const SHAPES = (() => {
  const near = (x, y, [ax, ay, bx, by]) => { const [dx, dy] = [bx - ax, by - ay], t = clamp(((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1), 0, 1); return Math.hypot(x - ax - t * dx, y - ay - t * dy); };
  const lines = (list, thick) => (x, y) => (Math.min(...list.map((l) => near(x, y, l))) < thick ? 1 : 0), all = {
    '|': [[[0, -1, 0, 1]], [0.12, 0.25]], '-': [[[-1, 0, 1, 0]], [0.12, 0.25]], '/': [[[-0.8, 0.85, 0.8, -0.85]], [0.12, 0.22]], '\\': [[[-0.8, -0.85, 0.8, 0.85]], [0.12, 0.22]],
    x: [[[-0.85, -0.85, 0.85, 0.85], [-0.85, 0.85, 0.85, -0.85]], [0.12, 0.2]], '+': [[[0, -1, 0, 1], [-1, 0, 1, 0]], [0.12, 0.2]],
    v: [[[-0.85, -0.9, 0, 0.9], [0, 0.9, 0.85, -0.9]], [0.12, 0.2]], '^': [[[-0.85, 0.9, 0, -0.9], [0, -0.9, 0.85, 0.9]], [0.12, 0.2]],
  };
  const draw = (inside) => { const out = new Float32Array(T * T); for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) for (const sx of [-0.25, 0.25]) for (const sy of [-0.25, 0.25]) out[y * T + x] += inside(((x + 0.5 + sx) / T) * 2 - 1, ((y + 0.5 + sy) / T) * 2 - 1) / 4; return blurred(out); };
  const list = Object.entries(all).flatMap(([name, [strokes, thick]]) => thick.map((t) => [name, draw(lines(strokes, t))]));
  for (const hole of [0.55, 0.7, 0.82]) list.push(['o', draw((x, y) => { const r = Math.hypot(x, y); return r < 1 && r > hole ? 1 : 0; })]);
  list.push(['.', draw((x, y) => (Math.hypot(x, y) < 1 ? 1 : 0))], ['#', draw(() => 1)]);
  return list;
})();
function blurred(v) {
  const out = new Float32Array(T * T);
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) { let s = 0, n = 0; for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) { const k = (dx ? 1 : 2) * (dy ? 1 : 2); n += k; if (x + dx >= 0 && y + dy >= 0 && x + dx < T && y + dy < T) s += k * v[(y + dy) * T + x + dx]; } out[y * T + x] = s / n; }
  return out;
}
const alike = (a, b) => { let ab = 0, aa = 0, bb = 0; for (let i = 0; i < a.length; i++) { ab += a[i] * b[i]; aa += a[i] * a[i]; bb += b[i] * b[i]; } return ab / (Math.sqrt(aa * bb) || 1); };

/** The lines round a square may have come in at its edge: take them away. */
function clean(ink) {
  for (const [from, along, inward] of [[0, 1, S], [(S - 1) * S, 1, -S], [0, S, 1], [S - 1, S, -1]]) {
    const full = (k) => { let n = 0; for (let i = 0; i < S; i++) if (ink[from + i * along + k * inward] > 0.15) n++; return n / S; };
    for (let k = 2; k >= 0; k--) if (full(k) > 0.75 && full(k + 2) < 0.6) { for (let l = 0; l <= Math.min(2, k + 1); l++) for (let i = 0; i < S; i++) ink[from + i * along + l * inward] = 0; break; }
  }
  return ink;
}
/** What is drawn in a square? `ink`: S x S, 0..1. Returns { shape, sure, sign }: '' = nothing, '?' = something else. */
function shapeOf(ink) {
  let total = 0;
  const [across, down] = [new Float32Array(S), new Float32Array(S)];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const v = ink[y * S + x]; total += v; across[x] += v; down[y] += v; }
  if (total < 0.022 * S * S) return { shape: '', sure: clamp((0.022 * S * S - total) / (0.01 * S * S) + 0.4, 0, 1), sign: null };
  // From where to where does it go? Without a stray point.
  const reach = (list) => { let s = 0, lo = 0, hi = S; for (let i = 0; i < S; i++) { s += list[i]; if (s < 0.03 * total) lo = i + 1; if (s <= 0.97 * total) hi = i + 1; } return [lo, Math.min(S, hi + 1)]; };
  const [x0, x1] = reach(across), [y0, y1] = reach(down), size = Math.max(x1 - x0, y1 - y0, 3), cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, sign = new Float32Array(T * T);
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {
    const px = cx + ((x + 0.5) / T - 0.5) * size - 0.5, py = cy + ((y + 0.5) / T - 0.5) * size - 0.5, ix = Math.floor(px), iy = Math.floor(py), fx = px - ix, fy = py - iy;
    const at = (i, j) => (i < 0 || j < 0 || i >= S || j >= S ? 0 : ink[j * S + i]);
    sign[y * T + x] = (at(ix, iy) * (1 - fx) + at(ix + 1, iy) * fx) * (1 - fy) + (at(ix, iy + 1) * (1 - fx) + at(ix + 1, iy + 1) * fx) * fy;
  }
  const soft = blurred(sign), score = {};
  for (const [name, like] of SHAPES) score[name] = Math.max(score[name] ?? 0, alike(soft, like));
  const [[best, much], [, next]] = Object.entries(score).sort((a, b) => b[1] - a[1]);
  // A dot and a filled square mean the same, and a small one is hard to tell from the other.
  const round = best === '.' || best === '#', second = round ? Math.max(...Object.entries(score).filter(([n]) => n !== '.' && n !== '#').map(([, v]) => v)) : next;
  if (much < 0.8) return { shape: '?', sure: 0.5, sign: soft, like: round ? '.' : best };
  return { shape: round ? '.' : best, sure: clamp((much - 0.8) / 0.08, 0, 1) * clamp((much - second) / 0.05, 0, 1), sign: soft };
}

/**
 * What is in each square? From column `left` to `right` and from row `top` to `bottom` of the grid, the last ones not included.
 * Returns { groups, cells }: `cells` a list for each row, from the top, with the number of a group in `groups` and how `sure` that is;
 * a group is { shape, fill: how dark the square itself is, 0..1, colour, count, example: [column, row], means } — see meanings().
 */
export function readCells(picture, grid, { left = 0, top = 0, right = grid.columns, bottom = grid.rows } = {}) {
  const at = whereabouts(grid), { data, width, height } = picture, wide = right - left, tall = bottom - top, squares = [];
  const rgb = [0, 0, 0], look = (x, y) => { // between four points
    const px = clamp(x - 0.5, 0, width - 1.001), py = clamp(y - 0.5, 0, height - 1.001), ix = Math.floor(px), iy = Math.floor(py), fx = px - ix, fy = py - iy, i = (iy * width + ix) * 4, below = width > 1 && height > 1 ? width * 4 : 0;
    for (let c = 0; c < 3; c++) rgb[c] = ((data[i + c] * (1 - fx) + data[i + 4 + c] * fx) * (1 - fy) + (data[i + below + c] * (1 - fx) + data[i + below + 4 + c] * fx) * fy) / 255;
    return rgb;
  };
  for (let r = 0; r < tall; r++) for (let c = 0; c < wide; c++) {
    const light = new Float32Array(S * S), colours = [[], [], []];
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let l = 0;
      const sum = [0, 0, 0];
      for (const q of [0.25, 0.75]) for (const p of [0.25, 0.75]) { look(...at(left + c + INSET + ((x + p) / S) * (1 - 2 * INSET), top + r + INSET + ((y + q) / S) * (1 - 2 * INSET))); for (let k = 0; k < 3; k++) sum[k] += rgb[k] / 4; }
      l = 0.3 * sum[0] + 0.59 * sum[1] + 0.11 * sum[2];
      light[y * S + x] = l;
      const edge = Math.min(x, y, S - 1 - x, S - 1 - y);
      if (edge < 3) for (let k = 0; k < 3; k++) colours[k].push(sum[k]); // the paper: round the sign
    }
    const paper = colours.map(median);
    squares.push({ light, paper, level: 0.3 * paper[0] + 0.59 * paper[1] + 0.11 * paper[2] });
  }
  // White is what the light parts nearby look like: a photo is darker on one side than on the other.
  const brightest = share(squares.map((s) => s.level), 0.95), whites = squares.map((_, n) => {
    const r = Math.floor(n / wide), c = n % wide, list = [];
    for (let y = Math.max(0, r - 4); y <= Math.min(tall - 1, r + 4); y++) for (let x = Math.max(0, c - 4); x <= Math.min(wide - 1, c + 4); x++) list.push(squares[y * wide + x].level);
    return Math.max(share(list, 0.9), 0.55 * brightest);
  });
  const tints = [], strange = [], groups = new Map(), seen = squares.map(({ light, paper, level }, n) => {
    const white = whites[n] || 1, tint = paper.map((v) => Math.min(1.1, v / white)), noise = 0.09;
    let t = tints.findIndex((other) => Math.hypot(...other.at.map((v, k) => v - tint[k])) < 0.2);
    if (t < 0) { t = tints.length; tints.push({ at: tint, n: 1 }); } else { const one = tints[t]; one.n++; one.at = one.at.map((v, k) => v + (tint[k] - v) / one.n); }
    const ink = clean(light.map((v) => clamp((Math.abs(v - level) / white - noise) * 3, 0, 1))), { shape, sure, sign, like } = shapeOf(ink);
    let name = shape;
    if (shape === '?') { // like one of the other strange ones?
      let s = strange.findIndex((other) => alike(other, sign) > 0.86);
      if (s < 0) { s = strange.length; strange.push(sign); }
      name = `?${s}`;
    }
    const key = `${t} ${name}`;
    if (!groups.has(key)) groups.set(key, { shape: name, tint: t, count: 0, sure: -1, example: null, like });
    const group = groups.get(key);
    group.count++;
    if (sure > group.sure) Object.assign(group, { sure, example: [left + (n % wide), top + Math.floor(n / wide)] });
    return { key, sure };
  });
  // A strange sign that is there once or twice is most likely one of the others, badly printed. It says that it is not sure.
  const few = Math.max(2, Math.round(squares.length / 100));
  for (const one of seen) {
    const { shape, tint, count, like } = groups.get(one.key), other = `${tint} ${like}`;
    if (shape[0] === '?' && count <= few && groups.get(other)?.count > few) Object.assign(one, { key: other, sure: 0.2 });
  }
  for (const [key, group] of groups) { group.count = seen.filter((one) => one.key === key).length; if (!group.count) groups.delete(key); }
  const order = [...groups.keys()].sort((a, b) => groups.get(b).count - groups.get(a).count), list = order.map((key) => {
    const { shape, tint, count, example } = groups.get(key), { at: rgb } = tints[tint];
    return { shape, fill: clamp(1 - (0.3 * rgb[0] + 0.59 * rgb[1] + 0.11 * rgb[2]), 0, 1), colour: rgb.map((v) => clamp(v, 0, 1)), count, example };
  });
  meanings(list);
  return { groups: list, cells: Array.from({ length: tall }, (_, r) => seen.slice(r * wide, (r + 1) * wide).map(({ key, sure }) => ({ group: order.indexOf(key), sure }))) };
}

/**
 * What does each group mean, most likely? k, p, / or o, as in own.js, or ? for something the game cannot knit. It has one decrease only, whichever way it leans. There is no one way to draw a
 * chart: an empty square is a knit stitch, unless knit stitches have a sign and purl stitches have none. A chart without signs is made of
 * two colours: then the darker one stands out, as purl stitches do.
 */
export function meanings(groups) {
  const has = (shapes) => groups.some((g) => shapes.includes(g.shape)), signs = groups.some((g) => g.shape !== '');
  const empty = has(['|']) && !has(['-', '.']) ? 'p' : 'k', palest = Math.min(...groups.filter((g) => g.shape === '').map((g) => g.fill), 1);
  for (const g of groups) {
    const dark = g.fill > palest + 0.12;
    g.means = g.shape === '' ? (dark ? (signs ? '?' : 'p') : empty) : { '|': 'k', '-': 'p', '.': 'p', '/': '/', '\\': '/', o: 'o' }[g.shape] ?? '?';
  }
  return groups;
}
