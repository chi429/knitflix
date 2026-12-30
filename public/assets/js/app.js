// Knitflix app shell: navigation, language, day/night look, loading the shop list.
// Each tool lives in features/.

// Use `var` so feature scripts can access these globals.
var lang = 'zh', areaFilter = 'all';

// panels: home=0,calc=1,count=2,shops=3,wiki=4,ref=5
// tabs:   0=home,1=calc,2=count,3=shops,4=wiki,4.5=ref
const PANEL_IDS = ['p-home','p-calc','p-count','p-shops','p-wiki','p-ref'];
// URL hashes, one per panel: /app/#rows opens the row counter, back button works
const PANEL_HASH = ['home','calc','rows','shops','wiki','ref'];
const TAB_TO_PANEL = {0:0, 1:1, 2:2, 3:3, 4:4, 4.5:5};
let currentPanel = 0;

function goTo(tabIdx) {
  const panelIdx = tabIdx === 4.5 ? 5 : tabIdx === 4 ? 4 : Math.round(tabIdx);
  if (window._goToPanel) window._goToPanel(panelIdx);
}

(function initSwipe() {
  const container = document.getElementById('swipeContainer');
  const track = document.getElementById('panelsTrack');
  if (!container || !track) return;
  let startX = 0, startY = 0, isDragging = false, isHoriz = null;
  let dragDelta = 0;
  const PANELS = PANEL_IDS.length;

  container.addEventListener('touchstart', e => {
    startX = e.touches[0].clientX;
    startY = e.touches[0].clientY;
    isDragging = true; isHoriz = null; dragDelta = 0;
    track.style.transition = 'none';
  }, {passive:true});

  container.addEventListener('touchmove', e => {
    if (!isDragging) return;
    const dx = e.touches[0].clientX - startX;
    const dy = e.touches[0].clientY - startY;
    if (isHoriz === null) {
      if (Math.abs(dx) < 6 && Math.abs(dy) < 6) return;
      isHoriz = Math.abs(dx) > Math.abs(dy);
    }
    if (!isHoriz) return;
    e.preventDefault();
    dragDelta = dx;
    const baseX = currentPanel * 100;
    // Follow the finger for 30% of the width, then resist (continuously, so no jump).
    const free = container.offsetWidth * 0.3;
    const over = Math.max(0, Math.abs(dragDelta) - free);
    const shift = Math.sign(dragDelta) * (Math.abs(dragDelta) - over * 0.7);
    track.style.transform = `translateX(calc(-${baseX}% + ${shift}px))`;
  }, {passive:false});

  function endDrag() {
    if (!isDragging || !isHoriz) { isDragging = false; return; }
    isDragging = false;
    track.style.transition = '';
    const threshold = container.offsetWidth * 0.25;
    if (dragDelta < -threshold && currentPanel < PANELS - 1) {
      goToPanel(currentPanel + 1);
    } else if (dragDelta > threshold && currentPanel > 0) {
      goToPanel(currentPanel - 1);
    } else {
      track.style.transform = `translateX(-${currentPanel * 100}%)`;
    }
  }
  container.addEventListener('touchend', endDrag);
  container.addEventListener('touchcancel', () => { dragDelta = 0; endDrag(); });

  // Panels off screen can't be focused; otherwise Tab scrolls half a panel into view.
  function setActivePanel(idx) {
    const hadFocus = track.contains(document.activeElement);
    PANEL_IDS.forEach((id, i) => { document.getElementById(id).inert = i !== idx; });
    const panel = document.getElementById(PANEL_IDS[idx]);
    if (hadFocus && !panel.contains(document.activeElement)) {
      panel.tabIndex = -1;
      panel.focus({ preventScroll: true });
    }
  }

  function goToPanel(idx, opts) {
    if (idx < 0 || idx >= PANELS) return;
    const instant = opts && opts.instant;
    currentPanel = idx;
    container.scrollLeft = 0; // for browsers without overflow:clip
    if (instant) track.style.transition = 'none';
    track.style.transform = `translateX(-${idx * 100}%)`;
    if (instant) { void track.offsetWidth; track.style.transition = ''; }
    const hash = '#' + PANEL_HASH[idx];
    if (location.hash !== hash) {
      if (opts && opts.replace) history.replaceState(null, '', hash); else location.hash = hash;
    }
    const tMap = [0,1,2,3,4,4.5];
    document.querySelectorAll('.tab-item').forEach((b,i) => {
      const isActive = TAB_TO_PANEL[tMap[i]] === idx;
      b.classList.toggle('active', isActive);
      if (isActive) b.setAttribute('aria-current', 'page'); else b.removeAttribute('aria-current');
    });
    setActivePanel(idx);
    const panel = document.getElementById(PANEL_IDS[idx]);
    if (panel) panel.scrollTop = 0;
    document.body.dataset.tab = PANEL_HASH[idx];
  }
  window._goToPanel = goToPanel;

  // hash -> panel: on load (no slide) and on back/forward
  function panelFromHash() {
    const i = PANEL_HASH.indexOf(location.hash.replace('#', ''));
    return i < 0 ? 0 : i;
  }
  window.addEventListener('hashchange', () => { const i = panelFromHash(); if (i !== currentPanel) goToPanel(i); });
  const start = panelFromHash();
  goToPanel(start, { instant: true, replace: true });

  // The logo leads to the front page. On the phone's home screen this is an app of its own: there it leads to the home tab.
  if (matchMedia('(display-mode: standalone)').matches || navigator.standalone) {
    const logo = document.getElementById('logoLink');
    logo.setAttribute('href', '#home');
    logo.removeAttribute('data-back');
  }
})();

