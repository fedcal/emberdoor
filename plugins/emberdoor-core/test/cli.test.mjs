/**
 * End-to-end tests for the `emberdoor` CLI (bin/emberdoor.mjs), the fan-out runner
 * (scripts/fanout.mjs) and the installer (scripts/install.mjs).
 *
 * These three ship with zero test coverage today. Real bugs have escaped as a
 * result: a crash on a legitimate config shape, an unvalidated --concurrency
 * that exited 0 having done no work, and an installer that printed "Done."
 * after a step had already failed. Every test here runs the real script as a
 * subprocess, in its own temporary directory, and cleans up after itself. No
 * test writes into this repository's own working copy.
 *
 * A few tests encode the *correct* behaviour rather than the current one, where
 * the current behaviour is a bug this file cannot fix (only bin/emberdoor.mjs,
 * scripts/install.mjs and scripts/fanout.mjs would need to change, and this
 * task's mandate is this file only). Those tests are marked BUG and are
 * expected to fail until the underlying script is fixed; see the summary this
 * agent reported alongside this file.
 */

import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from './bounded-spawn.mjs';
import { ended } from './installer-status.mjs';
import { fileURLToPath } from 'node:url';
import { SUPPORTED_AI_AGENT } from './runtime-fixture.mjs';

// These tests model a person in a terminal. Run from inside Claude Code, CLAUDECODE is set and
// `emberdoor profile` withholds loosening changes (lib/profile-guard.mjs); a test that needs that
// sets CLAUDECODE itself through extraEnv.
// `uninstall --apply` runs only once every Emberdoor gate is already off (bin/emberdoor.mjs,
// re-review of f674d17 F1c): these tests are about what it removes, so they first make the
// edit a person would make in their editor, `"enforcement": "off"` in .emberdoor/config.json.
function disarm(cwd, args) {
  if (args[0] !== 'uninstall' || !args.includes('--apply') || args.includes('--dry-run')) return;
  const file = path.join(cwd, '.emberdoor', 'config.json');
  if (!fs.existsSync(path.dirname(file))) return;
  let cur = {};
  try { cur = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* unreadable: replaced below */ }
  fs.writeFileSync(file, JSON.stringify({ ...cur, enforcement: 'off', lateralStrike: 'off' }, null, 2) + '\n');
}
const withoutClaudeCode = (env) => { const out = { ...env }; delete out.CLAUDECODE; return out; };

// A temporary HOME for every CLI and installer run: never the real one (re-review of 03a6e37).
const TEST_HOME = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-cli-home-')));

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.join(HERE, '..', '..', '..');
const CLI = path.join(HERE, '..', 'bin', 'emberdoor.mjs');
const FANOUT = path.join(HERE, '..', 'scripts', 'fanout.mjs');
const INSTALL = path.join(REPO, 'scripts', 'install.mjs');
const PROFILES_DIR = path.join(REPO, 'plugins', 'emberdoor-core', 'profiles');
// scales.json sits beside the context profiles but is the scale axis (M16), not a profile.
const PROFILE_IDS = fs.readdirSync(PROFILES_DIR).filter((f) => f.endsWith('.json') && f !== 'scales.json').map((f) => f.replace(/\.json$/, ''));

/* ------------------------------------------------------------------ setup */

const tempDirs = [];

/** A fresh, isolated project directory with its own git repo. */
function makeProject() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-cli-'));
  tempDirs.push(dir);
  execFileSync('git', ['init', '-q'], { cwd: dir });
  return dir;
}

after(() => {
  for (const dir of tempDirs) fs.rmSync(dir, { recursive: true, force: true });
});

/**
 * Run the emberdoor CLI in `cwd`. Never throws: returns {status, stdout, stderr}.
 *
 * `extraEnv` exists so a test can pin the parts of the environment the CLI reads but does not
 * take as an argument — chiefly HOME, which `enabledPluginNames()` resolves through
 * `os.homedir()` to find `~/.claude/settings.json`. Left inherited, the plugin-surface arms of
 * `emberdoor tokens` are decided by whatever the developer running the suite happens to have
 * enabled on their own machine, and pass or fail per laptop.
 */
function runCli(cwd, args, extraEnv = {}) {
  try {
    const env = { ...withoutClaudeCode(process.env), AI_AGENT: SUPPORTED_AI_AGENT, EMBERDOOR_PROJECT_DIR: cwd, HOME: TEST_HOME, USERPROFILE: TEST_HOME, ...extraEnv };
    disarm(cwd, args);
    const stdout = execFileSync('node', [CLI, ...args], { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    return { status: 0, stdout, stderr: '' };
  } catch (err) {
    return { status: typeof err.status === 'number' ? err.status : 1, stdout: err.stdout ?? '', stderr: err.stderr ?? '' };
  }
}

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, 'utf8'));
}

function listAllFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...listAllFiles(full));
    else out.push(full);
  }
  return out;
}

/* -------------------------------------------------------------------- init */

describe('emberdoor init', () => {
  test('creates the full .emberdoor structure with valid defaults', () => {
    const dir = makeProject();
    const r = runCli(dir, ['init']);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /Initialised Emberdoor state/);

    const base = path.join(dir, '.emberdoor');
    for (const sub of ['scratch', 'memory', 'memory/facts', 'runbooks', 'blackboard', 'metrics']) {
      assert.ok(fs.statSync(path.join(base, sub)).isDirectory(), `missing directory .emberdoor/${sub}`);
    }

    const config = readJson(path.join(base, 'config.json'));
    assert.equal(config.enforcement, 'gate');
    assert.equal(typeof config.indexTokenBudget, 'number');
    assert.ok(Array.isArray(config.protectedPaths) && config.protectedPaths.length > 0);

    const overrides = readJson(path.join(base, 'overrides.json'));
    assert.deepEqual(overrides.overrides, []);

    assert.ok(fs.existsSync(path.join(base, 'memory', 'INDEX.md')), 'init must build the memory index');
  });

  test('writes the library default protectedPaths, not a shorter private copy', async () => {
    const { DEFAULT_PROTECTED_PATHS } = await import('../lib/emberdoor.mjs');
    const dir = makeProject();
    assert.equal(runCli(dir, ['init']).status, 0);
    const config = readJson(path.join(dir, '.emberdoor', 'config.json'));
    assert.deepEqual(config.protectedPaths, [...DEFAULT_PROTECTED_PATHS]);
    assert.ok(config.protectedPaths.includes('**/eslint.config.*'), 'lint config must be protected by default');
  });

  test('adds .emberdoor/scratch/ and .emberdoor/metrics/ to .gitignore', () => {
    const dir = makeProject();
    runCli(dir, ['init']);
    const gitignore = fs.readFileSync(path.join(dir, '.gitignore'), 'utf8');
    assert.match(gitignore, /\.emberdoor\/scratch\//);
    assert.match(gitignore, /\.emberdoor\/metrics\//);
  });

  test('is idempotent: running twice does not duplicate .gitignore entries or break state', () => {
    const dir = makeProject();
    const first = runCli(dir, ['init']);
    const second = runCli(dir, ['init']);
    assert.equal(first.status, 0);
    assert.equal(second.status, 0);
    assert.match(second.stdout, /Repaired Emberdoor state/, 'a second run should recognise the project is already initialised');

    const gitignore = fs.readFileSync(path.join(dir, '.gitignore'), 'utf8');
    assert.equal((gitignore.match(/\.emberdoor\/scratch\//g) || []).length, 1, '.gitignore entry must not be duplicated');
    assert.equal((gitignore.match(/\.emberdoor\/metrics\//g) || []).length, 1, '.gitignore entry must not be duplicated');

    // config.json and overrides.json must survive untouched, not be reset to defaults.
    const cfgFile = path.join(dir, '.emberdoor', 'config.json');
    const before = readJson(cfgFile);
    fs.writeFileSync(cfgFile, JSON.stringify({ ...before, enforcement: 'warn' }, null, 2));
    runCli(dir, ['init']);
    assert.equal(readJson(cfgFile).enforcement, 'warn', 're-running init must not clobber an existing config.json');
  });
});

/* ------------------------------------------------------------------ doctor */

describe('emberdoor doctor', () => {
  test('reports every check ok and exits 0 on a freshly initialised project', () => {
    const dir = makeProject();
    runCli(dir, ['init']);
    const r = runCli(dir, ['doctor']);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /All checks passed\./);
    assert.doesNotMatch(r.stdout, /FAIL/);
  });

  test('BUG: on an uninitialised project, doctor reports the missing state but must not create it', () => {
    // doctor is a diagnostic command; it must not have side effects on disk. Today it does,
    // because doctor() calls buildIndex(), and buildIndex() calls ensureDirs() unconditionally
    // — so *running the diagnosis* creates .emberdoor/{scratch,memory,facts,runbooks,blackboard,
    // metrics} and writes memory/INDEX.md on a project that was never `emberdoor init`-ed.
    // Reproduce: mkdtemp + `git init -q`, then `emberdoor doctor` with no prior `emberdoor init`.
    const dir = makeProject();
    const r = runCli(dir, ['doctor']);
    assert.notEqual(r.status, 0, 'doctor must report the missing state as a failing check');
    assert.match(r.stdout, /FAIL.*project state directory exists/);

    assert.equal(
      fs.existsSync(path.join(dir, '.emberdoor')),
      false,
      'a read-only diagnostic must not create .emberdoor as a side effect of running',
    );
  });

  test('BUG: a malformed config.json must not be reported as a healthy default configuration', () => {
    // config() in lib/emberdoor.mjs swallows JSON.parse errors in a try/catch and silently
    // falls back to defaults. doctor() then validates the *defaults* it was handed, sees
    // enforcement:"gate" is a legal value, and reports "config.json present" / "enforcement
    // level is valid" as ok — even though the file on disk is not valid JSON at all.
    // Reproduce: `emberdoor init`, then overwrite .emberdoor/config.json with "{ not json",
    // then `emberdoor doctor`.
    const dir = makeProject();
    runCli(dir, ['init']);
    fs.writeFileSync(path.join(dir, '.emberdoor', 'config.json'), '{ not json');

    const r = runCli(dir, ['doctor']);
    assert.notEqual(r.status, 0, 'a broken config.json must fail doctor, not be silently treated as defaults');
  });
});

/* ----------------------------------------------------------------- profile */

describe('emberdoor profile', () => {
  test('lists all profiles shipped in profiles/ when called with no argument', () => {
    const dir = makeProject();
    const r = runCli(dir, ['profile']);
    assert.equal(r.status, 0, r.stderr);
    for (const id of PROFILE_IDS) assert.ok(r.stdout.includes(id), id);
  });

  for (const id of PROFILE_IDS) {
    test(`applies profile "${id}" cleanly when .claude/settings.json is absent`, () => {
      const dir = makeProject();
      const r = runCli(dir, ['profile', id]);
      assert.equal(r.status, 0, r.stdout + r.stderr);

      const settingsPath = path.join(dir, '.claude', 'settings.json');
      const settings = readJson(settingsPath);
      assert.equal(typeof settings.enabledPlugins, 'object');
      assert.ok(!Array.isArray(settings.enabledPlugins), 'enabledPlugins must be written as a record, not an array');

      const profileDef = readJson(path.join(PROFILES_DIR, `${id}.json`));
      for (const plugin of profileDef.plugins) {
        assert.equal(settings.enabledPlugins[`${plugin}@emberdoor`], true, `profile plugin ${plugin} must be enabled`);
      }
      assert.ok(settings.extraKnownMarketplaces?.emberdoor, 'the emberdoor marketplace must be registered');

      const cfg = readJson(path.join(dir, '.emberdoor', 'config.json'));
      // F1d (re-review of 03a6e37): a profile never lowers enforcement automatically, even in a
      // fresh project; a stricter level still applies.
      const RANK = { off: 0, warn: 1, gate: 2 };
      const asked = profileDef.emberdoorConfig?.enforcement;
      if (asked) assert.equal(cfg.enforcement, RANK[asked] >= RANK.gate ? asked : 'gate');
    });
  }

  test('accepts enabledPlugins already in record form and preserves other settings keys', () => {
    const dir = makeProject();
    fs.mkdirSync(path.join(dir, '.claude'), { recursive: true });
    const settingsPath = path.join(dir, '.claude', 'settings.json');
    fs.writeFileSync(settingsPath, JSON.stringify({
      customMarker: 'keep-me-record-form',
      enabledPlugins: { 'other-plugin@somewhere': true },
    }));

    const r = runCli(dir, ['profile', 'startup-mvp']);
    assert.equal(r.status, 0, r.stdout + r.stderr);

    const settings = readJson(settingsPath);
    assert.equal(settings.customMarker, 'keep-me-record-form', 'unrelated keys must survive `emberdoor profile`');
    assert.equal(settings.enabledPlugins['other-plugin@somewhere'], true, 'a pre-existing enabled plugin must not be dropped');
    assert.equal(settings.enabledPlugins['emberdoor-core@emberdoor'], true);
    assert.ok(!Array.isArray(settings.enabledPlugins));
  });

  test('accepts enabledPlugins in the legacy array form and rewrites it as a record', () => {
    const dir = makeProject();
    fs.mkdirSync(path.join(dir, '.claude'), { recursive: true });
    const settingsPath = path.join(dir, '.claude', 'settings.json');
    fs.writeFileSync(settingsPath, JSON.stringify({
      customMarker: 'keep-me-array-form',
      enabledPlugins: ['other-plugin@somewhere'],
    }));

    const r = runCli(dir, ['profile', 'startup-mvp']);
    assert.equal(r.status, 0, r.stdout + r.stderr, 'a legacy array enabledPlugins must not crash the CLI');

    const settings = readJson(settingsPath);
    assert.equal(settings.customMarker, 'keep-me-array-form', 'unrelated keys must survive `emberdoor profile`');
    assert.ok(!Array.isArray(settings.enabledPlugins), 'the legacy array must be rewritten as a record');
    assert.equal(settings.enabledPlugins['other-plugin@somewhere'], true, 'a pre-existing enabled plugin must not be dropped');
    assert.equal(settings.enabledPlugins['emberdoor-core@emberdoor'], true);
  });

  test('merges permissions without dropping a pre-existing rule', () => {
    const dir = makeProject();
    fs.mkdirSync(path.join(dir, '.claude'), { recursive: true });
    const settingsPath = path.join(dir, '.claude', 'settings.json');
    fs.writeFileSync(settingsPath, JSON.stringify({
      permissions: { allow: ['Read(./my-preexisting-rule/**)'] },
    }));

    runCli(dir, ['profile', 'oss-library']);

    const settings = readJson(settingsPath);
    assert.ok(
      settings.permissions.allow.includes('Read(./my-preexisting-rule/**)'),
      'merging a profile must not drop a permission the project already had',
    );
    // F1d: the profile's allow rules are never added automatically; they are printed instead.
    assert.deepEqual(settings.permissions.allow, ['Read(./my-preexisting-rule/**)']);
  });

  test('rejects an unknown profile name without crashing', () => {
    const dir = makeProject();
    const r = runCli(dir, ['profile', 'does-not-exist']);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /No profile "does-not-exist"/);
  });

  test('an unknown profile name lists the ones that exist', () => {
    // Every sibling error path in bin/emberdoor.mjs names a recovery; this one printed
    // `No profile "x".` and stopped, leaving the user to guess what was spellable.
    const dir = makeProject();
    const r = runCli(dir, ['profile', 'startup']);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /Available: /);
    assert.match(r.stderr, /startup-mvp/, 'the near-miss the user probably meant must be in the list');
  });
});

/**
 * profilesDir() probes three fixed candidates, and candidate 2 always resolves to the
 * checked-in profiles/ of whichever clone is executing. Candidate 3 was therefore never
 * consulted, the directory could never be absent, and every file the CLI could name was one
 * of the five shipped profiles — all valid objects with a plugins array. The four error
 * messages below were unreachable from any test, including the three written for exactly the
 * user the CLI's own message invites to hand-write a profile into ./profiles/.
 *
 * EMBERDOOR_PROFILES_DIR pins the directory, mirroring EMBERDOOR_PROJECT_DIR. These tests are why
 * it exists.
 */
describe('emberdoor profile with EMBERDOOR_PROFILES_DIR', () => {
  const withProfiles = (files) => {
    const dir = makeProject();
    const profiles = path.join(dir, 'profiles-fixture');
    fs.mkdirSync(profiles, { recursive: true });
    for (const [name, body] of Object.entries(files)) {
      fs.writeFileSync(path.join(profiles, name), typeof body === 'string' ? body : JSON.stringify(body));
    }
    return { dir, env: { EMBERDOOR_PROFILES_DIR: profiles } };
  };

  test('a hand-written profile is applied, so the override is real and not just a test seam', () => {
    const { dir, env } = withProfiles({ 'mine.json': { id: 'mine', plugins: ['emberdoor-core'] } });
    const r = runCli(dir, ['profile', 'mine'], env);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /Applied profile "mine"/);
    const settings = readJson(path.join(dir, '.claude', 'settings.json'));
    assert.equal(settings.enabledPlugins['emberdoor-core@emberdoor'], true);
  });

  test('a profile with no "id" is named by its filename rather than reported as undefined', () => {
    const { dir, env } = withProfiles({ 'unnamed.json': { plugins: ['emberdoor-core'] } });
    const r = runCli(dir, ['profile', 'unnamed'], env);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /Applied profile "unnamed"/);
  });

  test('a missing directory is reported as such by `emberdoor profile`', () => {
    const dir = makeProject();
    const r = runCli(dir, ['profile'], { EMBERDOOR_PROFILES_DIR: path.join(dir, 'nowhere') });
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /No profiles directory found/);
    assert.match(r.stderr, /copy a profile JSON into \.\/profiles\//, 'the message must name a way out');
  });

  test('a missing directory is reported as such by `emberdoor profile <name>` too', () => {
    // The guard sat inside the no-argument branch, so naming a profile on a plugin-only
    // install answered `No profile "startup-mvp".` — true, but not the cause, and with no
    // next step. The two spellings of the command must not disagree about why it failed.
    const dir = makeProject();
    const r = runCli(dir, ['profile', 'startup-mvp'], { EMBERDOOR_PROFILES_DIR: path.join(dir, 'nowhere') });
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /No profiles directory found/);
  });

  test('an empty directory says so rather than listing nothing after "Available:"', () => {
    const { dir, env } = withProfiles({});
    const r = runCli(dir, ['profile', 'anything'], env);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /The profiles directory is empty/);
  });

  test('a profile that is a JSON array is refused, not applied', () => {
    const { dir, env } = withProfiles({ 'arr.json': ['emberdoor-core'] });
    const r = runCli(dir, ['profile', 'arr'], env);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /is not a JSON object/);
    assert.equal(fs.existsSync(path.join(dir, '.claude', 'settings.json')), false, 'a refused profile must write nothing');
  });

  test('a profile with no "plugins" array is refused, because there is nothing to apply', () => {
    const { dir, env } = withProfiles({ 'nop.json': { id: 'nop', description: 'forgot the plugins key' } });
    const r = runCli(dir, ['profile', 'nop'], env);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /declares no "plugins" array/);
  });

  test('a "plugins" array holding a non-string is refused rather than half-applied', () => {
    const { dir, env } = withProfiles({ 'mixed.json': { id: 'mixed', plugins: ['emberdoor-core', 7] } });
    const r = runCli(dir, ['profile', 'mixed'], env);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /declares no "plugins" array/);
    assert.equal(fs.existsSync(path.join(dir, '.claude', 'settings.json')), false);
  });

  test('an unparseable profile is refused, and the listing survives one bad file', () => {
    const { dir, env } = withProfiles({ 'broken.json': '{ "id": "broken",', 'ok.json': { id: 'ok', plugins: ['emberdoor-core'] } });
    const named = runCli(dir, ['profile', 'broken'], env);
    assert.notEqual(named.status, 0);
    assert.match(named.stderr, /is not a JSON object/);
    // One unreadable file used to take the whole listing down with a raw SyntaxError.
    const listed = runCli(dir, ['profile'], env);
    assert.equal(listed.status, 0, listed.stdout + listed.stderr);
    assert.match(listed.stdout, /not valid JSON — skipped/);
    assert.match(listed.stdout, /ok/);
  });
});

