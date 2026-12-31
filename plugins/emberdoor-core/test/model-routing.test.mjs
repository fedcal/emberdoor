/**
 * Tests for the routing-policy half of M68: `models audit --json` as check-result.v1,
 * `models audit --diff <base>` with model-change-evals.json, the session-start override line, and
 * the blind `independentClass` in agent-classes.json. Every CLI test runs against a temporary
 * agents directory (a throwaway git repository for --diff), never against this working copy.
 */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync, execFileSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';
import { loadSchema, validate } from '../lib/emberdoor.mjs';
import { checkResultProblems } from '../lib/checks.mjs';
import { overrideLine, toCheckResult, diffModels, loadEvals } from '../lib/model-routing.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGIN = path.join(HERE, '..');
const CLI = path.join(PLUGIN, 'bin', 'emberdoor.mjs');
const SCHEMA_DIR = path.join(PLUGIN, 'schemas');
const classesFile = JSON.parse(fs.readFileSync(path.join(PLUGIN, 'data', 'agent-classes.json'), 'utf8'));
const evalsData = JSON.parse(fs.readFileSync(path.join(PLUGIN, 'data', 'model-change-evals.json'), 'utf8'));
const TODAY = '2026-11-30';

const temps = [];
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-routing-')); temps.push(d); return d; };
after(() => { for (const d of temps) fs.rmSync(d, { recursive: true, force: true }); });

const src = (name, model, effort) => `---\nname: ${name}\ndescription: test agent\nmodel: ${model}\neffort: ${effort}\n---\nBody.\n`;
const git = (cwd, ...a) => execFileSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...a], { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });

/** A git repo with one commit `base` holding the given agents; returns helpers to change them. */
function repo(agents, classes) {
  const dir = tmp();
  const agentsDir = path.join(dir, 'agents');
  fs.mkdirSync(agentsDir);
  for (const [n, [m, e]] of Object.entries(agents)) fs.writeFileSync(path.join(agentsDir, `${n}.md`), src(n, m, e));
  const classesPath = path.join(dir, 'classes.json');
  fs.writeFileSync(classesPath, JSON.stringify({ classes: classesFile.classes, agents: classes }));
  git(dir, 'init', '-q', '-b', 'main');
  git(dir, 'add', '.');
  git(dir, 'commit', '-q', '-m', 'base');
  return {
    dir, agentsDir, classesPath,
    set(n, m, e) { fs.writeFileSync(path.join(agentsDir, `${n}.md`), src(n, m, e)); },
  };
}
function diff(fx, { evals, extra = [], base = 'HEAD' } = {}) {
  const evalsPath = path.join(fx.dir, 'evals.json');
  fs.writeFileSync(evalsPath, JSON.stringify(evals || { ...evalsData, runs: [] }));
  const r = spawnSync(process.execPath, [CLI, 'models', 'audit', '--diff', base, '--agents', fx.agentsDir, '--classes', fx.classesPath, '--evals', evalsPath, ...extra], {
    encoding: 'utf8', env: { ...process.env, EMBERDOOR_PROJECT_DIR: fx.dir }, stdio: ['ignore', 'pipe', 'pipe'],
  });
  return { code: r.status, out: r.stdout + r.stderr };
}
const CLASSES = { arch: 'architecture', impl: 'implementation', verify: 'adversarial-verification' };
const AGENTS = { arch: ['opus', 'high'], impl: ['sonnet', 'medium'], verify: ['opus', 'xhigh'] };