function toggleLang() {
  setLang(lang==='zh'?'en':'zh');
  try { localStorage.setItem('knitflix_lang', lang); } catch(e) {}
}

// Text in the current language.
function tr(zh, en) { return lang === 'zh' ? zh : en; }

function setLang(next) {
  lang = next==='en'?'en':'zh';
  document.documentElement.lang = lang==='zh'?'zh-HK':'en';
  const btn = document.getElementById('langBtn');
  btn.textContent = tr('EN', '中');
  btn.setAttribute('aria-label', tr('Switch to English', '轉做中文'));
  document.querySelectorAll('[data-zh]').forEach(el => { el.textContent = tr(el.dataset.zh, el.dataset.en); });
  document.querySelectorAll('[data-ph-zh]').forEach(el => { el.placeholder = tr(el.dataset.phZh, el.dataset.phEn); });
  document.querySelectorAll('[data-label-zh]').forEach(el => { el.setAttribute('aria-label', tr(el.dataset.labelZh, el.dataset.labelEn)); });
  labelLookBtn();
  drawSoundBtn();
  renderShops();
  renderOsmShops();
  renderWiki();
  renderReference();
  renderPatternLang();
  renderCalc();
  renderRows();
}

// ── Sound ─────────────────────────────────────────────────
function drawSoundBtn() {
  const btn = document.getElementById('soundBtn'), off = SOUND.muted();
  btn.innerHTML = ART.icon(ART.ICONS[off ? 'mute' : 'sound'], 22);
  btn.setAttribute('aria-label', off ? tr('開啟聲音', 'Turn sound on') : tr('關閉聲音', 'Turn sound off'));
}
function toggleSound() {
  SOUND.mute(!SOUND.muted());
  drawSoundBtn();
}

// ── Day / night look ──────────────────────────────────────
function labelLookBtn() {
  document.getElementById('lookBtn').setAttribute('aria-label',
    LOOK.get() === 'day' ? tr('轉做夜織', 'Switch to night') : tr('轉做日織', 'Switch to day'));
}
function redrawLook() {
  labelLookBtn();
  drawScenes();
  renderRows();
}
function toggleLook() {
  const change = () => { LOOK.set(LOOK.get() === 'day' ? 'night' : 'day'); redrawLook(); };
  if (document.startViewTransition && !matchMedia('(prefers-reduced-motion: reduce)').matches) document.startViewTransition(change);
  else change();
}
function followClock() { if (LOOK.tick()) redrawLook(); }
setInterval(followClock, 60000);
document.addEventListener('visibilitychange', () => { if (!document.hidden) followClock(); });
// The look, the language or the sound may have been changed on another page of the site: in another window, or before you came back.
function catchUp() {
  followClock();
  let saved = lang;
  try { saved = localStorage.getItem('knitflix_lang') || lang; } catch (err) {}
  if (saved !== lang) setLang(saved); else drawSoundBtn();
}
window.addEventListener('pageshow', e => { if (e.persisted) catchUp(); });
window.addEventListener('storage', e => { if (/_(look|lang|muted)$/.test(e.key)) catchUp(); });