/* ---------------------------------------------------------------- validate */

describe('emberdoor validate', () => {
  const validFact = {
    schema: 'fact.v1', producedBy: 'test', id: 'fact-0001', type: 'decision', scope: 'project',
    title: 'A decision', body: 'Because reasons.', confidence: 'high', source: 'conversation', created: '2026-01-01',
  };

  test('reports VALID and exits 0 for a well-formed artifact', () => {
    const dir = makeProject();
    const file = path.join(dir, 'good.json');
    fs.writeFileSync(file, JSON.stringify(validFact));
    const r = runCli(dir, ['validate', 'fact.v1', 'good.json']);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /VALID against fact\.v1/);
  });

  test('lists every violation and exits non-zero for a malformed artifact', () => {
    const dir = makeProject();
    const { body, ...withoutBody } = validFact; // eslint-disable-line no-unused-vars
    const file = path.join(dir, 'bad.json');
    fs.writeFileSync(file, JSON.stringify(withoutBody));
    const r = runCli(dir, ['validate', 'fact.v1', 'bad.json']);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /INVALID against fact\.v1/);
    assert.match(r.stderr, /missing required property "body"/);
  });

  test('an unknown schema id produces a readable error, not a crash', () => {
    const dir = makeProject();
    const file = path.join(dir, 'x.json');
    fs.writeFileSync(file, '{}');
    const r = runCli(dir, ['validate', 'made-up.v1', 'x.json']);
    assert.notEqual(r.status, 0);
    assert.match(r.stderr, /Unknown contract "made-up\.v1"/);
    assert.match(r.stderr, /fact\.v1/, 'the error should list the schemas that are actually available');
  });

  test('BUG: a missing file must produce a readable error, not a raw Node stack trace', () => {
    // validateCmd() does `JSON.parse(fs.readFileSync(target, 'utf8'))` with no try/catch
    // around the read, so a missing file raises an uncaught ENOENT and Node prints its
    // default stack trace ("at Object.readFileSync (node:fs:...)") to stderr instead of a
    // one-line, human-readable message.
    // Reproduce: `emberdoor validate fact.v1 ./does-not-exist.json` in any project.
    const dir = makeProject();
    const r = runCli(dir, ['validate', 'fact.v1', './does-not-exist.json']);
    assert.notEqual(r.status, 0, 'a missing file must still exit non-zero');
    assert.doesNotMatch(r.stderr, /at Object\.readFileSync|node:internal|at ModuleJob\.run/,
      'a missing input file must produce a readable CLI error, not a raw Node stack trace');
  });
});

/* --------------------------------------------------------- tokens / runbooks / memory */

describe('emberdoor tokens, runbooks and memory on an initialised project', () => {
  test('tokens prints a coherent accounting and exits 0', () => {
    const dir = makeProject();
    runCli(dir, ['init']);
    const r = runCli(dir, ['tokens']);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /Emberdoor token accounting/);
    assert.match(r.stdout, /memory index \(always loaded\)/);
    assert.match(r.stdout, /index-first costs/);
  });

  test('runbooks reports none available on a fresh project, and exits 0', () => {
    const dir = makeProject();
    runCli(dir, ['init']);
    const r = runCli(dir, ['runbooks']);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /No runbooks\./);
  });

  test('runbooks lists a runbook once one is added', () => {
    const dir = makeProject();
    runCli(dir, ['init']);
    fs.writeFileSync(path.join(dir, '.emberdoor', 'runbooks', 'sample.md'), '---\ntitle: Sample runbook\ntrigger: on sample work\n---\n\nDo the thing.\n');
    const r = runCli(dir, ['runbooks']);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /Sample runbook/);
    assert.match(r.stdout, /on sample work/);
  });

  test('memory index rebuilds INDEX.md and reports a fact count', () => {
    const dir = makeProject();
    runCli(dir, ['init']);
    const r = runCli(dir, ['memory', 'index']);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /facts listed/);
  });

  test('memory search reports no match for a query hitting nothing, and exits 0', () => {
    const dir = makeProject();
    runCli(dir, ['init']);
    const r = runCli(dir, ['memory', 'search', 'nothing-should-ever-match-this-token']);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /No match\./);
  });

  test('memory prune runs without error on a project with no facts', () => {
    const dir = makeProject();
    runCli(dir, ['init']);
    const r = runCli(dir, ['memory', 'prune']);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /Prune candidates/);
  });
});

/* ------------------------------------------------- CLI error and edge paths */

/**
 * Fixtures for the subcommand arms below. Everything an Emberdoor CLI error path needs is a
 * file on disk in a throwaway project, so these build them and nothing else.
 */

/** A fact file in an already-initialised project. `fields` is written as flat frontmatter. */
function writeFactFile(dir, fields, body = 'Body text.') {
  const lines = Object.entries(fields).map(([k, v]) => `${k}: ${v}`);
  const file = path.join(dir, '.emberdoor', 'memory', 'facts', `${fields.id}.md`);
  fs.writeFileSync(file, `---\n${lines.join('\n')}\n---\n\n${body}\n`);
  return file;
}

/** A runbook file in an already-initialised project. */
function writeRunbookFile(dir, slug, frontmatter, body) {
  const lines = Object.entries(frontmatter).map(([k, v]) => `${k}: ${v}`);
  fs.writeFileSync(path.join(dir, '.emberdoor', 'runbooks', `${slug}.md`), `---\n${lines.join('\n')}\n---\n\n${body}\n`);
}

/** Overwrite .emberdoor/config.json. Absent keys still fall back to the built-in defaults. */
function writeConfig(dir, config) {
  fs.writeFileSync(path.join(dir, '.emberdoor', 'config.json'), JSON.stringify(config, null, 2) + '\n');
}

function writeSettings(dir, settings, file = 'settings.json') {
  fs.mkdirSync(path.join(dir, '.claude'), { recursive: true });
  const full = path.join(dir, '.claude', file);
  fs.writeFileSync(full, typeof settings === 'string' ? settings : JSON.stringify(settings, null, 2));
  return full;
}

/**
 * A HOME containing no `.claude/settings.json`.
 *
 * `enabledPluginNames()` merges the user scope first, so without this the "no settings file
 * names an enabled plugin" arm of `emberdoor tokens` is unreachable on any machine whose owner
 * has ever run `/plugin install` — which is every machine this suite is developed on.
 */
function isolatedHome() {
  const home = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-home-'));
  tempDirs.push(home);
  return { HOME: home, USERPROFILE: home };
}

/** A blackboard artifact that really does satisfy fact.v1, so a passing check is not vacuous. */
const VALID_ARTIFACT = {
  schema: 'fact.v1', producedBy: 'test', id: 'fact-0001', type: 'decision', scope: 'project',
  title: 'A decision', body: 'Because reasons.', confidence: 'high', source: 'conversation', created: '2026-01-01',
};

describe('emberdoor with an unrecognised command', () => {
  test('names the command, prints the command list and exits 1', () => {
    const dir = makeProject();
    const r = runCli(dir, ['frobnicate']);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /Unknown command "frobnicate"/);
    // "Unknown command" on its own leaves the user with nowhere to go, so the fallback is
    // the usage block. It goes to stdout because help() is the same function `emberdoor help`
    // calls; a user piping stderr to /dev/null still sees the recovery.
    assert.match(r.stdout, /emberdoor init/);
    assert.match(r.stdout, /emberdoor doctor/);
    assert.match(r.stdout, /emberdoor validate <id> <file>/);
  });

  test('a mistyped subcommand of a real command is still reported against the top-level name', () => {
    const dir = makeProject();
    const r = runCli(dir, ['docter']);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /Unknown command "docter"/);
  });
});

