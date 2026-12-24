// The layout that the site makes from plain Markdown (site/src/lib/compose.mjs), and one figure it shows.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { sections, tableToCards, cards } from '../../../site/src/lib/compose.mjs';

const h2 = (id, text) => `<div class="sl-heading-wrapper level-h2"><h2 id="${id}">${text}</h2><a class="sl-anchor-link" href="#${id}"></a></div>`;

test('each second-level heading opens a section, and no text is lost', () => {
  const html = `<p>before</p>${h2('a', 'A')}<ul><li>one</li></ul>${h2('b', 'B')}<p>text</p>${h2('c', 'C')}<p><strong>For:</strong> x</p><p><strong>Not:</strong> y</p>${h2('d', 'D')}<p>x</p><pre>y</pre>`;
  const out = sections(html);
  assert.deepEqual([...out.matchAll(/<section class="([^"]*)">/g)].map((m) => m[1]), [
    'section section--bare', 'section section--short', 'section section--points', 'section',
  ]);
  assert.equal(out.replace(/<\/?section[^>]*>/g, ''), html);
  assert.ok(out.startsWith('<p>before</p>'));
});

test('a page without second-level headings is returned as it is', () => {
  assert.equal(sections('<p>x</p>'), '<p>x</p>');
});

test('a table of links becomes cards that keep every cell and its column name', () => {
  const table = '<table><thead><tr><th>Plugin</th><th>Purpose</th><th>Agents</th></tr></thead><tbody><tr><td><a href="/p/">p</a></td><td>Does it</td><td>4</td></tr></tbody></table>';
  const out = tableToCards(table);
  assert.doesNotMatch(out, /<table/);
  for (const part of ['href="/p/"', 'Does it', 'Agents', '4']) assert.ok(out.includes(part), part);
});

test('any other table stays a table', () => {
  const table = '<table><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td>x</td><td>y</td></tr></tbody></table>';
  assert.equal(tableToCards(table), table);
  assert.equal(cards(table), table);
});

test('the home page never says that zero gates are enforced', () => {
  const status = JSON.parse(readFileSync(new URL('../../../site/src/data/project-status.json', import.meta.url), 'utf8'));
  assert.ok(status.gates > 0);
});
