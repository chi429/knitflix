// Knitflix prototype logic extracted from knitflix.html

// Use `var` so feature scripts can access these globals.
var lang = 'zh', rowCount = 0, areaFilter = 'all';
const refPanels = ['sym-crochet','sym-knit','uk-us','hook-sz','knit-sz','pat-ai'];

// panels: home=0,calc=1,count=2,shops=3,wiki=4,ref=5
// tabs:   0=home,1=calc,2=count,3=shops,4=wiki,4.5=ref
const PANEL_IDS = ['p-home','p-calc','p-count','p-shops','p-wiki','p-ref'];
// URL hashes, one per panel: /app/#rows opens the row counter, back button works
const PANEL_HASH = ['home','calc','rows','shops','wiki','ref'];
const TAB_TO_PANEL = {0:0, 1:1, 2:2, 3:3, 4:4, 4.5:5};
let currentPanel = 0;
let undoTimer = null, prevRowCount = 0;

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
    if (idx === 0) updateHeroBadge();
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
})();

function toggleLang() {
  setLang(lang==='zh'?'en':'zh');
  try { localStorage.setItem('knitflix_lang', lang); } catch(e) {}
}

function setLang(next) {
  lang = next==='en'?'en':'zh';
  document.documentElement.lang = lang==='zh'?'zh-HK':'en';
  document.getElementById('langBtn').textContent = lang==='zh'?'EN':'中';
  document.querySelectorAll('[data-zh]').forEach(el => {
    if (el.tagName !== 'INPUT') el.textContent = lang==='zh'?el.dataset.zh:el.dataset.en;
  });
  if (typeof renderShops === 'function') renderShops();
  if (typeof renderOsmShops === 'function') renderOsmShops();
  if (typeof renderWiki === 'function') renderWiki();
  if (typeof renderReference === 'function') renderReference(true);
  if (typeof renderPatternLang === 'function') renderPatternLang();
  renderYarnResult();
  renderRemainResult();
  updateProg();
}

function toggleSwatchTip() {
  const tip = document.getElementById('swatchTip');
  tip?.classList.toggle('show');
}

function showErr(id) {
  const input = document.getElementById(id);
  const err = document.getElementById('err-'+id);
  input?.classList.add('err');
  input?.setAttribute('aria-invalid', 'true');
  err?.classList.add('show');
}
function clearErr(elOrId) {
  const id = typeof elOrId === 'string' ? elOrId : elOrId?.id;
  if (!id) return;
  const input = document.getElementById(id);
  const err = document.getElementById('err-'+id);
  input?.classList.remove('err');
  input?.removeAttribute('aria-invalid');
  err?.classList.remove('show');
}

function setCalcMode(m, btn) {
  document.querySelectorAll('#calcChips .chip').forEach(c=>c.classList.remove('on'));
  btn.classList.add('on');
  document.getElementById('m-predict').style.display = m==='predict'?'block':'none';
  document.getElementById('m-remain').style.display = m==='remain'?'block':'none';
}

// Last results, kept so the language toggle can redraw them.
let yarnResult = null, remainResult = null;

function calcYarn() {
  const sSt=+document.getElementById('sSt').value;
  const sRw=+document.getElementById('sRw').value;
  const sG=+document.getElementById('sGm').value;
  const pW=+document.getElementById('pW').value;
  const pH=+document.getElementById('pH').value;
  const bG=+document.getElementById('bG').value;
  let valid = true;
  ['sSt','sRw','sGm','pW','pH'].forEach(id => clearErr(id));
  if (!sSt || sSt <= 0) { showErr('sSt'); valid=false; }
  if (!sRw || sRw <= 0) { showErr('sRw'); valid=false; }
  if (!sG || sG <= 0) { showErr('sGm'); valid=false; }
  if (!pW || pW <= 0) { showErr('pW'); valid=false; }
  if (!pH || pH <= 0) { showErr('pH'); valid=false; }
  if (!valid) return;
  // Swatch is 10×10cm: weight scales with area, stitches with width, rows with length.
  yarnResult = {
    g: Math.ceil(pW*pH/100*sG*1.1),
    bG: bG > 0 ? bG : 0,
    stitches: Math.round(pW/10*sSt),
    rows: Math.round(pH/10*sRw),
  };
  renderYarnResult();
  document.getElementById('r-yarn').classList.add('show');
}

