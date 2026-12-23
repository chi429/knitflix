// Shops feature: our own list (from the Google Sheet) and a live search nearby (OpenStreetMap)

let shopMode = 'curated'; // 'curated' | 'osm'
let openShop = null;      // nameEn of the shop that is unfolded; null: the first one, '' : none
let lastOsmResults = [];
let lastOsmSearch = null; // { mode: 'geo' } or { mode: 'place', place }, for the Retry button
let osmByPlace = false;

window.setShopMode = function setShopMode(mode, btn) {
  shopMode = mode;
  choose(btn);
  document.getElementById('shopsCurated').hidden = mode !== 'curated';
  document.getElementById('shopsOsm').hidden = mode !== 'osm';
  renderShops();
};

window.toggleOsmPlace = function toggleOsmPlace() {
  osmByPlace = !osmByPlace;
  document.getElementById('osmPlaceWrap').hidden = !osmByPlace;
  renderOsmMode();
  if (osmByPlace) document.getElementById('osmPlace').focus();
};

function renderOsmMode() {
  document.getElementById('osmGo').textContent = osmByPlace ? tr('用地區搜尋', 'Search this place') : tr('用我位置搜尋', 'Search near me');
  document.getElementById('osmSwap').textContent = osmByPlace ? tr('用返我嘅位置', 'Use my location instead') : tr('唔用定位：輸入地區', 'No GPS: type a place');
  document.getElementById('osmNote').textContent = (osmByPlace ? '' : tr('會問你攞定位權限，只用嚟搵附近舖頭，唔會儲存。', 'We’ll ask for your location, only to find shops nearby. Nothing is stored. '))
    + tr('資料來自 OpenStreetMap，結果可能因地區而有差異。', 'Data from OpenStreetMap; coverage varies by area.');
}

window.osmSearch = function osmSearch() {
  if (osmByPlace) window.searchOsmByPlace();
  else window.searchOsmShops();
};

function setOsmRetryVisible(on) {
  document.getElementById('osmActions').hidden = !on;
}

window.retryOsmSearch = function retryOsmSearch() {
  if (!lastOsmSearch) return;
  if (lastOsmSearch.mode === 'place') window.searchOsmByPlace(lastOsmSearch.place);
  else window.searchOsmShops();
};

window.setArea = function setArea(btn) {
  areaFilter = btn.dataset.area;
  choose(btn);
  renderShops();
};

function matchesFilter(s) {
  const q = document.getElementById('shopQ').value.trim().toLowerCase();
  const inArea = areaFilter === 'all' || s.area === areaFilter || (areaFilter === 'online' && s.online);
  return inArea && (!q || [s.nameZh, s.nameEn, s.areaZh, s.areaEn].join(' ').toLowerCase().includes(q));
}

const pillLink = (href, text) => `<a class="soft" href="${escapeHtml(href)}"${href.startsWith('tel:') ? '' : ' target="_blank" rel="noopener noreferrer"'}>${escapeHtml(text)}</a>`;
const telLink = (tel) => 'tel:' + String(tel).replace(/[^+\d]/g, '');

