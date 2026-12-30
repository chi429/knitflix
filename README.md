## Knitflix

Knitting & crochet toolkit for Hong Kong · 織冷工具箱 (plain HTML/CSS/JS on Vite).

### Run locally

From the project folder:

```bash
cd "/Users/gracelee/Documents/GitHub/knitflix"
npm install
npm run dev
```

Open:
- Vite opens `http://localhost:5173/app/` automatically

Legacy redirect:
- `http://localhost:5173/knitflix.html` → `/app/`

### Project structure

Site: `knitflix.gracelee.me` (Vercel, deploys from `main`).

- `index.html`: the front page at `/`: what Knitflix is, with a row counter to try, and links to the app and the game. In Chinese and English; the Chinese is written Chinese, not Cantonese. An old link to a tab (`/#rows`) still goes to the app
- `app/index.html`: the toolkit at `/app/` — six tools, one per URL hash: `#home` `#calc` `#rows` `#shops` `#wiki` `#ref`
- `play/index.html`: the knitting game at `/play/` (linked from the front page as a preview, not from the app yet; `noindex`)
- `knitflix.html`: redirect for the legacy URL
- `public/`: served as-is at the domain root (no bundling — the scripts are classic, not modules)
  - `assets/css/tokens.css`: colours and type, with the day and night looks, shared with the knitting game
  - `assets/css/app.css`: app styles (components)
  - `assets/css/site.css`, `assets/js/site.js`: the front page. It uses the app's `tokens.css`, `look.js` and `art.js`, so it always looks like the app
  - `assets/css/pages.css`, `assets/js/pages.js`: going between the front page, the app and the game: the strand of yarn that knits the next page in (and unravels it on the way back), and links marked `data-back`, which return to the page you came from. All three pages load them in `<head>`
  - `assets/site/`: the pictures of the app on the front page's phones. `npm run shots` takes them again (see below)
  - `assets/js/sound.js`: the sounds of all three pages, made in code: a tick for every button and link, a row, a finished piece, and yarn being pulled when the page changes. The speaker button in the header switches them off everywhere
  - `assets/js/look.js`: day/night look (日織夜織). Day is 6:00 to 18:00; the header button overrides it until the next change
  - `assets/js/art.js`: the drawings (logo, sky, hills, yarn, sheep). Each tool registers its picture in `SCENES`
  - `assets/js/app.js`: app shell (navigation + hash routing, language, look, loading the shop list)
  - `assets/js/data/fibers.js`, `reference.js`, `shops.js`: datasets
  - `assets/js/features/counter.js`: row counter and home. Each row is saved with whether it was knitted by day or night
  - `assets/js/features/calc.js`, `shops.js`, `wiki.js`, `reference.js`: one file per tool
  - `assets/js/features/pattern.js`: AI pattern explainer (Ref → 解讀)
  - `assets/data/shops.json`: local fallback shop dataset
  - `site.webmanifest`: PWA manifest (`start_url` is `/app/`)
- `vite.config.js`: four HTML entries (`/`, `/app/`, `/play/`, `knitflix.html`), `base: '/'`

Open `http://localhost:5173/app/` in dev.

### Front page pictures

The phones on the front page show pictures of the app: every tab, the pattern explainer and the game, by day and by night, in Chinese and in English. After the app's look or words have changed, take them again:

```bash
npm run shots
```

`tools/site-shots.sh` builds the site, opens each screen in Chrome without a window (with a profile of its own, so your own Chrome is left alone) and writes 32 pictures to `public/assets/site/`. It needs macOS and Google Chrome. The row counter in the pictures shows 60 rows of 100; that is set in `tools/site-shots/seed.html`.

### Shops data (Google Sheet + Apps Script)

This app can load shop data from a Google Sheet via a Google Apps Script web app that returns JSON.

- **Remote (preferred)**: set `window.SHOPS_ENDPOINT` in `app/index.html` to your Apps Script URL
- **Fallback**: `/assets/data/shops.json`, shown on a first visit until the Sheet answers, or if it can't be reached
- Rows without `nameZh`, `nameEn` or `area` are treated as unfinished and hidden

`shops.csv` is the same list, ready to import into the Sheet. Text that contains a comma must stay in double quotes, otherwise the columns after it shift.

#### Sheet tab name + columns

Create a tab named **`shops`** with a header row containing these columns:

`nameZh, nameEn, area, areaZh, areaEn, addr, hrsZh, hrsEn, tel, rating, web, ig, tagsZh, tagsEn, descZh, descEn, online, status`

