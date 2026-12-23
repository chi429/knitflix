// The knitting game: touch in, stitches out.
import { Knitting, SIZES, evenness } from './stitches.js';
import { traceStep, isTug, TUG_WAY } from './trace.js';
import { Scene, SWATCHES, CASTING_SWATCH, PHOTO_STYLE } from './scene.js';
import { Guide } from './guide.js';
import { drawBackdrop } from './backdrop.js';
import { smooth, REACH } from './paths.js';
import { TEXT } from './text.js';
import * as store from './store.js';
import * as sound from './sound.js';

const TURN_SECONDS = 1.25, END_SECONDS = 3.4;
const $ = (id) => document.getElementById(id);
const is = (name, on) => document.body.classList.toggle(name, on);

const lang = store.get('knitflix_lang') === 'en' ? 'en' : 'zh';
const t = TEXT[lang];
document.documentElement.lang = lang === 'en' ? 'en' : 'zh-HK';
document.title = `${t.title} · Knitflix`;
$('back').setAttribute('aria-label', t.back);
$('title').textContent = t.title;
$('show').setAttribute('aria-label', t.show);

// ── STATE ───────────────────────────────────────────────────────────────────

let work = null;         // the piece on the needles, or the finished one being looked at
let screen = 'start';    // start | knit | wait | piece
let viewing = null;      // the finished piece on screen: { id, made, data, photo }
let shown = 0;           // what is drawn; follows work.total smoothly
let turning = null;      // 0..1 while the work is being turned
let turnTo = 'knit';     // what comes after the turn: another row, or binding off
let settle = 0;          // 1 → 0 after a turn, while the right needle comes into place
let fresh = 1;           // 0 → 1 while row 1 takes up its own colour
let reach = 0;           // 0 → 1 while the left needle reaches into the loop it will pass over
let ending = 0;          // 0 → 1 while the yarn is cut and drawn through the last loop
let holding = false, from = null, unit = 100;
let tugging = false;     // the yarn is being pulled right now
let pullShown = 0;       // how far the hand is drawn, 0..1
let looking = false;     // turning the view instead of knitting
const view = { yaw: 0, pitch: 0 };
let demo = null;         // { t, wait, all } while the game knits by itself
let scene;

try {
  scene = new Scene($('stage'));
} catch (e) {
  console.error(e);
  $('failed').textContent = t.failed;
  $('failed').hidden = false;
  document.body.classList.add('no-3d');
}

const save = () => { if (work && work.phase !== 'done') store.saveWork(work); };

/** Put a piece on the screen: a new one, the one from last time, or a finished one. */
function show(k, on) {
  work = k;
  const { phase, finished } = k;
  // The row on the needle, and the one it hangs from, are drawn as they are knitted. The rest never changes.
  scene?.reset(k.stitches, finished.slice(0, phase === 'done' ? -2 : -1));
  shown = k.total;
  turning = null;
  settle = 0; fresh = 1; pullShown = 0; tugging = false;
  reach = k.moveName === 'over' ? 1 : 0;
  ending = phase === 'done' ? 1 : 0;
  go(on ?? (k.waiting || phase === 'ends' ? 'wait' : phase === 'done' ? 'piece' : 'knit'));
}

function go(next) {
  screen = next;
  stopDemo();
  if (looking) look(false);
  document.body.dataset.screen = next;
  shownMove = null;
  if (guide.routes) guide.rest();
  view.yaw = view.pitch = 0;
  if (next === 'start') drawStart();
  if (next === 'wait' || next === 'piece') drawPanel();
  drawCount();
  beckonLater();
  wakeUp();
}

// ── WHAT TO DO NOW ──────────────────────────────────────────────────────────

