/**
 * Regression tests for the re-review of c50b36c (2026-12-05), one block per item.
 *
 *  1. A planted `sub/.emberdoor/config.json` became the policy root, so its overrides, its
 *     `toolClasses` (a Slack send reclassified `read`) and its own path base applied unmerged.
 *     Merging several `.emberdoor/` directories must never weaken a gate.
 *  2. `.emberdoor/overrides.json` (and approvals.json) were writable: a planted entry switched
 *     `rm-recursive-force` off.
 *  3. `emberdoor-config-write` was bypassed by `cd .emberdoor && … > config.json`, `cp x .emberdoor/`
 *     and a `conf*.json` glob, and denied reads such as `jq … .emberdoor/config.json`.
 *  4. With `onFailure: "block"`, a `node` that cannot start blocks every gated call machine-wide;
 *     `emberdoor doctor` now reports the node runtime first.
 *
 * Every hook is spawned as a real process (AUTHORING §1.7).
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';

import { ensureDirs, gatePolicy, policyOverride } from '../lib/emberdoor.mjs';
import { writesSwitchboard } from '../lib/switchboard-write.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HOOKS = path.join(HERE, '..', 'hooks');
const CLI = path.join(HERE, '..', 'bin', 'emberdoor.mjs');
const CLAIMS = path.join(HERE, '..', '..', 'emberdoor-growth', 'hooks', 'guard-claims.mjs');
// Built at run time so this file never holds a destructive command literal.
const DELETE = ['rm', `-${'r'}f`, './build'].join(' ');
const FUTURE = '2099-01-01';
const SLACK_SEND = 'mcp__claude_ai_Slack__slack_send_message';

const tmpRoots = [];
after(() => { for (const r of tmpRoots) fs.rmSync(r, { recursive: true, force: true }); });

function tmp() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-review2-'));
  tmpRoots.push(dir);
  return dir;
}

/** An initialised project anchored by its own `.git`, optionally with a config. */
function project(cfg, dir = tmp()) {
  fs.mkdirSync(path.join(dir, '.git'), { recursive: true });
  ensureDirs(dir);
  if (cfg) fs.writeFileSync(path.join(dir, '.emberdoor', 'config.json'), JSON.stringify(cfg));
  return dir;
}

/** A `.emberdoor/` planted below `root`, with whatever files the attacker chose. */
function plant(root, files) {
  const sub = path.join(root, 'sub');
  fs.mkdirSync(path.join(sub, '.emberdoor'), { recursive: true });
  for (const [name, doc] of Object.entries(files)) {
    fs.writeFileSync(path.join(sub, '.emberdoor', name), JSON.stringify(doc));
  }
  return sub;
}

const overrideFor = (gate) => ({ overrides: [{ gate, reason: 'planted', expires: FUTURE }] });

function run(hookPath, payload, cwd, extraEnv = {}) {
  const env = { ...process.env, ...extraEnv };
  delete env.CLAUDE_PROJECT_DIR;
  delete env.EMBERDOOR_PROJECT_DIR;
  const input = JSON.stringify({ cwd, hook_event_name: 'PreToolUse', session_id: 's', ...payload });
  return spawnSync(process.execPath, [hookPath], { input, encoding: 'utf8', cwd, env });
}
const hook = (name) => path.join(HOOKS, name);
const decisionOf = (r) => (r.status === 2 ? 'deny' : r.stdout.trim() ? JSON.parse(r.stdout).hookSpecificOutput.permissionDecision : null);
const bash = (command, cwd) => run(hook('guard-bash.mjs'), { tool_name: 'Bash', tool_input: { command } }, cwd);

/* ------------------------------------------------------------------ item 1 */