describe('emberdoor help', () => {
  // `emberdoor init` is the answer to most Emberdoor error messages, so the usage block that
  // carries it must be reachable by every route a lost user tries.
  for (const argv of [[], ['help'], ['--help'], ['-h']]) {
    test(`\`emberdoor ${argv.join(' ')}\`.trim() prints the usage block and exits 0`, () => {
      const dir = makeProject();
      const r = runCli(dir, argv);
      assert.equal(r.status, 0, r.stderr);
      for (const line of [
        /emberdoor init/, /emberdoor doctor/, /emberdoor memory index/, /emberdoor memory search/,
        /emberdoor memory prune/, /emberdoor tokens/, /emberdoor runbooks/, /emberdoor validate/,
        /emberdoor profile/,
      ]) assert.match(r.stdout, line);
    });
  }

  test('states which project root it resolved, so a command run in the wrong tree is visible', () => {
    const dir = makeProject();
    const r = runCli(dir, ['help']);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, new RegExp(`Project root: ${fs.realpathSync(dir).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
  });
});

describe('emberdoor memory argument handling', () => {
  test('an unrecognised subcommand exits 1 and lists the four that exist', () => {
    const dir = makeProject();
    runCli(dir, ['init']);
    const r = runCli(dir, ['memory', 'forget']);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /Usage: emberdoor memory \[index\|search <query>\|prune\|candidates\]/);
  });

  test('`memory search` with no query is rejected as an unknown subcommand rather than matching everything', () => {
    // `search` with an empty query used to be a plausible "list all facts": it is not, and the
    // usage line is the only thing that says so.
    const dir = makeProject();
    runCli(dir, ['init']);
    writeFactFile(dir, { id: 'fact-0001', type: 'convention', scope: 'project', title: 'Tests spawn the CLI', confidence: 'high' });
    const r = runCli(dir, ['memory', 'search']);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /No match\./);
  });

  test('`memory search` prints id, type and confidence for every hit', () => {
    const dir = makeProject();
    runCli(dir, ['init']);
    writeFactFile(dir, {
      id: 'fact-0042', type: 'constraint', scope: 'project', confidence: 'high',
      title: 'The kernel has zero runtime dependencies',
    }, 'No npm install is ever required.');

    const r = runCli(dir, ['memory', 'search', 'runtime dependencies']);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /fact-0042\s+\[constraint\/high\]\s+The kernel has zero runtime dependencies/);
  });
});

describe('emberdoor memory prune', () => {
  test('groups every kind of prune candidate under its own heading and deletes nothing', () => {
    const dir = makeProject();
    runCli(dir, ['init']);
    writeFactFile(dir, { id: 'fact-0001', type: 'convention', scope: 'project', confidence: 'high', title: 'Expired rule', expires: '2020-01-01' });
    writeFactFile(dir, { id: 'fact-0002', type: 'convention', scope: 'project', confidence: 'high', title: 'Old rule' });
    writeFactFile(dir, { id: 'fact-0003', type: 'convention', scope: 'project', confidence: 'high', title: 'New rule', supersedes: 'fact-0002' });
    writeFactFile(dir, { id: 'fact-0004', type: 'decision', scope: 'project', confidence: 'high', title: 'A decision with no reasoning' }, 'It just is.');
    writeFactFile(dir, { id: 'fact-0005', type: 'domain', scope: 'project', confidence: 'high', title: 'Same title twice' });
    writeFactFile(dir, { id: 'fact-0006', type: 'domain', scope: 'project', confidence: 'high', title: 'Same title twice' });

    const r = runCli(dir, ['memory', 'prune']);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /expired:\n\s+- fact-0001 — expired 2020-01-01/);
    assert.match(r.stdout, /superseded:\n\s+- fact-0002 — superseded by a newer fact/);
    assert.match(r.stdout, /missing reasoning:\n\s+- fact-0004 — add a \*\*Why:\*\* line/);
    assert.match(r.stdout, /duplicate titles:\n\s+- fact-0005 \/ fact-0006/);
    assert.match(r.stdout, /Retire a fact by setting `expires`, not by deleting it/);

    // "Prune" naming a destructive-sounding command must not be destructive.
    assert.equal(fs.readdirSync(path.join(dir, '.emberdoor', 'memory', 'facts')).length, 6,
      'prune reports candidates; deleting them is the operator\'s decision, never the CLI\'s');
  });

  test('names the facts that fall outside the index token budget, caps the list and says how to fix it', () => {
    // doctor's failing budget check and the INDEX.md truncation footer both send the operator
    // to `memory prune`, and prune knew only about expired/superseded/malformed facts — none of
    // which shrink a healthy index. A project of valid facts got an empty answer here.
    const dir = makeProject();
    runCli(dir, ['init']);
    writeConfig(dir, { indexTokenBudget: 1 });
    for (let i = 1; i <= 41; i += 1) {
      writeFactFile(dir, {
        id: `fact-${String(i).padStart(4, '0')}`, type: 'convention', scope: 'project',
        confidence: 'high', title: `Convention number ${i}`,
      });
    }

    const r = runCli(dir, ['memory', 'prune']);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /outside the ~1-token index budget \(41 facts, lowest priority first\)/);
    assert.match(r.stdout, /- fact-0001 · convention · Convention number 1/);
    assert.match(r.stdout, /\.\.\. and 1 more/, 'the list is capped at 40 entries and must say how many it withheld');
    assert.match(r.stdout, /retrievable with `memory_search` but never reach the always-loaded index/);
    assert.match(r.stdout, /raise\n\s+`indexTokenBudget` in \.emberdoor\/config\.json/);
  });
});

describe('emberdoor validate argument handling', () => {
  for (const argv of [['validate'], ['validate', 'fact.v1']]) {
    test(`\`emberdoor ${argv.join(' ')}\` exits 1 showing the argument order it expects`, () => {
      const dir = makeProject();
      const r = runCli(dir, argv);
      assert.equal(r.status, 1);
      assert.match(r.stderr, /Usage: emberdoor validate <schema-id> <path-to-json>/);
    });
  }

  test('a file containing invalid JSON is reported by name, not as a stack trace', () => {
    const dir = makeProject();
    const file = path.join(dir, 'truncated.json');
    fs.writeFileSync(file, '{"schema": "fact.v1",');
    const r = runCli(dir, ['validate', 'fact.v1', 'truncated.json']);
    // The file was read: content that is not JSON is a violation (1), not could-not-measure.
    assert.equal(r.status, 1);
    assert.match(r.stderr, /INVALID against fact\.v1: truncated\.json is not valid JSON/);
    assert.doesNotMatch(r.stderr, /at Object\.readFileSync|node:internal|at ModuleJob\.run/);
  });

  // Issue #157: an input the command could not read is could-not-measure (exit 2) with one
  // line naming it, for every command that takes a path. Never a stack trace, never exit 1,
  // which would say "the artifact violates its contract" about a file nobody looked at.
  for (const kind of ['missing', 'directory']) {
    for (const [label, argv, named] of [
      ['validate', (t) => ['validate', 'fact.v1', t], true],
      ['usage ingest', (t) => ['usage', 'ingest', t], true],
      ['packs show --profile', (t) => ['packs', 'show', 'jurisdiction/eu', '--profile', t], false],
      ['models audit --registry', (t) => ['models', 'audit', '--registry', t], true],
      ['models audit --classes', (t) => ['models', 'audit', '--classes', t], true],
      ['models audit --diff --evals', (t) => ['models', 'audit', '--diff', 'HEAD', '--evals', t], true],
    ]) {
      test(`${label} on a ${kind} path: exit 2, no stack trace`, () => {
        const dir = makeProject();
        runCli(dir, ['init']);
        const target = kind === 'missing' ? 'nope-157.json' : 'adir-157';
        if (kind === 'directory') fs.mkdirSync(path.join(dir, target));
        const r = runCli(dir, argv(target));
        const out = r.stdout + r.stderr;
        assert.equal(r.status, 2, out);
        assert.doesNotMatch(out, /\n\s+at .*node:|at Object\.readFileSync|node:internal|at ModuleJob\.run/);
        if (named) assert.ok(out.includes(target), out);
      });
    }
  }
});

describe('emberdoor profile input validation', () => {
  // A profile id names a file in the profiles directory and nothing else. Interpolating the
  // argument straight into a path let `emberdoor profile ../../something` read and apply an
  // arbitrary JSON file from anywhere on disk.
  for (const name of ['../../etc/passwd', '/etc/passwd', 'Startup-MVP', '1startup', 'startup_mvp', '.']) {
    test(`rejects "${name}" as a profile id without touching the project`, () => {
      const dir = makeProject();
      const r = runCli(dir, ['profile', name]);
      assert.equal(r.status, 1);
      assert.match(r.stderr, /is not a profile id/);
      assert.match(r.stderr, /run `emberdoor profile` to list them/,
        'the rejection must point at the command that shows the ids that do work');
      assert.equal(fs.existsSync(path.join(dir, '.claude')), false, 'a rejected id must not half-configure the project');
      assert.equal(fs.existsSync(path.join(dir, '.emberdoor')), false);
    });
  }

  test('refuses to apply a profile over a settings.json that is not a JSON object, and leaves it byte-identical', () => {
    // `readJson() || {}` treated "not valid JSON" as "no file", and the write then replaced the
    // user's settings with a profile-only object — discarding hooks, env, model and every
    // permission rule. Claude Code itself rejects a settings file with a trailing comma, so
    // this is a state users really reach.
    const dir = makeProject();
    const raw = '{ "permissions": { "allow": [] }, }';
    const settingsPath = writeSettings(dir, raw);

    const r = runCli(dir, ['profile', 'startup-mvp']);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /Refusing to apply a profile: .*settings\.json is not a JSON object/);
    assert.match(r.stderr, /Fix the file, then re-run\./, 'the refusal must state the recovery, not just the refusal');
    assert.equal(fs.readFileSync(settingsPath, 'utf8'), raw, 'a file we cannot read is a file we must not overwrite');
  });

  test('refuses a settings.json that parses as an array rather than an object', () => {
    const dir = makeProject();
    const raw = JSON.stringify(['not', 'a', 'settings', 'object']);
    const settingsPath = writeSettings(dir, raw);

    const r = runCli(dir, ['profile', 'oss-library']);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /is not a JSON object/);
    assert.equal(fs.readFileSync(settingsPath, 'utf8'), raw);
  });
});

