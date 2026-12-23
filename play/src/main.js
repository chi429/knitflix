// The feel test: touch in, stitches out.
import { Knitting, MOVES, evenness } from './stitches.js';
import { PATH, pathPoint, traceStep } from './trace.js';
import { Scene } from './scene.js';
import { smooth } from './paths.js';
import * as sound from './sound.js';

const STITCHES = 12;
const TURN_SECONDS = 1.25;
const $ = (id) => document.getElementById(id);
const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch { /* private mode */ } },
};

const TEXT = {
  zh: {
    title: '織一針', back: '返回工具箱', mute: '關聲', unmute: '開聲',
    row: (r) => `第 ${r} 行`, first: '跟住條線，用手指慢慢畫',
    in: '入針', wrap: '繞線', pull: '挑出', off: '脫針',
    hint: { in: '右針穿入線圈', wrap: '毛線繞過針尖', pull: '將新線圈拉出嚟', off: '舊線圈滑走' },
    done: (r) => `第 ${r} 行織好`, turn: '撥一下，反轉織片',
    even: '好平均！', good: '幾平均，慢慢嚟。', lively: '鬆緊唔一，好有手織味。',
    failed: '呢部機開唔到 3D 畫面。試下更新瀏覽器，或者用另一部手機。',
  },
  en: {
    title: 'Knit one', back: 'Back to the toolkit', mute: 'Sound off', unmute: 'Sound on',
    row: (r) => `Row ${r}`, first: 'Follow the line with your thumb',
    in: 'In', wrap: 'Wrap', pull: 'Pull through', off: 'Slip off',
    hint: { in: 'Needle into the loop', wrap: 'Yarn round the tip', pull: 'Draw the new loop out', off: 'Let the old loop go' },
    done: (r) => `Row ${r} done`, turn: 'Swipe to turn the work',
    even: 'Lovely and even.', good: 'Nicely even.', lively: 'Some tight, some loose: properly handmade.',
    failed: "This device can't show the 3D view. Try updating your browser, or another phone.",
  },
};
const lang = store.get('knitflix_lang') === 'en' ? 'en' : 'zh';
const t = TEXT[lang];
document.documentElement.lang = lang === 'en' ? 'en' : 'zh-HK';
document.title = `${t.title} · Knitflix`;
$('back').setAttribute('aria-label', t.back);
$('title').textContent = t.title;
$('turnBtn').textContent = t.turn;

// ── GUIDE ───────────────────────────────────────────────────────────────────

const NS = 'http://www.w3.org/2000/svg';
const guide = $('guide');
const bounds = PATH.flatMap((p) => p.points).reduce(
  (b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)], [9, 9, -9, -9]);
const pad = 0.24;
guide.setAttribute('viewBox', `${bounds[0] - pad} ${bounds[1] - pad} ${bounds[2] - bounds[0] + 2 * pad} ${bounds[3] - bounds[1] + 2 * pad}`);
const whole = guide.appendChild(document.createElementNS(NS, 'polygon'));
whole.setAttribute('points', PATH.flatMap((p) => p.points).map((p) => p.join(',')).join(' '));
whole.setAttribute('class', 'g-track');
const lines = PATH.map(({ points }, i) => {
  const make = (cls) => {
    const el = document.createElementNS(NS, 'polyline');
    el.setAttribute('points', points.map((p) => p.join(',')).join(' '));
    el.setAttribute('class', cls);
    el.setAttribute('pathLength', '1');
    return guide.appendChild(el);
  };
  return { ahead: make('g-ahead'), fill: make('g-fill') };
});
const dot = guide.appendChild(document.createElementNS(NS, 'rect'));
dot.setAttribute('class', 'g-dot');
dot.setAttribute('width', 0.2);
dot.setAttribute('height', 0.2);

const chips = MOVES.map((m) => {
  const li = document.createElement('li');
  li.textContent = t[m];
  return $('moves').appendChild(li);
});

