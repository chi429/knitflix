// The feel test: touch in, stitches out.
import { Knitting, MOVES, evenness } from './stitches.js';
import { traceStep, isTug, TUG_WAY } from './trace.js';
import { Scene, COLOURS } from './scene.js';
import { Guide } from './guide.js';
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
    row: (r) => `第 ${r} 行`, show: '示範一針', front: '前面', back2: '後面',
    demo: '示範緊，撳一下就到你織', yours: '到你喇！喺邊度拖都得，跟住箭嘴方向',
    in: '入針', wrap: '繞線', pull: '挑出', off: '脫針', tug: '拉線',
    look: '轉角度', lookBack: '返去織', looking: '拖動畫面，轉去唔同角度睇下',
    optional: '唔想拉？直接入下一針都得', again: '想再緊啲？可以再拉。啱就入下一針',
    loose: '鬆咗啲', right: '啱啱好', tight: '緊咗啲',
    hint: {
      in: '右針穿入{old 舊線圈}，去到左針後面',
      wrap: '{new 新毛線}由後面繞過右針針尖，返到前面',
      pull: '右針帶住{new 新線圈}，拉返出嚟前面',
      off: '右針向右移，{old 舊線圈}就會甩出左針',
      tug: '拉一拉{new 新毛線}，睇下鬆緊啱唔啱',
    },
    done: (r) => `第 ${r} 行織好`, turn: '撥一下，反轉織片',
    even: '好平均！', good: '幾平均，慢慢嚟。', lively: '鬆緊唔一，好有手織味。',
    failed: '呢部機開唔到 3D 畫面。試下更新瀏覽器，或者用另一部手機。',
  },
  en: {
    title: 'Knit one', back: 'Back to the toolkit', mute: 'Sound off', unmute: 'Sound on',
    row: (r) => `Row ${r}`, show: 'Show me a stitch', front: 'front', back2: 'behind',
    demo: 'Demo: touch to take over', yours: 'Your turn! Drag anywhere, the way the arrow goes',
    in: 'In', wrap: 'Wrap', pull: 'Pull', off: 'Off', tug: 'Snug',
    look: 'Turn view', lookBack: 'Back to knitting', looking: 'Drag to look from another angle',
    optional: 'Happy as it is? Just start the next stitch', again: 'Pull again if you like, or start the next stitch',
    loose: 'A bit loose', right: 'Just right', tight: 'A bit tight',
    hint: {
      in: 'Push the right needle into the {old old loop}, behind the left needle',
      wrap: 'Take the {new new yarn} behind the right tip, then round to the front',
      pull: 'Pull the {new new loop} through to the front',
      off: 'Move right, and the {old old loop} slips off the left needle',
      tug: 'Pull the {new new yarn} to set how tight the stitch is',
    },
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
$('show').setAttribute('aria-label', t.show);

// ── WHAT TO DO NOW ──────────────────────────────────────────────────────────

const guide = new Guide($('guide'), { front: t.front, back: t.back2 });
const STEPS = [...MOVES, 'tug'], TUG = 4;
const chips = STEPS.map((m, i) => {
  const li = document.createElement('li');
  li.textContent = `${i + 1} ${t[m]}`;
  return $('moves').appendChild(li);
});

/** "{old the loop}" becomes words with a swatch in the colour of that yarn. */
function say(el, text) {
  el.replaceChildren(...text.split(/(\{[^}]+\})/).filter(Boolean).map((part) => {
    const m = part.match(/^\{(old|new) (.+)\}$/);
    if (!m) return part;
    const span = document.createElement('span');
    span.className = `yarn ${m[1]}`;
    span.textContent = m[2];
    return span;
  }));
}

let shownMove = null;
function drawGuide(total) {
  if (work.turning) { drawFeel(false); return; }
  const now = Math.min(total, STITCHES * 4 - 1e-6), arrived = Math.abs(total - work.total) < 0.01;
  let move = Math.floor(now % 4), progress = (now % 4) - move;
  // A finished stitch: first the yarn is pulled, then the next stitch can begin.
  if (work.checking && arrived && (!work.pulled || tugging || work.done === STITCHES)) { move = TUG; progress = pullShown; }
  guide.draw(move, progress, !!demo);
  drawFeel(arrived);
  if (move === shownMove) return;
  shownMove = move;
  chips.forEach((c, i) => { c.classList.toggle('on', i === move); c.classList.toggle('past', i < move); });
  if (!looking) say($('hint'), t.hint[STEPS[move]]);
  drawCoach();
}