describe('emberdoor init on a project that already has a .gitignore', () => {
  test('appends its block without welding it onto an unterminated last line', () => {
    // appendFileSync onto a file whose last line has no newline produced
    // "node_modules# Emberdoor (session-local state)", silently turning the project's own last
    // ignore rule into a comment.
    const dir = makeProject();
    fs.writeFileSync(path.join(dir, '.gitignore'), 'node_modules');

    const r = runCli(dir, ['init']);
    assert.equal(r.status, 0, r.stderr);

    const gitignore = fs.readFileSync(path.join(dir, '.gitignore'), 'utf8');
    assert.match(gitignore, /^node_modules\n/, 'the project\'s own last rule must survive intact on its own line');
    assert.match(gitignore, /\.emberdoor\/blackboard\//);
    assert.doesNotMatch(gitignore, /node_modules#/);
  });

  test('adds only the entries that are missing when some are already present', () => {
    const dir = makeProject();
    fs.writeFileSync(path.join(dir, '.gitignore'), '.emberdoor/scratch/\n');

    runCli(dir, ['init']);
    const gitignore = fs.readFileSync(path.join(dir, '.gitignore'), 'utf8');
    assert.equal((gitignore.match(/\.emberdoor\/scratch\//g) || []).length, 1);
    assert.match(gitignore, /\.emberdoor\/metrics\//);
    assert.match(gitignore, /\.emberdoor\/blackboard\//);
  });
});

describe('emberdoor doctor deep checks', () => {
  test('fails when a mutating runbook documents no rollback, and names the runbook', () => {
    const dir = makeProject();
    runCli(dir, ['init']);
    writeRunbookFile(dir, 'ship-it', { title: 'Release to production' }, 'Run the deploy script and migrate the database.');

    const r = runCli(dir, ['doctor']);
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stdout, /FAIL\s+1 runbooks, all mutating ones document rollback/);
    assert.match(r.stdout, /ship-it/, 'naming the runbook is the whole remediation');
  });

  test('passes a mutating runbook that does document rollback, and a non-mutating one that does not', () => {
    const dir = makeProject();
    runCli(dir, ['init']);
    writeRunbookFile(dir, 'ship-it', { title: 'Release to production' }, 'Run the deploy script.\n\n## Rollback\n\nRevert the tag.');
    writeRunbookFile(dir, 'read-logs', { title: 'Read the logs' }, 'Tail the log file. Nothing here changes state.');

    const r = runCli(dir, ['doctor']);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /ok\s+2 runbooks, all mutating ones document rollback/);
  });

  test('fails on duplicate fact titles and names both ids', () => {
    // Two facts with one title is how a memory index starts lying: retrieval returns one of
    // them arbitrarily, and which one changes with directory order.
    const dir = makeProject();
    runCli(dir, ['init']);
    writeFactFile(dir, { id: 'fact-0001', type: 'domain', scope: 'project', confidence: 'high', title: 'Billing runs nightly' });
    writeFactFile(dir, { id: 'fact-0002', type: 'domain', scope: 'project', confidence: 'high', title: 'billing runs nightly' });

    const r = runCli(dir, ['doctor']);
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stdout, /FAIL\s+no duplicate fact titles/);
    assert.match(r.stdout, /fact-0001 \/ fact-0002/, 'matching is case-insensitive, and both ids must be named');
  });

  test('fails a decision or risk fact that records no reasoning, and names it', () => {
    const dir = makeProject();
    runCli(dir, ['init']);
    writeFactFile(dir, { id: 'fact-0001', type: 'decision', scope: 'project', confidence: 'high', title: 'We chose Postgres' }, 'We use Postgres.');
    writeFactFile(dir, { id: 'fact-0002', type: 'risk', scope: 'project', confidence: 'high', title: 'The queue may back up' }, 'It might.');
    writeFactFile(dir, { id: 'fact-0003', type: 'decision', scope: 'project', confidence: 'high', title: 'We chose Node' }, '**Why:** no runtime dependencies.');

    const r = runCli(dir, ['doctor']);
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stdout, /FAIL\s+every decision and risk records its reasoning/);
    assert.match(r.stdout, /fact-0001, fact-0002/);
    assert.doesNotMatch(r.stdout, /fact-0003/, 'a fact that does carry a **Why:** line must not be reported');
  });

  test('fails on an expired gate override still sitting in overrides.json, and names the gate', () => {
    // An expired override stops applying silently: the gate it was hiding comes back with no
    // announcement, and the stale entry stays in the file looking like it is still in force.
    const dir = makeProject();
    runCli(dir, ['init']);
    fs.writeFileSync(path.join(dir, '.emberdoor', 'overrides.json'), JSON.stringify({
      overrides: [
        { gate: 'rm-recursive-force', reason: 'one-off cleanup', expires: '2020-01-01' },
        { gate: 'secret-scan', reason: 'still needed', expires: '2999-01-01' },
      ],
    }, null, 2));

    const r = runCli(dir, ['doctor']);
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stdout, /FAIL\s+no expired gate overrides still in the file/);
    assert.match(r.stdout, /rm-recursive-force/);
    assert.doesNotMatch(r.stdout, /secret-scan/, 'an override that has not expired is not a finding');
  });

  test('reports every setting whose type is wrong, rather than letting the gate that reads it die', () => {
    // `"protectedPaths": "**/*.lock"` parses as JSON, so configState is "ok"; it used to reach
    // guard-write.mjs as a string and throw, and Claude Code treats a throwing PreToolUse hook
    // as non-blocking — the write went through. A rejected setting has to be said out loud.
    const dir = makeProject();
    runCli(dir, ['init']);
    writeConfig(dir, { enforcement: 'gate', protectedPaths: '**/*.lock', secretScan: 'yes' });

    const r = runCli(dir, ['doctor']);
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stdout, /FAIL\s+every setting in config\.json has the right type/);
    assert.match(r.stdout, /"protectedPaths" must be an array of glob strings/);
    assert.match(r.stdout, /"secretScan" must be true or false/);
  });

  test('fails an enforcement level that is not one of gate, warn or off', () => {
    const dir = makeProject();
    runCli(dir, ['init']);
    writeConfig(dir, { enforcement: 'paranoid' });

    const r = runCli(dir, ['doctor']);
    assert.equal(r.status, 1, r.stdout);
    // The value is refused by readConfig, so the effective level is the default; the point of
    // the check is that the operator is told their chosen value is not in force.
    assert.match(r.stdout, /FAIL\s+every setting in config\.json has the right type/);
    assert.match(r.stdout, /"enforcement" must be one of "gate", "warn", "off"/);
  });

  test('fails when facts fall outside the index budget, and says which types vanish entirely', () => {
    // Truncation follows a fixed type priority, so past a few hundred facts a whole type can
    // disappear from the always-loaded index while doctor still reports a number of facts.
    const dir = makeProject();
    runCli(dir, ['init']);
    writeConfig(dir, { indexTokenBudget: 1 });
    writeFactFile(dir, { id: 'fact-0001', type: 'glossary', scope: 'project', confidence: 'high', title: 'SLO means service level objective' });
    writeFactFile(dir, { id: 'fact-0002', type: 'metric', scope: 'project', confidence: 'high', title: 'p95 latency is 120ms' });

    const r = runCli(dir, ['doctor']);
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stdout, /FAIL\s+index within budget/);
    assert.match(r.stdout, /2 facts omitted — run `emberdoor memory prune` for the list/);
    // Listed in the index's own truncation order (metric outranks glossary), not in file order.
    assert.match(r.stdout, /no metric, glossary fact reaches the index at all/);
  });

  test('reports every kind of broken blackboard artifact by wave, file and reason', () => {
    const dir = makeProject();
    runCli(dir, ['init']);
    const wave = path.join(dir, '.emberdoor', 'blackboard', 'wave-1');
    fs.mkdirSync(wave, { recursive: true });
    fs.writeFileSync(path.join(wave, 'truncated.json'), '{"schema": "fact.v1"');
    fs.writeFileSync(path.join(wave, 'no-schema.json'), JSON.stringify({ id: 'x' }));
    fs.writeFileSync(path.join(wave, 'unknown-schema.json'), JSON.stringify({ schema: 'made-up.v1' }));
    const { body, ...withoutBody } = VALID_ARTIFACT; // eslint-disable-line no-unused-vars
    fs.writeFileSync(path.join(wave, 'incomplete.json'), JSON.stringify(withoutBody));
    fs.writeFileSync(path.join(wave, 'good.json'), JSON.stringify(VALID_ARTIFACT));
    // Non-JSON companions are normal in a wave directory and must simply be skipped.
    fs.writeFileSync(path.join(wave, 'notes.md'), '# scratch notes');
    // A stray file directly under blackboard/ is not a wave; statSync-ing it as one used to throw.
    fs.writeFileSync(path.join(dir, '.emberdoor', 'blackboard', 'README.txt'), 'not a wave');

    const r = runCli(dir, ['doctor']);
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stdout, /FAIL\s+every blackboard artifact validates against its contract \(5 checked\)/);
    assert.match(r.stdout, /wave-1\/truncated\.json: not valid JSON/);
    assert.match(r.stdout, /wave-1\/no-schema\.json: unknown or missing schema/);
    assert.match(r.stdout, /wave-1\/unknown-schema\.json: unknown or missing schema/);
    assert.match(r.stdout, /wave-1\/incomplete\.json: 1 violation\(s\)/);
    assert.doesNotMatch(r.stdout, /good\.json/, 'an artifact that validates must not be listed as broken');
    assert.match(r.stdout, /wave-1\/notes\.md: not \.json/, 'unchecked files are listed, as information');
    assert.match(r.stdout, /README\.txt: not in a wave directory/);
  });
});

describe('emberdoor doctor blackboard claim matches what was measured', () => {
  const OK0 = /ok\s+no blackboard artifacts to validate \(0 checked/;
  const bb = (dir) => path.join(dir, '.emberdoor', 'blackboard');

  test('artifacts found and all valid: states the count', () => {
    const dir = makeProject();
    runCli(dir, ['init']);
    fs.mkdirSync(path.join(bb(dir), 'w1'), { recursive: true });
    fs.writeFileSync(path.join(bb(dir), 'w1', 'a.json'), JSON.stringify(VALID_ARTIFACT));
    const r = runCli(dir, ['doctor']);
    assert.equal(r.status, 0, r.stdout);
    assert.match(r.stdout, /ok\s+every blackboard artifact validates against its contract \(1 checked\)/);
    assert.doesNotMatch(r.stdout, /not checked/);
  });

  test('files present but none looked at: never says every artifact validates; lists them, exit 0', () => {
    const dir = makeProject();
    runCli(dir, ['init']);
    fs.mkdirSync(path.join(bb(dir), 'w1'), { recursive: true });
    fs.writeFileSync(path.join(bb(dir), 'report.md'), '# report');
    fs.writeFileSync(path.join(bb(dir), 'w1', 'notes.md'), 'n');
    const r = runCli(dir, ['doctor']);
    assert.equal(r.status, 0, r.stdout);
    assert.match(r.stdout, OK0);
    assert.doesNotMatch(r.stdout, /every blackboard artifact validates/);
    assert.match(r.stdout, /report\.md: not in a wave directory/);
    assert.match(r.stdout, /w1\/notes\.md: not \.json/);
  });

  test('empty blackboard: ok with an explicit 0 checked', () => {
    const dir = makeProject();
    runCli(dir, ['init']);
    const r = runCli(dir, ['doctor']);
    assert.match(r.stdout, OK0);
    assert.doesNotMatch(r.stdout, /every blackboard artifact validates/);
    assert.doesNotMatch(r.stdout, /not checked/);
  });

  test('blackboard directory absent: same 0 checked line, no crash, directory not created', () => {
    const dir = makeProject();
    // Never initialised: once .emberdoor/ exists, doctor's index build re-creates blackboard/
    // (pre-existing side effect, out of scope here), so absence is only reachable this way.
    // Other checks fail for the missing state; this one must still report 0 checked, not green.
    const r = runCli(dir, ['doctor']);
    assert.match(r.stdout, OK0);
    assert.equal(fs.existsSync(bb(dir)), false);
  });

  test('a real violation still fails, with the count and exit 1', () => {
    const dir = makeProject();
    runCli(dir, ['init']);
    fs.mkdirSync(path.join(bb(dir), 'w1'), { recursive: true });
    const { body, ...withoutBody } = VALID_ARTIFACT; // eslint-disable-line no-unused-vars
    fs.writeFileSync(path.join(bb(dir), 'w1', 'bad.json'), JSON.stringify(withoutBody));
    fs.writeFileSync(path.join(bb(dir), 'w1', 'good.json'), JSON.stringify(VALID_ARTIFACT));
    const r = runCli(dir, ['doctor']);
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stdout, /FAIL\s+every blackboard artifact validates against its contract \(2 checked\)/);
    assert.match(r.stdout, /w1\/bad\.json: 1 violation\(s\)/);
  });

  test('an unparseable JSON artifact fails and counts as checked', () => {
    const dir = makeProject();
    runCli(dir, ['init']);
    fs.mkdirSync(path.join(bb(dir), 'w1'), { recursive: true });
    fs.writeFileSync(path.join(bb(dir), 'w1', 'broken.json'), '{"schema": ');
    const r = runCli(dir, ['doctor']);
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stdout, /FAIL\s+every blackboard artifact validates against its contract \(1 checked\)/);
    assert.match(r.stdout, /w1\/broken\.json: not valid JSON/);
  });
});

describe('emberdoor tokens plugin-surface accounting', () => {
  test('with no settings file naming a plugin, counts every plugin and says so', () => {
    // Nothing in any settings scope names a plugin, so the figure is what the whole tree would
    // cost with every plugin enabled. Presenting that as a measurement of this project made the
    // headline saving flattering by construction.
    const dir = makeProject();
    runCli(dir, ['init']);
    const r = runCli(dir, ['tokens'], isolatedHome());
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /plugin surface \(all plugins\)/);
    assert.match(r.stdout, /every plugin is counted, enabled or not/);
    assert.match(r.stdout, /would add ~\d+ tokens/);
    assert.match(r.stdout, /Claude Code's own estimate of the same text is 27% higher/);
    assert.doesNotMatch(r.stdout, /upper bound|at most|ceiling/, 'another count of the same text is higher');
  });

  test('scopes the surface to the plugins the project actually enables', () => {
    const dir = makeProject();
    runCli(dir, ['init']);
    writeSettings(dir, { enabledPlugins: { 'emberdoor-core@emberdoor': true } });

    const r = runCli(dir, ['tokens'], isolatedHome());
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /plugin surface \(always loaded\)/);
    assert.match(r.stdout, /across 1 enabled plugin(?!s)/, 'one plugin is not "1 plugins"');
    assert.match(r.stdout, /Emberdoor also adds/);
    assert.doesNotMatch(r.stdout, /upper bound|ceiling/);
    assert.match(r.stdout, /Claude Code's own estimate of the same text is 27% higher/);
  });

  test('counts every enabled plugin, and pluralises when there is more than one', () => {
    const dir = makeProject();
    runCli(dir, ['init']);
    writeSettings(dir, { enabledPlugins: { 'emberdoor-core@emberdoor': true, 'emberdoor-dev@emberdoor': true } });

    const r = runCli(dir, ['tokens'], isolatedHome());
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /across 2 enabled plugins/);
  });

  test('a later settings scope disabling a plugin wins over an earlier one enabling it', () => {
    // Claude Code merges enabledPlugins across user, project and project-local scopes, and an
    // explicit `false` is a deliberate off switch rather than an absence. Treating it as an
    // absence re-enabled a plugin the user had turned off.
    const dir = makeProject();
    runCli(dir, ['init']);
    writeSettings(dir, { enabledPlugins: { 'emberdoor-core@emberdoor': true, 'emberdoor-dev@emberdoor': true } });
    writeSettings(dir, { enabledPlugins: { 'emberdoor-dev@emberdoor': false } }, 'settings.local.json');

    const r = runCli(dir, ['tokens'], isolatedHome());
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /across 1 enabled plugin(?!s)/);
  });

  test('accepts the legacy array form of enabledPlugins', () => {
    const dir = makeProject();
    runCli(dir, ['init']);
    writeSettings(dir, { enabledPlugins: ['emberdoor-core@emberdoor'] });

    const r = runCli(dir, ['tokens'], isolatedHome());
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /across 1 enabled plugin(?!s)/);
  });

  test('an unreadable settings file does not crash the accounting, and the surface is could-not-measure', () => {
    const dir = makeProject();
    runCli(dir, ['init']);
    writeSettings(dir, '{ trailing comma, }');

    const r = runCli(dir, ['tokens'], isolatedHome());
    assert.equal(r.status, 2, r.stderr);
    assert.match(r.stdout, /memory index \(always loaded\)/, 'the rest is still counted');
    assert.match(r.stdout, /plugin surface \(always loaded\) {2}could not measure/, 'a settings file we cannot parse says nothing about plugins');
    assert.match(r.stderr, /\.claude\/settings\.json is not valid JSON/);
  });

  test('when the enabled plugins are not in this tree, the surface is zero and no advice is invented', () => {
    const dir = makeProject();
    runCli(dir, ['init']);
    writeSettings(dir, { enabledPlugins: { 'some-other-marketplace-plugin@elsewhere': true } });

    const r = runCli(dir, ['tokens'], isolatedHome());
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /across 0 enabled plugins/);
    assert.doesNotMatch(r.stdout, /disable the verticals you are not using/,
      'there is nothing to disable, so telling the user to disable something is noise');
  });

  test('counts facts, runbooks and blackboard artifacts, and reports the saving over eager loading', () => {
    const dir = makeProject();
    runCli(dir, ['init']);
    writeFactFile(dir, { id: 'fact-0001', type: 'convention', scope: 'project', confidence: 'high', title: 'Tests spawn the CLI' }, 'x'.repeat(400));
    writeRunbookFile(dir, 'publish', { title: 'Publish a release' }, 'y'.repeat(400));
    const wave = path.join(dir, '.emberdoor', 'blackboard', 'wave-1');
    fs.mkdirSync(path.join(wave, 'nested'), { recursive: true });
    fs.writeFileSync(path.join(wave, 'a.json'), JSON.stringify(VALID_ARTIFACT));
    fs.writeFileSync(path.join(wave, 'nested', 'b.json'), JSON.stringify(VALID_ARTIFACT));

    const r = runCli(dir, ['tokens'], isolatedHome());
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /facts, retrieved on demand\s+~\d+ tokens across 1 facts/);
    assert.match(r.stdout, /runbooks, retrieved on demand\s+~[1-9]\d* tokens/);
    // The blackboard walk is recursive: an artifact one directory down still costs tokens.
    assert.match(r.stdout, /blackboard artifacts\s+~[1-9]\d* tokens/);
    assert.match(r.stdout, /saving\s+~[1-9]\d* tokens per session \(\d+%\)/);
  });
});