For `tagsZh` / `tagsEn`, use `|` separated text like `實體店|教班|老字號`.

#### Apps Script (Code.gs)

Create a new Apps Script project, then deploy as a **Web app** (Execute as: Me; Who has access: Anyone).

```js
const SHEET_NAME = 'shops';

function doGet() {
  const ss = SpreadsheetApp.getActive();
  const sheet = ss.getSheetByName(SHEET_NAME);
  if (!sheet) {
    return jsonOut({ error: `Missing sheet tab: ${SHEET_NAME}` }, 404);
  }

  const values = sheet.getDataRange().getValues();
  if (values.length < 2) return jsonOut([], 200);

  const headers = values[0].map(h => String(h || '').trim());
  const rows = values.slice(1);

  const data = rows
    .filter(r => r.some(cell => String(cell || '').trim() !== ''))
    .map(r => rowToShop(headers, r));

  return jsonOut(data, 200);
}

function rowToShop(headers, row) {
  const o = {};
  headers.forEach((h, i) => (o[h] = row[i]));

  const toStr = (v) => (v === null || v === undefined ? '' : String(v)).trim();
  const toNullStr = (v) => {
    const s = toStr(v);
    return s ? s : null;
  };
  const toBool = (v) => {
    const s = toStr(v).toLowerCase();
    return s === 'true' || s === 'yes' || s === 'y' || s === '1';
  };
  const toNumOrNull = (v) => {
    const s = toStr(v);
    if (!s) return null;
    const n = Number(s);
    return Number.isFinite(n) ? n : null;
  };
  const toTags = (v) => {
    const s = toStr(v);
    return s ? s.split('|').map(t => t.trim()).filter(Boolean) : [];
  };

  return {
    nameZh: toStr(o.nameZh),
    nameEn: toStr(o.nameEn),
    area: toStr(o.area),
    areaZh: toStr(o.areaZh),
    areaEn: toStr(o.areaEn),
    addr: toStr(o.addr),
    hrsZh: toStr(o.hrsZh),
    hrsEn: toStr(o.hrsEn),
    tel: toNullStr(o.tel),
    rating: toNumOrNull(o.rating),
    web: toNullStr(o.web),
    ig: toNullStr(o.ig),
    tagsZh: toTags(o.tagsZh),
    tagsEn: toTags(o.tagsEn),
    descZh: toStr(o.descZh),
    descEn: toStr(o.descEn),
    online: toBool(o.online),
    status: toStr(o.status) || 'verify'
  };
}

function jsonOut(obj, status) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
```

### Deploy (GitHub Pages)

1. Push this repo to GitHub.
2. In GitHub: **Settings → Pages**
3. **Source**: Deploy from a branch
4. **Branch**: `main` and **Folder**: `/ (root)`
5. Save, then wait for the Pages URL to appear.

Then the page will be available at:
- `.../` (recommended)
- `.../knitflix.html`


### Knitting game (`/play/`)

Knit a small piece with one thumb: choose the width, the fabric and the yarn, cast on, knit and turn row after row, bind off. Three.js draws it; unlike the app, these files are bundled by Vite.

