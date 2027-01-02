/** SUITE-1: the surface table, its check and its two generated pages. */
import { test } from 'node:test';
import { stateBase } from '../lib/state-folders.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  DATA_REL, COMPONENTS, DECLARED_TARGETS, readSurfaces, validateSurfaces, verdictOf, checkPlugin, checkSurfaces,
} from '../../../scripts/lib/surfaces.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const data = readSurfaces(path.join(ROOT, DATA_REL));
const copy = () => structuredClone(data);
const node = (...args) => spawnSync(process.execPath, args, { cwd: ROOT, encoding: 'utf8' });
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-surfaces-'));
const page = (locale) => fs.readFileSync(path.join(ROOT, 'site', 'src', 'content', 'docs', locale, 'reference', 'surfaces.md'), 'utf8');
const ruleRows = (locale) => page(locale).split('\n## ')[1].split('\n').filter((l) => l.startsWith('| ')).slice(1);
const SENTENCE = { en: 'Here Emberdoor advises. It does not block.', it: 'Qui Emberdoor consiglia. Non blocca.' };

test('the data covers 22 surfaces and is valid', () => {
  assert.equal(data.surfaces.length, 22);
  assert.deepEqual(validateSurfaces(data, { today: data.reviewed }).errors, []);
});

test('an entry with no source or no date is an error that names it', () => {
  const bad = copy();
  bad.surfaces[0].components.hooks.sources = [];
  delete bad.surfaces[1].components.bin.checkedOn;
  bad.surfaces[2].components.mcp.state = 'maybe';
  const { errors } = validateSurfaces(bad, { today: data.reviewed });
  assert.ok(errors.includes('cc-terminal.hooks: no source address'), errors.join('\n'));
  assert.ok(errors.includes('cc-desktop-local.bin: no checkedOn date'));
  assert.ok(errors.some((e) => e.startsWith('cc-vscode.mcp: state "maybe"')));
});

test('a cell older than the limit is due, and is not an error', () => {
  const later = validateSurfaces(data, { today: '2027-06-01' });
  assert.deepEqual(later.errors, []);
  assert.equal(later.due.length, data.surfaces.length * COMPONENTS.length);
  assert.deepEqual(validateSurfaces(data, { today: data.reviewed }).due, []);
});

test('a row says it does not block only where a page says so, in both languages', () => {
  for (const locale of ['en', 'it']) {
    const rows = ruleRows(locale);
    assert.equal(rows.length, data.surfaces.length);
    data.surfaces.forEach((s, i) => assert.equal(rows[i].includes(SENTENCE[locale]), verdictOf(s) === 'advises', `${locale} ${s.id}`));
  }
});

test('the verdict never says more than the sources', () => {
  const of = (id) => verdictOf(data.surfaces.find((s) => s.id === id));
  assert.equal(of('cc-terminal'), 'holds');
  for (const id of ['cc-remote-control', 'cc-github-actions', 'agent-sdk']) assert.equal(of(id), 'inferred', id);
  for (const id of ['chat', 'cowork']) assert.equal(of(id), 'advises', id);
  assert.equal(of('cc-desktop-wsl'), 'unavailable');
  for (const id of ['code-review', 'cc-cloud', 'cc-projects', 'claude-tag', 'unified', 'desktop-third-party', 'cc-desktop-ssh']) assert.equal(of(id), 'unknown', id);
  const third = data.surfaces.find((s) => s.id === 'desktop-third-party').components;
  assert.equal(third.skills.state, 'not-documented');
});

test('no row without a measurement says measured or supported', () => {
  for (const locale of ['en', 'it']) {
    ruleRows(locale).forEach((row, i) => {
      if (data.surfaces[i].measured === null) assert.doesNotMatch(row, /\bmeasured\b|\bsupported\b|misurat|supportat/i, `${locale} ${data.surfaces[i].id}`);
    });
  }
});

test('every measurement points at a record that exists', () => {
  for (const s of data.surfaces) if (s.measured) assert.ok(fs.existsSync(path.join(stateBase(ROOT), 'memory', 'facts', `${s.measured.record}.md`)), s.id);
});

