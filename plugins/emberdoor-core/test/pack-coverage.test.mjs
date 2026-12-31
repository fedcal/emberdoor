/** A country with no pack is said to be not covered, never passed over (ROADMAP M112, REQ-CONS-FIN-009). */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { coverage } from '../lib/pack-coverage.mjs';

const CORE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCRIPT = path.join(CORE, 'scripts', 'pack-coverage.mjs');
const PLUGINS = path.join(CORE, 'test', 'fixtures', 'packs', 'plugins');
const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'coverage-')));
after(() => fs.rmSync(root, { recursive: true, force: true }));
const run = (...args) => { const r = spawnSync(process.execPath, [SCRIPT, ...args], { cwd: root, encoding: 'utf8', timeout: 30_000 }); return { code: r.status, text: `${r.stdout}${r.stderr}` }; };
const tax = (list, ...more) => run('--kind', 'tax', '--jurisdictions', list, '--plugins-dir', PLUGINS, ...more);

test('a country with a pack is 0, one without is 2 and named, and one does not hide the other', () => {
  const it = tax('IT');
  assert.equal(it.code, 0, it.text);
  assert.match(it.text, /IT {2}has the pack tax\/it/);
  const none = tax('IN');
  assert.equal(none.code, 2);
  assert.match(none.text, /no tax pack for IN/);
  const asked = JSON.parse(run('--kind', 'tax', '--jurisdictions', 'IN,IT', '--plugins-dir', PLUGINS, '--json').text).rows;
  assert.ok(asked[0].questions.length >= 4 && asked[0].questions.every((q) => q.includes('IN') && q.endsWith('?')), 'questions for an adviser there, and no analysis');
  assert.equal(asked[1].questions, undefined);
  assert.match(none.text, /ask an adviser in IN: Which/);
  const both = tax('IT,IN');
  assert.equal(both.code, 2);
  assert.match(both.text, /IT {2}has the pack/);
  assert.match(both.text, /could not measure: no tax pack for IN/);
});

test('a pack that is installed and switched off is that, and not a pack that does not exist', () => {
  const dir = path.join(root, 'off');
  fs.mkdirSync(path.join(dir, '.claude'), { recursive: true });
  fs.writeFileSync(path.join(dir, '.claude', 'settings.json'), JSON.stringify({ enabledPlugins: { 'emberdoor-legal@emberdoor': false } }));
  const r = spawnSync(process.execPath, [SCRIPT, '--kind', 'jurisdiction', '--jurisdictions', 'EU,ZW'], { cwd: dir, encoding: 'utf8', timeout: 30_000, env: { ...process.env, HOME: dir, USERPROFILE: dir, CLAUDE_PROJECT_DIR: dir, EMBERDOOR_PROJECT_DIR: dir } });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /EU: the plugin emberdoor-legal has one and is not enabled/);
  assert.match(r.stderr, /no jurisdiction pack for ZW: none of its rules was checked/);
});

test('the pack of the Union is not the pack of a member, and a pack of another kind does not count', () => {
  const de = tax('DE');
  assert.equal(de.code, 2);
  assert.match(de.text, /no tax pack for DE/);
  assert.doesNotMatch(de.text, /has the pack/);
  assert.equal(run('--kind', 'standard', '--jurisdictions', 'IT', '--plugins-dir', PLUGINS).code, 2);
});

test('a pack that had to be read again is a failure that names it, and one with no such day says so', () => {
  const loaded = (readAgainBy) => ({ problems: [], packs: [{ key: 'tax/in-tax', id: 'in-tax', kind: 'tax', controls: [], subdivisions: [], appliesWhen: null, data: readAgainBy ? { readAgainBy } : null }] });
  const ask = (l, on = '2026-12-31') => coverage({ kind: 'tax', jurisdictions: ['IN'], on, loaded: l });
  assert.equal(ask(loaded({ 'in-tax': '2026-12-31' })).code, 0, 'the last day still counts');
  const old = ask(loaded({ 'in-tax': '2026-12-30' }));
  assert.equal(old.code, 1);
  assert.equal(old.rows[0].state, 'expired');
  assert.match(old.rows[0].message, /in-tax.*2026-12-30/);
  assert.match(ask(loaded(null)).rows[0].message, /does not say when/);
  const child = { ...loaded({ 'in-tax': '2027-12-31' }).packs[0], parent: 'base' };
  const base = { ...child, key: 'tax/base', id: 'base', parent: null, data: { readAgainBy: { base: '2026-01-01' } } };
  assert.match(ask({ problems: [], packs: [child, base] }).rows[0].message, /tax\/base/, 'the rules it takes from another pack are as old as that pack');
});

test('the names people use for one country lead to the same pack, and the gap can go into a workpaper', () => {
  const uk = { problems: [], packs: [{ key: 'tax/uk-tax', id: 'uk-tax', kind: 'tax', controls: [], subdivisions: [], appliesWhen: null, data: null }] };
  for (const name of ['GB', 'uk', ' Uk ']) assert.equal(coverage({ kind: 'tax', jurisdictions: [name], on: '2026-12-31', loaded: uk }).code, 0, name);
  const r = JSON.parse(tax('IN', '--json').text);
  assert.equal(r.rows[0].state, 'not-covered');
  assert.match(r.rows[0].limitation, /IN.*adviser/);
});

test('a pack that names a country only to leave it out is not a pack for it', () => {
  const not = { problems: [], packs: [{ key: 'tax/x', id: 'x', kind: 'tax', controls: [], subdivisions: [], appliesWhen: { noneOf: ['markets.it'] }, data: null }] };
  assert.equal(coverage({ kind: 'tax', jurisdictions: ['IT'], on: '2026-12-31', loaded: not }).code, 2);
});

test('a jurisdiction pack covers a country its controls name', () => {
  const real = run('--kind', 'jurisdiction', '--jurisdictions', 'JP,CH', '--plugins-dir', path.resolve(CORE, '..'));
  assert.equal(real.code, 2);
  assert.match(real.text, /JP {2}has the pack/);
  assert.match(real.text, /no jurisdiction pack for CH/);
});

test('a broken pack is said, and nothing asked is not an answer', () => {
  const broken = coverage({ kind: 'tax', jurisdictions: ['IT'], on: '2026-12-31', loaded: { packs: [], problems: [{ file: '/x/it-tax.json', level: 'error', message: 'unparseable JSON' }] } });
  assert.equal(broken.code, 2);
  assert.match(broken.rows[0].message, /it-tax.*cannot be used/);
  assert.equal(run().code, 2);
  assert.equal(tax('').code, 2);
  assert.equal(tax('Italy').code, 2);
  assert.equal(run('--kind', 'weather', '--jurisdictions', 'IT').code, 2);
  assert.equal(tax('IT', '--what').code, 2);
});
