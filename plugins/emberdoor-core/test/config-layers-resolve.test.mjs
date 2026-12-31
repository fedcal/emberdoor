/**
 * The layer resolver, as a pure function (ROADMAP M95; ADR-0006 K2 to K4 with the maintainer's
 * decisions of 2026-12-08): defaults < global < team < local, a team lock bounds a personal value,
 * the managed layer is above everything. No file is read here.
 */
import './fixtures/own-home.mjs';
import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { resolveLayers, parseLocks, LAYER_ORIGINS } from '../lib/config-layers.mjs';
import { KERNEL_KEYS, pluginKeyEntries } from '../lib/config-keys.mjs';

const DEFAULTS = Object.freeze({
  enforcement: 'gate', lateralStrike: 'off', secretScan: true, readBeforeWrite: true, verifyOnStop: true,
  protectedPaths: ['a/**', 'b.lock'], indexTokenBudget: 4000, handoffSummaryTokenBudget: 300,
  memoryRetrieval: { maxFacts: 8, minScore: 1, promptMinScore: 3 }, tokenBudgets: {}, lateral: { enabled: false }, runtime: { unsupported: 'warn' },
});
const leavesOf = (obj, prefix = '') => Object.entries(obj).flatMap(([k, v]) => (v && typeof v === 'object' && !Array.isArray(v) && Object.keys(v).length
  ? leavesOf(v, `${prefix}${k}.`) : [`${prefix}${k}`]));

/** Resolve with a team file `teamFile` over the defaults, as the loader does. */
function resolve({ teamFile = {}, locks = {}, global = null, local = null, managed = null, registry = KERNEL_KEYS }) {
  const team = { ...DEFAULTS, ...teamFile };
  const set = new Set(leavesOf(teamFile));
  const parsed = parseLocks(locks, registry);
  const out = resolveLayers({ registry, team, teamSets: (k) => set.has(k) || [...set].some((s) => s.startsWith(`${k}.`)), locks: parsed.locks, global, local, managed, ctx: { scaleOrder: ['solo', 'sme', 'enterprise'] } });
  const row = (key) => out.keys.find((r) => r.key === key);
  return { ...out, row, lockIssues: parsed.issues };
}

describe('layer resolver: precedence', () => {
  test('with no personal layer the configuration is the team position, the same object', () => {
    const team = { ...DEFAULTS, enforcement: 'warn' };
    const out = resolveLayers({ registry: KERNEL_KEYS, team, teamSets: (k) => k === 'enforcement' });
    assert.equal(out.config, team, 'nothing was copied or changed');
    assert.equal(out.keys.find((r) => r.key === 'enforcement').origin, 'team');
    assert.equal(out.keys.find((r) => r.key === 'secretScan').origin, 'default');
    assert.equal(out.keys.length, KERNEL_KEYS.length, 'one row per registry key');
    assert.ok(out.keys.every((r) => LAYER_ORIGINS.includes(r.origin) && !r.loosened && !r.refused.length && !r.shadowed.length));
  });

  for (const entry of KERNEL_KEYS) {
    const samples = { enforcement: ['warn', 'off', 'gate'], lateralStrike: ['warn', 'block', 'off'], 'runtime.unsupported': ['block', 'warn', 'block'], scale: ['solo', 'sme', 'enterprise'] };
    const [g, t, l] = samples[entry.key] ?? (entry.order === 'true' ? [false, true, false]
      : entry.order === 'more-entries' || entry.order === 'fewer-entries' ? [['g'], ['t'], ['l']]
        : entry.key === 'tokenBudgets' ? [{ g: { tokens: 1 } }, { t: { tokens: 2 } }, { l: { tokens: 3 } }] : [11, 22, 33]);
    const nest = (key, value) => key.split('.').reverse().reduce((acc, part) => ({ [part]: acc }), value);
    const get = (obj, key) => key.split('.').reduce((acc, part) => acc?.[part], obj);

    test(`${entry.key}: local, then team, then global, then the default`, () => {
      const all = resolve({ teamFile: nest(entry.key, t), global: nest(entry.key, g), local: nest(entry.key, l) });
      if (entry.teamOnly) {
        assert.deepEqual([get(all.config, entry.key), all.row(entry.key).origin], [t, 'team'], 'a personal value never replaces what the team file says proves a claim');
        const personal = resolve({ global: nest(entry.key, g), local: nest(entry.key, l) });
        assert.deepEqual([get(personal.config, entry.key), personal.row(entry.key).origin], [get(DEFAULTS, entry.key), 'default']);
        return;
      }
      assert.deepEqual([get(all.config, entry.key), all.row(entry.key).origin], [l, 'local']);
      const noLocal = resolve({ teamFile: nest(entry.key, t), global: nest(entry.key, g) });
      assert.deepEqual([get(noLocal.config, entry.key), noLocal.row(entry.key).origin], [t, 'team']);
      assert.deepEqual(noLocal.row(entry.key).shadowed, [{ layer: 'global', value: g }], 'a global value the team also sets is shadowed, not refused');
      const onlyGlobal = resolve({ global: nest(entry.key, g) });
      assert.deepEqual([get(onlyGlobal.config, entry.key), onlyGlobal.row(entry.key).origin], [g, 'global']);
      const none = resolve({});
      assert.deepEqual([get(none.config, entry.key), none.row(entry.key).origin], [get(DEFAULTS, entry.key), 'default']);
    });
  }

  test('the input objects are never changed', () => {
    const team = Object.freeze({ ...DEFAULTS, memoryRetrieval: Object.freeze({ ...DEFAULTS.memoryRetrieval }) });
    const local = Object.freeze({ memoryRetrieval: Object.freeze({ maxFacts: 20 }), enforcement: 'off' });
    const out = resolveLayers({ registry: KERNEL_KEYS, team, teamSets: () => false, local });
    assert.equal(out.config.memoryRetrieval.maxFacts, 20);
    assert.equal(out.config.memoryRetrieval.minScore, 1, 'a sibling leaf keeps the team value');
    assert.equal(team.memoryRetrieval.maxFacts, 8);
  });
});