const guide = new Guide($('guide'), { front: t.front, back: t.back2 });
let steps = [], chips = [];
function drawChips() {
  const now = [...work.moves, ...(work.binding ? [] : ['tug'])];
  if (now.join() === steps.join()) return;
  steps = now;
  chips = steps.map((m, i) => {
    const li = document.createElement('li');
    li.textContent = `${i + 1} ${t[m]}`;
    return li;
  });
  $('moves').replaceChildren(...chips);
}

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
  if (screen !== 'knit' || !work.moves.length) { drawFeel(false); return; }
  const now = Math.min(total, work.end - 1e-6), arrived = Math.abs(total - work.total) < 0.01;
  const { u } = work.at(now);
  let move = work.moves[Math.min(work.moves.length - 1, Math.floor(u))], progress = u - Math.floor(u);
  // A finished stitch: first the yarn is pulled, then the next stitch can begin.
  if (work.checking && arrived && (!work.pulled || tugging || work.done === work.stitches)) { move = 'tug'; progress = pullShown; }
  if (work.moveName === 'over' && arrived) { move = 'over'; progress = work.progress; }
  guide.draw(move, progress);
  drawFeel(arrived);
  if (move === shownMove) return;
  shownMove = move;
  hush();
  drawChips();
  const at = steps.indexOf(move);
  chips.forEach((c, i) => { c.classList.toggle('on', i === at); c.classList.toggle('past', i < at); });
  if (!looking) say($('hint'), (work.phase === 'cast' && t.castHint[move]) || t.hint[move]);
  drawCoach();
}

/** The little scale under the newest stitch. */
let felt = null;
function drawFeel(arrived) {
  const on = work.checking && arrived && !looking && work.pulled > 0;
  is('feeling', on);
  if (!on || !guide.routes) return;
  $('feelMark').style.left = `${work.pulled * 100}%`;
  if (felt === work.feel) return;
  felt = work.feel;
  $('feelWord').textContent = t[felt];
}

let ownStitches = 0;     // made by hand since the page was opened
function drawCoach() {
  const left = work.stitches - work.done;
  const help = screen === 'knit' && work.phase === 'cast' && work.done >= 4 && left > 1 && !looking && !demo;
  $('rest').hidden = !help;
  $('rest').textContent = help ? t.rest(left) : '';
  $('coach').textContent = help || looking ? '' : demo ? t.demo
    : shownMove === 'tug' ? (ownStitches < 4 && work.done < work.stitches ? t.optional : '')
    : ownStitches < 1 ? t.yours
    : work.checking && work.pulled && ownStitches < 4 ? t.again : '';
}

function drawCount() {
  const { phase, row, done, stitches } = work, mine = SWATCHES[row % 2], other = SWATCHES[(row + 1) % 2];
  const name = phase === 'cast' ? t.casting : phase === 'knit' ? t.row(row) : t.binding;
  $('count').textContent = screen === 'start' ? t.start : screen === 'piece' ? t.size(stitches, row - 1) : `${name} · ${done}/${stitches}`;
  document.body.style.setProperty('--new', phase === 'cast' ? CASTING_SWATCH : mine);
  document.body.style.setProperty('--old', phase === 'cast' ? SWATCHES[0] : other);
}

// ── THE PANELS BETWEEN ROWS ─────────────────────────────────────────────────

/** Two big buttons at most: what happens next, and something else that is possible now. */
let mainAction = null, sideAction = null;
function drawPanel() {
  const { phase, row, stitches } = work;
  let title, note, main, side = null;
  if (phase === 'cast') [title, note, main] = [t.castDone(stitches), t.castNote, [t.firstRow, startKnitting]];
  else if (phase === 'knit') {
    [title, note, main] = [t.done(row), t[evenness(work.current)], [t.turn, () => startTurn('knit')]];
    if (row > 1) side = [t.bindOff, () => startTurn('bind')];
  } else if (phase === 'ends') [title, note, main] = [t.lastLoop, t.lastNote, [t.cut, startEnding]];
  else {
    const old = viewing?.seen;
    [title, note] = [old ? t.madeOn(new Date(viewing.made)) : t.finished, old ? t.size(stitches, row - 1) : viewing?.kept === false ? t.notKept : t.kept];
    main = [old ? t.backToStart : t.another, toStart];
    if (old) side = [t.remove, () => { store.dropPiece(viewing.id); toStart(); }, t.sureRemove];
  }
  $('rowDone').textContent = title;
  $('rowFeel').textContent = note;
  mainAction = arm($('mainBtn'), main);
  sideAction = arm($('sideBtn'), side);
  arm($('undo'), phase === 'done' || ending ? null : [t.undo, () => { store.dropWork(); toStart(); }, t.sureUndo]);
}

