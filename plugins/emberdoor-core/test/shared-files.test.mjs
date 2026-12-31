/**
 * A plugin installs alone, so it carries its own copy of a shared file. A fix made in one place must
 * reach every copy: this finds the copies by itself and fails when one differs (scripts/sync-shared.mjs).
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { LIST, readList, sharedProblems, sourceFiles } from '../../../scripts/lib/shared-files.mjs';
import { spawnSync } from './bounded-spawn.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const SYNC = path.join(REPO, 'scripts', 'sync-shared.mjs');
const { list } = readList(REPO);
const files = sourceFiles(REPO);
const p = (rel) => `plugins/emberdoor-${rel}`;
const NOTE = '\n// a change nobody noticed\n';
/** The problems of the repository after one file got another text. */
const changed = (file, text = files.get(file) + NOTE) => sharedProblems(new Map([...files, [file, text]]), list);
const at = (problems) => problems.map((x) => x.file);

describe('the copies in this repository', () => {
  test('every one is the same as its source', () => {
    assert.deepEqual(sharedProblems(files, list), []);
  });

  // The review of 2026-12-31 changed these one at a time and every test stayed green. The two of
  // the research plugin come with 0.4.1: they are added here as they will arrive.
  const UNNOTICED = [
    'research/lib/safe-git.mjs', 'research/scripts/win-spawn.mjs',
    'marketing/lib/csv.mjs', 'research/lib/csv.mjs', 'sales/lib/csv.mjs', 'support/lib/csv.mjs',
    'economics/lib/kernel.mjs', 'economics/lib/kernel-live.mjs', 'tax/lib/kernel-live.mjs', 'mobile/lib/names.mjs', 'standards/lib/names.mjs',
    'mobile/lib/state-folders.mjs', 'standards/lib/state-folders.mjs',
  ].map(p);

  for (const file of UNNOTICED) {
    test(`a change to ${file} is noticed`, () => {
      const source = files.get(file) ?? files.get(file.replace('-research/', '-core/'));
      assert.ok(source, file);
      assert.deepEqual(changed(file, source), [], 'the same text is a good copy');
      const found = changed(file);
      // A change to the source shows at each of its copies, and the message names the source.
      assert.ok(found.some((x) => x.file === file || x.source === file), JSON.stringify(found));
    });
  }

  test('a change to any copy is noticed, not only to those twelve', () => {
    const copies = Object.keys(list.sources).flatMap((source) => [...files.keys()]
      .filter((f) => f !== source && path.posix.basename(f) === path.posix.basename(source) && !list.namesakes[f]));
    assert.ok(copies.length > 60, String(copies.length));
    for (const f of copies) assert.deepEqual(at(changed(f)), [f]);
  });
});

