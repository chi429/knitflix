// Your own charts: a sheet over the game. A picture of a chart becomes a chart that can be knitted, in three steps:
//   lay the lines over it  →  see what was read, and put it right  →  how wide?
// The picture is read on this device (scan.js) and forgotten afterwards. Only the chart is kept.
import { findGrid, readCells, countSquares, between, whereabouts, place } from './scan.js';
import { knittable, withBackRows, chartOf, widths, WIDEST, TALLEST } from './own.js';
import { learn } from './stitches.js';
import { chartIcon } from './chart.js';
import * as store from './store.js';

const LARGEST = 1600, LEAST = 3; // points along the longer side of the picture; squares in a chart
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const later = () => new Promise((done) => { setTimeout(done, 40); }); // so that the words are on the screen before the hard work begins

/** An element: el('p', 'name of a class', 'text or children', { properties }) */
function el(tag, name, content, props = {}) {
  const e = document.createElement(tag);
  if (name) e.className = name;
  if (content !== undefined && content !== null) e.append(...[content].flat().filter((c) => c !== null && c !== undefined && c !== false));
  for (const [k, v] of Object.entries(props)) if (k.includes('-') || k === 'for' || k === 'role') e.setAttribute(k, v); else e[k] = v;
  if (tag === 'button') e.type = 'button';
  return e;
}
const icon = (d) => { const s = el('span', 'glyph'); s.innerHTML = `<svg class="icon" width="20" height="20" viewBox="0 0 24 24" aria-hidden="true"><path d="${d}"/></svg>`; return s; };

/** Draw one sign in a square of a canvas. */
export function drawSign(g, sign, x, y, size) {
  const [cx, cy, s] = [x + size / 2, y + size / 2, size * 0.27];
  g.beginPath();
  if (sign === 'k') { g.moveTo(cx, cy - s); g.lineTo(cx, cy + s); }
  else if (sign === 'p') { g.moveTo(cx - s, cy); g.lineTo(cx + s, cy); }
  else if (sign === '/') { g.moveTo(cx + 0.8 * s, cy - s); g.lineTo(cx - 0.8 * s, cy + s); }
  else if (sign === 'o') g.arc(cx, cy, s, 0, 7);
  else { g.moveTo(cx - 0.7 * s, cy - 0.7 * s); g.lineTo(cx + 0.7 * s, cy + 0.7 * s); g.moveTo(cx + 0.7 * s, cy - 0.7 * s); g.lineTo(cx - 0.7 * s, cy + 0.7 * s); }
  g.stroke();
}