- `play/src/stitches.js`: the rules (moves, rows, tension). A piece is cast on, knitted, bound off and fastened; `save()` and `load()` turn it into plain data and back. A new stitch is loose until you pull the yarn; pulling is optional. `trace.js`: how a thumb movement becomes progress, and which movements are a mistake.
- Mistakes, with no score or penalty: wrapping the wrong way round (the stitch twists), wrapping twice (an extra loop), and taking the needle off before the loop is through (a dropped stitch that runs down). Each can be put right at once, or in the next row; a dropped stitch is picked up with a crochet hook, one row at a time. A sloppy but correct movement is never a mistake (`test/paths.test.js` checks this).
- Fabrics (`FABRICS` in `stitches.js`): garter stitch, stockinette and 2x2 ribbing. You choose one before casting on, and can go on in another one later. Each one is a function that says where a purl stitch shows, seen from the front; a purl stitch is a knit stitch seen from behind, made with the yarn in front. Where knit and purl meet, moving the yarn between the needles is a step of its own (`front`, `back`). To add a fabric, add it there, its name to `text.js` and its drawing to `SAMPLES` in `main.js`.
- Charts (`chart: true` in `FABRICS`): seed stitch, double seed stitch, blocks, diamonds and hearts, with the app's own signs (`|` knit, `—` purl). `play/src/chart.js` draws the rows around the one to read; rows made from the back run from left to right, with every stitch the other way round. A tap on the chart folds it to the one row to read, which gives the knitting more room; the game remembers this. You can still knit with a drag that starts on the chart. The game does not say which stitch comes next: to the left the needle goes in, straight down or up the yarn goes to the other side, and the yarn's side makes it a knit or a purl stitch. A misread stitch can be taken back at once, or stays as a red dot in the chart. To add a chart, add it to `FABRICS` (an even number of rows) and its name to `text.js`; its small picture is drawn by itself.
- Lace (`lace` in `FABRICS`): diamonds of holes, made with two more stitches (`how`). `two` (`/`) is a decrease: the needle goes through two loops at once. `yo` (`○`) is a yarn over: the yarn goes once round the needle, in a single move, which makes a stitch and a hole. The `yo` always comes right after a `two`, so a row never has more or fewer stitches and every column stays where it is. There is a chart, but here the game does say what comes next (`led: true`): one forgotten stitch would shift every row after it. The first time, the game shows each of the two, un-knits it again and leaves it to you. Loops that came out wrong are put right before two of them are knitted together, and a dropped stitch has to be picked up at once.
- Your own charts (`我嘅織圖`): a photo or a screenshot of a chart becomes a digital one, that can be knitted like the others. The picture is read on the device (`play/src/scan.js`, no server and no AI service) and never uploaded or kept. It looks for the lines, walks from crossing to crossing, so that the photo may be turned, taken from the side, or of a page that is not flat, and then sorts the squares into groups that look the same. `play/src/importer.js` shows every step, because reading goes wrong at times: first the lines over the picture, with corners to drag if they do not fit; then each sign with what it probably means, and the chart itself, where you can change every square and see the original beside it. Squares that were hard to read are yellow. `play/src/own.js` says what can be knitted: knit, purl, a decrease and a yarn over beside it, up to 40 stitches wide. Anything else becomes a knit stitch, and you are told how many. A chart in two colours becomes knit and purl. Cables, crochet and rounds are not there. A chart gets an id from its rows and is added to `FABRICS` (`learn()`); a piece carries a copy, so it can be read when the chart has been deleted. The tests draw photos of charts themselves (`play/tools/paper-chart.js`).
- Yarns: the 8 fibres of the app's Wiki, chosen last, with a sample of the fabric on the picture. `play/src/fibres.js` says how each one looks (plies, twist, shine, hairs, fluff); `yarn.js` draws it. They are all knitted the same way, in the same two colours, those of the app or the ones you chose. The strands on the buttons (`play/yarns.webp`) are pictures of the real thing: make them again with `play/tools/yarn-pictures.js` after changing a yarn. A saved piece without a yarn is merino.
- Colours: the button with two dots, at any moment. You choose the colour of the yarn, from 15 or your own, and the game finds the second one for the rows in between: a neighbour on the colour wheel, clearly lighter or darker (`outfit()` in `play/src/colour.js`). You can choose that one too. If the two are too close they are moved apart, and a line says so. The rule is about how light they are (OKLCH, `GAP`), not about hue, so that you can always see which strand lies in front, also if you are colour-blind. The needles and the crochet hook change along when they would look like the yarn. A piece keeps its colours; the next one begins with the last ones. `play/tools/colour-sheet.js` draws all of them side by side.
- Casting on: knitted (`編織起針`) or with a long tail (`長尾起針`), chosen under the yarn and on the first card of the lesson; the game remembers which. The long tail is `play/src/longtail.js`: first the slip knot (`loop`, `dip`, `draw`, `knot`), then every loop off the thumb (`under`, `catch`, `fetch`, `snug`), with one needle. The thumb holds the tail and the forefinger the yarn from the ball, so those are drawn too, with their names for the first loops, and the two ends of the one yarn have different colours until the last loop is on. The slip knot and the first loop are shown once, and the slip knot is then undone, so that you tie it yourself. This cast-on counts as no row: you turn, and row 1 is next.
- `play/src/lesson.js`: the lesson ("跟住學" on the start screen): 6 stitches, 2 rows, about 3 minutes. Cast on, knit, pick up a stitch that the game drops on purpose, bind off. It is a normal piece that ends up on the shelf; can be left, skipped in part, and carried on later.
- Starting over: the button at the top right (`重新開始`) is there while you cast on, knit and between rows. It opens the choice of yarn, with the size and fabric you had; from there you can change those too. The piece on the needles is only put aside (`aside` in `main.js`) and stays saved until a new one is cast on, so the same button (now `繼續織`) takes you back. Once a row has been knitted (`hasRows`), the game asks before a new piece replaces it.
- Another fabric on the same piece: the button beside it (`換花樣`), but not in the lesson or once you bind off. It shows a sample of every fabric in the yarn of the piece. What has been knitted stays. The new fabric begins with this row if nothing of it has been knitted yet, otherwise with the next one; a chart always begins with a row from the front, and so does whatever comes after lace (`startOf()` and `change()` in `stitches.js`). Until then a line under the row count says what is coming, and choosing the fabric on the needles again takes it back. A piece keeps a list of the rows where another fabric begins (`parts`), and each fabric starts there with its own first row (`rowIn()`). Rows of garter stitch are lower than those of stockinette, so every row has a height of its own (`rowHeight()` in `paths.js`).
- `play/src/paths.js`: where the needles and every loop of yarn are at any instant. Plain maths, no 3D. The stitch being made is kept under tension (`tighten`), so it lies smooth round the needles.
- `play/src/pace.js`: every movement goes at an even speed, so that you can see where the yarn goes. This file is made by `node play/tools/pace.js`: run that again after changing a pose in `paths.js` (the tests tell you when). The picture follows a quick thumb at a speed that the eye can follow, and `LetGo` lets yarn come down in a moment where a needle lets go of it.
- `play/src/yarn.js`, `scene.js`: yarn, needles, light and camera. Rows alternate between two colours, and yarn behind a needle shows through it as dots, so you can tell front from back. The stitch being made is in full colour with a dark edge. The rest is a paler yarn with a thinner edge, but by day never a see-through one: without its light and shadow you cannot tell which strand lies on top.
- On a phone (up to 479px wide, the last part of `play.css`) every button is a size smaller, so the knitting gets the room. Each one has an invisible edge around it, so there is still 44px to hit. The game is played upright: a web page cannot lock the rotation, so on its side a phone shows how to turn it back (`sideways` in `main.js`), and everything waits until then.
- `play/src/backdrop.js`: the header's logo, the sky with its sun or moon, and the hills, drawn with the app's `art.js`. The day or night look is the app's own (`look.js`), so both always match.
- `play/src/guide.js`: the thin line drawn on the knitting, with a bead that runs along it when nobody touches the screen. Solid line = in front of the needles, dots = behind them. It uses the same movement as the needle or yarn it belongs to. After you have made a step three times its line stays away until you pause.
- `play/src/main.js`: the screens, touch (every step ends with a stop), turning the view and the demonstration stitch (first visit, or the `?` button). `text.js`: every word on the screen. `sound.js`: the site's sounds, plus yarn sliding while you pull it.
- `play/src/store.js`: the piece on the needles (saved after every step) and up to 24 finished pieces, in `localStorage`. Nothing leaves the device.
- `npm test` checks the rules, that sloppy thumbs still knit, and that drawn yarn never cuts through a needle or jumps.
- Open `/play/?fps` to see the frame rate on a device.

