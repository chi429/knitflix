// What is round the knitting: the header's logo, the sky with its sun or moon, and the hills.
// Drawn with the app's own parts (public/assets/js/art.js and look.js), so both always look the same.
const { ART, LOOK } = window;
const $ = (id) => document.getElementById(id);

const STARS = [[20, 205, 4], [354, 124, 4], [18, 262, 3], [372, 246, 3], [28, 560, 4], [362, 590, 4]]; // none behind the words and the buttons at the top
const GROUND = 28;  // the hill in front rises this far above the panel

/** `top` = the bottom of the header, `middle` = where the stitch sits. */
export function drawBackdrop(width, height, top, middle) {
  const look = LOOK.get(), t = ART.LOOKS[look];
  $('logo').innerHTML = ART.logo(t);
  $('lookBtn').innerHTML = ART.icon(ART.ICONS[look === 'night' ? 'moon' : 'sun'], 22);

  const R = Math.round(Math.min(width * 0.58, (height - top) * 0.44)), lines = Math.max(12, Math.round(R / 8.5));
  const stars = look === 'night' ? ART.line(STARS.filter(([, y]) => y < height - 60).map(([x, y, s]) => {
    x = ART.f((x * width) / 390);
    return `M${x - s} ${y - s}L${x + s} ${y + s}M${x + s} ${y - s}L${x - s} ${y + s}`;
  }).join(''), t.star, 2) : '';
  const bands = t.bands.map((c, i) => `<path d="${ART.hill(width, height, height, (4 - i) * 13)}" fill="${c}"/>`).join('');
  $('sky').innerHTML = ART.svg(width, height, stars + (R > 0 ? ART.disc(width / 2, middle, R, lines).empty(t) : '') + bands);

  const hill = $('hill');
  hill.setAttribute('viewBox', `0 0 ${width} ${GROUND}`);
  hill.innerHTML = `<path d="${ART.hill(width, GROUND - 2, GROUND)}" fill="${ART.PAPER}"/>`;
}