describe('emberdoor runbooks listing', () => {
  test('lists a runbook that declares no trigger without printing an empty trigger line', () => {
    const dir = makeProject();
    runCli(dir, ['init']);
    writeRunbookFile(dir, 'no-trigger', { title: 'A runbook with no trigger' }, 'Do the thing.');

    const r = runCli(dir, ['runbooks']);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /no-trigger\s+A runbook with no trigger/);
    assert.doesNotMatch(r.stdout, /trigger:/);
  });

  test('falls back to the filename when a runbook declares no title', () => {
    const dir = makeProject();
    runCli(dir, ['init']);
    fs.writeFileSync(path.join(dir, '.emberdoor', 'runbooks', 'untitled.md'), 'No frontmatter at all.\n');

    const r = runCli(dir, ['runbooks']);
    assert.equal(r.status, 0, r.stderr);
    assert.match(r.stdout, /untitled\s+untitled\.md/, 'a runbook with no title must still be listed, not silently dropped');
  });
});

/* ---------------------------------------------------------------- fanout.mjs */

/**
 * Stand-ins for the real `claude` CLI: innocuous, deterministic and fast. They are built at
 * module load rather than in a before() hook so that every fan-out describe below shares one
 * set of fixtures with no hook-ordering coupling between suites.
 */
function makeFakeCli(name, body, winBody) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), `emberdoor-fake-${name}-`));
  tempDirs.push(dir);
  if (process.platform === 'win32') {
    // No shebangs on Windows: an extensionless script cannot be executed at all. An npm-style
    // claude.cmd shim is what fanout.mjs has to cope with there, so that is what is faked.
    fs.writeFileSync(path.join(dir, 'claude.cmd'), winBody.replaceAll('\n', '\r\n'));
    if (winBody.includes('argv.js')) {
      fs.writeFileSync(path.join(dir, 'argv.js'),
        "let input = ''; try { input = require('node:fs').readFileSync(0, 'utf8'); } catch {}\n"
        + "console.log(JSON.stringify({ result: process.argv.slice(2).join(' ') + ' ' + input }));\n");
    }
    return dir;
  }
  const script = path.join(dir, 'claude');
  fs.writeFileSync(script, body);
  fs.chmodSync(script, 0o755);
  return dir;
}

/** Ignores its arguments and prints the minimal JSON shape fanout.mjs expects. */
const fakeClaudeDir = makeFakeCli('claude', '#!/usr/bin/env bash\necho \'{"result":"ok"}\'\n', '@echo {"result":"ok"}\n');
/** Writes a diagnostic to stderr and exits non-zero, like an overloaded or unauthenticated CLI. */
const failingClaudeDir = makeFakeCli('failing', '#!/usr/bin/env bash\necho "claude: model overloaded" >&2\nexit 3\n', '@echo claude: model overloaded 1>&2\n@exit /b 3\n');
/** Exits non-zero saying nothing at all — the case where only the exit code is left to report. */
const silentFailingClaudeDir = makeFakeCli('silent', '#!/usr/bin/env bash\nexit 7\n', '@exit /b 7\n');
/** Succeeds but prints prose rather than JSON, as the real CLI does on some error surfaces. */
const proseClaudeDir = makeFakeCli('prose', '#!/usr/bin/env bash\necho "not json at all"\n', '@echo not json at all\n');
/** Echoes its own argv back as the result, so a test can see exactly what was forwarded to it. */
const argvClaudeDir = makeFakeCli('argv', '#!/usr/bin/env node\nconsole.log(JSON.stringify({ result: process.argv.slice(2).join(" ") }));\n',
  '@node "%~dp0argv.js" %*\n');

/** An empty directory holding no `claude` at all — a PATH on which the CLI cannot be found. */
const noClaudeDir = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-no-claude-'));
tempDirs.push(noClaudeDir);

const PATH_WITH_FAKE_CLAUDE = `${fakeClaudeDir}${path.delimiter}${process.env.PATH}`;

/**
 * Run fanout.mjs in `dir` with a chosen PATH. node is invoked through process.execPath, not
 * through the name "node", so that a test may hand this a PATH with no node on it (which is
 * how the missing-`claude` case is forced without deleting PATH — deleting it changes spawn
 * behaviour across platforms).
 *
 * spawnSync rather than execFileSync: fanout.mjs reports all of its progress on stderr, and
 * execFileSync only hands stderr back on the failure path — a successful run's diagnostics
 * would be invisible to the assertions.
 */
function runFanout(dir, args, pathValue = PATH_WITH_FAKE_CLAUDE, input) {
  // Windows spells the variable `Path`; a spread copy of process.env keeps that spelling, so
  // adding a second `PATH` would leave two entries and an unspecified winner.
  const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => k.toLowerCase() !== 'path'));
  env.PATH = pathValue;
  const opts = { cwd: dir, encoding: 'utf8', env };
  if (input === undefined) opts.stdio = ['ignore', 'pipe', 'pipe'];
  else opts.input = input;
  const r = spawnSync(process.execPath, [FANOUT, ...args], opts);
  return { status: typeof r.status === 'number' ? r.status : 1, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}

function itemsFile(dir, items) {
  const file = path.join(dir, 'items.json');
  fs.writeFileSync(file, typeof items === 'string' ? items : JSON.stringify(items));
  return file;
}

describe('fanout.mjs --concurrency', () => {
  test('--concurrency 4 processes every item and exits 0', () => {
    const dir = makeProject();
    itemsFile(dir, ['a', 'b', 'c', 'd', 'e']);
    const out = path.join(dir, 'out.json');
    const r = runFanout(dir, ['--items', 'items.json', '--prompt', 'do {{item}}', '--concurrency', '4', '--out', out]);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const results = readJson(out);
    assert.equal(results.items, 5);
    assert.equal(results.failures, 0);
    assert.equal(results.results.length, 5);
    assert.ok(results.results.every((x) => x.ok === true), 'every item must have actually run through the fake claude');
  });

  for (const bad of ['0', '-2', 'abc']) {
    test(`--concurrency ${bad} does not exit 0 declaring success without doing any work`, () => {
      const dir = makeProject();
      itemsFile(dir, ['a', 'b', 'c']);
      const out = path.join(dir, 'out.json');
      const r = runFanout(dir, ['--items', 'items.json', '--prompt', 'do {{item}}', '--concurrency', bad, '--out', out]);

      const wroteResults = fs.existsSync(out) ? readJson(out) : null;
      const allItemsProcessed = wroteResults && wroteResults.results.length === 3 && wroteResults.results.every((x) => x.ok === true);

      assert.ok(
        allItemsProcessed || r.status !== 0,
        `--concurrency ${bad} must either process every item or exit non-zero — it must never exit 0 having done no work`,
      );
    });
  }
});

describe('fanout.mjs argument handling', () => {
  test('--help prints the usage block and exits 0', () => {
    const dir = makeProject();
    const r = runFanout(dir, ['--help']);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /Usage: node scripts\/fanout\.mjs/);
    assert.match(r.stdout, /--concurrency/, 'the usage text must document every option the runner accepts');
  });

  test('a missing --prompt exits 1 and still shows what was expected', () => {
    const dir = makeProject();
    itemsFile(dir, ['a']);
    const r = runFanout(dir, ['--items', 'items.json']);
    assert.equal(r.status, 1, 'a run with no prompt template must not be treated as a successful no-op');
    assert.match(r.stdout, /--prompt\s+Prompt template/);
  });

  test('a missing --items exits 1 and still shows what was expected', () => {
    const dir = makeProject();
    const r = runFanout(dir, ['--prompt', 'do {{item}}']);
    assert.equal(r.status, 1);
    assert.match(r.stdout, /--items\s+JSON file/);
  });

  test('an items file containing an empty array exits 1', () => {
    const dir = makeProject();
    itemsFile(dir, '[]');
    const out = path.join(dir, 'out.json');
    const r = runFanout(dir, ['--items', 'items.json', '--prompt', 'do {{item}}', '--out', out]);
    assert.equal(r.status, 1, 'an empty work list must not exit 0 reporting "0 succeeded"');
    assert.match(r.stderr, /--items must contain a non-empty JSON array/);
    assert.equal(fs.existsSync(out), false, 'a rejected work list must not leave a results file behind');
  });

  test('an items file containing an object rather than an array exits 1', () => {
    const dir = makeProject();
    itemsFile(dir, '{"a":1}');
    const r = runFanout(dir, ['--items', 'items.json', '--prompt', 'do {{item}}']);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /--items must contain a non-empty JSON array/);
  });
});

describe('fanout.mjs --dry-run', () => {
  test('prints the command it would run for each item and spawns nothing', () => {
    const dir = makeProject();
    itemsFile(dir, ['a b', 'c']);
    const out = path.join(dir, 'out.json');

    // PATH deliberately holds no `claude`: if the runner spawned anything, every item would
    // fail with ENOENT and the process would exit 1. Exiting 0 is the proof it spawned nothing.
    const r = runFanout(dir, ['--items', 'items.json', '--prompt', '{{item}}', '--out', out, '--dry-run'], noClaudeDir);
    assert.equal(r.status, 0, r.stdout + r.stderr);

    const dryLines = r.stderr.split('\n').filter((l) => l.includes('[dry-run] claude'));
    assert.equal(dryLines.length, 2, 'one line per item, no more and no less');

    // quote() only quotes what a shell would need quoting: the item with a space, not the one without.
    assert.ok(dryLines.some((l) => l.includes("-p 'a b'")), `an argument containing a space must be quoted: ${r.stderr}`);
    assert.match(r.stderr, /quoted for sh, bash and zsh; not for PowerShell or cmd\.exe/);
    assert.ok(dryLines.some((l) => /-p c(\s|$)/.test(l)), `an argument needing no quoting must be left bare: ${r.stderr}`);

    const results = readJson(out);
    assert.equal(results.failures, 0);
    assert.deepEqual(results.results, [{ item: 'a b', dryRun: true }, { item: 'c', dryRun: true }]);
  });

  test('a printed command gives a shell the same arguments, whatever the item holds', (t) => {
    const shells = [['sh'], ['dash'], ['bash', '--noprofile', '--norc'], ['zsh', '-f']]
      .filter(([name]) => process.platform !== 'win32' && !spawnSync(name, ['-c', ':']).error);
    if (!shells.length) return t.skip('no such shell here');
    const items = ['a $(echo ran) b', 'a `echo ran` b', 'a;echo', '$HOME', 'it\'s "x"\\', '=ls', '*', '~', 'end\\', 'two\nlines', "''", 'x!y z'];
    for (const item of items) {
      const dir = makeProject();
      itemsFile(dir, [item]);
      const r = runFanout(dir, ['--items', 'items.json', '--prompt', '{{item}}', '--out', path.join(dir, 'out.json'), '--dry-run'], noClaudeDir);
      const line = r.stderr.match(/\[dry-run\] (claude .*?)\nfanout: wrote/s)[1];
      for (const [name, ...options] of shells) {
        const s = spawnSync(name, [...options, '-c', `claude() { printf '%s\\0' "$@"; }\n${line}`], { cwd: dir, encoding: 'utf8', timeout: 5000 });
        assert.deepEqual([s.status, s.stdout.split('\0').slice(0, 2)], [0, ['-p', item]], `${name}: ${line} ${s.stderr}`);
      }
    }
    return undefined;
  });
});