describe('layer resolver: an unlocked key is free (maintainer decision 2026-12-08)', () => {
  test('a local enforcement off takes effect over a team gate, and is reported as loosened', () => {
    const out = resolve({ teamFile: { enforcement: 'gate' }, local: { enforcement: 'off' } });
    assert.equal(out.config.enforcement, 'off');
    assert.deepEqual([out.row('enforcement').origin, out.row('enforcement').loosened, out.row('enforcement').lock], ['local', true, 'free']);
  });

  test('a global enforcement off takes effect only when no team file sets the key', () => {
    assert.equal(resolve({ global: { enforcement: 'off' } }).config.enforcement, 'off');
    assert.equal(resolve({ global: { enforcement: 'off' } }).row('enforcement').loosened, true, 'loosened against the default');
    assert.equal(resolve({ teamFile: { enforcement: 'gate' }, global: { enforcement: 'off' } }).config.enforcement, 'gate');
  });

  test('a gate key the team does not mention is free; a stricter personal value is not "loosened"', () => {
    const out = resolve({ teamFile: { enforcement: 'warn' }, local: { secretScan: false, enforcement: 'gate', protectedPaths: ['a/**'] } });
    assert.equal(out.config.secretScan, false);
    assert.equal(out.row('secretScan').loosened, true);
    assert.equal(out.row('enforcement').loosened, false);
    assert.deepEqual(out.config.protectedPaths, ['a/**'], 'an unlocked list is replaced by the nearest layer');
    assert.equal(out.row('protectedPaths').loosened, true, 'it dropped a team entry');
  });

  test('a preference from a personal layer is never "loosened"', () => {
    assert.equal(resolve({ local: { indexTokenBudget: 9000 } }).row('indexTokenBudget').loosened, false);
  });
});

