/**
 * What a plugin needs has to travel with it. Claude Code copies only the folder that
 * marketplace.json names as the plugin's source, to <cache>/<marketplace>/<plugin>/<version>/. These
 * tests install that way and use the copy alone: a checkout beside it hides what is missing (#382).
 */
import './fixtures/own-home.mjs';
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';
import { hookResult } from './hook-wire.mjs';
import { checkIntegrity } from '../lib/integrity.mjs';
import { PRODUCT_NAMES } from '../lib/names.mjs';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const put = (file, data) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, JSON.stringify(data)); };
const PROFILES = ['angular-spring-enterprise', 'full', 'oss-library', 'pa-italia', 'startup-mvp'];
let top; let home; let core;

/** Install one plugin from the marketplace file, as Claude Code does. */
function installed(name) {
  const marketplace = read(path.join(REPO, '.claude-plugin', 'marketplace.json'));
  const from = path.join(REPO, marketplace.plugins.find((p) => p.name === name).source);
  const { version } = read(path.join(from, '.claude-plugin', 'plugin.json'));
  const to = path.join(home, '.claude', 'plugins', 'cache', marketplace.name, name, version);
  fs.cpSync(from, to, { recursive: true });
  return to;
}
function project(config) {
  const dir = fs.mkdtempSync(path.join(top, 'project-'));
  execFileSync('git', ['init', '-q'], { cwd: dir });
  if (config) put(path.join(dir, '.emberdoor', 'config.json'), config);
  return dir;
}
function run(dir, script, args = [], input = '') {
  const drop = new RegExp(`^(${[...PRODUCT_NAMES, 'claude'].join('|').toUpperCase()})`);
  const env = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !drop.test(k))), HOME: home, USERPROFILE: home };
  const r = spawnSync(process.execPath, [path.join(core, ...script), ...args], { cwd: dir, env, input, encoding: 'utf8' });
  return { ...r, all: r.stdout + r.stderr };
}
const cli = (dir, ...args) => run(dir, ['bin', 'emberdoor.mjs'], args);

before(() => {
  top = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'installed-')));
  home = path.join(top, 'home');
  core = installed('emberdoor-core');
});
after(() => fs.rmSync(top, { recursive: true, force: true }));

describe('emberdoor-core used from the plugin cache', () => {
  test('lists every profile, in a new project and in an initialised one', () => {
    for (const dir of [project(), project({ enforcement: 'gate' })]) {
      const r = cli(dir, 'profile');
      assert.equal(r.status, 0, r.all);
      for (const id of PROFILES) assert.match(r.stdout, new RegExp(`^  ${id} `, 'm'));
    }
  });
  test('applies a profile with a scale', () => {
    const dir = project();
    const r = cli(dir, 'profile', 'oss-library', '--scale', 'sme');
    assert.equal(r.status, 0, r.all);
    const { enabledPlugins } = read(path.join(dir, '.claude', 'settings.json'));
    assert.ok(enabledPlugins['emberdoor-oss@emberdoor'] && enabledPlugins['emberdoor-business@emberdoor']);
    assert.equal(read(path.join(dir, '.emberdoor', 'config.json')).scale, 'sme');
  });
  test('an initialised project still takes no profile of its own', () => {
    const dir = project({ enforcement: 'gate' });
    put(path.join(dir, 'profiles', 'mine.json'), { id: 'mine', plugins: ['emberdoor-core'] });
    assert.doesNotMatch(cli(dir, 'profile').stdout, /mine/);
    assert.equal(cli(dir, 'profile', 'mine').status, 1);
  });
  const gate = (scale) => {
    const dir = project({ scale });
    const call = { hook_event_name: 'PreToolUse', tool_name: 'mcp__slack__chat_postMessage', session_id: 's', permission_mode: 'default', tool_input: {}, cwd: dir };
    return hookResult(run(dir, ['hooks', 'connector-gate.mjs'], [], JSON.stringify(call)), 'connector-gate').hookSpecificOutput;
  };
  const enterpriseNeedsApprover = () => {
    const out = gate('enterprise');
    assert.equal(out.permissionDecision, 'deny');
    assert.match(out.permissionDecisionReason, /approver distinct from the preparer/);
    assert.doesNotMatch(out.permissionDecisionReason, /could not be read/);
  };
  test('the connector gate and doctor read the scale matrix', () => {
    const solo = gate('solo');
    assert.equal(solo.permissionDecision, 'ask', solo.permissionDecisionReason);
    enterpriseNeedsApprover();
    assert.match(cli(project({ scale: 'solo' }), 'doctor').stdout, /scale: solo \(set in config\.json\)/);
  });
  test('doctor names a changed file that a gate decides on', () => {
    const dir = project({ enforcement: 'gate' });
    assert.match(cli(dir, 'doctor').stdout, /hook integrity: match/);
    for (const rel of ['profiles/scales.json', 'data/outward-tools.json']) {
      const file = path.join(core, ...rel.split('/'));
      const original = fs.readFileSync(file);
      fs.appendFileSync(file, ' ');
      const r = cli(dir, 'doctor');
      fs.writeFileSync(file, original);
      assert.equal(r.status, 1, rel);
      assert.match(r.stdout, new RegExp(`hook integrity: drift[^]*emberdoor-core/${rel.replace('.', '\\.')}`));
    }
  });
  test('a release whose manifest is older than the data list is not reported as changed; the repository check stays strict', (t) => {
    const file = path.join(core, 'hooks', 'integrity.json');
    const original = fs.readFileSync(file);
    t.after(() => fs.writeFileSync(file, original));
    const manifest = read(file);
    const { 'data/outward-tools.json': a, 'profiles/scales.json': b, ...files } = manifest.files;
    assert.ok(a && b, 'both are pinned in this release');
    put(file, { ...manifest, files });
    assert.match(cli(project({ enforcement: 'gate' }), 'doctor').stdout, /hook integrity: match/);
    assert.deepEqual(checkIntegrity(core).unmeasured.filter((k) => !k.startsWith('scripts/')), ['data/outward-tools.json', 'profiles/scales.json']);
    const strict = checkIntegrity(core, { repoRoot: REPO });
    assert.equal(strict.status, 'drift');
    assert.deepEqual(strict.problems.map((p) => p.file), ['data/outward-tools.json', 'profiles/scales.json']);
  });
  test('only the plugin\'s own folder counts', (t) => {
    const beside = path.resolve(core, '..', '..', 'profiles');
    t.after(() => fs.rmSync(beside, { recursive: true, force: true }));
    const matrix = read(path.join(core, 'profiles', 'scales.json'));
    const approval = matrix.dimensions.tier2Actions.values;
    put(path.join(beside, 'scales.json'), { ...matrix, dimensions: { ...matrix.dimensions, tier2Actions: { ...matrix.dimensions.tier2Actions, values: { ...approval, enterprise: approval.solo } } } });
    put(path.join(beside, 'beside.json'), { id: 'beside', plugins: ['emberdoor-core'] });
    enterpriseNeedsApprover();
    assert.doesNotMatch(cli(project(), 'profile').stdout, /beside/);
  });
});