describe('fanout.mjs --dry-run, pasted into a shell', () => {
  const shells = [['sh'], ['dash'], ['bash', '--noprofile', '--norc'], ['zsh', '-f']]
    .filter(([name]) => process.platform !== 'win32' && !spawnSync(name, ['-c', ':']).error);
  const items = ['a b', 'a $(echo ran) b', 'a `echo ran` b', 'a;echo', '$HOME', '${x:-y}', 'it\'s "x"\\', '=ls', '*', '~', 'a!b !!', 'end\\',
    'two\nlines\n', 'cr\r\nlf', 'tab\there', 'esc\u001b[2Jx', 'rtl\u202ex', "''", '-n', 'caffè {a,b}'];

  test('the shell receives exactly the arguments the program would be given', { skip: !shells.length && 'no such shell here' }, () => {
    const dir = makeProject();
    itemsFile(dir, items);
    const tools = 'Read,Bash(git log *)';
    const config = "my dir/o'brien $1.json";
    const r = runFanout(dir, ['--items', 'items.json', '--prompt', '{{item}}', '--allowed-tools', tools, '--mcp-config', config, '--model', 'a&b',
      '--concurrency', '1', '--out', path.join(dir, 'out.json'), '--dry-run'], noClaudeDir);
    const printed = r.stderr.split(/^\[dry-run\] (?=claude )/m).slice(1).map((l) => l.replace(/\nfanout: wrote [\s\S]*$/, '').replace(/\n$/, ''));
    assert.equal(printed.length, items.length, r.stderr);
    items.forEach((item, i) => {
      assert.doesNotMatch(printed[i], /[\u001b\r\t\u202e]/, 'no control character reaches the terminal');
      for (const [name, ...options] of shells) {
        const s = spawnSync(name, [...options, '-c', `claude() { printf '%s\\0' "$@"; }\n${printed[i]}`], { cwd: dir, encoding: 'utf8', timeout: 10_000 });
        assert.deepEqual([s.status, s.stdout.split('\0').slice(0, -1)],
          [0, ['-p', item, '--output-format', 'json', '--allowedTools', tools, '--mcp-config', config, '--model', 'a&b']], `${name}: ${printed[i]} ${s.stderr}`);
      }
    });
  });
});

describe('fanout.mjs failure reporting', () => {
  test('a non-zero exit from claude is recorded per item, with its stderr, and exits 1', () => {
    const dir = makeProject();
    itemsFile(dir, ['a', 'b']);
    const out = path.join(dir, 'out.json');
    const r = runFanout(dir, ['--items', 'items.json', '--prompt', 'do {{item}}', '--out', out],
      `${failingClaudeDir}${path.delimiter}${process.env.PATH}`);

    assert.equal(r.status, 1, 'a run in which every item failed must not exit 0');
    const results = readJson(out);
    assert.equal(results.failures, 2);
    assert.equal(results.results.length, 2);
    for (const entry of results.results) {
      assert.equal(entry.ok, false);
      assert.match(entry.error, /model overloaded/, 'the child\'s own diagnostic is what the operator needs, not just the exit code');
    }
    assert.match(r.stderr, /✗ a \(exit 3\)/);
  });

  test('a silent non-zero exit still reports the exit code rather than an empty error', () => {
    const dir = makeProject();
    itemsFile(dir, ['a']);
    const out = path.join(dir, 'out.json');
    const r = runFanout(dir, ['--items', 'items.json', '--prompt', 'do {{item}}', '--out', out],
      `${silentFailingClaudeDir}${path.delimiter}${process.env.PATH}`);

    assert.equal(r.status, 1);
    const entry = readJson(out).results[0];
    assert.equal(entry.ok, false);
    assert.equal(entry.error, 'exit 7', 'with no stderr to quote, the exit code is the whole diagnosis');
  });

  test('stdout that is not JSON is preserved raw instead of being discarded', () => {
    const dir = makeProject();
    itemsFile(dir, ['a']);
    const out = path.join(dir, 'out.json');
    const r = runFanout(dir, ['--items', 'items.json', '--prompt', 'do {{item}}', '--out', out],
      `${proseClaudeDir}${path.delimiter}${process.env.PATH}`);

    assert.equal(r.status, 0, r.stdout + r.stderr);
    const entry = readJson(out).results[0];
    assert.equal(entry.ok, true);
    assert.match(entry.result.raw, /not json at all/, 'unparseable output must be kept for the operator, not swallowed');
  });

  test('a missing claude CLI is reported as a PATH problem, not as a crash', () => {
    const dir = makeProject();
    itemsFile(dir, ['a', 'b']);
    const out = path.join(dir, 'out.json');
    const r = runFanout(dir, ['--items', 'items.json', '--prompt', 'do {{item}}', '--out', out], noClaudeDir);

    assert.equal(r.status, 1);
    assert.doesNotMatch(r.stderr, /node:internal|at ChildProcess/, 'an unusable environment must not surface as a Node stack trace');
    const results = readJson(out);
    assert.equal(results.failures, 2);
    for (const entry of results.results) {
      assert.equal(entry.ok, false);
      assert.match(entry.error, /the `claude` CLI was not found on PATH/);
    }
  });
});

describe('fanout.mjs work-list shapes', () => {
  test('an object item is labelled by its id and JSON-encoded into the prompt', () => {
    const dir = makeProject();
    itemsFile(dir, [{ id: 'svc-a', path: 'src/a' }, { name: 'svc-b' }, { path: 'src/c' }]);
    const out = path.join(dir, 'out.json');
    const r = runFanout(dir, ['--items', 'items.json', '--prompt', 'audit {{item}} as #{{index}}', '--out', out],
      `${argvClaudeDir}${path.delimiter}${process.env.PATH}`);
    assert.equal(r.status, 0, r.stdout + r.stderr);

    const results = readJson(out).results;
    assert.deepEqual(results.map((x) => x.item), ['svc-a', 'svc-b', 'item-2'],
      'labels fall back id -> name -> positional, so no item is ever reported anonymously');
    assert.match(results[0].result, /audit \{"id":"svc-a","path":"src\/a"\} as #0/,
      'an object item must reach the child as JSON, with its index substituted');
  });

  test('--items - reads the work list from stdin', () => {
    const dir = makeProject();
    const out = path.join(dir, 'out.json');
    const r = runFanout(dir, ['--items', '-', '--prompt', 'do {{item}}', '--out', out],
      PATH_WITH_FAKE_CLAUDE, JSON.stringify(['piped-a', 'piped-b']));
    assert.equal(r.status, 0, r.stdout + r.stderr);

    const results = readJson(out);
    assert.equal(results.items, 2);
    assert.deepEqual(results.results.map((x) => x.item), ['piped-a', 'piped-b']);
  });

  test('--allowed-tools overrides the default allowlist handed to each child', () => {
    const dir = makeProject();
    itemsFile(dir, ['a']);
    const out = path.join(dir, 'out.json');
    const r = runFanout(dir, ['--items', 'items.json', '--prompt', 'do {{item}}', '--out', out, '--allowed-tools', 'Read'],
      `${argvClaudeDir}${path.delimiter}${process.env.PATH}`);
    assert.equal(r.status, 0, r.stdout + r.stderr);

    const argv = readJson(out).results[0].result;
    assert.match(argv, /--allowedTools Read(\s|$)/, 'the allowlist is the only thing constraining a headless agent');
    assert.doesNotMatch(argv, /Grep|Glob/);
    assert.match(r.stderr, /tools "Read"/);
  });
});

describe('fanout.mjs pass-through flags', () => {
  test('--model and --mcp-config reach every child process', () => {
    const dir = makeProject();
    itemsFile(dir, ['a']);
    const out = path.join(dir, 'out.json');
    const mcpConfig = path.join(dir, 'mcp.json');
    fs.writeFileSync(mcpConfig, JSON.stringify({ mcpServers: {} }));

    const r = runFanout(dir, [
      '--items', 'items.json', '--prompt', 'do {{item}}', '--out', out,
      '--model', 'a-specific-model', '--mcp-config', mcpConfig,
    ], `${argvClaudeDir}${path.delimiter}${process.env.PATH}`);
    assert.equal(r.status, 0, r.stdout + r.stderr);

    // The fake CLI echoes its own argv back as the result, so this is the child's real argv.
    const argv = readJson(out).results[0].result;
    assert.match(argv, /--model a-specific-model/, 'the child must run on the model the operator asked for');
    assert.match(argv, new RegExp(`--mcp-config ${mcpConfig.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`));
    assert.match(argv, /--allowedTools Read,Grep,Glob/, 'the default tool allowlist must still be applied');
  });

  test('neither flag is invented when the operator did not pass it', () => {
    const dir = makeProject();
    itemsFile(dir, ['a']);
    const out = path.join(dir, 'out.json');
    const r = runFanout(dir, ['--items', 'items.json', '--prompt', 'do {{item}}', '--out', out],
      `${argvClaudeDir}${path.delimiter}${process.env.PATH}`);
    assert.equal(r.status, 0, r.stdout + r.stderr);

    const argv = readJson(out).results[0].result;
    assert.doesNotMatch(argv, /--model/);
    assert.doesNotMatch(argv, /--mcp-config/);
  });
});

/* -------------------------------------------------------------- install.mjs */

/**
 * Run the installer. spawnSync, not execFileSync, so that stderr is captured on the exit-0
 * paths too: usage() puts its error line on stderr and its help text on stdout, and several
 * of the arms below need to read both.
 */
function runInstall(args) {
  const env = { ...process.env, HOME: TEST_HOME, USERPROFILE: TEST_HOME };
  const r = spawnSync(process.execPath, [INSTALL, ...args], { encoding: 'utf8', env, stdio: ['ignore', 'pipe', 'pipe'] });
  // A killed or unstarted installer keeps status null: it must not pass for one that refused with 1.
  return { status: r.status, signal: r.signal, error: r.error, stdout: r.stdout ?? '', stderr: r.stderr ?? '' };
}

describe('scripts/install.mjs', () => {
  test('applies a profile to a fresh target: settings, emberdoor state and CLAUDE.md are all written', () => {
    const dir = makeProject();
    const r = runInstall(['--target', dir, '--profile', 'startup-mvp']);
    assert.equal(r.status, 0, r.stdout + r.stderr);

    const settings = readJson(path.join(dir, '.claude', 'settings.json'));
    assert.equal(settings.enabledPlugins['emberdoor-core@emberdoor'], true);
    assert.equal(settings.enabledPlugins['emberdoor-dev@emberdoor'], true);

    assert.ok(fs.existsSync(path.join(dir, '.emberdoor', 'config.json')), 'install must run `emberdoor init` on the target');
    const cfg = readJson(path.join(dir, '.emberdoor', 'config.json'));
    // F1d: the profile's tightening part applies on top of the defaults; its "warn" is printed.
    assert.equal(cfg.enforcement, 'gate', 'a profile never lowers enforcement automatically');
    assert.deepEqual(cfg.protectedPaths.filter((p) => ['.github/workflows/**', '**/*.lock'].includes(p)).sort(), ['**/*.lock', '.github/workflows/**']);
    assert.match(r.stdout, /"enforcement": "warn"/);

    const claudeMd = fs.readFileSync(path.join(dir, 'CLAUDE.md'), 'utf8');
    assert.match(claudeMd, /## Emberdoor/);
  });

  test('merges permissions into an existing settings.json without losing pre-existing rules', () => {
    const dir = makeProject();
    fs.mkdirSync(path.join(dir, '.claude'), { recursive: true });
    fs.writeFileSync(path.join(dir, '.claude', 'settings.json'), JSON.stringify({
      enabledPlugins: { 'already-enabled@marketplace': true },
      permissions: { allow: ['Read(./pre-existing/**)'] },
    }));

    const r = runInstall(['--target', dir, '--profile', 'oss-library']);
    assert.equal(r.status, 0, r.stdout + r.stderr);

    const settings = readJson(path.join(dir, '.claude', 'settings.json'));
    assert.equal(settings.enabledPlugins['already-enabled@marketplace'], true, 'a pre-existing enabled plugin must survive install');
    assert.equal(settings.enabledPlugins['emberdoor-core@emberdoor'], true);
    assert.ok(settings.permissions.allow.includes('Read(./pre-existing/**)'), 'a pre-existing permission rule must survive install');
  });

  test('BUG: does not report success when the `emberdoor init` step it runs actually fails', () => {
    // runEmberdoor() in scripts/install.mjs wraps its execFileSync call in try/catch, logs
    // "emberdoor init failed: ..." on error, and then simply returns — nothing downstream
    // checks that return, sets process.exitCode, or aborts. Execution falls through to
    // wireClaudeMd() and finally `console.log('\nDone.')` with an implicit exit code of 0.
    // Reproduce: pre-create a *file* (not directory) named ".emberdoor" at the install
    // target, then `node scripts/install.mjs --target <dir>` with no --profile (so the
    // only failing step is the init call; a profile's own emberdoorConfig write would
    // otherwise crash the whole process with a second, uncaught mkdir error and mask
    // this bug behind a different, accidental non-zero exit).
    const dir = makeProject();
    fs.writeFileSync(path.join(dir, '.emberdoor'), 'not a directory — sabotages `emberdoor init`');

    const r = runInstall(['--target', dir]);

    assert.notEqual(r.status, 0, 'the installer must not exit 0 when a step it depends on failed');
    assert.doesNotMatch(r.stdout, /\nDone\.\n/, 'the installer must not claim "Done." after a step failed');
  });
});

describe('scripts/install.mjs argument validation', () => {
  test('--help lists every profile that actually ships, and exits 0', () => {
    const r = runInstall(['--help']);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /--target <dir>/);
    // The help text builds this list by reading profiles/ at runtime, so a profile added
    // without a matching help entry cannot silently go unadvertised — but a profile whose
    // file is unreadable would vanish from it, which is what this pins.
    for (const id of PROFILE_IDS) {
      assert.ok(r.stdout.includes(id), `--help must advertise the shipped profile "${id}"`);
    }
  });

  test('an unknown profile names the ones that exist and exits 1', () => {
    const dir = makeProject();
    const r = runInstall(['--target', dir, '--profile', 'nope']);
    ended(r, 1);
    assert.match(r.stderr, /error: unknown profile "nope"/);
    assert.match(r.stderr, /Available: /);
    for (const id of PROFILE_IDS) {
      assert.ok(r.stderr.includes(id), `the error must name the real profile "${id}"`);
    }
    assert.equal(fs.existsSync(path.join(dir, '.claude')), false, 'a rejected profile must not half-install');
  });

  test('an unknown mode exits 1 without touching the target', () => {
    const dir = makeProject();
    const r = runInstall(['--target', dir, '--mode', 'sideways']);
    ended(r, 1);
    assert.match(r.stderr, /error: unknown mode "sideways"/);
    assert.equal(fs.existsSync(path.join(dir, '.claude')), false, 'a validation failure must not half-install');
    assert.equal(fs.existsSync(path.join(dir, 'CLAUDE.md')), false);
    assert.equal(fs.existsSync(path.join(dir, '.emberdoor')), false);
  });

  test('an unknown plugin exits 1 and names it', () => {
    const dir = makeProject();
    const r = runInstall(['--target', dir, '--plugins', 'emberdoor-core,emberdoor-nonexistent']);
    ended(r, 1);
    assert.match(r.stderr, /error: unknown plugin "emberdoor-nonexistent"/);
    assert.equal(fs.existsSync(path.join(dir, '.claude')), false);
  });

  test('a target directory that does not exist exits 1 rather than creating it', () => {
    const dir = makeProject();
    const missing = path.join(dir, 'no-such-project');
    const r = runInstall(['--target', missing]);
    ended(r, 1);
    assert.match(r.stderr, /error: target directory does not exist/);
    assert.equal(fs.existsSync(missing), false, 'the installer must not conjure the target it was told to install into');
  });

  test('refuses to install Emberdoor into the Emberdoor repository itself', () => {
    const r = runInstall(['--target', REPO]);
    ended(r, 1);
    assert.match(r.stderr, /refusing to install Emberdoor into the Emberdoor repository itself/);
  });

  test('--dry-run writes nothing at all', () => {
    const dir = makeProject();
    const r = runInstall(['--target', dir, '--profile', 'startup-mvp', '--dry-run']);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /Dry run: nothing was written\./);
    // It still has to say what it would have done, or the flag is useless.
    assert.match(r.stdout, /profile: startup-mvp/);
    assert.match(r.stdout, /plugins: emberdoor-core, emberdoor-dev/);

    assert.equal(fs.existsSync(path.join(dir, '.claude')), false, '--dry-run must not create .claude/');
    assert.equal(fs.existsSync(path.join(dir, 'CLAUDE.md')), false, '--dry-run must not create CLAUDE.md');
    assert.equal(fs.existsSync(path.join(dir, '.emberdoor')), false, '--dry-run must not run `emberdoor init`');
  });
});