describe('model-change-evals.json (data only)', () => {
  test('names the gated classes, runs nothing and carries no price', () => {
    assert.deepEqual(evalsData.gatedClasses, ['adversarial-verification', 'architecture']);
    assert.ok(Array.isArray(evalsData.runs));
    assert.equal(evalsData.runs.length, 0, 'no eval has been run, so none is recorded');
    assert.doesNotMatch(JSON.stringify(evalsData), /"(price|cost)[A-Za-z]*"/i);
    for (const c of evalsData.gatedClasses) assert.ok(classesFile.classes[c], `gated class ${c} exists in agent-classes.json`);
  });
  test('loadEvals reports a missing or malformed file instead of throwing', () => {
    assert.match(loadEvals(path.join(tmp(), 'none.json')).error, /missing or unreadable/);
    const bad = path.join(tmp(), 'bad.json'); fs.writeFileSync(bad, '{"gatedClasses":[]}');
    assert.match(loadEvals(bad).error, /no "gatedClasses" array or no "runs" array/);
  });
});

describe('models audit --diff <base>', () => {
  test('an opus agent changed to sonnet with no recorded eval exits 1', () => {
    const fx = repo(AGENTS, CLASSES);
    fx.set('arch', 'sonnet', 'medium');
    const r = diff(fx);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /FAIL arch: opus\/high -> sonnet\/medium \(class architecture\) has no recorded eval run/);
  });
  test('the same change exits 0 once model-change-evals.json names a run id and a dataset version', () => {
    const fx = repo(AGENTS, CLASSES);
    fx.set('arch', 'sonnet', 'medium');
    const evals = { ...evalsData, runs: [{ agent: 'arch', from: 'opus/high', to: 'sonnet/medium', runId: 'run-fixture-1', datasetVersion: 'ds-fixture-1', recordedOn: TODAY }] };
    const r = diff(fx, { evals });
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /eval run run-fixture-1 on dataset ds-fixture-1/);
  });
  test('a run without a dataset version, or for another change, does not count', () => {
    const fx = repo(AGENTS, CLASSES);
    fx.set('verify', 'opus', 'high');
    const partial = { ...evalsData, runs: [{ agent: 'verify', from: 'opus/xhigh', to: 'opus/high', runId: 'r1' }] };
    assert.equal(diff(fx, { evals: partial }).code, 1);
    const other = { ...evalsData, runs: [{ agent: 'verify', from: 'opus/xhigh', to: 'opus/medium', runId: 'r1', datasetVersion: 'd' }] };
    assert.equal(diff(fx, { evals: other }).code, 1);
  });
  test('a change in an ungated class is a note, and an unchanged tree exits 0', () => {
    const fx = repo(AGENTS, CLASSES);
    assert.equal(diff(fx).code, 0);
    fx.set('impl', 'opus', 'medium');
    const r = diff(fx);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /note impl: sonnet\/medium -> opus\/medium \(class implementation, not gated\)/);
  });
  test('a changed agent with no class is could-not-measure (exit 2)', () => {
    const fx = repo(AGENTS, { arch: 'architecture', impl: 'implementation' });
    fx.set('verify', 'sonnet', 'low');
    const r = diff(fx);
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, /CNM {2}verify/);
  });
  test('an unknown base ref, or a missing evals file, is could-not-measure', () => {
    const fx = repo(AGENTS, CLASSES);
    assert.equal(diff(fx, { base: 'no-such-ref' }).code, 2);
    const r = spawnSync(process.execPath, [CLI, 'models', 'audit', '--diff', 'HEAD', '--agents', fx.agentsDir, '--classes', fx.classesPath, '--evals', path.join(fx.dir, 'absent.json')], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    assert.equal(r.status, 2);
  });
  test('a new agent has nothing to compare and is only noted', () => {
    const fx = repo(AGENTS, { ...CLASSES, fresh: 'architecture' });
    fs.writeFileSync(path.join(fx.agentsDir, 'fresh.md'), src('fresh', 'opus', 'high'));
    const r = diff(fx);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /note fresh: did not exist at HEAD/);
  });
  test('diffModels returns the change list', () => {
    const fx = repo(AGENTS, CLASSES);
    fx.set('arch', 'sonnet', 'medium');
    const agents = ['arch', 'impl', 'verify'].map((n) => ({ name: n, file: path.join(fx.agentsDir, `${n}.md`), model: n === 'arch' ? 'sonnet' : AGENTS[n][0], effort: n === 'arch' ? 'medium' : AGENTS[n][1] }));
    const r = diffModels({ agents, classes: { agents: CLASSES }, evals: { gatedClasses: ['architecture'], runs: [] }, base: 'HEAD' });
    assert.deepEqual(r.changes, [{ agent: 'arch', class: 'architecture', from: 'opus/high', to: 'sonnet/medium' }]);
    assert.equal(r.exitCode, 1);
  });
});

