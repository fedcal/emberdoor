/**
 * Issue #159 — the CLI and the MCP server resolve the project root with one function
 * (resolveProjectRoot in lib/emberdoor.mjs): EMBERDOOR_PROJECT_DIR pins the root, CLAUDE_PROJECT_DIR
 * and the working directory are walked up from.
 */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { resolveProjectRoot } from '../lib/emberdoor.mjs';

const CORE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const CLI = path.join(CORE, 'bin', 'emberdoor.mjs');
const SERVER = path.join(CORE, 'mcp', 'server.mjs');
const dirs = [];
const tmp = (p) => { const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), p))); dirs.push(d); return d; };
after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });
const same = (a, b) => assert.equal(fs.realpathSync(a), fs.realpathSync(b));

/** An initialised project with a package directory below it. */
function project() {
  const root = tmp('emberdoor-root-');
  fs.mkdirSync(path.join(root, '.git'));
  fs.mkdirSync(path.join(root, '.emberdoor'));
  const sub = path.join(root, 'packages', 'api');
  fs.mkdirSync(sub, { recursive: true });
  return { root, sub };
}
function envWith(extra, home) {
  const env = { ...process.env, HOME: home, USERPROFILE: home, ...extra };
  for (const k of ['EMBERDOOR_PROJECT_DIR', 'CLAUDE_PROJECT_DIR']) if (!(k in extra)) delete env[k];
  return env;
}
/** The root the CLI reports (`Project root:` line of `emberdoor help`). */
function cliRoot(cwd, extra) {
  const r = spawnSync('node', [CLI, 'help'], { cwd, env: envWith(extra, cwd), encoding: 'utf8' });
  return /^Project root: (.+)$/m.exec(r.stdout)[1].trim();
}
/** One memory_write through the real server; returns the reply text. */
function mcpWrite(cwd, extra, title = 'Root resolution probe') {
  const lines = [
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '0' } } },
    { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'memory_write', arguments: { title, body: 'Written to find out which checkout the server governs.', type: 'domain' } } },
  ].map((l) => JSON.stringify(l)).join('\n') + '\n';
  const r = spawnSync('node', [SERVER], { cwd, input: lines, env: envWith(extra, cwd), encoding: 'utf8', timeout: 10_000 });
  const reply = r.stdout.split('\n').filter(Boolean).map((l) => JSON.parse(l)).find((m) => m.id === 2);
  assert.ok(reply?.result, r.stdout + r.stderr);
  return reply.result.content[0].text;
}
const factsIn = (dir) => { try { return fs.readdirSync(path.join(dir, '.emberdoor', 'memory', 'facts')); } catch { return []; } };

