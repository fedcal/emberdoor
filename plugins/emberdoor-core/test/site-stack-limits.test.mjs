// The page how-to/check-a-stack says what each stack pack leaves out, runs and refuses (ROADMAP M104). It is written by
// hand in two languages, so this holds it to the packs: a limit added to a pack and not to the page fails here.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { loadPacks } from '../lib/packs.mjs';
import { packSources } from '../lib/plugins.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const packs = loadPacks({ sources: packSources({ pluginsDir: path.join(REPO, 'plugins') }) }).packs.filter((p) => p.kind === 'stack');

/** The text below the heading that ends with (`id`), up to the next heading. */
const sectionOf = (page, id) => page.split(/^#{2,3} /m).find((s) => s.split('\n')[0].endsWith(`(\`${id}\`)`)) ?? '';
const rowsOf = (page, id) => page.split('\n').filter((l) => l.startsWith('|') && l.split('|')[1].includes(`\`${id}\``));

/** A script that starts a tool says itself when it does not: "was not started". */
const refuses = (p) => p.stack.checks.some((c) => c.starts && /was not started/.test(fs.readFileSync(path.join(REPO, 'plugins', p.plugin, c.target), 'utf8')));

for (const loc of ['en', 'it']) {
  const page = fs.readFileSync(path.join(REPO, 'site', 'src', 'content', 'docs', loc, 'how-to', 'check-a-stack.md'), 'utf8').replace(/\r\n/g, '\n');

  test(`${loc}: every pack has its limits on the page, as many as the pack holds`, () => {
    assert.ok(packs.length > 0);
    for (const p of packs) assert.equal(sectionOf(page, p.id).split('\n').filter((l) => l.startsWith('- ')).length, p.boundary.notCovered.length, p.id);
  });

  test(`${loc}: every pack is in the table of what it starts, and in that of what it refuses when a tool waits for a check`, () => {
    for (const p of packs) assert.equal(rowsOf(page, p.id).length, p.stack.tools.some((t) => t.after) || refuses(p) ? 2 : 1, p.id);
  });
}

test('every pack says what code of the project runs, also when none does', () => {
  for (const p of packs) assert.notEqual(p.stack.runsCode, undefined, p.id);
});