describe('--json is a check-result.v1', () => {
  const schema = loadSchema('check-result.v1', SCHEMA_DIR);
  const asResult = (text) => JSON.parse(text);
  function conforms(r) {
    assert.deepEqual(validate(schema.schema, r, { schemaDir: schema.dir }), []);
    assert.deepEqual(checkResultProblems(r), []);
  }
  test('a clean --diff is pass', () => {
    const fx = repo(AGENTS, CLASSES);
    const r = asResult(diff(fx, { extra: ['--json'] }).out);
    conforms(r);
    assert.equal(r.status, 'pass');
    assert.equal(r.checkId, 'models-audit-diff');
  });
  test('a refused change is fail with the finding in the evidence', () => {
    const fx = repo(AGENTS, CLASSES);
    fx.set('arch', 'sonnet', 'medium');
    const d = diff(fx, { extra: ['--json'] });
    const r = asResult(d.out);
    assert.equal(d.code, 1);
    conforms(r);
    assert.equal(r.status, 'fail');
    assert.ok(r.evidence.some((e) => /diff-eval-missing/.test(e.ref)));
  });
  test('an unreadable input is could-not-measure with reason exit-2, never pass', () => {
    const fx = repo(AGENTS, CLASSES);
    const d = diff(fx, { extra: ['--json'], base: 'no-such-ref' });
    const r = asResult(d.out);
    assert.equal(d.code, 2);
    conforms(r);
    assert.equal(r.status, 'could-not-measure');
    assert.equal(r.reason, 'exit-2');
  });
  test('the plain audit on this repository emits pass as check-result.v1', () => {
    const r = spawnSync(process.execPath, [CLI, 'models', 'audit', '--json'], { encoding: 'utf8', env: { ...process.env, EMBERDOOR_PROJECT_DIR: path.join(HERE, '..', '..', '..') }, stdio: ['ignore', 'pipe', 'pipe'] });
    assert.equal(r.status, 0, r.stderr);
    const j = asResult(r.stdout);
    conforms(j);
    assert.equal(j.checkId, 'models-audit');
    assert.ok(j.evidence.some((e) => /independentClass/.test(e.excerpt || '')), 'the blind second opinion is reported');
  });
  test('toCheckResult clips long text to the schema limits', () => {
    const now = new Date();
    const r = toCheckResult({ checkId: 'x', argv: ['models'], exitCode: 1, summary: 'a'.repeat(900), findings: { FAIL: [{ agent: 'a', rule: 'r', message: 'm'.repeat(900) }] }, startedAt: now, finishedAt: now });
    conforms(r);
  });
});

