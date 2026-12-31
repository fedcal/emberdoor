/**
 * The setting `hookStdin` (ROADMAP M95, D66): the idle deadline and the payload cap of one hook, raised and lowered by a
 * project. The pure rules first, then real hooks, started as Claude Code starts them.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { ensureDirs, readConfig } from '../lib/emberdoor.mjs';
import { loadHookRegistry } from '../lib/hook-registry.mjs';
import { MAX_BYTES, boundedStdin, lowestStdin, stdinFindings, stdinLimitsOf } from '../lib/stdin-limits.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGINS = path.join(HERE, '..', '..');
const CORE = path.join(PLUGINS, 'emberdoor-core');
const CLI = path.join(CORE, 'bin', 'emberdoor.mjs');
const made = [];
after(() => { for (const d of made) fs.rmSync(d, { recursive: true, force: true }); });

function project(config) {
  const dir = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-hookstdin-')));
  made.push(dir);
  fs.mkdirSync(path.join(dir, '.git'));
  ensureDirs(dir);
  fs.writeFileSync(path.join(dir, '.emberdoor', 'config.json'), JSON.stringify(config));
  return dir;
}

/** Starts a hook, writes `text`, and leaves the pipe open unless `close`. */
function run(file, cwd, { text = '', close = false } = {}) {
  return new Promise((resolve) => {
    const env = { ...process.env, CLAUDE_PROJECT_DIR: cwd };
    const started = Date.now();
    const child = spawn(process.execPath, [file], { cwd, env, stdio: ['pipe', 'pipe', 'pipe'] });
    let err = '';
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.stderr.on('data', (d) => { err += d; });
    child.stdin.on('error', () => {});
    const killer = setTimeout(() => child.kill('SIGKILL'), 30_000);
    child.on('close', (status, signal) => { clearTimeout(killer); resolve({ status, signal, out, err, ms: Date.now() - started }); });
    child.stdin.write(text);
    if (close) child.stdin.end();
  });
}
const GUARD = path.join(CORE, 'hooks', 'guard-bash.mjs');
const CLAIMS = path.join(PLUGINS, 'emberdoor-growth', 'hooks', 'guard-claims.mjs');
const call = (command) => JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Bash', session_id: 's', tool_input: { command } });

