// ROADMAP M178: a store entry is within the limit of each field, in both languages, names the programs needed
// at its start, has no placeholder and no claim without a source; an old limit is not trusted.
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCRIPT = path.join(HERE, '..', '..', 'scripts', 'check-listing.mjs');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-listing-'));
after(() => fs.rmSync(dir, { recursive: true, force: true }));

const good = (opening) => ({ packageName: 'Example', shortDescription: 'A window on your project.', description: `${opening}\n\nMore words.` });
const entry = () => ({
  en: good('Needs git, Node.js and Claude Code.'),
  it: good('Richiede git, Node.js e Claude Code.'),
});

function run(winget, { on = '2027-01-15', listing } = {}) {
  const file = path.join(dir, 'listing.json');
  fs.writeFileSync(file, listing ?? JSON.stringify({ entries: { winget } }));
  return spawnSync(process.execPath, [SCRIPT, '--listing', file, '--on', on], { encoding: 'utf8' });
}

/** The exit code and output of an entry with one change to its English text. */
const changed = (patch) => { const e = entry(); e.en = { ...e.en, ...patch }; return run(e); };

test('a complete entry in both languages passes', () => {
  const r = run(entry());
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /2 entry texts read, 0 faults, 0 not measured/);
});

test('each fault exits 1 and is named', () => {
  for (const [patch, said] of [
    [{ shortDescription: 'x'.repeat(257) }, /257 characters, at most 256/],
    [{ tags: Array.from({ length: 17 }, () => 'a') }, /17 items, at most 16/],
    [{ description: 'A window.\n\nNeeds git, Node.js and Claude Code.' }, /first paragraph does not name git/],
    [{ shortDescription: 'TODO write this' }, /placeholder "TODO"/],
    [{ shortDescription: 'Open {name} now' }, /placeholder "\{name\}"/],
    [{ shortDescription: 'The fastest window.' }, /"fastest" is a claim with no source/],
    [{ shortDescription: 'Tre volte più veloce.' }, /"più" is a claim with no source/],
    [{ shortDescription: 'Used by 12.000 people.' }, /"1" is a claim with no source/],
    [{ packageName: undefined }, /packageName: is missing/],
  ]) {
    const r = changed(patch);
    assert.equal(r.status, 1, `${JSON.stringify(patch).slice(0, 60)}\n${r.stdout}`);
    assert.match(r.stdout, said);
  }
  assert.match(run({ en: entry().en }).stdout, /winget\.it: the entry has no text in this language/);
});

test('what the review found: holes, claims, sources, negations and other languages', () => {
  for (const text of ['To be confirmed', 'Da completare', 'Insert text here', 'Hello %s', 'Award-winning window', 'Number one',
    'Trusted by thousands', 'Garantisce la sicurezza', 'The only window', 'La prima finestra']) {
    assert.equal(changed({ shortDescription: text }).status, 1, text);
  }
  for (const text of ['First, open a project', 'Prima apri un progetto', 'It reads only your files', 'Needs Node.js 22']) {
    assert.equal(changed({ shortDescription: text }).status, 0, text);
  }
  assert.equal(changed({ shortDescription: 'The best one', sources: { shortDescription: ['https://'] } }).status, 1);
  assert.match(changed({ description: 'You do not need git, Node.js or Claude Code.' }).stdout, /does not name git/);
  const three = entry();
  assert.equal(run({ ...three, fr: three.en }).status, 2);
});

test('a claim with a source passes', () => {
  assert.equal(changed({ shortDescription: 'Shows 31 plugins.', sources: { shortDescription: ['https://example.com/count'] } }).status, 0);
});

test('a limit read too long ago, no listing, or an unknown field exits 2', () => {
  assert.equal(run(entry(), { on: '2027-04-01' }).status, 2);
  assert.equal(run(entry(), { listing: '{"entries":{}}' }).status, 2);
  assert.equal(run(entry(), { listing: 'not json' }).status, 2);
  assert.equal(changed({ subtitle: 'Words' }).status, 2);
  assert.equal(spawnSync(process.execPath, [SCRIPT, '--listing', path.join(dir, 'none.json')]).status, 2);
});
