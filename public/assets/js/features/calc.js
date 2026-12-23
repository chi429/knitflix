// Yarn calculator. Works as you type; the picture shows the balls you need.

let calcMode = 'predict'; // 'predict' | 'remain'
let calcBalls = [0];      // how much of each ball is used, 0 to 1

window.setCalcMode = function setCalcMode(mode, btn) {
  calcMode = mode;
  choose(btn);
  document.getElementById('calcPredict').hidden = mode !== 'predict';
  document.getElementById('calcRemain').hidden = mode !== 'remain';
  renderCalc();
};

window.toggleSwatchTip = function toggleSwatchTip(btn) {
  const tip = document.getElementById('swatchTip');
  tip.hidden = !tip.hidden;
  btn.setAttribute('aria-expanded', tip.hidden ? 'false' : 'true');
};

window.renderCalc = function renderCalc() {
  const v = (id) => Math.max(0, parseFloat(document.getElementById(id).value) || 0);
  // Round up to whole grams. The toFixed drops floating-point dust, which could add a gram.
  const up = (g) => Math.ceil(+g.toFixed(4));
  let big = '—', n1 = '', n2 = '', note = '', bad = false;
  calcBalls = [0];

  if (calcMode === 'predict') {
    // The swatch is 10×10cm: weight scales with area, stitches with width, rows with length.
    const w = v('pW'), h = v('pH'), sts = v('sSt'), rows = v('sRw'), ball = v('bG');
    const g = up(w * h / 100 * v('sGm') * 1.1);
    if (g) {
      const n = ball ? Math.ceil(g / ball) : 0;
      big = g;
      n1 = n ? tr(`約 ${n} 球`, `~${n} ball${n > 1 ? 's' : ''}`) : '';
      n2 = tr('含 10% 預留', '10% spare included');
      note = sts && rows
        ? tr(`起針約 ${Math.round(w / 10 * sts)} 針 · 織約 ${Math.round(h / 10 * rows)} 行`, `Cast on ~${Math.round(w / 10 * sts)} sts · work ~${Math.round(h / 10 * rows)} rows`)
        : tr('填埋針數同行數，就會計到起幾多針。', 'Add stitches and rows to see how many to cast on.');
      // Six balls at most fit in the picture.
      calcBalls = n ? Array.from({ length: Math.min(n, 6) }, (_, i) => n > 6 || i < n - 1 ? 1 : (g - (n - 1) * ball) / ball) : [1];
    } else note = tr('填好樣本同成品尺寸，就會計到。', 'Fill in your swatch and the finished size.');
  } else {
    const done = v('dR'), total = v('tR'), used = v('uG');
    if (done && total && done >= total) {
      bad = true;
      note = tr('已織行數要少過總行數。', 'Rows done must be fewer than the total.');
    } else if (done && total && used) {
      const left = up(used / done * (total - done));
      big = left;
      n1 = tr(`織咗 ${Math.round(done / total * 100)}%`, `${Math.round(done / total * 100)}% done`);
      n2 = tr(`仲有 ${total - done} 行`, `${total - done} rows to go`);
      note = tr(`總用量約 ${up(used + left)} g`, `About ${up(used + left)} g in total`);
      calcBalls = [done / total];
    } else note = tr('填好已織行數同用線，就會計到。', 'Fill in your rows and the yarn used so far.');
  }

  document.getElementById('calcLbl').textContent = calcMode === 'predict' ? tr('預計需要', 'You need about') : tr('仍需用線', 'Still needed');
  document.getElementById('calcBig').textContent = big;
  document.getElementById('calcUnit').hidden = big === '—';
  document.getElementById('calcN1').textContent = n1;
  document.getElementById('calcN2').textContent = n2;
  const noteEl = document.getElementById('calcNote');
  noteEl.textContent = note;
  noteEl.classList.toggle('is-err', bad);
  document.getElementById('dR').setAttribute('aria-invalid', bad ? 'true' : 'false');
  drawScene('calc');
};

SCENES.calc = (W, H, t, look) => {
  const ground = H - 18, n = calcBalls.length, gap = 14;
  const R = Math.min(calcMode === 'remain' ? 62 : 56, (W - 40 - (n - 1) * gap) / n / 2), step = 2 * R + gap;
  const lines = Math.max(6, Math.round(R / 2.35)), yarn = { d: t.strand };
  let out = ART.sky(t, look, W, H, ground, 9, [[36, 40, 4], [352, 34, 4], [60, 112, 3], [330, 104, 3], [196, 24, 3]]);
  calcBalls.forEach((part, i) => {
    const x = W / 2 + (i - (n - 1) / 2) * step, y = ART.hillY(x, W, ground) - R + Math.min(10, R * .18);
    const d = ART.disc(x, y, R, lines), wound = part ? Math.max(1, Math.round(part * lines)) : 0;
    out += d.empty(t) + ART.line(d.wind(0, wound, () => 'd').d || 'M0 0', yarn.d, Math.min(3.4, d.width));
    const e = d.end(wound);
    // The last ball's yarn runs off to the needles, unless another ball is in the way.
    if (wound && i === n - 1 && (n === 1 || e.dir > 0)) {
      const side = e.dir > 0 ? W + 6 : -6, land = (px) => ART.hillY(Math.max(1, Math.min(W - 1, px)), W, ground);
      out += ART.line(`M${ART.f(e.x)} ${ART.f(e.y)}C${ART.f(e.x + e.dir * 26)} ${ART.f(e.y)} ${side - e.dir * 60} ${ART.f(land(W / 2) + 2)} ${side} ${ART.f(land(side) - 12)}`, yarn.d, 2.6);
    }
  });
  return ART.svg(W, H, out + `<path d="${ART.hill(W, ground, H)}" fill="${ART.PAPER}"/>`);
};