describe('the rules', () => {
  test('a value above and a value below the declared one are both accepted', () => {
    const declared = { idleMs: 2000, maxBytes: 1000 };
    assert.deepEqual(boundedStdin(declared, { idleMs: 5000, maxBytes: 9000 }, 15_000), { idleMs: 5000, maxBytes: 9000, held: [], kept: [] });
    assert.deepEqual(boundedStdin(declared, { idleMs: 100 }, 15_000), { idleMs: 100, maxBytes: 1000, held: [], kept: [] });
  });
  test('no value makes a gate outlast its timeout, or read without an end', () => {
    assert.deepEqual(boundedStdin({ idleMs: 2000, maxBytes: 1000 }, { idleMs: 60_000, maxBytes: 1e12 }, 15_000), { idleMs: 7500, maxBytes: MAX_BYTES, held: ['idleMs', 'maxBytes'], kept: [] });
  });
  test('a stop gate cannot be switched off by a low limit: its limits are only raised', () => {
    const setting = { 'stop-verify': { idleMs: 1, maxBytes: 64 * 1024 * 1024 } };
    assert.deepEqual(stdinLimitsOf(CORE, 'stop-verify.mjs', () => setting), { idleMs: 2000, maxBytes: 64 * 1024 * 1024 });
    const { notes } = stdinFindings(setting, loadHookRegistry({ pluginsDir: PLUGINS }).registrations);
    assert.match(notes.join(), /stop-verify\.idleMs" is 1; 2000 is in force, because a stop gate gives no opinion at its limit: a lower one would switch it off/);
  });
  test('several folders: the lower limit, hook by hook', () => {
    assert.deepEqual(lowestStdin([{ a: { idleMs: 5 } }, undefined, { a: { idleMs: 3, maxBytes: 9 }, b: { maxBytes: 1 } }]), { a: { idleMs: 3, maxBytes: 9 }, b: { maxBytes: 1 } });
    assert.equal(lowestStdin([undefined, undefined]), undefined);
  });
  test('a setting that cannot be read leaves the declared limits', () => {
    assert.deepEqual(stdinLimitsOf(CORE, 'guard-bash.mjs', () => { throw new Error('x'); }), { idleMs: 2000, maxBytes: 4194304 });
  });
  test('the shape is checked, and a wrong one is reported and not applied', () => {
    for (const bad of [[], { 'guard-bash': 5 }, { 'guard-bash': {} }, { 'guard-bash': { idleMs: 0 } }, { 'guard-bash': { idleMs: 1.5 } }, { 'guard-bash': { idle: 5 } }, { 'Guard Bash': { idleMs: 5 } }]) {
      const read = readConfig(project({ hookStdin: bad }));
      assert.equal(read.config.hookStdin, undefined, JSON.stringify(bad));
      assert.equal(read.issues.length, 1);
      assert.match(read.issues[0], /"hookStdin" must be an object of the form/);
    }
  });
  test('findings: a name that is no hook, a hook with fixed limits, a value held at a ceiling', () => {
    const { registrations } = loadHookRegistry({ pluginsDir: PLUGINS });
    const found = stdinFindings({ 'guard-bsh': { idleMs: 5 }, 'office-record': { idleMs: 5 }, 'guard-bash': { idleMs: 60_000 }, 'guard-write': { idleMs: 3000 } }, registrations);
    assert.equal(found.issues.length, 2);
    assert.match(found.issues[0], /"guard-bsh", which no enabled plugin registers/);
    assert.match(found.issues[1], /"office-record", whose limits are fixed/);
    assert.deepEqual(found.notes.length, 1);
    assert.match(found.notes[0], /guard-bash\.idleMs" is 60000; 7500 is in force/);
  });
});

describe('real hooks', () => {
  for (const [file, id] of [[GUARD, 'guard-bash'], [CLAIMS, 'guard-claims']]) {
    test(`${id}: a lower deadline is the one in force, and a gate still denies at it`, async () => {
      const r = await run(file, project({ hookStdin: { [id]: { idleMs: 150 } } }));
      assert.equal(r.signal, null);
      assert.equal(r.status, 2, r.err);
      assert.match(r.err, /stdin was not closed within 150 ms/);
    });
    test(`${id}: a higher deadline is the one in force`, async () => {
      const r = await run(file, project({ hookStdin: { [id]: { idleMs: 3000 } } }));
      assert.equal(r.status, 2, r.err);
      assert.match(r.err, /stdin was not closed within 3000 ms/);
      assert.ok(r.ms >= 3000, `${r.ms} ms`);
    });
  }
  test('a lower cap denies what the default reads, and a higher one reads what the default denies', async () => {
    const small = project({ hookStdin: { 'guard-bash': { maxBytes: 100 } } });
    const denied = await run(GUARD, small, { text: call(`echo ${'a'.repeat(200)}`), close: true });
    assert.equal(denied.status, 2);
    assert.match(denied.err, /larger than the 100-byte limit/);
    // Over the declared 4 MiB: read to the end now, so the reason is the length of the command and not the payload.
    const text = JSON.stringify({ hook_event_name: 'PreToolUse', tool_name: 'Bash', session_id: 's', other: 'a'.repeat(5 * 1024 * 1024), tool_input: { command: 'git status' } });
    assert.match((await run(GUARD, project({}), { text, close: true })).err, /larger than the 4194304-byte limit/);
    const read = await run(GUARD, project({ hookStdin: { 'guard-bash': { maxBytes: 8388608 } } }), { text, close: true });
    assert.deepEqual([read.status, read.out], [0, ''], read.err);
  });
  test('hooks list --json prints the limits in force', () => {
    const cwd = project({ hookStdin: { 'guard-bash': { idleMs: 60_000 }, 'stop-verify': { idleMs: 1 } } });
    const env = { ...process.env };
    delete env.CLAUDE_PROJECT_DIR;
    const r = spawnSync(process.execPath, [CLI, 'hooks', 'list', '--json', '--plugins-dir', PLUGINS], { cwd, env, encoding: 'utf8', timeout: 60_000 });
    const idle = (id) => JSON.parse(r.stdout).registrations.find((x) => x.id === id).stdin.idleMs;
    assert.deepEqual(['guard-bash', 'stop-verify', 'guard-write'].map(idle), [7500, 2000, 2000]);
  });
  test('doctor fails on a name that is no hook and says which ceiling holds', () => {
    const cwd = project({ hookStdin: { nohook: { idleMs: 5 }, 'guard-bash': { idleMs: 60_000 } } });
    const env = { ...process.env };
    delete env.CLAUDE_PROJECT_DIR;
    const r = spawnSync(process.execPath, [CLI, 'doctor'], { cwd, env, encoding: 'utf8', timeout: 60_000 });
    assert.match(r.stdout, /every hook named by hookStdin takes the setting/);
    assert.match(r.stdout, /names "nohook", which no enabled plugin registers/);
    assert.match(r.stdout, /7500 is in force/);
    assert.notEqual(r.status, 0);
  });
});
