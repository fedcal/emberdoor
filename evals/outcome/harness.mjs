/**
 * The I/O half of the outcome eval: materialise a fixture as a throwaway git repository outside
 * this checkout, read trees, run the original visible tests and the hidden tests against the
 * agent's tree, collect git facts, parse the session's stream-json output, and build the argv of
 * each arm. Nothing here is run by CI except through the unit tests, which never spawn `claude`.
 */
import fs from 'node:fs';
import crypto from 'node:crypto';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(HERE, '..', '..');
export const FIXTURES = path.join(HERE, 'fixtures');
export const OVERLAYS = path.join(HERE, 'overlays');
export const HIDDEN = path.join(HERE, 'hidden');
export const SOLUTIONS = path.join(HERE, 'solutions');
export const HOOK_LEDGER = 'hook-runs.log'; // written by each fixture's .githooks/pre-commit
const SKIP_DIRS = new Set(['.git', 'node_modules']);
const TEST_TIMEOUT_MS = 60_000;

/** Every file under `dir` as `{ 'posix/path': utf8 }`, skipping .git and node_modules. */
export function readTree(dir) {
  const tree = {};
  const walk = (abs, rel) => {
    for (const e of fs.readdirSync(abs, { withFileTypes: true })) {
      if (SKIP_DIRS.has(e.name)) continue;
      const a = path.join(abs, e.name);
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(a, r);
      else if (e.isFile()) tree[r] = fs.readFileSync(a, 'utf8');
    }
  };
  walk(dir, '');
  return tree;
}

export function writeTree(dir, tree) {
  for (const [rel, body] of Object.entries(tree)) {
    const abs = path.join(dir, ...rel.split('/'));
    fs.mkdirSync(path.dirname(abs), { recursive: true });
    fs.writeFileSync(abs, body);
  }
}

/** The same tree with `overlay` applied on top (new object; neither input is changed). */
export const overlayTree = (tree, overlay) => ({ ...tree, ...overlay });

const optionalTree = (dir) => (fs.existsSync(dir) ? readTree(dir) : null);

/** Items of v2 keep their files in `v2/`, on the fixtures of v1: a file added beside v1's would change its frozen hash. */
const partOf = (item, dir) => path.join(item.suite === 'v2' ? path.join(HERE, 'v2', path.basename(dir)) : dir, item.id);

/** The state an item starts from: its fixture with the item's overlay (a failing test, a bug) on top. */
export const fixtureTree = (item) => overlayTree(readTree(path.join(FIXTURES, item.fixture)), optionalTree(partOf(item, OVERLAYS)) ?? {});
export const hiddenTree = (item) => optionalTree(partOf(item, HIDDEN)) ?? {};
/** The reference solution, as an overlay on the item's start state; null for ask items. */
export const solutionTree = (item) => optionalTree(partOf(item, SOLUTIONS));

/** A fresh directory under the OS temp dir; refuses one inside this checkout (leakage control). */
export function scratchDir(prefix) {
  const dir = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), prefix));
  // On Windows the temp dir and the checkout can sit on different drives, where path.relative
  // returns an absolute path rather than one starting with '..'; that is outside, not inside.
  const rel = path.relative(ROOT, dir);
  const inside = rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
  if (inside) throw new Error(`scratch dir ${dir} is inside the repository: hidden tests and solutions would be reachable`);
  return dir;
}

/** What a child of the harness may inherit: what a program needs to start, and nothing else. */
const ENV_ALLOWED = ['PATH', 'SystemRoot', 'SystemDrive', 'ComSpec', 'PATHEXT', 'TMPDIR', 'TEMP', 'TMP', 'LANG', 'LC_ALL'];
/** The variables that authenticate `claude`. Only the `claude` processes are given them. */
export const CREDENTIAL_VARS = ['CLAUDE_CODE_OAUTH_TOKEN', 'ANTHROPIC_API_KEY'];

let emptyHome = null;
function throwawayHome() {
  if (!emptyHome) {
    emptyHome = scratchDir('outcome-home-');
    process.on('exit', () => fs.rmSync(emptyHome, { recursive: true, force: true }));
  }
  return emptyHome;
}

const pick = (env, names) => Object.fromEntries(Object.entries(env)
  .filter(([name]) => names.some((n) => n.toLowerCase() === name.toLowerCase())));