let shownMove = null;
function drawGuide(total) {
  const done = Math.min(total, STITCHES * 4 - 1e-6);
  const move = Math.floor(done % 4), progress = (done % 4) - move;
  const p = pathPoint(move, progress);
  dot.setAttribute('x', p.x - 0.1);
  dot.setAttribute('y', p.y - 0.1);
  lines.forEach(({ fill }, i) => {
    fill.style.strokeDashoffset = i < move ? 0 : i === move ? 1 - progress : 1;
    fill.classList.toggle('done', i < move);
  });
  if (move !== shownMove) {
    shownMove = move;
    chips.forEach((c, i) => c.classList.toggle('on', i === move));
    lines.forEach(({ ahead }, i) => ahead.classList.toggle('on', i === move));
    if (work.done || work.row > 1 || move) $('hint').textContent = t.hint[MOVES[move]];
  }
}

function drawCount() {
  $('count').textContent = `${t.row(work.row)} · ${work.done}/${STITCHES}`;
}

// ── STATE ───────────────────────────────────────────────────────────────────

const work = new Knitting({ stitches: STITCHES });
let shown = 0;           // what is drawn; follows work.total smoothly
let turning = null;      // seconds since the turn began
let settle = 0;          // 1 → 0 after a turn, while the right needle comes into place
let scene;

try {
  scene = new Scene($('stage'), STITCHES);
} catch (e) {
  console.error(e);
  $('failed').textContent = t.failed;
  $('failed').hidden = false;
  document.body.classList.add('no-3d');
}

const still = window.matchMedia('(prefers-reduced-motion: reduce)');
let frame = 0, last = 0;
const wakeUp = () => { if (!frame && scene) { last = performance.now(); frame = requestAnimationFrame(tickFrame); } };

function tickFrame(now) {
  frame = 0;
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  const target = work.turning ? STITCHES * 4 : work.total;
  const before = shown;
  shown += (target - shown) * (1 - Math.exp(-dt * 24));
  if (Math.abs(target - shown) < 0.0015) shown = target;
  sound.slide(dt ? Math.abs(shown - before) / dt / 9 : 0);

  // At the end of a row, step back to look at the whole piece.
  const look = work.turning && turning === null && shown === target ? 1 : 0;
  scene.pull += (look - scene.pull) * (1 - Math.exp(-dt * (still.matches ? 60 : look ? 5 : 6)));
  if (Math.abs(look - scene.pull) < 0.001) scene.pull = look;

  let turn = { t: 0, neutral: settle };
  if (turning !== null) {
    turning += dt / (still.matches ? 0.3 : TURN_SECONDS);
    if (turning >= 1) finishTurn();
    else turn = { t: turning, neutral: smooth(0, 0.3, turning) };
  }
  if (turning === null) {
    settle = Math.max(0, settle - dt * 3.5);
    turn = { t: 0, neutral: smooth(0, 1, settle) };
  }

  const done = Math.min(STITCHES, Math.floor(shown / 4 + 1e-9));
  const u = done === STITCHES ? 0 : shown - done * 4;
  const started = performance.now();
  scene.draw({ row: work.row, done, below: work.finished.at(-1), above: work.current }, u, turn);
  measure(performance.now() - started, now);
  drawGuide(shown);

  const busy = shown !== target || scene.pull !== look || turning !== null || settle > 0;
  if (busy || holding) frame = requestAnimationFrame(tickFrame);
  else sound.slide(0);
}

function finishTurn() {
  scene.addRow(work.finished.at(-1), work.row - 1);
  work.turn();
  shown = 0;
  settle = 1;
  turning = null;
  shownMove = null;
  document.body.classList.remove('row-done');
  drawCount();
}

function startTurn() {
  if (!work.turning || turning !== null || shown < STITCHES * 4) return;
  turning = 0;
  document.body.classList.add('is-turning');
  setTimeout(() => document.body.classList.remove('is-turning'), TURN_SECONDS * 1000);
  sound.tick(0.8);
  wakeUp();
}

const buzz = (ms) => { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(ms); };

function happened(events) {
  for (const e of events) {
    if (e.type === 'move') {
      if (e.move === 'in') { sound.tick(1, 0.9); buzz(8); }
      if (e.move === 'pull') sound.tick(1.35, 0.35);
      if (e.move === 'off') { sound.tick(0.82, 1); buzz(14); }
    } else if (e.type === 'stitch') {
      document.body.classList.add('started');
      drawCount();
    } else if (e.type === 'row') {
      $('rowDone').textContent = t.done(e.row);
      $('rowFeel').textContent = t[evenness(work.current)];
      document.body.classList.add('row-done');
    }
  }
}

