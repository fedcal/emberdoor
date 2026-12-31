/**
 * The switch of the notice of a reserved act, seen by a hook (ROADMAP M112, REQ-CONS-ORG-037). The hook is run as Claude
 * Code runs it, and everything is read from the ledger that it leaves. Node standard library only.
 */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { spawnSync } from '../../emberdoor-core/test/bounded-spawn.mjs';

const HOOKS = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'hooks');
const KEYS = ['ts', 'agent', 'agentId', 'sessionId', 'class', 'tool', 'action', 'target', 'permissionMode', 'outcome', 'authorisedBy'];
const RULES = '.emberdoor/engagement-rules.json';
const LEDGER = '.emberdoor/audit/actions.jsonl';
const made = [];
after(() => made.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));

const put = (root, rel, v) => { const f = path.join(root, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof v === 'string' ? v : JSON.stringify(v)); };
function project({ rules, config = {}, state = true } = {}) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'switch-')));
  made.push(root);
  if (state) put(root, '.emberdoor/config.json', config);
  if (rules !== undefined) put(root, RULES, rules);
  return root;
}
/** A session starts: the hook never prints, never fails, and never waits for its input. */
function start(root, env = {}) {
  const r = spawnSync('node', [path.join(HOOKS, 'notice-switch.mjs')], { input: JSON.stringify({ hook_event_name: 'SessionStart', cwd: root }), encoding: 'utf8', cwd: root, env: { ...process.env, CLAUDE_PROJECT_DIR: root, ...env } });
  assert.deepEqual([r.status, r.stdout, r.stderr], [0, '', '']);
}
const rows = (root) => (fs.existsSync(path.join(root, LEDGER)) ? fs.readFileSync(path.join(root, LEDGER), 'utf8').trim().split('\n').flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } }) : []);
const said = (root) => rows(root).filter((r) => r.class === 'setting').map((r) => r.action);
const OFF = { boundaryNotice: 'off' };

test('the switch found off is one row, the same state is not written again, and on again is one more', () => {
  const root = project({ rules: OFF });
  start(root);
  start(root);
  assert.deepEqual(said(root), ['boundaryNotice: off']);
  put(root, RULES, {});
  start(root);
  start(root);
  assert.deepEqual(said(root), ['boundaryNotice: off', 'boundaryNotice: on']);
});

test('the row has the keys of the ledger, and names nobody: the hook saw the file, not the hand', () => {
  const root = project({ rules: OFF });
  start(root);
  const [row] = rows(root);
  assert.deepEqual(Object.keys(row), KEYS);
  assert.ok(!Number.isNaN(Date.parse(row.ts)));
  assert.deepEqual([row.agent, row.agentId, row.authorisedBy, row.tool, row.target, row.outcome], [null, null, null, 'SessionStart', RULES, 'ok']);
});

test('a project that never touched it, one with no state folder and one with the ledger off get no row', () => {
  for (const root of [project(), project({ rules: {} }), project({ state: false }), project({ rules: OFF, config: { business: { actionLedger: false } } }), project({ rules: OFF, config: { enforcement: 'off' } })]) {
    start(root);
    assert.ok(!fs.existsSync(path.join(root, LEDGER)));
  }
  assert.ok(!fs.existsSync(path.join(project({ state: false }), '.emberdoor')), 'it never creates the folder');
});

test('rules that cannot be read say nothing: no row is a guess', () => {
  const root = project({ rules: OFF });
  start(root);
  for (const broken of ['{', '[]', { boundaryNotice: 'maybe' }]) {
    put(root, RULES, broken);
    start(root);
  }
  assert.deepEqual(said(root), ['boundaryNotice: off']);
});

test('the rows of actions stay as they are, a broken line does not stop it, and it starts from a subfolder too', () => {
  const root = project({ rules: OFF });
  const before = `${JSON.stringify({ ts: 'x', class: 'outward', action: 'boundaryNotice: off' })}\nnot json\n`;
  put(root, LEDGER, before);
  fs.mkdirSync(path.join(root, 'src'));
  start(root, { CLAUDE_PROJECT_DIR: path.join(root, 'src') });
  assert.ok(fs.readFileSync(path.join(root, LEDGER), 'utf8').startsWith(before));
  assert.deepEqual(said(root), ['boundaryNotice: off'], 'the row of an action is not one of a setting');
});

test('a ledger that is a link is not followed', { skip: process.platform === 'win32' }, () => {
  const root = project({ rules: OFF });
  const outside = path.join(project(), 'outside.jsonl');
  fs.writeFileSync(outside, '');
  fs.mkdirSync(path.join(root, '.emberdoor/audit'));
  fs.symlinkSync(outside, path.join(root, LEDGER));
  start(root);
  assert.equal(fs.readFileSync(outside, 'utf8'), '');
});

test('it is wired to the start of a session, and the manifest of the hooks pins it', () => {
  const { hooks } = JSON.parse(fs.readFileSync(path.join(HOOKS, 'hooks.json'), 'utf8'));
  assert.ok(hooks.SessionStart.some((g) => g.hooks.some((h) => h.args[0].endsWith('/hooks/notice-switch.mjs'))));
  assert.match(fs.readFileSync(path.join(HOOKS, 'integrity.json'), 'utf8'), /hooks\/notice-switch\.mjs/);
});
