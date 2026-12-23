// Row counter (and the home tab, which shows the same yarn).
// Every row remembers whether it was knitted by day or by night: that is the colour of its yarn.

let rowCount = 0;
let rowLog = '';           // one letter per row: d day, n night, o from before the app kept track
let beforeReset = null;    // { rows, log }, for Undo
let undoTimer = null;

function loadRows() {
  try {
    rowCount = Math.max(0, parseInt(localStorage.getItem('knitflix_rows') || '0', 10) || 0);
    rowLog = (localStorage.getItem('knitflix_row_log') || '').replace(/[^dno]/g, '');
    const target = parseInt(localStorage.getItem('knitflix_target') || '0', 10);
    if (target > 0) document.getElementById('tgtRow').value = target;
  } catch (e) {}
  rowLog = rowLog.slice(0, rowCount).padStart(rowCount, 'o');
}

function saveRows() {
  try {
    localStorage.setItem('knitflix_rows', rowCount);
    localStorage.setItem('knitflix_row_log', rowLog);
  } catch (e) {}
}

function getTargetRows() {
  const el = document.getElementById('tgtRow');
  // Nothing typed: the placeholder is the target.
  const val = Math.floor(Number(el.value.trim() || el.placeholder));
  return Number.isFinite(val) && val > 0 ? val : 0;
}

function setTarget() {
  const typed = document.getElementById('tgtRow').value.trim();
  try {
    if (typed && getTargetRows()) localStorage.setItem('knitflix_target', getTargetRows());
    else localStorage.removeItem('knitflix_target');
  } catch (e) {}
  renderRows();
}

function changeRow(step, fromEl) {
  if (step < 0 && !rowCount) return;
  const before = rowCount;
  rowCount += step;
  rowLog = step > 0 ? rowLog + (LOOK.get() === 'night' ? 'n' : 'd') : rowLog.slice(0, -1);
  saveRows();
  renderRows(step > 0 ? before : null);
  if (navigator.vibrate) navigator.vibrate(step > 0 ? 30 : 15);
  popNumber();
  if (step > 0) tossYarn(fromEl, rowCount === getTargetRows());
}

function resetRow() {
  if (!rowCount) return;
  beforeReset = { rows: rowCount, log: rowLog };
  rowCount = 0;
  rowLog = '';
  saveRows();
  renderRows();
  showUndoToast();
}

function undoReset() {
  if (!beforeReset) return;
  // Rows knitted since the reset stay, on top of the restored ones.
  rowCount += beforeReset.rows;
  rowLog = beforeReset.log + rowLog;
  beforeReset = null;
  saveRows();
  renderRows();
  hideUndoToast();
}

function showUndoToast() {
  document.getElementById('toastMsg').textContent = tr(`已重設（原：${beforeReset.rows} 行）`, `Reset (was ${beforeReset.rows} rows)`);
  document.getElementById('toast').classList.add('show');
  clearTimeout(undoTimer);
  undoTimer = setTimeout(hideUndoToast, 5000);
}

function hideUndoToast() {
  document.getElementById('toast').classList.remove('show');
  clearTimeout(undoTimer);
}

// ── Showing the rows ──────────────────────────────────────

// knittedFrom: the count before a new row, so its yarn can be drawn on.
let freshFrom = null;
function renderRows(knittedFrom = null) {
  const target = getTargetRows(), left = target - rowCount;
  const count = (k) => rowLog.split(k).length - 1;
  const night = LOOK.get() === 'night';

  const num = document.getElementById('rowNum');
  num.textContent = rowCount;
  num.dataset.digits = Math.min(4, String(rowCount).length);
  document.getElementById('rowLeft').textContent =
    !target ? '' : left <= 0 ? tr('織完喇！', 'All done!') : tr(`仲有 ${left} 行`, `${left} to go`);

  // Knitted flat: odd rows are the right side, worked right to left.
  const side = document.getElementById('rowSide'), wrong = rowCount % 2 === 0;
  side.dataset.side = !rowCount ? 'start' : wrong ? 'ws' : 'rs';
  document.getElementById('rowSideTxt').textContent =
    !rowCount ? tr('起針', 'Cast on') : wrong ? tr('反面', 'WS') : tr('正面', 'RS');
  side.title = !rowCount ? '' : wrong ? tr('反面行', 'Wrong side row') : tr('正面行', 'Right side row');

  document.getElementById('dayRows').textContent = tr(`日織 ${count('d')} 行`, `Day ${count('d')}`);
  document.getElementById('nightRows').textContent = tr(`夜織 ${count('n')} 行`, `Night ${count('n')}`);
  document.getElementById('oldRows').textContent = tr(`之前 ${count('o')} 行`, `Earlier ${count('o')}`);
  document.getElementById('oldRowsKey').hidden = !count('o');

  document.getElementById('homeRows').textContent = rowCount;
  document.getElementById('homeTarget').textContent = target ? tr(` / ${target} 行`, ` / ${target} rows`) : tr(' 行', ' rows');
  document.getElementById('homeGo').textContent = night
    ? (rowCount ? tr('繼續夜織', 'Keep knitting') : tr('開始夜織', 'Start knitting'))
    : (rowCount ? tr('繼續日織', 'Keep knitting') : tr('開始日織', 'Start knitting'));

  freshFrom = knittedFrom;
  drawScene('count');
  freshFrom = null;
  drawScene('home');
}

// How many lines to draw for a target: about one per 4.6px, a whole number of lines per row when they fit.
function linesFor(R, target) {
  const fit = Math.max(12, Math.floor(2 * R / 4.6 + 1e-6));
  return target && target <= fit ? target * Math.floor(fit / target) : fit;
}
// Rows wound so far, in lines, and the yarn of each line.
function rowYarn(lines, target) {
  const all = target || Math.max(rowCount, 1), upTo = (rows) => Math.min(rows, all) / all * lines;
  return { upTo, colour: (j) => rowLog[Math.min(rowLog.length - 1, Math.floor((j + .5) / lines * all))] || 'o' };
}

