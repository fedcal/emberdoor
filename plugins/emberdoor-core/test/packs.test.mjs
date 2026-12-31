// The kernel pack loader (ROADMAP M12, §4.7). pack.v1 keeps loading unchanged; pack.v2 adds kind,
// layering, editions, normative force, owners, crosswalks, runnable checks, evidence scope, data,
// dated changes and a rate-table pointer. The fixture packs are fictitious by construction.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawnSync } from 'node:child_process';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  loadPacks, loadEnabledPacks, findPack, resolvePack, controlsOf, evaluatePredicate, applicability,
  allowedStatuses, boundStatus, checkSpecs, runControlChecks, mergeData, COMPLIANCE_STATUSES, UNVERIFIED,
} from '../lib/packs.mjs';
import { packProblems, packFormat, V1_FACTS, V1_THEMES } from '../lib/pack-rules.mjs';
import { packSources, pluginRoots, enabledPluginNames, defaultPluginsDir } from '../lib/plugins.mjs';
import { checkResultProblems } from '../lib/checks.mjs';
import { validate, loadSchema } from '../lib/emberdoor.mjs';
import { stackPack } from './stack-pack-helpers.mjs';
import { checkPacks } from '../../../scripts/lib/pack-gate.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const REPO_PLUGINS = path.resolve(HERE, '..', '..');
const LEGAL_PACKS = path.join(REPO_PLUGINS, 'emberdoor-legal', 'packs');
const FX = path.join(HERE, 'fixtures', 'packs');
const FX_PLUGINS = path.join(FX, 'plugins');
const FX_PROJECT = path.join(FX, 'project');
const SCHEMA_DIR = path.join(HERE, '..', 'schemas');

const temps = [];
after(() => { for (const d of temps) fs.rmSync(d, { recursive: true, force: true }); });
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'packs-')); temps.push(d); return d; };
const readJson = (f) => JSON.parse(fs.readFileSync(f, 'utf8'));
const fixture = (rel) => readJson(path.join(FX_PLUGINS, rel));
const fxLoaded = () => loadPacks({ sources: packSources({ pluginsDir: FX_PLUGINS }) });

/** A throwaway plugins dir: { '<plugin>/<file>.json': doc }. */
function pluginsDir(files) {
  const dir = tmp();
  for (const [rel, doc] of Object.entries(files)) {
    const [plugin, name] = rel.split('/');
    fs.mkdirSync(path.join(dir, plugin, 'packs'), { recursive: true });
    fs.writeFileSync(path.join(dir, plugin, 'packs', name), typeof doc === 'string' ? doc : JSON.stringify(doc));
  }
  return dir;
}
const errorsOf = (doc, file) => packProblems(doc, { file }).filter((p) => p.level === 'error').map((p) => p.message);

/** A shipped pack as pack.v1 would hold it: the format is frozen, and other people still have such files. */
const V1_CONTROL = ['controlId', 'theme', 'instrument', 'requirement', 'appliesWhen', 'evidenceHints', 'severity', 'unverifiedCitation'];
const pick = (o, keys) => Object.fromEntries(Object.entries(o).filter(([k]) => keys.includes(k)));
const asV1 = (doc) => ({
  pack: pick(doc.pack, ['id', 'name', 'scope', 'lastReviewed', 'sources', 'verificationRequired']),
  controls: doc.controls.filter((c) => V1_THEMES.includes(c.theme)).map((c) => pick(c, V1_CONTROL)),
});

