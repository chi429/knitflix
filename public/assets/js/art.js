// Knitflix drawings. Everything is one strand of yarn: the logo, the sun and moon, the hills around them.
// Functions return SVG markup. Each tab registers its picture in SCENES; drawScene() puts it on the page.

window.ART = (function () {
  const PAPER = '#FAF5EA', INK = '#2B1B16', SAND = '#EDE3D0', RED = '#B1492C', GOLD = '#F0AE2B', NATURAL = '#C9A77E';
  const LOOKS = {
    day: {
      sky: '#EFA91E', bands: ['#F2B843', '#F5C76C', '#F7D797', '#F9E6C0'], disc: PAPER, ghost: '#E9D3B4',
      strand: RED, needle: INK, dot: RED, star: PAPER, text: INK, logo: INK, wool: PAPER, face: INK,
    },
    night: {
      sky: INK, bands: ['#3F241C', '#5E2D20', '#873A25', '#B1492C'], disc: '#3A221B', ghost: '#5E3F2C',
      strand: GOLD, needle: '#E0A99B', dot: '#E0A99B', star: SAND, text: PAPER, logo: PAPER, wool: PAPER, face: '#9A705A',
    },
  };
  // yarn colour of a row, by when it was knitted: d day, n night, o before the app kept track
  const YARN = { d: RED, n: GOLD, o: NATURAL };
  const f = (v) => +v.toFixed(1);

  const line = (d, colour, width) => `<path d="${d}" fill="none" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;
  const svg = (W, H, inner, y = 0) => `<svg width="${W}" height="${H}" viewBox="0 ${y} ${W} ${H}" aria-hidden="true">${inner}</svg>`;
  const icon = (d, size = 24, width = 1.8) => `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`;

  // ── Landscape ─────────────────────────────────────────
  // Skyline of a hill across width w, sitting at about y.
  const hill = (w, y, h, up = 0) => { y -= up; return `M0 ${f(y)}C${f(w * .24)} ${f(y - 26)} ${f(w * .5)} ${f(y - 24)} ${f(w * .72)} ${f(y - 6)}S${f(w * .95)} ${f(y + 4)} ${w} ${f(y - 2)}V${h}H0Z`; };
  // Height of that skyline at x, so things can stand on it.
  function hillY(x, w, y) {
    const bez = (a, b, c, d, t) => a * (1 - t) ** 3 + 3 * b * t * (1 - t) ** 2 + 3 * c * t * t * (1 - t) + d * t ** 3;
    const s = x <= w * .72
      ? [[0, y], [w * .24, y - 26], [w * .5, y - 24], [w * .72, y - 6]]
      : [[w * .72, y - 6], [w * .94, y + 12], [w * .95, y + 4], [w, y - 2]];
    let lo = 0, hi = 1;
    for (let i = 0; i < 24; i++) { const m = (lo + hi) / 2; if (bez(s[0][0], s[1][0], s[2][0], s[3][0], m) < x) lo = m; else hi = m; }
    return bez(s[0][1], s[1][1], s[2][1], s[3][1], lo);
  }
  // Sky, stars at night, and hills fading to the page. Star x positions are for a 390px wide screen.
  function sky(t, look, W, H, ground, step, stars = []) {
    const st = look === 'night' && stars.length
      ? line(stars.map(([x, y, s]) => { x = f(x * W / 390); return `M${x - s} ${y - s}L${x + s} ${y + s}M${x + s} ${y - s}L${x - s} ${y + s}`; }).join(''), t.star, 2) : '';
    return `<rect width="${W}" height="${H}" fill="${t.sky}"/>${st}${t.bands.map((c, i) => `<path d="${hill(W, ground, H, (4 - i) * step)}" fill="${c}"/>`).join('')}<path d="${hill(W, ground, H)}" fill="${PAPER}"/>`;
  }

  // ── Yarn wound into a disc ────────────────────────────
  // Every line across is a row, turning at each edge like flat knitting. Row 1 is at the bottom, right to left.
  function disc(cx, cy, R, lines, flip = false) {
    const p = 2 * R / lines, lam = 10, amp = Math.min(1.3, p * .28);
    const row = (j) => {
      const y = cy + R - (j + .5) * p, half = Math.sqrt(Math.max(0, R * R - (y - cy) ** 2));
      const waves = Math.max(1, Math.round(2 * half / lam)), dir = (j % 2 === 0) === flip ? 1 : -1;
      return { y, waves, dir, x0: cx - dir * waves * lam / 2, x1: cx + dir * waves * lam / 2 };
    };
    // Yarn between two points of the work, counted in lines (12.5 = halfway along the 13th).
    // colour(j) names the yarn of line j; returns { colour: path }.
    function wind(from, to, colour = () => 'd') {
      const out = {};
      for (let j = Math.floor(from); j < to; j++) {
        const a = row(j), n = 2 * a.waves;
        const h0 = j < from ? Math.round(n * (from - j)) : 0;
        const h1 = to < j + 1 ? Math.max(h0 + 1, Math.round(n * (to - j))) : n;
        if (h1 <= h0) continue;
        const up = (a.waves % 2 ? -1 : 1) * a.dir * (h0 % 2 ? -1 : 1);
        let d;
        if (!h0 && j) {
          const b = row(j - 1), turn = Math.min(6, p * .8) * b.dir;
          d = `M${f(b.x1)} ${f(b.y)}C${f(b.x1 + turn)} ${f(b.y)} ${f(a.x0 + turn)} ${f(a.y)} ${f(a.x0)} ${f(a.y)}`;
        } else d = `M${f(a.x0 + a.dir * h0 * lam / 2)} ${f(a.y)}`;
        d += `q${a.dir * lam / 4} ${f(up * amp * 2)} ${a.dir * lam / 2} 0` + `t${a.dir * lam / 2} 0`.repeat(h1 - h0 - 1);
        out[colour(j)] = (out[colour(j)] || '') + d;
      }
      return out;
    }
    // Where the working yarn leaves the disc.
    function end(to) {
      if (to <= 0) return { x: cx, y: cy + R - p / 2, dir: 1 };
      const j = Math.ceil(to - 1e-6) - 1, a = row(j), part = Math.min(1, to - j);
      return { x: a.x0 + a.dir * Math.max(1, Math.round(2 * a.waves * part)) * lam / 2, y: a.y, dir: a.dir };
    }
    return {
      p, wind, end, width: f(Math.max(2, Math.min(4.2, p * .74))),
      top: (to) => cy + R - Math.ceil(to - 1e-6) * p, // the needle lies here
      empty: (t) => `<circle cx="${cx}" cy="${cy}" r="${f(R + 3.5)}" fill="${t.disc}"/>${line(Object.values(wind(0, lines)).join(''), t.ghost, 1.4)}`,
    };
  }
  const yarn = (paths, width, extra = '') => Object.entries(paths).map(([k, d]) => line(d, YARN[k] || k, width).replace('/>', `${extra}/>`)).join('');

  const needle = (x0, x1, y, w, c) => `<path d="M${f(x0)} ${f(y)}H${f(x1 - 14)}" stroke="${c}" stroke-width="${w}" stroke-linecap="round"/><path d="M${f(x1 - 16)} ${f(y - w / 2)}L${f(x1)} ${f(y)}L${f(x1 - 16)} ${f(y + w / 2)}Z" fill="${c}"/><circle cx="${f(x0)}" cy="${f(y)}" r="${f(w * 1.35)}" fill="${c}"/>`;

  // ── Sheep ─────────────────────────────────────────────
  const FLEECE = (() => {
    const n = 15, pts = Array.from({ length: n }, (_, i) => {
      const a = -Math.PI / 2 + (i + .5) / n * 2 * Math.PI;
      return [+(28.5 + 14.6 * Math.cos(a) - (Math.sin(a) > 0 ? .6 * Math.cos(a) : 0)).toFixed(2), +(18.6 + 9.8 * Math.sin(a)).toFixed(2)];
    });
    return `M${pts[0]}` + pts.map((p, i) => {
      const q = pts[(i + 1) % n], r = (Math.hypot(q[0] - p[0], q[1] - p[1]) * .56).toFixed(2);
      return `A${r} ${r} 0 0 1 ${q}`;
    }).join('') + 'Z';
  })();
  const curl = (x, y) => `M${x} ${y}c1.1 -1.7 3.6 -1.2 3.3 .6c-.2 1.2 -1.8 1.1 -1.7 .1`;
  const sheep = (x, y, s, t, { flip = false, asleep = false } = {}) => `<g transform="translate(${f(x)} ${f(y)}) scale(${flip ? -s : s} ${s})" stroke-linecap="round" stroke-linejoin="round">`
    + `<path d="M24.6 29L24.2 41.8M36.6 28.5L37 41.8" stroke="#8A6E5D" stroke-width="1.2" fill="none"/><path d="M20.8 28.5L20.4 43M33 29V43" stroke="${t.face}" stroke-width="1.3" fill="none"/>`
    + `<path d="${FLEECE}" fill="${t.wool}" stroke="${INK}" stroke-width=".8"/><path d="${curl(18.6, 18)}${curl(26.2, 14)}${curl(33, 18.6)}${curl(25.4, 23)}" stroke="#C4B09A" stroke-width=".75" fill="none"/>`
    + `<path d="M44 12.4C47 11.2 50.2 12.8 51.4 15.6C52.4 17.9 54 19.8 53.4 21.7C52.8 23.7 50 23.8 48 22.4C45.4 20.4 43.3 16.4 44 12.4Z" fill="${t.face}"/><path d="M45.4 14.4C43.6 13.6 41 14.3 39.7 16.6C41.6 17.7 44.4 17.3 45.8 16Z" fill="${t.face}"/>`
    + `<path d="M43.4 13.6A2.1 2.1 0 0 1 44.2 10.3A2.3 2.3 0 0 1 48 10A2 2 0 0 1 49.6 13.1C47.6 12.4 45.4 12.6 43.4 13.6Z" fill="${t.wool}" stroke="${INK}" stroke-width=".8"/>`
    + (asleep ? `<path d="M47.8 17.1Q49 18.2 50.2 17.2" stroke="${PAPER}" stroke-width=".7" fill="none"/>` : `<circle cx="49.1" cy="16.9" r=".7" fill="${PAPER}"/>`) + '</g>';

  // ── Logo: "knitflix" in one strand; the needle is the crossbar of the t and f ──
  const LOGO = {
    main: 'M2 100C4 98 5 97 6 96C24 66 34 30 28 14C23 2 9 6 9 28L9 120C9 92 22 72 38 72C54 72 54 94 34 96C24 97 18 96 14 96C34 96 36 120 52 120C66 120 70 100 74 74L74 120C74 92 86 73 99 73C112 73 113 84 113 96L113 106C113 115 118 120 125 120C137 120 143 100 147 74L147 106C147 115 152 120 159 120C172 120 183 84 187 26L187 104C187 115 192 120 200 120C218 120 240 58 236 24C233 8 217 10 217 34L217 142C217 162 236 160 236 142C236 126 228 118 240 118C258 116 276 62 272 24C269 8 253 10 253 34L253 104C253 115 258 120 266 120C279 120 286 100 290 74L290 106C290 115 295 120 302 120C318 120 326 74 346 74C356 74 356 84 352 92',
    end: 'M314 78C330 70 332 120 348 120C362 120 372 112 384 108',
  };
  const SCALE = .255, LOGO_X = 17, LOGO_Y = 9.5; // by eye: only the f hangs below the line, so the middle of the outline looks too high
  const logo = (t) => `<g transform="translate(1 ${LOGO_Y - 6}) scale(${SCALE})">${line(LOGO.main, t.logo, 9.5)}<path d="M154 72L168 68H276V76H168Z" fill="${t.dot}"/><circle cx="278" cy="72" r="9" fill="${t.dot}"/>${line('M187 60V84M217 60V84' + LOGO.end, t.logo, 9.5)}<circle cx="147" cy="50" r="7.8" fill="${t.dot}"/><circle cx="290" cy="50" r="7.8" fill="${t.dot}"/></g>`;
  // On the home tab the last letter runs on, out of the header and into the sun or moon.
  function logoTail(t, id, W, to) {
    const x = LOGO_X + 384 * SCALE, y = LOGO_Y + 108 * SCALE, run = Math.min(134, W - 112 - x);
    return `<defs><linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="44" x2="0" y2="96"><stop offset="0" stop-color="${t.logo}"/><stop offset="1" stop-color="${t.strand}"/></linearGradient></defs>`
      + line(`M${f(x)} ${f(y)}C${f(x + run / 3)} ${f(y - 13)} ${f(x + run * .69)} ${f(y - 8)} ${f(x + run)} ${f(y + 14)}C${f(x + run + 69)} 82 ${f(to.x + 72)} ${f(to.y)} ${f(to.x)} ${f(to.y)}`, `url(#${id})`, 2.5);
  }

  // ── Snippets of yarn that fly up from a box: a few for a row, a shower for a finished piece ──
  function toss(box, finished, look) {
    const cx = box.left + box.width / 2, cy = finished ? box.top + box.height / 2 : box.top + 6;
    const n = finished ? 60 : 9, far = finished ? 240 : 84;
    const colours = finished ? [RED, GOLD, PAPER] : [look === 'night' ? GOLD : RED];
    for (let i = 0; i < n; i++) {
      const bit = document.createElement('div');
      bit.className = 'yarn-bit';
      bit.innerHTML = `<svg width="26" height="10" viewBox="0 0 26 10">${line('M3 5q2.5-4 5 0t5 0t5 0t5 0', colours[i % colours.length], finished ? 3 : 2.6)}</svg>`;
      bit.style.left = cx - 13 + (finished ? 0 : (Math.random() - .5) * Math.min(box.width, 180)) + 'px';
      bit.style.top = cy - 5 + 'px';
      document.body.appendChild(bit);
      const a = finished ? Math.random() * 2 * Math.PI : -Math.PI / 2 + (Math.random() - .5) * 1.4;
      const r = far * (.45 + Math.random() * .55), x = Math.cos(a) * r, y = Math.sin(a) * r, spin = (Math.random() - .5) * 420;
      bit.animate([
        { transform: 'translate(0,0) rotate(0deg)', opacity: 1 },
        { transform: `translate(${x}px,${y}px) rotate(${spin}deg)`, opacity: 1, offset: .55, easing: 'ease-in' },
        { transform: `translate(${x * 1.15}px,${y + (finished ? 160 : 60)}px) rotate(${spin * 1.6}deg)`, opacity: 0 },
      ], { duration: (finished ? 1300 : 650) + Math.random() * 300, easing: 'cubic-bezier(.2,.8,.3,1)' }).onfinish = () => bit.remove();
    }
  }

  const ICONS = {
    sun: 'M12 7.5A4.5 4.5 0 1 1 12 16.5A4.5 4.5 0 0 1 12 7.5ZM12 2V3.8M12 20.2V22M2 12H3.8M20.2 12H22M4.9 4.9L6.2 6.2M17.8 17.8L19.1 19.1M4.9 19.1L6.2 17.8M17.8 6.2L19.1 4.9',
    moon: 'M19.5 14.5A8 8 0 1 1 9.5 4.5A6.5 6.5 0 0 0 19.5 14.5Z',
    down: 'M6 9L12 15L18 9',
    sound: 'M4 9.5V14.5H7.5L12 18.5V5.5L7.5 9.5ZM15.5 9.3A4 4 0 0 1 15.5 14.7M18 6.8A7.5 7.5 0 0 1 18 17.2',
    mute: 'M4 9.5V14.5H7.5L12 18.5V5.5L7.5 9.5ZM16 9.8L20.4 14.2M20.4 9.8L16 14.2',
  };

  return { PAPER, INK, RED, GOLD, LOOKS, YARN, ICONS, f, line, svg, icon, hill, hillY, sky, disc, yarn, needle, sheep, logo, logoTail, toss };
})();

// ── Scenes: the picture at the top of each tab ──────────
// SCENES.name = (W, H, colours, look) => SVG markup for <div id="scene-name">.
window.SCENES = {};
window.drawScene = function drawScene(name) {
  const el = document.getElementById('scene-' + name);
  if (!el || !SCENES[name] || !el.clientWidth || !el.clientHeight) return;
  el.innerHTML = SCENES[name](el.clientWidth, el.clientHeight, ART.LOOKS[LOOK.get()], LOOK.get());
};
window.drawScenes = function drawScenes() {
  const t = ART.LOOKS[LOOK.get()];
  document.getElementById('logo').innerHTML = ART.logo(t);
  document.getElementById('lookBtn').innerHTML = ART.icon(ART.ICONS[LOOK.get() === 'night' ? 'moon' : 'sun'], 22);
  Object.keys(SCENES).forEach(drawScene);
};
