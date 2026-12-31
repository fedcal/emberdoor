/** The second review of the converters: what is left whole, saved work, headings and the preview. */
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { cleanup, normalise, project, read, write } from './normalise-helpers.mjs';
import { CONVERTERS, attempt, restyleHeadings } from '../skills/docs-site/scripts/lib/doc-convert.mjs';

after(cleanup);
const left = (format, source) => attempt(() => CONVERTERS[format](source)).outside;

test('AsciiDoc admonitions, hard breaks and `;;` lists are left whole', () => {
  for (const s of ['NOTE: read it\n', 'WARNING: no\n', 'one +\ntwo\n', '* item +\n', 'Term;; its meaning\n']) assert.ok(left('asciidoc', s), JSON.stringify(s));
});

test('a line of dashes under a paragraph never makes a heading', () => {
  for (const format of ['org', 'mediawiki', 'asciidoc']) assert.ok(left(format, 'words\n---\n'), format);
});

test('HTML emphasis that Markdown would show as asterisks is left whole', () => {
  for (const s of ['<p>a<em> b </em>c</p>', '<p>a <em>b</p>', '<p>a</em> b</p>', '<p>a<em>(b)</em>c</p>', '<p><b></b>x</p>']) assert.ok(left('html', s), s);
  assert.equal(CONVERTERS.html('<p>a <em>b</em>, <b>c d</b>.</p>').text, 'a *b*, **c d**.\n');
});

test('a heading is never turned into a list, a quote or a shorter title', () => {
  for (const title of ['- x', '* x', '+ x', '> x', '# x', '***']) assert.ok(attempt(() => ({ t: restyleHeadings(`## ${title}\n`, 'setext') })).outside, title);
  assert.ok(attempt(() => ({ t: restyleHeadings('C #\n===\n', 'atx') })).outside);
});

const DOC = 'Title\n=====\n\ntext\n';

test('words saved between the check and the swap are not lost', async () => {
  const { apply } = await import('../skills/docs-site/scripts/doc-normalise.mjs');
  const root = project({ 'a.rst': DOC, 'b.rst': DOC });
  normalise(root, 'plan');
  let once = false;
  const rename = (from, to) => { if (!once) write(root, 'b.rst', 'WORDS SAVED MEANWHILE\n'); once = true; fs.renameSync(from, to); };
  const r = apply(root, { rename });
  assert.equal(r.code, 1);
  assert.equal(read(root, 'b.rst'), 'WORDS SAVED MEANWHILE\n');
  assert.match(r.lines.join('\n'), /b\.rst changed while the run was writing/);
  assert.deepEqual(fs.readdirSync(root).filter((f) => /\.(tmp|orig)$/.test(f)), []);
});

test('the way back quotes a name with a space', async () => {
  const { apply } = await import('../skills/docs-site/scripts/doc-normalise.mjs');
  const root = project({ 'my doc.rst': DOC, 'z.rst': DOC });
  normalise(root, 'plan');
  let n = 0;
  const rename = (from, to) => { n += 1; if (n > 1) throw Object.assign(new Error('x'), { code: 'EIO' }); fs.renameSync(from, to); };
  const said = apply(root, { rename }).lines.join('\n');
  assert.match(said, /git restore -- 'my doc\.rst'/);
  assert.match(said, /to delete: 'my doc\.md'/);
});

test('a password written as `password: value` is masked in the preview, and the preview says so', () => {
  const root = project({ 'a.rst': 'A\n=\n\n`login <https://x.invalid>`_ password: EXAMPLE-not-real\n' });
  const out = normalise(root, 'plan').out;
  assert.ok(out.includes('password:') && !out.includes('EXAMPLE-not-real'), out);
  assert.match(out, /masked/);
});

test('AsciiDoc converts a closed list only: any other mark leaves the file whole', () => {
  for (const s of ['a #marked# word\n', 'say "`this`" now\n', "say '`this`' now\n", 'a footnote:[x]\n', 'see {name}\n', 'a & b &copy; c\n', 'snake_case word\n', 'x ~low~\n', '= T\nAn Author\n', '* item #one#\n', '== Head #x#\n', 'run `a{b}`\n']) assert.ok(left('asciidoc', s), JSON.stringify(s));
  assert.equal(CONVERTERS.asciidoc('= T\n\nSee https://x.invalid/a_b and *bold*, _soft_, `snake_case` (50%).\n').text, '# T\n\nSee https://x.invalid/a_b and **bold**, *soft*, `snake_case` (50%).\n');
});

test('a password is masked however its key is written', () => {
  const lines = ['DB_PASSWORD=EXAMPLE-one', 'client_secret: EXAMPLE-two', 'password = "EXAMPLE three"', '"password": "EXAMPLE-four"', '**Password:** EXAMPLE-five', '`token`: EXAMPLE-six'];
  const root = project({ 'a.md': `${lines.join('\n---\n\n')}\n---\n`, 'b.md': '# B\n', 'c.md': '# C\n' });
  const out = normalise(root, 'plan').out;
  assert.doesNotMatch(out, /EXAMPLE|three/);
});

test('a file saved under the new name, or written into after the move aside, is kept', async () => {
  const { apply } = await import('../skills/docs-site/scripts/doc-normalise.mjs');
  for (const [save, check] of [
    [(root) => write(root, 'b.md', 'MINE\n'), (root) => assert.equal(read(root, 'b.md'), 'MINE\n')],
    [(root) => fs.appendFileSync(path.join(root, fs.readdirSync(root).find((f) => f.endsWith('.orig'))), 'MINE\n'), (root) => assert.ok(fs.readdirSync(root).some((f) => f.endsWith('.orig') && read(root, f).includes('MINE')))],
  ]) {
    const root = project({ 'a.rst': DOC, 'b.rst': DOC });
    normalise(root, 'plan');
    let once = false;
    apply(root, { rename: (from, to) => { if (!once) save(root); once = true; fs.renameSync(from, to); } });
    check(root);
  }
});

test('AsciiDoc lettered and roman lists, index terms and backtick lines are left whole', () => {
  for (const s of ['a. first\nb. second\n', 'A) first\n', 'i) first\nii) second\n', 'iv. x\n', '1) x\n', 'a ((term)) here\n', '(((term)))\n', '```\ncode\n```\n']) assert.ok(left('asciidoc', s), JSON.stringify(s));
  assert.equal(CONVERTERS.asciidoc('1. one\n2. two\n').text, '1. one\n2. two\n');
});

test('the value is masked after `:=`, `=>`, `==` and `Bearer`, and past a comma or a semicolon', () => {
  const lines = ['token := EXAMPLE-a', 'secret => EXAMPLE-b', 'password == EXAMPLE-c', 'token: Bearer EXAMPLE-d', 'Authorization: Bearer EXAMPLE-e', 'password=x,EXAMPLE-f;EXAMPLE-g'];
  const root = project({ 'a.md': `${lines.join('\n---\n\n')}\n---\n`, 'b.md': '# B\n', 'c.md': '# C\n' });
  const out = normalise(root, 'plan').out;
  assert.match(out, /masked/);
  assert.doesNotMatch(out, /EXAMPLE/);
});
