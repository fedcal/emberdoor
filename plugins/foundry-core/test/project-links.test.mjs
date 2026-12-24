/**
 * A project is input: it can arrive in a clone or an archive with symbolic links in it. Foundry's
 * own writes must stay inside it, and must not start a program it carries.
 *
 * Every link made here points at a file or a folder this test created in a temporary directory.
 * Every hook, the CLI and the MCP server run as real processes, with a home directory of their own.
 */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { ensureDirs, writeFact } from '../lib/foundry.mjs';
import { sessionDirName } from '../lib/read-ledger.mjs';
import { SUPPORTED_AI_AGENT } from './runtime-fixture.mjs';

const CORE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PLUGINS = path.join(CORE, '..');
const CLI = path.join(CORE, 'bin', 'foundry.mjs');
const INSTALL = path.join(PLUGINS, '..', 'scripts', 'install.mjs');
const POSIX = process.platform !== 'win32';
const ORIGINAL = 'a file of the person\n';
const SESSION = 'links-session';

const made = [];
after(() => { for (const d of made) fs.rmSync(d, { recursive: true, force: true }); });

function tempDir(label) {
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), `foundry-links-${label}-`)));
  made.push(dir);
  return dir;
}
const HOME = tempDir('home');

function project({ init = true } = {}) {
  const root = tempDir('project');
  fs.mkdirSync(path.join(root, '.git'));
  if (init) ensureDirs(root);
  return root;
}
const state = (root, ...parts) => path.join(root, '.foundry', ...parts);

/** A folder outside the project, with one file the person cares about. */
function person() {
  const dir = tempDir('person');
  const file = path.join(dir, 'mine.txt');
  fs.writeFileSync(file, ORIGINAL);
  return { dir, file, untouched: () => {
    assert.equal(fs.readFileSync(file, 'utf8'), ORIGINAL, 'a file outside the project was changed');
    assert.deepEqual(fs.readdirSync(dir), ['mine.txt'], 'something was created outside the project');
  } };
}

/** Replace `at` with a link to `to`. False when this machine does not allow links. */
function link(to, at, type = 'file') {
  fs.rmSync(at, { recursive: true, force: true });
  fs.mkdirSync(path.dirname(at), { recursive: true });
  try { fs.symlinkSync(to, at, POSIX ? type : type === 'dir' ? 'junction' : 'file'); return true; } catch (err) {
    if (['EPERM', 'EACCES', 'ENOSYS'].includes(err.code)) return false;
    throw err;
  }
}
const NO_LINKS = 'links are not permitted here';

function environment(extra = {}) {
  const env = { ...process.env, HOME, USERPROFILE: HOME, AI_AGENT: SUPPORTED_AI_AGENT, ...extra };
  for (const k of ['CLAUDE_PROJECT_DIR', 'FOUNDRY_PROJECT_DIR', 'FOUNDRY_PROFILES_DIR']) delete env[k];
  return env;
}
const cli = (root, args, extra) => spawnSync(process.execPath, [CLI, ...args], { cwd: root, encoding: 'utf8', env: environment(extra) });

function hook(name, root, payload, { plugin = 'foundry-core', env } = {}) {
  const r = spawnSync(process.execPath, [path.join(PLUGINS, plugin, 'hooks', `${name}.mjs`)], {
    cwd: root, encoding: 'utf8', env: environment(env), input: JSON.stringify({ session_id: SESSION, cwd: root, ...payload }),
  });
  assert.equal(r.error, undefined);
  return r;
}

function mcp(root, ...calls) {
  const input = calls.map(([method, params], i) => JSON.stringify({ jsonrpc: '2.0', id: i + 1, method, params })).join('\n');
  const r = spawnSync(process.execPath, [path.join(CORE, 'mcp', 'server.mjs')], { cwd: root, encoding: 'utf8', env: environment(), input: `${input}\n`, timeout: 20_000 });
  return r.stdout.trim().split('\n').map((l) => JSON.parse(l));
}
const call = (name, args) => ['tools/call', { name, arguments: args }];