describe('scripts/install.mjs re-running over an existing install', () => {
  test('leaves a CLAUDE.md that already references Emberdoor untouched', () => {
    const dir = makeProject();
    const first = runInstall(['--target', dir]);
    assert.equal(first.status, 0, first.stdout + first.stderr);
    assert.match(first.stdout, /created CLAUDE\.md/);

    const afterFirst = fs.readFileSync(path.join(dir, 'CLAUDE.md'), 'utf8');

    const second = runInstall(['--target', dir]);
    assert.equal(second.status, 0, second.stdout + second.stderr);
    assert.match(second.stdout, /CLAUDE\.md already references Emberdoor, left unchanged/);

    const afterSecond = fs.readFileSync(path.join(dir, 'CLAUDE.md'), 'utf8');
    assert.equal(afterSecond, afterFirst, 'a second install must not rewrite a file the user may have edited');
    assert.equal((afterSecond.match(/## Emberdoor/g) || []).length, 1, 'the Emberdoor block must never be appended twice');
  });

  test('appends its block to a CLAUDE.md the project already had, keeping the original text', () => {
    const dir = makeProject();
    fs.writeFileSync(path.join(dir, 'CLAUDE.md'), '# My project\n\nBuild with `make`.\n');

    const r = runInstall(['--target', dir]);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /updated CLAUDE\.md/);

    const claudeMd = fs.readFileSync(path.join(dir, 'CLAUDE.md'), 'utf8');
    assert.match(claudeMd, /Build with `make`\./, 'the project\'s own instructions must survive install');
    assert.match(claudeMd, /## Emberdoor/);
    assert.ok(claudeMd.indexOf('Build with') < claudeMd.indexOf('## Emberdoor'), 'Emberdoor\'s block is appended, not prepended');
  });
});

/**
 * Local mode copies the plugins' assets into the project instead of enabling them from the
 * marketplace, so every one of these expectations is derived from what the repository actually
 * ships rather than from a hard-coded list that would rot the next time an agent is added.
 */
function pluginAgentNames(...pluginNames) {
  const names = new Set();
  for (const p of pluginNames) {
    const dir = path.join(REPO, 'plugins', p, 'agents');
    if (!fs.existsSync(dir)) continue;
    for (const f of fs.readdirSync(dir)) if (f.endsWith('.md')) names.add(f);
  }
  return [...names].sort();
}

function pluginSkillNames(...pluginNames) {
  const names = new Set();
  for (const p of pluginNames) {
    const dir = path.join(REPO, 'plugins', p, 'skills');
    if (!fs.existsSync(dir)) continue;
    for (const e of fs.readdirSync(dir, { withFileTypes: true })) if (e.isDirectory()) names.add(e.name);
  }
  return [...names].sort();
}

/** Every hook (type, command, args) triple in a settings.json, keyed the way mergeHooks keys them. */
function hookKeysByEvent(settings) {
  const out = {};
  for (const [event, entries] of Object.entries(settings.hooks || {})) {
    out[event] = entries.flatMap((e) => (e.hooks || []).map((h) => JSON.stringify([e.matcher || '', h.type, h.command, h.args || []])));
  }
  return out;
}

describe('scripts/install.mjs --mode local', () => {
  test('copies every agent and skill of the selected plugins into .claude/', () => {
    const dir = makeProject();
    const r = runInstall(['--target', dir, '--mode', 'local', '--plugins', 'emberdoor-core,emberdoor-dev']);
    assert.equal(r.status, 0, r.stdout + r.stderr);

    const expectedAgents = pluginAgentNames('emberdoor-core', 'emberdoor-dev');
    const copiedAgents = fs.readdirSync(path.join(dir, '.claude', 'agents')).sort();
    assert.deepEqual(copiedAgents, expectedAgents, 'local mode must copy every agent of every selected plugin');

    const expectedSkills = pluginSkillNames('emberdoor-core', 'emberdoor-dev');
    const copiedSkills = fs.readdirSync(path.join(dir, '.claude', 'skills')).sort();
    assert.deepEqual(copiedSkills, expectedSkills);

    // copyTree is recursive: a skill is useless without its SKILL.md, and several ship
    // reference material in subdirectories that must come across too.
    for (const skill of copiedSkills) {
      const skillDir = path.join(dir, '.claude', 'skills', skill);
      assert.ok(fs.existsSync(path.join(skillDir, 'SKILL.md')), `skill ${skill} was copied without its SKILL.md`);
      const sourceFiles = listAllFiles(path.join(REPO, 'plugins', fs.existsSync(path.join(REPO, 'plugins', 'emberdoor-core', 'skills', skill)) ? 'emberdoor-core' : 'emberdoor-dev', 'skills', skill));
      assert.equal(listAllFiles(skillDir).length, sourceFiles.length, `skill ${skill} lost files in the copy`);
    }

    assert.match(r.stdout, new RegExp(`copied ${expectedAgents.length} agents and ${expectedSkills.length} skills`));
  });

  test('tells the operator to restart rather than to install from the marketplace', () => {
    const dir = makeProject();
    const r = runInstall(['--target', dir, '--mode', 'local', '--plugins', 'emberdoor-core']);
    assert.equal(r.status, 0, r.stdout + r.stderr);

    assert.match(r.stdout, /Restart Claude Code \(or run \/reload-plugins\)/);
    assert.match(r.stdout, /local mode pins this copy/);
    assert.doesNotMatch(r.stdout, /plugin marketplace add/, 'local mode must not tell the user to add a marketplace it does not use');

    const settings = readJson(path.join(dir, '.claude', 'settings.json'));
    assert.equal(settings.extraKnownMarketplaces, undefined, 'local mode must not register the marketplace');
    assert.equal(settings.enabledPlugins, undefined, 'local mode must not enable plugins it just copied by hand');
  });

  test('resolves every ${CLAUDE_PLUGIN_*} macro to a real absolute path', () => {
    // ${CLAUDE_PLUGIN_ROOT} is only expanded for plugins installed through the marketplace.
    // Left unresolved here, the project would get an installation whose hooks silently never
    // fire and whose MCP server never starts — a failure with no error message anywhere.
    const dir = makeProject();
    const r = runInstall(['--target', dir, '--mode', 'local', '--plugins', 'emberdoor-core']);
    assert.equal(r.status, 0, r.stdout + r.stderr);

    const settingsRaw = fs.readFileSync(path.join(dir, '.claude', 'settings.json'), 'utf8');
    const mcpRaw = fs.readFileSync(path.join(dir, '.mcp.json'), 'utf8');
    assert.doesNotMatch(settingsRaw, /\$\{CLAUDE_PLUGIN_/, 'an unresolved macro in settings.json means the hooks never run');
    assert.doesNotMatch(mcpRaw, /\$\{CLAUDE_PLUGIN_/, 'an unresolved macro in .mcp.json means the MCP server never starts');

    const settings = JSON.parse(settingsRaw);
    const hookScripts = Object.values(settings.hooks).flatMap((entries) => entries.flatMap((e) => (e.hooks || []).flatMap((h) => h.args || [])));
    assert.ok(hookScripts.length > 0, 'emberdoor-core ships hooks; if none were merged this test proves nothing');
    for (const script of hookScripts) {
      assert.ok(path.isAbsolute(script), `hook script path must be absolute in local mode: ${script}`);
      assert.ok(fs.existsSync(script), `hook script does not exist on disk: ${script}`);
    }

    const server = JSON.parse(mcpRaw).mcpServers.emberdoor;
    assert.ok(server, '.mcp.json must declare the emberdoor server');
    const serverEntry = server.args.find((a) => a.endsWith('server.mjs'));
    assert.ok(path.isAbsolute(serverEntry), `MCP server path must be absolute: ${serverEntry}`);
    assert.ok(fs.existsSync(serverEntry), `MCP server does not exist on disk: ${serverEntry}`);
  });

  test('merges into an existing .mcp.json instead of replacing it', () => {
    const dir = makeProject();
    fs.writeFileSync(path.join(dir, '.mcp.json'), JSON.stringify({
      mcpServers: { 'my-own-server': { command: 'node', args: ['./mine.mjs'] } },
    }));

    const r = runInstall(['--target', dir, '--mode', 'local', '--plugins', 'emberdoor-core']);
    assert.equal(r.status, 0, r.stdout + r.stderr);

    const mcp = readJson(path.join(dir, '.mcp.json'));
    assert.ok(mcp.mcpServers['my-own-server'], 'a project\'s own MCP server must survive install');
    assert.ok(mcp.mcpServers.emberdoor);
  });

  test('preserves a project\'s own hook on an event Emberdoor also uses', () => {
    // A shallow spread merges only at the top level, so it replaced the project's whole
    // PreToolUse array with Emberdoor's — a project with its own audit or secret-scanning
    // hook lost it silently. mergeHooks exists to stop exactly that.
    const dir = makeProject();
    fs.mkdirSync(path.join(dir, '.claude'), { recursive: true });
    fs.writeFileSync(path.join(dir, '.claude', 'settings.json'), JSON.stringify({
      hooks: { PreToolUse: [{ matcher: 'Bash', hooks: [{ type: 'command', command: './my-audit.sh' }] }] },
    }));

    const r = runInstall(['--target', dir, '--mode', 'local', '--plugins', 'emberdoor-core']);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /hooks merged into events that already had entries/);
    assert.match(r.stdout, /PreToolUse: kept 1 existing, added \d+/);

    const settings = readJson(path.join(dir, '.claude', 'settings.json'));
    const pre = settings.hooks.PreToolUse;
    assert.equal(pre[0].hooks[0].command, './my-audit.sh', 'the project\'s own hook must stay, and stay first');
    assert.ok(pre.length > 1, 'Emberdoor\'s own PreToolUse entries must be appended after it');
    assert.ok(
      pre.slice(1).every((e) => (e.hooks || []).every((h) => (h.args || []).some((a) => a.includes('emberdoor-core')))),
      'everything appended after the project\'s hook should be Emberdoor\'s',
    );
    // The events Emberdoor alone uses must still arrive in full.
    assert.ok(Array.isArray(settings.hooks.SessionStart) && settings.hooks.SessionStart.length > 0);
  });

  test('is idempotent: a second local install adds no duplicate hook entries', () => {
    // Without the dedupe in mergeHooks, every re-run doubles the hook chain, and the project
    // pays for each Emberdoor hook twice on every single tool call.
    const dir = makeProject();
    const first = runInstall(['--target', dir, '--mode', 'local', '--plugins', 'emberdoor-core']);
    assert.equal(first.status, 0, first.stdout + first.stderr);
    const afterFirst = hookKeysByEvent(readJson(path.join(dir, '.claude', 'settings.json')));
    assert.ok(Object.keys(afterFirst).length > 0, 'the first install must have merged some hooks');

    const second = runInstall(['--target', dir, '--mode', 'local', '--plugins', 'emberdoor-core']);
    assert.equal(second.status, 0, second.stdout + second.stderr);
    const afterSecond = hookKeysByEvent(readJson(path.join(dir, '.claude', 'settings.json')));

    assert.deepEqual(afterSecond, afterFirst, 're-running the installer must not change the hook chain');
    for (const [event, keys] of Object.entries(afterSecond)) {
      assert.equal(new Set(keys).size, keys.length, `duplicate hook entries on ${event}: ${keys.join(', ')}`);
    }
    assert.match(second.stdout, /kept \d+ existing, added 0/, 'the second run must report that it added nothing');
  });
});

describe('scripts/install.mjs permission merging', () => {
  test('never loosens a defaultMode the project already chose', () => {
    // startup-mvp asks for "acceptEdits"; the project here has already settled on "default",
    // which is stricter. Relaxing that silently is exactly the class of change a user must
    // opt into, so the installer keeps what it found and says so.
    const dir = makeProject();
    fs.mkdirSync(path.join(dir, '.claude'), { recursive: true });
    fs.writeFileSync(path.join(dir, '.claude', 'settings.json'), JSON.stringify({
      permissions: { defaultMode: 'default', allow: ['Read(./pre-existing/**)'] },
    }));

    const r = runInstall(['--target', dir, '--profile', 'startup-mvp']);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    // F1d: a looser mode is withheld before the merge sees it, and printed for the person.
    assert.match(r.stdout, /defaultMode not set \(the profile suggests "acceptEdits"\)/);

    const settings = readJson(path.join(dir, '.claude', 'settings.json'));
    assert.equal(settings.permissions.defaultMode, 'default', 'the installer must not widen a mode the user chose');
    // Refusing the mode must not abort the rest of the merge.
    assert.ok(settings.permissions.allow.includes('Read(./pre-existing/**)'));
    assert.ok(!settings.permissions.allow.includes('Bash(npm:*)'), 'F1d: allow rules are never added automatically');
    assert.deepEqual(settings.permissions.deny, ['Read(./.env)', 'Read(./.env.*)']);
  });

  test('applies a stricter defaultMode, and reports the change', () => {
    // The mirror image: the project is on "acceptEdits" and oss-library asks for "default",
    // which is tighter. Tightening is safe, so it is applied without asking.
    const dir = makeProject();
    fs.mkdirSync(path.join(dir, '.claude'), { recursive: true });
    fs.writeFileSync(path.join(dir, '.claude', 'settings.json'), JSON.stringify({
      permissions: { defaultMode: 'acceptEdits' },
    }));

    const r = runInstall(['--target', dir, '--profile', 'oss-library']);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /\+ defaultMode: acceptEdits -> default/);

    const settings = readJson(path.join(dir, '.claude', 'settings.json'));
    assert.equal(settings.permissions.defaultMode, 'default');
  });
});

/* ----------------------------------------------- install record (M06) */

/** Install emberdoor-core in local mode into a fresh project and return it with its record. */
function localInstall(extraArgs = []) {
  const dir = makeProject();
  const r = runInstall(['--target', dir, '--mode', 'local', '--plugins', 'emberdoor-core', ...extraArgs]);
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const state = readJson(path.join(dir, '.emberdoor', 'install-state.json'));
  return { dir, state };
}
const recordedFull = (dir, state) => state.files.map((f) => path.join(dir, ...f.path.split('/')));
/** Lines of the form `<verb> <path>` in a command's output. */
const linesFor = (out, verb) => out.split('\n').filter((l) => l.startsWith(`  ${verb} `)).map((l) => l.slice(verb.length + 3).trim());

describe('install record: .emberdoor/install-state.json', () => {
  test('local install records every copied file with its sha256, as a relative POSIX path', () => {
    const { dir, state } = localInstall();
    assert.equal(state.version, 1);
    assert.equal(state.mode, 'local');
    assert.deepEqual(state.plugins, ['emberdoor-core']);
    assert.ok(state.files.length > 10, 'emberdoor-core ships agents and skills');
    for (const f of state.files) {
      assert.match(f.path, /^\.claude\/(agents|skills)\//, f.path);
      assert.doesNotMatch(f.path, /\\|^\//);
      assert.match(f.sha256, /^[0-9a-f]{64}$/);
      assert.ok(fs.existsSync(path.join(dir, ...f.path.split('/'))), `${f.path} must exist`);
    }
  });

  test('marketplace install records no files but still writes the record', () => {
    const dir = makeProject();
    ended(runInstall(['--target', dir]));
    const state = readJson(path.join(dir, '.emberdoor', 'install-state.json'));
    assert.equal(state.mode, 'marketplace');
    assert.deepEqual(state.files, []);
  });

  test('--dry-run install writes no record', () => {
    const dir = makeProject();
    ended(runInstall(['--target', dir, '--mode', 'local', '--dry-run']));
    assert.equal(fs.existsSync(path.join(dir, '.emberdoor')), false);
  });
});

describe('emberdoor uninstall', () => {
  test('dry-run (the default) lists exactly the recorded files and removes nothing', () => {
    const { dir, state } = localInstall();
    const r = runCli(dir, ['uninstall']);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /dry run/i);
    assert.deepEqual(linesFor(r.stdout, 'remove').sort(), state.files.map((f) => f.path).sort());
    for (const f of recordedFull(dir, state)) assert.ok(fs.existsSync(f), `${f} must survive a dry run`);
  });

  test('--apply removes every recorded file and leaves an unrelated file alone', () => {
    const { dir, state } = localInstall();
    const mine = path.join(dir, '.claude', 'agents', 'my-own-agent.md');
    const notes = path.join(dir, 'notes.txt');
    fs.writeFileSync(mine, 'mine\n');
    fs.writeFileSync(notes, 'notes\n');
    const memory = path.join(dir, '.emberdoor', 'memory');
    assert.ok(fs.existsSync(memory));

    const r = runCli(dir, ['uninstall', '--apply']);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    for (const f of recordedFull(dir, state)) assert.equal(fs.existsSync(f), false, `${f} must be gone`);
    assert.equal(fs.readFileSync(mine, 'utf8'), 'mine\n', 'an unrecorded file in an Emberdoor directory survives');
    assert.equal(fs.readFileSync(notes, 'utf8'), 'notes\n');
    assert.ok(fs.existsSync(memory), 'project memory is never removed');
    assert.equal(fs.existsSync(path.join(dir, '.emberdoor', 'install-state.json')), false, 'the record goes with the install');
    // Skill directories emptied by the removal are pruned; the one holding the user's file is not.
    assert.ok(fs.existsSync(path.dirname(mine)));
  });

  test('removes only what the installer added to settings.json and .mcp.json', () => {
    const dir = makeProject();
    fs.mkdirSync(path.join(dir, '.claude'), { recursive: true });
    const userHook = { matcher: 'Bash', hooks: [{ type: 'command', command: 'my-audit' }] };
    fs.writeFileSync(path.join(dir, '.claude', 'settings.json'), JSON.stringify({
      enabledPlugins: { 'theirs@elsewhere': true },
      hooks: { PreToolUse: [userHook] },
    }));
    fs.writeFileSync(path.join(dir, '.mcp.json'), JSON.stringify({ mcpServers: { theirs: { command: 'x' } } }));
    const r = runInstall(['--target', dir, '--mode', 'local', '--plugins', 'emberdoor-core']);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const installed = readJson(path.join(dir, '.claude', 'settings.json'));
    assert.ok(installed.enabledPlugins === undefined || installed.enabledPlugins['theirs@elsewhere']);
    assert.ok(installed.hooks.PreToolUse.length > 1, 'emberdoor hooks joined the user\'s');

    const u = runCli(dir, ['uninstall', '--apply']);
    assert.equal(u.status, 0, u.stdout + u.stderr);
    const settings = readJson(path.join(dir, '.claude', 'settings.json'));
    assert.deepEqual(settings.hooks, { PreToolUse: [userHook] });
    assert.deepEqual(settings.enabledPlugins, { 'theirs@elsewhere': true });
    assert.deepEqual(readJson(path.join(dir, '.mcp.json')), { mcpServers: { theirs: { command: 'x' } } });
  });

  test('a modified recorded file is reported as drift and kept; exit 1', () => {
    const { dir, state } = localInstall();
    const [victim] = recordedFull(dir, state);
    fs.appendFileSync(victim, '\nlocal edit\n');
    const r = runCli(dir, ['uninstall', '--apply']);
    assert.equal(r.status, 1, r.stdout + r.stderr);
    assert.deepEqual(linesFor(r.stdout, 'drift'), [state.files[0].path]);
    assert.match(fs.readFileSync(victim, 'utf8'), /local edit/);
    assert.ok(fs.existsSync(path.join(dir, '.emberdoor', 'install-state.json')), 'the record stays while a file remains');
  });

  test('a file that existed before the install is never removed', () => {
    const dir = makeProject();
    const agents = path.join(dir, '.claude', 'agents');
    fs.mkdirSync(agents, { recursive: true });
    fs.writeFileSync(path.join(agents, 'context-broker.md'), 'my own agent with a colliding name\n');
    ended(runInstall(['--target', dir, '--mode', 'local', '--plugins', 'emberdoor-core']));
    const state = readJson(path.join(dir, '.emberdoor', 'install-state.json'));
    assert.equal(state.files.find((f) => f.path === '.claude/agents/context-broker.md').preexisting, true);
    const r = runCli(dir, ['uninstall', '--apply']);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.ok(fs.existsSync(path.join(agents, 'context-broker.md')));
  });

  test('exits 2 when there is no record: could not measure, not clean', () => {
    const dir = makeProject();
    assert.equal(runCli(dir, ['init']).status, 0);
    const r = runCli(dir, ['uninstall']);
    assert.equal(r.status, 2);
    assert.match(r.stdout + r.stderr, /no install record/i);
  });

  test('refuses a recorded path that escapes the project', () => {
    const { dir, state } = localInstall();
    const outside = path.join(path.dirname(dir), `outside-${path.basename(dir)}.txt`);
    fs.writeFileSync(outside, 'x');
    tempDirs.push(outside);
    const evil = [
      { path: `../${path.basename(outside)}`, sha256: '0'.repeat(64) },
      { path: outside, sha256: '0'.repeat(64) },
    ];
    fs.writeFileSync(path.join(dir, '.emberdoor', 'install-state.json'), JSON.stringify({ ...state, files: evil }));
    const r = runCli(dir, ['uninstall', '--apply']);
    assert.notEqual(r.status, 0);
    assert.ok(fs.existsSync(outside), 'a path outside the project is never touched');
    assert.match(r.stdout, /unsafe/);
  });
});

describe('emberdoor repair', () => {
  test('restores a deleted recorded file and reports a modified one as drift without overwriting it', () => {
    const { dir, state } = localInstall();
    const [deleted, modified] = recordedFull(dir, state);
    const original = fs.readFileSync(deleted);
    fs.rmSync(deleted);
    fs.appendFileSync(modified, '\nmy tweak\n');
    const tweaked = fs.readFileSync(modified);

    const dry = runCli(dir, ['repair']);
    assert.equal(dry.status, 1, 'a damaged install is a finding, even in a dry run');
    assert.deepEqual(linesFor(dry.stdout, 'restore'), [state.files[0].path]);
    assert.equal(fs.existsSync(deleted), false, 'dry run restores nothing');

    const r = runCli(dir, ['repair', '--apply']);
    assert.deepEqual(linesFor(r.stdout, 'drift'), [state.files[1].path]);
    assert.equal(r.status, 1, 'drift remains, so the exit is 1');
    assert.deepEqual(fs.readFileSync(deleted), original, 'the deleted file is restored byte for byte');
    assert.deepEqual(fs.readFileSync(modified), tweaked, 'a modified file is never overwritten');
  });

  test('exits 0 on an intact install, and 2 without a record', () => {
    const { dir } = localInstall();
    const ok = runCli(dir, ['repair']);
    assert.equal(ok.status, 0, ok.stdout + ok.stderr);
    const bare = makeProject();
    assert.equal(runCli(bare, ['repair']).status, 2);
  });
});

describe('install record: edge cases', () => {
  test('an unreadable record exits 2 and touches nothing', () => {
    const { dir, state } = localInstall();
    fs.writeFileSync(path.join(dir, '.emberdoor', 'install-state.json'), '{ not json');
    const r = runCli(dir, ['uninstall', '--apply']);
    assert.equal(r.status, 2);
    assert.match(r.stderr, /unreadable/);
    for (const f of recordedFull(dir, state)) assert.ok(fs.existsSync(f));
  });

  test('installing twice then uninstalling leaves no Emberdoor hook behind', () => {
    const { dir } = localInstall();
    ended(runInstall(['--target', dir, '--mode', 'local', '--plugins', 'emberdoor-core']));
    assert.equal(runCli(dir, ['uninstall', '--apply']).status, 0);
    const file = path.join(dir, '.claude', 'settings.json');
    assert.equal(fs.existsSync(file), false, 'a settings.json the installer created, and now emptied, is removed');
    assert.equal(fs.existsSync(path.join(dir, '.mcp.json')), false, 'a .mcp.json the installer created is removed');
  });

  test('repair reports a deleted file whose source changed as unrestorable', () => {
    const { dir, state } = localInstall();
    const bad = { ...state.files[0], sha256: '0'.repeat(64) };
    fs.writeFileSync(path.join(dir, '.emberdoor', 'install-state.json'), JSON.stringify({ ...state, files: [bad] }));
    fs.rmSync(path.join(dir, ...bad.path.split('/')));
    const r = runCli(dir, ['repair', '--apply']);
    assert.equal(r.status, 1);
    assert.deepEqual(linesFor(r.stdout, 'unrestorable'), [bad.path]);
  });

  test('--apply and --dry-run together are rejected', () => {
    const { dir } = localInstall();
    assert.equal(runCli(dir, ['uninstall', '--apply', '--dry-run']).status, 1);
  });
});