/** Give a button its job. With a third text it asks once more before doing it. */
function arm(button, job) {
  button.hidden = !job;
  button.onclick = null;
  clearTimeout(button.calm);
  button.classList.remove('sure');
  if (!job) return null;
  const [label, act, sure] = job;
  button.textContent = label;
  button.onclick = () => {
    if (!sure || button.classList.contains('sure')) { act(); return; }
    button.classList.add('sure');
    button.textContent = sure;
    button.calm = setTimeout(() => { button.classList.remove('sure'); button.textContent = label; }, 3500);
  };
  return act;
}

function toStart() {
  viewing = null;
  show(new Knitting(), 'start');
}

function drawStart() {
  const list = store.pieces();
  $('shelf').hidden = !list.length;
  $('shelf').replaceChildren(...list.map((p) => {
    const b = document.createElement('button'), label = `${t.madeOn(new Date(p.made))}, ${t.size(p.data.stitches, p.data.row - 1)}`;
    b.type = 'button';
    b.setAttribute('aria-label', label);
    if (/^data:image\/(jpeg|png);base64,/.test(p.photo ?? '')) {
      const img = new Image(76, 76);
      img.src = p.photo;
      img.alt = '';
      b.append(img);
    } else b.textContent = `${p.data.stitches}×${p.data.row - 1}`;
    b.onclick = () => { viewing = { ...p, seen: true, photo: p.style === PHOTO_STYLE ? p.photo : null }; show(Knitting.load(p.data)); };
    return b;
  }));
}

$('ask').textContent = t.ask;
$('askNote').textContent = t.askNote;
$('sizes').append(...SIZES.map((n) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.innerHTML = `<b>${n}</b><span></span>`;
  b.lastChild.textContent = t.width[n];
  b.onclick = () => {
    sound.wake();
    ownStitches = 0;
    show(new Knitting({ stitches: n }));
    save();
    if (store.get('knitflix_play_seen_cast') !== '1') startDemo();
  };
  return b;
}));

// ── EVERY FRAME ─────────────────────────────────────────────────────────────

const still = window.matchMedia('(prefers-reduced-motion: reduce)');
let frame = 0, last = 0;
const wakeUp = () => { if (!frame && scene) { last = performance.now(); frame = requestAnimationFrame(tickFrame); } };
const chase = (value, to, rate, dt, close = 0.001) => {
  const next = value + (to - value) * (1 - Math.exp(-dt * rate));
  return Math.abs(to - next) < close ? to : next;
};

