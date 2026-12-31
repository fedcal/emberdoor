/** M97 slice 0 (ADR-0005): the table of levels, the resolver's rules and the one-screen view. */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { makeRoot, overrideFor } from './shell-corpus.mjs';
import { BUILT_IN_GATES } from '../lib/gates-report.mjs';
import { loadLevels, levelsProblems, levelOf, derivedLevels, decisionFor, LEVELS_FILE, LEVEL_ORDER, CATEGORY_IDS } from '../lib/security-levels.mjs';
import { MAX_LINES, MAX_WIDTH } from '../lib/security-view.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const CLI = path.join(HERE, '..', 'bin', 'emberdoor.mjs');
const PROFILES = path.join(HERE, '..', 'profiles');
const TABLE = JSON.parse(fs.readFileSync(LEVELS_FILE, 'utf8'));
const roots = [];
after(() => { for (const r of roots) fs.rmSync(r, { recursive: true, force: true }); });

const project = (opts) => { const r = makeRoot(opts); roots.push(r); return r; };
const security = (root, ...args) => spawnSync(process.execPath, [CLI, 'security', ...args], { cwd: root, encoding: 'utf8', env: { ...process.env, EMBERDOOR_PROJECT_DIR: root } });
test('a table that cannot be read denies where the project set a level, and changes nothing where it set none', async () => {
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-levels-'));
  try {
    fs.cpSync(fileURLToPath(new URL('../lib', import.meta.url)), path.join(copy, 'lib'), { recursive: true });
    fs.mkdirSync(path.join(copy, 'data'));
    fs.writeFileSync(path.join(copy, 'data', 'security-levels.json'), '{ "levels": [');
    const { levelFor } = await import(pathToFileURL(path.join(copy, 'lib', 'security-levels.mjs')));
    const set = levelFor({ cfg: { enforcement: 'gate', securityLevels: { git: 'relaxed' } } }, 'git-push-force');
    assert.equal(set.decision, 'deny');
    assert.equal(set.override, false);
    assert.equal(levelFor({ cfg: { enforcement: 'gate' } }, 'git-push-force'), null);
  } finally { fs.rmSync(copy, { recursive: true, force: true }); }
});

const broken = (change) => { const t = structuredClone(TABLE); change(t); return levelsProblems(t, BUILT_IN_GATES).join('\n'); };

describe('the table', () => {
  test('is usable, and places every registered gate exactly once', () => {
    assert.deepEqual(levelsProblems(TABLE, BUILT_IN_GATES), []);
    assert.equal(loadLevels(BUILT_IN_GATES).error, undefined);
  });

  test('is refused when a cell has no label, no decision or no limit', () => {
    const cell = (t) => t.categories[3].rows[0].levels.strict;
    assert.match(broken((t) => { delete cell(t).label; }), /at "strict": no label/);
    assert.match(broken((t) => { cell(t).decision = 'maybe'; }), /no decision/);
    assert.match(broken((t) => { cell(t).limit = ''; }), /does not say what it misses/);
    assert.match(broken((t) => { delete t.categories[0].rows[0].levels.locked; }), /no cell at "locked"/);
  });

  test('is refused when it names a gate no hook has, forgets one, places one twice, or hides a step', () => {
    assert.match(broken((t) => { t.categories[0].rows[0].gates.push('invented'); }), /"invented" is not a registered gate/);
    assert.match(broken((t) => { t.categories[0].rows[0].gates.pop(); }), /"chmod-777" has no place/);
    assert.match(broken((t) => { t.floors[0].gates.push('db-drop'); }), /"db-drop" is in shell and floors/);
    assert.match(broken((t) => { t.categories[3].rows[1].levels.relaxed = { decision: 'off', label: 'advisory', limit: 'x' }; }), /off directly below "ask"/);
  });

  test('the four names are ordered, and an unknown one is the strictest', () => {
    assert.deepEqual(TABLE.levels, ['relaxed', 'standard', 'strict', 'locked']);
    assert.equal(levelOf('strcit'), 'locked');
    assert.equal(levelOf(undefined), 'locked');
  });

  test('no level reaches a floor, and a credential write is denied at every level', () => {
    const levelled = new Set(TABLE.categories.flatMap((c) => c.rows.flatMap((r) => r.gates)));
    for (const g of TABLE.floors.flatMap((f) => f.gates)) assert.ok(!levelled.has(g), g);
    const secrets = TABLE.categories.find((c) => c.id === 'secrets').rows[0];
    for (const l of LEVEL_ORDER) assert.equal(secrets.levels[l].decision, 'deny');
  });
});