/** `t`: the words. `knit(id, stitches)`: this one, so wide. `left()`: closed without choosing. */
export function openCharts({ t, knit, left }) {
  const sheet = el('section', 'book', null, { role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'bookTitle' });
  const back = el('button', 'book-back', icon('M15 5L8 12L15 19'), { 'aria-label': t.back }), title = el('h2', '', '', { id: 'bookTitle', tabIndex: -1 });
  const body = el('div', 'book-body'), foot = el('div', 'book-foot');
  sheet.append(el('header', 'book-top', [back, title]), body, foot);
  document.body.append(sheet);
  let goBack = null, picture = null; // { canvas, data, width, height }
  const rest = ['top', 'pad', 'corner', 'shelf', 'area'].map((id) => document.getElementById(id));
  rest.forEach((e) => { e.inert = true; });

  function close() {
    document.removeEventListener('keydown', onKey);
    rest.forEach((e) => { e.inert = false; });
    sheet.remove();
  }
  const onKey = (e) => { if (e.key === 'Escape') goBack?.(); };
  document.addEventListener('keydown', onKey);
  back.onclick = () => goBack?.();

  /** Another step: its title, what is in it, the big buttons below, and where the arrow leads. */
  function page(head, content, buttons, before) {
    title.textContent = head;
    body.replaceChildren(...content.filter(Boolean));
    foot.replaceChildren(...buttons.filter(Boolean));
    foot.hidden = !buttons.length;
    body.scrollTop = 0;
    goBack = before;
    title.focus({ preventScroll: true });
  }
  const big = (label, act, quiet) => el('button', quiet ? 'quiet' : 'go', label, { onclick: act });
  const note = (words, name = '') => el('p', `note ${name}`, words);

  // ── ALL OF THEM ───────────────────────────────────────────────────────────

  function picker(label, quiet) {
    const input = el('input', '', null, { type: 'file', accept: 'image/*' });
    input.onchange = () => { const [file] = input.files; input.value = ''; if (file) take(file); };
    return el('label', quiet ? 'quiet' : 'go', [input, label]);
  }
  function list(words) {
    const charts = store.charts();
    picture = null;
    page(t.title, [
      note(words ?? t.intro, words ? 'bad' : ''),
      charts.length ? el('ul', 'charts', charts.map((chart) => {
        const mini = el('span', 'chart-icon'), remove = el('button', 'small', t.remove);
        learn(chart);
        mini.innerHTML = chartIcon(chart.id);
        let calm = 0;
        remove.onclick = () => { // asks once more, as for a finished piece
          if (remove.classList.contains('sure')) { clearTimeout(calm); store.dropChart(chart.id); list(); return; }
          remove.classList.add('sure');
          remove.textContent = t.sureRemove;
          calm = setTimeout(() => { remove.classList.remove('sure'); remove.textContent = t.remove; }, 3500);
        };
        return el('li', '', [mini, el('div', 'chart-name', [el('b', '', chart.name), el('span', '', t.size(chart.rows[0].length, chart.rows.length))]),
          el('div', 'chart-acts', [remove, el('button', 'small', t.edit, { onclick: () => check(fromChart(chart)) }), el('button', 'small main', t.knit, { onclick: () => askWidth(chart, () => list()) })])]);
      })) : null,
      note(t.kinds, 'faint'), note(t.private, 'faint'),
    ], [picker(charts.length ? t.another : t.pick)], () => { close(); left(); });
  }

  // ── THE PICTURE ───────────────────────────────────────────────────────────

  async function take(file) {
    page(t.title, [note(t.reading, 'busy')], [], () => list());
    const here = goBack; // somebody may go back before it is done
    await later();
    try {
      picture = await load(file);
    } catch (e) {
      console.warn(e);
      if (goBack === here) list(t.broken);
      return;
    }
    await later();
    const grid = findGrid(picture);
    if (goBack === here) align(grid);
  }
  async function load(file) {
    let image;
    try { image = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch {
      const url = URL.createObjectURL(file);
      try { image = new Image(); image.src = url; await image.decode(); } finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
    }
    const scale = Math.min(1, LARGEST / Math.max(image.width, image.height)), canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(image.width * scale));
    canvas.height = Math.max(1, Math.round(image.height * scale));
    const g = canvas.getContext('2d', { willReadFrequently: true });
    g.fillStyle = '#fff'; // under a drawing without a background
    g.fillRect(0, 0, canvas.width, canvas.height);
    g.imageSmoothingQuality = 'high';
    g.drawImage(image, 0, 0, canvas.width, canvas.height);
    image.close?.();
    return { canvas, data: g.getImageData(0, 0, canvas.width, canvas.height).data, width: canvas.width, height: canvas.height };
  }

  // ── 1  THE LINES ──────────────────────────────────────────────────────────

  function align(found) {
    const { canvas, width, height } = picture;
    let grid = found ?? { H: null, columns: 10, rows: 10, bend: null };
    let corners = found ? [[0, 0], [found.columns, 0], [found.columns, found.rows], [0, found.rows]].map(([u, v]) => place(found.H, u, v)) : [[0.15, 0.15], [0.85, 0.15], [0.85, 0.85], [0.15, 0.85]].map(([x, y]) => [x * width, y * height]);
    let counted = false; // you said how many squares there are: the game does not change that again
    const photo = el('div', 'photo'), svgNS = 'http://www.w3.org/2000/svg', svg = document.createElementNS(svgNS, 'svg'), lines = [0, 1].map(() => document.createElementNS(svgNS, 'path')), loupe = el('canvas', 'loupe', null, { width: 200, height: 200, hidden: true });
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('aria-hidden', 'true');
    lines.forEach((p, i) => { p.setAttribute('class', i ? 'line' : 'casing'); svg.append(p); });
    canvas.setAttribute('role', 'img');
    canvas.setAttribute('aria-label', t.photo);
    const handles = corners.map((_, i) => {
      const h = el('button', 'handle', null, { 'aria-label': t.corners[i] });
      const shift = (dx, dy) => { corners[i] = [clamp(corners[i][0] + dx, 0, width), clamp(corners[i][1] + dy, 0, height)]; moved(); };
      h.onkeydown = (e) => { const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (way) { e.preventDefault(); shift(...way.map((v) => v * (e.shiftKey ? 10 : 1))); } };
      let from = null;
      h.onpointerdown = (e) => { e.preventDefault(); h.setPointerCapture(e.pointerId); from = [e.clientX, e.clientY]; zoom(i); };
      h.onpointermove = (e) => { if (!from) return; const scale = width / photo.clientWidth; shift((e.clientX - from[0]) * scale, (e.clientY - from[1]) * scale); from = [e.clientX, e.clientY]; zoom(i); };
      h.onpointerup = h.onpointercancel = () => { if (!from) return; from = null; loupe.hidden = true; count(); };
      return h;
    });
    /** What is under the finger, in the corner where the finger is not. */
    function zoom(i) {
      const g = loupe.getContext('2d'), [x, y] = corners[i], part = 66 * (width / photo.clientWidth);
      loupe.hidden = false;
      loupe.classList.toggle('right', x < width / 2);
      g.fillStyle = '#fff';
      g.fillRect(0, 0, 200, 200);
      g.drawImage(canvas, x - part / 2, y - part / 2, part, part, 0, 0, 200, 200);
      g.strokeStyle = '#B1492C';
      g.lineWidth = 3;
      g.beginPath(); g.moveTo(100, 76); g.lineTo(100, 124); g.moveTo(76, 100); g.lineTo(124, 100); g.stroke();
    }
    function moved() { grid = { H: between(corners, grid.columns, grid.rows), columns: grid.columns, rows: grid.rows, bend: null }; draw(); }
    function count() {
      if (counted) return;
      const squares = countSquares(picture, corners);
      if (!squares) return;
      Object.assign(grid, { columns: clamp(squares.columns, LEAST, 120), rows: clamp(squares.rows, LEAST, TALLEST) });
      moved();
    }
    function draw() {
      const at = grid.H && whereabouts(grid), { columns, rows } = grid, d = [], line = (points) => d.push(points.map(([x, y], i) => `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`).join(''));
      if (at) {
        const steps = 8; // a page that is not flat has bent lines
        for (let u = 0; u <= columns; u++) line(Array.from({ length: steps + 1 }, (_, k) => at(u, (k * rows) / steps)));
        for (let v = 0; v <= rows; v++) line(Array.from({ length: steps + 1 }, (_, k) => at((k * columns) / steps, v)));
      }
      lines.forEach((p) => p.setAttribute('d', d.join('')));
      handles.forEach((h, i) => { h.style.left = `${(corners[i][0] / width) * 100}%`; h.style.top = `${(corners[i][1] / height) * 100}%`; });
      numbers.forEach((show) => show());
      read.disabled = !at;
    }
    const numbers = [], stepper = (key, words, most) => {
      const value = el('input', '', null, { type: 'number', inputMode: 'numeric', min: LEAST, max: most, 'aria-label': words });
      const set = (n) => { counted = true; grid = { ...grid, [key]: clamp(Math.round(n) || LEAST, LEAST, most) }; moved(); };
      value.onchange = () => set(+value.value);
      numbers.push(() => { value.value = grid[key]; });
      return el('div', 'stepper', [el('button', '', '−', { 'aria-label': t.less(words), onclick: () => set(grid[key] - 1) }), value, el('span', '', words), el('button', '', '+', { 'aria-label': t.more(words), onclick: () => set(grid[key] + 1) })]);
    };
    const counts = el('div', 'counts', [stepper('columns', t.stitches, 120), stepper('rows', t.rows, TALLEST)]);
    const read = big(t.read, async () => {
      read.disabled = true;
      read.textContent = t.reading;
      await later();
      check(fromPicture(grid), () => align(grid.bend ? { ...grid } : { ...grid, H: between(corners, grid.columns, grid.rows) }));
    });
    photo.append(canvas, svg, ...handles, loupe);
    if (!grid.H) grid.H = between(corners, grid.columns, grid.rows);
    page(found ? t.align : t.lost, [note(found ? t.alignNote : t.lostNote), counts, photo], [picker(t.other, true), read], () => list());
    draw();
  }

  // ── 2  WHAT WAS READ ──────────────────────────────────────────────────────

  // The digital chart: { groups, cells: rows from the top of { group, sure, own }, look(column, row): draws that place of the picture, chart: the one that is changed }
  function fromPicture(grid) {
    const { groups, cells } = readCells(picture, grid), at = whereabouts(grid), source = picture.canvas;
    const look = (canvas, c, r, around = 0) => {
      const [x, y] = at(c + 0.5, r + 0.5), [a, b, d, e] = [at(c, r), at(c + 1, r), at(c + 1, r + 1), at(c, r + 1)], size = (Math.max(a[0], b[0], d[0], e[0]) - Math.min(a[0], b[0], d[0], e[0]) + Math.max(a[1], b[1], d[1], e[1]) - Math.min(a[1], b[1], d[1], e[1])) / 2 * (1 + 2 * around);
      const g = canvas.getContext('2d');
      g.fillStyle = '#fff';
      g.fillRect(0, 0, canvas.width, canvas.height);
      g.drawImage(source, x - size / 2, y - size / 2, size, size, 0, 0, canvas.width, canvas.height);
    };
    // Lace is often drawn without the rows from the back. Then a decrease lies in every row, also in those with an even number.
    const lace = (row) => row.some(({ group }) => '/o'.includes(groups[group].means));
    return { groups, cells: cells.map((row) => row.map((cell) => ({ ...cell, own: null }))), look, front: cells.some((row, i) => (cells.length - i) % 2 === 0 && lace(row)), name: null, chart: null };
  }
  const fromChart = (chart) => ({ groups: [], cells: chart.rows.map((row) => [...row].map((own) => ({ own, sure: 1 }))), look: null, front: false, name: chart.name, chart });

  function check(read, before = () => list()) {
    const { groups, cells, look } = read, tall = Math.min(cells.length, TALLEST), wide = cells[0].length;
    let first = 0, brush = 'k', cursor = null;
    const signOf = ({ own, group }) => own ?? groups[group].means;
    /** What fits on the needles, from the lowest row up. Lace may need a stitch beside it, so then a column less. */
    function part() {
      const all = cells.slice(-tall).map((row) => row.map(signOf));
      for (let most = Math.min(wide, WIDEST); ; most--) {
        const rows = all.map((row) => row.slice(first, first + most).join('')), made = knittable((read.front ? withBackRows(rows) : rows).slice(-TALLEST));
        if (most <= LEAST || widths(made, 1).length) return { ...made, most };
      }
    }

    // The digital chart
    const canvas = el('canvas', 'sheet', null, { tabIndex: 0, role: 'application', 'aria-label': t.sheet }), holder = el('div', 'sheet-holder', canvas), crop = el('canvas', 'crop', null, { width: 144, height: 144 });
    let cell = 20;
    const NUMBERS = 26;
    function draw() {
      const { most } = shown, ratio = Math.min(2, window.devicePixelRatio || 1), room = Math.min(560, body.clientWidth || 360) - 32 - NUMBERS;
      cell = clamp(Math.floor(room / most), 17, 30);
      const w = most * cell + NUMBERS + 1, h = tall * cell + 22;
      canvas.width = w * ratio; canvas.height = h * ratio;
      canvas.style.width = `${w}px`; canvas.style.height = `${h}px`;
      const g = canvas.getContext('2d'), css = getComputedStyle(document.documentElement), colour = (name) => css.getPropertyValue(name).trim();
      const [ink, field, faint, warm] = ['--ink', '--paper', '--ink2', '--marigold'].map(colour);
      g.scale(ratio, ratio);
      g.fillStyle = field;
      g.fillRect(0, 0, most * cell, tall * cell);
      g.lineCap = 'round';
      for (let r = 0; r < tall; r++) for (let c = 0; c < most; c++) {
        const one = cells[cells.length - tall + r][first + c], sign = signOf(one), [x, y] = [c * cell, r * cell];
        if (sign === 'p') { g.fillStyle = 'rgba(177, 73, 44, 0.16)'; g.fillRect(x, y, cell, cell); }
        if (one.sure < 0.5 || sign === '?') { g.fillStyle = warm; g.fillRect(x, y, cell, cell); }
        g.strokeStyle = ink; g.lineWidth = 1.8;
        drawSign(g, sign, x, y, cell);
      }
      g.lineWidth = 1;
      for (const [n, long, along] of [[most, tall, 0], [tall, most, 1]]) for (let i = 0; i <= n; i++) {
        // Every fifth line is darker, counted as on paper: from the right, and from below
        g.strokeStyle = (n - i) % 5 ? 'rgba(43, 27, 22, 0.16)' : 'rgba(43, 27, 22, 0.42)';
        g.beginPath();
        const p = i * cell + 0.5;
        if (along) { g.moveTo(0, p); g.lineTo(long * cell, p); } else { g.moveTo(p, 0); g.lineTo(p, long * cell); }
        g.stroke();
      }
      g.fillStyle = faint;
      g.font = `500 10px ${colour('--font')}`;
      g.textBaseline = 'middle';
      for (let r = 0; r < tall; r++) { const n = tall - r; if (cell >= 17 && (n === 1 || n % 5 === 0)) g.fillText(String(read.front ? 2 * n - 1 : n), most * cell + 5, (r + 0.5) * cell); }
      g.textAlign = 'center';
      for (let c = 0; c < most; c++) { const n = most - c; if (n === 1 || n % 5 === 0) g.fillText(String(n), (c + 0.5) * cell, tall * cell + 12); }
      if (cursor) { g.strokeStyle = colour('--terracotta'); g.lineWidth = 3; g.strokeRect(cursor[0] * cell + 1, cursor[1] * cell + 1, cell - 1, cell - 1); }
    }
    const paint = ([c, r]) => {
      const one = cells[cells.length - tall + r][first + c];
      one.own = brush;
      one.sure = 1;
      cursor = [c, r];
      compare(cursor);
      update();
    };
    canvas.onclick = (e) => { const box = canvas.getBoundingClientRect(), c = Math.floor((e.clientX - box.left) / cell), r = Math.floor((e.clientY - box.top) / cell); if (c >= 0 && r >= 0 && c < shown.most && r < tall) paint([c, r]); };
    canvas.onkeydown = (e) => {
      const way = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
      if (way) { e.preventDefault(); cursor = cursor ? [clamp(cursor[0] + way[0], 0, shown.most - 1), clamp(cursor[1] + way[1], 0, tall - 1)] : [shown.most - 1, tall - 1]; compare(cursor); draw(); }
      if ((e.key === 'Enter' || e.key === ' ') && cursor) { e.preventDefault(); paint(cursor); }
    };

    // The signs: a piece of the picture, how many, and what it means
    const legend = groups.length ? el('ul', 'legend', groups.map((group, i) => {
      const small = el('canvas', '', null, { width: 88, height: 88, 'aria-hidden': 'true' }), choice = el('select', '', ['k', 'p', '/', 'o', '?'].map((sign) => el('option', '', t.means[sign], { value: sign })), { 'aria-label': t.meaning(i + 1) });
      look(small, ...group.example);
      choice.value = group.means;
      choice.onchange = () => { group.means = choice.value; update(); };
      return el('li', '', [small, el('span', 'much', t.times(group.count)), choice]);
    })) : null;
    if (groups.length > 6) [...legend.children].forEach((li, i) => { li.hidden = i >= 5; }); // the rest are single squares, most of the time
    const all = groups.length > 6 ? el('button', 'small', t.allSigns(groups.length - 5), { onclick: () => { [...legend.children].forEach((li) => { li.hidden = false; }); all.remove(); } }) : null;

    const brushes = el('div', 'brushes', ['k', 'p', '/', 'o'].map((sign) => el('button', '', t.means[sign], { onclick: () => { brush = sign; mark(); } })), { role: 'group', 'aria-label': t.brush });
    const mark = () => [...brushes.children].forEach((b, i) => b.setAttribute('aria-pressed', String('kp/o'[i] === brush)));
    const original = el('figure', 'original', [crop, el('figcaption', '', t.original)], { hidden: !look }); // always there, so that nothing moves away from under the finger
    const compare = ([c, r]) => look?.(crop, first + c, cells.length - tall + r, 1);
    const words = el('div', 'findings', null, { 'aria-live': 'polite' });
    const front = el('label', 'tick', [el('input', '', null, { type: 'checkbox', checked: read.front, onchange: (e) => { read.front = e.target.checked; update(); } }), el('span', '', [el('b', '', t.onlyFront), t.onlyFrontNote])]);
    const range = el('input', '', null, { type: 'range', min: 0, max: Math.max(0, wide - 1), value: 0, 'aria-label': t.which }), which = el('p', 'which');
    const window_ = el('div', 'window', [note(t.wide(wide, WIDEST)), range, which], { hidden: wide <= WIDEST - 2 });
    range.oninput = () => { first = clamp(+range.value, 0, wide - shown.most); cursor = null; update(); };
    const name = el('input', '', null, { type: 'text', maxLength: 24, value: read.name ?? t.nameOf(store.charts().length + 1), autocomplete: 'off', enterKeyHint: 'done' });
    name.onkeydown = (e) => { if (e.key === 'Enter') name.blur(); };

    let shown = part();
    function update() {
      shown = part();
      first = clamp(first, 0, wide - shown.most);
      range.max = wide - shown.most;
      window_.hidden = wide <= shown.most;
      which.textContent = t.from(wide - first - shown.most + 1, wide - first);
      const inside = cells.slice(-tall).flatMap((row) => row.slice(first, first + shown.most)), unsure = inside.filter((one) => one.sure < 0.5 || signOf(one) === '?').length;
      words.replaceChildren(...[unsure && t.unsure(unsure), shown.changed && t.changed(shown.changed), shown.moved && t.moved(shown.moved)].filter(Boolean).map((w) => note(w)));
      draw();
    }
    const done = () => {
      const chart = chartOf(name.value.trim().slice(0, 24) || t.nameOf(store.charts().length + 1), shown.rows);
      if (!read.chart && store.charts().length >= store.MOST) { words.replaceChildren(note(t.full(store.MOST), 'bad')); words.scrollIntoView({ block: 'center' }); return; }
      const kept = store.keepChart(chart, read.chart?.id);
      learn(chart, true);
      askWidth(chart, () => list(kept ? undefined : t.notKept));
    };
    page(t.check, [
      note(look ? t.checkNote : t.editNote), legend && el('h3', '', t.signs), legend, all, el('h3', '', t.digital), window_, words,
      el('div', 'tools-row', [el('div', '', [note(t.paint, 'faint'), brushes]), original]), holder, front, el('label', 'name', [t.name, name]),
    ], [big(t.keep, done)], before);
    mark();
    update();
    holder.scrollLeft = holder.scrollWidth; // it is read from the right
    const doubt = cells.slice(-tall).map((row, r) => [row.findIndex((one) => one.sure < 0.5 || signOf(one) === '?'), r]).find(([c]) => c >= 0 && c < shown.most);
    compare(doubt ?? [shown.most - 1, tall - 1]);
  }

  // ── 3  HOW WIDE? ──────────────────────────────────────────────────────────

  function askWidth(chart, before) {
    learn(chart);
    const sizes = widths(chart), go = (stitches) => { close(); knit(chart.id, stitches); };
    if (sizes.length === 1) { go(sizes[0].stitches); return; }
    // Not all of them, when it is a very small one
    const some = sizes.length > 6 ? sizes.filter((_, i) => [0, 1, 2, 3].includes(i) || i === sizes.length - 1 || i === sizes.length >> 1) : sizes;
    page(t.askWidth, [note(t.widthNote(chart.name)), el('div', 'widths', some.map(({ times, stitches }) => el('button', '', [el('b', '', String(stitches)), el('span', '', t.repeat(times))], { onclick: () => go(stitches) })))], [], before);
  }

  list();
}