describe('what the check finds without being told', () => {
  const body = Array.from({ length: 20 }, (_, i) => `export const part${i} = ${i};`).join('\n');
  const tree = (extra) => new Map([[p('core/lib/a.mjs'), body], [p('sales/lib/a.mjs'), body], ...Object.entries(extra)]);
  const known = { sources: { [p('core/lib/a.mjs')]: 'why' }, namesakes: {} };

  test('a new copy of a listed file that is already different', () => {
    assert.deepEqual(at(sharedProblems(tree({ [p('new/scripts/a.mjs')]: `${body}\nmore` }), known)), [p('new/scripts/a.mjs')]);
  });

  test('two files with one name and nearly one text that nobody listed', () => {
    const found = sharedProblems(tree({ [p('x/lib/b.mjs')]: body, [p('y/lib/b.mjs')]: `${body}\nmore` }), known);
    assert.equal(found.length, 1);
    assert.match(found[0].message, /shared-files\.json/);
  });

  test('two files that share only a name are left alone, and a listed name needs a word', () => {
    const other = 'export const entirely = "another thing";';
    assert.deepEqual(sharedProblems(tree({ [p('x/lib/b.mjs')]: body, [p('y/lib/b.mjs')]: other }), known), []);
    const same = tree({ [p('x/lib/a.mjs')]: other });
    assert.match(sharedProblems(same, known)[0].message, /namesakes/);
    assert.deepEqual(sharedProblems(same, { ...known, namesakes: { [p('x/lib/a.mjs')]: 'another job' } }), []);
  });

  test('a copy that a file imports and that is not there', () => {
    const asks = (from) => tree({ [p('new/scripts/run.mjs')]: `import { part1 } from '${from}';` });
    const [found, ...rest] = sharedProblems(asks('../lib/a.mjs'), known);
    assert.deepEqual([found?.file, found?.source, rest], [p('new/lib/a.mjs'), p('core/lib/a.mjs'), []]);
    assert.match(found.message, /missing.*new\/scripts\/run\.mjs/);
    assert.deepEqual(sharedProblems(asks('../lib/other.mjs'), known), [], 'only a listed file can be copied');
    assert.deepEqual(sharedProblems(asks('../../emberdoor-sales/lib/a.mjs'), known), []);
  });

  test('a list that names a file which is gone, or two sources of one name', () => {
    assert.match(sharedProblems(tree({}), { sources: { ...known.sources, [p('core/lib/gone.mjs')]: 'why' }, namesakes: {} })[0].message, /does not exist/);
    assert.match(sharedProblems(tree({}), { ...known, namesakes: { [p('gone/lib/a.mjs')]: 'why' } })[0].message, /does not exist/);
    assert.match(sharedProblems(tree({}), { sources: { ...known.sources, [p('sales/lib/a.mjs')]: 'why' }, namesakes: {} })[0].message, /two sources/);
  });
});

describe('scripts/sync-shared.mjs', () => {
  const roots = [];
  after(() => roots.forEach((r) => fs.rmSync(r, { recursive: true, force: true })));
  const text = Array.from({ length: 20 }, (_, i) => `// line ${i} of the shared file`).join('\n');
  const make = (copy, listed = { sources: { [p('core/lib/a.mjs')]: 'why' }, namesakes: {} }) => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'shared-'));
    roots.push(root);
    const put = (rel, body) => { fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true }); fs.writeFileSync(path.join(root, rel), body); };
    put(p('core/lib/a.mjs'), text);
    put(p('sales/lib/a.mjs'), copy);
    if (listed) put(LIST, JSON.stringify(listed));
    return root;
  };
  const sync = (root, ...args) => spawnSync(process.execPath, [SYNC, '--root', root, ...args], { encoding: 'utf8' });
  const read = (root) => fs.readFileSync(path.join(root, p('sales/lib/a.mjs')), 'utf8');

  test('--check: 0 when equal, 1 and nothing written when not; without it the copy is rewritten', () => {
    assert.equal(sync(make(text), '--check').status, 0);
    const root = make(`${text}\nold`);
    const r = sync(root, '--check');
    assert.equal(r.status, 1);
    assert.match(r.stdout, /emberdoor-sales\/lib\/a\.mjs/);
    assert.equal(read(root), `${text}\nold`);
    assert.equal(sync(root).status, 0);
    assert.equal(read(root), text);
  });

  test('a missing copy: 1 with --check and nothing made; without it the copy is made', () => {
    const root = make(text);
    const asks = path.join(root, p('new/scripts/run.mjs'));
    fs.mkdirSync(path.dirname(asks), { recursive: true });
    fs.writeFileSync(asks, "import '../lib/a.mjs';\n");
    const made = path.join(root, p('new/lib/a.mjs'));
    const r = sync(root, '--check');
    assert.deepEqual([r.status, fs.existsSync(made)], [1, false], r.stdout);
    assert.match(r.stdout, /emberdoor-new\/lib\/a\.mjs: is missing/);
    assert.equal(sync(root).status, 0);
    assert.equal(fs.readFileSync(made, 'utf8'), text);
  });

  test('a file that only shares the name is never overwritten', () => {
    const root = make('// my own work');
    const r = sync(root);
    assert.equal(r.status, 1, r.stdout);
    assert.equal(read(root), '// my own work');
  });

  test('no list, or an argument nobody knows: 2, nothing was checked', () => {
    assert.equal(sync(make(text, null), '--check').status, 2);
    assert.equal(sync(make(text), '--chek').status, 2);
  });
});
