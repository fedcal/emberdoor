/**
 * Scale profiles (ROADMAP M16, section 4.9) and the scale-profile model policy (M68, section 4.12).
 *
 * The matrix is data (`profiles/scales.json`); these tests pin the data's shape, the pure resolvers
 * in `lib/scales.mjs`, and the CLI surfaces that read it: `emberdoor profile <ctx> --scale <id>`,
 * the `doctor` lines and the `models audit` scales check.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from './bounded-spawn.mjs';
import { fileURLToPath } from 'node:url';

import {
  SCALES_FILENAME, isContextProfileFile, loadScales, validateScales, resolveScale,
  checkDisposition, tier2Requirements, evaluateTier2Action, modelOverrides, describeDimensions,
} from '../lib/scales.mjs';
import { loadRegistry, loadClasses, ADVERSARIAL_CLASS } from '../lib/models.mjs';
import { readConfig } from '../lib/emberdoor.mjs';
import { SUPPORTED_AI_AGENT } from './runtime-fixture.mjs';

// A temporary HOME, never the real one and never the project: the CLI refuses to apply a
// profile to the home directory (re-review of 03a6e37, F1d).
const FAKE_HOME = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-home-')));

// These tests model a person in a terminal. Run from inside Claude Code, CLAUDECODE is set and
// `emberdoor profile` withholds loosening changes (lib/profile-guard.mjs); a test that needs that
// sets CLAUDECODE itself through extraEnv.
const withoutClaudeCode = (env) => { const out = { ...env }; delete out.CLAUDECODE; return out; };

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO = path.resolve(HERE, '..', '..', '..');
const CLI = path.join(REPO, 'plugins', 'emberdoor-core', 'bin', 'emberdoor.mjs');
const PROFILES_DIR = path.join(REPO, 'plugins', 'emberdoor-core', 'profiles');
const SCALES_FILE = path.join(PROFILES_DIR, SCALES_FILENAME);
const FIXTURES = path.join(HERE, 'fixtures', 'scales');
const CONTEXT_PROFILES = fs.readdirSync(PROFILES_DIR).filter(isContextProfileFile).map((f) => f.replace(/\.json$/, '')).sort();
const SCALE_IDS = ['solo', 'sme', 'enterprise'];
const DIMENSIONS = ['domainChecks', 'tier2Actions', 'packs', 'accounting', 'hr', 'vendorRegister', 'security', 'mergedRoles'];
const TODAY = '2026-11-30';

const tempDirs = [];
after(() => { for (const d of tempDirs) fs.rmSync(d, { recursive: true, force: true }); });

function tmp(prefix = 'emberdoor-scales-') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), prefix));
  tempDirs.push(dir);
  return dir;
}
function makeProject() {
  const dir = tmp();
  execFileSync('git', ['init', '-q'], { cwd: dir });
  return dir;
}
function runCli(cwd, args, extraEnv = {}) {
  try {
    const env = { ...withoutClaudeCode(process.env), AI_AGENT: SUPPORTED_AI_AGENT, EMBERDOOR_PROJECT_DIR: cwd, HOME: FAKE_HOME, USERPROFILE: FAKE_HOME, ...extraEnv };
    delete env.CLAUDE_PROJECT_DIR;
    const stdout = execFileSync('node', [CLI, ...args], { cwd, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] });
    return { status: 0, stdout, stderr: '' };
  } catch (err) {
    return { status: typeof err.status === 'number' ? err.status : 1, stdout: err.stdout ?? '', stderr: err.stderr ?? '' };
  }
}
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const shipped = () => {
  const r = loadScales(SCALES_FILE);
  assert.equal(r.error, undefined, r.error);
  return r.scales;
};

/** A profiles directory holding one context profile plus a scales.json built from the shipped one. */
function profilesFixture(mutate = (s) => s) {
  const dir = tmp('emberdoor-scales-profiles-');
  fs.copyFileSync(path.join(PROFILES_DIR, 'startup-mvp.json'), path.join(dir, 'startup-mvp.json'));
  const scales = mutate(structuredClone(readJson(SCALES_FILE)));
  fs.writeFileSync(path.join(dir, SCALES_FILENAME), JSON.stringify(scales, null, 2));
  return dir;
}