window.renderShops = function renderShops() {
  const shops = window.SHOPS || [];
  const list = document.getElementById('shopList');
  const shown = shops.filter(matchesFilter);
  if (openShop === null && shops.length) openShop = shops[0].nameEn;

  list.innerHTML = shown.map(s => {
    const tags = tr(s.tagsZh, s.tagsEn) || [];
    const links = [];
    const web = safeUrl(s.web);
    if (web) links.push(pillLink(web, tr('網店', 'Website')));
    if (s.ig) links.push(pillLink('https://instagram.com/' + encodeURIComponent(s.ig), 'IG'));
    if (s.tel) links.push(pillLink(telLink(s.tel), tr('致電', 'Call')));
    const open = s.nameEn === openShop;
    return `<div class="fold" data-shop="${escapeHtml(s.nameEn)}">
      <button type="button" class="fold-head" aria-expanded="${open}" onclick="toggleShop(this)">
        <span class="fold-main"><span class="fold-name">${escapeHtml(tr(s.nameZh, s.nameEn))}</span><span class="fold-sub">${escapeHtml([tr(s.areaZh, s.areaEn), tr(s.hrsZh, s.hrsEn)].filter(Boolean).join(' · '))}</span></span>
        ${Number(s.rating) ? `<span class="fold-side">★ ${Number(s.rating).toFixed(1)}</span>` : `<span class="fold-side is-none">${tr('未評分', 'Not rated')}</span>`}
      </button>
      <div class="fold-body"${open ? '' : ' hidden'}>
        <p>${escapeHtml(tr(s.descZh, s.descEn))}</p>
        <p class="small">${escapeHtml(s.addr)}${tags.length ? `<br>${escapeHtml(tags.join(' · '))}` : ''}</p>
        ${s.status === 'open' ? '' : `<p class="small is-err">${tr('去之前建議致電確認', 'Call ahead before you visit')}</p>`}
        ${links.length ? `<div class="pills">${links.join('')}</div>` : ''}
      </div>
    </div>`;
  }).join('') || `<p class="empty">${
    shops.length ? tr('找不到舖頭', 'No shops found')
      : window.__SHOPS_LOADING ? tr('載入緊舖頭…', 'Loading shops…')
      : tr('載入唔到舖頭，檢查吓網絡再試', 'Couldn’t load the shops. Check your connection and try again.')
  }</p>`;

  const src = window.__SHOPS_SOURCE, ts = window.__SHOPS_CACHE_TS;
  const age = ts ? Math.max(0, Math.round((Date.now() - ts) / 60000)) : 0;
  document.getElementById('shopSourceLine').textContent =
    src === 'google' ? tr('名單啱啱由 Google Sheet 同步。', 'List just synced from Google Sheet.') :
    src === 'cache' ? tr(`名單喺 ${age} 分鐘前由 Google Sheet 同步。`, `List synced from Google Sheet ${age} min ago.`) :
    src === 'local' ? tr('暫時用緊備用名單。', 'Showing the backup list for now.') : '';

  drawScene('shops');
  document.getElementById('street').innerHTML = shops.slice(0, STREET_MAX).map((s, i) =>
    `<button type="button" onclick="visitShop(${i})" aria-label="${escapeHtml(tr(`${s.nameZh}，${s.areaZh}`, `${s.nameEn}, ${s.areaEn}`))}"></button>`).join('');
};

window.toggleShop = function toggleShop(btn) {
  const item = btn.closest('.fold');
  openShop = btn.getAttribute('aria-expanded') === 'true' ? '' : item.dataset.shop;
  document.querySelectorAll('#shopList .fold').forEach(el => {
    const on = el.dataset.shop === openShop;
    el.querySelector('.fold-head').setAttribute('aria-expanded', on);
    el.querySelector('.fold-body').hidden = !on;
  });
};

// Tapping a building opens that shop in the list.
window.visitShop = function visitShop(i) {
  const shop = window.SHOPS[i];
  areaFilter = 'all';
  document.getElementById('shopQ').value = '';
  choose(document.querySelector('#areaChips [data-area="all"]'));
  openShop = shop.nameEn;
  setShopMode('curated', document.querySelector('#shopTabs button'));
  const item = [...document.querySelectorAll('#shopList .fold')].find(el => el.dataset.shop === openShop);
  const panel = document.getElementById('p-shops');
  panel.scrollTo({ top: panel.scrollTop + item.getBoundingClientRect().top - panel.getBoundingClientRect().top - 12, behavior: calm() ? 'auto' : 'smooth' });
  item.querySelector('.fold-head').focus({ preventScroll: true });
};

