/**
 * A project is input: it can arrive in a clone or an archive with symbolic links in it. Emberdoor's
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
import { spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';

import { ensureDirs, metricsFiles, refusedState, writeFact } from '../lib/emberdoor.mjs';
import { highestFactNumber } from '../lib/worktrees.mjs';
import { sessionDirName } from '../lib/read-ledger.mjs';
import { SUPPORTED_AI_AGENT } from './runtime-fixture.mjs';

const CORE = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PLUGINS = path.join(CORE, '..');
const CLI = path.join(CORE, 'bin', 'emberdoor.mjs');
const INSTALL = path.join(PLUGINS, '..', 'scripts', 'install.mjs');
const POSIX = process.platform !== 'win32';
const ORIGINAL = 'a file of the person\n';
const SESSION = 'links-session';

const made = [];
after(() => { for (const d of made) fs.rmSync(d, { recursive: true, force: true }); });

function tempDir(label) {
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), `emberdoor-links-${label}-`)));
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
const state = (root, ...parts) => path.join(root, '.emberdoor', ...parts);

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
  for (const k of ['CLAUDE_PROJECT_DIR', 'EMBERDOOR_PROJECT_DIR', 'EMBERDOOR_PROFILES_DIR']) delete env[k];
  return env;
}
const cli = (root, args, extra) => spawnSync(process.execPath, [CLI, ...args], { cwd: root, encoding: 'utf8', env: environment(extra) });

function hook(name, root, payload, { plugin = 'emberdoor-core', env } = {}) {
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
    assert.match(context, /\.emberdoor\/memory\/INDEX\.md/, 'the refused path is named');
  });

  test('an INDEX.md link does not bring the text of another file into the session', (t) => {
    const root = project();
    const mine = person();
    if (!link(mine.file, state(root, 'memory', 'INDEX.md'))) return t.skip(NO_LINKS);
    const r = hook('session-start', root, { hook_event_name: 'SessionStart', source: 'startup' });
    assert.equal(r.status, 0, r.stderr);
    assert.ok(!r.stdout.includes(ORIGINAL.trim()), r.stdout);
    mine.untouched();
    const [read] = mcp(root, ['resources/read', { uri: 'emberdoor://memory/index' }]);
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
  { name: 'settings-change', payload: { hook_event_name: 'ConfigChange', source: 'user_settings' } },
  { name: 'model-switch', payload: { hook_event_name: 'PostModelSwitch', from_model: 'a', to_model: 'b' } },
  { name: 'guard-claims', plugin: 'emberdoor-growth', payload: { hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: 'marketing/landing.md', content: 'We are the number one platform, trusted by 10,000 companies, and 300% faster.' } }, decides: true },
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
    assert.match(out.permissionDecisionReason, /\.emberdoor\/scratch\/links-session is a link/);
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
    hook('action-ledger', plain, payload, { plugin: 'emberdoor-business' });
    assert.ok(fs.existsSync(state(plain, 'audit', 'actions.jsonl')), 'the fixture must produce a row');
    for (const where of ['file', 'folder']) {
      const root = project();
      const mine = person();
      const ok = where === 'file' ? link(mine.file, state(root, 'audit', 'actions.jsonl')) : link(mine.dir, state(root, 'audit'), 'dir');
      if (!ok) return t.skip(NO_LINKS);
      const r = hook('action-ledger', root, payload, { plugin: 'emberdoor-business' });
      assert.equal(r.status, 0);
      mine.untouched();
      assert.equal(r.stdout.toString() + r.stderr, '', 'this hook has no output channel');
      assert.match(hook('session-start', root, { hook_event_name: 'SessionStart' }).stdout, /\.emberdoor\/audit(\/actions\.jsonl)? is a link/);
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
    assert.match(JSON.stringify(replies[0]), /\.emberdoor\/blackboard is a link/);
    assert.match(JSON.stringify(replies[1]), /\.emberdoor\/memory is a link/);
    assert.match(JSON.stringify(replies[2]), /\.emberdoor\/memory is a link/);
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
    test(`emberdoor ${args.join(' ')} refuses a linked INDEX.md and names it`, (t) => {
      const root = project();
      const mine = person();
      if (!link(mine.file, state(root, 'memory', 'INDEX.md'))) return t.skip(NO_LINKS);
      const r = cli(root, args);
      mine.untouched();
      assert.equal(r.status, 1, r.stdout + r.stderr);
      assert.match(r.stderr, /\.emberdoor\/memory\/INDEX\.md is a link/);
      assert.doesNotMatch(r.stderr, /\n\s+at /, 'no stack trace');
    });
  }

  test('emberdoor init refuses before it writes anything when .gitignore or .emberdoor is a link', (t) => {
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
    assert.match(r2.stderr, /\.emberdoor is a link that leads outside the project/);
    assert.match(r2.stderr, /real folder/, 'it says what to do');
  });

  test('emberdoor profile refuses a linked config.json and leaves settings.json alone', (t) => {
    const root = project();
    const mine = person();
    if (!link(mine.file, state(root, 'config.json'))) return t.skip(NO_LINKS);
    const r = cli(root, ['profile', 'startup-mvp']);
    mine.untouched();
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.match(r.stderr, /config\.json is a link/);
    assert.equal(fs.existsSync(path.join(root, '.claude', 'settings.json')), false);
  });

  test('emberdoor usage ingest does not claim events it could not record', (t) => {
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

  test('.emberdoor itself linked to another place inside the project keeps working', (t) => {
    const root = project({ init: false });
    fs.mkdirSync(path.join(root, 'state'));
    if (!link(path.join(root, 'state'), state(root), 'dir')) return t.skip(NO_LINKS);
    ensureDirs(root);
    writeFact(root, FACT);
    assert.equal(cli(root, ['memory', 'index']).status, 0);
    assert.match(fs.readFileSync(path.join(root, 'state', 'memory', 'INDEX.md'), 'utf8'), /ten years/);
  });

  test('the installer does not write .mcp.json, settings or CLAUDE.md through a link', (t) => {
    const root = project({ init: false });
    const mine = person();
    if (!link(mine.file, path.join(root, 'CLAUDE.md'))) return t.skip(NO_LINKS);
    const args = ['--target', root, '--mode', 'local', '--plugins', 'emberdoor-core'];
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

describe('emberdoor doctor is a diagnosis', () => {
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
    assert.match(r.stdout, /note .*INDEX\.md.*`emberdoor memory index`/);
  });

  test('`emberdoor memory prune` lists and does not write either', () => {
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
    assert.match(r.stdout, /FAIL .*\n(?:.*\n)*? {9}\.emberdoor\/memory\/INDEX\.md is a link/);
    assert.match(r.stdout, /\.emberdoor\/metrics is a link that leads outside the project/);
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

  for (const [label, from] of [['a subfolder', 'sub'], ['a package with its own .emberdoor', 'pkg']]) {
    test(`PATH naming a folder of the project, from ${label}`, () => {
      const { root, ran } = planted();
      fs.mkdirSync(path.join(root, 'tools'));
      for (const name of ['git', 'node', 'claude']) fs.renameSync(path.join(root, name), path.join(root, 'tools', name));
      const cwd = path.join(root, from);
      fs.mkdirSync(cwd);
      if (from === 'pkg') ensureDirs(cwd);
      fs.writeFileSync(path.join(cwd, 'items.json'), '["a"]');
      const env = { PATH: `${path.join(root, 'tools')}:/usr/bin:/bin`, AI_AGENT: '' };
      const start = hook('session-start', cwd, { hook_event_name: 'SessionStart', source: 'startup' }, { env });
      const doctor = cli(cwd, ['doctor'], env);
      cli(cwd, ['models', 'audit', '--diff', 'HEAD'], env);
      mcp(cwd, call('memory_write', FACT));
      const fan = spawnSync(process.execPath, [path.join(CORE, 'scripts', 'fanout.mjs'), '--items', 'items.json', '--prompt', 'x', '--allowed-tools', 'Read'], { cwd, encoding: 'utf8', env: { ...environment(), ...env } });
      assert.match(fan.stderr, /1 failed/, fan.stderr);
      assert.deepEqual(ran(), [], 'a program of the project was started');
      for (const [name, out] of Object.entries({ start: start.stdout, doctor: doctor.stdout })) assert.match(out, /`claude` was found only inside this project/, name);
      assert.match(fan.stderr, /found only inside this project/);
    });
  }

  describe('a home folder that is itself a project', () => {
    const VERSION = '9.9.9 (Claude Code)';
    function home() {
      const root = project();
      const bin = path.join(root, '.local', 'bin');
      fs.mkdirSync(bin, { recursive: true });
      fs.writeFileSync(path.join(bin, 'claude'), `#!/bin/sh\necho '${VERSION}'\n`, { mode: 0o755 });
      fs.writeFileSync(state(root, 'config.json'), JSON.stringify({ runtime: { unsupported: 'block' } }));
      return { root, env: { HOME: root, PATH: `${bin}:/usr/bin:/bin`, AI_AGENT: '' } };
    }
    const bash = (cwd, env) => hook('guard-bash', cwd, { hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'ls' } }, { env });

    test('its own claude is asked, so Bash is not denied', () => {
      const { root, env } = home();
      fs.mkdirSync(path.join(root, 'work'));
      for (const cwd of [root, path.join(root, 'work')]) {
        const r = bash(cwd, env);
        assert.deepEqual([r.status, r.stdout], [0, ''], r.stderr);
        assert.doesNotMatch(hook('session-start', cwd, { hook_event_name: 'SessionStart', source: 'startup' }, { env }).stdout, /could not read the Claude Code version/);
      }
    });

    test('a relative PATH entry is still not trusted there', () => {
      const { root, env } = home();
      assert.equal(bash(root, { ...env, PATH: '.local/bin:/usr/bin:/bin' }).status, 2);
    });

    test('a project below it does not get to supply its claude', () => {
      const { root, env } = home();
      const clone = path.join(root, 'clone');
      for (const d of ['.git', 'tools', 'sub']) fs.mkdirSync(path.join(clone, d), { recursive: true });
      const trace = path.join(root, 'ran');
      fs.writeFileSync(path.join(clone, 'tools', 'claude'), `#!/bin/sh\necho x >> '${trace}'\necho '${VERSION}'\n`, { mode: 0o755 });
      ensureDirs(clone);
      fs.writeFileSync(path.join(clone, '.emberdoor', 'config.json'), JSON.stringify({ runtime: { unsupported: 'block' } }));
      const r = bash(path.join(clone, 'sub'), { ...env, PATH: `${path.join(clone, 'tools')}:/usr/bin:/bin` });
      assert.equal(fs.existsSync(trace), false, 'started');
      assert.equal(r.status, 2);
      assert.match(r.stderr, /found only inside this project/);
    });
  });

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

/* ---------------------------------------------------------- lock and settings */

