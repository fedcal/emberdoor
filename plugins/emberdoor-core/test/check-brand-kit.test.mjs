// scripts/check-brand-kit.mjs: the exit codes, on a small kit.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test, { after } from 'node:test';
import { fileURLToPath } from 'node:url';

import { digestOf, hashOf, pressReport } from '../../../scripts/lib/press-texts.mjs';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'scripts', 'check-brand-kit.mjs');
const ROW = { path: 'kit/', author: 'A. Person', source: 'drawn for this kit', licence: 'CC-BY-4.0', uses: ['press'], madeWithModel: 'not stated' };

const PAGE = (text) => `---\ntitle: "Press"\ndescription: "Words."\nsidebar:\n  order: 9\n---\n\n## Descriptions\n\n${text}\n`;
const ROADMAP = '#### M156 · Release · x\n\n- [ ] *Script.* A forced failure returns.\n- [x] *Script.* It is done.\n\n### 5.25 End\n';
const OPEN = [{ milestone: 'M156', box: '*Script.* A forced failure', en: ['rolls? back'], it: ['torna indietro'] }];
const EXISTS = { kind: 'exists', shown: 'LICENSE' };
const HEADING = { kind: 'none', is: 'heading' };
const entry = (lang, text, says) => ({ lang, hash: hashOf(text), text, says });
const base = ['en', 'it'].flatMap((lang) => [entry(lang, 'Press', [HEADING]), entry(lang, 'Words.', [EXISTS]), entry(lang, 'Descriptions', [HEADING])]);
const READERS = { kindsGiven: { by: 'Ann', on: '2026-12-31' }, confirmedBy: 'Bob' };

/** `more` are entries for the text of the page; the confirmation is bound to the entries unless `file` says otherwise. */
function check(rows, { manifest = { files: [{ path: 'logo/mark.svg' }, { path: 'press/sheet.html' }] }, en = '', it = '', more = [], file = {}, roadmap = ROADMAP, pages = true } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kit-'));
  after(() => fs.rmSync(root, { recursive: true, force: true }));
  const put = (rel, text) => { fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); fs.writeFileSync(path.join(root, rel), text); };
  if (manifest) put('brand/kit/manifest.json', JSON.stringify(manifest));
  if (rows) put('brand/asset-rights.json', JSON.stringify({ rows }));
  const sentences = [...base, ...more];
  put('brand/press-sentences.json', JSON.stringify({ kindsGiven: READERS.kindsGiven, confirmed: { by: READERS.confirmedBy, on: '2026-12-31', digest: digestOf(sentences) }, sentences, ...file }));
  put('brand/press-open.json', JSON.stringify({ capabilities: OPEN }));
  put('LICENSE', 'text');
  if (roadmap) put('ROADMAP.md', roadmap);
  if (pages) for (const [lang, text] of [['en', en], ['it', it]]) put(`site/src/content/docs/${lang}/project/press.md`, PAGE(text));
  return spawnSync(process.execPath, [SCRIPT, '--root', root], { encoding: 'utf8' });
}

test('a complete row for every picture is 0, and text files need none', () => {
  const r = check([ROW]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /^1 files, 0 problems/m);
});

test('no row, a row with a gap, or a licence that does not allow the use is 1', () => {
  for (const [rows, said] of [
    [null, /logo\/mark\.svg: no row/],
    [[{ ...ROW, author: '' }], /no author/],
    [[{ ...ROW, madeWithModel: 'maybe' }], /madeWithModel/],
    [[{ ...ROW, uses: ['social'] }], /does not allow the use/],
  ]) {
    const r = check(rows);
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stdout, said);
  }
});

test('a kit that cannot be read is 2', () => {
  assert.equal(check([ROW], { manifest: null }).status, 2);
  assert.equal(check([ROW], { manifest: { files: [] } }).status, 2);
});

const says = (options, code, words) => {
  const r = check([ROW], options);
  assert.equal(r.status, code, `${JSON.stringify(options)}\n${r.stdout}${r.stderr}`);
  if (words) assert.match(r.stdout, words);
  return r.stdout;
};
const NUMBER = { kind: 'number', source: { path: 'LICENSE', checkedOn: '2026-12-31' } };

