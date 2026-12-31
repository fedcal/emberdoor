/**
 * One walker of the repository, one stack detector and one Markdown reader (ROADMAP M137).
 *
 * A Markdown reader is a file that recognises both a heading and a fenced block by patterns of its own: with the two
 * it decides what of a document is text. The only one is docs-site's `lib/markdown.mjs`; a plugin installs alone, so
 * it carries a copy, and shared-files.test.mjs keeps the copies equal. A file that looks for one mark in a line
 * (`# Recipe:`) is not a reader. The limit: two files that share the work between them are not noticed.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { after, describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { readList, sourceFiles } from '../../../scripts/lib/shared-files.mjs';
import { project, run, stored } from './inventory-helpers.mjs';
import { cleanup } from './scan-helpers.mjs';

after(cleanup);

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const READER = 'plugins/emberdoor-research/skills/docs-site/scripts/lib/markdown.mjs';
const files = [...sourceFiles(REPO)].filter(([f]) => f.startsWith('plugins/'));

const code = (text) => text.replace(/^\s*(?:\/\*|\*|\/\/).*$/gm, '');
const HEADING = /#\{\d,?\d?\}|\/\^(?:\\s[*+]| *(?:\{0,\d\})?)?#(?:\+|\\s| |\[)/;
const FENCE = /`\{3,?\}|~\{3,?\}|```|~~~/;
const reads = (text) => HEADING.test(code(text)) && FENCE.test(code(text));
/** Every relative module a script loads, itself included. */
function loaded(file, seen = new Set()) {
  if (seen.has(file)) return seen;
  seen.add(file);
  for (const m of fs.readFileSync(path.join(REPO, file), 'utf8').matchAll(/(?:from|import)\s*\(?\s*'(\.[^']+)'/g)) loaded(path.posix.join(path.posix.dirname(file), m[1]), seen);
  return seen;
}

describe('one Markdown reader', () => {
  test('no other file of a plugin recognises headings and fences by itself', () => {
    const readers = files.filter(([f, text]) => path.posix.basename(f) !== 'markdown.mjs' && reads(text)).map(([f]) => f);
    assert.deepEqual(readers, [], 'use headingOf and fenceStep of lib/markdown.mjs: copy it once into the plugin, then scripts/sync-shared.mjs keeps it');
  });

  test('every markdown.mjs under plugins/ is that reader', () => {
    const { list } = readList(REPO);
    assert.ok(list.sources[READER]);
    const own = files.find(([f]) => f === READER)[1];
    for (const [f, text] of files.filter(([f]) => path.posix.basename(f) === 'markdown.mjs')) assert.equal(text, own, f);
  });

  test('a second reader is noticed, and a search for one mark is not one', () => {
    assert.ok(reads("const H = /^ {0,3}(#{1,6})[ \\t]+/;\nconst F = /^\\s*(`{3,}|~{3,})/;\n"));
    assert.ok(reads('if (/^#+ /.test(l)) return;\nif (l.startsWith("```")) open = !open;\n'));
    assert.ok(!reads("const name = /^# Recipe: (.+)$/m;\n"));
    assert.ok(!reads('/**\n * ``` and /^#{1,6}/ in a comment\n */\n'));
  });
});

describe('one walker and one stack detector', () => {
  const NORMALISER = 'plugins/emberdoor-research/skills/docs-site/scripts/doc-normalise.mjs';
  const INVENTORY = 'plugins/emberdoor-core/lib/inventory/cli.mjs';

  test('the normaliser lists no folder: the one file it loads that can is asked for its checks only', () => {
    const text = (f) => code(fs.readFileSync(path.join(REPO, f), 'utf8'));
    const lists = [...loaded(NORMALISER)].filter((f) => /\b(?:readdir|opendir|globSync|fs\.glob)|ls-files/.test(text(f)));
    assert.deepEqual(lists, ['plugins/emberdoor-research/skills/docs-site/scripts/lib/consistency-checks.mjs']);
    for (const f of loaded(NORMALISER)) if (f !== lists[0]) assert.doesNotMatch(text(f), /\bloadTree\b/, f);
  });

  test('the inventory detects a stack that only the project declares, so it asks the detector of the gates', () => {
    const own = { id: 'invented', name: 'Invented', markers: ['invented.lock'], profile: { test: 'invented test' } };
    const root = project({ '.emberdoor/config.json': { verify: { stacks: [own] } }, 'part/invented.lock': 'x\n', 'part/a.inv': 'x\n' });
    assert.equal(run(root, 'build').code, 0);
    assert.match(JSON.stringify(stored(root).modules ?? stored(root)), /"invented"/);
    const asks = [...loaded(INVENTORY)].filter((f) => f.startsWith('plugins/emberdoor-core/lib/inventory/') && /from '\.\.\/stacks\.mjs'/.test(fs.readFileSync(path.join(REPO, f), 'utf8')));
    assert.deepEqual(asks, ['plugins/emberdoor-core/lib/inventory/stack-seam.mjs']);
  });
});