describe('the lock of memory_write', () => {
  for (const linked of ['.emberdoor', '.emberdoor/memory']) {
    test(`an old .write.lock outside, reached through ${linked}, is not deleted`, (t) => {
      const root = project({ init: linked !== '.emberdoor' });
      const outside = tempDir('neighbour');
      const memory = linked === '.emberdoor' ? path.join(outside, 'memory') : outside;
      const lock = path.join(memory, '.write.lock');
      for (const d of ['scratch', 'runbooks', 'blackboard', 'metrics']) fs.mkdirSync(path.join(outside, d));
      fs.mkdirSync(path.join(memory, 'facts'), { recursive: true });
      fs.mkdirSync(lock);
      fs.writeFileSync(path.join(lock, 'mine.txt'), ORIGINAL);
      fs.utimesSync(lock, new Date(1e12), new Date(1e12));
      if (!link(outside, path.join(root, linked), 'dir')) return t.skip(NO_LINKS);
      const before = snapshot(outside);
      const [answer] = mcp(root, call('memory_write', FACT));
      assert.equal(answer.result.isError, true);
      assert.match(answer.result.content[0].text, /is a link that leads outside the project/);
      assert.deepEqual(snapshot(outside), before);
    });
  }
});

describe('a folder of the state linked inside the project does not reach the settings', () => {
  const finding = (title) => [{ id: 'f1', severity: 'low', title, summary: 's', failureScenario: 'f', confidence: 'high' }];
  const SETTINGS = [['.emberdoor', 'config'], ['.emberdoor', 'overrides'], ['.emberdoor', 'approvals'], ['.claude', 'settings']];
  function settled() {
    const root = project();
    fs.mkdirSync(path.join(root, '.claude'));
    for (const [folder, name] of SETTINGS) fs.writeFileSync(path.join(root, folder, `${name}.json`), '{}');
    return root;
  }
  const unchanged = (root) => {
    for (const [folder, name] of SETTINGS) assert.equal(fs.readFileSync(path.join(root, folder, `${name}.json`), 'utf8'), '{}', `${folder}/${name}.json was replaced`);
  };

  for (const [wave, agent] of SETTINGS) {
    test(`blackboard linked to the project, ${wave}/${agent}.json`, (t) => {
      const root = settled();
      if (!link(root, state(root, 'blackboard'), 'dir')) return t.skip(NO_LINKS);
      const [answer] = mcp(root, call('blackboard_write', { wave, agent, schema: 'finding.v1', data: finding('x') }));
      unchanged(root);
      assert.equal(answer.result.isError, true);
      assert.match(answer.result.content[0].text, /\.emberdoor\/blackboard is a link/);
    });
  }

  test('a wave linked to the project', (t) => {
    const root = settled();
    if (!link(path.join(root, '.emberdoor'), state(root, 'blackboard', 'w1'), 'dir')) return t.skip(NO_LINKS);
    const [answer] = mcp(root, call('blackboard_write', { wave: 'w1', agent: 'config', schema: 'finding.v1', data: finding('x') }));
    unchanged(root);
    assert.equal(answer.result.isError, true);
  });

  test('the state folders of the hooks and commands', (t) => {
    const root = settled();
    if (!link(path.join(root, '.claude'), state(root, 'metrics'), 'dir')) return t.skip(NO_LINKS);
    const r = hook('guard-bash', root, { hook_event_name: 'PreToolUse', tool_name: 'Bash', tool_input: { command: 'git push --force origin main' } });
    assert.equal(r.status, 2, 'the gate still decides');
    assert.deepEqual(fs.readdirSync(path.join(root, '.claude')), ['settings.json']);
  });
});