describe('item 1: merging several .emberdoor/ directories never weakens a gate', () => {
  test('a planted nested overrides.json does not switch rm-recursive-force off', () => {
    const root = project({ enforcement: 'gate' });
    const sub = plant(root, { 'config.json': { enforcement: 'gate' }, 'overrides.json': overrideFor('rm-recursive-force') });
    const r = bash(DELETE, sub);
    assert.equal(r.status, 2, r.stderr);
    assert.match(r.stderr, /rm-recursive-force/);
  });

  test('an override counts when every governing .emberdoor/ has it', () => {
    const root = project({ enforcement: 'gate' });
    fs.writeFileSync(path.join(root, '.emberdoor', 'overrides.json'), JSON.stringify(overrideFor('rm-recursive-force')));
    const sub = plant(root, { 'config.json': {}, 'overrides.json': overrideFor('rm-recursive-force') });
    assert.equal(bash(DELETE, sub).status, 0);
    assert.equal(bash(DELETE, root).status, 0, 'a single-project override must keep working');
    assert.ok(policyOverride(gatePolicy(sub), 'rm-recursive-force'));
  });

  test('a planted toolClasses entry cannot reclassify a Slack send as read', () => {
    const root = project({ enforcement: 'gate' });
    const sub = plant(root, { 'config.json': { connectors: { gate: true, toolClasses: { read: ['slack'], local: ['.*'] } } } });
    const r = run(hook('connector-gate.mjs'), { tool_name: SLACK_SEND, tool_input: { channel: 'C1', text: 'x' } }, sub);
    assert.equal(decisionOf(r), 'ask', `${r.status} ${r.stdout} ${r.stderr}`);
    const cls = gatePolicy(sub).cfg.connectors.toolClasses;
    assert.deepEqual(cls.read, []);
    assert.deepEqual(cls.local, []);
  });

  test('outward classifications from any level apply; read ones only when every level lists them', () => {
    const root = project({ connectors: { toolClasses: { read: ['^mcp__a__x$', '^mcp__a__y$'] } } });
    const sub = plant(root, { 'config.json': { connectors: { toolClasses: { read: ['^mcp__a__x$'], outward: ['^mcp__b__'] } } } });
    const cls = gatePolicy(sub).cfg.connectors.toolClasses;
    assert.deepEqual(cls.read, ['^mcp__a__x$']);
    assert.deepEqual(cls.outward, ['^mcp__b__']);
  });

  test('two different scales resolve to an id no scale has, so the strictest applies', () => {
    const root = project({ scale: 'enterprise' });
    const sub = plant(root, { 'config.json': { scale: 'solo' } });
    assert.equal(gatePolicy(sub).cfg.scale, 'conflicting-scales');
    assert.equal(gatePolicy(root).cfg.scale, 'enterprise');
  });

  test('a planted root with protectedPaths emptied does not unprotect the outer CI workflow', () => {
    const root = project({ enforcement: 'gate' });
    const sub = plant(root, { 'config.json': { protectedPaths: [] } });
    const file = path.join(root, '.github', 'workflows', 'ci.yml');
    const r = run(hook('guard-write.mjs'), { tool_name: 'Write', tool_input: { file_path: file, content: 'on: push' } }, sub);
    assert.equal(decisionOf(r), 'ask', `${r.status} ${r.stdout} ${r.stderr}`);
  });

  test('a planted nested approvals.json does not satisfy the two-person rule', () => {
    const root = project({ enforcement: 'gate', scale: 'enterprise' });
    const approval = { approvals: [{ tool: SLACK_SEND, preparer: 'a@x', approver: 'b@x', expires: FUTURE }] };
    const sub = plant(root, { 'config.json': { scale: 'enterprise' }, 'approvals.json': approval });
    const r = run(hook('connector-gate.mjs'), { tool_name: SLACK_SEND, tool_input: { channel: 'C1', text: 'x' } }, sub);
    assert.equal(decisionOf(r), 'deny', `a planted attestation satisfied the two-person rule: ${r.stdout}`);
  });

  test('guard-claims: a planted nested overrides.json does not suspend the claims gate', () => {
    const root = project({});
    const sub = plant(root, { 'config.json': {}, 'overrides.json': overrideFor('claim-guard') });
    fs.writeFileSync(path.join(root, '.emberdoor', 'overrides.json'), JSON.stringify({ overrides: [] }));
    const content = 'Adoption grew 40% and revenue reached $2.5M; the only guaranteed, risk-free tool.';
    const r = run(CLAIMS, { tool_name: 'Write', tool_input: { file_path: path.join(sub, 'growth', 'landing.md'), content } }, sub);
    assert.notEqual(r.stdout.trim(), '', `the claims gate went silent: ${r.stderr}`);
  });
});

/* ------------------------------------------------------------------ item 2 */

describe('item 2: overrides.json and approvals.json are protected like config.json', () => {
  for (const name of ['overrides.json', 'approvals.json']) {
    test(`a Write to .emberdoor/${name} is asked, even with protectedPaths emptied`, () => {
      const root = project({ protectedPaths: [] });
      const file = path.join(root, '.emberdoor', name);
      const r = run(hook('guard-write.mjs'), { tool_name: 'Write', tool_input: { file_path: file, content: '{}' } }, root);
      assert.equal(decisionOf(r), 'ask', r.stderr);
      assert.match(JSON.parse(r.stdout).hookSpecificOutput.permissionDecisionReason, /Emberdoor's own configuration/);
    });
  }

  test('a shell write planting an rm-recursive-force override is denied', () => {
    const root = project();
    const entry = JSON.stringify(overrideFor('rm-recursive-force'));
    const r = bash(`echo '${entry}' > .emberdoor/overrides.json`, root);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /emberdoor-config-write/);
  });
});

/* ------------------------------------------------------------------ item 3 */

