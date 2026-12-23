// Yarn wiki: one ball per fiber, in its own colour

let openFiber = 0; // index in FIBERS, -1: none

const fiberBall = ({ yarn: [colour, shade], halo }) => {
  const d = ART.disc(24, 24, 18, 9);
  return `<svg class="ball" width="48" height="48" viewBox="0 0 48 48" aria-hidden="true">${halo ? `<circle cx="24" cy="24" r="22" fill="none" stroke="${colour}" stroke-width="3.6" stroke-dasharray=".8 2.4"/>` : ''}<circle cx="24" cy="24" r="20" fill="${shade}"/>${ART.line(d.wind(0, 9).d, colour, 3)}</svg>`;
};
// A rating out of five, as a length of yarn.
const strand = (n, colour, width) => ART.line('M2 5q2.5 -3 5 0' + 't5 0'.repeat(n * 8 - 1), colour, width);

window.renderWiki = function renderWiki() {
  const labels = window.FIBER_RATING_LABELS[lang];
  const q = document.getElementById('wikiQ').value.trim().toLowerCase();
  document.getElementById('fiberList').innerHTML = window.FIBERS.map((x, i) => {
    if (q && !`${x.nz} ${x.ne}`.toLowerCase().includes(q)) return '';
    const sep = tr('、', ', ');
    return `<div class="fold">
      <button type="button" class="fold-head" aria-expanded="${i === openFiber}" onclick="toggleFiber(${i})">
        ${fiberBall(x)}
        <span class="fold-main"><span class="fold-name">${tr(x.nz, x.ne)}</span><span class="fold-sub">${tr(x.tz, x.te)}</span></span>
        <span class="fold-arrow">${ART.icon(ART.ICONS.down, 20)}</span>
      </button>
      <div class="fold-body" data-fiber="${i}"${i === openFiber ? '' : ' hidden'}>
        <p>${tr(x.dz, x.de)}</p>
        <div>${Object.entries(x.tr).map(([k, v]) => `<div class="rate"><span class="rate-lbl">${labels[k]}</span><svg viewBox="0 0 206 10" role="img" aria-label="${v} / 5">${strand(5, '#E3D6C1', 2.6)}${strand(v, ART.RED, 3.4)}</svg><span class="rate-num" aria-hidden="true">${v}</span></div>`).join('')}</div>
        <dl class="pairs"><dt>${tr('適合', 'For')}</dt><dd>${tr(x.uz, x.ue).join(sep)}</dd><dt>${tr('保養', 'Care')}</dt><dd>${tr(x.cz, x.ce).join(sep)}</dd></dl>
      </div>
    </div>`;
  }).join('') || `<p class="empty">${tr('找不到線材', 'No fibers found')}</p>`;
};

window.toggleFiber = function toggleFiber(i) {
  openFiber = openFiber === i ? -1 : i;
  document.querySelectorAll('#fiberList .fold-body').forEach(el => {
    const on = +el.dataset.fiber === openFiber;
    el.hidden = !on;
    el.previousElementSibling.setAttribute('aria-expanded', on);
  });
};

// A sheep whose fleece runs off into the ball: where yarn comes from.
SCENES.wiki = (W, H, t, look) => {
  const ground = H - 18, asleep = look === 'night', cx = W - 90, cy = 112, R = Math.min(52, (W - 180) / 4), lines = 22, wound = 13;
  const d = ART.disc(cx, cy, R, lines), e = d.end(wound), s = 1.75, x = 70 * W / 390, small = x + 142;
  const y = ART.hillY(x + 60, W, ground) - 41 * s;
  return ART.svg(W, H, ART.sky(t, look, W, H, ground, 9, [[30, 34, 4], [186, 28, 3], [364, 40, 3], [226, 58, 3], [24, 116, 3]])
    + d.empty(t) + ART.line(d.wind(0, wound).d, t.strand, 3.3) + ART.needle(cx - R - 18, cx + R + 18, d.top(wound) - 1.5, 4.5, t.needle)
    + (cx - R - 18 > small + 16 ? ART.sheep(small, ART.hillY(small + 16, W, ground) - 41 * .8, .8, t, { flip: true, asleep }) : '')
    + ART.line(`M${ART.f(x + 15 * s)} ${ART.f(y + 17 * s)}C${ART.f(x - 20)} ${ART.f(y - 6)} ${ART.f(x + 6)} ${ART.f(y - 46)} ${ART.f(x + 70)} ${ART.f(y - 22)}S${ART.f(e.x - 44)} ${ART.f(e.y + 16)} ${ART.f(e.x + 2)} ${ART.f(e.y)}`, t.strand, 2.6)
    + ART.sheep(x, y, s, t, { asleep }));
};