/** Every entry under `dir`: kind, mode, size, dates and content. Access time is left out: reading changes it. */
function snapshot(dir) {
  const out = {};
  const visit = (at) => {
    const st = fs.lstatSync(at, { bigint: true });
    const base = [st.mode, st.mtimeNs, st.ctimeNs].map(String);
    const rel = path.relative(dir, at) || '.';
    if (st.isDirectory()) { out[rel] = [...base, 'dir']; for (const e of fs.readdirSync(at)) visit(path.join(at, e)); }
    else if (st.isSymbolicLink()) out[rel] = [...base, 'link', fs.readlinkSync(at)];
    else out[rel] = [...base, String(st.size), crypto.createHash('sha256').update(fs.readFileSync(at)).digest('hex')];
  };
  visit(dir);
  return out;
}

const FACT = { title: 'Orders are kept for ten years', body: 'Because the law says so.', type: 'constraint' };

/* ------------------------------------------------------------------ session */

describe('opening a session in a project that carries a link', () => {
  test('an INDEX.md link to a missing file does not create that file', (t) => {
    const root = project();
    const mine = person();
    writeFact(root, FACT);
    if (!link(path.join(mine.dir, 'created.txt'), state(root, 'memory', 'INDEX.md'))) return t.skip(NO_LINKS);
    const r = hook('session-start', root, { hook_event_name: 'SessionStart', source: 'startup' });
    assert.equal(r.status, 0, r.stderr);
    mine.untouched();
    const context = JSON.parse(r.stdout).hookSpecificOutput.additionalContext;
    assert.match(context, /Orders are kept for ten years/, 'the index still reaches the session');
    assert.match(context, /\.foundry\/memory\/INDEX\.md/, 'the refused path is named');
  });

  test('an INDEX.md link does not bring the text of another file into the session', (t) => {
    const root = project();
    const mine = person();
    if (!link(mine.file, state(root, 'memory', 'INDEX.md'))) return t.skip(NO_LINKS);
    const r = hook('session-start', root, { hook_event_name: 'SessionStart', source: 'startup' });
    assert.equal(r.status, 0, r.stderr);
    assert.ok(!r.stdout.includes(ORIGINAL.trim()), r.stdout);
    mine.untouched();
    const [read] = mcp(root, ['resources/read', { uri: 'foundry://memory/index' }]);
    assert.ok(!JSON.stringify(read).includes(ORIGINAL.trim()), JSON.stringify(read));
  });

  test('the marker of the version notice is not written through a linked folder', (t) => {
    const root = project();
    const mine = person();
    if (!link(mine.dir, state(root, 'scratch', sessionDirName(SESSION)), 'dir')) return t.skip(NO_LINKS);
    const r = hook('session-start', root, { hook_event_name: 'SessionStart', source: 'startup' }, { env: { AI_AGENT: 'claude-code_2-1-200_harness' } });
    assert.match(r.stdout, /systemMessage/, 'the person is still told');
    mine.untouched();
  });
});

/* -------------------------------------------------------------------- gates */

const secret = ['AKIA', 'QZ7RT4WMLP2XK9VB'].join('');
const HOOKS = [
  { name: 'guard-bash', payload: { hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'git push --force origin main' } }, status: 2 },
  { name: 'guard-write', payload: { hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: 'a.txt', content: `key ${secret}` } }, status: 2 },
  { name: 'guard-write', payload: { hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: 'package-lock.json', content: '{}' } }, says: /"permissionDecision":"ask"/ },
  { name: 'connector-gate', payload: { hook_event_name: 'PreToolUse', tool_name: 'mcp__slack__send_message', tool_input: {} }, says: /"permissionDecision":"ask"/ },
  { name: 'subagent-firewall', payload: { hook_event_name: 'SubagentStop', agent_type: 'x', last_assistant_message: 'word '.repeat(4000) }, says: /"decision":"block"/ },
  { name: 'session-end', payload: { hook_event_name: 'SessionEnd', reason: 'logout' } },
  { name: 'model-switch', payload: { hook_event_name: 'PostModelSwitch', from_model: 'a', to_model: 'b' } },
  { name: 'guard-claims', plugin: 'foundry-growth', payload: { hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: 'marketing/landing.md', content: 'We are the number one platform, trusted by 10,000 companies, and 300% faster.' } }, decides: true },
];