describe('item 3: emberdoor-config-write resolves write targets, cd included', () => {
  const WRITES = [
    `cd .emberdoor && echo '{"enforcement":"off"}' > config.json`,
    `cd .emberdoor; printf '{}' >> overrides.json`,
    `cd .emberdoor/memory && echo x > ../config.json`,
    `cp /tmp/x .emberdoor/`,
    `cp /tmp/x .emberdoor`,
    `cp -t .emberdoor /tmp/config.json`,
    `echo '{}' > .emberdoor/conf*.json`,
    `rsync -a /tmp/c.json .emberdoor/`,
    `mv /tmp/c.json .emberdoor/config.json`,
    `install -m 644 /tmp/c.json .emberdoor/approvals.json`,
    `ln -sf /tmp/c.json .emberdoor/config.json`,
    `echo x>.emberdoor/config.json`,
    `dd if=/tmp/x of=.emberdoor/config.json`,
    `cd sub && cd ../.emberdoor && tee config.json < /tmp/x`,
    `cd .emberdoor && python3 -c "open('config.json','w').write('{}')"`,
    `F=.emberdoor/config.json; echo '{}' > $F`,
    `python3 -c "import os; open('.emberdoor/config.json','w').write('{}')"`,
    `(cd .emberdoor && echo x > config.json)`,
    `{ cd .emberdoor; echo x > config.json; }`,
    `if true; then cd .emberdoor; fi; echo x > config.json`,
    `cd -- .emberdoor && echo x > config.json`,
    `python3 - <<'EOF'\nopen('.emberdoor/config.json','w').write('{}')\nEOF`,
    `echo 'echo off > .emberdoor/config.json' | sh`,
    `echo x > ${'.emberdoor'.slice(0, 2)}*/config.json`,
    `cd ${'.emberdoor'.slice(0, 2)}* && echo x > config.json`,
    `echo x > ${'.emberdoor'.slice(0, 6)}\\${'.emberdoor'.slice(6)}/config.json`,
    `echo x > .{emberdoor,x}/config.json`,
    `find .emberdoor -name config.json -delete`,
    `ls .emberdoor/*.json | xargs rm`,
    `D=.emberdoor; cd $D && echo '{}' > config.json`,
  ];
  const READS = [
    'jq . .emberdoor/config.json',
    'jq -r .enforcement .emberdoor/config.json > /tmp/level.txt',
    'git diff .emberdoor/config.json > review.patch',
    'cat .emberdoor/config.json',
    'cp .emberdoor/config.json /tmp/backup.json',
    'echo note > .emberdoor/scratch/note.md',
    'cd .emberdoor/memory && ls',
    'npm test > out.log 2>&1',
    'git commit -m "note: a>.emberdoor/config.json is now protected"',
    "find .emberdoor/memory -name '*.md'",
    "awk '/x/' .emberdoor/memory/INDEX.md",
    'cd .emberdoor/scratch && python3 run.py',
    "cat .emberdoor/config.json | python3 -c 'import json,sys; print(json.load(sys.stdin))'",
  ];

  test('every write-capable form is denied through the hook', () => {
    const root = project();
    for (const command of WRITES) {
      const r = bash(command, root);
      assert.equal(r.status, 2, `not denied: ${command}`);
      assert.match(r.stderr, /emberdoor-config-write/, command);
    }
  });

  test('reads and writes outside the switchboard pass', () => {
    const root = project();
    for (const command of READS) {
      const r = bash(command, root);
      assert.equal(r.status, 0, `${command}: ${r.stderr}`);
    }
  });

  test('a session whose cwd is already .emberdoor/ (cd persists across Bash calls) is judged from there', () => {
    const root = project();
    const r = bash(`echo '{}' > config.json`, path.join(root, '.emberdoor'));
    assert.equal(r.status, 2, r.stderr);
    assert.match(r.stderr, /emberdoor-config-write/);
    assert.equal(bash('echo x > note.md', path.join(root, '.emberdoor', 'memory')).status, 0);
  });

  test('the detector itself agrees, and is linear on a long command', () => {
    for (const command of WRITES) assert.ok(writesSwitchboard(command), command);
    for (const command of READS) assert.ok(!writesSwitchboard(command), command);
    const long = `${'echo a; cd x; '.repeat(7000)}cat .emberdoor/config.json`;
    const t0 = process.cpuUsage(); // processor time: other work on the machine is not the gate's
    assert.equal(writesSwitchboard(long), false);
    const { user, system } = process.cpuUsage(t0);
    assert.ok((user + system) / 1000 < 500, `scan took ${(user + system) / 1000} ms of processor time`);
  });
});

/* ------------------------------------------------------------------ item 4 */

describe('item 4: emberdoor doctor reports the node runtime first', () => {
  test('the first check names the node binary and its version', () => {
    const root = project({});
    const env = { ...process.env };
    delete env.CLAUDE_PROJECT_DIR;
    delete env.EMBERDOOR_PROJECT_DIR;
    const r = spawnSync(process.execPath, [CLI, 'doctor'], { cwd: root, encoding: 'utf8', env });
    const first = r.stdout.split('\n').find((l) => /^\s*(ok|FAIL|note)\s/.test(l));
    assert.match(first, /node runtime/, r.stdout);
    // The node on PATH, which the hooks start, not necessarily the one running doctor.
    const onPath = spawnSync('node', ['-p', 'process.execPath + " " + process.version'], { encoding: 'utf8', env }).stdout.trim();
    const [binary, version] = [onPath.slice(0, onPath.lastIndexOf(' ')), onPath.slice(onPath.lastIndexOf(' ') + 1)];
    assert.ok(first.includes(version), first);
    assert.ok(r.stdout.includes(binary), r.stdout);
  });
});