// ── TOUCH ───────────────────────────────────────────────────────────────────

let holding = false, from = null, unit = 100;
let swiped = null; // only a touch that starts after the row is finished turns the work
const area = $('area');

function move(x, y, now) {
  let dx = (x - from[0]) / unit, dy = (y - from[1]) / unit;
  from = [x, y];
  if (work.turning) {
    if (swiped !== null) swiped += Math.abs(dx) * unit;
    if (swiped > 30) startTurn();
    return;
  }
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 0.05));
  dx /= steps; dy /= steps;
  for (let i = 0; i < steps && !work.turning; i++) happened(work.advance(traceStep(work.move, work.progress, dx, dy), now));
  wakeUp();
}

area.addEventListener('pointerdown', (e) => {
  if (holding || !e.isPrimary || e.button) return;
  holding = e.pointerId ?? true;
  from = [e.clientX, e.clientY];
  swiped = work.turning ? 0 : null;
  area.setPointerCapture?.(e.pointerId);
  sound.wake();
  wakeUp();
});
area.addEventListener('pointermove', (e) => {
  if (e.pointerId !== holding) return;
  for (const p of e.getCoalescedEvents?.() ?? []) move(p.clientX, p.clientY, p.timeStamp || e.timeStamp);
  move(e.clientX, e.clientY, e.timeStamp);
});
for (const type of ['pointerup', 'pointercancel']) area.addEventListener(type, (e) => { if (e.pointerId === holding) holding = false; });
area.addEventListener('contextmenu', (e) => e.preventDefault());
$('turnBtn').addEventListener('click', startTurn);

let muted = store.get('knitflix_play_muted') === '1';
function drawMute() {
  sound.setMuted(muted);
  $('mute').setAttribute('aria-label', muted ? t.unmute : t.mute);
  $('mute').setAttribute('aria-pressed', String(muted));
}
$('mute').addEventListener('click', () => { muted = !muted; store.set('knitflix_play_muted', muted ? '1' : '0'); drawMute(); });

// ── SIZE AND SPEED ──────────────────────────────────────────────────────────

function resize() {
  const { width, height } = $('stage').getBoundingClientRect();
  unit = guide.getBoundingClientRect().width / guide.viewBox.baseVal.width || 100;
  if (!scene || !width) return;
  const top = $('top').getBoundingClientRect().bottom;
  scene.resize(width, height, (top + (height - top) * 0.5) / height);
  wakeUp();
}
new ResizeObserver(resize).observe($('stage'));
document.addEventListener('visibilitychange', () => { if (!document.hidden) wakeUp(); });

// Open the page with ?fps to see how smoothly it runs on this device.
const showSpeed = new URLSearchParams(location.search).has('fps');
let frames = [];
function measure(cost, now) {
  if (!showSpeed) return;
  frames.push([now, cost]);
  if (frames.length > 60) frames.shift();
  if (frames.length < 10) return;
  const gaps = frames.slice(1).map((f, i) => f[0] - frames[i][0]).filter((g) => g < 100).sort((a, b) => a - b);
  const mid = gaps[gaps.length >> 1] || 0, slow = gaps[Math.floor(gaps.length * 0.95)] || 0;
  const avg = frames.reduce((s, f) => s + f[1], 0) / frames.length;
  $('speed').hidden = false;
  $('speed').textContent = `${Math.round(1000 / mid)} fps · slowest ${slow.toFixed(0)} ms · work ${avg.toFixed(1)} ms · ${Math.round(scene.renderer.info.render.triangles / 1000)}k tri`;
}

drawMute();
drawCount();
$('hint').textContent = t.first;
drawGuide(0);
resize();

// Only on the development server: jump to any moment, for looking closely.
if (import.meta.env?.DEV) {
  window.__knit = {
    work, scene,
    to(total) {
      while (work.total < total - 1e-6 && !work.turning) happened(work.advance(Math.min(0.25, total - work.total), performance.now()));
      shown = work.turning ? STITCHES * 4 : work.total;
      scene.pull = 0;
      last = performance.now() - 1;
      cancelAnimationFrame(frame);
      tickFrame(performance.now());
    },
    rows(n) { for (let i = 0; i < n; i++) { this.to(STITCHES * 4); finishTurn(); } settle = 0; this.to(0); },
  };
}