/* -------------------------------------------------------------- the data */

describe('profiles/scales.json (the section 4.9 matrix as data)', () => {
  test('is a dated data file with three ordered scales and a default', () => {
    const s = shipped();
    assert.equal(s.schema, 'scales.v1');
    assert.match(s.checkedOn, /^\d{4}-\d{2}-\d{2}$/);
    assert.match(s.expires, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(s.expires > TODAY, 'the matrix must not ship expired');
    assert.ok(typeof s.source === 'string' && s.source.length > 0);
    assert.deepEqual(s.order, SCALE_IDS);
    assert.ok(SCALE_IDS.includes(s.default));
  });

  test('carries all eight dimensions, each with a value for every scale and a named consumer', () => {
    const s = shipped();
    assert.deepEqual(Object.keys(s.dimensions).sort(), [...DIMENSIONS].sort());
    for (const [name, dim] of Object.entries(s.dimensions)) {
      assert.ok(dim.label && dim.readBy, `${name} needs a label and a readBy`);
      assert.ok(['enforced', 'resolved'].includes(dim.status), `${name}.status`);
      for (const id of SCALE_IDS) {
        assert.ok(dim.values[id] && typeof dim.values[id].summary === 'string', `${name}.${id}.summary`);
      }
    }
  });

  test('ships no model override: lowering a class needs an eval first (M68)', () => {
    const s = shipped();
    for (const id of SCALE_IDS) assert.deepEqual(s.scales[id].models, {}, `${id}.models`);
  });

  test('is not a context profile: the profile listing and loaders skip it', () => {
    assert.equal(isContextProfileFile(SCALES_FILENAME), false);
    assert.equal(isContextProfileFile('startup-mvp.json'), true);
    assert.equal(CONTEXT_PROFILES.length, 5);
    assert.deepEqual(CONTEXT_PROFILES, ['angular-spring-enterprise', 'full', 'oss-library', 'pa-italia', 'startup-mvp']);
  });

  test('validateScales rejects a dimension with no status, a missing scale value and an unknown default', () => {
    const base = readJson(SCALES_FILE);
    const noStatus = structuredClone(base); delete noStatus.dimensions.hr.status;
    assert.match(validateScales(noStatus).join('\n'), /hr\.status/);
    const noVal = structuredClone(base); delete noVal.dimensions.packs.values.sme;
    assert.match(validateScales(noVal).join('\n'), /packs.*sme/);
    const badDefault = structuredClone(base); badDefault.default = 'galactic';
    assert.match(validateScales(badDefault).join('\n'), /default/);
    assert.deepEqual(validateScales(base), []);
  });

  test('loadScales reports a missing or unparseable file as an error, never as defaults', () => {
    const dir = tmp();
    assert.match(loadScales(path.join(dir, 'nope.json')).error, /missing/);
    fs.writeFileSync(path.join(dir, 'bad.json'), '{ nope');
    assert.match(loadScales(path.join(dir, 'bad.json')).error, /not valid JSON/);
  });
});

/* ---------------------------------------------------------- resolution */

describe('resolveScale', () => {
  test('an unset scale resolves to the default and says so', () => {
    const r = resolveScale(shipped(), undefined);
    assert.equal(r.id, shipped().default);
    assert.equal(r.source, 'default');
    assert.equal(r.issue, null);
  });
  test('a known scale resolves to itself', () => {
    const r = resolveScale(shipped(), 'sme');
    assert.equal(r.id, 'sme');
    assert.equal(r.source, 'config');
  });
  test('an unknown scale fails closed to the strictest scale, with an issue', () => {
    const r = resolveScale(shipped(), 'enterprize');
    assert.equal(r.id, 'enterprise');
    assert.equal(r.source, 'fail-closed');
    assert.match(r.issue, /enterprize/);
  });
  test('describeDimensions drives all eight dimensions from the scale key', () => {
    for (const id of SCALE_IDS) {
      const rows = describeDimensions(shipped(), id);
      assert.equal(rows.length, 8);
      for (const row of rows) assert.ok(row.summary.length > 0);
    }
    const solo = describeDimensions(shipped(), 'solo').map((r) => r.summary).join('|');
    const ent = describeDimensions(shipped(), 'enterprise').map((r) => r.summary).join('|');
    assert.notEqual(solo, ent);
  });
});

/* ---------------------------------------------------- domain-check disposition */

describe('checkDisposition (domain checks: warn vs gate)', () => {
  const s = () => shipped();
  test('solo warns on every domain', () => {
    for (const d of ['accounting', 'invoice', 'security', 'marketing', 'hr']) assert.equal(checkDisposition(s(), 'solo', d), 'warn');
  });
  test('sme gates accounting, invoice and security, and warns on marketing', () => {
    for (const d of ['accounting', 'invoice', 'security']) assert.equal(checkDisposition(s(), 'sme', d), 'gate');
    assert.equal(checkDisposition(s(), 'sme', 'marketing'), 'warn');
  });
  test('enterprise gates everywhere', () => {
    for (const d of ['accounting', 'marketing', 'hr', 'anything']) assert.equal(checkDisposition(s(), 'enterprise', d), 'gate');
  });
  test('only enforcement "off" turns a gate off, and visibly; "warn" never softens it (fact-0009)', () => {
    assert.equal(checkDisposition(s(), 'enterprise', 'accounting', { enforcement: 'off' }), 'off');
    assert.equal(checkDisposition(s(), 'enterprise', 'accounting', { enforcement: 'warn' }), 'gate');
  });
  test('an unknown scale gates (fail closed)', () => {
    assert.equal(checkDisposition(s(), 'bogus', 'marketing'), 'gate');
  });
});

/* -------------------------------------------------------- Tier 2 actions */

describe('Tier 2 actions (two-person rule placeholder for M17)', () => {
  const fixture = () => readJson(path.join(FIXTURES, 'tier2-action.json'));

  test('the fixture is a Tier 2 action prepared and approved by the same person', () => {
    const a = fixture();
    assert.equal(a.tier, 2);
    assert.equal(a.preparer, a.approver);
  });

  test('scale: enterprise makes the fixture demand a distinct approver', () => {
    const r = evaluateTier2Action(shipped(), 'enterprise', fixture());
    assert.equal(r.satisfied, false);
    assert.ok(r.missing.includes('distinct-approver'), JSON.stringify(r));
    assert.equal(tier2Requirements(shipped(), 'enterprise').distinctApprover, true);
  });

  test('scale: solo does not demand a distinct approver, only per-action confirmation', () => {
    const r = evaluateTier2Action(shipped(), 'solo', fixture());
    assert.ok(!r.missing.includes('distinct-approver'), JSON.stringify(r));
    assert.equal(r.satisfied, true);
    assert.equal(tier2Requirements(shipped(), 'solo').confirm, true);
    assert.equal(tier2Requirements(shipped(), 'solo').distinctApprover, false);
  });

  test('enterprise is satisfied by a distinct approver and a ledger row', () => {
    const r = evaluateTier2Action(shipped(), 'enterprise', { ...fixture(), approver: 'bob' });
    assert.equal(r.satisfied, true, JSON.stringify(r));
  });

  test('enterprise also demands an approver when none is named, and compares names case-insensitively', () => {
    assert.ok(evaluateTier2Action(shipped(), 'enterprise', { ...fixture(), approver: undefined }).missing.includes('distinct-approver'));
    assert.ok(evaluateTier2Action(shipped(), 'enterprise', { ...fixture(), approver: ' ALICE ' }).missing.includes('distinct-approver'));
  });

  test('sme demands a ledger row; solo records one but does not require it', () => {
    const noRow = { ...fixture(), ledgerRow: false };
    assert.ok(evaluateTier2Action(shipped(), 'sme', noRow).missing.includes('ledger-row'));
    assert.ok(!evaluateTier2Action(shipped(), 'sme', noRow).missing.includes('distinct-approver'));
    assert.ok(!evaluateTier2Action(shipped(), 'solo', noRow).missing.includes('ledger-row'));
  });

  test('every scale demands confirmation', () => {
    for (const id of SCALE_IDS) {
      assert.ok(evaluateTier2Action(shipped(), id, { ...fixture(), confirmed: false }).missing.includes('confirmation'), id);
    }
  });

  test('an unknown scale demands a distinct approver (fail closed)', () => {
    assert.ok(evaluateTier2Action(shipped(), 'nope', fixture()).missing.includes('distinct-approver'));
  });
});

/* ---------------------------------------------------- model overrides (M68) */

describe('modelOverrides (scale-profile model policy)', () => {
  const reg = () => loadRegistry(undefined, TODAY).registry;
  const cls = () => loadClasses().classes;
  const withModels = (scale, models) => {
    const s = structuredClone(shipped());
    s.scales[scale].models = models;
    return s;
  };

  test('the shipped matrix has no override and no violation', () => {
    for (const id of SCALE_IDS) {
      const r = modelOverrides(shipped(), id, { registry: reg(), classes: cls() });
      assert.deepEqual(r.overrides, []);
      assert.deepEqual(r.violations, []);
    }
  });

  test('a valid override is reported with the class default it replaces and the scale that set it', () => {
    const s = withModels('solo', { architecture: { model: 'sonnet', effort: 'high', why: 'fixture: cost under solo' } });
    const r = modelOverrides(s, 'solo', { registry: reg(), classes: cls() });
    assert.deepEqual(r.violations, []);
    assert.equal(r.overrides.length, 1);
    assert.deepEqual(r.overrides[0], {
      scale: 'solo', class: 'architecture', from: 'opus/high', to: 'sonnet/high', why: 'fixture: cost under solo',
    });
  });

  test('any entry for the adversarial-verification class is a violation, even an identical one', () => {
    const row = cls().classes[ADVERSARIAL_CLASS];
    for (const entry of [{ model: 'sonnet', effort: 'xhigh', why: 'x' }, { model: row.model, effort: 'high', why: 'x' }, { model: row.model, effort: row.effort, why: 'x' }]) {
      const r = modelOverrides(withModels('solo', { [ADVERSARIAL_CLASS]: entry }), 'solo', { registry: reg(), classes: cls() });
      assert.equal(r.violations.length, 1, JSON.stringify(entry));
      assert.equal(r.violations[0].rule, 'adversarial-override');
      assert.deepEqual(r.overrides, [], 'a rejected override is never reported as in effect');
    }
  });

  test('an unknown class, an unknown model, inherit, a bad effort or a missing why is a violation', () => {
    const cases = {
      'class-unknown': { '*': { model: 'sonnet', effort: 'medium', why: 'x' } },
      'model-unknown': { implementation: { model: 'gpt-9', effort: 'medium', why: 'x' } },
      'model-inherit': { implementation: { model: 'inherit', effort: 'medium', why: 'x' } },
      'effort-invalid': { implementation: { model: 'sonnet', effort: 'turbo', why: 'x' } },
      'why-missing': { implementation: { model: 'sonnet', effort: 'low' } },
    };
    for (const [rule, models] of Object.entries(cases)) {
      const r = modelOverrides(withModels('sme', models), 'sme', { registry: reg(), classes: cls() });
      assert.ok(r.violations.some((v) => v.rule === rule), `${rule}: ${JSON.stringify(r.violations)}`);
    }
  });
});

/* --------------------------------------------------- emberdoor profile --scale */

describe('emberdoor profile <context> --scale <scale>', () => {
  for (const ctx of CONTEXT_PROFILES) {
    for (const scale of SCALE_IDS) {
      test(`${ctx} x ${scale} writes a valid config.json with scale "${scale}"`, () => {
        const dir = makeProject();
        const r = runCli(dir, ['profile', ctx, '--scale', scale]);
        assert.equal(r.status, 0, r.stdout + r.stderr);
        const cfgFile = path.join(dir, '.emberdoor', 'config.json');
        const cfg = readJson(cfgFile);
        assert.equal(cfg.scale, scale);
        const prof = readJson(path.join(PROFILES_DIR, `${ctx}.json`));
        // F1d: enforcement is never lowered automatically, so a fresh project stays at gate unless
        // the profile asks for gate itself; a scale never rewrites it either way.
        if (prof.emberdoorConfig?.enforcement) assert.equal(cfg.enforcement, 'gate', 'a scale never rewrites enforcement');
        assert.deepEqual(readConfig(dir).issues, [], 'every key in the written config.json must type-check');
        assert.match(r.stdout, new RegExp(`scale: +${scale}`));
        const settings = readJson(path.join(dir, '.claude', 'settings.json'));
        for (const p of shipped().scales[scale].plugins) assert.equal(settings.enabledPlugins[`${p}@emberdoor`], true, `${scale} enables ${p}`);
      });
    }
  }

  test('without --scale an existing scale is kept, and none is invented', () => {
    const dir = makeProject();
    assert.equal(runCli(dir, ['profile', 'oss-library']).status, 0);
    assert.equal(readJson(path.join(dir, '.emberdoor', 'config.json')).scale, undefined);
    assert.equal(runCli(dir, ['profile', 'oss-library', '--scale', 'enterprise']).status, 0);
    assert.equal(runCli(dir, ['profile', 'startup-mvp']).status, 0);
    assert.equal(readJson(path.join(dir, '.emberdoor', 'config.json')).scale, 'enterprise');
  });

  test('an unknown scale exits 1, lists the scales and writes nothing', () => {
    const dir = makeProject();
    const r = runCli(dir, ['profile', 'startup-mvp', '--scale', 'galactic']);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /solo, sme, enterprise/);
    assert.equal(fs.existsSync(path.join(dir, '.claude', 'settings.json')), false);
    assert.equal(fs.existsSync(path.join(dir, '.emberdoor', 'config.json')), false);
  });

  test('--scale with no value, or an unknown option, exits 1 and writes nothing', () => {
    const dir = makeProject();
    assert.equal(runCli(dir, ['profile', 'startup-mvp', '--scale']).status, 1);
    assert.equal(runCli(dir, ['profile', 'startup-mvp', '--sclae', 'solo']).status, 1);
    assert.equal(fs.existsSync(path.join(dir, '.claude', 'settings.json')), false);
  });

  test('--scale=<id> is accepted', () => {
    const dir = makeProject();
    assert.equal(runCli(dir, ['profile', 'startup-mvp', '--scale=sme']).status, 0);
    assert.equal(readJson(path.join(dir, '.emberdoor', 'config.json')).scale, 'sme');
  });

  test('the listing names the five context profiles and not scales.json; "scales" is not applicable', () => {
    const dir = makeProject();
    const list = runCli(dir, ['profile']);
    assert.equal(list.status, 0);
    assert.doesNotMatch(list.stdout, /^\s+scales\b/m);
    assert.match(list.stdout, /--scale solo\|sme\|enterprise/);
    const r = runCli(dir, ['profile', 'scales']);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /not a context profile/);
  });

  test('a scale with no scales.json beside the profiles exits 1 and writes nothing', () => {
    const dir = makeProject();
    const profiles = tmp('emberdoor-scales-noscales-');
    fs.copyFileSync(path.join(PROFILES_DIR, 'startup-mvp.json'), path.join(profiles, 'startup-mvp.json'));
    const r = runCli(dir, ['profile', 'startup-mvp', '--scale', 'solo'], { EMBERDOOR_PROFILES_DIR: profiles });
    assert.equal(r.status, 1);
    assert.match(r.stderr, /scales\.json/);
    assert.equal(fs.existsSync(path.join(dir, '.claude', 'settings.json')), false);
  });

  test('config.json rejects a scale that is not a lowercase id', () => {
    const dir = makeProject();
    fs.mkdirSync(path.join(dir, '.emberdoor'));
    fs.writeFileSync(path.join(dir, '.emberdoor', 'config.json'), JSON.stringify({ scale: 3 }));
    assert.match(readConfig(dir).issues.join('\n'), /"scale"/);
    assert.equal(readConfig(dir).config.scale, undefined);
  });
});