function renderYarnResult() {
  if (!yarnResult) return;
  const { g, bG, stitches, rows } = yarnResult;
  document.getElementById('r-yarn-g').textContent=g+'g';
  document.getElementById('r-yarn-n').textContent=bG?
    (lang==='zh'?`約 ${Math.ceil(g/bG)} 球（每球 ${bG}g）· 含10%預留`:`~${Math.ceil(g/bG)} ball(s) (${bG}g each) · 10% buffer included`):
    (lang==='zh'?'已含10%預留份量':'Includes 10% buffer');
  document.getElementById('r-yarn-s').textContent=lang==='zh'?
    `起針約 ${stitches} 針 · 織約 ${rows} 行`:`Cast on ~${stitches} sts · work ~${rows} rows`;
}

function calcRemain() {
  const done=+document.getElementById('dR').value;
  const total=+document.getElementById('tR').value;
  const used=+document.getElementById('uG').value;
  let valid = true;
  ['dR','tR','uG'].forEach(id => clearErr(id));
  if (!done || done <= 0) { showErr('dR'); valid=false; }
  if (!total || total <= 0) { showErr('tR'); valid=false; }
  if (!used || used <= 0) { showErr('uG'); valid=false; }
  if (valid && done >= total) { showErr('dR'); valid=false; }
  if (!valid) return;
  remainResult = { rem: Math.ceil(used/done*(total-done)), used, done, total };
  renderRemainResult();
  document.getElementById('r-rem').classList.add('show');
}

function renderRemainResult() {
  if (!remainResult) return;
  const { rem, used, done, total } = remainResult;
  document.getElementById('r-rem-g').textContent=rem+'g';
  document.getElementById('r-rem-n').textContent=lang==='zh'?`總用量約 ${Math.ceil(used+rem)}g · 完成度 ${Math.round(done/total*100)}%`:`Total ~${Math.ceil(used+rem)}g · ${Math.round(done/total*100)}% done`;
}

