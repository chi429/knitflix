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
  if (lang !== 'zh' && lang !== 'en') {
    lang = /^zh/i.test(navigator.language || '') ? 'zh' : 'en';
    keepLang(); // so that the toolkit and the game open in the language of the page you came from
  }
  function keepLang() { try { localStorage.setItem('knitflix_lang', lang); } catch (e) {} }
  const tr = (zh, en) => (lang === 'en' ? en : zh);

  function words() {
    document.documentElement.lang = lang === 'en' ? 'en' : 'zh-HK';
    $$('[data-zh]').forEach((el) => { el.textContent = el.dataset[lang]; });
    $$('[data-zh-label]').forEach((el) => el.setAttribute('aria-label', el.dataset[lang + 'Label']));
    const b = $('#langBtn');
    b.textContent = lang === 'en' ? '中' : 'EN';
    b.setAttribute('aria-label', lang === 'en' ? '切換至中文' : 'Switch to English');
  }

  // ── Motion: everything that moves here is yarn being knitted. None of it for people who asked for less. ──
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const soft = (p) => 1 - (1 - p) ** 3;                                 // slows down at the end
  const even = (p) => (p < .5 ? 2 * p * p : 1 - (2 - 2 * p) ** 2 / 2);  // slow at both ends
  const part = (p) => Math.max(0, Math.min(1, p));
  const mix = (a, b, p) => a + (b - a) * p;

  // Calls step(0..1) on every frame for ms, then done(). Returns a way to stop it.
  function run(ms, step, done) {
    let id = 0, from = 0;
    const tick = (now) => {
      from = from || now;
      const p = Math.min(1, (now - from) / ms);
      step(p);
      if (p < 1) id = requestAnimationFrame(tick); else if (done) done();
    };
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }
  // Calls then() once, when that much of the element is on the screen.
  function whenSeen(el, much, then) {
    const seen = new IntersectionObserver((list) => {
      if (list.some((e) => e.isIntersecting)) { seen.disconnect(); then(); }
    }, { threshold: much });
    seen.observe(el);
  }

  // ── The row counter in the sky: rows knitted by day (d) and by night (n) ──
  const TARGET = 100;
  let log = 'ddddddddnnnnnnddddddddddnnnnnnnnddddddddnnnnnnnndddddddddddd';
  let wound = log.length; // rows on the sun right now: fewer than log while it is being wound
  let come = 1;           // how much of the strand has come out of the logo, 0..1
  const R = 128, SW = 340, SH = 2 * R + 28, CX = SW / 2, CY = R + 14;
  const LINES = Math.max(12, Math.floor(2 * R / 4.6));

  function counter() {
    const rows = Math.min(log.length, Math.round(wound)), day = (log.slice(0, rows).match(/d/g) || []).length;
    $('#countNum').textContent = rows;
    $('#countOf').textContent = tr(`/ ${TARGET} 行`, `/ ${TARGET} rows`);
    $('#legendDay').textContent = tr(`日織 ${day} 行`, `${day} by day`);
    $('#legendNight').textContent = tr(`夜織 ${rows - day} 行`, `${rows - day} by night`);
    $('#knitRowText').textContent = log.length >= TARGET ? tr('再織一件', 'Knit another') : tr('織一行', 'Knit a row');
  }

  // The right edge of a disc at line `now`. While a disc is being wound, its strand climbs this edge:
  // following every row across would be a blur.
  const edge = (d, cx, cy, r, now) => {
    const y = cy + r - (Math.max(1, now) - .5) * d.p;
    return { x: cx + Math.sqrt(Math.max(0, r * r - (y - cy) ** 2)), y };
  };
  // The knitting on the sun as it is now, and where its yarn leaves it.
  function work() {
    const all = log.length / TARGET * LINES, now = Math.min(all, wound / TARGET * LINES), winding = now < all - 1e-6;
    let d = ART.disc(CX, CY, R, LINES);
    if (d.end(all).dir < 0) d = ART.disc(CX, CY, R, LINES, true); // the strand comes in from the right
    return { d, now, end: winding ? edge(d, CX, CY, R, now) : d.end(now), done: !winding && log.length >= TARGET };
  }
  function sun(t) {
    $('#sun').innerHTML = `<svg viewBox="0 0 ${SW} ${SH}" width="${SW}" height="${SH}" role="img" aria-label="${tr(`以毛線繞成的太陽，已織 ${log.length} 行`, `A sun wound from yarn, ${log.length} rows knitted`)}">`
      + work().d.empty(t) + '<g id="knitting"></g></svg>';
  }
  // before: the count before a new row, so that its yarn can be drawn on, as in the app.
  function knitting(t, before = null) {
    const { d, now, done } = work(), width = Math.min(3.4, d.width), old = before === null ? now : before / TARGET * LINES;
    const colour = (j) => log[Math.min(log.length - 1, Math.floor((j + .5) / LINES * TARGET))] || 'o';
    $('#knitting').innerHTML = ART.yarn(d.wind(0, old, colour), width)
      + (old < now ? ART.yarn(d.wind(old, now, colour), width, ' pathLength="1" class="fresh-yarn"') : '')
      + (done ? '' : ART.needle(CX - R - 22, CX + R + 26, d.top(now) - 1.5, 5, t.needle));
  }

  // ── The sky behind the hero, and the one strand that runs from the logo into the sun ──
  let at = null; // where the sun and the logo are, measured once for each drawing
  function sky(t, look) {
    const el = $('#hero'), W = el.clientWidth, H = el.clientHeight, wide = W >= 900;
    const ground = H - (wide ? 62 : 50), step = wide ? 15 : 11;
    const box = $('#top').getBoundingClientRect(), hb = el.getBoundingClientRect();
    const s = $('#sun svg').getBoundingClientRect(), k = s.width / SW, l = $('#logo').getBoundingClientRect();
    const sx = s.left - hb.left + CX * k, sy = s.top - hb.top + CY * k, r = R * k;
    // stars only round the sun, never behind the words
    const stars = [[-r - 46, -r + 18, 4], [r + 34, -r - 8, 3], [-r - 78, 34, 3], [r + 76, 52, 4], [-r - 30, r - 2, 3], [r + 40, r + 6, 3]]
      .map(([x, y, z]) => [(sx + x) * 390 / W, f(sy + y), z]).filter(([x]) => x > 8 && x < 382);
    const shx = wide ? Math.max(40, W * .07) : 34, sc = wide ? 1.15 : .95;
    $('#sky').innerHTML = ART.svg(W, H, ART.sky(t, look, W, H, ground, step, stars)
      + ART.sheep(shx, ART.hillY(shx + 28 * sc, W, ground) - 42 * sc, sc, t, { asleep: look === 'night' }));

    const y = l.top - box.top + 31;
    at = { wide, k, W: box.width, left: s.left - box.left, top: s.top - box.top, logo: { x: l.left - box.left + 98.9, y } };
    const fade = `<defs><linearGradient id="tail" gradientUnits="userSpaceOnUse" x1="0" y1="${f(y + 12)}" x2="0" y2="${f(y + 96)}"><stop offset="0" stop-color="${t.logo}"/><stop offset="1" stop-color="${t.strand}"/></linearGradient></defs>`;
    $('#strand').innerHTML = ART.svg(box.width, box.height, (wide ? fade : '')
      + ART.line('', wide ? 'url(#tail)' : t.strand, 2.6).replace('/>', ' id="strandLine" pathLength="1"/>'));
  }
  function strand(end) {
    const { k, wide, W } = at, E = { x: at.left + end.x * k, y: at.top + end.y * k }, path = $('#strandLine');
    if (wide) {
      // Out of the logo to Q, over the sky to S, down beside the sun to T, and in. Where two parts meet, the points on
      // both sides of the join lie on one line, so it never kinks. S stays high while the first rows are wound, so the
      // strand goes round the sun and not across it.
      const P = at.logo, Q = { x: P.x + 134, y: P.y + 14 }, m = .3;
      const tx = Math.min(W - 16, at.left + (CX + R) * k + 58), w = tx - E.x; // w: how wide the loop under the needle's tip is
      const T = { x: tx, y: E.y - .48 * w }, S = Math.min(T.y, at.top + (CY - R * .2) * k - 26);
      path.setAttribute('d', `M${f(P.x)} ${f(P.y)}C${f(P.x + 45)} ${f(P.y - 13)} ${f(Q.x - 46)} ${f(Q.y - 46 * m)} ${f(Q.x)} ${f(Q.y)}`
        + `C${f(Q.x + 190)} ${f(Q.y + 190 * m)} ${f(T.x)} ${f(Math.max(Q.y, S - 190))} ${f(T.x)} ${f(S)}V${f(T.y)}`
        + `C${f(T.x)} ${f(T.y + .38 * w)} ${f(E.x + .64 * w)} ${f(E.y + .38 * w)} ${f(E.x)} ${f(E.y)}`);
    } else {
      path.setAttribute('d', `M${f(W + 6)} ${f(E.y + 46)}C${f(W - 28)} ${f(E.y + 6)} ${f(E.x + 26)} ${f(E.y)} ${f(E.x)} ${f(E.y)}`);
    }
    path.style.strokeDasharray = come < 1 ? '1 1' : '';
    path.style.strokeDashoffset = come < 1 ? 1 - come : '';
    path.style.visibility = come > 0 && !work().done ? '' : 'hidden';
  }

  // ── The sun being wound ──
  let stop = null; // ends the motion that is going on
  const colours = () => ART.LOOKS[LOOK.get()];
  function frame() { counter(); knitting(colours()); strand(work().end); }
  function finish() {
    if (!stop) return;
    stop();
    stop = null;
    wound = log.length;
    come = 1;
    $('.count-legend').setAttribute('aria-live', 'polite');
    frame();
  }
  // The first time you open the page: the strand runs out of the logo, and the sun is wound row by row.
  function opening() {
    const rows = log.length, all = 2100;
    $('.count-legend').setAttribute('aria-live', 'off'); // no reading out of every number on the way
    stop = run(all, (p) => {
      come = even(part(p * all / 750));
      wound = rows * even(part((p * all - 600) / (all - 600)));
      frame();
    }, finish);
  }
  function knitRow() {
    finish();
    if (log.length >= TARGET) { // unravel it, and cast on again
      const clear = () => { stop = null; log = ''; wound = 0; draw(); };
      SOUND.unravel(.7);
      if (calm()) return clear();
      stop = run(700, (p) => { wound = TARGET * (1 - even(p)); frame(); }, clear);
      return;
    }
    const t = colours(), before = log.length, was = work().end;
    log += LOOK.get() === 'night' ? 'n' : 'd';
    wound = log.length;
    counter();
    sun(t);
    const { end, done } = work();
    if (done) SOUND.finish(); else SOUND.row();
    if (calm()) { knitting(t); strand(end); return; }
    knitting(t, before);
    strand(was);
    stop = run(350, (p) => strand({ x: mix(was.x, end.x, soft(p)), y: mix(was.y, end.y, soft(p)) }), () => { stop = null; });
    $('#countNum').animate([{ transform: 'scale(1)' }, { transform: 'scale(1.08)' }, { transform: 'scale(1)' }], { duration: 220, easing: 'ease-out' });
    ART.toss($(done ? '#sun' : '#knitRow').getBoundingClientRect(), done, LOOK.get());
  }

  // ── Day and night, side by side: the same yarn sun in each look, wound when you get to it ──
  const PAIR = [['pairDay', 'day', 'd'], ['pairNight', 'night', 'n']];
  let paired = 1; // how far they are wound, 0..1
  function pair() {
    PAIR.forEach(([id, look, yarn], i) => {
      const el = document.getElementById(id), W = el.clientWidth, H = el.clientHeight, t = ART.LOOKS[look];
      if (!W || !H) return;
      const ground = H - 22, r = Math.min(62, (H - 70) / 2), cx = W / 2, cy = (ground - 14) / 2 + 2, lines = Math.max(12, Math.floor(2 * r / 4.6));
      const all = Math.round(lines * .64);
      let d = ART.disc(cx, cy, r, lines);
      if (d.end(all).dir < 0) d = ART.disc(cx, cy, r, lines, true);
      el.innerHTML = ART.svg(W, H, ART.sky(t, look, W, H, ground, 8, [[40, 30, 3], [330, 36, 3], [70, 104, 3], [318, 112, 3]]) + d.empty(t) + '<g class="knitting"></g>');
      el.knit = () => {
        const p = even(part(paired * 1.2 - i * .2)), now = all * p, e = p < 1 ? edge(d, cx, cy, r, now) : d.end(all); // day first, then night
        $('.knitting', el).innerHTML = ART.yarn(d.wind(0, now, () => yarn), Math.min(3, d.width))
          + ART.line(`M${f(e.x)} ${f(e.y)}C${f(e.x + 22)} ${f(e.y)} ${f(W - 30)} ${f(e.y + 4)} ${f(W + 6)} ${f(e.y + 34)}`, t.strand, Math.min(3, d.width))
          + ART.needle(cx - r - 16, cx + r + 20, d.top(now) - 1, 4, t.needle);
      };
      el.knit();
    });
  }

  // ── The phones: real screens of the app, in the look and language of the page ──
  let screen = 'home';
  const SCREENS = ['home', 'calc', 'rows', 'shops', 'wiki', 'ref', 'explain'];
  const NAMES = {
    home: ['主頁', 'Home'], calc: ['用線計算', 'the yarn calculator'], rows: ['行數記錄', 'the row counter'], shops: ['香港線材舖', 'the yarn shops'],
    wiki: ['線材 Wiki', 'the yarn wiki'], ref: ['符號與針號', 'symbols and sizes'], explain: ['解讀編織說明', 'the pattern explainer'], play: ['編織遊戲', 'the knitting game'],
  };
  function phones() {
    const look = LOOK.get();
    const set = (img, name) => { const src = `/assets/site/${name}-${look}-${lang}.jpg`; if (img.getAttribute('src') !== src) img.setAttribute('src', src); };
    $$('img[data-shot]').forEach((img) => {
      const name = img.dataset.shot, i = SCREENS.indexOf(name), on = name === screen || i < 0;
      set(img, name);
      if (i >= 0) img.style.transform = `translateX(${(i - SCREENS.indexOf(screen)) * 100}%)`;
      img.alt = on ? tr(`Knitflix ${NAMES[name][0]}的畫面`, `Knitflix screen: ${NAMES[name][1]}`) : '';
    });
    set($('#bars'), screen); // the header and the tab bar stay where they are; only what is between them slides
    $$('.tool').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.screen === screen)));
  }
  function show(name, fromList) {
    screen = name;
    phones();
    // on a narrow screen the phone sits above the list: bring it back into view
    const el = $('#phoneCol');
    if (fromList && el) {
      const r = el.getBoundingClientRect();
      if (r.bottom < 120 || r.top > innerHeight - 80) el.scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'center' });
    }
  }

  // The yarn in the little pictures of the tools is drawn on when the list comes up, and again under the pointer.
  function toolYarn(tool, wait = 0) {
    $$('.yarn', tool).forEach((path) => path.animate([{ strokeDashoffset: 1 }, { strokeDashoffset: 0 }], { duration: 650, delay: wait, fill: 'backwards', easing: 'cubic-bezier(.25, 1, .5, 1)' }));
  }

  // ── Everything that depends on the look, the language or the size ──
  function draw() {
    const look = LOOK.get(), t = ART.LOOKS[look];
    $('#logo').innerHTML = ART.logo(t);
    const lb = $('#lookBtn');
    lb.innerHTML = ART.icon(ART.ICONS[look === 'night' ? 'moon' : 'sun'], 22);
    lb.setAttribute('aria-label', look === 'night' ? tr('切換至日織', 'Switch to day') : tr('切換至夜織', 'Switch to night'));
    $$('.look-btn').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.look === look)));
    const sb = $('#soundBtn'), off = SOUND.muted();
    sb.innerHTML = ART.icon(ART.ICONS[off ? 'mute' : 'sound'], 22);
    sb.setAttribute('aria-label', off ? tr('開啟聲音', 'Turn sound on') : tr('關閉聲音', 'Turn sound off'));
    counter();
    sun(t);
    knitting(t);
    sky(t, look);
    strand(work().end);
    pair();
    phones();
  }
  function setLook(look) {
    if (look === LOOK.get()) return;
    const change = () => { finish(); LOOK.set(look); draw(); };
    if (document.startViewTransition && !calm()) document.startViewTransition(change); else change();
  }

  $('#lookBtn').addEventListener('click', () => setLook(LOOK.get() === 'night' ? 'day' : 'night'));
  $('#soundBtn').addEventListener('click', () => { SOUND.mute(!SOUND.muted()); draw(); });
  $('#langBtn').addEventListener('click', () => {
    lang = lang === 'en' ? 'zh' : 'en';
    keepLang(); words(); draw();
  });
  $('#knitRow').addEventListener('click', knitRow);
  $$('.look-btn').forEach((b) => b.addEventListener('click', () => setLook(b.dataset.look)));
  $$('.tool').forEach((b) => b.addEventListener('click', () => show(b.dataset.screen, true)));
  $$('#phoneTabs button').forEach((b) => b.addEventListener('click', () => show(b.dataset.screen)));

  // Pictures are drawn to size: again when the window changes, and when the font arrives and the lines break elsewhere.
  let waiting = 0;
  const resized = new ResizeObserver(() => { cancelAnimationFrame(waiting); waiting = requestAnimationFrame(draw); });
  resized.observe($('#hero'));
  resized.observe($('#pairDay'));
  setInterval(() => { if (LOOK.tick()) draw(); }, 60000); // dusk and dawn arrive while the page is open
  // The look, the language or the sound may have been changed in the toolkit or the game: in another window, or before you came back.
  function catchUp() {
    try { lang = localStorage.getItem('knitflix_lang') || lang; } catch (e) {}
    LOOK.tick(); words(); draw();
  }
  addEventListener('pageshow', (e) => { if (e.persisted) catchUp(); });
  addEventListener('storage', (e) => { if (/_(look|lang|muted)$/.test(e.key)) catchUp(); });

  // The opening is for people who come from elsewhere; back from the toolkit or the game, the sun is there already.
  const entry = (performance.getEntriesByType('navigation')[0] || {}).type;
  const fromInside = document.referrer.startsWith(location.origin + '/');
  const moves = !calm() && 'IntersectionObserver' in window;
  const opens = moves && (entry === 'reload' || (entry !== 'back_forward' && !fromInside));
  if (opens) { wound = 0; come = 0; }
  if (moves) paired = 0;

  words();
  draw();

  if (opens) whenSeen($('#sun'), .3, opening);
  if (moves) {
    const list = $('#tools');
    $$('.yarn', list).forEach((path) => { path.setAttribute('pathLength', 1); path.style.strokeDasharray = '1'; });
    list.classList.add('unknitted');
    whenSeen($('li:nth-child(2)', list), .5, () => {
      list.classList.remove('unknitted');
      $$('.tool').forEach((tool, i) => toolYarn(tool, i * 80));
    });
    $$('.tool').forEach((tool) => tool.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') toolYarn(tool); }));
    whenSeen($('.pair'), .45, () => run(1500, (p) => { paired = p; PAIR.forEach(([id]) => document.getElementById(id).knit?.()); }));
  }
})();