describe('session-start override line', () => {
  const scaleOverride = { scale: 'solo', class: 'implementation', from: 'sonnet/medium', to: 'haiku/low', why: 'x' };
  test('no override means no line', () => {
    assert.equal(overrideLine({}), null);
  });
  test('a scale override is one line naming the class, values and the profile that set it', () => {
    const line = overrideLine({ scaleOverrides: [scaleOverride] });
    assert.ok(!line.includes('\n'));
    assert.match(line, /implementation sonnet\/medium -> haiku\/low \(scale solo, declarative\)/);
    assert.match(line, /adversarial-verification class is never overridden/);
  });
  test('CLAUDE_CODE_SUBAGENT_MODEL alone is not an override; with _FORCE it is, from env or settings', () => {
    assert.equal(overrideLine({ env: { CLAUDE_CODE_SUBAGENT_MODEL: 'haiku' } }), null);
    assert.match(overrideLine({ env: { CLAUDE_CODE_SUBAGENT_MODEL: 'haiku', CLAUDE_CODE_SUBAGENT_MODEL_FORCE: '1' } }), /forced to "haiku"/);
    const viaSettings = overrideLine({ settings: [{ data: { env: { CLAUDE_CODE_SUBAGENT_MODEL: 'sonnet', CLAUDE_CODE_SUBAGENT_MODEL_FORCE: '1' } } }] });
    assert.match(viaSettings, /forced to "sonnet"/);
  });
  test('the session-start hook prints the line when a forced override is configured, and not otherwise', () => {
    const root = tmp();
    fs.mkdirSync(path.join(root, '.emberdoor', 'memory'), { recursive: true });
    fs.mkdirSync(path.join(root, '.claude'));
    const hook = path.join(PLUGIN, 'hooks', 'session-start.mjs');
    const run = () => JSON.parse(execFileSync(process.execPath, [hook], {
      input: JSON.stringify({ cwd: root, start_reason: 'startup' }), encoding: 'utf8',
      env: { ...process.env, EMBERDOOR_PROJECT_DIR: root, CLAUDE_PROJECT_DIR: root, CLAUDE_CODE_SUBAGENT_MODEL: '', CLAUDE_CODE_SUBAGENT_MODEL_FORCE: '' },
    }));
    const ctx = (o) => o.hookSpecificOutput.additionalContext;
    assert.doesNotMatch(ctx(run()), /Model override in effect/);
    fs.writeFileSync(path.join(root, '.claude', 'settings.json'), JSON.stringify({ env: { CLAUDE_CODE_SUBAGENT_MODEL: 'haiku', CLAUDE_CODE_SUBAGENT_MODEL_FORCE: '1' } }));
    const text = ctx(run());
    assert.match(text, /Model override in effect: every subagent forced to "haiku"/);
    assert.equal(text.split('\n').filter((l) => l.includes('Model override in effect')).length, 1);
  });
});

describe('agent-classes.json independentClass', () => {
  const names = Object.keys(classesFile.agents);
  test('every agent carries an independentClass that is a defined class', () => {
    assert.equal(names.length, 121);
    for (const n of names) {
      const e = classesFile.agents[n];
      assert.ok(classesFile.classes[e.independentClass], `${n}: independentClass ${e.independentClass}`);
    }
  });
  test('it is not a copy of the declarations: it differs from class for the measured 18 agents', () => {
    const differ = names.filter((n) => classesFile.agents[n].class !== classesFile.agents[n].independentClass);
    assert.equal(differ.length, 18);
    assert.ok(differ.includes('appsec-reviewer'));
  });
  test('the file states what the second opinion is and is not', () => {
    assert.match(classesFile._independentClass, /BEFORE the declarations/);
    assert.match(classesFile._independentClass, /NEVER seeded from the current model declarations/);
    assert.match(classesFile._independentClass, /not ground truth/);
  });
  test('the audit does not change its verdict because of it', () => {
    const r = spawnSync(process.execPath, [CLI, 'models', 'audit'], { encoding: 'utf8', env: { ...process.env, EMBERDOOR_PROJECT_DIR: path.join(HERE, '..', '..', '..') }, stdio: ['ignore', 'pipe', 'pipe'] });
    assert.equal(r.status, 0, r.stdout);
    assert.match(r.stdout, /independentClass \(blind second opinion, not a gate\): 18 of 121/);
  });
});

