// Pattern explainer: paste an English pattern, an AI model explains the abbreviations
// and translates it line by line. Talks to /api/explain-pattern (Vercel function).

(function () {
  const ENDPOINT = '/api/explain-pattern';
  const MAX_CHARS = 4000;
  const STREAM_ERROR_MARK = '\u001eERR';
  const STREAM_CUT_MARK = '\u001eCUT';

  const SAMPLE = [
    'Cast on 24 sts.',
    'Row 1 (RS): *k2, p2; rep from * to end.',
    'Row 2 (WS): work sts as they appear.',
    'Rep rows 1–2 until piece measures 5cm from CO edge.',
    'Next row (dec): k1, ssk, k to last 3 sts, k2tog, k1. (22 sts)',
    'BO loosely in patt.',
  ].join('\n');

  const T = {
    placeholder: {
      zh: '貼上英文 pattern，例如：\nRow 1: *k2, p2; rep from * to end.',
      en: 'Paste an English pattern, e.g.\nRow 1: *k2, p2; rep from * to end.',
    },
    count: { zh: (n) => `${n} / ${MAX_CHARS} 字`, en: (n) => `${n} / ${MAX_CHARS} characters` },
    empty: { zh: '請先貼上 pattern', en: 'Paste a pattern first' },
    too_long: {
      zh: `太長喇，請分段貼（每次最多 ${MAX_CHARS} 字）`,
      en: `Too long. Paste it in parts (up to ${MAX_CHARS} characters each).`,
    },
    server_config: {
      zh: '解讀功能未設定好：伺服器未有 API key',
      en: 'Explain isn’t set up yet: the server has no API key',
    },
    busy: { zh: '而家太多人用緊，等一陣再試', en: 'Too many requests right now. Try again in a minute.' },
    upstream: { zh: 'AI 服務暫時出錯，再撳一次試吓', en: 'The AI service had an error. Try again.' },
    forbidden: { zh: '呢個網址唔可以用解讀功能', en: 'Explain isn’t available from this address' },
    bad_request: { zh: '傳送出錯，再試一次', en: 'Something went wrong sending that. Try again.' },
    network: { zh: '連唔到伺服器，檢查吓網絡再試', en: 'Can’t reach the server. Check your connection and try again.' },
    broke: {
      zh: '解讀中途斷咗，上面係已經收到嘅部分。可以再撳「解讀」重新嚟過。',
      en: 'The explanation stopped part-way. What arrived so far is above. Press Explain to run it again.',
    },
    cut: {
      zh: (done, total) => `Pattern 太長，暫時解讀咗 ${total} 行入面嘅頭 ${done} 行。`,
      en: (done, total) => `This is a long pattern. Explained the first ${done} of ${total} lines so far.`,
    },
    cut_no_progress: {
      zh: 'Pattern 太長，解讀唔晒。請分段貼。',
      en: 'This pattern is too long to finish. Paste it in smaller parts.',
    },
    stopped: { zh: '已停止', en: 'Stopped' },
    copied: { zh: '已複製', en: 'Copied' },
  };

  let controller = null;
  let rawText = '';
  // The pattern being explained. A long one takes several requests: `done` source
  // lines are finished so far and `text` is their explanation.
  let job = null; // { pattern, lines, done, text }

  const $ = (id) => document.getElementById(id);
  const t = (key, ...args) => {
    const v = T[key][lang === 'en' ? 'en' : 'zh'];
    return typeof v === 'function' ? v(...args) : v;
  };

  // ── Rendering ───────────────────────────────────────────
  // Model text is only ever put in the page with textContent, never innerHTML.

  function el(tag, cls, text) {
    const node = document.createElement(tag);
    if (cls) node.className = cls;
    if (text != null) node.textContent = text;
    return node;
  }

  function renderOutput(text, streaming) {
    const out = $('patOut');
    out.replaceChildren();
    const lines = text.split('\n');
    const headings = new Set();
    let table = null;

    lines.forEach((line, i) => {
      const isLast = i === lines.length - 1;
      const trimmed = line.trim();
      if (!trimmed) { table = null; return; }

      if (trimmed.startsWith('## ')) {
        table = null;
        // A continued pattern repeats its heading: show it once.
        if (!headings.has(trimmed)) out.append(el('h2', 'pat-h', trimmed.slice(3)));
        headings.add(trimmed);
        return;
      }

      const parts = trimmed.split('｜');
      if (parts.length === 3 && !(streaming && isLast)) {
        if (!table) { table = el('div', 'pat-abbr'); out.append(table); }
        const row = el('div', 'pat-abbr-row');
        row.append(el('div', 'pat-abbr-key', parts[0].trim()));
        const meaning = el('div');
        meaning.append(el('div', 'pat-abbr-en', parts[1].trim()));
        meaning.append(el('div', 'pat-abbr-zh', parts[2].trim()));
        row.append(meaning);
        table.append(row);
        return;
      }

      table = null;
      if (trimmed.startsWith('→')) {
        out.append(el('p', 'pat-tr', trimmed.replace(/^→\s*/, '')));
      } else if (trimmed.startsWith('- ')) {
        out.append(el('p', 'pat-note', trimmed.slice(2)));
      } else {
        out.append(el('p', 'pat-src', trimmed));
      }
    });

    if (streaming) {
      const caret = el('span', 'pat-caret');
      caret.setAttribute('aria-hidden', 'true');
      (out.lastElementChild && !out.lastElementChild.classList.contains('pat-abbr')
        ? out.lastElementChild
        : out
      ).append(caret);
    }
  }

  function setBusy(busy) {
    $('patGo').hidden = busy;
    $('patStop').hidden = !busy;
    $('patIn').readOnly = busy;
    $('patResult').setAttribute('aria-busy', busy ? 'true' : 'false');
  }

  function setStatus(msg, isError) {
    const s = $('patStatus');
    s.textContent = msg || '';
    s.classList.toggle('is-err', !!isError);
  }

  function updateCount() {
    const n = $('patIn').value.length;
    const c = $('patCount');
    c.textContent = t('count', n);
    c.classList.toggle('is-over', n > MAX_CHARS);
  }

  // The "Continue" block under an unfinished explanation.
  function showMore(msg, { canContinue = true, isError = false } = {}) {
    $('patMore').hidden = false;
    $('patMoreMsg').textContent = msg;
    $('patMoreMsg').classList.toggle('is-err', isError);
    $('patMoreBtn').hidden = !canContinue;
  }

  // Finds the last pattern line the model copied into its answer. Its translation may be
  // cut off, so that line is redone: everything before it is kept.
  function findProgress(text, sourceLines) {
    const norm = (s) => s.trim().replace(/\s+/g, ' ').toLowerCase();
    const source = sourceLines.map(norm);
    let next = 0, last = null, pos = 0;
    for (const line of text.split('\n')) {
      const i = source.indexOf(norm(line), next);
      if (i !== -1) { last = { index: i, pos }; next = i + 1; }
      pos += line.length + 1;
    }
    return last;
  }

  // ── Actions ─────────────────────────────────────────────

  window.patternSample = function () {
    const input = $('patIn');
    input.value = SAMPLE;
    updateCount();
    input.focus();
    input.setSelectionRange(0, 0);
    input.scrollTop = 0;
  };

  window.patternStop = function () {
    if (controller) controller.abort();
  };

  window.patternCopy = async function () {
    if (!rawText) return;
    try {
      await navigator.clipboard.writeText(rawText);
      setStatus(t('copied'));
    } catch {
      // Clipboard can be blocked (http, old browsers): select the text instead.
      const range = document.createRange();
      range.selectNodeContents($('patOut'));
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    }
  };

  window.patternExplain = async function () {
    const pattern = $('patIn').value.trim();
    if (!pattern) { setStatus(t('empty'), true); $('patIn').focus(); return; }
    if (pattern.length > MAX_CHARS) { setStatus(t('too_long'), true); return; }

    job = { pattern, lines: pattern.split('\n').map(s => s.trim()).filter(Boolean), done: 0, text: '' };
    await run();
  };

  window.patternContinue = async function () {
    if (job && !controller) await run();
  };

  async function run() {
    const continued = job.done > 0;
    // On a continued run the reader is at the bottom of the page, so errors go there.
    const fail = (msg) => { if (continued) showMore(msg, { isError: true }); else setStatus(msg, true); };

    controller = new AbortController();
    rawText = job.text;
    setStatus('');
    $('patResult').classList.add('show');
    $('patFoot').hidden = true;
    $('patMore').hidden = true;
    renderOutput(rawText, true);
    setBusy(true);

    let failed = false;
    try {
      const res = await fetch(ENDPOINT, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          pattern: continued ? job.lines.slice(job.done).join('\n') : job.pattern,
          lang,
          continued,
        }),
        signal: controller.signal,
      });

      if (!res.ok) {
        let code = 'upstream';
        try { code = (await res.json()).error || code; } catch {}
        failed = true;
        fail(T[code] ? t(code) : t('upstream'));
        if (!continued) $('patResult').classList.remove('show');
        return;
      }

      const reader = res.body.getReader();
      const decoder = new TextDecoder();
      let pending = 0;
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        rawText += decoder.decode(value, { stream: true });
        // Re-render at most once per frame; streams can arrive in tiny pieces.
        if (!pending) {
          pending = requestAnimationFrame(() => { pending = 0; renderOutput(cleanText(), true); });
        }
      }
      if (pending) cancelAnimationFrame(pending);

      if (rawText.includes(STREAM_ERROR_MARK)) {
        failed = true;
        rawText = cleanText();
        fail(t('broke'));
      } else if (rawText.includes(STREAM_CUT_MARK)) {
        rawText = cleanText();
        const newText = rawText.slice(job.text.length);
        const progress = findProgress(newText, job.lines.slice(job.done));
        if (progress && progress.index > 0) {
          job.done += progress.index;
          job.text = job.text + newText.slice(0, progress.pos);
          rawText = job.text;
          showMore(t('cut', job.done, job.lines.length));
        } else {
          showMore(t('cut_no_progress'), { canContinue: false, isError: true });
        }
      }
    } catch (err) {
      if (err.name === 'AbortError') {
        if (continued) showMore(t('stopped')); else setStatus(t('stopped'));
      } else {
        failed = true;
        fail(rawText.length > job.text.length ? t('broke') : t('network'));
        if (!rawText) $('patResult').classList.remove('show');
      }
    } finally {
      controller = null;
      setBusy(false);
      if (rawText) {
        renderOutput(rawText, false);
        $('patFoot').hidden = false;
      } else if (!failed) {
        $('patResult').classList.remove('show');
      }
    }
  }

  function cleanText() {
    return rawText.replace(STREAM_ERROR_MARK, '').replace(STREAM_CUT_MARK, '');
  }

  // ── Language toggle ─────────────────────────────────────
  // toggleLang() swaps every [data-zh] element's text; the textarea needs its
  // placeholder swapped separately.

  window.renderPatternLang = function () {
    const input = $('patIn');
    if (!input) return;
    input.placeholder = t('placeholder');
    updateCount();
  };

  document.addEventListener('DOMContentLoaded', () => {
    const input = $('patIn');
    if (!input) return;
    input.addEventListener('input', updateCount);
    input.addEventListener('keydown', (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') window.patternExplain();
    });
    window.renderPatternLang();
  });
})();