// ── The street ────────────────────────────────────────────
// One building per shop; the coloured floor is about where the shop is (heights are squeezed to fit).
const STREET_MAX = 12;
function shopFloor(addr) {
  const m = /(\d+)\s*\/\s*F\b/i.exec(addr || '');
  const n = m ? parseInt(m[1], 10) : 0; // "G/F", or no floor given: street level
  return n <= 6 ? n : Math.min(13, Math.round(6 + (n - 6) * 6 / 16));
}
SCENES.shops = (W, H, t, look) => {
  const shops = (window.SHOPS || []).slice(0, STREET_MAX), ground = H - 18, night = look === 'night', FH = 10;
  const plot = W / Math.max(shops.length, 1), edge = night ? '#7A5644' : ART.INK, pane = night ? '#7A5644' : '#C9A77E';
  const street = shops.map((s, i) => {
    const at = shopFloor(s.addr), floors = at + [3, 3, 4, 3, 2, 3, 3, 3][i % 8];
    const w = Math.min([36, 32, 34, 32, 30, 38, 34, 40][i % 8], plot - 8), cx = (i + .5) * plot, x = cx - w / 2;
    const base = ART.hillY(cx, W, ground) - 2, h = floors * FH + 8, y = base - h;
    const wall = night ? ['#4A2E24', '#5A3A2B'][i % 2] : [ART.PAPER, '#F7D797', '#F3CDBE'][i % 3];
    const box = `fill="${wall}" stroke="${edge}" stroke-width=".9"`, n = ART.f, cols = w > 33 ? 3 : 2;
    let windows = '';
    for (let k = 0; k < floors; k++) if (k !== at) for (let j = 0; j < cols; j++) windows += `M${n(x + w / cols * (j + .5) - 2.2)} ${n(base - (k + 1) * FH + 2.5)}h4.4v4.6h-4.4z`;
    const sy = base - (at + 1) * FH - 1.5, scallops = Math.round((w + 3) / 6), sw = (w + 3) / scallops;
    return `<g opacity="${shopMode === 'osm' || matchesFilter(s) ? 1 : .28}"><rect x="${n(x)}" y="${n(y)}" width="${n(w)}" height="${n(h + 8)}" rx="2" ${box}/>`
      + (floors > 8 ? `<path d="M${n(cx - 6)} ${n(y)}V${n(y - 6)}H${n(cx + 6)}V${n(y)}" ${box}/>` : '')
      + `<path d="${windows}" fill="${pane}" fill-opacity="${night ? .55 : .7}"/><rect x="${n(x + 2.5)}" y="${n(sy + 3)}" width="${n(w - 5)}" height="${FH - 1.5}" fill="${night ? ART.GOLD : ART.RED}"/>`
      + `<path d="M${n(x - 1.5)} ${n(sy + 1)}h${n(w + 3)}v3${`a${(sw / 2).toFixed(2)} 2.4 0 0 1 ${(-sw).toFixed(2)} 0`.repeat(scallops)}z" fill="${night ? ART.RED : ART.GOLD}" stroke="${edge}" stroke-width=".8"/></g>`;
  }).join('');
  return ART.svg(W, H, ART.sky(t, look, W, H, ground, 9, [[30, 70, 4], [122, 44, 3], [70, 30, 3], [262, 40, 4], [330, 66, 3], [372, 30, 3], [160, 84, 3]])
    + street + `<path d="${ART.hill(W, ground, H)}" fill="${ART.PAPER}"/>`);
};

// ── Nearby search ─────────────────────────────────────────
function setOsmStatus(msg) {
  const el = document.getElementById('osmStatus');
  if (!el) return;
  el.textContent = msg || '';
}

function haversineMeters(a, b) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(b.lat - a.lat);
  const dLon = toRad(b.lon - a.lon);
  const lat1 = toRad(a.lat);
  const lat2 = toRad(b.lat);
  const s =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.sin(dLon / 2) * Math.sin(dLon / 2) * Math.cos(lat1) * Math.cos(lat2);
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(s)));
}