describe('the five shipped legal packs load through the kernel loader', () => {
  const COUNTS = { 'global-baseline': 40, eu: 47, it: 16, 'north-america': 28, 'uk-apac-latam': 26 };
  const loaded = loadPacks({ sources: packSources({ pluginsDir: REPO_PLUGINS }) });

  test('identical control counts and control ids, read from disk', () => {
    const legal = loaded.packs.filter((p) => p.plugin === 'emberdoor-legal');
    assert.deepEqual(Object.fromEntries(legal.map((p) => [p.id, p.controls.length])), COUNTS);
    for (const p of legal) {
      const disk = readJson(path.join(LEGAL_PACKS, `${p.id}.json`));
      assert.deepEqual(p.controls.map((c) => c.controlId), disk.controls.map((c) => c.controlId));
      assert.equal(p.format, 'pack.v4');
      assert.equal(p.kind, 'jurisdiction');
    }
  });

  test('one pack of every published or experimental format loads, from pack.v3 on', () => {
    const formats = fs.readdirSync(SCHEMA_DIR).map((f) => /^(pack\.v\d+)\.schema\.json$/.exec(f)?.[1]).filter((f) => f && f !== 'pack.v2').sort();
    for (const needed of ['pack.v3', 'pack.v4', 'pack.v6']) assert.ok(formats.includes(needed), `${needed} has lost its schema`);
    const older = loadPacks({ sources: packSources({ pluginsDir: pluginsDir({ 'older/example.json': stackPack() }) }) });
    const read = [...loaded.packs, ...older.packs];
    for (const format of formats) {
      assert.equal(packFormat({ schema: format }), format, `${format} has a schema and no reader`);
      const one = read.find((p) => p.format === format);
      assert.ok(one, `no pack in ${format} was loaded: ${JSON.stringify([...loaded.problems, ...older.problems])}`);
    }
  });

  test('no shipped pack fails to load', () => {
    assert.deepEqual(loaded.problems.filter((p) => p.level !== 'warning'), []);
  });

  test('a control is carried unchanged apart from its origin', () => {
    const disk = readJson(path.join(LEGAL_PACKS, 'eu.json')).controls[0];
    const { origin, ...rest } = findPack(loaded, 'eu').pack.controls[0];
    assert.deepEqual(rest, disk);
    assert.equal(origin.plugin, 'emberdoor-legal');
  });

  test('a fact outside the §4 vocabulary is a warning in pack.v1 and evaluates as unknown, never false', () => {
    // On a fixture, not on a shipped pack: a shipped pack with such a fact is a defect (#162).
    const disk = asV1(readJson(path.join(LEGAL_PACKS, 'eu.json')));
    const ctl0 = { ...disk.controls[0], controlId: 'fx-outside-vocabulary', appliesWhen: { anyOf: ['product.hovercraft'] } };
    const fx = loadPacks({ sources: packSources({ pluginsDir: pluginsDir({ 'fx-v1/eu.json': { ...disk, controls: [ctl0] } }) }) });
    const warned = fx.problems.filter((p) => p.level === 'warning');
    assert.ok(warned.some((p) => /product\.hovercraft.*not in the fact vocabulary/.test(p.message)), JSON.stringify(fx.problems));
    const pack = resolvePack(fx, 'jurisdiction/eu');
    const r = applicability(pack, pack.controls[0], { 'product.hovercraft': false });
    assert.notEqual(r.status, 'not-applicable');
  });

  test('no shipped pack names a fact outside the vocabulary (#162)', () => {
    assert.deepEqual(loaded.problems.filter((p) => /fact vocabulary/.test(p.message)), []);
  });

  test('eu-en301549-conformance applies to a desktop application through the fact the profile derivation emits', () => {
    // skills/compliance-scan/references/profile-derivation.md derives `product.desktop-app`
    // (Electron, Tauri, a native desktop build target) beside web-ui and mobile-app.
    assert.ok(V1_FACTS.product.includes('desktop-app'));
    const derivation = fs.readFileSync(path.join(REPO_PLUGINS, 'emberdoor-legal', 'skills', 'compliance-scan', 'references', 'profile-derivation.md'), 'utf8');
    const product = derivation.slice(derivation.indexOf('### `product.*`'), derivation.indexOf('### `deployment.*`'));
    assert.match(product, /^\| `desktop-app` \|/m);
    const eu = resolvePack(loaded, 'jurisdiction/eu');
    const ctl = eu.controls.find((c) => c.controlId === 'eu-en301549-conformance');
    const base = { 'markets.eu': true, 'product.web-ui': false, 'product.mobile-app': false, 'org.sells-to-eu-public-sector': false };
    assert.equal(applicability(eu, ctl, { ...base, 'product.desktop-app': true }).status, 'in-scope');
    assert.equal(applicability(eu, ctl, { ...base, 'product.desktop-app': false }).status, 'not-applicable');
  });

  test('PACK-FORMAT.md §4 and the loader vocabulary are the same table', () => {
    const md = fs.readFileSync(path.join(LEGAL_PACKS, 'PACK-FORMAT.md'), 'utf8');
    const section = md.slice(md.indexOf('## 4.'), md.indexOf('## 5.'));
    const table = {};
    for (const [, ns, facts] of section.matchAll(/^\| `([a-z]+)\.` \| (.+) \|$/gm)) table[ns] = [...facts.matchAll(/`([^`]+)`/g)].map((m) => m[1]);
    assert.deepEqual(table, V1_FACTS);
  });
});

describe('discovery over every enabled plugin', () => {
  test('a disabled plugin contributes no packs; null enablement means every plugin', () => {
    assert.equal(loadEnabledPacks({ pluginsDir: REPO_PLUGINS, enabled: new Set(['emberdoor-core']) }).packs.length, 0);
    assert.equal(loadEnabledPacks({ pluginsDir: REPO_PLUGINS, enabled: new Set(['emberdoor-legal']) }).packs.length, 5);
    assert.equal(loadEnabledPacks({ pluginsDir: FX_PLUGINS, enabled: null }).packs.length, 4);
    assert.deepEqual(loadEnabledPacks({ pluginsDir: FX_PLUGINS, enabled: new Set(['fx-tax']) }).packs.map((p) => p.key), ['tax/eu', 'tax/it']);
  });

  test('enabledPluginNames merges user, project and local scopes; false disables', () => {
    const home = tmp();
    const root = tmp();
    assert.equal(enabledPluginNames({ root, home }), null);
    fs.mkdirSync(path.join(home, '.claude'));
    fs.mkdirSync(path.join(root, '.claude'));
    fs.writeFileSync(path.join(home, '.claude', 'settings.json'), JSON.stringify({ enabledPlugins: { 'emberdoor-legal@emberdoor': true, 'fx-tax@emberdoor': true } }));
    fs.writeFileSync(path.join(root, '.claude', 'settings.local.json'), JSON.stringify({ enabledPlugins: { 'fx-tax@emberdoor': false } }));
    assert.deepEqual([...enabledPluginNames({ root, home })], ['emberdoor-legal']);
  });

  test('a cache layout contributes the highest version of each plugin only', () => {
    const cache = tmp();
    for (const v of ['0.9.0', '0.10.0']) {
      fs.mkdirSync(path.join(cache, 'fx-tax', v, 'packs'), { recursive: true });
      fs.copyFileSync(path.join(FX_PLUGINS, 'fx-tax', 'packs', 'eu.json'), path.join(cache, 'fx-tax', v, 'packs', 'eu.json'));
    }
    assert.deepEqual(pluginRoots(cache).map((p) => path.basename(p.root)), ['0.10.0']);
    assert.equal(loadPacks({ sources: packSources({ pluginsDir: cache }) }).packs.length, 1);
  });

  test('defaultPluginsDir finds the siblings in the repository layout and in a cache layout', () => {
    assert.equal(defaultPluginsDir(path.join(REPO_PLUGINS, 'emberdoor-core')), REPO_PLUGINS);
    const cache = tmp();
    const core = path.join(cache, 'emberdoor-core', '0.2.3');
    fs.mkdirSync(path.join(core, '.claude-plugin'), { recursive: true });
    fs.writeFileSync(path.join(core, '.claude-plugin', 'plugin.json'), '{"name":"emberdoor-core"}');
    assert.equal(defaultPluginsDir(core), cache);
  });
});

describe('parent chain, kinds and subdivisions', () => {
  const loaded = fxLoaded();

  test('the fixture packs, one of each kind, load with no problem', () => {
    assert.deepEqual(loaded.problems, []);
    assert.deepEqual(new Set(loaded.packs.map((p) => p.kind)), new Set(['jurisdiction', 'tax', 'standard']));
    assert.ok(loaded.packs.every((p) => p.format === 'pack.v2'));
  });

  test('a kind: tax pack with parent: eu inherits invoice.requiredFields[]', () => {
    const it = resolvePack(loaded, 'tax/it');
    assert.deepEqual(it.chain, ['tax/eu', 'tax/it']);
    assert.deepEqual(it.data.invoice.requiredFields, fixture('fx-tax/packs/eu.json').data.invoice.requiredFields);
    assert.deepEqual(it.data.invoice.mandatoryMentions, ['fixture-mention-x']);
    assert.equal(it.rateTableSource.kind, 'user-table', 'the nearest rateTableSource wins');
    assert.equal(it.changes.length, 1, 'dated changes are inherited');
    assert.equal(findPack(loaded, 'tax/eu').pack.data.invoice.mandatoryMentions, undefined, 'the parent is not mutated');
  });

  test('mergeData: objects merge, arrays and scalars are replaced, inputs untouched', () => {
    const a = { x: { list: [1, 2], keep: 1 } };
    const out = mergeData(a, { x: { list: [3] } });
    assert.deepEqual(out, { x: { list: [3], keep: 1 } });
    assert.deepEqual(a, { x: { list: [1, 2], keep: 1 } });
  });

  test('identity is (kind, id): a tax eu and the jurisdiction eu coexist, and parent stays in its kind', () => {
    const both = loadPacks({ sources: [...packSources({ pluginsDir: REPO_PLUGINS }), ...packSources({ pluginsDir: FX_PLUGINS })] });
    assert.deepEqual(both.problems.filter((p) => p.level === 'error'), []);
    assert.ok(findPack(both, 'tax/eu').pack && findPack(both, 'jurisdiction/eu').pack);
    assert.match(findPack(both, 'eu').error, /ambiguous/);
    assert.deepEqual(resolvePack(both, 'tax/it').chain, ['tax/eu', 'tax/it']);
  });

  test('a missing parent or a cycle rejects the pack and says why', () => {
    const base = fixture('fx-tax/packs/it.json');
    const a = { ...base, pack: { ...base.pack, id: 'a', parent: 'b' } };
    const b = { ...base, pack: { ...base.pack, id: 'b', parent: 'a' }, controls: [] };
    const orphan = { ...base, pack: { ...base.pack, id: 'orphan', parent: 'nowhere' }, controls: [] };
    const r = loadPacks({ sources: packSources({ pluginsDir: pluginsDir({ 'p/a.json': a, 'p/b.json': b, 'p/orphan.json': orphan }) }) });
    assert.equal(r.packs.length, 0);
    assert.ok(r.problems.some((p) => /cycle/.test(p.message)));
    assert.ok(r.problems.some((p) => /parent "nowhere" is not a loaded tax pack/.test(p.message)));
  });

  test('subdivision controls are listed with their subdivision and gated by its predicate', () => {
    const na = resolvePack(loaded, 'jurisdiction/fx-na');
    const sub = controlsOf(na).find((c) => c.subdivision === 'fx-na-s1');
    assert.equal(na.controls.length, 1);
    const all = { 'markets.us': true, 'markets.us-ca': true, 'data.personal': true };
    assert.equal(applicability(na, sub, all).status, 'in-scope');
    assert.equal(applicability(na, sub, { ...all, 'markets.us-ca': false }).status, 'not-applicable');
    assert.deepEqual(applicability(na, sub, { 'markets.us': true, 'data.personal': true }).unknown, ['markets.us-ca']);
  });

  test('two packs defining one controlId: the second is rejected', () => {
    const std = fixture('fx-standards/packs/fx-std.json');
    const r = loadPacks({ sources: packSources({ pluginsDir: pluginsDir({ 'p/fx-std.json': std, 'q/fx-std2.json': { ...std, pack: { ...std.pack, id: 'fx-std2' } } }) }) });
    assert.equal(r.packs.length, 1);
    assert.match(r.problems[0].message, /already defined/);
  });
});

describe('formats: pack.v1 stays frozen, an unknown format is refused', () => {
  test('format detection', () => {
    assert.equal(packFormat({ pack: {}, controls: [] }), 'pack.v1');
    assert.equal(packFormat({ schema: 'pack.v2' }), 'pack.v2');
    assert.equal(packFormat({ schema: 'pack.v3' }), 'pack.v3');
    assert.equal(packFormat({ schema: 'pack.v4' }), 'pack.v4');
    assert.equal(packFormat({ schema: 'pack.v6' }), 'pack.v6');
    assert.equal(packFormat({ schema: 'pack.v9' }), null);
  });

  test('a file of a format this loader does not know is rejected, never read as another one', () => {
    const r = loadPacks({ sources: packSources({ pluginsDir: pluginsDir({ 'p/x.json': { schema: 'pack.v9', pack: {}, controls: [] } }) }) });
    assert.equal(r.packs.length, 0);
    assert.match(r.problems[0].message, /unknown pack format/);
  });

  test('a pack.v1 file that gains a pack.v2 key, an unknown theme or an unknown header key is refused', () => {
    const eu = asV1(readJson(path.join(LEGAL_PACKS, 'eu.json')));
    assert.deepEqual(errorsOf(eu, 'eu.json'), []);
    const c0 = eu.controls[0];
    const cases = [
      [{ ...eu, controls: [{ ...c0, normative: 'guidance' }] }, /unknown key "normative"/],
      [{ ...eu, controls: [{ ...c0, theme: 'tax' }] }, /theme "tax" is not one of/],
      [{ ...eu, pack: { ...eu.pack, kind: 'tax' } }, /header has unknown key "kind"/],
      [{ ...eu, data: {} }, /unknown top-level key "data"/],
    ];
    for (const [doc, re] of cases) assert.ok(errorsOf(doc, 'eu.json').some((m) => re.test(m)), String(re));
  });

  test('pack.v4: a control says what it was read against and when, both or neither, and an unread source says why', () => {
    const it = readJson(path.join(LEGAL_PACKS, 'it.json'));
    const change = (patch) => errorsOf({ ...it, controls: [{ ...pick(it.controls[0], [...V1_CONTROL, 'normative', 'repoObservable']), ...patch }] }, 'it.json');
    const source = 'https://publications.europa.eu/resource/celex/32022L2555';
    assert.deepEqual(change({}), []);
    assert.deepEqual(change({ checkedOn: '2026-12-31', source }), []);
    for (const half of [{ checkedOn: '2026-12-31' }, { source }]) assert.match(change(half).join(), /checkedOn and source go together/);
    assert.match(change({ checkedOn: 'today', source }).join(), /checkedOn/);
    const unread = (s) => errorsOf({ ...it, pack: { ...it.pack, sources: [{ instrument: 'X', url: 'https://example.test/x', checkedOn: null, ...s }] } }, 'it.json');
    assert.deepEqual(unread({ note: 'The host refused the request.' }), []);
    assert.match(unread({}).join(), /a note must say why/);
    // The same document under the older name is refused: v2 is published, and has no such field.
    assert.match(errorsOf({ ...it, schema: 'pack.v2' }, 'it.json').join(), /unexpected property "checkedOn"/);
  });

  test('unparseable JSON is reported, not thrown', () => {
    const r = loadPacks({ sources: packSources({ pluginsDir: pluginsDir({ 'p/x.json': '{ nope' }) }) });
    assert.match(r.problems[0].message, /unparseable JSON/);
  });
});

describe('normative force: guidance never yields non-compliant', () => {
  const std = resolvePack(fxLoaded(), 'standard/fx-std');
  const guidance = std.controls.find((c) => c.normative === 'guidance');
  const control = std.controls.find((c) => c.normative === 'control');

  test('for every status, a guidance control is bounded below non-compliant', () => {
    for (const s of COMPLIANCE_STATUSES) assert.notEqual(boundStatus(guidance, s), 'non-compliant');
    assert.equal(boundStatus(guidance, 'non-compliant'), 'partial');
    assert.ok(!allowedStatuses(guidance).includes('non-compliant'));
  });

  test('a requirement or control keeps the whole ladder; a bad status throws', () => {
    assert.equal(boundStatus(control, 'non-compliant'), 'non-compliant');
    assert.deepEqual(allowedStatuses({}), [...COMPLIANCE_STATUSES]);
    assert.throws(() => boundStatus(guidance, 'failed'), TypeError);
  });

  test('even when every guidance check fails, the checks yield evidence and the status stays bounded', async () => {
    const results = await runControlChecks(guidance, { projectDir: FX_PROJECT });
    assert.deepEqual(results.map((r) => r.status), ['fail', 'review']);
    assert.ok(results.every((r) => !('verdict' in r) && r.schema === 'check-result.v1'));
    assert.equal(boundStatus(guidance, 'non-compliant'), 'partial');
  });
});

describe('crosswalks: mapsTo without source and sourceDate', () => {
  const std = fixture('fx-standards/packs/fx-std.json');
  const unsourced = { ...std, controls: [{ ...std.controls[0], mapsTo: [{ controlId: 'gbl-x' }, { controlId: 'gbl-y', source: 'https://example.test/x' }] }, std.controls[1]] };

  test('fails validation, at the [UNVERIFIED] level', () => {
    const found = packProblems(unsourced, { file: 'fx-std.json' }).filter((p) => p.level === 'unverified');
    assert.equal(found.length, 2);
    assert.ok(found.every((p) => p.message.includes(UNVERIFIED)));
  });

  test('the validate-assets gate turns it into an error for a shipped pack', () => {
    const gate = checkPacks(pluginsDir({ 'p/fx-std.json': unsourced }));
    assert.equal(gate.errors.length, 2);
    assert.match(gate.errors[0].message, /\[UNVERIFIED\]/);
  });

  test('the runtime loader keeps the pack and labels each mapping, never trusting it', () => {
    const r = loadPacks({ sources: packSources({ pluginsDir: pluginsDir({ 'p/fx-std.json': unsourced }) }) });
    const maps = r.packs[0].controls[0].mapsTo;
    assert.deepEqual(maps.map((m) => [m.verified, m.label]), [[false, UNVERIFIED], [false, UNVERIFIED]]);
    assert.equal(fxLoaded().packs.find((p) => p.id === 'fx-std').controls[0].mapsTo[0].verified, true);
  });
});

describe('rates, retention and adoption', () => {
  const eu = fixture('fx-tax/packs/eu.json');
  const std = fixture('fx-standards/packs/fx-std.json');
  const withData = (data) => ({ ...eu, data: { ...eu.data, ...data } });

  test('no rate value is ever shipped: a numeric rate anywhere in data is an error', () => {
    for (const data of [{ vatRate: 22 }, { reduced: { standardRate: '22%' } }, { table: [{ rates: [4, 10] }] }]) {
      assert.ok(errorsOf(withData(data), 'eu.json').some((m) => /never ships a rate value/.test(m)), JSON.stringify(data));
    }
    assert.ok(errorsOf({ ...eu, rateTableSource: { ...eu.rateTableSource, value: 22 } }, 'eu.json').some((m) => /unexpected property "value"/.test(m)));
  });

  test('retention is a pointer, never a period count', () => {
    for (const retention of [10, '10 years', '6']) {
      assert.ok(errorsOf(withData({ records: { retention } }), 'eu.json').some((m) => /retention is a pointer/.test(m)));
    }
  });

  test('a voluntary standard never loads with always: true, and keys on an adopts.* fact', () => {
    const cases = [
      { ...std, pack: { ...std.pack, appliesWhen: { always: true } } },
      { ...std, pack: { ...std.pack, appliesWhen: { allOf: ['markets.eu'] } } },
      { ...std, pack: (({ appliesWhen, ...h }) => h)(std.pack) },
      { ...std, controls: [{ ...std.controls[0], appliesWhen: { always: true } }, std.controls[1]] },
      { ...std, controls: [{ ...std.controls[0], controlId: 'fxstd-c1' }, std.controls[1]] },
    ];
    for (const doc of cases) assert.ok(errorsOf(doc, 'fx-std.json').length > 0);
  });

  test('a standard whose condition could hold without its adopts.* fact is refused, not only one that never names it', () => {
    const withWhen = (appliesWhen) => errorsOf({ ...std, pack: { ...std.pack, appliesWhen } }, 'fx-std.json').some((m) => /applies by adoption/.test(m));
    for (const w of [{ anyOf: ['adopts.fx-std', 'markets.eu'] }, { noneOf: ['adopts.fx-std'] }, { allOf: ['markets.eu'], noneOf: ['adopts.fx-std'] }, { allOf: ['markets.eu'], anyOf: ['adopts.fx-std', 'data.health'] }]) {
      assert.ok(withWhen(w), JSON.stringify(w));
    }
    for (const w of [{ allOf: ['adopts.fx-std'] }, { anyOf: ['adopts.fx-std', 'adopts.fx-two'] }, { allOf: ['adopts.fx-std'], anyOf: ['markets.eu', 'markets.uk'] }, { allOf: ['adopts.fx-std'], noneOf: ['data.health'] }]) {
      assert.ok(!withWhen(w), JSON.stringify(w));
    }
  });

  test('pack.v2 rejects a fact outside the vocabulary, but accepts adopts.* and site.*', () => {
    const bad = { ...std, controls: [{ ...std.controls[0], appliesWhen: { allOf: ['markets.atlantis'] } }, std.controls[1]] };
    assert.ok(errorsOf(bad, 'fx-std.json').some((m) => /not in the fact vocabulary/.test(m)));
    assert.deepEqual(errorsOf(std, 'fx-std.json'), []);
  });

  test('check rules: script confinement, per-kind fields, id length, duplicate ids', () => {
    const ctl = std.controls[0];
    const withChecks = (checks) => ({ ...std, controls: [{ ...ctl, checks }, std.controls[1]] });
    const cases = [
      [[{ id: 'a', kind: 'script', target: '../x.mjs' }], /inside the plugin root/],
      [[{ id: 'a', kind: 'script', target: 'x.mjs', pattern: 'y' }], /do not apply to a script/],
      [[{ id: 'a', kind: 'regex', target: 'a/*.md' }], /needs a pattern/],
      [[{ id: 'a', kind: 'glob', target: 'a', args: ['x'] }], /args apply to a script/],
      [[{ id: 'a', kind: 'glob', target: 'a' }, { id: 'a', kind: 'glob', target: 'b' }], /duplicate check id/],
    ];
    for (const [checks, re] of cases) assert.ok(errorsOf(withChecks(checks), 'fx-std.json').some((m) => re.test(m)), String(re));
    const long = { ...std, controls: [{ ...ctl, controlId: `std-${'x'.repeat(60)}`, checks: [{ id: 'y'.repeat(30), kind: 'glob', target: 'a' }] }] };
    assert.ok(errorsOf(long, 'fx-std.json').some((m) => /longer than 80/.test(m)));
  });

  test('the pack id must equal the filename', () => {
    assert.ok(errorsOf(std, 'other.json').some((m) => /does not equal the filename/.test(m)));
  });
});

// Phase 5 gate, FM-8. The packs of this repository, and one that tries to load beside another fact.
test('no voluntary-standard pack loads for a project that has not said it adopts the standard', () => {
  const std = fixture('fx-standards/packs/fx-std.json');
  const sly = loadPacks({ sources: packSources({ pluginsDir: pluginsDir({ 'sly/fx-std.json': { ...std, pack: { ...std.pack, appliesWhen: { anyOf: ['adopts.fx-std', 'markets.eu'] } } } }) }) });
  assert.equal(sly.packs.length, 0);

  const everything = Object.fromEntries(Object.entries(V1_FACTS).flatMap(([ns, names]) => names.map((n) => [`${ns}.${n}`, true])));
  for (const pluginsRoot of [FX_PLUGINS, REPO_PLUGINS]) {
    const loaded = loadPacks({ sources: packSources({ pluginsDir: pluginsRoot }) });
    for (const pack of loaded.packs.filter((p) => p.kind === 'standard')) {
      const resolved = resolvePack(loaded, pack.key);
      for (const adopted of [undefined, false]) {
        const facts = controlsOf(resolved, { inherited: false }).flatMap((c) => [resolved.appliesWhen, c.appliesWhen]).filter(Boolean).flatMap((p) => ['allOf', 'anyOf', 'noneOf'].flatMap((k) => p[k] ?? []));
        const profile = { ...everything, ...Object.fromEntries(facts.map((x) => [x, x.startsWith('adopts.') ? adopted : true])) };
        for (const c of controlsOf(resolved, { inherited: false })) assert.notEqual(applicability(resolved, c, profile).status, 'in-scope', `${pack.key} ${c.controlId}, adopts ${adopted}`);
      }
    }
  }
});

describe('applicability is three-valued', () => {
  const std = resolvePack(fxLoaded(), 'standard/fx-std');
  const guidance = std.controls.find((c) => c.normative === 'guidance');

  test('unknown never collapses into false', () => {
    assert.equal(evaluatePredicate({ anyOf: ['markets.eu', 'markets.uk'] }, { 'markets.eu': false }).value, 'unknown');
    assert.equal(evaluatePredicate({ anyOf: ['markets.eu', 'markets.uk'] }, { 'markets.eu': false, 'markets.uk': false }).value, false);
    assert.equal(evaluatePredicate({ allOf: ['markets.eu'], noneOf: ['data.health'] }, { 'markets.eu': true, 'data.health': true }).value, false);
    assert.equal(evaluatePredicate({ always: true }, {}).value, true);
  });

  test('a standard is undetermined until adoption is known, then in scope or not applicable', () => {
    assert.deepEqual(applicability(std, guidance, {}).unknown, ['adopts.fx-std', 'site.fixture-exempt']);
    assert.equal(applicability(std, guidance, { 'adopts.fx-std': false }).status, 'not-applicable');
    assert.equal(applicability(std, guidance, { 'adopts.fx-std': true, 'site.fixture-exempt': false }).status, 'in-scope');
    assert.equal(applicability(std, guidance, { 'adopts.fx-std': true, 'site.fixture-exempt': true }).status, 'not-applicable');
  });
});

describe('pack checks run through the M11 runner', () => {
  const loaded = fxLoaded();

  test('each check is one valid check-result.v1, checkId <controlId>-<id>, scripts run from their plugin', async () => {
    const ctl = resolvePack(loaded, 'standard/fx-std').controls[0];
    assert.deepEqual(checkSpecs(ctl).map((s) => s.checkId), ['std-fxstd-2026-c1-policy-doc', 'std-fxstd-2026-c1-policy-owner', 'std-fxstd-2026-c1-policy-script']);
    const results = await runControlChecks(ctl, { projectDir: FX_PROJECT });
    assert.deepEqual(results.map((r) => [r.kind, r.status]), [['glob', 'pass'], ['regex', 'pass'], ['script', 'pass']]);
    const { schema, dir } = loadSchema('check-result.v1', SCHEMA_DIR);
    for (const r of results) {
      assert.deepEqual(validate(schema, r, { schemaDir: dir }), []);
      assert.deepEqual(checkResultProblems(r), []);
      assert.equal(r.plugin, 'fx-standards');
    }
  });

  test('a json-path check in a tax pack reads the project, not the plugin', async () => {
    const ctl = resolvePack(loaded, 'tax/it').controls[0];
    assert.deepEqual((await runControlChecks(ctl, { projectDir: FX_PROJECT })).map((r) => r.status), ['pass']);
    assert.deepEqual((await runControlChecks(ctl, { projectDir: tmp() })).map((r) => r.status), ['could-not-measure']);
  });
});

describe('the fixtures exercise every pack.v2 field in the §4.7 table', () => {
  const { schema } = loadSchema('pack.v2', SCHEMA_DIR);
  const docs = fs.readdirSync(FX_PLUGINS).flatMap((p) => fs.readdirSync(path.join(FX_PLUGINS, p, 'packs')).map((f) => fixture(`${p}/packs/${f}`)));
  const controls = docs.flatMap((d) => [...d.controls, ...(d.subdivisions ?? []).flatMap((s) => s.controls)]);
  const checks = controls.flatMap((c) => c.checks ?? []);
  const facts = controls.flatMap((c) => Object.values(c.appliesWhen).flat()).concat(docs.flatMap((d) => Object.values(d.pack.appliesWhen ?? {}).flat()));
  const get = (o, p) => p.split('.').reduce((x, k) => x?.[k], o);

  test('every top-level, header, control and check property', () => {
    const missing = [
      ...Object.keys(schema.properties).filter((k) => !docs.some((d) => k in d)).map((k) => `top-level ${k}`),
      ...Object.keys(schema.properties.pack.properties).filter((k) => !docs.some((d) => k in d.pack)).map((k) => `pack.${k}`),
      ...Object.keys(schema.properties.controls.items.properties).filter((k) => !controls.some((c) => k in c)).map((k) => `control.${k}`),
      ...['id', 'kind', 'target', 'args', 'pattern', 'flags', 'path', 'expect', 'equals', 'heuristic'].filter((k) => !checks.some((c) => k in c)).map((k) => `check.${k}`),
    ];
    assert.deepEqual(missing, []);
  });

  test('every enum value the table names', () => {
    const covered = (values, seen) => values.filter((v) => !seen.includes(v));
    assert.deepEqual(covered(['jurisdiction', 'tax', 'standard'], docs.map((d) => d.pack.kind)), []);
    assert.deepEqual(covered(['requirement', 'control', 'guidance'], controls.map((c) => c.normative)), []);
    assert.deepEqual(covered(['full', 'partial', 'none'], controls.map((c) => c.repoObservable)), []);
    assert.deepEqual(covered(['script', 'glob', 'regex', 'json-path'], checks.map((c) => c.kind)), []);
    assert.ok(facts.some((f) => f.startsWith('adopts.')) && facts.some((f) => f.startsWith('site.')));
    assert.ok(controls.some((c) => !['governance', 'privacy', 'security', 'ai', 'accessibility', 'licensing', 'records', 'resilience', 'consumer'].includes(c.theme)));
  });

  test('every validator data block the table names', () => {
    const paths = ['invoice.requiredFields', 'invoice.mandatoryMentions', 'invoice.numbering', 'einvoicing.segments', 'einvoicing.format',
      'einvoicing.channel', 'einvoicing.issuedWhen', 'einvoicing.rejectionModel', 'reporting', 'records.retention', 'revenueFramework', 'identifiers'];
    assert.deepEqual(paths.filter((p) => !docs.some((d) => get(d.data, p) !== undefined)), []);
    assert.ok(docs.some((d) => d.pack.watch?.nextEdition !== undefined));
    assert.ok(controls.some((c) => c.mapsTo?.every((m) => m.source && m.sourceDate)));
  });
});

describe('emberdoor packs: the CLI agents read packs through', () => {
  const BIN = path.join(HERE, '..', 'bin', 'emberdoor.mjs');
  const cli = (args, cwd = FX_PROJECT) => spawnSync(process.execPath, [BIN, 'packs', ...args, '--plugins-dir', FX_PLUGINS], {
    cwd, encoding: 'utf8', env: { ...process.env, EMBERDOOR_PROJECT_DIR: cwd },
  });

  test('list exits 0 over clean fixtures; show resolves the parent chain with allowedStatuses', () => {
    const list = cli(['list', '--json']);
    assert.equal(list.status, 0, list.stderr);
    assert.equal(JSON.parse(list.stdout).packs.length, 4);
    const show = cli(['show', 'tax/it']);
    assert.equal(show.status, 0, show.stderr);
    const it = JSON.parse(show.stdout);
    assert.deepEqual(it.data.invoice.requiredFields, ['fixture-field-a', 'fixture-field-b', 'fixture-field-c']);
    assert.ok(it.controls.every((c) => Array.isArray(c.allowedStatuses)));
  });

  test('check exits 1 when a check fails and prints check-result.v1; an unknown ref is 2', () => {
    const r = cli(['check', 'standard/fx-std', '--control', 'std-fxstd-2026-g1-advice']);
    assert.equal(r.status, 1, r.stderr);
    assert.deepEqual(JSON.parse(r.stdout).map((x) => x.status), ['fail', 'review']);
    assert.equal(cli(['show', 'nowhere']).status, 2);
  });

  test('show --profile says of a duty that starts later: scope only, and from which day', async () => {
    const doc = fixture('fx-legal/packs/fx-na.json');
    const requirement = 'Applies from 1 January 2099 to shops, and from 2 March 2099 to the others.';
    const dir = pluginsDir({ 'fx-later/fx-na.json': { ...doc, controls: [{ ...doc.controls[0], requirement }, { ...doc.controls[0], controlId: 'fxna-now' }] } });
    const profile = path.join(tmp(), 'profile.json');
    const show = (facts) => {
      fs.writeFileSync(profile, JSON.stringify(facts));
      const r = spawnSync(process.execPath, [BIN, 'packs', 'show', 'fx-na', '--profile', profile, '--plugins-dir', dir], { cwd: FX_PROJECT, encoding: 'utf8' });
      assert.equal(r.status, 0, r.stderr);
      return JSON.parse(r.stdout).controls.map((c) => c.applicability).slice(0, 2);
    };
    const [later, now] = show({ 'markets.us': true, 'data.employee': true, 'site.fixture-office': true });
    assert.equal(later.start, 'scope only; from 2099-01-01, and part of it from 2099-03-02');
    assert.equal(now.start, undefined);
    assert.equal(show({ 'markets.us': false })[0].start, undefined, 'out of scope whatever the day');
    const documented = { schema: 'emberdoor-legal.profile', confirmedBy: 'Ada', facts: { 'markets.us': true, 'data.employee': true, 'site.fixture-office': true } };
    assert.equal(show(documented)[0].start, later.start, 'the documented file keeps its facts under "facts"');

    const { startNote } = await import('../lib/pack-days.mjs');
    const note = (text, today = '2027-01-01') => startNote(text, today);
    assert.equal(note('Applies from 2 December 2027 (Art. 1).'), 'scope only; from 2027-12-02');
    assert.equal(note('Applies from 1 January 2027.'), null, 'on the day itself');
    assert.equal(note('Applies from 1 January 2027 to A, and from 2 August 2028 to B.'), 'scope only; part of it from 2028-08-02');
    assert.equal(note('Art. 14 applies since 11 September 2026; the rest applies from 11 December 2027.'), 'scope only; part of it from 2027-12-11');
    assert.equal(note('For some entities the reports start on 2 January 2027.'), 'scope only; part of it from 2027-01-02');
    assert.equal(note('Read on 24 December 2027. Placed on the market before 11 December 2027.'), null, 'a day that starts nothing');
    assert.equal(note('Applies from 31 February 2028.'), null, 'no such day');
  });

  test('show --profile reads the documented file and a flat one alike, and says when no fact in it is known (#422)', () => {
    const file = path.join(tmp(), 'profile.json');
    const show = (content) => {
      fs.writeFileSync(file, typeof content === 'string' ? content : JSON.stringify(content));
      return cli(['show', 'fx-na', '--profile', file]);
    };
    const facts = { 'markets.us': true, 'data.employee': 'unknown' };
    const [flat, documented] = [show(facts), show({ schema: 'emberdoor-legal.profile', confirmedBy: 'Ada', facts })];
    assert.deepEqual([flat.status, documented.status], [0, 0], flat.stderr + documented.stderr);
    assert.equal(documented.stdout, flat.stdout);
    assert.equal(JSON.parse(flat.stdout).profileNote, undefined);

    const blind = [{}, { facts: {} }, { schema: 'emberdoor-legal.profile', facts: { 'markets.us': 'unknown' } }, { profile: facts }, { facts: { markets: { us: true } } }, { 'made.up': true }, { 'markets.us': 'yes' }];
    for (const content of blind) {
      const r = show(content);
      assert.equal(r.status, 2, JSON.stringify(content));
      assert.match(r.stderr, /no known fact.*every control that depends on one is undetermined/, JSON.stringify(content));
      assert.match(JSON.parse(r.stdout).profileNote, /no known fact/, 'a reader of the output alone sees it too');
    }
    for (const content of ['null', '[]', '"markets.us"', { facts: [] }, { facts: 'markets.us' }, { facts: null }]) {
      const r = show(content);
      assert.deepEqual([r.status, r.stdout], [2, ''], JSON.stringify(content));
      assert.match(r.stderr, /cannot read profile: .*object/, JSON.stringify(content));
    }
    assert.equal(cli(['show', 'fx-na']).status, 0, 'no profile asked for: nothing to say');
  });

  test('the later duties of the shipped packs get the note, and no control that starts at once does', async () => {
    const { startNote } = await import('../lib/pack-days.mjs');
    const all = fs.readdirSync(LEGAL_PACKS).filter((f) => f.endsWith('.json')).flatMap((f) => readJson(path.join(LEGAL_PACKS, f)).controls);
    const later = Object.fromEntries(all.map((c) => [c.controlId, startNote(c.requirement, '2026-12-24')]).filter(([, note]) => note));
    assert.equal(later['eu-aiact-risk-management'], 'scope only; from 2027-12-02, and part of it from 2028-08-02');
    assert.equal(later['eu-cra-essential-requirements'], 'scope only; from 2027-12-11');
    assert.equal(later['eu-cra-vulnerability-handling'], 'scope only; part of it from 2027-12-11');
    assert.equal(later['in-dpdp-children'], 'scope only; from 2027-05-13');
    assert.equal(later['it-nis2-transposition'], 'scope only; part of it from 2027-01-01');
    // A control that says "before that day nothing missing is a gap" has a later start, whatever its wording.
    for (const c of all) if (/before (that|those|its own|1 January 2027).{0,80}\bgap\b/i.test(c.requirement)) assert.ok(later[c.controlId], c.controlId);
  });
});