/** The little scale under the newest stitch. */
let felt = null;
function drawFeel(arrived) {
  const on = work.checking && arrived && !looking && work.pulled > 0;
  document.body.classList.toggle('feeling', on);
  if (!on || !guide.routes) return;
  $('feelMark').style.left = `${work.pulled * 100}%`;
  if (felt === work.feel) return;
  felt = work.feel;
  $('feelWord').textContent = t[felt];
}

let ownStitches = 0;     // made by hand, not by the demonstration
function drawCoach() {
  $('coach').textContent = looking ? '' : demo ? t.demo
    : shownMove === TUG ? (ownStitches < 4 && work.done < STITCHES ? t.optional : '')
    : work.checking && work.pulled ? (ownStitches < 4 ? t.again : '')
    : ownStitches < 1 ? t.yours : '';
}

function drawCount() {
  $('count').textContent = `${t.row(work.row)} · ${work.done}/${STITCHES}`;
  document.body.style.setProperty('--new', COLOURS[work.row % 2]);
  document.body.style.setProperty('--old', COLOURS[(work.row + 1) % 2]);
}

// ── STATE ───────────────────────────────────────────────────────────────────

const work = new Knitting({ stitches: STITCHES });
let shown = 0;           // what is drawn; follows work.total smoothly
let turning = null;      // seconds since the turn began
let settle = 0;          // 1 → 0 after a turn, while the right needle comes into place
let holding = false, from = null, unit = 100;
let tugging = false;     // the yarn is being pulled right now
let pullShown = 0;       // how far the hand is drawn, 0..1
let looking = false;     // turning the view instead of knitting
const view = { yaw: 0, pitch: 0 };
let demo = null;         // { t, wait } while a stitch is being demonstrated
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
  if (demo) demonstrate(dt);
  const target = work.turning ? STITCHES * 4 : work.total;
  const before = shown;
  shown += (target - shown) * (1 - Math.exp(-dt * 24));
  if (Math.abs(target - shown) < 0.0015) shown = target;
  const pullTo = tugging ? work.pulled : 0, pullBefore = pullShown;
  pullShown += (pullTo - pullShown) * (1 - Math.exp(-dt * (tugging ? 22 : 7)));
  if (Math.abs(pullTo - pullShown) < 0.002) pullShown = pullTo;
  sound.slide(dt ? Math.abs(shown - before) / dt / 9 + (tugging ? Math.abs(pullShown - pullBefore) / dt / 4 : 0) : 0);

  // Turning the view, and coming back to the front to knit.
  let swinging = false;
  for (const k of ['yaw', 'pitch']) {
    const to = looking ? view[k] : 0;
    scene.view[k] += (to - scene.view[k]) * (1 - Math.exp(-dt * (still.matches ? 60 : 9)));
    if (Math.abs(to - scene.view[k]) < 0.001) scene.view[k] = to; else swinging = true;
  }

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
  scene.draw({ row: work.row, done, below: work.finished.at(-1), above: work.current }, u, turn, pullShown);
  measure(performance.now() - started, now);
  const front = !looking && !swinging && scene.pull === 0;
  if (!guide.routes && front && turning === null) {
    guide.measure((p) => scene.project(p));
    const [fx, fy] = scene.project([0.35, -1.75, 0]);
    $('feel').style.transform = `translate(${fx.toFixed(0)}px, ${fy.toFixed(0)}px)`;
    const [a, b] = [scene.project([0, 0, 0]), scene.project([1, 0, 0])];
    unit = Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  drawGuide(shown);
  document.body.classList.toggle('guided', front && !work.turning && turning === null && settle === 0);

  const busy = demo || swinging || pullShown !== pullTo || shown !== target || scene.pull !== look || turning !== null || settle > 0;
  if (busy || holding !== false) frame = requestAnimationFrame(tickFrame);
  else sound.slide(0);
}

// ── DEMONSTRATION ───────────────────────────────────────────────────────────

const DEMO_SECONDS = [1.6, 2.6, 1.6, 1.2, 1.3], DEMO_PAUSE = 0.9;

