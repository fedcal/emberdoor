// The rule table of start/limits.md is generated (#167): site/scripts/gen-gates.mjs writes it from
// the gate list it renders the gate pages from, so `npm run gen:check` sees it drift.
import './fixtures/own-home.mjs';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const script = (...p) => import(pathToFileURL(path.join(REPO, 'site', 'scripts', ...p)).href);
const { GATES } = await script('gates-prose.mjs');
const { limitsRegion, fillRegion, START, END } = await script('lib', 'gates-table.mjs');
const page = (loc) => fs.readFileSync(path.join(REPO, 'site', 'src', 'content', 'docs', loc, 'start', 'limits.md'), 'utf8');

describe('start/limits rule table', () => {
  for (const loc of ['en', 'it']) {
    test(`${loc}: the committed page holds exactly what the generator renders`, () => {
      assert.equal(fillRegion(page(loc), limitsRegion(loc, GATES)), page(loc));
    });
    test(`${loc}: one row per gate`, () => {
      const rows = limitsRegion(loc, GATES).split('\n').filter((l) => l.startsWith('| [`'));
      assert.equal(rows.length, Object.keys(GATES).length);
    });
  }
  test('the Italian table has no English words for a missing override or a list', () => {
    assert.doesNotMatch(limitsRegion('it', GATES), /\| none \|| and `history-rewrite`/);
  });
  test('a hand edit inside the region is undone; a page without the markers is an error', () => {
    const doc = `before\n${START}\n| stale |\n${END}\nafter\n`;
    assert.equal(fillRegion(doc, 'fresh'), `before\n${START}\n\nfresh\n\n${END}\nafter\n`);
    assert.throws(() => fillRegion('no markers', 'x'), /markers/);
  });
});

test('a tool pattern with a space inside its brackets stays one entry in the generated catalogue', async () => {
  const { list } = await import('../../../site/scripts/lib/catalog.mjs');
  assert.deepEqual(list('Read, Edit Bash(emberdoor notice *) Bash(git log:*),Write'), ['Read', 'Edit', 'Bash(emberdoor notice *)', 'Bash(git log:*)', 'Write']);
  assert.deepEqual([list(''), list(undefined), list(['a'])], [[], [], ['a']]);
});
