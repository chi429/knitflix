// Reference: stitch symbols, UK↔US names, hook and needle sizes (tables from REF data)

let refTab = 'sym-crochet';

window.setRef = function setRef(id, btn) {
  refTab = id;
  choose(btn);
  document.querySelectorAll('#p-ref .ref-pane').forEach(el => { el.hidden = el.id !== id; });
  drawScene('ref');
};

const _esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const stitch = (x, colour, width) => `<path d="${_esc(x.svg)}" fill="${x.solid ? colour : 'none'}" stroke="${colour}" stroke-width="${width}" stroke-linecap="round" stroke-linejoin="round"/>`;

window.renderReference = function renderReference() {
  const { symbols, sizes } = window.REF;
  const table = (id, cls, heads, rows) => {
    document.getElementById(id).innerHTML = `<table class="ref-tbl ${cls}"><thead><tr>${heads.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  };
  const symbol = (x) => `<svg width="26" height="26" viewBox="0 0 24 24" aria-hidden="true">${stitch(x, 'currentColor', 1.8)}</svg>`;
  const name = (x) => `<b>${_esc(tr(x.nameZh, x.nameEn))}</b><small>${_esc(x.abbr)}</small>`;
  const dot = (mm) => `<svg width="32" height="32" viewBox="0 0 32 32" aria-hidden="true"><circle cx="15" cy="16" r="${mm * 1.45}" fill="${ART.RED}"/></svg>`;
  const size = (key) => (x) => [dot(x.mm), `<b>${_esc(x.mm)}</b>`, _esc(x.us), _esc(x[key]), `<span class="muted">${_esc(x.yarnTag)}</span>`];
  const yarn = tr('線材', 'Yarn');

  table('symCrochetTable', 'is-sym', ['', tr('鈎針', 'Crochet'), tr('針織對應', 'In knitting')], symbols.crochet.map(x => [symbol(x), name(x), _esc(tr(x.equivZh, x.equivEn))]));
  table('symKnitTable', 'is-sym', ['', tr('針織', 'Knitting'), tr('鈎針對應', 'In crochet')], symbols.knit.map(x => [symbol(x), name(x), _esc(x.equiv)]));
  table('ukUsTable', 'is-uk', ['US', 'UK', tr('縮寫', 'Abbr.')], symbols.ukUs.map(x => [`<b>${_esc(x.us)}</b>`, _esc(x.uk), `<span class="muted">${_esc(x.abbr)}</span>`]));
  table('hookSizeTable', 'is-size', ['', 'mm', 'US', 'JP', yarn], sizes.hooks.map(size('jp')));
  table('needleSizeTable', 'is-size', ['', 'mm', 'US', 'UK', yarn], sizes.needles.map(size('uk')));
};

// Symbols cast on to a needle, or the sizes as circles in true proportion.
SCENES.ref = (W, H, t, look) => {
  const { symbols, sizes } = window.REF, ground = H - 18, n = ART.f;
  function castOn(list) {
    const gap = Math.min(list.length > 6 ? 44 : 50, (W - 100) / (list.length - 1)), x0 = W / 2 - (list.length - 1) * gap / 2, y = 52;
    let loops = '', hung = '';
    list.forEach((x, i) => {
      const at = x0 + i * gap;
      loops += `M${n(at - 7)} ${y + 19}C${n(at - 9)} ${y + 6} ${n(at - 7)} ${y - 9} ${n(at)} ${y - 9}S${n(at + 9)} ${y + 6} ${n(at + 7)} ${y + 19}`;
      hung += `<g transform="translate(${n(at - 14)} ${y + 19}) scale(1.17)">${stitch(x, t.text, 2)}</g>`;
    });
    return ART.needle(x0 - 34, W - x0 + 36, y, 5.5, t.needle) + ART.line(loops, t.strand, 3) + hung;
  }
  function gauge(list) {
    const all = list.reduce((sum, x) => sum + +x.mm, 0), k = Math.min(4.6, (W - 60) / (all + (list.length - 1) * 1.2)), gap = (W - 60 - all * k) / (list.length - 1);
    let x = 30;
    return list.map(({ mm }) => {
      const r = mm * k / 2, cx = x + r;
      x += 2 * r + gap;
      return `<circle cx="${n(cx)}" cy="${n(ART.hillY(cx, W, ground) - r - 16)}" r="${n(r)}" fill="${look === 'night' ? ART.GOLD : ART.PAPER}"/>`;
    }).join('');
  }
  return ART.svg(W, H, ART.sky(t, look, W, H, ground, 9, [[24, 24, 3], [368, 30, 4], [14, 104, 3], [374, 104, 3]])
    + (refTab === 'hook-sz' ? gauge(sizes.hooks) : refTab === 'knit-sz' ? gauge(sizes.needles)
      : castOn(refTab === 'sym-knit' || refTab === 'pat-ai' ? symbols.knit : symbols.crochet)));
};