// 浮誇 pixel fireworks — multi-wave burst + shockwave ring + screen flash
function spawnPixelFireworks(originEl, direction) {
  const addColors   = ['#ff99cc','#cc99ff','#99ffff','#ffffcc','#ffb7ff','#99ccff','#ff66aa','#ffffff','#ffcc00'];
  const minusColors = ['#cc99ff','#99ccff','#b2e0ff','#ddeaf5','#e8d5f5','#ffffff','#aaddff'];
  const colors = direction === 1 ? addColors : minusColors;

  const rect = originEl.getBoundingClientRect();
  const cx = rect.left + rect.width  / 2;
  const cy = rect.top  + rect.height / 2;

  // ── 1. Screen flash ──────────────────────────────────────────────
  const flash = document.createElement('div');
  flash.className = 'pixel-flash';
  flash.style.background = direction === 1
    ? 'radial-gradient(circle at ' + cx + 'px ' + cy + 'px, #ffb7ff 0%, #cc99ff 40%, transparent 70%)'
    : 'radial-gradient(circle at ' + cx + 'px ' + cy + 'px, #b2e0ff 0%, #cc99ff 50%, transparent 70%)';
  flash.style.animation = 'flashPop 220ms ease-out forwards';
  document.body.appendChild(flash);
  setTimeout(() => flash.remove(), 280);

  // ── 2. Shockwave rings (2 rings, staggered) ──────────────────────
  const ringSize = direction === 1 ? 160 : 110;
  [0, 80].forEach((delay, ri) => {
    const ring = document.createElement('div');
    ring.className = 'pixel-ring';
    const ringColors = direction === 1
      ? ['#ff99cc','#cc99ff','#99ffff']
      : ['#cc99ff','#99ccff','#b2e0ff'];
    ring.style.setProperty('--ring-color', ringColors[ri % ringColors.length]);
    const rs = ringSize * (ri === 0 ? 1 : 0.65);
    ring.style.width  = rs + 'px';
    ring.style.height = rs + 'px';
    ring.style.left   = cx + 'px';
    ring.style.top    = cy + 'px';
    ring.style.borderWidth = (ri === 0 ? 4 : 3) + 'px';
    ring.style.borderStyle = 'solid';
    const dur = direction === 1 ? 420 : 320;
    ring.style.animation = `ringExpand ${dur}ms ${delay}ms cubic-bezier(0.16,1,0.3,1) forwards`;
    document.body.appendChild(ring);
    setTimeout(() => ring.remove(), dur + delay + 50);
  });

  // ── 3. Spark waves (2 waves for +, 1 for −) ─────────────────────
  const waves = direction === 1 ? 2 : 1;
  const countPerWave = direction === 1 ? 24 : 14;
  const maxDist = direction === 1 ? 150 : 90;
  // Pixel sizes: mix of 1×1, 2×2, 4×4, 6×6, 8×8, 10×10 blocks
  const sizes = direction === 1 ? [4,4,6,6,8,8,10,12] : [4,4,6,6,8];

  for (let w = 0; w < waves; w++) {
    const waveDelay = w * 90;
    const waveCount = w === 0 ? countPerWave : Math.floor(countPerWave * 0.6);
    const waveDist  = w === 0 ? maxDist : maxDist * 0.65;

    for (let i = 0; i < waveCount; i++) {
      const spark = document.createElement('div');
      spark.className = 'pixel-spark';

      const sz = sizes[Math.floor(Math.random() * sizes.length)];
      // Some sparks are tall rectangles (like pixel streaks)
      const isStreak = direction === 1 && Math.random() < 0.25;
      spark.style.width  = sz + 'px';
      spark.style.height = isStreak ? sz * 2 + 'px' : sz + 'px';

      const baseAngle = (i / waveCount) * 360;
      const angle = (baseAngle + (Math.random() - 0.5) * (360 / waveCount) * 1.4) * (Math.PI / 180);
      const dist  = waveDist * (0.5 + Math.random() * 0.5);
      const dx = Math.cos(angle) * dist;
      const dy = Math.sin(angle) * dist;
      const rot = (Math.random() - 0.5) * 720;

      spark.style.setProperty('--dx', dx + 'px');
      spark.style.setProperty('--dy', dy + 'px');
      spark.style.setProperty('--rot', rot + 'deg');
      spark.style.setProperty('--s0', (0.8 + Math.random() * 0.6).toFixed(2));
      spark.style.left = (cx - sz / 2) + 'px';
      spark.style.top  = (cy - sz / 2) + 'px';
      spark.style.background = colors[Math.floor(Math.random() * colors.length)];
      spark.style.border = '1px solid rgba(51,34,68,0.4)';
      // Bright glow on larger sparks
      if (sz >= 8 && direction === 1) {
        spark.style.boxShadow = '0 0 4px 2px ' + colors[Math.floor(Math.random() * colors.length)];
      }

      const dur   = direction === 1 ? 550 + Math.random() * 300 : 380 + Math.random() * 180;
      const delay = waveDelay + Math.random() * 80;
      const anim  = direction === 1 ? 'sparkFly' : 'sparkFlyMinus';
      spark.style.animation = `${anim} ${dur}ms ${delay}ms cubic-bezier(0.16,1,0.3,1) forwards`;

      document.body.appendChild(spark);
      setTimeout(() => spark.remove(), dur + delay + 60);
    }
  }
}

function animateCounter(direction, originEl) {
  const el = document.getElementById('rowNum');
  if (!el) return;
  el.classList.remove('pop','minus');
  void el.offsetWidth;
  el.classList.add(direction === 1 ? 'pop' : 'minus');
  if (navigator.vibrate) navigator.vibrate(direction === 1 ? 30 : 15);
  if (originEl) spawnPixelFireworks(originEl, direction);
}

function changeRow(d, btn) {
  rowCount = Math.max(0, rowCount + d);
  document.getElementById('rowNum').textContent = rowCount;
  animateCounter(d, btn || null);
  try { localStorage.setItem('knitflix_rows', rowCount); } catch(e) {}
  updateProg(); updateHeroBadge();
}

function resetRow() {
  if (rowCount === 0) return;
  prevRowCount = rowCount;
  rowCount = 0;
  document.getElementById('rowNum').textContent = 0;
  animateCounter(-1);
  try { localStorage.setItem('knitflix_rows', 0); } catch(e) {}
  updateProg(); updateHeroBadge();
  showUndoToast();
}