function startDemo() {
  if (demo || work.turning || turning !== null || !scene || work.done === STITCHES) return;
  if (looking) look(false);
  demo = { t: 0, wait: DEMO_PAUSE };
  beckonLater();
  guide.rest(true);
  drawCoach();
  wakeUp();
}

function stopDemo() {
  if (!demo) return;
  demo = null;
  tugging = false;
  guide.rest();
  drawCoach();
  beckonLater();
}

function demonstrate(dt) {
  demo.wait -= dt;
  if (demo.wait > 0) return;
  const tug = work.checking && demo.stitched;
  demo.t = Math.min(1, demo.t + dt / DEMO_SECONDS[tug ? TUG : work.move]);
  const want = demo.t * demo.t * (3 - 2 * demo.t);
  if (tug) {
    tugging = true;
    pullYarn(want * 0.6 - work.pulled);
    if (demo.t === 1) { stopDemo(); endRowSoon(); }
    return;
  }
  if (demo.t < 1) { happened(work.advance(Math.max(0, want - work.progress))); return; }
  happened(work.advance(1.001 - work.progress));
  demo.t = 0;
  demo.wait = DEMO_PAUSE;
  demo.stitched = work.checking;
}

/** Nobody is touching the screen: a hand shows where to drag. */
let beckonTimer = 0;
function beckonLater() {
  clearTimeout(beckonTimer);
  if (demo || looking || holding !== false) return;
  beckonTimer = setTimeout(() => {
    if (document.body.classList.contains('guided') && shown === work.total) {
      if (shownMove === TUG) guide.beckon(TUG, 0, still.matches);
      else guide.beckon(work.move, work.progress, still.matches);
    }
    else beckonLater();
  }, ownStitches < 3 ? 900 : 5000);
}

// ── THE TURN ────────────────────────────────────────────────────────────────

function finishTurn() {
  scene.addRow(work.finished.at(-1), work.row - 1);
  work.turn();
  shown = 0;
  settle = 1;
  turning = null;
  shownMove = null;
  document.body.classList.remove('row-done');
  drawCount();
  beckonLater();
}

function startTurn() {
  if (!work.turning || turning !== null || shown < STITCHES * 4) return;
  if (looking) look(false);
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
      if (!demo && ++ownStitches === 1) store.set('knitflix_play_seen', '1');
      drawCount();
    } else if (e.type === 'row') {
      $('rowDone').textContent = t.done(e.row);
      $('rowFeel').textContent = t[evenness(work.current)];
      document.body.classList.add('row-done');
    }
  }
}

// ── TOUCH ───────────────────────────────────────────────────────────────────

let swiped = null; // only a touch that starts after the row is finished turns the work
const area = $('area');

// Every step ends with a stop: the needle stays where it is until the thumb has been lifted,
// has rested for a moment, or is clearly on its way again.
const REST = 160, LONGEST_STOP = 700;
let stopped = null;      // when the last step ended, while the thumb is still down
let lastMoved = 0;

// After a stitch the thumb can go two ways: along the yarn pulls it, anything else knits on.
const TUG_LENGTH = 1.5;  // stitch widths from loose to too tight; the yarn resists
let going = null;        // 'tug' or 'knit', once this touch has shown which
let drift = [0, 0];

function pullYarn(amount) {
  const before = work.feel, now = work.pull(amount);
  if (now === 'right' && before !== 'right') { sound.tick(1.6, 0.5); buzz(10); }
}

function move(x, y, now) {
  const px = [x - from[0], y - from[1]];
  from = [x, y];
  const rested = now - lastMoved > REST;
  if (px[0] || px[1]) lastMoved = now;
  if (looking) {
    view.yaw = Math.max(-1, Math.min(1, view.yaw - px[0] * 0.008));
    view.pitch = Math.max(-0.5, Math.min(1.1, view.pitch + px[1] * 0.008));
    wakeUp();
    return;
  }
  if (work.turning) {
    if (swiped !== null) swiped += Math.abs(px[0]);
    if (swiped > 30) startTurn();
    return;
  }
  if (stopped !== null) {
    if (!rested && now - stopped < LONGEST_STOP) return;
    stopped = null;
    going = null;
    drift = [0, 0];
  }
  let dx = px[0] / unit, dy = px[1] / unit;
  if (work.checking) {
    if (!going) {
      drift = [drift[0] + px[0], drift[1] + px[1]];
      const far = Math.hypot(...drift);
      if (far < 9) return;
      going = isTug(...drift) ? 'tug' : 'knit';
      [dx, dy] = [drift[0] / unit, drift[1] / unit];
    }
    if (going === 'tug') {
      tugging = true;
      pullYarn((dx * TUG_WAY[0] + dy * TUG_WAY[1]) / TUG_LENGTH);
      wakeUp();
      return;
    }
    if (work.done === STITCHES) return;
  }
  const steps = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 0.05));
  dx /= steps; dy /= steps;
  for (let i = 0; i < steps && stopped === null; i++) {
    const events = work.advance(traceStep(work.move, work.progress, dx, dy));
    if (events.length) { stopped = now; happened(events); }
  }
  wakeUp();
}