describe('layer resolver: team locks beat the personal layers', () => {
  test('locked enforcement: a local off is refused with the lock named, and the team value stays', () => {
    const out = resolve({ teamFile: { enforcement: 'gate' }, locks: { enforcement: 'locked' }, local: { enforcement: 'off' } });
    assert.equal(out.config.enforcement, 'gate');
    const row = out.row('enforcement');
    assert.deepEqual([row.origin, row.lock, row.loosened], ['team', 'locked', false]);
    assert.deepEqual(row.refused, [{ layer: 'local', value: 'off', reason: 'locked by the team file' }]);
  });

  test('a locked key with no team value is held at the default', () => {
    const out = resolve({ locks: { secretScan: 'locked' }, global: { secretScan: false } });
    assert.equal(out.config.secretScan, true);
    assert.equal(out.row('secretScan').refused[0].layer, 'global');
  });

  test('min: a personal layer goes down to the minimum and no further', () => {
    const lock = { enforcement: { min: 'warn' } };
    assert.equal(resolve({ teamFile: { enforcement: 'gate' }, locks: lock, local: { enforcement: 'warn' } }).config.enforcement, 'warn');
    const off = resolve({ teamFile: { enforcement: 'gate' }, locks: lock, local: { enforcement: 'off' } });
    assert.equal(off.config.enforcement, 'warn', 'held at the floor');
    assert.match(off.row('enforcement').refused[0].reason, /minimum of "warn"/);
    assert.equal(off.row('enforcement').lock, 'min');
  });

  test('a stricter personal value is always accepted under a lock', () => {
    const out = resolve({ teamFile: { enforcement: 'warn' }, locks: { enforcement: 'locked', handoffSummaryTokenBudget: 'locked' }, local: { enforcement: 'gate', handoffSummaryTokenBudget: 100 } });
    assert.equal(out.config.enforcement, 'gate');
    assert.equal(out.config.handoffSummaryTokenBudget, 100);
    assert.deepEqual(out.row('enforcement').refused, []);
  });

  test('a locked restricting list only grows; a locked exempting list and a locked preference stay the team\'s', () => {
    const out = resolve({
      teamFile: { protectedPaths: ['t/**'], indexTokenBudget: 4000, connectors: { toolClasses: { read: ['^r'] } } },
      locks: { protectedPaths: 'locked', indexTokenBudget: 'locked', 'connectors.toolClasses.read': 'locked' },
      local: { protectedPaths: ['mine/**'], indexTokenBudget: 9000, connectors: { toolClasses: { read: ['^r', '^everything'] } } },
    });
    assert.deepEqual(out.config.protectedPaths, ['t/**', 'mine/**']);
    assert.equal(out.row('protectedPaths').refused.length, 1, 'the local list left the team entry out');
    assert.equal(out.config.indexTokenBudget, 4000);
    assert.deepEqual(out.config.connectors.toolClasses.read, ['^r']);
    assert.equal(out.row('connectors.toolClasses.read').refused[0].reason, 'locked by the team file');
  });

  test('several locks on one key: the strictest floor binds', () => {
    const team = { ...DEFAULTS, enforcement: 'gate' };
    const out = resolveLayers({ registry: KERNEL_KEYS, team, teamSets: () => true, locks: [{ key: 'enforcement', type: 'min', value: 'warn' }, { key: 'enforcement', type: 'locked' }], local: { enforcement: 'warn' } });
    assert.equal(out.config.enforcement, 'gate');
  });

  const LEVEL_KEYS = KERNEL_KEYS.map((e) => e.key).filter((k) => k.startsWith('securityLevels.'));
  test('a lock is never misread open: an unknown value and a min on an unordered key read as locked', () => {
    const parsed = parseLocks({ enforcement: 'open', secretScan: { min: false }, lateralStrike: { min: 'loud' }, nonsense: 'locked', indexTokenBudget: { min: 1 }, _comment: 'x' }, KERNEL_KEYS);
    assert.deepEqual(parsed.locks.map((l) => [l.key, l.type]), [['enforcement', 'locked'], ...LEVEL_KEYS.map((k) => [k, 'locked']), ['secretScan', 'locked'], ['lateralStrike', 'locked'], ['indexTokenBudget', 'locked']]);
    assert.equal(parsed.issues.length, 5);
    assert.match(parsed.issues.find((i) => i.includes('nonsense')), /it locks nothing$/, 'a name that matches no setting is said to lock nothing');
    for (const wrong of ['all', ['enforcement'], true, null]) {
      const all = parseLocks(wrong, KERNEL_KEYS);
      assert.deepEqual(all.locks.map((l) => l.key), KERNEL_KEYS.filter((e) => e.kind === 'gate').map((e) => e.key), 'locks of the wrong type hold every gate key');
      assert.equal(all.issues.length, 1);
    }
    assert.deepEqual(parseLocks(undefined, KERNEL_KEYS), { locks: [], issues: [] });
  });

  test('a lock covers the keys below its name, is found in any case, and holds the lists that exempt from its gate (finding F8)', () => {
    const keys = (raw) => parseLocks(raw, KERNEL_KEYS).locks.map((l) => l.key).sort();
    assert.deepEqual(keys({ connectors: 'locked' }), KERNEL_KEYS.map((e) => e.key).filter((k) => k.startsWith('connectors.')).sort());
    assert.deepEqual(keys({ Enforcement: 'locked' }), ['enforcement', ...LEVEL_KEYS].sort(), 'a level can loosen what `enforcement` says, so its lock holds the levels too (M97)');
    assert.equal(parseLocks({ Enforcement: 'locked' }, KERNEL_KEYS).issues.length, 1);
    assert.deepEqual(keys({ 'connectors.gate': 'locked' }), ['connectors.gate', 'connectors.toolClasses.local', 'connectors.toolClasses.read']);
    const out = resolve({ teamFile: {}, locks: { 'connectors.gate': 'locked' }, local: { connectors: { toolClasses: { read: ['.*'] } } } });
    assert.deepEqual(out.row('connectors.toolClasses.read').refused.length, 1);
    assert.equal((out.config.connectors?.toolClasses?.read ?? []).includes('.*'), false);
  });
});