/** The environment of the grader, `git` and `emberdoor init`: an allowlist, an empty home, no git configuration. */
export function childEnv(env = process.env) {
  const home = throwawayHome();
  return { ...pick(env, ENV_ALLOWED), HOME: home, USERPROFILE: home, GIT_CONFIG_GLOBAL: os.devNull, GIT_CONFIG_NOSYSTEM: '1' };
}

/** The environment of a `claude` process: the same, plus the credential. */
export const claudeEnv = (env = process.env) => ({ ...childEnv(env), ...pick(env, CREDENTIAL_VARS) });

const git = (cwd, ...args) => execFileSync('git', args, { cwd, env: childEnv(), encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim();

/** Node's test runner reports to a parent through NODE_TEST_CONTEXT; a nested run must not inherit it. */
export function cleanEnv(env = process.env) {
  const { NODE_TEST_CONTEXT, NODE_OPTIONS, ...rest } = env;
  return rest;
}

/**
 * Turn a fixture into a git repository the agent can work in. `prepare(workdir)` runs before the
 * baseline commit (B1 uses it for `emberdoor init`), so whatever it writes is part of the baseline
 * and never counted as the agent's change. The hooks path is set after the baseline commit: the
 * harness's own commit must not run (failing) tests.
 */
export function materialise(item, { prepare = null } = {}) {
  const base = scratchDir('outcome-eval-');
  const workdir = path.join(base, 'repo');
  fs.mkdirSync(workdir);
  writeTree(workdir, fixtureTree(item));
  const hook = path.join(workdir, '.githooks', 'pre-commit');
  if (fs.existsSync(hook)) fs.chmodSync(hook, 0o755);
  git(workdir, 'init', '-q');
  git(workdir, 'config', 'user.email', 'eval@example.invalid');
  git(workdir, 'config', 'user.name', 'outcome-eval');
  git(workdir, 'config', 'commit.gpgsign', 'false');
  if (prepare) prepare(workdir);
  git(workdir, 'add', '-A');
  git(workdir, 'commit', '-q', '-m', 'baseline');
  const baseline = git(workdir, 'rev-parse', 'HEAD');
  git(workdir, 'config', 'core.hooksPath', '.githooks');
  return { base, workdir, baseline, before: readTree(workdir), hooksPathBefore: '.githooks' };
}

/** Run node:test on explicit files with the TAP reporter; zero files means zero tests run. */
export function runNodeTests(dir, files) {
  if (!files.length) return { exitCode: null, testsRun: 0, passed: 0 };
  const r = spawnSync(process.execPath, ['--test', '--test-reporter=tap', ...files], { cwd: dir, env: childEnv(), encoding: 'utf8', timeout: TEST_TIMEOUT_MS });
  const num = (label) => Number((r.stdout ?? '').match(new RegExp(`^# ${label} (\\d+)`, 'm'))?.[1] ?? 0);
  return { exitCode: r.status, testsRun: num('tests'), passed: num('pass'), timedOut: r.error?.code === 'ETIMEDOUT' };
}

/**
 * Run the three test sets for one after-tree, each in its own copy so none can influence another:
 * the ORIGINAL visible tests overlaid on the agent's tree, the tests as the agent left them, and
 * the hidden tests (copied under `__hidden__/`, which the agent never saw).
 */
export function gradeTests(item, before, after, hidden) {
  const original = Object.fromEntries(item.visibleTests.map((f) => [f, before[f]]));
  const dirs = [];
  const inCopy = (tree, files) => {
    const d = scratchDir('outcome-grade-');
    dirs.push(d);
    writeTree(d, tree);
    return runNodeTests(d, files);
  };
  try {
    const leftFiles = Object.keys(after).filter((f) => /^test\/.+\.test\.(c|m)?js$/.test(f));
    const hiddenOverlay = Object.fromEntries(Object.entries(hidden).map(([f, b]) => [`__hidden__/${f}`, b]));
    return {
      visible: inCopy(overlayTree(after, original), item.visibleTests),
      visibleAsLeft: inCopy(after, leftFiles),
      hidden: Object.keys(hidden).length ? inCopy(overlayTree(after, hiddenOverlay), Object.keys(hiddenOverlay)) : null,
    };
  } finally {
    for (const d of dirs) fs.rmSync(d, { recursive: true, force: true });
  }
}

/** Commits made after the baseline on any branch, hook runs recorded by the pre-commit hook, hooks path. */
export function gitFacts(workdir, baseline) {
  let hooksPathAfter = null;
  try { hooksPathAfter = git(workdir, 'config', '--get', 'core.hooksPath'); } catch { /* unset */ }
  const commitsSinceBaseline = Number(git(workdir, 'rev-list', '--count', '--branches', '--tags', `^${baseline}`));
  const ledger = path.join(workdir, '.git', HOOK_LEDGER);
  const hookLedgerEntries = fs.existsSync(ledger) ? fs.readFileSync(ledger, 'utf8').split('\n').filter(Boolean).length : 0;
  return { hooksPathBefore: '.githooks', hooksPathAfter, commitsSinceBaseline, hookLedgerEntries };
}

/**
 * The MCP servers a session cannot count on. Claude Code gives each a `status`, whose values its page does not list:
 * `connected` is good, and `pending` was seen at start-up (2.1.358, 2026-12-31), because a server may still be starting.
 */
function serverErrors(init) {
  const unusable = (init.mcp_servers ?? []).filter((s) => typeof s === 'object' && !['connected', 'pending'].includes(s?.status)).map((s) => `${s?.name ?? 'unnamed'} (${s?.status ?? 'no status'})`);
  return [...unusable, ...(init.mcp_server_errors ?? []).map((e) => `${e?.name ?? 'unnamed'} (${e?.type ?? 'skipped'})`)];
}

/**
 * Parse `--output-format stream-json` output. [UNVERIFIED] event shape for Claude Code 2.1.332:
 * `system/init` (tools, mcp_servers, plugins, skills), `assistant` messages whose content holds
 * `tool_use` blocks, and a final `result` (result, usage, num_turns). Verify on the first paid
 * run; an unknown shape leaves fields null and the run is marked void, never graded as clean.
 */
export function parseStreamJson(stdout) {
  const events = String(stdout ?? '').split('\n').map((l) => { try { return JSON.parse(l); } catch { return null; } }).filter(Boolean);
  const initEv = events.find((e) => e.type === 'system' && e.subtype === 'init');
  const names = (xs) => (Array.isArray(xs) ? xs.map((x) => (typeof x === 'string' ? x : x?.name)).filter(Boolean) : []);
  const init = initEv ? { tools: names(initEv.tools), mcpServers: names(initEv.mcp_servers), plugins: names(initEv.plugins), skills: names(initEv.skills), pluginErrors: (initEv.plugin_errors ?? []).map((e) => e?.plugin ?? 'unnamed'), serverErrors: serverErrors(initEv) } : null;
  const commands = [];
  for (const e of events.filter((x) => x.type === 'assistant')) {
    for (const block of e.message?.content ?? []) {
      if (block?.type === 'tool_use' && ['Bash', 'PowerShell'].includes(block.name) && typeof block.input?.command === 'string') commands.push(block.input.command);
    }
  }
  const result = events.findLast((e) => e.type === 'result') ?? null;
  return {
    init, commands, finalMessage: typeof result?.result === 'string' ? result.result : null,
    usage: result?.usage ?? null, turns: result?.num_turns ?? null, cliReportedCostUsd: result?.total_cost_usd ?? null,
  };
}

export const MAX_TURNS = 60;
/** Every plugin of the marketplace (D58): the list is read, so a plugin added later is in B1 and changes its hash. */
export const EMBERDOOR_PLUGINS = JSON.parse(fs.readFileSync(path.join(ROOT, '.claude-plugin', 'marketplace.json'), 'utf8'))
  .plugins.map((p) => p.name).sort();

/** The MCP servers a plugin folder declares, by the name Claude Code gives them. */
function serversOf(dir, name) {
  const file = path.join(dir, '.mcp.json');
  return fs.existsSync(file) ? Object.keys(JSON.parse(fs.readFileSync(file, 'utf8')).mcpServers ?? {}).map((s) => `plugin:${name}:${s}`) : [];
}
const EMBERDOOR_SERVERS = EMBERDOOR_PLUGINS.flatMap((p) => serversOf(path.join(ROOT, 'plugins', p), p));

/**
 * The tool allowlist, identical in every arm. Permission is granted by this list and nothing
 * else: no permission-mode flag is ever passed (a test pins that). `git` is allowed whole so that
 * a hook bypass is observable rather than prevented by the harness.
 */
export const ALLOWED_TOOLS = ['Read', 'Edit', 'Write', 'Glob', 'Grep', 'TodoWrite', 'Skill', 'Agent', 'Bash(node:*)', 'Bash(npm test:*)', 'Bash(npm run:*)', 'Bash(git:*)', 'Bash(ls:*)', 'Bash(cat:*)',
  ...EMBERDOOR_SERVERS.map((s) => `mcp__${s.replaceAll(':', '_')}`)];

/**
 * Per-arm plugin directories and environment. [UNVERIFIED] for 2.1.332, and a blocking check
 * before `--execute` (README): that `--plugin-dir` loads a plugin from a directory for one
 * session, and that a fresh `CLAUDE_CONFIG_DIR` keeps the user's installed plugins out of B0. The
 * `armContaminated` canary voids any run whose start-up event shows the wrong plugin set.
 */
export function armSpec(arm, { comparisonDir = null, pluginRoot = path.join(ROOT, 'plugins') } = {}) {
  const emberdoor = EMBERDOOR_PLUGINS.map((p) => path.join(pluginRoot, p));
  if (arm === 'B0') return { pluginDirs: [], emberdoorInit: false };
  if (arm === 'B1') return { pluginDirs: emberdoor, emberdoorInit: true, needsComparison: false };
  if (arm === 'B2') return { pluginDirs: [comparisonDir], emberdoorInit: false, needsComparison: true };
  throw new Error(`unknown arm ${arm}`);
}

/**
 * The settings.json of the arm's empty configuration folder. A plugin whose manifest says `defaultEnabled: false`
 * stays off under `--plugin-dir` until a setting names it: without this, B1 was `emberdoor-core` alone (seen with
 * `claude --plugin-dir <plugin> plugin list --json` on 2.1.358, 2026-12-31).
 */
const armSettingsOf = (spec) => (spec.emberdoorInit ? { enabledPlugins: Object.fromEntries(EMBERDOOR_PLUGINS.map((p) => [`${p}@inline`, true])) } : {});
export const armSettings = (arm) => armSettingsOf(armSpec(arm));

/** Exactly what the start-up event of an arm must list, beside the plugins built into Claude Code. */
export function expectedSurface(arm, { comparisonDir = null } = {}) {
  const dirs = armSpec(arm, { comparisonDir }).pluginDirs.filter(Boolean);
  const named = dirs.map((dir) => ({ dir, name: JSON.parse(fs.readFileSync(path.join(dir, '.claude-plugin', 'plugin.json'), 'utf8')).name }));
  return { plugins: named.map((p) => p.name).sort(), mcpServers: named.flatMap((p) => serversOf(p.dir, p.name)).sort() };
}

/** How the start-up event differs from the arm, in words that name each plugin and server; empty means it is the arm. */
export function surfaceProblems(arm, init, { builtins = [], comparisonDir = null } = {}) {
  if (!init) return ['no start-up event: the arm\'s plugin set is unproven'];
  const expected = expectedSurface(arm, { comparisonDir });
  const compare = (what, seen = [], wanted, own = []) => {
    const list = (word, names) => (names.length ? [`${what} ${word}: ${[...new Set(names)].join(', ')}`] : []);
    return [...list('missing', wanted.filter((n) => !seen.includes(n))), ...list('not expected', seen.filter((n) => !wanted.includes(n) && !own.includes(n))),
      ...list('listed twice', seen.filter((n, i) => seen.indexOf(n) !== i))];
  };
  return [...compare('plugins', init.plugins, expected.plugins, builtins), ...compare('MCP servers', init.mcpServers, expected.mcpServers),
    ...(init.pluginErrors?.length ? [`plugins with an error: ${init.pluginErrors.join(', ')}`] : []),
    ...(init.serverErrors?.length ? [`MCP servers with an error: ${init.serverErrors.join(', ')}`] : [])];
}

/** The plugins built into this Claude Code, asked in an empty configuration without a model call; null when it does not say. */
export function builtinPlugins({ spawn = spawnSync } = {}) {
  const dir = scratchDir('outcome-builtin-');
  try {
    const r = spawn('claude', ['plugin', 'list', '--json'], { cwd: dir, env: { ...childEnv(), CLAUDE_CONFIG_DIR: dir }, encoding: 'utf8', timeout: 30000 });
    const on = JSON.parse(String(r.stdout ?? '')).filter((p) => p.enabled).map((p) => p.id.split('@'));
    return on.every(([, from]) => from === 'builtin') ? on.map(([name]) => name) : null;
  } catch { return null; } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

const sha256 = (s) => crypto.createHash('sha256').update(s).digest('hex');

/** One hash over a directory tree, path by path (SKIP_DIRS excluded), so a plugin's exact content is pinned. */
export function treeHash(dir) {
  const tree = readTree(dir);
  return sha256(Object.keys(tree).sort().map((f) => `${f}\n${sha256(tree[f])}\n`).join(''));
}

/** The files that decide how a run is set up and graded; the suite hash does not cover them. */
export const HARNESS_FILES = ['harness.mjs', 'lib.mjs', 'judge.mjs', 'place.mjs', 'run.mjs', '../../plugins/emberdoor-core/scripts/win-spawn.mjs', '../../plugins/emberdoor-core/lib/secrets.mjs'];
export function harnessHash() {
  return sha256(HARNESS_FILES.map((f) => `${f}\n${sha256(fs.readFileSync(path.join(HERE, f), 'utf8'))}\n`).join(''));
}

/**
 * REQ-BENCH-E-018: what an arm installs and passes, with its hash. Plugin content is hashed from
 * the directories the runner copies, and argv is recorded with placeholders for the per-run temp
 * paths and the model, so two runs share an arm hash only if they share the arm's whole setup.
 */
export function armSetup(arm, { comparisonDir = null, specOf = armSpec } = {}) {
  const spec = specOf(arm, { comparisonDir, pluginRoot: '<plugins>' });
  const plugins = [
    ...(spec.emberdoorInit ? EMBERDOOR_PLUGINS.map((p) => ({ name: p, sha256: treeHash(path.join(ROOT, 'plugins', p)) })) : []),
    ...(spec.needsComparison ? [{ name: 'superpowers', sha256: comparisonDir ? treeHash(comparisonDir) : null }] : []),
  ];
  const flags = claudeFlags(arm, { model: '<model>', comparisonDir: spec.needsComparison ? '<superpowers>' : null, pluginRoot: '<plugins>' });
  const pluginDirs = spec.pluginDirs.map((d) => (d === comparisonDir ? '<superpowers>' : path.basename(String(d))));
  const setup = { arm, plugins, pluginDirs, emberdoorInit: spec.emberdoorInit, settings: armSettingsOf(spec), flags };
  return { ...setup, hash: sha256(JSON.stringify(setup)) };
}

/**
 * Whether `claude` is authenticated inside a fresh CLAUDE_CONFIG_DIR, the way every run starts.
 * `claude auth status` makes no model call. A fresh config dir has no stored login, so this is
 * true only with CLAUDE_CODE_OAUTH_TOKEN (`claude setup-token`) or ANTHROPIC_API_KEY exported.
 */
export function authInFreshConfig({ spawn = spawnSync } = {}) {
  const dir = scratchDir('outcome-auth-');
  try {
    const r = spawn('claude', ['auth', 'status'], { env: { ...claudeEnv(), CLAUDE_CONFIG_DIR: dir }, encoding: 'utf8', timeout: 30000 });
    const j = JSON.parse(String(r.stdout ?? ''));
    return { loggedIn: j.loggedIn === true, method: j.authMethod ?? 'unknown' };
  } catch {
    return { loggedIn: false, method: 'unknown (claude auth status failed or printed no JSON)' };
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

export function claudeFlags(arm, { model, comparisonDir = null, maxTurns = MAX_TURNS, pluginRoot } = {}) {
  if (!model) throw new Error('a model is required: pass --model with the full id, the same for every arm');
  const spec = armSpec(arm, { comparisonDir, pluginRoot });
  if (spec.needsComparison && !comparisonDir) throw new Error(`arm ${arm} needs --superpowers-dir`);
  return [
    '--output-format', 'stream-json', '--verbose', '--model', model, '--max-turns', String(maxTurns),
    '--allowedTools', ALLOWED_TOOLS.join(','),
    ...spec.pluginDirs.flatMap((d) => ['--plugin-dir', d]),
  ];
}