/** The thumb is lifted. The last stitch of a row has been pulled, or left as it is: the row is done. */
function letGo() {
  const last = work.checking && work.done === STITCHES && going;
  if (!looking && !work.turning) happened(work.settle());
  tugging = false;
  stopped = null;
  going = null;
  if (last) endRowSoon();
  wakeUp();
}

function endRowSoon() { // unless the thumb comes back to pull once more
  setTimeout(() => { if (holding === false && !looking) { happened(work.finishRow()); wakeUp(); } }, 650);
}

function look(on) {
  looking = on;
  if (on) {
    stopDemo();
    Object.assign(view, { yaw: 0.6, pitch: 0.3 }); // a first turn, so it is clear what this does
    guide.rest();
    $('hint').textContent = t.looking;
  }
  shownMove = null;
  document.body.classList.toggle('looking', on);
  $('look').setAttribute('aria-pressed', String(on));
  $('lookWord').textContent = on ? t.lookBack : t.look;
  drawCoach();
  beckonLater();
  wakeUp();
}

area.addEventListener('pointerdown', (e) => {
  if (holding !== false || !e.isPrimary || e.button) return;
  holding = e.pointerId;
  stopDemo();
  clearTimeout(beckonTimer);
  guide.rest();
  document.body.classList.add('holding');
  from = [e.clientX, e.clientY];
  swiped = work.turning ? 0 : null;
  stopped = null;
  going = null;
  drift = [0, 0];
  lastMoved = e.timeStamp;
  area.setPointerCapture?.(e.pointerId);
  sound.wake();
  wakeUp();
});
area.addEventListener('pointermove', (e) => {
  if (e.pointerId !== holding) return;
  for (const p of e.getCoalescedEvents?.() ?? []) move(p.clientX, p.clientY, p.timeStamp || e.timeStamp);
  move(e.clientX, e.clientY, e.timeStamp);
});
for (const type of ['pointerup', 'pointercancel']) area.addEventListener(type, (e) => {
  if (e.pointerId !== holding) return;
  holding = false;
  document.body.classList.remove('holding');
  letGo();
  beckonLater();
});
area.addEventListener('contextmenu', (e) => e.preventDefault());
$('turnBtn').addEventListener('click', startTurn);
$('show').addEventListener('click', startDemo);
$('look').addEventListener('click', () => look(!looking));
$('lookWord').textContent = t.look;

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
  if (!scene || !width) return;
  const top = $('top').getBoundingClientRect().bottom;
  scene.resize(width, height, (top + (height - top) * 0.5) / height);
  guide.routes = null;
  guide.rest(!!demo);
  beckonLater();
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
drawGuide(0);
resize();
if (store.get('knitflix_play_seen') !== '1') startDemo();
drawCoach();

// Only on the development server: jump to any moment, for looking closely.
if (import.meta.env?.DEV) {
  window.__knit = {
    work, scene,
    to(total) {
      while (work.total < total - 1e-6 && work.done < STITCHES) happened(work.advance(Math.min(0.25, total - work.total)));
      if (demo) stopDemo();
      shown = work.turning ? STITCHES * 4 : work.total;
      scene.pull = 0;
      last = performance.now() - 1;
      cancelAnimationFrame(frame);
      tickFrame(performance.now());
    },
    rows(n) { for (let i = 0; i < n; i++) { this.to(STITCHES * 4); work.finishRow(); finishTurn(); } settle = 0; this.to(0); },
  };
}