describe('layer resolver: the managed layer is above everything', () => {
  test('a managed value wins over a local value, a team value and a team lock', () => {
    const out = resolve({ teamFile: { enforcement: 'warn', secretScan: false }, locks: { secretScan: 'locked' }, local: { enforcement: 'off' }, managed: { enforcement: 'gate', secretScan: true } });
    assert.equal(out.config.enforcement, 'gate');
    assert.equal(out.config.secretScan, true);
    const row = out.row('enforcement');
    assert.deepEqual([row.origin, row.lock, row.loosened], ['managed', 'managed', false]);
    assert.deepEqual(row.refused, [{ layer: 'local', value: 'off', reason: 'set by the managed file' }]);
    assert.deepEqual(out.row('secretScan').shadowed, [{ layer: 'team', value: false }]);
  });

  test('a managed value can also loosen: nobody overrides it', () => {
    assert.equal(resolve({ teamFile: { enforcement: 'gate' }, locks: { enforcement: 'locked' }, managed: { enforcement: 'off' } }).config.enforcement, 'off');
  });

  test('a key the managed file does not set is resolved as without it', () => {
    assert.equal(resolve({ local: { secretScan: false }, managed: { enforcement: 'gate' } }).config.secretScan, false);
  });
});

describe('layer resolver: keys outside the kernel registry', () => {
  test('a declared plugin key is read from the team file only: a personal or a managed value is reported as refused', () => {
    const registry = [...KERNEL_KEYS, ...pluginKeyEntries([{ namespace: 'business', keys: { actionLedger: { types: ['boolean'] } } }])];
    const out = resolve({ registry, local: { business: { actionLedger: false } }, managed: { business: { actionLedger: false } } });
    assert.equal(out.config.business?.actionLedger, undefined);
    assert.deepEqual(out.row('business.actionLedger').refused.map((r) => r.layer), ['local', 'managed']);
    assert.equal(resolve({ registry, teamFile: { business: { actionLedger: false } } }).row('business.actionLedger').origin, 'team');
  });

  test('an undeclared personal key is carried by precedence and marked unknown', () => {
    const out = resolve({ teamFile: { growth: { claimGuard: true } }, local: { growth: { claimGuard: false }, typo: 1, _comment: 'ignored', locks: { enforcement: 'locked' } } });
    assert.equal(out.config.growth.claimGuard, false);
    assert.equal(out.row('growth.claimGuard').unknown, true);
    assert.equal(out.config.typo, 1);
    assert.equal(out.row('_comment'), undefined);
    assert.equal(out.row('locks'), undefined, 'locks in a personal layer are not a setting: the loader reports them');
    assert.equal(out.config.locks, undefined);
  });
});
