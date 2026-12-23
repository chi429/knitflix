// The app's own words for stitches, so the pattern explainer says the same thing as
// the Reference tab (下針, 上針, ...) instead of making up its own translation.
// Not an API route: Vercel skips files in api/ that start with an underscore.
//
// [abbreviation, English, Chinese, how to spot it in a pattern, when it applies]
// `when` is only for words that mean something else in the other craft or country.

const TERMS = [
  // Knitting
  ['k', 'knit', '下針', /\bk\d*\b|\bknit\b/i],
  ['p', 'purl', '上針', /\bp\d*\b|\bpurl\b/i],
  ['yo', 'yarn over', '掛針', /\b(yo|yfwd|yrn)\d*\b|\byarn over\b/i],
  ['k2tog', 'knit 2 together', '右減針（兩針併一針，向右斜）', /\bk2\s?tog\b|\bknit (2|two) together\b/i],
  ['ssk', 'slip, slip, knit', '左減針（兩針併一針，向左斜）', /\bssk\b/i],
  ['skp', 'slip 1, knit 1, pass slipped stitch over', '左減針（滑一針、織一針，再將滑針套過去）', /\bskpo?\b|\bpsso\b/i],
  ['p2tog', 'purl 2 together', '上針減針（兩針上針併一針）', /\bp2\s?tog\b|\bpurl (2|two) together\b/i],
  ['M1', 'make 1', '加針（挑起兩針之間嘅橫線嚟織）', /\bm1[lrp]?\b|\bmake (1|one)\b/i],
  ['kfb', 'knit into front and back', '加針（同一針，前面織一次，後面再織一次）', /\bkfb\b|\bk1?f&b\b/i],
  ['tbl', 'through back loop', '扭針（由後面線圈入針）', /\b[kp]?\d*\s?tbl\b/i],
  ['sl', 'slip', '滑針（唔織，直接移過去）', /\bsl\d*\b(?!\s?st\b)|\bslip\b(?! st)/i],
  ['sl st', 'slip stitch', '滑針（唔織，直接移過去）', /\bsl\s?st\b|\bslip st(itch)?\b/i, 'knitting'],
  ['LC', 'left cable (cable front)', '左麻花', /\blc\b|\bc\d+f\b/i, 'knitting'],
  ['RC', 'right cable (cable back)', '右麻花', /\brc\b|\bc\d+b\b/i, 'knitting'],
  ['st st', 'stockinette stitch', '平針（正面織下針，反面織上針）', /\bst\.? st\b|\bstock(inette|ing)\b/i],
  ['garter st', 'garter stitch', '起伏針（來回織時，每行都織下針）', /\bgarter\b/i],
  ['rib', 'ribbing', '羅紋（下針同上針相間）', /\brib(bing)?\b/i],
  ['sts as they appear', 'knit the stitches that look like knits, purl the ones that look like purls', '見到下針就織下針，見到上針就織上針', /\bas (they|it) (appear|present|face|look)s?\b/i],
  ['CO', 'cast on', '起針', /\bco\b|\bcast(ing)? on\b/i],
  ['BO', 'bind off / cast off', '收針', /\bbo\b|\b(bind|cast)(ing)? off\b/i],
  ['pm', 'place marker', '放記號圈', /\bpm\b|\bplace marker\b/i],
  ['sm', 'slip marker', '將記號圈移過去', /\bsm\b|\bslip marker\b/i],

  // Crochet. The same letters mean different stitches in the US and the UK.
  ['ch', 'chain', '鎖針', /\bch\d*\b|\bchains?\b/i],
  ['sl st', 'slip stitch', '引拔針', /\bsl\s?st\b|\bss\b|\bslip st(itch)?\b/i, 'crochet'],
  ['sc', 'single crochet', '短針', /\bsc\d*\b|\bsingle crochet\b/i],
  ['hdc', 'half double crochet', '中長針', /\bhdc\d*\b|\bhalf double\b/i],
  ['dc', 'double crochet', '長針', /\bdc\d*\b|\bdouble crochet\b/i, 'US'],
  ['tr', 'treble crochet', '長長針', /\btr\d*\b|\btreble\b/i, 'US'],
  ['dc', 'double crochet', '短針', /\bdc\d*\b|\bdouble crochet\b/i, 'UK'],
  ['htr', 'half treble crochet', '中長針', /\bhtr\d*\b|\bhalf treble\b/i],
  ['tr', 'treble crochet', '長針', /\btr\d*\b|\btreble\b/i, 'UK'],
  ['dtr', 'double treble crochet', '長長針', /\bdtr\d*\b|\bdouble treble\b/i, 'UK'],
  ['sc2tog, dc2tog, ...', 'crochet 2 stitches together', '減針（兩針併一針）', /\b(sc|hdc|dc|htr|tr)2\s?tog\b/i],

  // Both
  ['inc', 'increase', '加針', /\binc\b|\bincreas/i],
  ['dec', 'decrease', '減針', /\bdec\b|\bdecreas/i],
  ['RS', 'right side', '正面', /\brs\b|\bright side\b/i],
  ['WS', 'wrong side', '反面', /\bws\b|\bwrong side\b/i],
  ['st, sts', 'stitch, stitches', '針', /\bsts?\b|\bstitch(es)?\b/i],
  ['gauge', 'gauge (UK: tension)', '密度', /\bgauge\b|\btension\b/i],
];

// Sent with any crochet pattern whose stitches change name between countries, so a
// "careful, US and UK differ" note has the facts for both sides.
const US_UK = [['sc', 'dc', '短針'], ['hdc', 'htr', '中長針'], ['dc', 'tr', '長針'], ['tr', 'dtr', '長長針']];

// 'US', 'UK', or '' when the pattern gives no clue.
function crochetCountry(pattern) {
  const says = (country) => new RegExp(`\\b${country}\\b[\\w\\s]{0,12}\\bterm`, 'i').test(pattern);
  const us = says('US'), uk = says('UK');
  if (us !== uk) return us ? 'US' : 'UK';
  const looksUS = /\b(sc|hdc)\d*\b|\bsingle crochet\b|\bsc2\s?tog\b/i.test(pattern);
  const looksUK = /\bhtr\d*\b|\bhalf treble\b|\btension\b|\bmiss\b/i.test(pattern);
  return looksUS === looksUK ? '' : looksUS ? 'US' : 'UK';
}

// The rows of the list that this pattern needs, one per line, ready for the prompt.
export function termsFor(pattern, lang) {
  const craft = /\b(crochet|hook|sc|hdc|dc|htr|tr|ch)\d*\b/i.test(pattern) ? 'crochet' : 'knitting';
  const country = crochetCountry(pattern);
  const rows = TERMS
    .filter(([, , , spot, when]) => spot.test(pattern) && (
      !when || when === craft || when === country || (!country && (when === 'US' || when === 'UK'))))
    .map(([abbr, en, zh, , when]) => {
      const only = when === 'US' || when === 'UK' ? ` (${when} terms)` : '';
      return lang === 'en' ? `${abbr}${only} = ${en}` : `${abbr}${only} = ${en} = ${zh}`;
    });
  if (/\b(sc|hdc|dc|htr|tr|dtr)\d*\b/i.test(pattern)) {
    rows.push('If you compare countries, the same stitch is called: ' + US_UK
      .map(([us, uk, zh]) => `US ${us} / UK ${uk}${lang === 'en' ? '' : ` (${zh})`}`).join('; '));
  }
  return rows.join('\n');
}