function undoReset() {
  rowCount = prevRowCount;
  document.getElementById('rowNum').textContent = rowCount;
  animateCounter(1);
  try { localStorage.setItem('knitflix_rows', rowCount); } catch(e) {}
  updateProg(); updateHeroBadge();
  hideUndoToast();
}

function getTargetRows() {
  const el = document.getElementById('tgtRow');
  if (!el) return 0;
  // If user hasn't typed anything, use placeholder as the implicit target (e.g. 100).
  const raw = (el.value ?? '').trim();
  const val = raw ? Number(raw) : Number(el.placeholder || 0);
  return Number.isFinite(val) ? val : 0;
}

function showUndoToast() {
  const toast = document.getElementById('toast');
  const msg = document.getElementById('toastMsg');
  const btn = document.getElementById('toastUndo');
  if (!toast || !msg || !btn) return;
  msg.textContent = lang==='zh'?`已重設（原：${prevRowCount} 行）`:`Reset (was ${prevRowCount} rows)`;
  btn.textContent = lang==='zh'?'復原':'Undo';
  toast.classList.add('show');
  if (undoTimer) clearTimeout(undoTimer);
  undoTimer = setTimeout(hideUndoToast, 5000);
}

function hideUndoToast() {
  document.getElementById('toast')?.classList.remove('show');
  if (undoTimer) { clearTimeout(undoTimer); undoTimer = null; }
}

function updateProg() {
  const t = getTargetRows();
  const fill = document.getElementById('progFill');
  const txt  = document.getElementById('progTxt');
  const lbl  = document.getElementById('progRowLabel');
  const track = fill?.parentElement;
  if (t > 0) {
    const p = Math.min(100, Math.round(rowCount / t * 100));
    fill.style.width = p + '%';
    txt.textContent  = p + '%';
    lbl.textContent  = lang === 'zh' ? `${rowCount} / ${t} 行` : `${rowCount} / ${t} rows`;
    const done = rowCount >= t;
    track?.classList.toggle('prog-done', done);
    txt.classList.toggle('prog-pct-done', done);
    // Only persist when user explicitly set a value (not just placeholder).
    const tgtEl = document.getElementById('tgtRow');
    try {
      if ((tgtEl?.value ?? '').trim()) localStorage.setItem('knitflix_target', t);
      else localStorage.removeItem('knitflix_target');
    } catch(e) {}
  } else {
    fill.style.width = '0%';
    txt.textContent  = '0%';
    lbl.textContent  = '—';
    track?.classList.remove('prog-done');
    txt.classList.remove('prog-pct-done');
  }
  updateHeroBadge();
}

function updateHeroBadge() {
  const t = getTargetRows();
  const w = lang==='zh' ? '行' : 'rows';
  document.getElementById('heroRowVal').innerHTML = `${rowCount} <span style="font-size:16px;font-weight:300">${w}</span>`;
  const pct = t > 0 ? Math.min(100, Math.round(rowCount / t * 100)) : 0;
  document.getElementById('heroProgFill').style.width = pct + '%';
  document.getElementById('heroProgPct').textContent = pct + '%';
}

function setRef(id, btn) {
  refPanels.forEach(r => document.getElementById(r).style.display = 'none');
  document.querySelectorAll('#refToggle .pill-btn').forEach(b => b.classList.remove('active'));
  document.getElementById(id).style.display = 'block';
  btn.classList.add('active');
}

// Data + renderers (shops + wiki) still live in knitflix.html for now.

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
  // Render icons as soon as lucide is ready (don't block on shops fetch).
  // Note: Lucide removed in favor of pixelarticons.
  if (typeof lucide !== 'undefined') {
    lucide.createIcons();
  }

  try {
    const saved = parseInt(localStorage.getItem('knitflix_rows') || '0');
    const savedT = parseInt(localStorage.getItem('knitflix_target') || '0');
    if (saved > 0) { rowCount = saved; document.getElementById('rowNum').textContent = saved; }
    if (savedT > 0) { document.getElementById('tgtRow').value = savedT; }
  } catch(e) {}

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

document.addEventListener('keydown', (e) => {
  const t = e.target;
  if (!t || !(t instanceof HTMLElement)) return;
  if (e.key !== 'Enter' && e.key !== ' ') return;
  if (t.getAttribute('role') === 'button' && t.tabIndex === 0) {
    e.preventDefault();
    t.click();
  }
});