function tickFrame(now) {
  frame = 0;
  const dt = Math.min(0.05, Math.max(0, now - last) / 1000); // a frame can be stamped earlier than the call that asked for it
  last = now;
  if (demo) demonstrate(dt);
  const quick = still.matches;
  const target = work.waiting || work.phase === 'done' ? work.end : work.total;
  const before = shown;
  shown = chase(shown, target, 24, dt, 0.0015);
  const pullTo = tugging ? work.pulled : 0, pullBefore = pullShown;
  pullShown = chase(pullShown, pullTo, tugging ? 22 : 7, dt, 0.002);
  sound.slide(dt ? Math.abs(shown - before) / dt / 9 + (tugging ? Math.abs(pullShown - pullBefore) / dt / 4 : 0) : 0);

  // Turning the view, and coming back to the front to knit.
  let swinging = false;
  const free = looking || screen === 'piece';
  for (const k of ['yaw', 'pitch']) {
    const to = free ? view[k] : 0;
    scene.view[k] = chase(scene.view[k], to, quick ? 60 : 9, dt);
    if (scene.view[k] !== to) swinging = true;
  }

  // Between rows, step back to look at the whole piece.
  const back = screen !== 'knit' && screen !== 'start' && turning === null && shown === target ? 1 : 0;
  scene.pull = chase(scene.pull, back, quick ? 60 : back ? 5 : 6, dt);
  const wide = work.binding && work.phase !== 'done' ? 1 : 0;
  if (scene.binding !== wide) { scene.binding = chase(scene.binding, wide, quick ? 60 : 6, dt); guide.routes = null; }

  let turn = { t: 0, neutral: settle };
  if (turning !== null) {
    turning += dt / (quick ? 0.3 : TURN_SECONDS);
    if (turning >= 1) finishTurn();
    else turn = { t: turning, neutral: smooth(0, 0.3, turning) };
  }
  if (turning === null) {
    settle = Math.max(0, settle - dt * 3.5);
    turn = { t: 0, neutral: smooth(0, 1, settle) };
  }
  fresh = Math.min(1, fresh + dt * 1.6);

  let { done, u } = work.at(shown), over;
  const lifting = work.binding && done > 0 && done < work.stitches && u >= 4 - 1e-6;
  // The left needle first gets into place by itself; then the loop is lifted over.
  reach = lifting ? Math.min(1, u > 4.001 ? 1 : reach + dt * (quick ? 9 : 1.5)) : 0;
  if (lifting) { over = REACH * smooth(0, 1, reach) + (1 - REACH) * (u - 4); done += 1; u = 0; }
  if (work.phase === 'done' && ending < 1) {
    ending = Math.min(1, ending + dt / (quick ? 0.6 : END_SECONDS));
    if (ending === 1) finishEnding();
  }

  const started = performance.now(), { finished } = work, last2 = work.phase === 'done';
  scene.draw({
    phase: work.phase, row: work.row, done, over, ending: smooth(0, 1, ending) * 0.3 + ending * 0.7, fresh,
    below: finished.at(last2 ? -2 : -1), above: work.current,
  }, u, turn, pullShown);
  measure(performance.now() - started, now);
  if (work.phase === 'done' && ending === 1 && viewing && !viewing.photo && scene.pull === 1 && !swinging && view.yaw === 0) {
    viewing.photo = scene.photo(152, '#F1E8D8');
    const { id, made, data, photo } = viewing;
    store.keepPiece({ id, made, data, photo, style: PHOTO_STYLE });
  }

  const front = screen === 'knit' && !free && !swinging && scene.pull === 0 && scene.binding === wide;
  if (!guide.routes && front && turning === null) {
    guide.measure((p) => scene.project(p));
    const tag = $('feel'), button = $('look'), lowest = $('stage').offsetHeight - tag.offsetHeight - 12;
    let [fx, fy] = scene.project([0.35, -1.75, 0]);
    fy = Math.min(fy, lowest); // never over the panel
    const beside = fy + tag.offsetHeight > button.offsetTop - 8;
    const x = beside ? Math.min(fx, button.offsetLeft - tag.offsetWidth / 2 - 10) : fx;
    tag.style.transform = `translate(${x.toFixed(0)}px, ${fy.toFixed(0)}px)`;
    const [a, b] = [scene.project([0, 0, 0]), scene.project([1, 0, 0])];
    unit = Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  drawGuide(shown);
  is('guided', front && turning === null && settle === 0 && (!lifting || reach === 1));

  const busy = demo || swinging || pullShown !== pullTo || shown !== target || scene.pull !== back || turning !== null || settle > 0
    || fresh < 1 || scene.binding !== wide || (lifting && reach < 1) || (work.phase === 'done' && ending < 1);
  if (busy || holding !== false) frame = requestAnimationFrame(tickFrame);
  else sound.slide(0);
}

// ── THE GAME KNITS BY ITSELF ────────────────────────────────────────────────

const DEMO_SECONDS = { in: 1.6, wrap: 2.6, pull: 1.6, off: 1.2, place: 1.6, over: 2.8, tug: 1.3 }, DEMO_PAUSE = 0.9;
const REST_SECONDS = 9;  // about how long it takes when it finishes the cast-on for you

function startDemo(all = false) {
  if (demo || screen !== 'knit' || turning !== null || !scene || (work.done === work.stitches)) return;
  if (looking) look(false);
  const stitch = work.moves.reduce((sum, m) => sum + DEMO_SECONDS[m] + DEMO_PAUSE, 0);
  demo = { t: 0, wait: all ? 0.1 : DEMO_PAUSE, all, speed: all ? Math.max(4, (stitch * (work.stitches - work.done)) / REST_SECONDS) : 1 };
  beckonLater();
  guide.rest();
  hush();
  drawCoach();
  wakeUp();
}

function stopDemo() {
  if (!demo) return;
  demo = null;
  tugging = false;
  guide.rest();
  hush();
  drawCoach();
  beckonLater();
}

function demonstrate(dt) {
  const time = dt * demo.speed;
  demo.wait -= time;
  if (demo.wait > 0 || turning !== null) return;
  if (work.moveName === 'over' && reach < 1) return;
  const tug = work.checking && demo.stitched && !demo.all;
  demo.t = Math.min(1, demo.t + time / DEMO_SECONDS[tug ? 'tug' : work.moveName]);
  const want = demo.t * demo.t * (3 - 2 * demo.t);
  if (tug) {
    tugging = true;
    pullYarn(want * 0.6 - work.pulled);
    if (demo.t === 1) { stopDemo(); save(); endRowSoon(); }
    return;
  }
  if (demo.t < 1) { happened(work.advance(Math.max(0, want - work.progress))); return; }
  const name = work.moveName, events = work.advance(1.001 - work.progress);
  happened(events);
  if (!demo) return;
  demo.t = 0;
  demo.wait = DEMO_PAUSE;
  const stitched = events.some((e) => e.type === 'stitch');
  if (demo.all) { if (work.done === work.stitches) { stopDemo(); endRowSoon(); } } else {
    demo.stitched = stitched;
    if (name === 'over' || (stitched && !work.checking)) stopDemo();
  }
}

/** How often each step was made by hand. Once you know a step, its line stays away until you pause. */
const known = {}, ENOUGH = 3;
const isKnown = () => known[shownMove] >= ENOUGH;
const hush = () => is('hushed', !demo && isKnown());

/** Nobody is touching the screen: the bead shows where to drag. */
let beckonTimer = 0;
function beckonLater(wait = isKnown() ? 2500 : 900) {
  clearTimeout(beckonTimer);
  if (demo || looking || holding !== false || screen !== 'knit') return;
  beckonTimer = setTimeout(() => {
    if (!document.body.classList.contains('guided') || Math.abs(shown - work.total) > 1e-6) { beckonLater(); return; }
    is('hushed', false);
    const run = guide.beckon(shownMove, shownMove === 'tug' ? 0 : work.progress, still.matches);
    run?.then((done) => { if (done) beckonLater(6000); });
  }, wait);
}

// ── FROM ONE ROW TO THE NEXT ────────────────────────────────────────────────

function startKnitting() { // after casting on: the loops are already on the left needle
  if (!work.waiting || work.phase !== 'cast') return;
  work.nextRow('knit');
  shown = 0;
  fresh = 0;
  sound.tick(0.9);
  go('knit');
  save();
}

function startTurn(next = 'knit') {
  if (!work.waiting || work.phase !== 'knit' || turning !== null || shown < work.end) return;
  if (looking) look(false);
  turnTo = next;
  turning = 0;
  is('is-turning', true);
  setTimeout(() => is('is-turning', false), TURN_SECONDS * 1000);
  sound.tick(0.8);
  wakeUp();
}

function finishTurn() {
  scene.addRow(work.finished.at(-1), work.row - 1);
  work.nextRow(turnTo);
  shown = 0;
  settle = 1;
  turning = null;
  go('knit');
  save();
}

/** The yarn is cut: this piece is finished, and kept. */
function startEnding() {
  if (work.phase !== 'ends' || shown < work.end) return;
  if (looking) look(false);
  work.fasten();
  ending = 0;
  viewing = { id: `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, made: Date.now(), data: work.save(), photo: null };
  viewing.kept = store.keepPiece({ id: viewing.id, made: viewing.made, data: viewing.data, photo: null });
  if (viewing.kept) store.dropWork();
  document.body.dataset.screen = 'ending';
  $('rowDone').textContent = t.ending;
  $('rowFeel').textContent = '';
  arm($('undo'), null);
  sound.tick(1.9, 0.8); // snip
  setTimeout(() => sound.tick(2.3, 0.6), 90);
  buzz(12);
  wakeUp();
}

function finishEnding() {
  sound.tick(1.35, 0.5);
  go('piece');
}

const buzz = (ms) => { if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(ms); };

function happened(events) {
  if (!events.length) return;
  for (const e of events) {
    if (e.type === 'move') {
      if (!demo) known[e.move] = (known[e.move] ?? 0) + 1;
      if (e.move === 'in') { sound.tick(1, 0.9); buzz(8); }
      if (e.move === 'pull') sound.tick(1.35, 0.35);
      if (e.move === 'off' || e.move === 'place') { sound.tick(0.82, 1); buzz(14); }
      if (e.move === 'over') { sound.tick(1.15, 0.7); buzz(14); store.set('knitflix_play_seen_over', '1'); }
      if (e.move === 'place') store.set('knitflix_play_seen_cast', '1');
      if (work.moveName === 'over' && !demo && store.get('knitflix_play_seen_over') !== '1') setTimeout(() => { if (holding === false) startDemo(); }, 500);
    } else if (e.type === 'stitch') {
      if (!demo) ownStitches++;
      drawCount();
    } else if (e.type === 'row' || e.type === 'ends') go('wait');
  }
  save();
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
  if (looking || screen === 'piece') {
    view.yaw = Math.max(-1, Math.min(1, view.yaw - px[0] * 0.008));
    view.pitch = Math.max(-0.5, Math.min(1.1, view.pitch + px[1] * 0.008));
    wakeUp();
    return;
  }
  if (screen === 'wait') {
    if (swiped !== null) swiped += Math.abs(px[0]);
    if (swiped > 30 && work.phase === 'knit') startTurn('knit');
    return;
  }
  if (screen !== 'knit' || (work.moveName === 'over' && reach < 1)) return;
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
    if (work.done === work.stitches) return;
  }
  const parts = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 0.05));
  dx /= parts; dy /= parts;
  for (let i = 0; i < parts && stopped === null && screen === 'knit'; i++) {
    const events = work.advance(traceStep(work.moveName, work.progress, dx, dy, work.nextName));
    if (events.length) { stopped = now; happened(events); }
  }
  wakeUp();
}

/** The thumb is lifted. The last stitch of a row has been pulled, or left as it is: the row is done. */
function letGo() {
  const last = work.checking && work.done === work.stitches && going;
  if (!looking && screen === 'knit') happened(work.settle());
  if (going === 'tug') { known.tug = (known.tug ?? 0) + 1; save(); }
  tugging = false;
  stopped = null;
  going = null;
  if (last) endRowSoon();
  wakeUp();
}

function endRowSoon() { // unless the thumb comes back to pull once more
  if (work.done < work.stitches) return;
  const row = work;
  setTimeout(() => { if (row === work && holding === false && !looking) { happened(work.finishRow()); wakeUp(); } }, 650);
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
  is('looking', on);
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
  hush();
  is('holding', true);
  from = [e.clientX, e.clientY];
  swiped = screen === 'wait' ? 0 : null;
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
  is('holding', false);
  letGo();
  beckonLater();
});
area.addEventListener('contextmenu', (e) => e.preventDefault());
$('show').addEventListener('click', () => startDemo());
$('rest').addEventListener('click', () => startDemo(true));
$('look').addEventListener('click', () => look(!looking));
$('lookWord').textContent = t.look;

let muted = store.get('knitflix_play_muted') === '1';
function drawMute() {
  sound.setMuted(muted);
  $('mute').setAttribute('aria-label', muted ? t.unmute : t.mute);
  $('mute').setAttribute('aria-pressed', String(muted));
}
$('mute').addEventListener('click', () => { muted = !muted; store.set('knitflix_play_muted', muted ? '1' : '0'); drawMute(); });

// ── DAY AND NIGHT ───────────────────────────────────────────────────────────

const { LOOK } = window; // shared with the app: the clock decides, the button overrides it until the next change
function drawLook() {
  $('lookBtn').setAttribute('aria-label', LOOK.get() === 'day' ? t.toNight : t.toDay);
  scene?.dress(LOOK.get());
  drawRound();
  wakeUp();
}
function drawRound() {
  const { width, height } = $('stage').getBoundingClientRect(), top = $('top').getBoundingClientRect().bottom;
  if (width) drawBackdrop(width, height, top, top + (height - top) * 0.5);
}
$('lookBtn').addEventListener('click', () => { LOOK.set(LOOK.get() === 'day' ? 'night' : 'day'); drawLook(); });
const followClock = () => { if (LOOK.tick()) drawLook(); };
setInterval(followClock, 60000);

// ── SIZE AND SPEED ──────────────────────────────────────────────────────────

function resize() {
  drawRound();
  const { width, height } = $('stage').getBoundingClientRect();
  if (!scene || !width) return;
  const top = $('top').getBoundingClientRect().bottom;
  scene.resize(width, height, (top + (height - top) * 0.5) / height);
  guide.routes = null;
  guide.rest();
  beckonLater();
  // Changing the size wipes the picture: draw it again before the screen shows the gap.
  cancelAnimationFrame(frame);
  last = performance.now();
  tickFrame(last);
}
new ResizeObserver(resize).observe($('stage'));
document.addEventListener('visibilitychange', () => { if (!document.hidden) { followClock(); wakeUp(); } });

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
drawLook();
const saved = store.loadWork();
if (saved) show(saved); else toStart();
if (scene && work.waiting) scene.pull = 1;
resize();

// Only on the development server: jump to any moment, for looking closely.
if (import.meta.env?.DEV) {
  window.__knit = {
    get work() { return work; }, get screen() { return screen; }, scene, show, Knitting, store,
    /** Draw now, without waiting for the browser. */
    tick(ms = 16, times = 1) {
      for (let i = 0; i < times; i++) { cancelAnimationFrame(frame); last = performance.now() - ms; tickFrame(performance.now()); }
    },
    /** A piece with so many rows, about to start `phase`. */
    make(stitches, rows, phase = 'knit') {
      const k = new Knitting({ stitches });
      const whole = () => { while (!k.waiting && k.moves.length) { k.advance(1.001); if (k.checking) k.pull(0.45 + 0.3 * Math.random()); if (k.done === k.stitches) k.finishRow(); } };
      if (phase === 'cast') return k;
      whole();
      for (let r = 0; r < rows; r++) { k.nextRow('knit'); whole(); }
      if (phase !== 'wait') k.nextRow(phase === 'done' || phase === 'ends' ? 'bind' : phase);
      if (phase === 'done' || phase === 'ends') { whole(); if (phase === 'done') k.fasten(); }
      return k;
    },
  };
}