/* ------------------------------------------------------------------ doctor */

describe('emberdoor doctor: the active scale and model overrides', () => {
  const applied = (scale, extraEnv = {}) => {
    const dir = makeProject();
    assert.equal(runCli(dir, ['init']).status, 0);
    if (scale) assert.equal(runCli(dir, ['profile', 'startup-mvp', '--scale', scale], extraEnv).status, 0);
    return dir;
  };

  // doctor reports the matrix the gates use: in an initialised project that is the one shipped
  // with the installation, never EMBERDOOR_PROFILES_DIR (lib/profiles-dir.mjs, issue #161). A
  // different matrix therefore means a different installation: a copy of the plugin with its own
  // bundled profiles/.
  const doctorOfInstallation = (profiles, dir) => {
    const plugin = path.join(tmp('emberdoor-scales-install-'), 'emberdoor-core');
    fs.cpSync(path.join(REPO, 'plugins', 'emberdoor-core'), plugin, { recursive: true, filter: (src) => path.basename(src) !== 'test' });
    fs.cpSync(profiles, path.join(plugin, 'profiles'), { recursive: true });
    const env = { ...withoutClaudeCode(process.env), EMBERDOOR_PROJECT_DIR: dir, HOME: FAKE_HOME, USERPROFILE: FAKE_HOME };
    delete env.CLAUDE_PROJECT_DIR;
    delete env.EMBERDOOR_PROFILES_DIR;
    const r = spawnSync('node', [path.join(plugin, 'bin', 'emberdoor.mjs'), 'doctor'], { cwd: dir, env, encoding: 'utf8' });
    return { status: r.status, stdout: r.stdout, stderr: r.stderr };
  };

  test('EMBERDOOR_PROFILES_DIR does not change what doctor reports in an initialised project', () => {
    const profiles = profilesFixture((s) => { s.scales.solo.models = { architecture: { model: 'sonnet', effort: 'high', why: 'fixture: cost under solo' } }; return s; });
    const r = runCli(applied('solo'), ['doctor'], { EMBERDOOR_PROFILES_DIR: profiles });
    assert.doesNotMatch(r.stdout, /model override.*architecture/);
    assert.match(r.stdout, /scale: solo \(set in config\.json\)/);
  });

  test('with no scale set, doctor says so as a note and still shows the adversarial class', () => {
    const dir = applied(null);
    const r = runCli(dir, ['doctor']);
    assert.match(r.stdout, / note  scale: not set/);
    assert.match(r.stdout, /adversarial-verification: opus\/xhigh/);
    assert.doesNotMatch(r.stdout, /FAIL.*scale/);
  });

  test('prints the active scale and the dimensions it drives', () => {
    const dir = applied('enterprise');
    const r = runCli(dir, ['doctor']);
    assert.match(r.stdout, /ok {3}scale: enterprise \(set in config\.json\); 8 of 8 dimensions resolved/);
    assert.match(r.stdout, /distinct approver.*enforced by hooks\/connector-gate\.mjs.*\(M17\)/);
  });

  test('under scale: solo with a fixture override, prints the override and the profile that set it, and the adversarial class at opus/xhigh', () => {
    const profiles = profilesFixture((s) => { s.scales.solo.models = { architecture: { model: 'sonnet', effort: 'high', why: 'fixture: cost under solo' } }; return s; });
    const r = doctorOfInstallation(profiles, applied('solo'));
    assert.match(r.stdout, /model override.*architecture: opus\/high -> sonnet\/high.*scale profile "solo"/);
    assert.match(r.stdout, /adversarial-verification: opus\/xhigh/);
    assert.match(r.stdout, /declarative/);
  });

  test('an override that touches the adversarial class FAILs and is not shown as in effect', () => {
    const profiles = profilesFixture((s) => { s.scales.solo.models = { 'adversarial-verification': { model: 'sonnet', effort: 'medium', why: 'x' } }; return s; });
    const r = doctorOfInstallation(profiles, applied('solo'));
    assert.equal(r.status, 1);
    assert.match(r.stdout, /FAIL.*adversarial-verification/);
    assert.match(r.stdout, /adversarial-verification: opus\/xhigh/);
  });

  test('an unknown scale in config.json FAILs and names the fail-closed scale', () => {
    const dir = applied(null);
    const cfgFile = path.join(dir, '.emberdoor', 'config.json');
    fs.writeFileSync(cfgFile, JSON.stringify({ ...readJson(cfgFile), scale: 'enterprize' }, null, 2));
    const r = runCli(dir, ['doctor']);
    assert.equal(r.status, 1);
    assert.match(r.stdout, /FAIL.*enterprize.*enterprise/);
  });

  test('a mandatory ledger with business.actionLedger false is a FAIL, not a silent winner', () => {
    const dir = applied('sme');
    const cfgFile = path.join(dir, '.emberdoor', 'config.json');
    fs.writeFileSync(cfgFile, JSON.stringify({ ...readJson(cfgFile), business: { actionLedger: false } }, null, 2));
    const r = runCli(dir, ['doctor']);
    assert.equal(r.status, 1);
    assert.match(r.stdout, /FAIL.*ledger.*actionLedger/);
  });

  test('a mandatory ledger with emberdoor-business enabled passes the ledger line', () => {
    const dir = applied('sme');
    const r = runCli(dir, ['doctor']);
    assert.match(r.stdout, /ok {3}scale sme requires an action-ledger row/);
  });
});