describe('resolveProjectRoot (#159)', () => {
  test('EMBERDOOR_PROJECT_DIR pins the root; CLAUDE_PROJECT_DIR and cwd are walked up from', () => {
    const { root, sub } = project();
    same(resolveProjectRoot({ env: { EMBERDOOR_PROJECT_DIR: sub }, cwd: root }), sub);
    same(resolveProjectRoot({ env: { CLAUDE_PROJECT_DIR: sub }, cwd: os.tmpdir() }), root);
    same(resolveProjectRoot({ env: {}, cwd: sub }), root);
    same(resolveProjectRoot({ env: { EMBERDOOR_PROJECT_DIR: sub, CLAUDE_PROJECT_DIR: root }, cwd: root }), sub);
  });

  test('the CLI and the MCP server name the same directory for the same environment', () => {
    for (const [label, mk, want] of [
      ['EMBERDOOR_PROJECT_DIR set to a package directory: pinned', (p) => ({ EMBERDOOR_PROJECT_DIR: p.sub }), (p) => p.sub],
      ['CLAUDE_PROJECT_DIR set to a package directory: the governing root', (p) => ({ CLAUDE_PROJECT_DIR: p.sub }), (p) => p.root],
      ['neither: walked up from the working directory', () => ({}), (p) => p.root],
    ]) {
      const p = project();
      same(cliRoot(p.sub, mk(p)), want(p));
      mcpWrite(p.sub, mk(p));
      const other = want(p) === p.root ? p.sub : p.root;
      assert.equal(factsIn(want(p)).length, 1, `${label}: the server must write under ${want(p)}`);
      assert.equal(factsIn(other).length, 0, label);
    }
  });

  test('the plugin starts its server with CLAUDE_PROJECT_DIR, so a session opened in a subdirectory finds the governing .emberdoor/', () => {
    const env = JSON.parse(fs.readFileSync(path.join(CORE, '.mcp.json'), 'utf8')).mcpServers.emberdoor.env;
    assert.deepEqual(env, { CLAUDE_PROJECT_DIR: '${CLAUDE_PROJECT_DIR}', EMBERDOOR_TASK_ORDER: '${EMBERDOOR_TASK_ORDER:-}' });
  });

  test('neither entry point resolves the root on its own', () => {
    for (const rel of ['bin/emberdoor.mjs', 'mcp/server.mjs']) {
      const src = fs.readFileSync(path.join(CORE, rel), 'utf8');
      assert.match(src, /resolveProjectRoot\(/, rel);
      assert.doesNotMatch(src, /process\.env\.(EMBERDOOR|CLAUDE)_PROJECT_DIR/, rel);
    }
  });
});

// Issue #160. The server governs ONE checkout, fixed when it starts, and is never told the
// caller's working directory. What it can know: its own root and branch, and the other checkouts
// of the same repository (`git worktree list`) with the fact ids they hold.
describe('memory_write and git worktrees (#160)', () => {
  const gitHome = tmp('emberdoor-160-githome-');
  const emptyConfig = path.join(gitHome, 'gitconfig');
  fs.writeFileSync(emptyConfig, '');
  const git = (cwd, ...args) => {
    const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', '-c', 'commit.gpgsign=false', ...args],
      { cwd, encoding: 'utf8', env: { ...process.env, GIT_CONFIG_GLOBAL: emptyConfig, GIT_CONFIG_NOSYSTEM: '1' } });
    assert.equal(r.status, 0, `git ${args.join(' ')}: ${r.stderr}`);
  };
  const fact = (dir, n) => {
    const facts = path.join(dir, '.emberdoor', 'memory', 'facts');
    fs.mkdirSync(facts, { recursive: true });
    const id = `fact-${String(n).padStart(4, '0')}`;
    fs.writeFileSync(path.join(facts, `${id}.md`), `---\nschema: fact.v1\nproducedBy: test\nid: ${id}\ntype: domain\nscope: project\ntitle: Seed fact ${n} in ${path.basename(dir)}\ntags: []\nconfidence: medium\nsource: conversation\ncreated: 2026-12-01\nexpires: null\nsupersedes: null\n---\nSeed body number ${n}.\n`);
  };
  /** A main checkout holding fact-0001 and a linked worktree on another branch holding facts up to 0033. */
  function repoWithWorktree() {
    const main = tmp('emberdoor-160-main-');
    git(main, 'init', '-q', '-b', 'main');
    fs.mkdirSync(path.join(main, '.emberdoor'));
    fs.writeFileSync(path.join(main, 'README.md'), 'x\n');
    git(main, 'add', 'README.md');
    git(main, 'commit', '-q', '-m', 'init');
    const wt = path.join(tmp('emberdoor-160-wt-'), 'feature');
    git(main, 'worktree', 'add', '-q', '-b', 'feature', wt);
    fact(main, 1);
    fs.mkdirSync(path.join(wt, '.emberdoor'), { recursive: true });
    for (const n of [1, 2, 33]) fact(wt, n);
    return { main, wt };
  }
  function call(cwd, args) {
    const lines = [
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '0' } } },
      { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'memory_write', arguments: { title: 'Payments settle nightly', body: 'The ledger closes at 02:00 UTC.', type: 'domain', ...args } } },
    ].map((l) => JSON.stringify(l)).join('\n') + '\n';
    const r = spawnSync('node', [SERVER], { cwd, input: lines, env: { ...envWith({ CLAUDE_PROJECT_DIR: cwd }, cwd), GIT_CONFIG_GLOBAL: emptyConfig }, encoding: 'utf8', timeout: 10_000 });
    const reply = r.stdout.split('\n').filter(Boolean).map((l) => JSON.parse(l)).find((m) => m.id === 2);
    assert.ok(reply?.result, r.stdout + r.stderr);
    return { text: reply.result.content[0].text, isError: reply.result.isError === true };
  }
  const slash = (p) => p.replace(/\\/g, '/');
  // The native form: on Windows the temp directory is handed out under its 8.3 short name
  // (RUNNER~1), which only realpathSync.native expands to the long path the server prints.
  const real = (p) => fs.realpathSync.native(p);

  test('every write states the absolute file it wrote and the root it governs', () => {
    const { root } = project();
    const out = mcpWrite(root, { CLAUDE_PROJECT_DIR: root });
    const file = path.join(real(root), '.emberdoor', 'memory', 'facts', 'fact-0001.md');
    assert.ok(slash(out).includes(slash(file)), out);
    assert.match(out, /Project root: /);
    assert.doesNotMatch(out, /other checkout\(s\)/, 'no worktree, no warning');
  });

  test('with a linked worktree the new id is above every id in the other checkout, and the reply says what the server cannot know', () => {
    const { main, wt } = repoWithWorktree();
    const out = call(main, {});
    assert.equal(out.isError, false, out.text);
    assert.match(out.text, /created: fact-0034/, 'fact-0002 would collide with the feature branch');
    assert.ok(fs.existsSync(path.join(main, '.emberdoor', 'memory', 'facts', 'fact-0034.md')));
    assert.match(out.text, /branch main/);
    assert.ok(slash(out.text).includes(slash(real(wt))), out.text);
    assert.match(out.text, /feature/);
    assert.match(out.text, /cannot see which checkout you are working in/);
    assert.match(out.text, /fact-0033/);
  });

  test('a caller that says where it works is refused when that is another checkout, and nothing is written', () => {
    const { main, wt } = repoWithWorktree();
    const out = call(main, { cwd: path.join(wt) });
    assert.equal(out.isError, true, out.text);
    assert.match(out.text, /Refused/);
    assert.ok(slash(out.text).includes(slash(real(wt))) && slash(out.text).includes(slash(real(main))), out.text);
    assert.deepEqual(factsIn(main), ['fact-0001.md']);
    assert.deepEqual(factsIn(wt).length, 3);
  });

  test('a caller working inside the governed checkout is written as usual; a relative cwd is refused', () => {
    const { main } = repoWithWorktree();
    fs.mkdirSync(path.join(main, 'src'));
    assert.match(call(main, { cwd: path.join(main, 'src') }).text, /created: fact-0034/);
    const rel = call(main, { cwd: 'src', title: 'Another fact entirely' });
    assert.equal(rel.isError, true);
    assert.match(rel.text, /absolute/);
  });
});
