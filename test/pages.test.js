// How the three pages lead to each other: the front page (/), the toolkit (/app/) and the game (/play/).
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const pages = { '/': read('index.html'), '/app/': read('app/index.html'), '/play/': read('play/index.html') };
const link = (html, id) => html.match(new RegExp(`<a[^>]*id="${id}"[^>]*>`))?.[0] ?? '';

test('the game leads back to the front page, not to the toolkit', () => {
  assert.match(link(pages['/play/'], 'back'), /href="\/" data-back/);
  assert.doesNotMatch(pages['/play/'], /href="\/app\//);
});

test('the toolkit leads to the front page from its logo', () => {
  assert.match(link(pages['/app/'], 'logoLink'), /href="\/" data-back/);
});

test('the front page leads to both', () => {
  assert.match(pages['/'], /<a[^>]*href="\/app\/"/);
  assert.match(pages['/'], /<a[^>]*href="\/play\/"/);
});

test('every page can be turned to: pages.js before the first drawing, pages.css with it', () => {
  for (const [path, html] of Object.entries(pages)) {
    const head = html.split('</head>')[0];
    assert.match(head, /<script src="\/assets\/js\/pages\.js"><\/script>/, path);
    assert.match(head, /href="\/assets\/css\/pages\.css"/, path);
  }
});
