// Reference feature (render tables from REF data)

function _esc(s) {
  return String(s ?? '')
    .replaceAll('&','&amp;')
    .replaceAll('<','&lt;')
    .replaceAll('>','&gt;')
    .replaceAll('"','&quot;')
    .replaceAll("'","&#39;");
}

// Table heading in the current language (these are redrawn on every language change).
function _head(zh, en) {
  return `<div>${_esc(lang === 'zh' ? zh : en)}</div>`;
}

function _symbol(r) {
  return r.svg
    ? `<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="2" aria-hidden="true"><path d="${_esc(r.svg)}"/></svg>`
    : _esc(r.ico);
}

function _yarnTagClass(tag) {
  const t = (tag || '').toLowerCase();
  if (t.includes('lace') || t.includes('fingering')) return 'ytag ytag-lace';
  return 'ytag ytag-yarn';
}

window.renderReference = function renderReference(force) {
  const ref = window.REF;
  if (!ref) return;
  const shouldReset = !!force;

  // Crochet symbols
  const crochetEl = document.getElementById('symCrochetTable');
  if (crochetEl && (shouldReset || crochetEl.childElementCount === 0)) {
    if (shouldReset) crochetEl.innerHTML = '';
    crochetEl.innerHTML = [
      `<div class="sym-row hdr"><div></div>${_head('鈎針', 'Crochet')}${_head('針織對應', 'Knit Equiv')}</div>`,
      ...ref.symbols.crochet.map(r => {
        const name = lang === 'zh' ? r.nameZh : r.nameEn;
        const equiv = lang === 'zh' ? r.equivZh : r.equivEn;
        return `<div class="sym-row">
          <div class="sym-ico">${_symbol(r)}</div>
          <div><div class="sn">${_esc(name)}</div><div class="sd">${_esc(r.abbr)}</div></div>
          <div><div class="se">${_esc(equiv)}</div></div>
        </div>`;
      })
    ].join('');
  }

  // Knit symbols
  const knitEl = document.getElementById('symKnitTable');
  if (knitEl && (shouldReset || knitEl.childElementCount === 0)) {
    if (shouldReset) knitEl.innerHTML = '';
    knitEl.innerHTML = [
      `<div class="sym-row hdr"><div></div>${_head('針織', 'Knitting')}${_head('鈎針對應', 'Crochet Equiv')}</div>`,
      ...ref.symbols.knit.map(r => {
        const name = lang === 'zh' ? r.nameZh : r.nameEn;
        return `<div class="sym-row">
          <div class="sym-ico">${_symbol(r)}</div>
          <div><div class="sn">${_esc(name)}</div><div class="sd">${_esc(r.abbr)}</div></div>
          <div><div class="se">${_esc(r.equiv)}</div></div>
        </div>`;
      })
    ].join('');
  }

  // UK <-> US
  const ukUsEl = document.getElementById('ukUsTable');
  if (ukUsEl && (shouldReset || ukUsEl.childElementCount === 0)) {
    if (shouldReset) ukUsEl.innerHTML = '';
    ukUsEl.innerHTML = [
      `<div class="sym-row hdr"><div></div><div>US</div><div>UK</div></div>`,
      ...ref.symbols.ukUs.map(r => {
        return `<div class="sym-row">
          <div class="sym-ico" style="font-size:11px">${_esc(r.abbr)}</div>
          <div><div class="sn">${_esc(r.us)}</div></div>
          <div><div class="se">${_esc(r.uk)}</div></div>
        </div>`;
      })
    ].join('');
  }

  // Hook sizes
  const hookEl = document.getElementById('hookSizeTable');
  if (hookEl && (shouldReset || hookEl.childElementCount === 0)) {
    if (shouldReset) hookEl.innerHTML = '';
    hookEl.innerHTML = `<table class="size-tbl">
      <thead><tr><th>mm</th><th>US</th><th>JP</th><th>${lang === 'zh' ? '線材' : 'Yarn'}</th></tr></thead>
      <tbody>
        ${ref.sizes.hooks.map(r => `<tr>
          <td class="mm-val">${_esc(r.mm)}</td>
          <td>${_esc(r.us)}</td>
          <td>${_esc(r.jp)}</td>
          <td><span class="${_yarnTagClass(r.yarnTag)}">${_esc(r.yarnTag)}</span></td>
        </tr>`).join('')}
      </tbody>
    </table>`;
  }

  // Needle sizes
  const needleEl = document.getElementById('needleSizeTable');
  if (needleEl && (shouldReset || needleEl.childElementCount === 0)) {
    if (shouldReset) needleEl.innerHTML = '';
    needleEl.innerHTML = `<table class="size-tbl">
      <thead><tr><th>mm</th><th>US</th><th>UK</th><th>${lang === 'zh' ? '線材' : 'Yarn'}</th></tr></thead>
      <tbody>
        ${ref.sizes.needles.map(r => `<tr>
          <td class="mm-val">${_esc(r.mm)}</td>
          <td>${_esc(r.us)}</td>
          <td>${_esc(r.uk)}</td>
          <td><span class="${_yarnTagClass(r.yarnTag)}">${_esc(r.yarnTag)}</span></td>
        </tr>`).join('')}
      </tbody>
    </table>`;
  }
};