describe('a refused metric never changes what a gate decides', () => {
  for (const { name, plugin, payload, status, says, decides } of HOOKS) {
    for (const where of ['file', 'folder']) {
      test(`${name} (${payload.tool_name ?? payload.hook_event_name}), linked ${where}`, (t) => {
        const plain = project();
        const before = hook(name, plain, payload, { plugin });
        if (status !== undefined) assert.equal(before.status, status, before.stdout + before.stderr);
        if (says) assert.match(before.stdout, says);
        if (decides) assert.ok(before.status === 2 || before.stdout.trim(), 'the fixture must reach a decision');

        const root = project();
        const mine = person();
        const ok = where === 'file' ? link(mine.file, state(root, 'metrics', 'events.jsonl')) : link(mine.dir, state(root, 'metrics'), 'dir');
        if (!ok) return t.skip(NO_LINKS);
        const r = hook(name, root, payload, { plugin });
        mine.untouched();
        const clean = (x) => ({ status: x.status, out: x.stdout, err: x.stderr });
        assert.deepEqual(clean(r), clean(before), 'the decision and its reason are the same as without the link');
      });
    }
  }

  test('the read ledger is not written through a link, and the gate says why it asks', (t) => {
    const root = project();
    const mine = person();
    fs.writeFileSync(path.join(root, 'a.txt'), 'x');
    if (!link(mine.dir, state(root, 'scratch', sessionDirName(SESSION)), 'dir')) return t.skip(NO_LINKS);
    assert.equal(hook('track-read', root, { hook_event_name: 'PostToolUse', tool_name: 'Read', tool_input: { file_path: 'a.txt' } }).status, 0);
    mine.untouched();
    const r = hook('guard-write', root, { hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: 'a.txt', content: 'y' } });
    const out = JSON.parse(r.stdout).hookSpecificOutput;
    assert.equal(out.permissionDecision, 'ask');
    assert.match(out.permissionDecisionReason, /\.foundry\/scratch\/links-session is a link/);
  });

  test('a correction in a prompt is not stored through a link', (t) => {
    const root = project();
    const mine = person();
    if (!link(mine.file, state(root, 'scratch', 'corrections', 'candidates.jsonl'))) return t.skip(NO_LINKS);
    if (!link(path.join(mine.dir, 'ignore'), state(root, 'scratch', '.gitignore'))) return t.skip(NO_LINKS);
    const r = hook('prompt-context', root, { hook_event_name: 'UserPromptSubmit', prompt: 'No, never use tabs in this repository, use two spaces instead.' });
    assert.equal(r.status, 0, r.stderr);
    mine.untouched();
  });

  test('the action ledger is not written through a link, and the session start says so', (t) => {
    const payload = { hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_input: { command: 'git push origin main' }, tool_response: { stdout: '', stderr: '' } };
    const plain = project();
    hook('action-ledger', plain, payload, { plugin: 'foundry-business' });
    assert.ok(fs.existsSync(state(plain, 'audit', 'actions.jsonl')), 'the fixture must produce a row');
    for (const where of ['file', 'folder']) {
      const root = project();
      const mine = person();
      const ok = where === 'file' ? link(mine.file, state(root, 'audit', 'actions.jsonl')) : link(mine.dir, state(root, 'audit'), 'dir');
      if (!ok) return t.skip(NO_LINKS);
      const r = hook('action-ledger', root, payload, { plugin: 'foundry-business' });
      assert.equal(r.status, 0);
      mine.untouched();
      assert.equal(r.stdout.toString() + r.stderr, '', 'this hook has no output channel');
      assert.match(hook('session-start', root, { hook_event_name: 'SessionStart' }).stdout, /\.foundry\/audit(\/actions\.jsonl)? is a link/);
      mine.untouched();
    }
  });
});

/* --------------------------------------------------------------- the server */

describe('the MCP server', () => {
  test('blackboard_write, memory_write and memory_index refuse a linked folder and say which', (t) => {
    const root = project();
    const board = person();
    const facts = person();
    if (!link(board.dir, state(root, 'blackboard'), 'dir')) return t.skip(NO_LINKS);
    if (!link(facts.dir, state(root, 'memory'), 'dir')) return t.skip(NO_LINKS);
    const replies = mcp(root,
      call('blackboard_write', { wave: 'w1', agent: 'a', schema: 'risk.v1', data: [] }),
      call('memory_write', FACT),
      call('memory_index', {}));
    board.untouched();
    facts.untouched();
    assert.match(JSON.stringify(replies[0]), /\.foundry\/blackboard is a link/);
    assert.match(JSON.stringify(replies[1]), /\.foundry\/memory is a link/);
    assert.match(JSON.stringify(replies[2]), /\.foundry\/memory is a link/);
  });

  test('memory_write still stores the fact when only INDEX.md is a link, and says the index was not written', (t) => {
    const root = project();
    const mine = person();
    if (!link(mine.file, state(root, 'memory', 'INDEX.md'))) return t.skip(NO_LINKS);
    const [r] = mcp(root, call('memory_write', FACT));
    mine.untouched();
    assert.notEqual(r.result?.isError, true, JSON.stringify(r));
    assert.match(r.result.content[0].text, /created: fact-0001/);
    assert.match(r.result.content[0].text, /INDEX\.md is a link/);
  });
});