function escapeHtml(str) {
  return String(str ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

/** Escape literal text for Overpass name~"regex" (avoid breaking the query). */
function escapeOverpassRegex(s) {
  return String(s).replace(/[\\^$.*+?()[\]{}|]/g, '\\$&');
}

/** Only http(s) links get through (OSM is publicly editable). "shop.com" becomes https://shop.com. */
function safeUrl(raw) {
  const s = String(raw ?? '').trim();
  if (!s) return null;
  try {
    const url = new URL(/^[a-z][a-z0-9+.-]*:/i.test(s) ? s : `https://${s}`);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.href : null;
  } catch { return null; }
}

function normalizeOsmElement(el) {
  const tags = el.tags || {};
  const name = tags.name || tags['name:en'] || tags['name:zh'] || tags['name:ja'] || null;
  const lat = Number(el.lat ?? el.center?.lat ?? NaN);
  const lon = Number(el.lon ?? el.center?.lon ?? NaN);
  if (!name || !Number.isFinite(lat) || !Number.isFinite(lon)) return null;

  const kind =
    tags.shop ? `shop=${tags.shop}` :
    tags.craft ? `craft=${tags.craft}` :
    tags.amenity ? `amenity=${tags.amenity}` : null;

  return {
    id: `${el.type}/${el.id}`,
    name,
    lat,
    lon,
    kind,
    addr: tags['addr:full'] || [tags['addr:housenumber'], tags['addr:street']].filter(Boolean).join(' ') || null,
    website: safeUrl(tags.website || tags['contact:website']),
    phone: tags.phone || tags['contact:phone'] || null
  };
}

const OSM_KINDS = {
  'shop=wool': ['毛冷舖', 'Yarn shop'], 'shop=craft': ['手工藝店', 'Craft shop'], 'shop=haberdashery': ['縫紉用品', 'Haberdashery'],
  'shop=fabric': ['布行', 'Fabric shop'], 'shop=doityourself': ['DIY 用品', 'DIY shop'], 'craft=knitting': ['針織', 'Knitting'], 'craft=sewing': ['縫紉', 'Sewing'],
};

window.renderOsmShops = function renderOsmShops() {
  renderOsmMode();
  document.getElementById('osmShopList').innerHTML = lastOsmResults.map(s => {
    const dist = s.distanceM >= 1000 ? `${(s.distanceM / 1000).toFixed(1)} km` : `${Math.round(s.distanceM)} m`;
    const kind = OSM_KINDS[s.kind] ? tr(...OSM_KINDS[s.kind]) : tr('附近', 'Nearby');
    const at = `${encodeURIComponent(s.lat)}`, on = `${encodeURIComponent(s.lon)}`;
    const links = [
      pillLink(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${s.lat},${s.lon}`)}`, tr('地圖', 'Maps')),
      pillLink(`https://www.openstreetmap.org/?mlat=${at}&mlon=${on}#map=18/${at}/${on}`, 'OSM'),
    ];
    if (s.website) links.push(pillLink(s.website, tr('網站', 'Website')));
    if (s.phone) links.push(pillLink(telLink(s.phone), tr('致電', 'Call')));
    return `<div class="fold found">
      <span class="fold-name">${escapeHtml(s.name)}</span><span class="fold-sub">${escapeHtml(kind)} · ${dist}</span>
      ${s.addr ? `<p class="small">${escapeHtml(s.addr)}</p>` : ''}
      <div class="pills">${links.join('')}</div>
    </div>`;
  }).join('');
};

window.searchOsmShops = async function searchOsmShops() {
  setOsmRetryVisible(false);
  lastOsmSearch = { mode: 'geo' };
  setOsmStatus(lang === 'zh' ? '取得定位中…' : 'Getting location…');
  const radius = Math.max(200, Math.min(20000, parseInt(document.getElementById('osmRadius')?.value || '1500', 10) || 1500));
  const keyword = (document.getElementById('osmKeyword')?.value || '').trim();

  if (!navigator.geolocation) {
    setOsmStatus(lang === 'zh' ? '此瀏覽器不支援定位。' : 'Geolocation not supported.');
    return;
  }

  navigator.geolocation.getCurrentPosition(async (pos) => {
    const origin = { lat: pos.coords.latitude, lon: pos.coords.longitude };
    await runOverpass(origin, radius, keyword);
  }, () => {
    setOsmStatus(lang === 'zh' ? '未取得定位權限。' : 'Location permission denied.');
    setOsmRetryVisible(true);
  }, { enableHighAccuracy: false, timeout: 10000, maximumAge: 300000 });
};

async function geocodePlace(place) {
  const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(place)}&limit=1`;
  const res = await fetch(url, { headers: { 'accept': 'application/json' } });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const json = await res.json();
  const hit = Array.isArray(json) ? json[0] : null;
  if (!hit?.lat || !hit?.lon) throw new Error('No results');
  return { lat: parseFloat(hit.lat), lon: parseFloat(hit.lon) };
}

const OVERPASS_ENDPOINTS = [
  'https://overpass-api.de/api/interpreter',
  'https://overpass.openstreetmap.fr/api/interpreter'
];

async function postOverpassQuery(query) {
  const body = `data=${encodeURIComponent(query)}`;
  let lastErr = null;
  for (const url of OVERPASS_ENDPOINTS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 35000);
    try {
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded; charset=UTF-8' },
        body,
        signal: controller.signal
      });
      const text = await res.text();
      if (!res.ok) {
        lastErr = new Error(`HTTP ${res.status}`);
        continue;
      }
      let json;
      try {
        json = JSON.parse(text);
      } catch (parseErr) {
        lastErr = new Error('not_json');
        continue;
      }
      return json;
    } catch (err) {
      lastErr = err;
    } finally {
      clearTimeout(timer);
    }
  }
  throw lastErr || new Error('overpass_failed');
}

async function runOverpass(origin, radius, keyword) {
  setOsmRetryVisible(false);
  setOsmStatus(lang === 'zh' ? '搜尋附近中…' : 'Searching nearby…');

  // Build a safe, valid Overpass query. (Filters must be attached to each selector.)
  const safeKw = keyword ? keyword.replace(/["\\]/g, '').trim() : '';
  const nameFilter = safeKw ? `["name"~"${escapeOverpassRegex(safeKw)}",i]` : '';
  const around = `(around:${radius},${origin.lat},${origin.lon})`;
  const selectors = [
    `nwr${around}[shop=wool]${nameFilter};`,
    `nwr${around}[shop=craft]${nameFilter};`,
    `nwr${around}[shop=haberdashery]${nameFilter};`,
    `nwr${around}[shop=fabric]${nameFilter};`,
    `nwr${around}[shop=doityourself]${nameFilter};`,
    `nwr${around}[craft=knitting]${nameFilter};`,
    `nwr${around}[craft=sewing]${nameFilter};`
  ];
  // Semicolon required after union block before `out` (Overpass QL grammar).
  const query = `[out:json][timeout:25];(${selectors.join('')}); out center tags;`;

  try {
    const json = await postOverpassQuery(query);
    const els = Array.isArray(json?.elements) ? json.elements : [];
    const normalized = els.map(normalizeOsmElement).filter(Boolean);

    const seen = new Set();
    const out = [];
    for (const s of normalized) {
      const key = `${s.name.toLowerCase()}|${Number(s.lat).toFixed(5)}|${Number(s.lon).toFixed(5)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ ...s, distanceM: haversineMeters(origin, { lat: Number(s.lat), lon: Number(s.lon) }) });
    }
    out.sort((a, b) => (a.distanceM ?? 0) - (b.distanceM ?? 0));

    lastOsmResults = out.slice(0, 30);
    setOsmStatus(
      lastOsmResults.length
        ? (lang === 'zh' ? `找到 ${lastOsmResults.length} 間（半徑 ${radius}m）` : `Found ${lastOsmResults.length} within ${radius}m`)
        : (lang === 'zh' ? '附近找不到結果（可加大半徑試試）' : 'No results nearby (try a larger radius)')
    );
    window.renderOsmShops();
  } catch (e) {
    const aborted = e && (e.name === 'AbortError' || e.message === 'The user aborted a request.');
    const msg =
      aborted
        ? (lang === 'zh' ? '連線逾時，請再試一次。' : 'Request timed out. Try again.')
        : lang === 'zh'
          ? '搜尋失敗（網絡或 OSM 服務暫時不可用），請稍後再試。'
          : 'Search failed (network or OSM temporarily unavailable). Try again.';
    setOsmStatus(msg);
    setOsmRetryVisible(true);
  }
}

window.searchOsmByPlace = async function searchOsmByPlace(placeOverride) {
  setOsmRetryVisible(false);
  const place = (placeOverride ?? document.getElementById('osmPlace')?.value ?? '').trim();
  if (!place) {
    setOsmStatus(lang === 'zh' ? '請輸入地區／城市。' : 'Enter an area/city.');
    setOsmRetryVisible(true);
    return;
  }
  lastOsmSearch = { mode: 'place', place };
  const radius = Math.max(200, Math.min(20000, parseInt(document.getElementById('osmRadius')?.value || '1500', 10) || 1500));
  const keyword = (document.getElementById('osmKeyword')?.value || '').trim();
  setOsmStatus(lang === 'zh' ? '尋找地點中…' : 'Finding place…');
  try {
    const origin = await geocodePlace(place);
    await runOverpass(origin, radius, keyword);
  } catch (e) {
    setOsmStatus(lang === 'zh' ? '搵唔到呢個地點（試下輸入更大範圍，例如「Tokyo」）。' : 'Could not find that place (try a broader name like “Tokyo”).');
    setOsmRetryVisible(true);
  }
};