test('the committed pages match the data, and a hand edit fails the check', () => {
  assert.equal(node('site/scripts/gen-surfaces.mjs', '--check').status, 0);
  // The edit is made in a copy of the tree the generator reads, never in the checkout.
  const at = tmp();
  for (const rel of ['site/scripts/gen-surfaces.mjs', 'site/scripts/lib/gen-util.mjs', 'site/scripts/data/surfaces-text.mjs', 'scripts/lib/surfaces.mjs', 'plugins/emberdoor-core/lib/plugins.mjs', 'plugins/emberdoor-core/lib/names.mjs', 'plugins/emberdoor-core/lib/plain-values.mjs', 'plugins/emberdoor-core/lib/renamed-rules.mjs', 'plugins/emberdoor-core/lib/safe-write.mjs', DATA_REL]) {
    fs.mkdirSync(path.dirname(path.join(at, rel)), { recursive: true });
    fs.copyFileSync(path.join(ROOT, rel), path.join(at, rel));
  }
  const gen = (...a) => spawnSync(process.execPath, [path.join(at, 'site/scripts/gen-surfaces.mjs'), ...a], { encoding: 'utf8' });
  assert.equal(gen().status, 0);
  assert.equal(gen('--check').status, 0);
  const edited = path.join(at, 'site/src/content/docs/it/reference/surfaces.md');
  fs.appendFileSync(edited, 'a hand edit\n');
  assert.equal(gen('--check').status, 1);
  fs.rmSync(at, { recursive: true, force: true });
});

test('emberdoor-core is refused by chat and Cowork because of bin/, not by Claude Code', () => {
  for (const [target, code] of [['chat', 1], ['cowork', 1], ['claude-code', 0]]) {
    const r = node('scripts/surface-check.mjs', 'plugins/emberdoor-core', '--target', target);
    assert.equal(r.status, code, `${target}: ${r.stdout}${r.stderr}`);
    if (code === 1) assert.match(r.stdout, /bin\//);
  }
});

test('a plugin with skills only is refused only where plugins are not available', () => {
  const at = tmp();
  fs.mkdirSync(path.join(at, '.claude-plugin'), { recursive: true });
  fs.mkdirSync(path.join(at, 'skills', 'one'), { recursive: true });
  fs.writeFileSync(path.join(at, '.claude-plugin', 'plugin.json'), '{"name":"one"}');
  for (const target of new Set(data.surfaces.map((s) => s.target))) {
    const expected = target === 'wsl' ? 1 : 0; // the page read says plugins are not available there at all
    assert.equal(node('scripts/surface-check.mjs', at, '--target', target).status, expected, target);
  }
  fs.rmSync(at, { recursive: true, force: true });
});

test('a folder with no plugin.json, or an unknown target, could not be checked', () => {
  const at = tmp();
  assert.equal(node('scripts/surface-check.mjs', at).status, 2);
  assert.equal(node('scripts/surface-check.mjs', 'plugins/emberdoor-core', '--target', 'nowhere').status, 2);
  fs.rmSync(at, { recursive: true, force: true });
});

test('every plugin of the repository is accepted by the declared targets', () => {
  for (const name of fs.readdirSync(path.join(ROOT, 'plugins')).filter((n) => n.startsWith('emberdoor-'))) {
    for (const target of DECLARED_TARGETS) {
      assert.deepEqual(checkPlugin(path.join(ROOT, 'plugins', name), data, target).filter((r) => r.refused.length), [], name);
    }
  }
});

test('the repository gate reports bad data by entry, and a plugin that a declared target refuses', () => {
  const at = tmp();
  fs.mkdirSync(path.join(at, 'scripts', 'data'), { recursive: true });
  fs.mkdirSync(path.join(at, 'plugins', 'one', '.claude-plugin'), { recursive: true });
  fs.writeFileSync(path.join(at, 'plugins', 'one', '.claude-plugin', 'plugin.json'), '{"name":"one"}');
  const bad = copy();
  delete bad.surfaces[0].components.hooks.checkedOn;
  fs.writeFileSync(path.join(at, DATA_REL), JSON.stringify(bad));
  assert.deepEqual(checkSurfaces(at), [`${DATA_REL}: cc-terminal.hooks: no checkedOn date`]);
  const refusing = copy();
  refusing.surfaces[0].components.hooks.state = 'refused';
  fs.mkdirSync(path.join(at, 'plugins', 'one', 'hooks'));
  fs.writeFileSync(path.join(at, 'plugins', 'one', 'hooks', 'hooks.json'), '{}');
  fs.writeFileSync(path.join(at, DATA_REL), JSON.stringify(refusing));
  assert.deepEqual(checkSurfaces(at), ['plugins/one: Claude Code, terminal refuses it (hooks)']);
  fs.rmSync(at, { recursive: true, force: true });
});
