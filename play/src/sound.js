// The sounds of the whole site (public/assets/js/sound.js), and one that only the game needs: yarn that slides
// for as long as it is pulled.
const { SOUND } = window;
let swish = null;

export const { tick, muted } = SOUND;

export function mute(value) {
  SOUND.mute(value);
  if (value && swish) swish.gain.gain.value = 0;
}

/** Browsers only allow sound after a touch, so call this from one. */
export function wake() {
  if (!SOUND.wake() || swish) return;
  swish = SOUND.yarn();
  swish.source.start();
}

/** Yarn sliding over wood; speed 0..1. */
export function slide(speed) {
  if (!swish || muted()) return;
  if (speed > 0) SOUND.stay();
  const t = swish.gain.context.currentTime;
  swish.gain.gain.setTargetAtTime(Math.min(1, speed) * 0.03, t, 0.04);
  swish.band.frequency.setTargetAtTime(1800 + 1800 * Math.min(1, speed), t, 0.06);
}