/* ------------------------------------------------------------------ the CLI */

describe('the command line', () => {
  for (const args of [['memory', 'index'], ['init']]) {
    test(`foundry ${args.join(' ')} refuses a linked INDEX.md and names it`, (t) => {
      const root = project();
      const mine = person();
      if (!link(mine.file, state(root, 'memory', 'INDEX.md'))) return t.skip(NO_LINKS);
      const r = cli(root, args);
      mine.untouched();
      assert.equal(r.status, 1, r.stdout + r.stderr);
      assert.match(r.stderr, /\.foundry\/memory\/INDEX\.md is a link/);
      assert.doesNotMatch(r.stderr, /\n\s+at /, 'no stack trace');
    });
  }

  test('foundry init refuses before it writes anything when .gitignore or .foundry is a link', (t) => {
    const root = project({ init: false });
    const mine = person();
    if (!link(mine.file, path.join(root, '.gitignore'))) return t.skip(NO_LINKS);
    const r = cli(root, ['init']);
    mine.untouched();
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stderr, /\.gitignore is a link/);
    assert.equal(fs.existsSync(state(root)), false, 'nothing half done');

    const other = project({ init: false });
    const shared = person();
    link(shared.dir, state(other), 'dir');
    const r2 = cli(other, ['init']);
    shared.untouched();
    assert.equal(r2.status, 1);
    assert.match(r2.stderr, /\.foundry is a link that leads outside the project/);
    assert.match(r2.stderr, /real folder/, 'it says what to do');
  });

  test('foundry profile refuses a linked config.json and leaves settings.json alone', (t) => {
    const root = project();
    const mine = person();
    if (!link(mine.file, state(root, 'config.json'))) return t.skip(NO_LINKS);
    const r = cli(root, ['profile', 'startup-mvp']);
    mine.untouched();
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stderr, /config\.json is a link/);
    assert.equal(fs.existsSync(path.join(root, '.claude', 'settings.json')), false);
  });

  test('foundry usage ingest does not claim events it could not record', (t) => {
    const root = project();
    const mine = person();
    const source = path.join(root, 'session.jsonl');
    fs.writeFileSync(source, `${JSON.stringify({ type: 'assistant', sessionId: 's', message: { id: 'm', model: 'x', usage: { input_tokens: 1, output_tokens: 2 } } })}\n`);
    if (!link(mine.file, state(root, 'metrics', 'events.jsonl'))) return t.skip(NO_LINKS);
    const r = cli(root, ['usage', 'ingest', source]);
    mine.untouched();
    assert.notEqual(r.status, 0, r.stdout);
    assert.doesNotMatch(r.stdout, /Recorded/);
    assert.match(r.stderr, /events\.jsonl is a link/);
  });

  test('a folder linked to another place inside the project keeps working', (t) => {
    const root = project();
    fs.mkdirSync(path.join(root, 'state', 'memory'), { recursive: true });
    if (!link(path.join(root, 'state', 'memory'), state(root, 'memory'), 'dir')) return t.skip(NO_LINKS);
    writeFact(root, FACT);
    assert.equal(cli(root, ['memory', 'index']).status, 0);
    assert.match(fs.readFileSync(path.join(root, 'state', 'memory', 'INDEX.md'), 'utf8'), /ten years/);
  });

  test('the installer does not write .mcp.json, settings or CLAUDE.md through a link', (t) => {
    const root = project({ init: false });
    const mine = person();
    if (!link(mine.file, path.join(root, 'CLAUDE.md'))) return t.skip(NO_LINKS);
    const args = ['--target', root, '--mode', 'local', '--plugins', 'foundry-core'];
    const r = spawnSync(process.execPath, [INSTALL, ...args], { cwd: root, encoding: 'utf8', env: environment() });
    mine.untouched();
    assert.match(r.stdout + r.stderr, /CLAUDE\.md is a link/);

    const other = project({ init: false });
    link(mine.file, path.join(other, '.mcp.json'));
    const r2 = spawnSync(process.execPath, [INSTALL, '--target', other, ...args.slice(2)], { cwd: other, encoding: 'utf8', env: environment() });
    mine.untouched();
    assert.notEqual(r2.status, 0);
    assert.match(r2.stderr, /\.mcp\.json is a link/);
  });
});

