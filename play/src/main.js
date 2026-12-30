// The knitting game: touch in, stitches out.
import { Knitting, FABRICS, SIZES, evenness, FIBRES, swatch, learn } from './stitches.js';
import { Thumb, isTug, tugWay, routeOf, routeNow, choices, heading } from './trace.js';
import { drawChart, cellSize, shownStitches, chartIcon, fromBack, rowToRead } from './chart.js';
import { openCharts } from './importer.js';
import { timesIn } from './own.js';
import { Scene, PHOTO_STYLE } from './scene.js';
import { outfit, underLight, areColours, BASKET, HOUSE } from './colour.js';
import { Guide } from './guide.js';
import { drawBackdrop } from './backdrop.js';
import { smooth, handle, hookSide, REACH, depth } from './paths.js';
import { NAMES } from './longtail.js';
import { LESSON_STITCHES, PARTS, part, isNew, timeToDrop, canFinishRow } from './lesson.js';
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
$('back').setAttribute('aria-label', t.home);
$('show').setAttribute('aria-label', t.show);
$('unknitWord').textContent = t.unknit;
$('swapWord').textContent = t.swap.go;
$('uprightWord').textContent = t.upright;
$('uprightNote').textContent = t.uprightNote;
/** The name of a fabric. A chart of your own has the name you gave it. */
const called = (name) => FABRICS[name].own?.name ?? t.fabric[name];

// ── STATE ───────────────────────────────────────────────────────────────────

let work = null;         // the piece on the needles, or the finished one being looked at
let screen = 'start';    // start | yarn (choosing one) | swap (another fabric for this piece) | colour (of the yarn, from any of the others) | knit | wait (between rows) | card (the lesson says something) | piece
let lesson = null;       // { practised } while a piece is knitted as the lesson; practised = has picked up a dropped stitch
let before = null;       // choosing colours: the screen you came from, and will go back to
let viewing = null;      // the finished piece on screen: { id, made, data, photo }
let aside = null;        // { work, lesson } the piece that was on the needles, while you look for something else to knit, or for another fabric for it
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
let frontShown = 0;      // on which side of the needles the yarn is drawn: 0 = behind, 1 = in front
let brought = null;      // the stitch for which the yarn was moved to the other side: { stitch, name }
let looking = false;     // turning the view instead of knitting
const view = { yaw: 0, pitch: 0 };
let demo = null;         // { t, wait, all, slip, undo } while the game knits by itself; slip = and drops a stitch, undo = and un-knits it: your turn
// Mistakes. What is drawn follows the rules a little later, so that nothing jumps.
let way = null;          // { stitch, wrong, extra } how the yarn is drawn going round
let slipShown = 0;       // 0..1, how far the needles are drawn apart
let falling = null;      // { t, runs, was, u } while a dropped stitch comes undone
let fixing = null;       // { t, kind, behind } while a loop on the left needle is put right: the first one, or the one behind it
let hooking = null;      // { job, up, out } the crochet hook: at which row, how far up, how far away
let scene;
const phone = window.matchMedia('(max-width: 479px)'); // the same as in play.css
const sideways = window.matchMedia('(orientation: landscape) and (max-height: 500px) and (pointer: coarse)');

try {
  scene = new Scene($('stage'));
} catch (e) {
  console.error(e);
  $('failed').textContent = t.failed;
  $('failed').hidden = false;
  document.body.classList.add('no-3d');
}

/** Choosing colours is only a side step. */
const place = () => (screen === 'colour' ? before.screen : screen);
const save = () => { if (work && work.phase !== 'done' && place() !== 'start') store.saveWork(work); }; // on the first screen it is not a piece yet

/** Put a piece on the screen: a new one, the one from last time, or a finished one. */
function show(k, on) {
  work = k;
  const { phase, finished } = k;
  // The row on the needle, and the one it hangs from, are drawn as they are knitted. The rest never changes.
  const top = phase === 'done' ? -2 : -1;
  scene?.dress(LOOK.get(), k.colours);
  scene?.reset(k.stitches, finished.slice(0, top), finished.at(top), k.parts, k.fibre, k.long);
  shown = k.total;
  turning = null;
  settle = 0; fresh = 1; pullShown = 0; tugging = false;
  reach = k.moveName === 'over' ? 1 : 0;
  way = { stitch: k.done, wrong: k.wrong, extra: k.wraps > 1 ? 1 : 0 };
  frontShown = k.front && !k.waiting ? 1 : 0;
  brought = null;
  praised = yourTurn = null; // what the last piece was told
  slipShown = 0;
  falling = fixing = hooking = lit = null;
  ending = phase === 'done' ? 1 : 0;
  if (scene) { scene.flip = overTo(); scene.slinging = k.slinging ? 1 : 0; }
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
  if (next === 'yarn') drawYarn();
  if (next === 'swap') drawSwap();
  if (next === 'colour') drawColours();
  if (next === 'wait' || next === 'card' || next === 'piece') drawPanel();
  drawCorner();
  drawCount();
  beckonLater();
  wakeUp();
}
/** On the picture lies a sample to look at, and to turn. */
const sampling = () => place() === 'yarn' || screen === 'swap';

// ── WHAT TO DO NOW ──────────────────────────────────────────────────────────