test('a sentence with no entry is 1, whatever its words are, and with one it is 0', () => {
  for (const text of ['Three thousand teams use it.', 'The safest framework.', 'The desktop app is here.', 'It works on 120 projects.', '“It changed how our whole team works” — Ada Rossi', 'A quiet sentence.']) {
    says({ en: text }, 1, /press\.md:10: no entry/);
    says({ en: text, more: [entry('en', text, [EXISTS])] }, 0);
  }
  says({ it: 'Nessun altro strumento lo fa.' }, 1, /it\/project\/press\.md:10: no entry/);
  says({ it: 'Free.', more: [entry('en', 'Free.', [EXISTS])] }, 1, /it\/project/);
});

test('a changed sentence loses its entry, down to one character', () => {
  const more = [entry('en', 'It checks some rules.', [EXISTS])];
  says({ en: 'It checks some rules.', more }, 0);
  for (const en of ['It checks all rules.', 'It checks some rules!', 'It checks some rules. All of them.']) says({ en, more }, 1, /no entry/);
  says({ en: 'It checks some rules.', more: [{ ...more[0], text: 'It checks some rules!' }] }, 1, /hash is not that of the text/);
  says({ en: 'It checks some rules.', more: [...more, ...more] }, 1, /second entry/);
});

test('every place of the page is read: list, quote, heading, table, title, caption, picture', () => {
  for (const [en, line] of [['- the safest one;', 10], ['> The safest one.', 10], ['### The safest one', 10], ['1. The safest one', 10], ['| The safest | one |\n| --- | --- |', 10], ['| A | B |\n| --- | --- |\n| The safest | one |', 12],
    ['<figure><img alt="The safest one"><figcaption></figcaption></figure>', 10], ['<p>The safest one</p>', 10], ['[The safest one](https://example.com)', 10], ['**The safest** one', 10]]) {
    const more = [entry('en', 'A | B', [HEADING])];
    says({ en, more }, 1, new RegExp(`press\\.md:${line}: no entry in brand/press-sentences\\.json for "[Tt]he safest`));
  }
});

test('"exists" needs a page or file that is there, and that is not this text itself', () => {
  const on = (shown) => ({ en: 'It stops.', more: [entry('en', 'It stops.', [{ kind: 'exists', shown }])] });
  says(on('LICENSE'), 0);
  says(on('gone.md'), 1, /gone\.md does not exist/);
  for (const shown of [undefined, '', '../LICENSE', '/etc/hosts']) says(on(shown), 1, /needs `shown`/);
  says(on('site/src/content/docs/en/project/press.md'), 1, /shows nothing/);
});

test('a number, a quotation or a comparison needs a source that exists and the day it was read', () => {
  const on = (say) => ({ en: 'It is safer.', more: [entry('en', 'It is safer.', [say])] });
  for (const kind of ['number', 'quotation', 'comparison']) {
    says(on({ ...NUMBER, kind }), 0);
    says(on({ kind, source: { path: 'gone.md', checkedOn: '2026-12-31' } }), 1, /gone\.md does not exist/);
    says(on({ kind, source: { path: 'LICENSE' } }), 1, /checkedOn/);
    says(on({ kind }), 1, /no source/);
    says(on({ kind, source: { path: 'brand/source/press.mjs', checkedOn: '2026-12-31' } }), 1, /no source/);
  }
});

test('"not yet" names a box that is open, and is wrong once the box is ticked', () => {
  const on = (say, roadmap = ROADMAP) => ({ en: 'It will roll back.', roadmap, more: [entry('en', 'It will roll back.', [{ kind: 'not-yet', ...say }])] });
  const box = '*Script.* A forced';
  says(on({ roadmap: 'M156', box }), 0);
  says(on({ roadmap: 'M156', box }, ROADMAP.replace('- [ ]', '- [x]')), 1, /box of M156 is ticked/);
  for (const say of [{ roadmap: 'M156', box: '*Script.*' }, { roadmap: 'M156' }, { roadmap: 'M157', box }]) says(on(say), 1, /boxes of M15/);
});

