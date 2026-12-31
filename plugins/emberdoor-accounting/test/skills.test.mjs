/** The skills keep-journal and close-period: what they say, and the descriptions they rest on. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

import { kernel } from '../lib/kernel.mjs';
import { PLUGIN, month } from './helpers.mjs';

const read = (...parts) => fs.readFileSync(path.join(PLUGIN, ...parts), 'utf8');
const skills = fs.readdirSync(path.join(PLUGIN, 'skills')).map((name) => read('skills', name, 'SKILL.md'));

test('the skills make none of the claims reserved to a profession', () => {
  assert.equal(skills.length, 5);
  for (const text of skills) assert.deepEqual(kernel.findClaims(text), []);
});

test('every script and register a skill names exists', () => {
  for (const text of skills) {
    for (const [, script] of text.matchAll(/scripts\/([a-z-]+\.mjs)/g)) assert.ok(fs.existsSync(path.join(PLUGIN, 'scripts', script)), script);
    for (const [, id] of text.matchAll(/register (?:show|example) ([a-z-]+)/g)) assert.ok(fs.existsSync(path.join(PLUGIN, 'registers', `${id}.json`)), id);
  }
});

test('every register carries a notice, and no field for money is a number', () => {
  const all = fs.readdirSync(path.join(PLUGIN, 'registers')).map((f) => JSON.parse(read('registers', f)));
  assert.equal(all.length, 14);
  for (const d of all) {
    assert.ok(kernel.noticesFor(d.regulated).length, d.id);
    const numbers = Object.entries(d.fields).filter(([, s]) => s.type === 'number').map(([name]) => name);
    assert.deepEqual(numbers.filter((name) => name !== 'decimals'), [], d.id);
  }
});

test('the ignore lines cover every register of this plugin, under every name of the state folder', () => {
  const m = month();
  const said = m.say('ignore-lines.mjs');
  assert.equal(said.exit, 0, said.out);
  const lines = said.out.split('\n').filter((l) => /^\S+\/$/.test(l));
  fs.writeFileSync(path.join(m.root, '.gitignore'), `${lines.join('\n')}\n`);
  const git = (...args) => spawnSync('git', args, { cwd: m.root, encoding: 'utf8' });
  assert.equal(git('init', '-q').status, 0);
  const ids = fs.readdirSync(path.join(PLUGIN, 'registers')).map((f) => f.slice(0, -5));
  for (const state of kernel.STATE_DIRS) {
    for (const id of ids) for (const ext of ['json', 'csv']) {
      const file = `${state}/registers/${id}.${ext}`;
      assert.equal(git('check-ignore', file).stdout.trim(), file, file);
    }
    assert.equal(git('check-ignore', `${state}/accounting/papers/close-2026-01.md`).status, 0, 'the documents of the workpapers');
  }
  assert.match(said.out, /do not cover: the documents/);
  assert.match(said.out, /git check-ignore \.emberdoor\/registers\/account-reconciliations\.json .*trial-balance\.csv/, 'the files this project has');
});

test('every skill offers those lines before anything is written, and no line of their own', () => {
  for (const text of skills) {
    assert.match(text, /ignore-lines\.mjs/);
    assert.doesNotMatch(text, /registers\/(journal|invoice-intents)\*|journal\*/);
  }
  const close = read('skills', 'close-period', 'SKILL.md');
  assert.ok(close.indexOf('ignore-lines.mjs') < close.indexOf('## 2.'), 'before the first balance is copied');
});

test('the decision record shown in record-accounting-policy holds its contract', async () => {
  const { loadSchema, validate } = await import('../../emberdoor-core/lib/emberdoor.mjs');
  const example = JSON.parse(/```json\n([\s\S]*?)```/.exec(read('skills', 'record-accounting-policy', 'SKILL.md'))[1]);
  assert.deepEqual(validate(loadSchema('adr.v1', path.join(PLUGIN, '..', 'emberdoor-core', 'schemas')).schema, example), []);
});

test('the draft starts from the close file', () => {
  const text = read('skills', 'draft-statements', 'SKILL.md');
  assert.equal(/scripts\/([a-z-]+\.mjs)/.exec(text)[1], 'close-file-check.mjs');
});

const REPO = path.join(PLUGIN, '..', '..');
const PAGES = ['skills/close-period/SKILL.md', 'skills/keep-journal/SKILL.md', 'README.md', '../../scripts/data/plugin-readmes.json',
  '../../site/src/content/docs/en/plugins/accounting.md', '../../site/src/content/docs/it/plugins/accounting.md'];

test('no page promises that a later entry is always seen, or prevented', { skip: !fs.existsSync(path.join(REPO, 'site')) && 'an installed copy' }, () => {
  for (const page of PAGES) assert.doesNotMatch(read(page), /unseen|proof that nothing|stays as it was|stop(s)? at the first (check )?that does not hold|inosservat/, page);
  assert.match(read(PAGES[0]), /as long as the last seal is kept somewhere else/);
  assert.match(read(PAGES[4]), /day inside it is found as long as/);
  assert.match(read(PAGES[5]), /viene trovata finché/);
});
