/**
 * M100 box 3 / #222 · `gate_decision` for the part Claude Code lets a hook observe.
 *
 * The payload fixture is the PermissionDenied example from https://code.claude.com/docs/en/hooks
 * (fetched 2026-12-11); it was NOT captured from a live event. The hook fires only when the
 * auto-mode classifier denies a call: not on a person's denial of a dialog, not on a PreToolUse
 * block, not on a `deny` rule. Hence only `decision: "denied"` by the classifier is recorded here.
 */
import './fixtures/own-home.mjs';
import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HOOK = path.join(HERE, '..', 'hooks', 'permission-denied.mjs');
const PROFILES = path.join(HERE, '..', 'profiles');
const PAYLOAD = JSON.parse(fs.readFileSync(path.join(HERE, 'fixtures', 'permission-denied.payload.json'), 'utf8'));
const roots = [];
after(() => { for (const r of roots) fs.rmSync(r, { recursive: true, force: true }); });

function project(init = true) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-pd-')));
  roots.push(root);
  fs.mkdirSync(path.join(root, '.git'));
  if (init) {
    fs.mkdirSync(path.join(root, '.emberdoor'));
    fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), '{}');
  }
  return root;
}
function run(root, input) {
  const env = { ...process.env, EMBERDOOR_PROFILES_DIR: PROFILES };
  delete env.EMBERDOOR_PROJECT_DIR;
  delete env.CLAUDE_PROJECT_DIR;
  return spawnSync('node', [HOOK], { input: JSON.stringify({ ...PAYLOAD, cwd: root, ...input }), encoding: 'utf8', cwd: root, env, timeout: 20_000 });
}
function events(root) {
  const f = path.join(root, '.emberdoor', 'metrics', 'events.jsonl');
  return fs.existsSync(f) ? fs.readFileSync(f, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l)) : [];
}

test('a classifier denial writes one joinable gate_decision denied', () => {
  const root = project();
  const r = run(root, {});
  assert.equal(r.status, 0);
  assert.equal(r.stdout.trim(), '', 'record-only: no retry, no output');
  const d = events(root).filter((e) => e.kind === 'gate_decision');
  assert.equal(d.length, 1);
  assert.equal(d[0].decision, 'denied');
  assert.equal(d[0].decidedBy, 'auto-mode-classifier');
  assert.equal(d[0].toolUseId, 'toolu_01ABC123...'.replace(/[^\w:.\-@/ ]/g, ''));
  assert.equal(d[0].session, 'abc123');
  for (const k of ['agentType', 'rulesetVersion', 'enforcement']) assert.ok(d[0][k], k);
  assert.equal(d[0].tool, 'Bash');
  assert.equal(d[0].reasonClass, 'irreversible-local-destruction');
});

test('the command, the description and the path never reach the log', () => {
  const root = project();
  run(root, {});
  const text = fs.readFileSync(path.join(root, '.emberdoor', 'metrics', 'events.jsonl'), 'utf8');
  assert.ok(!text.includes('rm -rf'));
  assert.ok(!text.includes('Clean build'));
  assert.ok(!text.includes('transcript'));
});

test('free-text reason is not stored: it is recorded as the fixed class "other"', () => {
  const root = project();
  run(root, { reason: 'denied because /home/me/secret-project looked odd' });
  const d = events(root).find((e) => e.kind === 'gate_decision');
  assert.ok(d);
  assert.equal(d.reasonClass, 'other');
});

test('silent before emberdoor init, and on a payload with no tool_use_id it still records', () => {
  const cold = project(false);
  assert.equal(run(cold, {}).status, 0);
  assert.ok(!fs.existsSync(path.join(cold, '.emberdoor')));
  const root = project();
  run(root, { tool_use_id: undefined });
  assert.equal(events(root).find((e) => e.kind === 'gate_decision').toolUseId, 'none');
});

test('malformed stdin exits 0 without a log line', () => {
  const root = project();
  const r = spawnSync('node', [HOOK], { input: '{not json', encoding: 'utf8', cwd: root, timeout: 20_000 });
  assert.equal(r.status, 0);
});

/* M100 review F9: a fixed category, nothing for an unreadable payload, no crash on a bad cwd. */
test('review F9: reasonClass is a fixed enum, never text from the payload', () => {
  const root = project();
  const canary = ['CANARY', 'reason'].join('-');
  run(root, { reason: `[rm -rf /Users/anna/${canary}]` });
  run(root, { reason: `[${['AKIA', 'IOSFODNN7', 'EXAMPLE'].join('')}]` });
  run(root, { reason: '[Irreversible Local Destruction] deletes files' });
  const d = events(root).filter((e) => e.kind === 'gate_decision');
  assert.deepEqual(d.map((e) => e.reasonClass), ['other', 'other', 'other']);
  assert.ok(!fs.readFileSync(path.join(root, '.emberdoor', 'metrics', 'events.jsonl'), 'utf8').includes(canary));
});

test('review F9: an unreadable payload records nothing (the log is checked, not only the exit code)', () => {
  const root = project();
  for (const input of ['', 'null', '[]', '5', '{not json', '{}']) {
    const r = spawnSync('node', [HOOK], { input, encoding: 'utf8', cwd: root, timeout: 20_000, env: { ...process.env, EMBERDOOR_PROJECT_DIR: root } });
    assert.equal(r.status, 0, input);
  }
  assert.equal(events(root).filter((e) => e.kind === 'gate_decision').length, 0);
});

test('review F9: a non-string cwd does not crash the hook', () => {
  const root = project();
  const r = spawnSync('node', [HOOK], { input: JSON.stringify({ ...PAYLOAD, cwd: 5 }), encoding: 'utf8', cwd: root, timeout: 20_000 });
  assert.equal(r.status, 0, r.stderr);
  assert.equal(r.stderr, '');
});