test('a sentence that states no fact is a heading, a request or a permission, and nothing else', () => {
  const on = (say, en = 'Ask first.') => ({ en, more: [entry('en', en.replace('### ', ''), [say])] });
  says(on({ kind: 'none', is: 'request' }), 0);
  says(on(HEADING, '### Colours'), 0);
  says(on(HEADING), 1, /not a heading/);
  says(on({ kind: 'none' }), 1, /needs `is`/);
  says(on({ kind: 'fine' }), 1, /unknown kind "fine"/);
  says({ en: 'Ask first.', more: [entry('en', 'Ask first.', [])] }, 1, /`says` is empty/);
  says(on({ kind: 'none', is: 'waiting' }), 2, /not measured: .*waits for something/);
});

test('the kinds count once somebody other than their author has confirmed these entries', () => {
  const digest = digestOf(base);
  says({ file: { confirmed: null } }, 2, /nobody but their author.*digest: [0-9a-f]{64}\n[\s\S]*kinds given by Ann on 2026-12-31/);
  says({ file: { confirmed: { by: 'ann ', on: '2026-12-31', digest } } }, 2, /cannot confirm them/);
  says({ file: { confirmed: { by: 'Bob', on: '2026-12-31', digest: 'other' } } }, 2, /changed after Bob confirmed/);
  says({ file: { kindsGiven: null } }, 1, /who gave the kinds/);
  says({}, 0, /kinds given by Ann on 2026-12-31; confirmed by Bob on 2026-12-31/);
});

test('in a table with a source column the figures may change, the words may not, and the source exists', () => {
  const table = (value, link = '[`LICENSE`](https://github.com/a/b/blob/main/LICENSE)', date = '1 May 2026') => `| Fact | Value | Date | Source |\n| --- | --- | --- | --- |\n| Plugins | ${value} | ${date} | ${link} |`;
  const more = [entry('en', 'Fact | Value | Date | Source', [HEADING]), entry('en', 'Plugins | # stable | (date) | LICENSE', [NUMBER])];
  says({ en: table('35 stable'), more }, 0);
  says({ en: table('36 stable', undefined, '2 June 2027'), more }, 0);
  says({ en: table('35 of the safest'), more }, 1, /no entry/);
  says({ en: table('35 stable', '[`LICENSE`](https://github.com/a/b/blob/main/gone.md)'), more }, 1, /gone\.md does not exist/);
  says({ en: table('35 stable', '`LICENSE`'), more }, 1, /row has no source/);
});

test('words that look like another kind are a hint, and change no exit code', () => {
  const on = (en) => says({ en, more: [entry('en', en, [EXISTS])] }, 0);
  assert.match(on('It has 120 users.'), /hint, look again: .*figure/);
  assert.match(on('It is safer than others.'), /hint, look again: .*compares/);
  assert.match(on('It rolls back by itself.'), /hint, look again: .*M156/);
  assert.doesNotMatch(on('A quiet sentence.'), /hint/);
});

test('what cannot be read is 2, never clean, and a finding beside it is 1', () => {
  says({ pages: false }, 2, /press\.md: cannot be read/);
  says({ roadmap: null }, 2, /ROADMAP/);
  says({ roadmap: null, en: 'New.' }, 1, /ROADMAP/);
  says({ file: { sentences: {} } }, 1, /not a list/);
});

test('this repository: every sentence has an entry, apart from the one that its source denies', () => {
  const root = path.join(path.dirname(SCRIPT), '..');
  const found = pressReport(root);
  // The sheet says that the app was tried only on a Mac, and desktop/README.md names Ubuntu too. An approved text
  // changes with the yes of the maintainer; this row then gets its entry and the list is empty.
  assert.deepEqual(found.findings.map((f) => /^no entry .* for "(Desktop app|App desktop) \|/.test(f.message)), [true, true], JSON.stringify(found.findings));
  assert.match(fs.readFileSync(path.join(root, 'desktop/README.md'), 'utf8'), /Ubuntu/);
});
