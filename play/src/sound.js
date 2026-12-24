// Small synthesised sounds: wood on wood, and yarn sliding. No audio files.
let ctx = null, noise = null, swish = null, muted = false;

export function setMuted(value) {
  muted = value;
  if (muted && swish) swish.gain.gain.value = 0;
}

/** Browsers only allow sound after a touch, so call this from one. */
export function wake() {
  if (!ctx) {
    const Audio = window.AudioContext || window.webkitAudioContext;
    if (!Audio) return;
    ctx = new Audio();
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource(), band = ctx.createBiquadFilter(), gain = ctx.createGain();
    source.buffer = noise; source.loop = true;
    band.type = 'bandpass'; band.frequency.value = 2600; band.Q.value = 0.7;
    gain.gain.value = 0;
    source.connect(band).connect(gain).connect(ctx.destination);
    source.start();
    swish = { gain, band };
  }
  if (ctx.state === 'suspended') ctx.resume();
}

/** Two bamboo needles touching, `late` seconds from now. */
export function tick(pitch = 1, loud = 1, late = 0) {
  if (!ctx || muted) return;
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

/** Yarn sliding over wood; speed 0..1. */
export function slide(speed) {
  if (!swish || muted) return;
  const t = ctx.currentTime;
  swish.gain.gain.setTargetAtTime(Math.min(1, speed) * 0.03, t, 0.04);
  swish.band.frequency.setTargetAtTime(1800 + 1800 * Math.min(1, speed), t, 0.06);
}