describe('the levels in effect', () => {
  test('follow enforcement: gate is standard everywhere, warn relaxes shell, git and network only', () => {
    assert.deepEqual(Object.values(derivedLevels(TABLE, 'gate')), CATEGORY_IDS.map(() => 'standard'));
    const warn = derivedLevels(TABLE, 'warn');
    assert.deepEqual(CATEGORY_IDS.filter((c) => warn[c] === 'relaxed'), ['shell', 'git', 'network']);
    assert.equal(derivedLevels(TABLE, 'off'), null);
  });

  test('every shipped profile lands on the level the record names for it', () => {
    const expected = { 'startup-mvp': 'warn' };
    const files = fs.readdirSync(PROFILES).filter((f) => f.endsWith('.json') && f !== 'scales.json');
    assert.ok(files.length >= 5);
    for (const f of files) {
      const { emberdoorConfig: config } = JSON.parse(fs.readFileSync(path.join(PROFILES, f), 'utf8'));
      assert.equal(config.enforcement, expected[path.basename(f, '.json')] ?? 'gate', f);
    }
  });

  test('a gate with its own key, or a class with no row, has no level', () => {
    const cfg = { enforcement: 'gate' };
    assert.equal(decisionFor(TABLE, cfg, { gate: 'verify-before-claiming' }), null);
    assert.equal(decisionFor(TABLE, cfg, { gate: 'connector', class: 'local' }), null);
  });
});

describe('emberdoor security', () => {
  test('one screen: at most 24 lines of 100 characters, six labelled rows, whatever is set', () => {
    const states = [{}, { config: { enforcement: 'warn' } }, { config: { enforcement: 'off' } }, { config: { secretScan: false, readBeforeWrite: false, connectors: { gate: false } } },
      { config: { securityLevels: { git: 'strict' } }, overrides: ['rm-recursive-force', 'git-push-force', 'protected-path'].map((g) => overrideFor(g)) }];
    for (const opts of states) {
      const r = security(project(opts));
      const lines = r.stdout.trimEnd().split('\n');
      assert.ok(lines.length <= MAX_LINES, `${lines.length} lines`);
      assert.ok(Math.max(...lines.map((l) => l.length)) <= MAX_WIDTH, lines.find((l) => l.length > MAX_WIDTH));
      const rows = lines.filter((l) => new RegExp(`^(${CATEGORY_IDS.join('|')}) `).test(l));
      assert.equal(rows.length, 6);
      for (const l of rows) assert.match(l, / (enforced|partial|advisory|-) +\S/, l);
    }
  });

  test('says what is off, and which key did it', () => {
    assert.match(security(project({ config: { secretScan: false } })).stdout, /secrets .*writing a credential: off[\s\S]*FLOOR OFF: credential writes pass, because secretScan is false/);
    assert.match(security(project({ config: { enforcement: 'off' } })).stdout, /gates OFF[\s\S]*FLOOR OFF: credential writes pass/);
    assert.match(security(project({ init: false })).stdout, /gates OFF: this project has no \.emberdoor/);
  });

  test('a level set for one category is shown for that one; a mistake reads as locked, is named and exits 1', () => {
    const r = security(project({ config: { securityLevels: { git: 'strict' } } }));
    assert.equal(r.status, 0, r.stdout);
    assert.match(r.stdout, /git +strict/);
    assert.match(r.stdout, /shell +standard/);
    const wrong = security(project({ config: { securityLevels: { git: 'strcit' } } }));
    assert.equal(wrong.status, 1);
    assert.match(wrong.stdout, /git +locked/);
    assert.match(wrong.stdout, /securityLevels has 1 mistake/);
  });

  test('--table labels every cell, and says when a level changes nothing', () => {
    const r = security(project(), '--table');
    assert.equal(r.status, 0);
    const rows = r.stdout.split('\n').filter((l) => /^(shell|git|network|fileWrites|secrets|connectors): /.test(l));
    assert.equal(rows.length, TABLE.categories.flatMap((c) => c.rows).length);
    for (const l of rows) assert.equal(l.match(/\b(deny|ask|record|off)\*? (enforced|partial|advisory)\b/g)?.length, 4, l);
    assert.doesNotMatch(r.stdout, /No gate here tells it from/);
  });

  test('--explain says what each level misses, and no figure is invented', () => {
    const r = security(project(), '--explain', 'network');
    assert.match(r.stdout.replace(/\s+/g, ' '), /not an egress firewall/);
    assert.match(r.stdout, /not measured/);
    assert.match(security(project()).stdout, /fired +not measured/);
    assert.equal(security(project(), '--explain', 'nothing').status, 1);
  });

  test('--json carries the same state', () => {
    const r = JSON.parse(security(project({ config: { enforcement: 'warn' } }), '--json').stdout);
    assert.equal(r.categories.find((c) => c.id === 'shell').level, 'relaxed');
    assert.equal(r.origin, 'team');
  });
});
