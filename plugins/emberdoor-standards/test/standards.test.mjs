/** The standards catalogue and the search for withdrawn editions, through the commands a person runs. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { patternOf } from '../lib/citations.mjs';

const PLUGIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PLUGINS = path.dirname(PLUGIN);
const CLI = path.join(PLUGINS, 'emberdoor-core', 'bin', 'emberdoor.mjs');
const SEARCH = path.join(PLUGIN, 'scripts', 'find-old-editions.mjs');
const CATALOGUE = path.join(PLUGIN, 'data', 'standards.json');
const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const shipped = read(CATALOGUE).rows;
const example = read(path.join(PLUGIN, 'registers', 'standards.json')).example;
const DAY = '2026-12-24';

const made = [];
after(() => made.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

function folder(files, { git = true } = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-standards-'));
  made.push(root);
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, rel)), { recursive: true });
    fs.writeFileSync(path.join(root, rel), text);
  }
  if (git) assert.equal(spawnSync('git', ['init', '-q', root]).status, 0);
  return root;
}
const json = (r) => { try { return JSON.parse(r.stdout); } catch { throw new Error(`exit ${r.status}: ${r.stdout}${r.stderr}`); } };

function register(rows, on = DAY) {
  const root = folder({ 'rows.json': JSON.stringify({ register: 'standards', rows }) }, { git: false });
  const r = spawnSync(process.execPath, [CLI, 'register', 'check', 'standards', '--file', path.join(root, 'rows.json'), '--on', on, '--json', '--plugins-dir', PLUGINS],
    { cwd: root, encoding: 'utf8', env: { ...process.env, CLAUDE_PROJECT_DIR: root } });
  return { code: r.status, rules: json(r)[0].findings.map((f) => f.rule) };
}
function search(files, { rows = example, on = DAY, git = true, more = [] } = {}) {
  const root = folder(files, { git });
  const catalogue = path.join(folder({ 'c.json': JSON.stringify({ register: 'standards', rows }) }, { git: false }), 'c.json');
  const r = spawnSync(process.execPath, [SEARCH, '--root', root, '--catalogue', catalogue, '--on', on, '--json', ...more], { encoding: 'utf8' });
  return { ...json(r), exit: r.status };
}
const first = (over) => [{ ...example[0], ...over }, example[1]];

test('the shipped catalogue keeps its rules on the day it was read', () => {
  const r = register(shipped);
  assert.deepEqual([r.code, r.rules], [0, []]);
});

test('an entry with no source, or a source with no day, is a finding', () => {
  assert.deepEqual(register(first({ source: undefined })), { code: 1, rules: ['missing-field'] });
  const { checkedOn, ...undated } = example[0].source;
  assert.equal(checkedOn, DAY);
  assert.equal(register(first({ source: undated })).code, 1);
});

test('an edition not read again in time: on the day -> 0, one day later -> 1', () => {
  assert.equal(register(example, '2027-03-24').code, 0);
  const late = register(example, '2027-03-25');
  assert.deepEqual([late.code, [...new Set(late.rules)]], [1, ['not-read-again-in-time']]);
});

test('a status outside the list, two current editions and a law with no control are findings', () => {
  assert.equal(register(first({ status: 'certified' })).code, 1);
  assert.ok(register([example[0], { ...example[0], id: 'other', edition: '2025' }, example[1]]).rules.includes('two-current-editions'));
  assert.deepEqual(register(first({ kind: 'law' })).rules, ['law-without-control']);
});

test('every law points at controls that exist, and never says what they say', () => {
  for (const row of shipped.filter((r) => r.kind === 'law')) {
    for (const link of row.legalLinks) {
      const [pack, control] = link.split('#');
      const { controls } = read(path.join(PLUGINS, 'emberdoor-legal', 'packs', `${pack}.json`));
      assert.ok(controls.some((c) => c.controlId === control), `${row.id}: ${link}`);
    }
  }
});

test('an edition that is not the current one names the one that came after, which is current', () => {
  const byId = new Map(shipped.map((r) => [r.id, r]));
  for (const row of shipped.filter((r) => r.status !== 'current')) assert.equal(byId.get(row.replacedBy)?.status, 'current', row.id);
});

test('a file that cites a withdrawn edition -> 1, with the file, the line and the newer edition', () => {
  const r = search({ 'docs/a.md': 'One\nWe follow EXAMPLE 1:2015.\n', 'b.md': 'EXAMPLE 1:2024' });
  assert.equal(r.exit, 1);
  assert.deepEqual(r.findings.map((f) => [f.file, f.line, f.now]), [['docs/a.md', 2, 'EXAMPLE 1:2024']]);
});

test('no file cites one -> 0; a line that says it was withdrawn is listed apart', () => {
  assert.equal(search({ 'b.md': 'EXAMPLE 1:2024' }).exit, 0);
  const r = search({ 'b.md': 'EXAMPLE 1:2015 was withdrawn.', 'c.md': 'From EXAMPLE 1:2015 to EXAMPLE 1:2024.' });
  assert.deepEqual([r.exit, r.namedAsOld.length], [0, 2]);
});

test('an old edition that is not withdrawn is shown and is not a finding', () => {
  const r = search({ 'a.md': 'EXAMPLE 1:2015' }, { rows: [example[0], { ...example[1], status: 'newer-exists' }, { ...example[1], id: 'gone', edition: '1999', citedAs: ['EXAMPLE 1:1999'] }] });
  assert.deepEqual([r.exit, r.newerExists.length], [0, 1]);
});

test('--all says which file and line cites each entry, the current ones too', () => {
  const r = search({ 'a.md': 'EXAMPLE 1:2024', 'docs/b.md': '\nEXAMPLE 1:2015 was withdrawn.' }, { more: ['--all'] });
  assert.deepEqual(r.cited.map((c) => [c.id, c.file, c.line]), [['example-1-2024', 'a.md', 1], ['example-1-2015', 'docs/b.md', 2]]);
});

test('what could not be measured is 2, even with a finding', () => {
  const cites = { 'a.md': 'EXAMPLE 1:2015' };
  assert.equal(search(cites, { git: false }).exit, 2, 'not a git project');
  assert.equal(search(cites, { rows: [] }).exit, 2, 'an empty catalogue');
  assert.equal(search(cites, { rows: [example[0], { ...example[1], citedAs: [] }] }).exit, 2, 'no spelling to look for');
  assert.equal(search(cites, { more: ['--quick'] }).exit, 2, 'an unknown argument');
  const late = search(cites, { on: '2027-03-25' });
  assert.deepEqual([late.exit, late.findings.length], [2, 1], 'a catalogue that is late cannot say 0 or 1');
  const root = folder(cites);
  assert.equal(spawnSync(process.execPath, [SEARCH, '--root', root, '--catalogue', path.join(root, 'none.json')]).status, 2, 'no catalogue');
});

test('a spelling is found whole, across a line break, and not inside a longer one', () => {
  const hit = (words, text) => text.search(patternOf(words)) !== -1;
  assert.ok(hit('EX 1-B', 'see EX 1-B.'));
  assert.ok(!hit('EX 1-B', 'see EX 1-B-4'));
  assert.ok(hit('EX/Y 1:2015', 'a format (EX/Y\n1:2015)'));
  assert.ok(!hit('EX 4.0', 'EX 4.0.3'));
  assert.ok(!hit('EX 1:2015', 'EX 1:20151'));
});

test('no file of this plugin cites a withdrawn edition, apart from the catalogue itself', () => {
  const r = spawnSync(process.execPath, [SEARCH, '--root', path.dirname(PLUGINS), '--on', DAY, '--json', path.relative(path.dirname(PLUGINS), PLUGIN)], { encoding: 'utf8' });
  assert.deepEqual([r.status, json(r).findings], [0, []]);
});