describe('models audit where the plugins are installed from the marketplace (#356)', () => {
  const VERSION = JSON.parse(fs.readFileSync(path.join(PLUGIN, '.claude-plugin', 'plugin.json'), 'utf8')).version;
  /** The cache layout, `<marketplace>/<plugin>/<version>/`, with this core and agents of two other plugins. */
  const cache = tmp();
  const put = (plugin, version, agents) => {
    const root = path.join(cache, plugin, version);
    fs.mkdirSync(path.join(root, '.claude-plugin'), { recursive: true });
    fs.mkdirSync(path.join(root, 'agents'));
    fs.writeFileSync(path.join(root, '.claude-plugin', 'plugin.json'), JSON.stringify({ name: plugin, version }));
    for (const [n, [m, e]] of Object.entries(agents)) fs.writeFileSync(path.join(root, 'agents', `${n}.md`), src(n, m, e));
  };
  const core = path.join(cache, 'emberdoor-core', VERSION);
  fs.cpSync(PLUGIN, core, { recursive: true, filter: (f) => path.basename(f) !== 'test' });
  put('emberdoor-dev', VERSION, { arch: AGENTS.arch });
  put('emberdoor-dev', '99.0.0', { newer: ['sonnet', 'low'] });
  put('emberdoor-ops', VERSION, { verify: ['sonnet', 'low'] });
  /** The audit in a project with these plugins enabled and, perhaps, an agent of its own. */
  function audit(enabled, { own = {}, args = [] } = {}) {
    const root = tmp();
    fs.mkdirSync(path.join(root, '.claude', 'agents'), { recursive: true });
    fs.writeFileSync(path.join(root, '.claude', 'settings.json'), JSON.stringify({ enabledPlugins: Object.fromEntries(Object.entries(enabled).map(([n, on]) => [`${n}@emberdoor`, on])) }));
    for (const [n, [m, e]] of Object.entries(own)) fs.writeFileSync(path.join(root, '.claude', 'agents', `${n}.md`), src(n, m, e));
    const classes = path.join(root, 'classes.json');
    fs.writeFileSync(classes, JSON.stringify({ classes: classesFile.classes, agents: { ...CLASSES, mine: 'implementation' } }));
    const env = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDE|EMBERDOOR)_/.test(k)));
    const r = spawnSync(process.execPath, [path.join(core, 'bin', 'emberdoor.mjs'), 'models', 'audit', '--today', TODAY, '--classes', classes, ...args], {
      cwd: root, encoding: 'utf8', env: { ...env, HOME: root, USERPROFILE: root, EMBERDOOR_PROJECT_DIR: root }, stdio: ['ignore', 'pipe', 'pipe'],
    });
    return { code: r.status, out: r.stdout + r.stderr };
  }
  test('the agents of the enabled plugins are audited, in the release of the running one', () => {
    const r = audit({ 'emberdoor-dev': true, 'emberdoor-ops': false });
    assert.match(r.out, /Model audit: 1 agent\(s\)/);
    assert.doesNotMatch(r.out, /could-not-measure|newer|verify/);
    assert.equal(r.code, 0, r.out);
  });
  test('an agent of an enabled plugin with the wrong model is a finding', () => {
    const r = audit({ 'emberdoor-dev': true, 'emberdoor-ops': true });
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /FAIL verify:/);
  });
  test('an enabled plugin that this release does not hold is could-not-measure, not a clean audit', () => {
    const r = audit({ 'emberdoor-dev': true, 'emberdoor-legal': true });
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, /CNM {2}emberdoor-legal: enabled, and not in the release/);
  });
  test('the agents of the project are audited beside them', () => {
    assert.match(audit({ 'emberdoor-dev': true }, { own: { mine: AGENTS.impl } }).out, /Model audit: 2 agent\(s\)/);
  });
  test('with none found, it says where it looked and exits 2', () => {
    const r = audit({ 'emberdoor-ops': false });
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, /could-not-measure: no agent files found \(looked in .*the enabled plugins/);
  });
  test('--diff compares with git, so it reads the agents of the project only', () => {
    const r = audit({ 'emberdoor-dev': true }, { args: ['--diff', 'HEAD'] });
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, /no agent files found \(looked in plugins\/\*\/agents and \.claude\/agents;/);
  });
});
