import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { termsFor } from '../api/_terms.js';

const zhOf = (pattern) => Object.fromEntries(termsFor(pattern, 'zh').split('\n').filter(Boolean).map((l) => {
  const parts = l.split(' = ');
  return [parts[0].replace(/ \(U[SK] terms\)/, ''), parts.at(-1)];
}));

test('the explainer uses the same words as the Reference tab', () => {
  const page = { window: {} };
  vm.runInNewContext(fs.readFileSync(new URL('../public/assets/js/data/reference.js', import.meta.url), 'utf8'), page);
  const { knit, crochet } = page.window.REF.symbols;
  for (const { abbr, nameZh } of [...knit, ...crochet]) {
    const short = abbr.split(' / ')[0];
    // "ch 1" and "hook" make the crochet rows read as crochet, in US terms.
    const pattern = crochet.some((s) => s.abbr === abbr) ? `ch 1, sc 1, ${short} with hook` : `${short}, k1`;
    const terms = zhOf(pattern);
    const row = Object.entries(terms).find(([k]) => k.toLowerCase().split(', ').includes(short.toLowerCase()));
    assert.ok(row, `${abbr} is in the word list`);
    assert.ok(row[1].startsWith(nameZh), `${abbr}: ${row[1]} starts with ${nameZh}`);
  }
});

test('knit and purl are never the same word', () => {
  const t = zhOf('Row 1: *k2, p2; rep from * to end.');
  assert.equal(t.k, '下針');
  assert.equal(t.p, '上針');
});

test('only the words a pattern uses are sent', () => {
  assert.deepEqual(Object.keys(zhOf('k2tog, ssk')), ['k2tog', 'ssk']);
  assert.equal(termsFor('Hello there', 'zh'), '');
});

test('dc follows the country of the pattern', () => {
  assert.equal(zhOf('Ch 3, dc in next st, sc in last st').dc, '長針');
  assert.equal(zhOf('3 ch, miss 1 st, 1 dc in next st, 1 htr').dc, '短針');
  assert.equal(zhOf('Uses UK terms. dc to end').dc, '短針');
  const unclear = termsFor('dc in each st', 'zh');
  assert.match(unclear, /dc \(US terms\).*長針/);
  assert.match(unclear, /dc \(UK terms\).*短針/);
});

test('crochet patterns carry both countries, so comparisons are right', () => {
  assert.match(termsFor('3 ch, 1 dc, 1 htr', 'zh'), /US dc \/ UK tr \(長針\); US tr \/ UK dtr \(長長針\)/);
  assert.match(termsFor('ch 3, dc in next st', 'en'), /US sc \/ UK dc; US hdc/);
  assert.doesNotMatch(termsFor('k2, p2', 'zh'), /countries/);
});

test('"as they appear" means knit the knits, purl the purls', () => {
  assert.match(termsFor('Row 2 (WS): work sts as they appear.', 'zh'), /見到下針就織下針，見到上針就織上針/);
});

test('sl st is a slipped stitch in knitting and a joining stitch in crochet', () => {
  assert.match(zhOf('k3, sl st purlwise')['sl st'], /^滑針/);
  assert.equal(zhOf('ch 4, sl st to join')['sl st'], '引拔針');
});

test('English answers get meanings only, and WS is the wrong side', () => {
  const en = termsFor('Row 2 (WS): k2, p2', 'en');
  assert.match(en, /WS = wrong side/);
  assert.doesNotMatch(en, /[\u4e00-\u9fff]/);
});

test('the word list reaches the AI, and the answer still streams back', async (t) => {
  process.env.LLM_API_KEY = 'test';
  const { POST } = await import('../api/explain-pattern.js');
  let sent;
  t.mock.method(globalThis, 'fetch', async (url, init) => {
    sent = JSON.parse(init.body);
    return new Response('data: {"choices":[{"delta":{"content":"k｜knit｜下針"}}]}\n\ndata: [DONE]\n\n');
  });
  const ask = async (body) => (await POST(new Request('http://localhost/api/explain-pattern', { method: 'POST', body: JSON.stringify(body) }))).text();
  assert.equal(await ask({ pattern: 'k2, p2', lang: 'zh' }), 'k｜knit｜下針');
  assert.match(sent.messages[0].content, /p = purl = 上針/);
  await ask({ pattern: 'k2, p2', lang: 'zh', continued: true });
  assert.match(sent.messages[0].content, /p = purl = 上針[\s\S]*skip section 1/);
  await ask({ pattern: 'Hello there', lang: 'zh' });
  assert.doesNotMatch(sent.messages[0].content, /Word list/);
});