/* ------------------------------------------------- models audit: scales check */

describe('emberdoor models audit: the scales.json check', () => {
  test('the shipped scales.json passes, and the unmodified tree exits 0', () => {
    const dir = makeProject();
    const r = runCli(REPO, ['models', 'audit', '--today', TODAY], { EMBERDOOR_PROJECT_DIR: REPO });
    assert.equal(r.status, 0, r.stdout + r.stderr);
    assert.match(r.stdout, /scales\.json: 3 scale\(s\), 0 model override\(s\)/);
    void dir;
  });

  test('an override that changes the adversarial class exits 1', () => {
    const file = path.join(FIXTURES, 'scales-adversarial-override.json');
    const r = runCli(REPO, ['models', 'audit', '--today', TODAY, '--scales', file], { EMBERDOOR_PROJECT_DIR: REPO });
    assert.equal(r.status, 1, r.stdout);
    assert.match(r.stdout, /FAIL scales\.json:solo: .*adversarial-verification/);
  });

  test('an unparseable scales file is could-not-measure (exit 2)', () => {
    const dir = tmp();
    const file = path.join(dir, 'scales.json');
    fs.writeFileSync(file, '{ nope');
    const r = runCli(REPO, ['models', 'audit', '--today', TODAY, '--scales', file], { EMBERDOOR_PROJECT_DIR: REPO });
    assert.equal(r.status, 2, r.stdout);
  });
});