// Marks one button of a group as the chosen one.
function choose(btn) {
  btn.parentElement.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b === btn ? 'true' : 'false'));
}

/** Google Apps Script / Sheet may return a bare array or { shops, data, rows, ... }. */
function normalizeShopsPayload(raw) {
  let rows = [];
  if (Array.isArray(raw)) rows = raw;
  else if (raw && typeof raw === 'object') {
    const keys = ['shops', 'data', 'rows', 'result', 'items', 'records'];
    rows = keys.map(k => raw[k]).find(Array.isArray) || (Array.isArray(raw.data?.rows) ? raw.data.rows : []);
  }
  // Skip unfinished rows (e.g. a test row in the Sheet with only a name).
  return rows.filter(s => s && s.nameZh && s.nameEn && s.area);
}

document.addEventListener('DOMContentLoaded', function() {
  // 1) Fast path: render immediately from cached shops (if available).
  // Never replace embedded shops with an empty [] (bad cache wipes the list).
  try {
    const cached = localStorage.getItem('knitflix_shops_cache');
    if (cached) {
      const parsed = JSON.parse(cached);
      const arr = normalizeShopsPayload(parsed);
      if (arr.length > 0) window.SHOPS = arr;
    }
  } catch (e) {}

  // Show where shops came from (cache vs live).
  try {
    const t = localStorage.getItem('knitflix_shops_cache_ts');
    if (t) window.__SHOPS_CACHE_TS = parseInt(t, 10);
  } catch (e) {}
  window.__SHOPS_SOURCE = window.SHOPS?.length ? (window.__SHOPS_CACHE_TS ? 'cache' : 'unknown') : 'none';

  // Draws every tool in the saved language (Chinese by default).
  let savedLang = null;
  try { savedLang = localStorage.getItem('knitflix_lang'); } catch (e) {}
  window.__SHOPS_LOADING = true;
  setLang(savedLang || 'zh');
  drawScenes();
  // Pictures are drawn to size: redraw when the screen turns or the browser bars come and go.
  let redraw = 0;
  new ResizeObserver(() => { cancelAnimationFrame(redraw); redraw = requestAnimationFrame(drawScenes); })
    .observe(document.getElementById('swipeContainer'));

  // 2) Slow path: refresh shops from the Sheet. On a first visit there is no cache,
  // so show the bundled list while the Sheet (a few seconds) is on its way.
  (async function loadShops() {
    async function fetchShops(url, timeoutMs) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), timeoutMs);
      try {
        const res = await fetch(url, { cache: 'no-store', signal: controller.signal });
        return res.ok ? normalizeShopsPayload(await res.json()) : [];
      } catch (e) {
        return []; // offline, timed out or not JSON: keep whatever we have
      } finally {
        clearTimeout(timer);
      }
    }
    function show(rows, source) {
      window.SHOPS = rows;
      window.__SHOPS_SOURCE = source;
      if (typeof renderShops === 'function') renderShops();
    }

    const endpoint = String(window.SHOPS_ENDPOINT || '').trim();
    const remote = endpoint ? fetchShops(endpoint, 12000) : Promise.resolve([]);

    if (!window.SHOPS?.length) {
      const localRows = await fetchShops('/assets/data/shops.json', 2500);
      if (localRows.length) show(localRows, 'local');
    }

    const remoteRows = await remote;
    window.__SHOPS_LOADING = false;
    if (remoteRows.length) {
      window.__SHOPS_CACHE_TS = Date.now();
      try {
        localStorage.setItem('knitflix_shops_cache', JSON.stringify(remoteRows));
        localStorage.setItem('knitflix_shops_cache_ts', String(window.__SHOPS_CACHE_TS));
      } catch (e) {}
      show(remoteRows, 'google');
    } else if (typeof renderShops === 'function') {
      renderShops();
    }
  })();
});