### Pattern explainer (Ref → 解讀)

Paste an English knitting or crochet pattern; an AI model explains each abbreviation and translates the pattern line by line (Traditional Chinese, or English when the app is in EN). The answer streams in as it's written, can be stopped part-way, and keeps whatever arrived if the connection drops. Patterns longer than about 25 rows are explained in parts: a Continue button picks up at the line where the last part ended.

- Frontend: `public/assets/js/features/pattern.js`
- Backend: `api/explain-pattern.js`, a Vercel Function that calls an OpenAI-compatible chat API with `fetch` and streams plain text back. No SDK, no extra dependencies.
- Words: `api/_terms.js` lists what each abbreviation is called, and only the ones in the pasted pattern are sent to the AI. `npm test` checks that they match the Reference tab, so change both together.

#### Setup (free)

Defaults to Groq's free tier (no credit card) with `qwen/qwen3.8-27b`.

1. Sign up at https://console.groq.com and create an API key.
2. In Vercel → Project → Settings → Environment Variables, add `LLM_API_KEY` with that key.
3. Redeploy.

Free-tier limits apply (see https://console.groq.com/docs/rate-limits). When they're hit, the app shows a "try again later" message.

To use another OpenAI-compatible provider, also set `LLM_BASE_URL` and `LLM_MODEL` (and `LLM_REASONING_EFFORT` if the model needs it). `ALLOWED_ORIGINS` adds extra sites allowed to call the endpoint, comma-separated.

#### Run locally

`npm run dev` (Vite) doesn't run the `/api` function. Use the Vercel CLI instead:

```bash
cp .env.example .env.local   # then paste your key into .env.local
npx vercel dev
```
