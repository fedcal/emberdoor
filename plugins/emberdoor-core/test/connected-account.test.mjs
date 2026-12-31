// ROADMAP M106, REQ-CMP-006: before a check reads a connected source, the account it is about to read is
// compared with the one the organisation profile names. Another account stops it (1); one that cannot be
// told stops it too (2).
import { after, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from './bounded-spawn.mjs';
import { matchAccount } from '../lib/connected-account.mjs';

const CLI = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'bin', 'emberdoor.mjs');
const ON = '2026-12-31';
const roots = [];
after(() => { for (const r of roots) fs.rmSync(r, { recursive: true, force: true }); });

function project(...facts) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-account-')));
  roots.push(root);
  fs.mkdirSync(path.join(root, '.git'));
  const dir = path.join(root, '.emberdoor', 'memory', 'facts');
  fs.mkdirSync(dir, { recursive: true });
  facts.forEach((f, i) => fs.writeFileSync(path.join(dir, `fact-000${i + 1}.md`), `---\nschema: fact.v1\nid: fact-000${i + 1}\ntype: domain\n`
    + `title: account\ntags: [profile, field:account-${f.source ?? 'jira'}]\nexpires: ${f.expires ?? '2027-06-30'}\nsupersedes: ${f.supersedes ?? 'null'}\n---\n\n`
    + `${f.value === undefined ? 'No value here.' : `Value: ${f.value}`}\n`));
  return root;
}
const ask = (root, account, source = 'jira') => matchAccount({ root, source, account, on: ON });
const OURS = { site: 'acme.atlassian.net', ids: ['5b10a2844c20165700ede21g'], email: null };

test('the account the profile names is read, and the result says which one and when', () => {
  const r = ask(project({ value: 'https://Acme.atlassian.net/ 5b10a2844c20165700ede21g' }), OURS);
  assert.deepEqual([r.code, r.outcome, r.account, r.checkedOn], [0, 'named', 'acme.atlassian.net 5b10a2844c20165700ede21g', ON]);
});

test('another account, or the same person on another site, stops with 1 and both are named', () => {
  const root = project({ value: 'acme.atlassian.net 5b10a2844c20165700ede21g' });
  for (const [account, seen] of [[{ ...OURS, site: 'other.atlassian.net' }, /other\.atlassian\.net/], [{ ...OURS, ids: ['7777'] }, /7777/]]) {
    const r = ask(root, account);
    assert.deepEqual([r.code, r.outcome], [1, 'other']);
    assert.match(r.reason, seen);
    assert.match(r.reason, /acme\.atlassian\.net 5b10a2844c20165700ede21g/);
  }
});

test('a source that does not say what the profile names cannot be told: 2', () => {
  const r = ask(project({ value: 'me@acme.example' }), OURS);
  assert.deepEqual([r.code, r.outcome], [2, 'not-known']);
  assert.match(r.reason, /e-mail/);
  // Also without a profile: nobody could say afterwards whose data it was.
  for (const nothing of [null, {}, { site: '', ids: ['', null], email: ' ' }]) {
    assert.equal(ask(project(), nothing).code, 2, JSON.stringify(nothing));
    assert.equal(ask(project({ value: 'acme.atlassian.net' }), nothing).code, 2, JSON.stringify(nothing));
  }
});

test('a user name with a dot is not taken for a site', () => {
  const dotted = { site: 'acme.atlassian.net', ids: ['john.doe'], email: null };
  for (const value of ['john.doe', 'John.Doe acme.atlassian.net', 'j.r.doe']) {
    assert.equal(ask(project({ value }), { ...dotted, ids: ['john.doe', 'j.r.doe'] }).code, 0, value);
  }
  assert.match(ask(project({ value: 'john.doe' }), dotted).reason, /site acme\.atlassian\.net was not compared/);
  assert.deepEqual([ask(project({ value: 'jane.doe' }), dotted).code, ask(project({ value: 'acme.example' }), { site: 'https://acme.example/' }).code], [1, 0]);
  const unsaid = ask(project({ value: 'john.doe' }), { site: 'acme.atlassian.net' });
  assert.equal(unsaid.code, 2);
  assert.match(unsaid.reason, /does not say its site or user name/);
  assert.equal(ask(project({ value: 'acme.atlassian.net' }), { site: 'other.atlassian.net' }).code, 1, 'a site alone is still told from another');
  assert.equal(ask(project({ value: 'acme.atlassian.net' }), { ids: ['5'] }).code, 2);
});

test('a profile that names no account lets the source be read, and says that nothing was compared', () => {
  const r = ask(project({ source: 'github', value: 'acme' }), OURS);
  assert.deepEqual([r.code, r.outcome], [0, 'not-named']);
  assert.match(r.reason, /field:account-jira/);
});

test('a name that has expired, has no value or is written twice compares nothing: 2, not 0', () => {
  const cases = [
    [project({ value: 'acme.atlassian.net', expires: '2026-12-30' }), /expired/],
    [project({}), /no "Value:" line/],
    [project({ value: 'acme.atlassian.net' }, { value: 'other.atlassian.net' }), /two facts/],
  ];
  for (const [root, why] of cases) {
    const r = ask(root, OURS);
    assert.equal(r.code, 2);
    assert.match(r.reason, why);
  }
  assert.equal(ask(project({ value: 'other.atlassian.net' }, { value: 'acme.atlassian.net', supersedes: 'fact-0001' }), OURS).code, 0);
});

test('a profile that names only the person says that the site was not compared', () => {
  const r = ask(project({ value: '5b10a2844c20165700ede21g' }), OURS);
  assert.equal(r.code, 0);
  assert.match(r.reason, /site .*not compared/);
});

test('a part of a name is not the name', () => {
  const root = project({ source: 'github', value: 'acme' });
  assert.equal(ask(root, { ids: ['acme-labs'] }, 'github').code, 1);
  assert.equal(ask(root, { ids: ['ACME'] }, 'github').code, 0);
});

test('the command: 0, 1 and 2, and words it does not know are never read as an answer', () => {
  const root = project({ source: 'github', value: 'acme' });
  const { CLAUDE_PROJECT_DIR: _dir, ...rest } = process.env;
  const env = { ...rest, EMBERDOOR_PROJECT_DIR: root };
  const run = (...args) => spawnSync(process.execPath, [CLI, 'account', 'check', ...args], { cwd: root, env, encoding: 'utf8' });
  assert.equal(run('github', '--id', 'acme').status, 0);
  assert.equal(run('github', '--id', 'other').status, 1);
  for (const args of [['github'], [], ['github', '--id'], ['github', '--login', 'acme'], ['GitHub!', '--id', 'acme'], ['github', '--id', '--site', 'x']]) {
    assert.equal(run(...args).status, 2, args.join(' '));
  }
  assert.equal(JSON.parse(run('github', '--id', 'other', '--json').stdout).outcome, 'other');
});