const guide = new Guide($('guide'), { front: t.inFront, back: t.behind }, { in: t.in, inP: t.in, front: t.front, back: t.front });
let steps = [], chips = [];
function drawChips(move) {
  const first = work.ladder ? null : move === work.carry ? work.carry : brought?.stitch === work.done && !work.checking ? brought.name : null; // moving the yarn comes before the stitch
  const maybe = work.free && work.phase === 'knit' && !work.ladder; // the yarn has to be moved, or not: that is for you to see
  const moves = work.ladder ? work.moves : work.movesOf(move === 'tug' ? work.done - 1 : work.done);
  const now = falling ? steps : [...(maybe ? ['yarn'] : first ? [first] : []), ...moves, ...(work.binding || work.ladder || work.slinging || moves[0] === 'yo' ? [] : ['tug'])];
  if (now.join() === steps.join()) return;
  steps = now;
  chips = steps.map((m, i) => {
    const li = document.createElement('li');
    li.textContent = m === 'yarn' ? t.yarn : steps.length === 1 ? t[m] : `${i + (steps[0] === 'yarn' ? 0 : 1)} ${t[m]}`;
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

/** Something that can be put right at this moment: a key of t.trouble. */
function trouble() {
  if (falling) return 'falling';
  if (demo?.slip && work.moveName === 'pull') return 'early';
  if (screen !== 'knit' || fixing) return null;
  if (work.ladder) return work.moveName === 'lift' ? 'lift' : hookSide(work.row - 1 - work.ladder[0], work.under(work.ladder[0]).purl) > 0 ? 'front' : 'back';
  if (work.moveName === 'pull' && work.progress < 0.5) return work.wrong ? 'wrong' : work.wraps > 1 ? 'twice' : null;
  if (work.misread) return 'misread';
  return work.move === 0 && work.progress < 0.3 ? work.loops[work.odd]?.kind ?? null : null;
}

/** Put it right, without knitting it again. */
function putRight() {
  const what = trouble();
  stopDemo();
  if (what === 'wrong' || what === 'twice') work.unwrap();
  else if (what === 'misread') work.back();
  else if (what === 'turned' || what === 'double') startFixing();
  else if (what) { if (hooking) hooking.left = true; happened(work.skip()); endRowSoon(); }
  sound.tick(0.9, 0.6);
  shownMove = null;
  guide.rest();
  drawCount();
  save();
  beckonLater();
  wakeUp();
}

const startFixing = () => { fixing = { t: 0, behind: work.odd, kind: work.fixNext() }; };
/** Two loops are only knitted together when both sit as they should. If not, the game sees to that before the needle goes in. */
function tidyUp() {
  if (work.how !== 'two' || work.move || work.odd < 0) return false;
  startFixing();
  sound.tick(0.9, 0.6);
  shownMove = null;
  wakeUp();
  return true;
}

/** Un-knit one stitch. */
function unknit() {
  if (screen !== 'knit' || turning !== null || falling || fixing || !work.canGoBack) return;
  stopDemo();
  const begun = work.move > 0, { kind } = work.current.at(-1) ?? {};
  work.back();
  if (!begun) { // it is drawn the way it was made
    way = { stitch: work.done, wrong: kind === 'turned', extra: kind === 'double' ? 1 : 0 };
    shown = Math.min(shown, work.beyond - 1e-5);
  }
  sound.tick(0.75, 0.6);
  buzz(8);
  shownMove = null;
  guide.rest();
  drawCount();
  save();
  beckonLater();
  wakeUp();
}

let shownMove = null, shownAt = 0;
function drawGuide(total) {
  if (screen !== 'knit' || !work.moves.length) { drawFeel(false); return; }
  const now = Math.min(total, work.end - 1e-6), arrived = Math.abs(total - work.total) < 0.01;
  const { done, u } = work.at(now), moves = work.ladder ? work.moves : work.movesOf(done);
  let move = moves[Math.min(moves.length - 1, Math.floor(u))], progress = u - Math.floor(u);
  // A finished stitch: first the yarn is pulled, then the next stitch can begin.
  if (work.checking && arrived && (!work.pulled || tugging || work.done === work.stitches)) { move = 'tug'; progress = pullShown; }
  else if (work.carry && arrived) { move = work.carry; progress = move === 'front' ? frontShown : 1 - frontShown; }
  if (work.moveName === 'over' && arrived) { move = 'over'; progress = work.progress; }
  if (work.ladder) { move = work.moveName; progress = hooking?.job === ladderJob() ? hooking.up : 0; }
  else if (work.moveName === 'wrap' && work.wrong) { move = 'wrap'; progress = 0; }  // the arrow always shows the right way
  else if (work.moveName === 'wrap' && work.wraps > 1) { move = 'pull'; progress = 0; }
  // Reading a chart, before a stitch is begun: two ways to go on, and the game does not say which.
  const choose = work.choosing && arrived && !work.progress && !tugging && !demo && !trouble();
  if (choose) { move = 'choose'; progress = 0; }
  shownAt = progress;
  const how = arrived && !(work.checking && move === 'tug') ? work.how : work.howOf(done);
  const purl = move === 'tug' ? work.front : arrived ? work.purl : isPurl(done), route = routeOf(move, purl, how);
  if (choose) { const { in: needle, carry } = choices(work.front); guide.draw(needle, 0, carry); } else guide.draw(route, progress);
  const fingers = work.slinging && (done === 1 || done === 2) && /under|catch|fetch/.test(route); // whose are they? Only for the first loops, and while they hold still
  guide.call(fingers ? Object.fromEntries(Object.entries(NAMES).map(([name, at]) => [name, [t[name], ...scene.project(at)]])) : {});
  drawFeel(arrived);
  if (work.choosing && !arrived && !work.progress && !demo) { shownMove = null; return; } // on the way back
  is('can-go-back', work.canGoBack && !demo && !looking && !falling && turning === null);
  const problem = trouble(), left = problem && work.ladder ? work.ladder.length : '', now2 = `${route} ${problem} ${left}`;
  if (now2 === shownMove) return;
  shownMove = now2;
  hush();
  drawChips(move);
  drawKind();
  const at = choose ? 1 : steps.indexOf(steps[0] === 'yarn' && (move === 'front' || move === 'back') ? 'yarn' : move);
  chips.forEach((c, i) => { c.classList.toggle('on', i === at || (choose && i === 0)); c.classList.toggle('past', !choose && i < at && steps[i] !== 'yarn'); });
  if (!looking) say($('hint'), choose ? t.read[rowSide(work.row)] : problem === 'misread' ? t.misread(work.wanted, fromBack(work.row)) : t.trouble[problem]?.[0] ?? ((work.phase === 'cast' && t.castHint[move]) || (purl && t.purlHint[move]) || (how === 'two' && t.twoHint[move]) || t.hint[move]));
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
let hooked = 0;          // rungs of this ladder that are done
let praised = null;      // in the lesson: where a stitch has just been picked up
let yourTurn = null;     // where a new stitch has just been shown
const here = () => `${work.row} ${work.total}`;
function drawCoach() {
  const left = work.stitches - work.done;
  const ready = screen === 'knit' && !looking && !demo && !falling && !fixing;
  const help = ready && work.phase === 'cast' && work.done >= 4 && left > 1 ? t.rest(left)
    : ready && lesson && canFinishRow(work, lesson.practised) ? (work.binding ? t.learn.restBind(left) : t.learn.restKnit) : null;
  const problem = !looking && !demo && trouble(), rungs = work.ladder?.length ?? 0;
  const job = problem && rungs > 1 && hooked > 0 ? [t.rungs(rungs), () => startDemo(true)]
    : problem && t.trouble[problem][1] && !(work.ladder && (lesson || !work.canSkip)) ? [t.trouble[problem][1], putRight]
    : help ? [help, () => startDemo(true)] : null;
  $('rest').hidden = !job;
  $('rest').textContent = job ? job[0] : '';
  $('rest').onclick = job && job[1];
  const tug = shownMove?.startsWith('tug'), choose = shownMove?.startsWith('choose');
  $('coach').textContent = job || looking || falling ? '' : demo ? t.demo
    : lesson && praised === here() ? t.learn.mended
    : yourTurn === here() ? (work.slinging && !work.done ? t.yourKnot : t.yourTurn)
    : work.slinging && !work.done && !work.move ? t.tail
    : lesson && tug && part(work) === 2 && work.done === 1 ? t.learn.tug
    : tug && work.carry && !work.free ? t.bring[work.carry]
    : tug && work.how ? t.comes[work.how]
    : tug ? (ownStitches < 4 && work.done < work.stitches ? t.optional : '')
    : choose ? ((known.choose ?? 0) < 8 ? t.yarnSide : '')
    : ownStitches < 1 ? t.yours
    : work.checking && work.pulled && ownStitches < 4 ? t.again : '';
}

function drawCount() {
  const { phase, row, done, stitches } = work, { swatches, casting } = outfit(work.colours, LOOK.get()), mine = swatches[row % 2], other = swatches[(row + 1) % 2];
  const name = phase === 'cast' ? t.casting : phase === 'knit' ? t.row(row) : t.binding;
  is('lesson', !!lesson);
  drawKind();
  $('count').textContent = screen === 'start' ? t.start : screen === 'colour' ? colourName() : screen === 'yarn' ? t.fibre[work.fibre][0] : screen === 'swap' ? `${called(work.fabric)}${FABRICS[work.fabric].chart ? ` · ${t.swap.chart}` : ''}` : screen === 'piece' ? t.size(stitches, row - 1) : screen === 'wait' && hasCard() ? t.next(rowToRead(work)) : `${name} · ${done}/${stitches}`;
  const { style } = document.body;
  style.setProperty('--new', phase === 'cast' ? underLight(casting) : mine);
  style.setProperty('--old', phase === 'cast' ? swatches[0] : other);
  swatches.forEach((colour, i) => style.setProperty(`--yarn-${i}`, colour)); // on the button, and in the chart
  const coming = (screen === 'knit' || screen === 'wait') && work.coming, soon = coming && !(hasCard() && coming.from === rowToRead(work)); // that chart has its name already
  $('coming').hidden = !soon;
  $('coming').textContent = soon ? t.coming(coming.from, called(coming.fabric)) : '';
  drawCard();
}

// ── THE CHART ───────────────────────────────────────────────────────────────

const rowSide = (r) => (fromBack(r) ? 'back' : 'front');
/** The chart lies on the picture while there is a row to read. */
const hasCard = () => work.chartAt(rowToRead(work)) && (screen === 'knit' ? work.phase === 'knit' : screen === 'wait' && work.phase !== 'ends');
let card = '';
const FOLDED = 'knitflix_play_chart';
let folded = store.get(FOLDED) === 'folded'; // only the row to read: more room for the knitting
function drawCard() {
  const on = hasCard();
  is('reading', on);
  $('chart').hidden = $('fold').hidden = !on;
  if (on) {
    const { offsetWidth: width, offsetHeight: height } = document.body, [rows, most] = folded ? [1, 20] : height < 700 ? [3, 17] : [5, 18];
    const room = Math.min(width - (phone.matches ? 32 : 56), 640), part = shownStitches(work, room), svg = drawChart(work, cellSize(part[1] - part[0], room, most), rows, part);
    if (svg !== card) $('chart').innerHTML = card = svg;
    $('chart').setAttribute('aria-label', t.chartLabel(rowToRead(work), fromBack(rowToRead(work))));
    $('fold').setAttribute('aria-label', folded ? t.unfold : t.fold);
    $('fold').setAttribute('aria-expanded', String(!folded));
  }
  if (stageTop() !== lastTop) resize();
}
/** A tap on the chart folds it, or opens it again. */
function fold() {
  folded = !folded;
  store.set(FOLDED, folded ? 'folded' : '');
  drawCard();
}
$('fold').addEventListener('click', fold); // with the keyboard. A finger lands on the area for dragging: see TOUCH

/** Stitch number `i` of this row, made already or still to come: is it a purl stitch? */
const isPurl = (i) => !!(i < work.done ? work.current[i].purl : work.choosing && shown > work.total + 0.01 ? work.front : work.purl); // taken back: the way it was begun
/** The small line at the top: the lesson's step, or the fabric and which stitch comes now. */
function drawKind() {
  const plain = work.fabric === 'garter', to = rowToRead(work);
  is('mixed', sampling() || screen === 'colour' || (screen !== 'start' && (!plain || work.fabrics.length > 1)));
  $('title').textContent = lesson ? t.learn.name(part(work), PARTS) : screen === 'colour' ? t.colour.ask : screen === 'start' ? t.title : screen === 'yarn' ? t.askYarn : screen === 'swap' ? t.swap.ask
    : screen === 'piece' ? `${t.fabrics(work.fabrics.map((name) => called(name)))} · ${t.fibre[work.fibre][0]}`
    : hasCard() ? `${called(work.fabricOf(to))} · ${screen === 'knit' && !work.free && !work.purl ? t[work.how ?? 'knit'] : t.side[rowSide(to)]}`
    : `${called(work.fabric)}${work.phase === 'knit' && screen === 'knit' && !plain ? ` · ${work.purl ? t.purl : t.knit}` : ''}`;
}

// ── THE PANELS BETWEEN ROWS ─────────────────────────────────────────────────

/** Two big buttons at most: what happens next, and something else that is possible now. */
let mainAction = null, sideAction = null;
function drawPanel() {
  const { phase, row, stitches } = work;
  let title, note, main, side = null;
  if (screen === 'card') {
    const [head, words, yes, no] = phase !== 'cast' ? t.learn.drop : work.long ? t.learn.castLong : t.learn.cast;
    [title, note] = [head, typeof words === 'function' ? words(stitches) : words];
    if (phase === 'cast') { main = [yes, () => { go('knit'); startDemo(); if (demo) demo.undo = work.long; }]; side = [no, () => { store.dropWork(); toStart(); }]; drawWays(); }
    else { main = [yes, () => { go('knit'); startDemo(false, true); }]; side = [no, () => { practise(); go('knit'); }]; }
  } else if (phase === 'cast') [title, note, main] = [t.castDone(stitches), castNote(), work.long ? [t.firstTurn, () => startTurn('knit')] : [t.firstRow, startKnitting]];
  else if (phase === 'knit') {
    const [fabric, own] = work.rowIn(row), next = work.fabricOf(row + 1), wrong = hasCard() && work.misreads(row).length; // the dots are on the chart
    [title, note, main] = [t.done(row), t[evenness(work.current)], [next !== 'stockinette' ? t.turn : work.frontAfter('knit') ? t.turnPurl : t.turnKnit, () => startTurn('knit')]];
    if (wrong) note = t.differs(wrong);
    else if (next !== fabric) note = t.begins(called(next)) + (work.freeAt(row + 1) ? t.beginsChart : work.chartAt(row + 1) ? t.beginsLace : '');
    else if (work.chartAt(row)) note = FABRICS[fabric].ends(own) ? t.complete : (work.free ? t.nextRow : FABRICS[fabric].own ? t.nextLed : t.nextLace)[rowSide(row + 1)];
    const odd = work.current.filter((s) => s.kind === 'turned' || s.kind === 'double').length;
    if (work.dropped) note = t.noteGap(work.dropped); else if (odd) note = t.noteOdd(odd);
    if (row > 1 && !work.dropped) side = [t.bindOff, () => startTurn('bind')];
    if (lesson && !work.dropped) { // here binding off is what comes next
      const [words, label] = row > 1 ? t.learn.bind : t.learn.turn;
      if (!odd) note = words;
      if (side) [main, side] = [side, [label, main[1]]]; else main[0] = label;
    }
  } else if (phase === 'ends') [title, note, main] = [t.lastLoop, t.lastNote, [t.cut, startEnding]];
  else {
    const old = viewing?.seen;
    const first = viewing?.first;
    [title, note] = first ? [t.learn.done[0], viewing.kept ? t.learn.done[1] : t.notKept] : [old ? t.madeOn(new Date(viewing.made)) : t.finished, old ? t.size(stitches, row - 1) : viewing?.kept === false ? t.notKept : likeChart(work) ? t.same : t.kept];
    main = [old ? t.backToStart : first ? t.learn.done[2] : t.another, toStart];
    if (old) side = [t.remove, () => { store.dropPiece(viewing.id); toStart(); }, t.sureRemove];
  }
  $('rowDone').textContent = title;
  $('rowFeel').textContent = note;
  mainAction = arm($('mainBtn'), main);
  sideAction = arm($('sideBtn'), side);
}

/** What to know before row 1. With a long tail there are two ends of yarn now, and only one is the right one. */
const castNote = () => (work.long && (lesson || !(FABRICS[work.fabric].chart || FABRICS[work.fabric].how)) ? t.ballNote : lesson ? t.learn.knit : t.castNote[work.fabric] ?? t.castNoteChart);

const likeChart = (k) => k.fabrics.some((name) => FABRICS[name].chart) && k.finished.every((_, r) => !k.misreads(r).length);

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
  if (lesson) endLesson();
  show(new Knitting({ fibre: lastYarn(), colours: lastColours() }), 'start');
}

// ── STARTING OVER ───────────────────────────────────────────────────────────

/** The piece on the needles is only put aside. It stays there, also when the page is closed, until a new one is cast on. */
function putAside() {
  save();
  aside = { work: Knitting.load(work.save()) ?? work, lesson }; // as after opening the page again: a move that was half done starts again
}
/** At any moment: another yarn, or the same one again. */
function startOver() {
  putAside();
  picked = { size: work.stitches, charts: !!FABRICS[work.fabric].chart, fabric: work.fabric };
  if (!lesson) { sample(work.fabric, work.fibre, 'yarn'); return; }
  lesson = null; // to the first screen: there the lesson can begin again, or something of your own
  toStart();
}
/** Back to the piece that was put aside. */
function carryOn() {
  const { work: k } = aside;
  ({ lesson } = aside);
  aside = viewing = null;
  show(k, lesson && isNew(k) ? 'card' : undefined);
  endRowSoon();
  lessonSoon();
  helpSoon();
}
/** A new piece takes its place. If it has rows already, the game asks first. */
const sureNew = () => (aside?.work.hasRows ? t.sureNew : undefined);

/** In the corner: another fabric, and starting over; or the way back to the piece. And in the header, the colours: not for a finished piece, nor for a sample of another fabric. */
function drawCorner() {
  is('picks-way', screen === 'yarn' || (screen === 'card' && work.phase === 'cast'));
  is('can-dye', ['start', 'yarn', 'knit', 'wait', 'card', 'colour'].includes(screen));
  $('dyes').setAttribute('aria-pressed', String(screen === 'colour'));
  const knitting = screen === 'knit' || screen === 'wait' || (screen === 'card' && work.phase !== 'cast'); // the lesson's first card has its own way back
  const swap = knitting && !lesson && work.startOf('garter') !== null; // not in the lesson, nor once it is being bound off
  is('can-swap', swap);
  $('swap').hidden = !swap;
  $('restart').hidden = !knitting && !(aside && screen !== 'piece');
  $('restart').classList.toggle('to-piece', !!aside);
  $('restartWord').textContent = aside ? t.carryOn : t.restart;
}
$('restart').addEventListener('click', () => (aside ? carryOn() : startOver()));

// ── ANOTHER FABRIC ON THE SAME PIECE ────────────────────────────────────────

/** A sample of each one lies on the picture, in the yarn of this piece. What has been knitted stays: see change() in stitches.js. */
$('swap').addEventListener('click', () => {
  sound.wake();
  putAside();
  sample((aside.work.coming ?? aside.work).fabric, work.fibre, 'swap');
});
function drawSwap() {
  const { work: k } = aside, { fabric } = work, [words, label] = swapWords(k, fabric);
  $('ask').textContent = words;
  // Yours as well, when the piece is wide enough; and what is on the needles now, also when you have thrown away that chart
  const yours = store.charts().map((chart) => learn(chart)).filter((name) => timesIn(FABRICS[name].own, k.stitches)), fit = [...new Set([...ALL, ...yours, k.fabric, fabric])];
  if ($('patterns').dataset.fit !== fit.join()) {
    $('patterns').dataset.fit = fit.join();
    $('patterns').replaceChildren(...fit.map((name) => fabricButton(name, () => { if (work.fabric !== name) sample(name, work.fibre, 'swap'); })));
  }
  mark('patterns', fit.indexOf(fabric));
  arm($('learn'), null);
  arm($('charts'), [label, () => {
    if (fabric !== (k.coming ?? k).fabric) k.change(fabric);
    carryOn();
    save();
  }]);
  $('charts').classList.add('first');
}
/** What happens when this piece goes on in that fabric: a sentence, and the words on the button. */
function swapWords(k, fabric) {
  const w = t.swap, { row, coming, untouched } = k, from = k.startOf(fabric);
  if (fabric === k.fabric) return coming ? [w.instead(coming.from, called(coming.fabric)), w.stay] : [w.now, t.carryOn];
  if (fabric === coming?.fabric) return [w.chosen(coming.from), t.carryOn];
  if (k.phase === 'cast') return [w.cast, w.use];
  if (FABRICS[fabric].how && k.dropped) return [w.gaps, w.from(from)];
  return [from > row + (untouched ? 0 : 1) ? w.front(from) : untouched ? w.atOnce(from) : k.waiting ? w.kept : w.after, w.from(from)];
}

// ── A NEW PIECE ─────────────────────────────────────────────────────────────

let asked = []; // how far you were
/** First how many stitches, then which fabric, then which yarn. `size` = that has been chosen; `charts` = and to follow a chart. */
function drawStart(size, charts = false) {
  asked = [size, charts];
  is('charting', !!size && charts);
  $('ask').textContent = !size ? t.ask : charts ? t.askChart : t.askFabric;
  offer(size ? 'fabrics' : 'sizes');
  $('fabrics').replaceChildren(...(size ? ALL.filter((name) => !!FABRICS[name].chart === charts).map((name) => fabricButton(name, () => {
    picked = { size, charts, fabric: name };
    sample(name, work.fibre, 'yarn');
  })) : []));
  const learned = store.get(LEARNED) === '1';
  arm($('learn'), charts ? [t.backToStart, () => drawStart(size)] : size ? [aside ? t.otherSize : t.backToStart, () => drawStart()] : [learned ? t.learn.again : t.learn.start, startLesson, sureNew()]);
  arm($('charts'), size && !charts ? [t.charts, () => drawStart(size, true)] : [t.book.open, openBook]);
  $('charts').classList.remove('first');
  $('learn').classList.toggle('first', !learned && !size);
  const list = store.pieces();
  $('shelf').hidden = !list.length || !!size;
  $('shelf').replaceChildren(...list.map((p) => {
    const b = document.createElement('button'), label = `${t.madeOn(new Date(p.made))}, ${t.size(p.data.stitches, p.data.row - 1)}, ${t.fibre[p.data.fibre ?? 'merino'][0]}`;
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

const ALL = Object.keys(FABRICS);
function fabricButton(name, act) {
  const b = document.createElement('button');
  b.type = 'button';
  b.innerHTML = SAMPLES[name] ?? chartIcon(name);
  b.append(called(name));
  b.onclick = act;
  return b;
}
/** One kind of choice at a time lies on the panel. Was it this one already? */
function offer(id) {
  const same = !$(id).hidden;
  for (const other of ['sizes', 'fabrics', 'yarns', 'patterns', 'colours']) $(other).hidden = other !== id;
  return same;
}
/** In a row to swipe, the one you look at is marked, and in view. */
function mark(id, at) {
  const behavior = offer(id) && !still.matches ? 'smooth' : 'auto', buttons = [...$(id).children];
  buttons.forEach((b, i) => b.setAttribute('aria-pressed', String(i === at)));
  buttons[at].scrollIntoView({ behavior, block: 'nearest', inline: 'center' });
}
/** A sample lies on the picture. The next one is seen from the same angle, to compare them. */
function sample(fabric, fibre, on) {
  const { yaw, pitch } = view;
  show(swatch(fabric, fibre, work.colours, FABRICS[fabric].own ? (on === 'yarn' ? picked.size : aside.work.stitches) : 8), on); // of a chart of your own you see it as wide as it will be
  Object.assign(view, { yaw, pitch });
}

/** Small drawings of the fabrics: ridges, columns of Vs, and both in turns. */
const SAMPLES = (() => {
  const v = (x) => [2, 9, 16].map((y) => `M${x} ${y}l3 5.5l3 -5.5`).join(''), ridge = (x, n) => [5, 12, 19].map((y) => `M${x} ${y}${'q2 -4 4 0t4 0'.repeat(n)}`).join('');
  const svg = (d) => `<svg class="icon" width="46" height="24" viewBox="0 0 46 24" aria-hidden="true"><path d="${d}"/></svg>`;
  return { garter: svg(ridge(3, 5)), stockinette: svg([1, 10.5, 20, 29.5, 39].map(v).join('')), rib: svg(v(1) + v(10) + ridge(19, 1) + v(30) + v(39)) };
})();

/** The last step: a sample of the fabric lies on the picture, knitted in the yarn you touch. */
let picked = null; // { size, charts, fabric }
const YARN = 'knitflix_play_yarn'; // the one used last
const lastYarn = () => (FIBRES.includes(store.get(YARN)) ? store.get(YARN) : 'merino');
function drawYarn() {
  const { size, charts, fabric } = picked, { fibre } = work;
  $('ask').textContent = t.fibre[fibre][1];
  $('shelf').hidden = true;
  mark('yarns', FIBRES.indexOf(fibre));
  drawWays();
  arm($('learn'), [aside ? t.otherFabric : t.backToStart, () => {
    show(new Knitting({ fibre, colours: work.colours }), 'start');
    if (FABRICS[fabric].own) openBook(); else drawStart(size, charts);
  }]);
  $('learn').classList.remove('first');
  arm($('charts'), [t.castOn, () => { store.set(YARN, fibre); begin(size, fabric, fibre); }, sureNew()]);
  $('charts').classList.add('first');
}
/** Two ways to cast on: knitted, or with a long tail. The one used last is on. */
const WAY = 'knitflix_play_cast'; // 'long', or nothing
let byTail = store.get(WAY) === 'long'; // kept here as well: the choice has to work when nothing can be saved
const slingshot = () => byTail;
const ways = [...document.querySelectorAll('.ways')];
for (const el of ways) {
  el.setAttribute('aria-label', t.ways.ask);
  el.append(...[['knitted', false], ['long', true]].map(([name, long]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = t.ways[name];
    b.onclick = () => {
      sound.wake();
      byTail = long;
      store.set(WAY, long ? 'long' : '');
      if (screen === 'card' && work.long !== long) { show(new Knitting({ stitches: work.stitches, colours: work.colours, long }), 'card'); save(); } // the lesson has begun already
      drawWays();
    };
    return b;
  }));
}
function drawWays() {
  for (const el of ways) [...el.children].forEach((b, i) => b.setAttribute('aria-pressed', String((i === 1) === slingshot())));
}
$('yarns').append(...FIBRES.map((name, i) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.innerHTML = `<i style="--i:${i}"></i>`; // its picture, from yarns.webp
  b.append(t.fibre[name][0]);
  b.onclick = () => { sound.wake(); if (work.fibre !== name) sample(picked.fabric, name, 'yarn'); };
  return b;
}));

/** Your own charts lie over the game. Out of them comes a fabric like the others, and how wide the piece will be. */
function openBook() {
  sound.wake();
  openCharts({
    t: t.book, left: () => $('charts').focus({ preventScroll: true }),
    knit(fabric, size) { picked = { size, charts: true, fabric }; sample(fabric, work.fibre, 'yarn'); },
  });
}

function begin(stitches, fabric, fibre) {
  aside = null;
  endLesson(); // also one that was put aside
  ownStitches = 0;
  show(new Knitting({ stitches, fabric, fibre, colours: work.colours, long: slingshot() }));
  save();
  if (work.long) helpSoon(); else if (store.get('knitflix_play_seen_cast') !== '1') startDemo();
}
$('sizes').append(...SIZES.map((n) => {
  const b = document.createElement('button');
  b.type = 'button';
  b.innerHTML = `<b>${n}</b><span></span>`;
  b.lastChild.textContent = t.width[n];
  b.onclick = () => {
    sound.wake();
    drawStart(n);
  };
  return b;
}));

// ── THE COLOURS ─────────────────────────────────────────────────────────────

// At any moment, also halfway a row: they are only what you see, and change nothing in the knitting. You choose the yarn; what that asks
// of the rows in between, the needles and the lines round the strands is worked out in colour.js.
const COLOURS = 'knitflix_play_colours'; // the ones used last
function lastColours() {
  try { const c = JSON.parse(store.get(COLOURS)); return areColours(c) ? c : null; } catch { return null; }
}
let second = false; // choosing the second colour, of the rows in between
const inBasket = (colour) => BASKET.indexOf(colour?.toLowerCase());
const nameOf = (colour) => t.colour.names[inBasket(colour)] ?? t.colour.own;
const colourName = () => (!second ? nameOf(work.colours?.main ?? HOUSE[0]) : work.colours?.second ? nameOf(work.colours.second) : t.colour.auto);

function pickColour(colours) {
  work.colours = colours && (colours.second || colours.main !== HOUSE[0]) ? colours : null;
  store.set(COLOURS, work.colours ? JSON.stringify(work.colours) : '');
  scene?.dress(LOOK.get(), work.colours);
  drawCount();
  drawColours();
  save();
  wakeUp();
}
function drawColours() {
  const main = work.colours?.main ?? HOUSE[0], other = work.colours?.second ?? null, now = second ? other : main;
  const { note, yarns } = outfit(work.colours, LOOK.get()), at = second && !other ? 0 : inBasket(now) + 1 || BASKET.length + 1;
  $('ask').textContent = t.colour.note[note ?? (second ? 'second' : 'main')];
  $('auto').hidden = !second;
  $('auto').style.setProperty('--c', outfit({ main }, LOOK.get()).yarns[1]);
  $('own').value = at > BASKET.length ? now : yarns[second ? 1 : 0];
  mark('colours', at);
  arm($('learn'), [second ? t.colour.first : t.colour.second(other ? nameOf(other) : t.colour.auto), () => { second = !second; drawCount(); drawColours(); }]);
  $('learn').classList.remove('first');
  arm($('charts'), [t.colour.done, leaveColours]);
  $('charts').classList.add('first');
}
function openColours() {
  sound.wake();
  before = { screen, asked };
  second = false;
  go('colour');
}
function leaveColours() {
  const { screen: to, asked: steps } = before;
  go(to);
  if (to === 'start') drawStart(...steps);
  endRowSoon();
  lessonSoon();
  helpSoon();
}
$('dyes').setAttribute('aria-label', t.colour.ask);
$('dyes').addEventListener('click', () => { if (turning === null && !falling && !fixing) (screen === 'colour' ? leaveColours : openColours)(); });
$('colours').append(...['auto', ...BASKET, 'own'].map((colour) => {
  const b = document.createElement(colour === 'own' ? 'label' : 'button'), dot = document.createElement('i');
  b.append(dot, colour === 'auto' ? t.colour.auto : colour === 'own' ? t.colour.own : nameOf(colour));
  if (colour === 'own') {
    const input = Object.assign(document.createElement('input'), { type: 'color', id: 'own' });
    input.addEventListener('input', () => choose(input.value));
    b.prepend(input);
    return b;
  }
  b.type = 'button';
  if (colour === 'auto') b.id = 'auto'; else b.style.setProperty('--c', underLight(colour));
  b.onclick = () => choose(colour === 'auto' ? null : colour);
  return b;
}));
/** For the yarn itself, or for the rows in between. */
function choose(colour) {
  const { main = HOUSE[0], second: other = null } = work.colours ?? {};
  pickColour(second ? { main, second: colour } : { main: colour, second: other });
}

// ── THE LESSON ──────────────────────────────────────────────────────────────

const LESSON = 'knitflix_play_lesson';   // 1 = under way, 2 = and a dropped stitch has been picked up
const LEARNED = 'knitflix_play_learned'; // 1 = finished at least once
function endLesson() {
  lesson = null;
  store.set(LESSON, '');
}
function practise() {
  lesson.practised = true;
  store.set(LESSON, '2');
}

function startLesson() {
  sound.wake();
  aside = null;
  ownStitches = 0;
  for (const m in known) delete known[m]; // show every line again
  lesson = { practised: false };
  store.set(LESSON, '1');
  for (const what of ['knot', 'long']) store.set(SEEN[what], ''); // and every step
  show(new Knitting({ stitches: LESSON_STITCHES, colours: lastColours(), long: slingshot() }), 'card');
  save();
}

/** Is it time for the dropped stitch? Asked once the hands are still, and when they want to go on. */
let lessonTimer = 0;
function lessonStep() {
  const calm = screen === 'knit' && holding === false && turning === null && !demo && !looking && !falling && !fixing;
  if (!lesson || !calm || !timeToDrop(work, lesson.practised)) return false;
  go('card');
  return true;
}
function lessonSoon() {
  clearTimeout(lessonTimer);
  if (lesson) lessonTimer = setTimeout(lessonStep, 700);
}

/**
 * The first purl stitch is shown, once the hands are still, and so are the first decrease and the first yarn over.
 * Those two are rare: the game un-knits them again, so that you make them yourself while you remember how. It does that with a slip knot too.
 */
const SEEN = { purl: 'knitflix_play_seen_purl', two: 'knitflix_play_seen_two', yo: 'knitflix_play_seen_yo', knot: 'knitflix_play_seen_knot', long: 'knitflix_play_seen_long' };
/** Which of those is the stitch that comes now? */
const special = () => (work.slinging ? (work.done ? 'long' : 'knot') : work.phase === 'knit' ? work.how ?? (work.purl ? 'purl' : null) : null);
const isNewStitch = () => !!special() && store.get(SEEN[special()]) !== '1';
let helpTimer = 0;
function helpSoon() {
  clearTimeout(helpTimer);
  if (!isNewStitch()) return;
  helpTimer = setTimeout(() => {
    if (screen === 'knit' && holding === false && !demo && !looking && !work.move && !work.progress && !work.ladder && isNewStitch()) { startDemo(); if (demo) demo.undo = !!work.how || (work.slinging && !work.done); }
  }, 700);
}

// ── EVERY FRAME ─────────────────────────────────────────────────────────────

const still = window.matchMedia('(prefers-reduced-motion: reduce)');
let frame = 0, last = 0;
const wakeUp = () => { if (!frame && scene) { last = performance.now(); frame = requestAnimationFrame(tickFrame); } };
const chase = (value, to, rate, dt, close = 0.001) => {
  const next = value + (to - value) * (1 - Math.exp(-dt * rate));
  return Math.abs(to - next) < close ? to : next;
};
/** A movement that goes by itself starts and stops gently, and has one speed in between. */
const glide = (t, edge = 0.18) => (t < edge ? t * t / (2 * edge) : t > 1 - edge ? 1 - edge - (1 - t) ** 2 / (2 * edge) : t - edge / 2) / (1 - edge);
// How fast the picture follows, as many times as fast as the demo. Any faster, and you could not see where the yarn goes: a quick
// thumb is a moment ahead of it. What the game does by itself, finishing a movement or going back, is calmer still.
const FOLLOW = 5.5, ALONE = 3.5;
const topSpeed = (seconds, behind = 0) => ((holding === false ? ALONE : FOLLOW) / seconds) * Math.max(1, Math.min(2.4, behind)); // movements in a second
/** The movement that is in the picture, when so much of the row is. */
function secondsAt(total) {
  const { done, u } = work.at(Math.max(0, Math.min(total, work.end - 1e-6))), moves = work.movesOf(done);
  return moves.length ? demoSeconds(moves[Math.min(moves.length - 1, Math.floor(u))], isPurl(done), work.howOf(done)) : 1;
}
let behind = false; // the thumb has finished this movement already, the picture not yet
/** In how many seconds is the picture where the thumb is already? The sound of a step waits for it. */
const late = (left, seconds) => (demo ? 0 : Math.min(0.6, Math.max(0, left - 0.1) / topSpeed(seconds)));

function tickFrame(now) {
  frame = 0;
  if (sideways.matches || !scene.size) return; // nobody can see it, or it has not been measured yet
  const dt = Math.min(0.05, Math.max(0, now - last) / 1000); // a frame can be stamped earlier than the call that asked for it
  last = now;
  if (demo) demonstrate(dt);
  const quick = still.matches;
  const target = roundTheNeedle(work.waiting || work.phase === 'done' ? work.end : work.total);
  const before = shown;
  shown = chase(shown, target, 24, dt, 0.0015);
  if (!demo && !quick && shown !== before) { // when it is far behind, or goes past a dropped stitch, it hurries a little
    const most = dt * topSpeed(secondsAt(before), Math.abs(target - before));
    shown = Math.max(before - most, Math.min(before + most, shown));
  }
  behind = !demo && Math.floor(target + 1e-6) > Math.floor(shown + 1e-6);
  const mending = mistakes(dt, quick);
  // The yarn hangs behind the needles or in front of them. After a row it goes to the back, out of the way,
  // and comes to the front again while the work is turned, if the next row begins with a purl stitch.
  const frontBefore = frontShown, moved = work.carry ? work.progress : 0;
  const side = work.waiting ? (turning !== null && work.frontAfter(turnTo) ? smooth(0.05, 0.6, turning) : 0) : work.front ? 1 - moved : moved;
  frontShown = chase(frontShown, side, 24, dt, 0.002);
  if (!demo && !quick) { const most = dt * topSpeed(DEMO_SECONDS.front); frontShown = Math.max(frontBefore - most, Math.min(frontBefore + most, frontShown)); }
  const pullTo = tugging ? work.pulled : 0, pullBefore = pullShown;
  pullShown = chase(pullShown, pullTo, tugging ? 22 : 7, dt, 0.002);
  sound.slide(dt ? Math.abs(shown - before) / dt / 9 + Math.abs(frontShown - frontBefore) / dt / 9 + (tugging ? Math.abs(pullShown - pullBefore) / dt / 4 : 0) : 0);

  // Turning the view, and coming back to the front to knit.
  let swinging = false;
  const free = looking || screen === 'piece' || screen === 'colour' || sampling();
  for (const k of ['yaw', 'pitch']) {
    const to = free ? view[k] : 0;
    scene.view[k] = chase(scene.view[k], to, quick ? 60 : 9, dt);
    if (scene.view[k] !== to) swinging = true;
  }

  // A finished piece shows its front, even when the last row was made from the back.
  const flip = overTo(), flipBefore = scene.flip;
  if (flip !== flipBefore) scene.flip = Math.max(flipBefore - dt, Math.min(flipBefore + dt, chase(flipBefore, flip, quick ? 60 : 4, dt)));
  if (scene.flip !== flip) swinging = true;

  // Between rows, step back to look at the whole piece.
  const back = !['knit', 'start', 'card'].includes(place()) && turning === null && shown === target ? 1 : 0;
  scene.pull = chase(scene.pull, back, quick ? 60 : back ? 5 : 6, dt);
  const wide = work.binding && work.phase !== 'done' ? 1 : 0;
  if (scene.binding !== wide) { scene.binding = chase(scene.binding, wide, quick ? 60 : 6, dt); guide.routes = null; }
  const sling = work.slinging && turning === null ? 1 : 0;
  if (scene.slinging !== sling) { scene.slinging = chase(scene.slinging, sling, quick ? 60 : 5, dt); guide.routes = null; }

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
  const lifting = work.binding && done > 0 && done < work.stitches && u >= 4 - 1e-6, reachBefore = reach;
  // The left needle first gets into place by itself; then the loop is lifted over.
  reach = lifting ? Math.min(1, u > 4.001 ? 1 : reach + dt * (quick ? 9 : 1.1)) : 0;
  if (lifting) { over = REACH * glide(reach) + (1 - REACH) * (u - 4); done += 1; u = 0; }
  if (falling) { done = work.done; u = mending.u; }
  if (work.phase === 'done' && ending < 1) {
    ending = Math.min(1, ending + dt / (quick ? 0.6 : END_SECONDS));
    if (ending === 1) finishEnding();
  }

  const started = performance.now(), { finished } = work, last2 = work.phase === 'done';
  scene.draw({
    phase: work.phase, row: work.row, done, over, ending: smooth(0, 1, ending) * 0.3 + ending * 0.7, fresh,
    below: withNext(finished.at(last2 ? -2 : -1), done + (fixing?.behind ?? 0), mending.next), above: work.current,
    wrong: way.wrong, extra: way.extra, slip: mending.slip, hook: mending.hook, purl: isPurl(done), front: frontShown,
    how: work.howOf(done), coming: work.howOf(done + 1),
  }, u, turn, pullShown, dt, Math.abs(shown - before) + Math.abs(frontShown - frontBefore) + Math.abs(reach - reachBefore));
  measure(performance.now() - started, now);
  if (work.phase === 'done' && ending === 1 && viewing && !viewing.photo && scene.pull === 1 && !swinging && view.yaw === 0) {
    viewing.photo = scene.photo(152, '#F1E8D8');
    const { id, made, data, photo } = viewing;
    store.keepPiece({ id, made, data, photo, style: PHOTO_STYLE });
  }

  const front = screen === 'knit' && !free && !swinging && scene.pull === 0 && scene.binding === wide && scene.slinging === sling && !mending.moving;
  if (!guide.routes && front && turning === null) {
    guide.measure((p) => scene.project(p), typeof hooking?.job === 'number' ? work.row - 1 - hooking.job : 0, hooking?.like);
    const tag = $('feel'), button = $('look'), undo = $('unknit'), lowest = $('stage').offsetHeight - tag.offsetHeight - 12;
    let [x, y] = scene.project([0.35, -1.75, 0]);
    y = Math.min(y, lowest); // never over the panel
    if (y + tag.offsetHeight > button.offsetTop - 8) { // as low as the two buttons: between them, or above them when that is too narrow
      const half = tag.offsetWidth / 2 + 6, beyond = undo.offsetLeft > x;
      const from = (beyond ? 0 : undo.offsetLeft + undo.offsetWidth) + half, to = (beyond ? undo : button).offsetLeft - half;
      if (from <= to) x = Math.max(from, Math.min(to, x)); else y = button.offsetTop - tag.offsetHeight - 8;
    }
    tag.style.transform = `translate(${x.toFixed(0)}px, ${y.toFixed(0)}px)`;
    const [a, b] = [scene.project([0, 0, 0]), scene.project([1, 0, 0])];
    unit = Math.hypot(b[0] - a[0], b[1] - a[1]);
  }
  drawGuide(shown);
  is('guided', front && turning === null && settle === 0 && !behind && (!lifting || reach === 1) && !busyHands()); // no line for what is done already

  const busy = demo || swinging || frontShown !== side || pullShown !== pullTo || shown !== target || scene.pull !== back || turning !== null || settle > 0
    || fresh < 1 || mending.busy || scene.binding !== wide || scene.slinging !== sling || (lifting && reach < 1) || (work.phase === 'done' && ending < 1) || scene.settling;
  if (busy || holding !== false) frame = requestAnimationFrame(tickFrame);
  else sound.slide(0);
}

/** Every fabric but garter stitch has a front and a back. Even rows are made from the back. */
const overTo = () => (work.phase === 'done' && ending === 1 && work.fabrics.some((name) => name !== 'garter') && fromBack(work.row) ? 1 : 0);

// ── DRAWING MISTAKES, AND THE HOOK ──────────────────────────────────────────

/**
 * The yarn can be drawn going round the right way, the wrong way, or for a second time. Changing from one to
 * the other is only possible where the pictures are the same: first go there. Returns where to go.
 */
function roundTheNeedle(target) {
  const base = work.begin;
  if (work.phase !== 'knit' || falling || shown < base) return target; // still finishing the stitch before
  if (way.stitch !== work.done) way = { stitch: work.done, wrong: false, extra: 0 };
  const extra = work.wraps > 1 ? 1 : 0, u = shown - base, there = 0.002;
  if (way.extra > extra) {
    if (u > 1 + there) return base + 1;
    way.extra = 0;
    shown = base + 2;
  } else if (way.extra < extra) {
    if (Math.abs(u - 2) > there) return base + 2;
    way.extra = 1;
    shown = base + 1;
  }
  if (way.wrong !== work.wrong) {
    if (shown - base > 1 + there) return base + 1;
    way.wrong = work.wrong;
  }
  return target;
}

/** The row on the left needle, with a change in the stitch that is next. */
function withNext(row, done, change) {
  const i = work.stitches - 1 - done;
  return change ? row.map((s, k) => (k === i ? { ...s, ...change } : s)) : row;
}
/** A baked row, with a change in the stitch below the one being knitted. */
function bakeRow(q, change, done = work.done) {
  const i = (work.row - q) % 2 ? work.stitches - 1 - done : done;
  const more = lit && q >= lit.from && q < work.row - 1 ? { lit: true } : {};
  scene.setRow(work.finished[q].map((s, k) => (k === i ? { ...s, ...more, ...change } : s)), q, work.finished[q + 1]);
}
/** Show the column of a dropped stitch in full colour, from row `from` up; or stop doing so. */
let lit = null;          // { from, done }
function lightUp(from) {
  if (from === undefined ? !lit : lit) return;
  const old = lit;
  lit = from === undefined ? null : { from, done: work.done };
  for (let q = (old ?? lit).from; q < work.row - 1; q++) bakeRow(q, {}, (old ?? lit).done);
}

/** How the stitch lies that the hook holds: see finished() in paths.js. */
function lying(job) {
  const q = job === 'lift' ? work.row - 1 : job, { purl } = work.under(q), into = q === work.row - 1 ? work : work.under(q + 1);
  return { purl, flat: !!purl !== !!into.purl };
}
/** The row that the hook works on now, or 'lift': the loop goes back on the needle. */
const ladderJob = () => (work.ladder ? work.ladder[0] ?? 'lift' : null);
/** Something moves by itself, and the thumb has to wait for it. */
const busyHands = () => !!(falling || fixing || (hooking ? hooking.left || hooking.job !== ladderJob() || hooking.out > 0 : work.ladder));

const FALL = 0.42, FIX = 0.95;      // seconds for one part of a fall, and to put a loop right
const AWAY = 0.26, NEARER = 0.4;    // seconds for the hook to go, and to come

function mistakes(dt, quick) {
  const speed = quick ? 3 : 1, ease = (v) => smooth(0, 1, v), last = work.row - 1;
  const slipBefore = slipShown;
  let next = null, hook = null, u = 0, moving = false; // moving: by itself, not by the thumb
  slipShown = chase(slipShown, work.slipping, 24, dt, 0.002);
  let slip = slipShown;

  if (falling) { // the right needle comes out, the loop drops, and then row after row comes undone
    const part = Math.floor(falling.t);
    lightUp(Math.max(0, last - falling.runs));
    falling.t += (dt / FALL) * speed;
    const at = falling.t, ups = Array.from({ length: falling.runs }, (_, i) => 1 - ease(at - 2 - i));
    u = falling.u * (1 - ease(at));
    slip = 1 - ease(at - 1);
    next = at < 2 ? { kind: falling.was, fall: ease(at - 1), lit: true } : falling.runs ? { kind: 'gap', up: ups[0], lit: true } : { kind: 'off' };
    ups.forEach((up, i) => { if (i > 0 && at > 2 + i) bakeRow(last - i, { kind: 'gap', up }); });
    if (Math.floor(at) > part && at >= 1 && at < 2 + falling.runs) { sound.tick(0.8 - 0.12 * Math.floor(at), 0.55); buzz(8); }
    if (at >= 2 + falling.runs) {
      for (let i = 1; i < falling.runs; i++) bakeRow(last - i);
      falling = null;
      slipShown = slip = 0;
      shown = work.total;
      shownMove = null;
      guide.routes = null;
      beckonLater();
    }
    moving = true;
  } else if (fixing) {
    fixing.t = Math.min(1, fixing.t + (dt / FIX) * speed);
    next = fixing.kind === 'turned' ? { kind: 'turned', flip: fixing.t } : { kind: 'double', extra: 1 - fixing.t };
    if (fixing.t === 1) { fixing = null; next = null; shownMove = null; sound.tick(1.3, 0.6); beckonLater(); }
    moving = true;
  }

  // The hook goes from row to row by itself. The thumb only pulls the yarn up.
  const job = falling || shown !== work.total ? null : ladderJob();
  if (!hooking && job !== null) {
    hooking = { job, like: lying(job), up: 0, out: 1 };
    hooked = 0;
    guide.routes = null;
    lightUp(job === 'lift' ? last : job - 1);
  }
  if (hooking) {
    const h = hooking, here = h.job === job && !h.left, before = h.up;
    h.up = chase(h.up, here ? work.progress : h.left ? h.up : 1, 24, dt, 0.002);
    const lifting = h.job === 'lift';
    if (!h.left) {
      if (lifting) next = { size: 1, kind: 'off', on: h.up };
      else if (h.job === last) next = { size: 1, kind: 'gap', up: h.up, lit: true };
      else if (h.up !== before) bakeRow(h.job, { size: 1, kind: 'gap', up: h.up });
    }
    hook = lifting ? { on: h.left ? 0 : h.up } : { down: last - h.job, up: h.up };
    if (here) h.out = Math.max(0, h.out - (dt / NEARER) * speed);
    else if (h.up === 1 || h.left) h.out = Math.min(1, h.out + (dt / AWAY) * speed);
    Object.assign(hook, { out: h.out, like: h.like });
    if (!here && h.out === 1) {
      if (typeof h.job === 'number' && h.job < last && !h.left) bakeRow(h.job);
      hooking = job === null ? null : { job, like: lying(job), up: 0, out: 1 };
      hook = null;
      guide.routes = null;
      shownMove = null;
      beckonLater();
    }
    if (!here || h.out > 0) moving = true;
  }

  if (!hooking && !falling && job === null) lightUp();
  else if (hooking && typeof hooking.job === 'number' && hooking.job < last) next = { kind: 'gap', lit: true };

  // Look lower while a stitch far down is picked up, and on a short screen, where a button would cover the hook.
  let deep = 0;
  if (hooking) {
    const lift = hooking.job === 'lift', down = lift ? 0 : last - hooking.job;
    const free = scene.heightAt($('look').offsetTop - 34), from = handle(lift ? 'lift' : 'hook', 0, down)[1];
    deep = Math.max(0, depth(down) - 0.3, free - from);
  }
  if (scene.lower !== deep) { scene.lower = chase(scene.lower, deep, quick ? 60 : 6, dt); guide.routes = null; moving = true; }
  return { next, hook, slip, u, moving, busy: moving || slipShown !== slipBefore || (hooking && hooking.up !== work.progress) };
}

// ── THE GAME KNITS BY ITSELF ────────────────────────────────────────────────

// By the length of the way, so that all of it goes at about the same speed: that of a hand that shows you how.
const DEMO_SECONDS = { loop: 3.2, dip: 3, draw: 2, knot: 2.8, under: 1.8, catch: 1.9, fetch: 2, snug: 3, in: 1.9, inTwo: 2.1, wrap: 3.4, wrapP: 4.4, pull: 1.9, off: 1.6, place: 1.9, over: 2.6, yo: 3.3, front: 1.8, back: 1.8, tug: 1.3, hook: 1.4, lift: 1.7 }, DEMO_PAUSE = 0.9;
const demoSeconds = (move, purl = work.purl, how = work.how) => { const route = routeOf(move, purl, how); return DEMO_SECONDS[route] ?? DEMO_SECONDS[move]; };
const SLIP_SPEED = 1.7, SLIP_SECONDS = 2.6; // you know the first two moves by now, so only the mistake itself is slow
const REST_SECONDS = 9;  // about how long it takes when it finishes the cast-on for you

function startDemo(all = false, slip = false) {
  if (demo || screen !== 'knit' || turning !== null || !scene || falling || fixing || (work.done === work.stitches)) return;
  if (looking) look(false);
  work.choose(); // it shows what the chart says
  const stitch = work.moves.reduce((sum, m) => sum + demoSeconds(m) + DEMO_PAUSE, 0);
  demo = { t: 0, wait: all ? 0.1 : DEMO_PAUSE, all, slip, speed: slip ? SLIP_SPEED : all && work.ladder ? 2.2 : all ? Math.max(4, (stitch * (work.stitches - work.done)) / REST_SECONDS) : 1 };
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
  lessonSoon();
  helpSoon(); // in lace, two new stitches follow each other
}

function demonstrate(dt) {
  const time = dt * demo.speed;
  demo.wait -= time;
  if (demo.wait > 0 || turning !== null) return;
  if (demo.undo && demo.stitched) { unknit(); yourTurn = here(); drawCoach(); return; }
  if ((work.moveName === 'over' && reach < 1) || busyHands()) return;
  if (demo.slip && work.moveName === 'pull') { // the lesson: the needle leaves before the loop is through
    happened(work.slip(time / SLIP_SECONDS));
    if (falling) stopDemo();
    return;
  }
  const tug = work.checking && demo.stitched && !demo.all;
  if (!tug && tidyUp()) return;
  demo.t = Math.min(1, demo.t + time / demoSeconds(tug ? 'tug' : work.moveName));
  if (demo.t > 0.9999) demo.t = 1; // or rounding could finish the move without the demo noticing
  const want = glide(demo.t);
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
  if (events.some((e) => e.type === 'mended')) { stopDemo(); return; }
  const stitched = events.some((e) => e.type === 'stitch');
  if (demo.all) { if (work.done === work.stitches) { stopDemo(); endRowSoon(); } } else {
    demo.stitched = stitched;
    if (name === 'over' || (stitched && !work.checking && !demo.undo)) stopDemo();
  }
}

/** How often each step was made by hand. Once you know a step, its line stays away until you pause. */
const known = {}, ENOUGH = 3;
const moveShown = () => shownMove?.split(' ')[0] ?? routeNow(work); // shownMove also says what is wrong
const isKnown = () => known[moveShown()] >= ENOUGH;
const hush = () => is('hushed', demo ? demo.slip : isKnown());

/** Nobody is touching the screen: the bead shows where to drag. */
let beckonTimer = 0;
function beckonLater(wait = isKnown() ? 2500 : 900) {
  clearTimeout(beckonTimer);
  if (demo || looking || holding !== false || screen !== 'knit') return;
  beckonTimer = setTimeout(() => {
    if (!document.body.classList.contains('guided') || Math.abs(shown - work.total) > 1e-6) { beckonLater(); return; }
    is('hushed', false);
    const run = guide.beckon(moveShown(), /^tug/.test(moveShown()) ? 0 : shownAt, still.matches);
    run?.then((done) => { if (done) beckonLater(6000); });
  }, wait);
}

// ── FROM ONE ROW TO THE NEXT ────────────────────────────────────────────────

function startKnitting() { // after a knitted cast-on: the loops are already on the left needle
  if (!work.waiting || work.phase !== 'cast') return;
  work.nextRow('knit');
  shown = 0;
  fresh = 0;
  sound.tick(0.9);
  go('knit');
  save();
}

function startTurn(next = 'knit') {
  if (!work.waiting || !(work.phase === 'knit' || work.slinging) || turning !== null || shown < work.end) return;
  if (looking) look(false);
  turnTo = next;
  turning = 0;
  is('is-turning', true);
  setTimeout(() => is('is-turning', false), TURN_SECONDS * 1000);
  sound.tick(0.8);
  wakeUp();
}

function finishTurn() {
  if (!work.slinging) scene.addRow(work.finished.at(-1), work.row - 1, work.current); // under a cast-on there is no row yet
  work.nextRow(turnTo);
  shown = 0;
  settle = 1;
  turning = null;
  go('knit');
  save();
  helpSoon();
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
  if (lesson) { viewing.first = true; endLesson(); store.set(LEARNED, '1'); }
  document.body.dataset.screen = 'ending';
  $('rowDone').textContent = t.ending;
  $('rowFeel').textContent = '';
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
      const wait = ['front', 'back'].includes(e.move) ? late(Math.abs((work.front ? 1 : 0) - frontShown), DEMO_SECONDS.front) : work.ladder ? 0 : late(work.total - shown, secondsAt(shown));
      const made = e.move === 'off' || e.move === 'yo' ? work.current.at(-1) : null, purl = !!(made ?? work).purl, route = routeOf(e.move, purl, work.how);
      if (!demo) known[route] = (known[route] ?? 0) + 1;
      if (work.free && !demo && ['in', 'front', 'back'].includes(e.move)) known.choose = work.misread ? 0 : (known.choose ?? 0) + 1;
      if (e.move === 'in' && work.misread) { sound.tick(0.6, 0.8); buzz(20); }
      if (e.move === 'front' || e.move === 'back') { brought = { stitch: work.done, name: e.move }; sound.tick(1.1, 0.5, wait); buzz(8); }
      if (made && SEEN[made.how ?? (purl && 'purl')]) store.set(SEEN[made.how ?? 'purl'], '1');
      if (['in', 'dip', 'under'].includes(e.move)) { sound.tick(1, 0.9, wait); buzz(8); }
      if (['pull', 'draw', 'fetch'].includes(e.move)) sound.tick(1.35, 0.35, wait);
      if (['off', 'place', 'yo', 'knot', 'snug'].includes(e.move)) { sound.tick(0.82, 1, wait); buzz(14); }
      if (e.move === 'over') { sound.tick(1.15, 0.7, wait); buzz(14); store.set('knitflix_play_seen_over', '1'); }
      if (e.move === 'place') store.set('knitflix_play_seen_cast', '1');
      if (e.move === 'knot') store.set(SEEN.knot, '1');
      if (e.move === 'snug') store.set(SEEN.long, '1');
      if (e.move === 'hook') { hooked++; sound.tick(1.25, 0.6); buzz(8); }
      if (e.move === 'lift') { sound.tick(0.82, 1); buzz(14); }
      if (work.moveName === 'over' && !demo && (store.get('knitflix_play_seen_over') !== '1' || (lesson && work.done === 1))) setTimeout(() => { if (holding === false) startDemo(); }, 500);
    } else if (e.type === 'stitch') {
      if (!demo) ownStitches++;
      drawCount();
    } else if (e.type === 'mistake') {
      sound.tick(0.6, 0.8);
      buzz(20);
      if (e.kind === 'gap') {
        falling = { t: 0, runs: e.runs, was: e.was, u: Math.max(0, Math.min(2.4, shown - work.total)) };
        way = { stitch: work.done, wrong: way.wrong, extra: 0 };
        guide.rest();
      }
    } else if (e.type === 'mended') {
      drawCard();
      if (lesson && part(work) === 3) { practise(); praised = here(); shownMove = null; }
    } else if (e.type === 'row' || e.type === 'ends') go('wait');
  }
  save();
}

// ── TOUCH ───────────────────────────────────────────────────────────────────

let swiped = null; // only a touch that starts after the row is finished turns the work
let tapped = null; // where this touch began, as long as it stays there
const area = $('area');
const onCard = ([x, y]) => { const { left, right, top, bottom } = $('where').getBoundingClientRect(); return !$('chart').hidden && x > left && x < right && y > top && y < bottom; };

// Every step ends with a stop: the needle stays where it is until the thumb has been lifted,
// has rested for a moment, or is clearly on its way again.
const REST = 160, LONGEST_STOP = 700;
let stopped = null;      // when the last step ended, while the thumb is still down
let lastMoved = 0;

// After a stitch the thumb can go two ways: along the yarn pulls it, anything else knits on.
const TUG_LENGTH = 1.5;  // stitch widths from loose to too tight; the yarn resists
let going = null;        // 'tug' or 'knit', once this touch has shown which
const thumb = new Thumb();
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
  if (looking || screen === 'piece' || screen === 'colour' || sampling()) {
    view.yaw = Math.max(-1, Math.min(1, view.yaw - px[0] * 0.008));
    view.pitch = Math.max(-0.5, Math.min(1.1, view.pitch + px[1] * 0.008));
    wakeUp();
    return;
  }
  if (screen === 'wait') {
    if (swiped !== null) swiped += Math.abs(px[0]);
    if (swiped > 30 && (work.phase === 'knit' || work.slinging)) startTurn('knit');
    return;
  }
  if (screen !== 'knit' || (work.moveName === 'over' && reach < 1) || busyHands()) return;
  if (stopped !== null) {
    if (!rested && behind) stopped = now; // for a thumb that never rests, it begins when the picture is there too
    if (!rested && now - stopped < LONGEST_STOP) return;
    stopped = null;
    going = null;
    drift = [0, 0];
  }
  let dx = px[0] / unit, dy = px[1] / unit;
  if (work.checking || work.choosing) {
    drift = [drift[0] + px[0], drift[1] + px[1]];
    if (!going) {
      if (Math.hypot(...drift) < 9) return;
      going = work.checking && isTug(...drift, work) ? 'tug' : 'knit';
      [dx, dy] = [drift[0] / unit, drift[1] / unit];
    }
    if (going === 'tug') {
      tugging = true;
      const along = tugWay(work.front);
      pullYarn((dx * along[0] + dy * along[1]) / TUG_LENGTH);
      wakeUp();
      return;
    }
    if (work.done === work.stitches) return;
    if (work.choosing) { // with a chart, the way the thumb goes says what comes next
      const { choice } = work;
      work.choose(heading(...drift, work));
      if (work.choice !== choice) { [dx, dy] = [drift[0] / unit, drift[1] / unit]; shownMove = null; }
    }
  }
  if (tidyUp()) return;
  const parts = Math.max(1, Math.ceil(Math.hypot(dx, dy) / 0.05));
  dx /= parts; dy /= parts;
  for (let i = 0; i < parts && stopped === null && screen === 'knit'; i++) {
    const events = thumb.move(work, dx, dy);
    if (events.length) { stopped = now; happened(events); }
  }
  wakeUp();
}

/** The thumb is lifted. The last stitch of a row has been pulled, or left as it is: the row is done. */
function letGo() {
  const last = work.checking && work.done === work.stitches && going;
  if (!looking && screen === 'knit') happened(thumb.end(work));
  if (going === 'tug') { const route = routeOf('tug', work.front); known[route] = (known[route] ?? 0) + 1; save(); }
  tugging = false;
  stopped = null;
  going = null;
  if (last) endRowSoon();
  lessonSoon();
  helpSoon();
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
  if (holding !== false || !e.isPrimary || e.button || lessonStep()) return;
  holding = e.pointerId;
  stopDemo();
  clearTimeout(beckonTimer);
  guide.rest();
  hush();
  is('holding', true);
  from = tapped = [e.clientX, e.clientY];
  swiped = screen === 'wait' ? 0 : null;
  stopped = null;
  going = null;
  drift = [0, 0];
  lastMoved = e.timeStamp;
  thumb.begin();
  area.setPointerCapture?.(e.pointerId);
  sound.wake();
  wakeUp();
});
area.addEventListener('pointermove', (e) => {
  if (e.pointerId !== holding) return;
  if (tapped && Math.hypot(e.clientX - tapped[0], e.clientY - tapped[1]) > 8) tapped = null;
  for (const p of e.getCoalescedEvents?.() ?? []) move(p.clientX, p.clientY, p.timeStamp || e.timeStamp);
  move(e.clientX, e.clientY, e.timeStamp);
});
for (const type of ['pointerup', 'pointercancel']) area.addEventListener(type, (e) => {
  if (e.pointerId !== holding) return;
  holding = false;
  is('holding', false);
  letGo();
  if (type === 'pointerup' && tapped && onCard(tapped)) fold(); // you can drag from there too
  beckonLater();
});
area.addEventListener('contextmenu', (e) => e.preventDefault());
$('show').addEventListener('click', () => startDemo());
$('unknit').addEventListener('click', unknit);
$('look').addEventListener('click', () => look(!looking));
$('lookWord').textContent = t.look;

function drawMute() { // the setting is the whole site's
  const muted = sound.muted();
  $('mute').setAttribute('aria-label', muted ? t.unmute : t.mute);
  $('mute').setAttribute('aria-pressed', String(muted));
}
$('mute').addEventListener('click', () => { sound.mute(!sound.muted()); drawMute(); });
window.addEventListener('pageshow', (e) => { // shown again after another page of the site: what is switched there counts here too
  if (!e.persisted) return;
  if ((store.get('knitflix_lang') === 'en' ? 'en' : 'zh') !== lang) { location.reload(); return; } // the piece is kept
  followClock();
  drawMute();
});
window.addEventListener('storage', () => { followClock(); drawMute(); }); // or in another window

// ── DAY AND NIGHT ───────────────────────────────────────────────────────────

const { LOOK } = window; // shared with the app: the clock decides, the button overrides it until the next change
function drawLook() {
  $('lookBtn').setAttribute('aria-label', LOOK.get() === 'day' ? t.toNight : t.toDay);
  scene?.dress(LOOK.get());
  if (work) drawCount(); // its swatches
  if (screen === 'colour') drawColours();
  drawRound();
  wakeUp();
}
/** Below the header, and below the chart or the name of the sample when there is one. In a low window those lie beside the stitch. */
let lastTop = 0;
const low = window.matchMedia('(max-height: 480px) and (min-width: 600px)');
const stageTop = () => {
  const whole = sampling() || screen === 'colour' || (screen === 'piece' && document.body.offsetHeight < 600);
  if (low.matches || ($('chart').hidden && !whole)) return $('top').getBoundingClientRect().bottom;
  return $('where').getBoundingClientRect().bottom + (whole ? 18 : 0); // its last stitch sticks out at the top
};
function drawRound() {
  const { width, height } = $('stage').getBoundingClientRect(), top = stageTop();
  if (width) drawBackdrop(width, height, top, top + (height - top) * 0.5);
}
$('lookBtn').addEventListener('click', () => { LOOK.set(LOOK.get() === 'day' ? 'night' : 'day'); drawLook(); });
const followClock = () => { if (LOOK.tick()) drawLook(); };
setInterval(followClock, 60000);

// ── SIZE AND SPEED ──────────────────────────────────────────────────────────

function resize() {
  if (sideways.matches) return;
  drawRound();
  const { width, height } = $('stage').getBoundingClientRect();
  if (!scene || !width || !height) return;
  const top = lastTop = stageTop();
  scene.resize(width, height, (top + (height - top) * ($('chart').hidden ? 0.5 : 0.46)) / height, top / height);
  guide.routes = null;
  guide.rest();
  beckonLater();
  // Changing the size wipes the picture: draw it again before the screen shows the gap.
  cancelAnimationFrame(frame);
  last = performance.now();
  tickFrame(last);
}
new ResizeObserver(() => { drawCard(); resize(); }).observe($('stage'));
/** A phone on its side is too low to knit on: then everything waits until it is upright again. */
function drawUpright() { is('sideways', sideways.matches); $('upright').hidden = !sideways.matches; }
sideways.addEventListener('change', () => { drawUpright(); resize(); });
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
drawUpright();
drawLook();
const saved = store.loadWork();
if (saved && ['1', '2'].includes(store.get(LESSON))) lesson = { practised: store.get(LESSON) === '2' };
if (saved) show(saved, lesson && isNew(saved) ? 'card' : undefined); else toStart();
lessonSoon();
helpSoon();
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
    make(stitches, rows, phase = 'knit', fabric = 'garter', fibre = 'merino', long = false) {
      const k = new Knitting({ stitches, fabric, fibre, long });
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