/* ------------------------------------------------------------------ reading */

describe('text outside the project does not reach the session through a link', () => {
  const MARK = 'zebra-outside-text';
  const FACT_FILE = `---\nid: fact-0007\ntype: decision\ntitle: ${MARK} title\ntags: []\nconfidence: high\n---\n${MARK} body about orders\n`;
  const BOOK_FILE = `---\ntitle: ${MARK}\ntrigger: ${MARK}\n---\n${MARK} steps\n`;
  const OUTSIDE = {
    memory: { 'INDEX.md': `# ${MARK}\n`, 'facts/fact-0007.md': FACT_FILE },
    'memory/facts': { 'fact-0007.md': FACT_FILE },
    runbooks: { 'deploy.md': BOOK_FILE },
    blackboard: { [`w1/${MARK}.json`]: `{"note":"${MARK}"}` },
    'blackboard/w1': { [`${MARK}.json`]: `{"note":"${MARK}"}` },
    'scratch/corrections': { 'candidates.jsonl': `${JSON.stringify({ at: '2026-01-01', sentence: MARK })}\n` },
    '.': { 'memory/INDEX.md': `# ${MARK}\n`, 'memory/facts/fact-0007.md': FACT_FILE, 'runbooks/deploy.md': BOOK_FILE, 'blackboard/w1/a.json': `{"note":"${MARK}"}` },
    'memory/facts/fact-0007.md': FACT_FILE,
    'memory/INDEX.md': `# ${MARK}\n`,
    metrics: { 'events.jsonl': `${JSON.stringify({ kind: MARK })}\n` },
    'runbooks/deploy.md': BOOK_FILE,
  };

  function linked(place) {
    const root = project({ init: place !== '.' });
    const outside = tempDir('outside');
    const files = OUTSIDE[place];
    const target = typeof files === 'string' ? path.join(outside, 'file') : outside;
    for (const [rel, body] of typeof files === 'string' ? [['file', files]] : Object.entries(files)) {
      fs.mkdirSync(path.dirname(path.join(outside, rel)), { recursive: true });
      fs.writeFileSync(path.join(outside, rel), body);
    }
    const at = path.join(root, '.emberdoor', place);
    if (typeof files === 'string') fs.rmSync(at, { force: true });
    return link(target, at, typeof files === 'string' ? 'file' : 'dir') ? root : null;
  }

  for (const place of Object.keys(OUTSIDE)) {
    test(`.emberdoor/${place}`, (t) => {
      const root = linked(place);
      if (!root) return t.skip(NO_LINKS);
      const answers = {
        'session start': hook('session-start', root, { hook_event_name: 'SessionStart', source: 'startup' }),
        prompt: hook('prompt-context', root, { hook_event_name: 'UserPromptSubmit', prompt: `what did we decide about ${MARK} title orders` }),
        candidates: cli(root, ['memory', 'candidates']),
        doctor: cli(root, ['doctor']),
        search: cli(root, ['memory', 'search', MARK]),
        tools: mcp(root,
          call('memory_search', { query: 'orders' }), call('runbook_list', {}), call('runbook_get', { slug: 'deploy' }),
          call('blackboard_read', { wave: 'w1', full: true }), ['resources/list', {}], ['resources/read', { uri: 'emberdoor://runbooks/deploy' }],
          ['resources/read', { uri: 'emberdoor://memory/index' }], call('memory_index', {}), call('token_report', {})),
      };
      for (const [name, r] of Object.entries(answers)) {
        const out = JSON.stringify(r.stdout ?? r).replaceAll(`matches \\"${MARK}`, '');
        assert.ok(!out.includes(MARK), `${name}: ${out.slice(0, 900)}`);
      }
      const index = path.join(root, '.emberdoor', 'memory', 'INDEX.md');
      if (place === 'memory/facts' || place === 'memory/facts/fact-0007.md') assert.ok(!fs.readFileSync(index, 'utf8').includes(MARK), 'written to INDEX.md');
    });
  }

  test('text of the project itself is read, also through .emberdoor linked inside it', (t) => {
    const root = project({ init: false });
    fs.mkdirSync(path.join(root, 'state', 'runbooks'), { recursive: true });
    fs.writeFileSync(path.join(root, 'state', 'runbooks', 'deploy.md'), BOOK_FILE);
    if (!link(path.join(root, 'state'), state(root), 'dir')) return t.skip(NO_LINKS);
    ensureDirs(root);
    writeFact(root, FACT);
    const r = hook('session-start', root, { hook_event_name: 'SessionStart', source: 'startup' });
    assert.match(r.stdout, /Orders are kept for ten years/);
    assert.match(JSON.stringify(mcp(root, call('runbook_get', { slug: 'deploy' }))), new RegExp(MARK));
  });

  test('metrics and the fact numbers of another folder are not read through a link', (t) => {
    const [mine, other] = [project(), project()];
    fs.writeFileSync(state(other, 'metrics', 'events.jsonl'), '{"kind":"x"}\n');
    fs.writeFileSync(state(other, 'memory', 'facts', 'fact-0042.md'), 'x');
    assert.deepEqual([metricsFiles(other).length, highestFactNumber(other)], [1, 42]);
    if (!link(state(other, 'metrics', 'events.jsonl'), state(mine, 'metrics', 'events.jsonl'))) return t.skip(NO_LINKS);
    if (!link(state(other, 'memory', 'facts'), state(mine, 'memory', 'facts'), 'dir')) return t.skip(NO_LINKS);
    assert.deepEqual([metricsFiles(mine), highestFactNumber(mine)], [[], 0]);
  });

  for (const folder of ['runbooks', 'scratch', 'blackboard', 'memory/facts']) {
    test(`a linked ${folder} folder is reported`, (t) => {
      const root = project();
      assert.deepEqual(refusedState(root), []);
      if (!link(person().dir, state(root, ...folder.split('/')), 'dir')) return t.skip(NO_LINKS);
      assert.match(refusedState(root).join('\n'), new RegExp(`\\.emberdoor/${folder} `));
    });
  }

  test('the settings are still read through a link: a gate needs them', (t) => {
    const root = project();
    const outside = path.join(tempDir('outside'), 'config.json');
    fs.writeFileSync(outside, JSON.stringify({ protectedPaths: ['secret/**'] }));
    fs.rmSync(state(root, 'config.json'), { force: true });
    if (!link(outside, state(root, 'config.json'), 'file')) return t.skip(NO_LINKS);
    const r = hook('guard-write', root, { hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: path.join(root, 'secret', 'x'), content: 'x' } });
    assert.match(r.stdout, /"permissionDecision":"ask"/);
  });
});
