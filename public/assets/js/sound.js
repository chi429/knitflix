// The sounds of the site: bamboo needles touching, and yarn sliding over wood. Made in code, no audio files.
// The same ones on the front page, in the toolkit and in the game, with one setting for all: the speaker button.
// Runs in <head>, because a page change makes its sound as soon as the next page shows.
window.SOUND = (function () {
  const KEY = 'knitflix_play_muted'; // named when only the game had sound
  let ctx = null, noise = null, idle = 0;
  let last = -1000; // when the last sound was made, so a button with a sound of its own does not get a second one
  let muted = false;
  const read = () => { try { muted = localStorage.getItem(KEY) === '1'; } catch (e) {} };
  read();
  addEventListener('pageshow', (e) => { if (e.persisted) read(); }); // it may have been switched on another page
  addEventListener('storage', read); // or in another window

  // Lets the audio go to sleep when nothing has sounded for a while: it would keep the phone busy all evening.
  function stay() {
    if (ctx.state === 'suspended') ctx.resume();
    clearTimeout(idle);
    idle = setTimeout(() => ctx.suspend(), 15000);
  }
  /** Browsers only allow sound after a touch, so call this from one. Gives the audio context, or null without sound. */
  function wake() {
    if (muted) return null;
    if (!ctx) {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return null;
      try { if (navigator.audioSession) navigator.audioSession.type = 'ambient'; } catch (e) {} // plays along with your music
      ctx = new Audio();
      noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
      const data = noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    }
    stay();
    return ctx;
  }

  /** Two needles touching, `late` seconds from now. */
  function tick(pitch = 1, loud = 1, late = 0) {
    if (!ctx || muted) return;
    stay();
    last = performance.now();
    const t = ctx.currentTime + late;
    for (const [f, level, decay] of [[1150, 0.16, 0.035], [2480, 0.07, 0.02], [610, 0.09, 0.05]]) {
      const osc = ctx.createOscillator(), gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = f * pitch * (0.97 + Math.random() * 0.06);
      gain.gain.setValueAtTime(level * loud, t);
      gain.gain.exponentialRampToValueAtTime(0.0001, t + decay * 2.2);
      osc.connect(gain).connect(ctx.destination);
      osc.start(t); osc.stop(t + decay * 3);
    }
  }
  /** Yarn on wood, silent until its gain goes up. */
  function yarn() {
    const source = ctx.createBufferSource(), band = ctx.createBiquadFilter(), gain = ctx.createGain();
    source.buffer = noise; source.loop = true;
    band.type = 'bandpass'; band.frequency.value = 2600; band.Q.value = 0.7;
    gain.gain.value = 0;
    source.connect(band).connect(gain).connect(ctx.destination);
    return { source, band, gain };
  }
  // A length of yarn pulled through: higher as it goes up, lower as it comes down.
  function pull(from, to, seconds) {
    if (!ctx || muted) return;
    stay();
    last = performance.now();
    const t = ctx.currentTime, { source, band, gain } = yarn();
    band.frequency.setValueAtTime(from, t);
    band.frequency.exponentialRampToValueAtTime(to, t + seconds);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(0.06, t + seconds * 0.35);
    gain.gain.linearRampToValueAtTime(0, t + seconds);
    source.start(t, Math.random() * 0.4);
    source.stop(t + seconds);
  }

  const press = () => tick(1.35, 0.35);
  /** A row: the needle goes in, and the loop comes off. */
  const row = () => { tick(1, 0.6); tick(0.82, 0.6, 0.09); };
  /** A finished piece. */
  const finish = () => [0.82, 1, 1.25, 1.6].forEach((pitch, i) => tick(pitch, 0.6, i * 0.1));
  /** Loops coming undone, one after the other. */
  function unravel(seconds = 0.6) {
    pull(3000, 1100, seconds);
    for (let i = 0; i < 5; i++) tick(1.5 - i * 0.12, 0.14, seconds * (0.15 + i * 0.15));
  }
  /** The next page being knitted in, or unravelled on the way back. pages.js calls it when the strand starts to move. */
  function turn(back) {
    if (!wake()) return;
    const asked = performance.now();
    const go = () => { // a browser that wants a touch first would play it later, at the wrong moment: then leave it out
      if (performance.now() - asked > 250) return;
      if (back) unravel(0.45); else { pull(1200, 3200, 0.45); tick(0.9, 0.35, 0.44); }
    };
    if (ctx.state === 'running') go(); else ctx.resume().then(go, () => {});
  }

  // Every button and link: a small tick, unless it made a sound of its own. What was pressed is looked up before the
  // page answers: by the time it has, a button may have a new icon, and the old one no longer belongs to it.
  let pressed = null;
  addEventListener('click', (e) => {
    pressed = e.isTrusted && e.target.closest ? e.target.closest('button, a[href], summary') : null;
    if (pressed) wake();
  }, true);
  addEventListener('click', () => {
    if (!pressed || performance.now() - last < 60) return;
    wake(); // the speaker button may just have switched the sound on
    press();
  });

  return {
    wake, stay, tick, yarn, row, finish, unravel, turn,
    muted: () => muted,
    mute(value) { muted = value; try { localStorage.setItem(KEY, muted ? '1' : '0'); } catch (e) {} },
  };
})();