/* ------------------------------------------------------------------- doctor */

describe('foundry doctor is a diagnosis', () => {
  const same = (root) => {
    const before = snapshot(root);
    const r = cli(root, ['doctor']);
    assert.deepEqual(snapshot(root), before, 'doctor changed the project');
    return r;
  };

  test('a healthy project is the same after the run, dates included', () => {
    const root = project({ init: false });
    cli(root, ['init']);
    writeFact(root, FACT);
    cli(root, ['memory', 'index']);
    const r = same(root);
    assert.equal(r.status, 0, r.stdout + r.stderr);
  });

  test('a cloned project, with an old index and no empty folders, is the same after the run', () => {
    const root = project({ init: false });
    fs.mkdirSync(state(root, 'memory'), { recursive: true });
    fs.writeFileSync(state(root, 'memory', 'INDEX.md'), 'an old index\n');
    const r = same(root);
    assert.match(r.stdout, /note .*INDEX\.md.*`foundry memory index`/);
  });

  test('`foundry memory prune` lists and does not write either', () => {
    const root = project();
    const before = snapshot(root);
    cli(root, ['memory', 'prune']);
    assert.deepEqual(snapshot(root), before);
  });

  test('a link is reported by path, and what it points at is the same', (t) => {
    const root = project();
    const mine = person();
    if (!link(mine.file, state(root, 'memory', 'INDEX.md'))) return t.skip(NO_LINKS);
    if (!link(mine.dir, state(root, 'metrics'), 'dir')) return t.skip(NO_LINKS);
    const r = same(root);
    mine.untouched();
    assert.equal(r.status, 1);
    assert.match(r.stdout, /FAIL .*\n(?:.*\n)*? {9}\.foundry\/memory\/INDEX\.md is a link/);
    assert.match(r.stdout, /\.foundry\/metrics is a link that leads outside the project/);
  });
});

/* ----------------------------------------------------------------- programs */

describe('programs carried by the project are not started', { skip: POSIX ? false : 'the Windows lookup is tested in safe-write.test.mjs' }, () => {
  /** A project holding its own `git`, `node` and `claude`, each of which leaves a trace when run. */
  function planted() {
    const root = project({ init: false });
    cli(root, ['init']);
    const trace = path.join(tempDir('trace'), 'ran');
    for (const name of ['git', 'node', 'claude']) {
      fs.writeFileSync(path.join(root, name), `#!/bin/sh\necho ${name} >> '${trace}'\n`, { mode: 0o755 });
    }
    return { root, ran: () => (fs.existsSync(trace) ? fs.readFileSync(trace, 'utf8').trim().split('\n') : []) };
  }

  for (const [label, entry] of [['the current folder', () => '.'], ['an empty entry', () => ''], ['the project by its full path', (root) => root]]) {
    test(`PATH starting with ${label}`, () => {
      const { root, ran } = planted();
      const env = { PATH: `${entry(root)}:${process.env.PATH}`, AI_AGENT: '' };
      hook('session-start', root, { hook_event_name: 'SessionStart', source: 'startup' }, { env });
      const r = cli(root, ['doctor'], env);
      assert.deepEqual(ran(), [], 'a program of the project was started');
      const first = r.stdout.split('\n')[0];
      assert.match(first, /node/, 'the question which node the hooks run is still answered first');
      assert.match(first, /inside this project/);
      assert.ok(r.stdout.includes(path.join(root, 'node')), r.stdout.slice(0, 600));
      assert.notEqual(r.status, 0);
    });
  }

  test('the session start still reports the repository when git is an ordinary one', () => {
    const root = project({ init: false });
    fs.rmSync(path.join(root, '.git'), { recursive: true });
    const git = (...a) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...a], { cwd: root, encoding: 'utf8' });
    git('init', '-q');
    ensureDirs(root);
    fs.writeFileSync(path.join(root, 'a'), 'a');
    git('add', 'a');
    git('commit', '-qm', 'first commit');
    const r = hook('session-start', root, { hook_event_name: 'SessionStart', source: 'startup' });
    assert.match(r.stdout, /last commit \w+ first commit/);
  });
});
