// Knitflix front page (/). The pictures are the app's own (art.js) and the look is the app's own (look.js),
// so the page and the app can never look different. The words are in index.html; the screens on the phones
// are pictures in /assets/site/, taken by tools/site-shots.sh.
(function () {
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const f = ART.f;

  // ── Language: Chinese or English, switched in place. The choice is the app's own (knitflix_lang);
  //    a first visit follows the browser. The Chinese here is written Chinese, not Cantonese. ──
  let lang = '';
  try { lang = localStorage.getItem('knitflix_lang') || ''; } catch (e) {}
  if (lang !== 'zh' && lang !== 'en') lang = /^zh/i.test(navigator.language || '') ? 'zh' : 'en';
  const tr = (zh, en) => (lang === 'en' ? en : zh);

  function words() {
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-HK';
    $$('[data-zh]').forEach((el) => { el.textContent = el.dataset[lang]; });
    $$('[data-zh-label]').forEach((el) => el.setAttribute('aria-label', el.dataset[lang + 'Label']));
    const b = $('#langBtn');
    b.textContent = lang === 'en' ? '中' : 'EN';
    b.setAttribute('aria-label', lang === 'en' ? '切換至中文' : 'Switch to English');
  }

  // ── The row counter in the sky: rows knitted by day (d) and by night (n) ──
  const TARGET = 100;
  let log = 'ddddddddnnnnnnddddddddddnnnnnnnnddddddddnnnnnnnndddddddddddd';
  const R = 128, SW = 340, SH = 2 * R + 28, CX = SW / 2, CY = R + 14;

  function counter() {
    const day = (log.match(/d/g) || []).length, night = log.length - day, done = log.length >= TARGET;
    $('#countNum').textContent = log.length;
    $('#countOf').textContent = tr(`/ ${TARGET} 行`, `/ ${TARGET} rows`);
    $('#legendDay').textContent = tr(`日織 ${day} 行`, `${day} by day`);
    $('#legendNight').textContent = tr(`夜織 ${night} 行`, `${night} by night`);
    $('#knitRowText').textContent = done ? tr('再織一件', 'Knit another') : tr('織一行', 'Knit a row');
  }

  function sun(t) {
    const lines = Math.max(12, Math.floor(2 * R / 4.6)), rows = Math.min(log.length, TARGET), now = rows / TARGET * lines;
    const colour = (j) => log[Math.min(rows - 1, Math.floor((j + .5) / lines * TARGET))] || 'o';
    let d = ART.disc(CX, CY, R, lines);
    if (d.end(now).dir < 0) d = ART.disc(CX, CY, R, lines, true); // the strand comes in from the right
    const done = rows >= TARGET;
    $('#sun').innerHTML = `<svg viewBox="0 0 ${SW} ${SH}" width="${SW}" height="${SH}" role="img" aria-label="${tr(`以毛線繞成的太陽，已織 ${rows} 行`, `A sun wound from yarn, ${rows} rows knitted`)}">`
      + d.empty(t) + ART.yarn(d.wind(0, now, colour), Math.min(3.4, d.width))
      + (done ? '' : ART.needle(CX - R - 22, CX + R + 26, d.top(now) - 1.5, 5, t.needle)) + '</svg>';
    return { end: d.end(now), done };
  }

  // ── The sky behind the hero, and the one strand that runs from the logo into the sun ──
  function hero(t, look, work) {
    const el = $('#hero'), W = el.clientWidth, H = el.clientHeight, wide = W >= 900;
    const ground = H - (wide ? 62 : 50), step = wide ? 15 : 11;
    const box = $('#top').getBoundingClientRect(), hb = el.getBoundingClientRect();
    const s = $('#sun svg').getBoundingClientRect(), k = s.width / SW;
    const sx = s.left - hb.left + CX * k, sy = s.top - hb.top + CY * k, r = R * k;
    // stars only round the sun, never behind the words
    const stars = [[-r - 46, -r + 18, 4], [r + 34, -r - 8, 3], [-r - 78, 34, 3], [r + 76, 52, 4], [-r - 30, r - 2, 3], [r + 40, r + 6, 3]]
      .map(([x, y, z]) => [(sx + x) * 390 / W, f(sy + y), z]).filter(([x]) => x > 8 && x < 382);
    const shx = wide ? Math.max(40, W * .07) : 34, sc = wide ? 1.15 : .95;
    $('#sky').innerHTML = ART.svg(W, H, ART.sky(t, look, W, H, ground, step, stars)
      + ART.sheep(shx, ART.hillY(shx + 28 * sc, W, ground) - 42 * sc, sc, t, { asleep: look === 'night' }));

    const TW = box.width, TH = box.height;
    const E = { x: s.left - box.left + work.end.x * k, y: s.top - box.top + work.end.y * k };
    let inner = '';
    if (!work.done) {
      if (wide) {
        const l = $('#logo').getBoundingClientRect(), P = { x: l.left - box.left + 98.9, y: l.top - box.top + 29 };
        const Q = { x: P.x + 134, y: P.y + 14 }, T = { x: Math.min(TW - 16, s.left - box.left + (CX + R) * k + 58), y: E.y - 26 };
        inner = `<defs><linearGradient id="tail" gradientUnits="userSpaceOnUse" x1="0" y1="${f(P.y + 12)}" x2="0" y2="${f(P.y + 96)}"><stop offset="0" stop-color="${t.logo}"/><stop offset="1" stop-color="${t.strand}"/></linearGradient></defs>`
          + ART.line(`M${f(P.x)} ${f(P.y)}C${f(P.x + 45)} ${f(P.y - 13)} ${f(P.x + 92)} ${f(P.y - 8)} ${f(Q.x)} ${f(Q.y)}C${f(Q.x + 190)} ${f(Q.y + 46)} ${f(T.x)} ${f(T.y - 190)} ${f(T.x)} ${f(T.y)}C${f(T.x)} ${f(T.y + 44)} ${f(E.x + 58)} ${f(E.y + 30)} ${f(E.x)} ${f(E.y)}`, 'url(#tail)', 2.6);
      } else {
        inner = ART.line(`M${f(E.x)} ${f(E.y)}C${f(E.x + 26)} ${f(E.y)} ${f(TW - 28)} ${f(E.y + 6)} ${f(TW + 6)} ${f(E.y + 46)}`, t.strand, 2.6);
      }
    }
    $('#strand').innerHTML = ART.svg(TW, TH, inner);
  }

  // ── Day and night, side by side: the same yarn sun in each look ──
  function pair() {
    [['pairDay', 'day', 'd'], ['pairNight', 'night', 'n']].forEach(([id, look, yarn]) => {
      const el = document.getElementById(id), W = el.clientWidth, H = el.clientHeight, t = ART.LOOKS[look];
      if (!W || !H) return;
      const ground = H - 22, r = Math.min(62, (H - 70) / 2), cx = W / 2, cy = (ground - 14) / 2 + 2, lines = Math.max(12, Math.floor(2 * r / 4.6));
      let d = ART.disc(cx, cy, r, lines);
      const now = Math.round(lines * .64);
      if (d.end(now).dir < 0) d = ART.disc(cx, cy, r, lines, true);
      const e = d.end(now);
      el.innerHTML = ART.svg(W, H, ART.sky(t, look, W, H, ground, 8, [[40, 30, 3], [330, 36, 3], [70, 104, 3], [318, 112, 3]])
        + d.empty(t) + ART.yarn(d.wind(0, now, () => yarn), Math.min(3, d.width))
        + ART.line(`M${f(e.x)} ${f(e.y)}C${f(e.x + 22)} ${f(e.y)} ${f(W - 30)} ${f(e.y + 4)} ${f(W + 6)} ${f(e.y + 34)}`, t.strand, Math.min(3, d.width))
        + ART.needle(cx - r - 16, cx + r + 20, d.top(now) - 1, 4, t.needle));
    });
  }

  // ── The phones: real screens of the app, in the look and language of the page ──
  let screen = 'home';
  function phones() {
    const look = LOOK.get();
    $$('img[data-shot]').forEach((img) => {
      const src = `/assets/site/${img.dataset.shot}-${look}-${lang}.jpg`;
      if (img.getAttribute('src') !== src) img.setAttribute('src', src);
      img.classList.toggle('on', img.dataset.shot === screen || img.dataset.shot === 'play');
    });
    const names = { home: ['主頁', 'Home'], calc: ['用線計算', 'the yarn calculator'], rows: ['行數記錄', 'the row counter'], shops: ['香港線材舖', 'the yarn shops'], wiki: ['線材 Wiki', 'the yarn wiki'], ref: ['符號與針號', 'symbols and sizes'], explain: ['解讀編織說明', 'the pattern explainer'], play: ['編織遊戲', 'the knitting game'] };
    $$('img[data-shot]').forEach((img) => { const n = names[img.dataset.shot]; img.alt = img.classList.contains('on') ? tr(`Knitflix ${n[0]}的畫面`, `Knitflix screen: ${n[1]}`) : ''; });
    $$('.tool').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.screen === screen)));
  }
  function show(name, fromList) {
    screen = name;
    phones();
    // on a narrow screen the phone sits above the list: bring it back into view
    const el = $('#phoneCol');
    if (fromList && el) {
      const r = el.getBoundingClientRect();
      if (r.bottom < 120 || r.top > innerHeight - 80) el.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth', block: 'center' });
    }
  }

  // ── Everything that depends on the look, the language or the size ──
  function draw() {
    const look = LOOK.get(), t = ART.LOOKS[look];
    $('#logo').innerHTML = ART.logo(t);
    const lb = $('#lookBtn');
    lb.innerHTML = ART.icon(ART.ICONS[look === 'night' ? 'moon' : 'sun'], 22);
    lb.setAttribute('aria-label', look === 'night' ? tr('切換至日織', 'Switch to day') : tr('切換至夜織', 'Switch to night'));
    $$('.look-btn').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.look === look)));
    counter();
    hero(t, look, sun(t));
    pair();
    phones();
  }
  function setLook(look) { LOOK.set(look); draw(); }

  $('#lookBtn').addEventListener('click', () => setLook(LOOK.get() === 'night' ? 'day' : 'night'));
  $('#langBtn').addEventListener('click', () => {
    lang = lang === 'en' ? 'zh' : 'en';
    try { localStorage.setItem('knitflix_lang', lang); } catch (e) {}
    words(); draw();
  });
  $('#knitRow').addEventListener('click', () => {
    log = log.length >= TARGET ? '' : log + (LOOK.get() === 'night' ? 'n' : 'd');
    draw();
  });
  $$('.look-btn').forEach((b) => b.addEventListener('click', () => setLook(b.dataset.look)));
  $$('.tool').forEach((b) => b.addEventListener('click', () => show(b.dataset.screen, true)));
  $$('#phoneTabs button').forEach((b) => b.addEventListener('click', () => show(b.dataset.screen)));

  let waiting = 0;
  addEventListener('resize', () => { cancelAnimationFrame(waiting); waiting = requestAnimationFrame(draw); });
  addEventListener('load', draw);
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(draw);
  setInterval(() => { if (LOOK.tick()) draw(); }, 60000); // dusk and dawn arrive while the page is open

  words();
  draw();
})();