SCENES.home = (W, H, t, look) => {
  // Drawn in screen coordinates: the header is the top 56px, so the strand can run out of the logo.
  const top = 56, cx = W / 2, cy = 152, R = 72, ground = top + H - 26, target = getTargetRows();
  const lines = linesFor(R, target), { upTo, colour } = rowYarn(lines, target), now = upTo(rowCount);
  // Whichever way the last row went, turn the work so the strand comes in from the right.
  let d = ART.disc(cx, cy, R, lines);
  if (d.end(now).dir < 0) d = ART.disc(cx, cy, R, lines, true);
  const y = d.top(now), end = d.end(now);
  document.getElementById('logoTail').innerHTML = ART.svg(W, top, ART.logoTail(t, 'tailTop', W, end));
  return ART.svg(W, H,
    ART.sky(t, look, W, top + H, ground, 11, [[48, 98, 4], [92, 160, 3], [26, 186, 3], [300, 206, 4], [338, 176, 3], [364, 104, 3]])
    + d.empty(t) + ART.yarn(d.wind(0, now, colour), Math.min(3.4, d.width))
    + ART.needle(cx - R - 20, cx + R + 20, y - 1.5, 4.5, t.needle)
    + ART.sheep(44 * W / 390, ground - 38, .95, t, { asleep: look === 'night' })
    + ART.logoTail(t, 'tailHome', W, end), top);
};

SCENES.count = (W, H, t, look) => {
  const ground = H - 34, target = getTargetRows();
  const R = Math.min(138, (H - 86) / 2, (W - 110) / 2), cx = W / 2, cy = (ground - 16) / 2;
  const lines = linesFor(R, target), { upTo, colour } = rowYarn(lines, target);
  const now = upTo(rowCount), fresh = freshFrom === null ? now : upTo(freshFrom);
  const d = ART.disc(cx, cy, R, lines), done = target && rowCount >= target;
  const tap = document.getElementById('discTap').style;
  tap.left = cx - R + 'px'; tap.top = cy - R + 'px'; tap.width = tap.height = 2 * R + 'px';

  // Finished: bound off, so no needle and no yarn running to the ball.
  let work = '';
  if (!done) {
    const e = d.end(now), out = e.dir > 0 ? W + 6 : -6;
    work = ART.line(`M${ART.f(e.x)} ${ART.f(e.y)}C${ART.f(e.x + e.dir * 26)} ${ART.f(e.y)} ${out - e.dir * 34} ${ART.f(e.y + 6)} ${out} ${ART.f(e.y + 44)}`, t.strand, d.width)
      + ART.needle(cx - R - 23, cx + R + 27, d.top(now), 5.5, t.needle);
  }
  return ART.svg(W, H,
    ART.sky(t, look, W, H, ground, 13, [[36, 46, 4], [356, 52, 4], [20, 176, 3], [372, 194, 3], [46, 250, 3], [346, 256, 3]])
    + d.empty(t) + ART.yarn(d.wind(0, fresh, colour), d.width)
    + ART.yarn(d.wind(fresh, now, colour), d.width, ' pathLength="1" class="fresh-yarn"') + work);
};

// ── Little celebrations ───────────────────────────────────
const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

function popNumber() {
  if (calm()) return;
  document.getElementById('rowNum').animate(
    [{ transform: 'scale(1)' }, { transform: 'scale(1.08)' }, { transform: 'scale(1)' }], { duration: 220, easing: 'ease-out' });
}

// Snippets of yarn fly up: a few for every row, a shower when the target is reached.
function tossYarn(fromEl, finished) {
  if (calm() || !fromEl) return;
  const box = (finished ? document.getElementById('scene-count') : fromEl).getBoundingClientRect();
  const cx = box.left + box.width / 2, cy = finished ? box.top + box.height / 2 : box.top + 6;
  const n = finished ? 60 : 9, far = finished ? 240 : 84;
  const colours = finished ? [ART.RED, ART.GOLD, ART.PAPER] : [LOOK.get() === 'night' ? ART.GOLD : ART.RED];
  for (let i = 0; i < n; i++) {
    const bit = document.createElement('div');
    bit.className = 'yarn-bit';
    bit.innerHTML = `<svg width="26" height="10" viewBox="0 0 26 10">${ART.line('M3 5q2.5-4 5 0t5 0t5 0t5 0', colours[i % colours.length], finished ? 3 : 2.6)}</svg>`;
    bit.style.left = cx - 13 + (finished ? 0 : (Math.random() - .5) * Math.min(box.width, 180)) + 'px';
    bit.style.top = cy - 5 + 'px';
    document.body.appendChild(bit);
    const a = finished ? Math.random() * 2 * Math.PI : -Math.PI / 2 + (Math.random() - .5) * 1.4;
    const r = far * (.45 + Math.random() * .55), x = Math.cos(a) * r, y = Math.sin(a) * r, spin = (Math.random() - .5) * 420;
    bit.animate([
      { transform: 'translate(0,0) rotate(0deg)', opacity: 1 },
      { transform: `translate(${x}px,${y}px) rotate(${spin}deg)`, opacity: 1, offset: .55, easing: 'ease-in' },
      { transform: `translate(${x * 1.15}px,${y + (finished ? 160 : 60)}px) rotate(${spin * 1.6}deg)`, opacity: 0 },
    ], { duration: (finished ? 1300 : 650) + Math.random() * 300, easing: 'cubic-bezier(.2,.8,.3,1)' }).onfinish = () => bit.remove();
  }
}

loadRows();
