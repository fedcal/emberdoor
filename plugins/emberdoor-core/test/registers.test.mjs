/** The register engine: every field type, every rule kind, and the difference between 0, 1 and 2. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { RULE_KEYS, descriptionProblems } from '../lib/register-description.mjs';
import { checkExample, checkRegister, checkRows, loadDescriptions, readRows, today } from '../lib/registers.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const FIXTURES = path.join(HERE, 'fixtures', 'registers');
const CLI = path.join(HERE, '..', 'bin', 'emberdoor.mjs');
const ON = '2026-12-24';
const made = [];
after(() => made.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));
const temp = () => { const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'reg-'))); made.push(d); return d; };
const put = (root, rel, text) => { const f = path.join(root, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof text === 'string' ? text : JSON.stringify(text, null, 2)); return f; };
const load = (id) => JSON.parse(fs.readFileSync(path.join(FIXTURES, `${id}.json`), 'utf8'));

/** A small description around the fields and rules under test. */
const desc = (fields, rules = [], more = {}) => {
  const d = {
    format: 'register.1', id: 'sample', title: 'Sample', purpose: 'p', boundary: 'b', requirements: ['REQ-X'],
    fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, { about: k, ...v }])),
    rules: rules.map((r, i) => ({ id: `rule-${String.fromCharCode(97 + i)}`, why: 'because', ...r })), example: [{ id: 'x' }], ...more,
  };
  assert.deepEqual(descriptionProblems(d), []);
  return d;
};
const run = (d, rows, opts) => checkRows(d, rows, { on: ON, root: temp(), ...opts });
const got = (r) => r.findings.map((f) => `${f.id ?? '*'} ${f.field} ${f.rule}`);

test('field types accept what they describe and name what they refuse', () => {
  const cases = [
    [{ type: 'text' }, ['a'], [3]],
    [{ type: 'text', pattern: '[A-Z]{3}' }, ['EUR'], ['EURO', 'eur']],
    [{ type: 'number', min: 0, max: 5, whole: true }, [0, 5], [-1, 6, 1.5, '3', NaN]],
    [{ type: 'boolean' }, [true, false], ['true', 1]],
    [{ type: 'date' }, ['2026-02-28'], ['2026-02-30', '28/02/2026', '2026-02-28T10:00:00Z']],
    [{ type: 'date', notFuture: true }, [ON], ['2026-12-25']],
    [{ type: 'time' }, ['2026-12-24T09:00:00Z', '2026-12-24T09:00+01:00'], ['2026-12-24', '2026-12-24T09:00:00', '2026-02-30T09:00:00Z']],
    [{ type: 'choice', values: ['open'] }, ['open'], ['Open', 'shut']],
    [{ type: 'person' }, ['Ada Example', 'Claude Example'], ['claude', 'Claude Opus', 'the agent', 'AI', 'TBD', 'emberdoor-legal', 4]],
    [{ type: 'link' }, ['https://example.com/a'], ['example.com', 'file:///etc', 'https://']],
    [{ type: 'list', min: 1, max: 2, of: { type: 'choice', values: ['a', 'b'] } }, [['a'], ['a', 'b']], ['a', ['c'], ['a', 'a', 'a'], ['']]],
    [{ type: 'source' }, [{ title: 't', url: 'https://example.com', checkedOn: ON }, { title: 't', url: 'https://example.com', checkedOn: ON, expires: ON }],
      ['x', { title: 't', url: 'https://example.com' }, { title: 't', checkedOn: ON }, { title: 't', url: 'https://example.com', checkedOn: '2026-12-25' }, { title: 't', url: 'https://example.com', checkedOn: ON, expires: '2026-12-23' }, { title: 't', url: 'https://example.com', checkedOn: ON, colour: 'x' }]],
  ];
  for (const [spec, good, bad] of cases) {
    const d = desc({ f: spec });
    for (const v of good) assert.equal(run(d, [{ id: 'r', f: v }]).code, 0, `${spec.type} should take ${JSON.stringify(v)}`);
    for (const v of bad) assert.equal(run(d, [{ id: 'r', f: v }]).code, 1, `${spec.type} should refuse ${JSON.stringify(v)}`);
  }
});

test('evidence: a file must exist inside the project, and a fingerprint must still match', () => {
  const root = temp();
  const outside = put(temp(), 'secret.txt', 's');
  put(root, 'a.txt', 'one');
  const sha256 = crypto.createHash('sha256').update('one').digest('hex');
  const d = desc({ e: { type: 'evidence' } });
  const rule = (e) => run(d, [{ id: 'r', e }], { root }).findings[0]?.rule;
  assert.equal(rule('a.txt'), undefined);
  assert.equal(rule({ path: 'a.txt', sha256 }), undefined);
  assert.equal(rule({ command: 'npm test', output: '12 pass', on: ON }), undefined);
  assert.equal(rule('gone.txt'), 'evidence-missing');
  assert.equal(rule('../secret.txt'), 'wrong-value');
  assert.equal(rule(outside), 'wrong-value');
  assert.equal(rule({ command: 'npm test', output: '', on: ON }), 'wrong-value');
  fs.writeFileSync(path.join(root, 'a.txt'), 'two');
  assert.equal(rule({ path: 'a.txt', sha256 }), 'evidence-changed');
  if (process.platform !== 'win32') {
    fs.symlinkSync(outside, path.join(root, 'link.txt'));
    assert.equal(rule('link.txt'), 'evidence-missing', 'a link out of the project is not evidence in it');
  }
});

test('missing, unknown and repeated: nothing a person typed is lost in silence', () => {
  const d = desc({ a: { type: 'text', required: true } });
  assert.deepEqual(got(run(d, [{ id: 'r', a: 'x' }, { id: 'r', a: ' ' }, { a: 'x', B: 1 }])), [
    'r id duplicate-id', 'r a missing-field', 'number 3 B unknown-field', 'number 3 id missing-field',
  ]);
  assert.equal(run(d, [{ id: 'r', a: 'x', constructor: 'y' }]).findings[0].rule, 'unknown-field');
});

test('a person is not an agent, in a list as well', () => {
  const d = desc({ who: { type: 'person' }, all: { type: 'list', of: { type: 'person' } } });
  const r = run(d, [{ id: 'r', who: 'risk-manager', all: ['Ada Example', 'risk-manager'] }], { agents: new Set(['risk-manager']) });
  assert.deepEqual(got(r), ['r who not-a-person', 'r all not-a-person']);
});

test('due: today is not late, yesterday is', () => {
  const d = desc({ by: { type: 'date' }, state: { type: 'choice', values: ['open', 'closed'] } }, [{ kind: 'due', field: 'by', when: { state: { not: 'closed' } } }]);
  assert.equal(run(d, [{ id: 'r', by: ON, state: 'open' }]).code, 0);
  assert.equal(run(d, [{ id: 'r', by: '2026-12-23', state: 'closed' }]).code, 0);
  const late = run(d, [{ id: 'r', by: '2026-12-23' }]);
  assert.equal(late.code, 1);
  assert.match(late.findings[0].message, /2026-12-23, 1 day ago/);
});

test('due with within: from today to the last day ahead, never a day that has passed', () => {
  const settings = { ahead: { key: 'legal.window', type: 'number', ask: 'How many days ahead?' } };
  const d = desc({ by: { type: 'date' } }, [{ kind: 'due', field: 'by', within: { setting: 'ahead' } }], { settings });
  const at = (by, ahead = 10) => run(d, [{ id: 'r', by }], { settings: { ahead } });
  for (const by of [ON, '2027-01-03']) assert.equal(at(by).code, 1, by);
  for (const by of ['2026-12-23', '2027-01-04']) assert.equal(at(by).code, 0, by);
  assert.match(at(ON).findings[0].message, /today/);
  assert.match(at('2026-12-25').findings[0].message, /in 1 day$/);
  assert.equal(run(d, [{ id: 'r', by: ON }]).code, 2, 'nobody chose the days');
  const perRow = desc({ by: { type: 'date' }, notice: { type: 'number' } }, [{ kind: 'due', field: 'by', within: { field: 'notice' } }]);
  assert.deepEqual(got(run(perRow, [{ id: 'a', by: '2027-01-23', notice: 30 }, { id: 'b', by: '2027-01-23', notice: 29 }, { id: 'c', by: '2027-01-23' }])), ['a by rule-a']);
  const wrong = (within) => descriptionProblems({ ...d, rules: [{ ...d.rules[0], within }] }).length;
  for (const w of ['10', { field: 'by' }, { field: 'none' }, { setting: 'none' }, -1]) assert.equal(wrong(w), 1, JSON.stringify(w));
});

test('age: the limit itself passes; without the limit nobody chose, the answer is 2 with the question', () => {
  const settings = { max: { key: 'security.maxOpen', type: 'number', ask: 'How long may it stay open?' } };
  const d = desc({ at: { type: 'time' } }, [{ kind: 'age', field: 'at', max: { setting: 'max' }, unit: 'hours' }], { settings });
  const now = Date.parse('2026-12-24T12:00:00Z');
  const rows = [{ id: 'r', at: '2026-12-24T08:00:00Z' }];
  assert.equal(run(d, rows, { now, settings: { max: 4 } }).code, 0);
  assert.equal(run(d, rows, { now, settings: { max: 3 } }).code, 1);
  const unset = run(d, rows, { now });
  assert.equal(unset.code, 2);
  assert.match(unset.unmeasured[0], /How long may it stay open\? \(set security\.maxOpen/);
  assert.equal(run(d, rows, { now, settings: { max: '4' } }).code, 2, 'a limit of the wrong type is not a limit');
  const days = desc({ on: { type: 'date' } }, [{ kind: 'age', field: 'on', max: 1, unit: 'days' }]);
  assert.equal(run(days, [{ id: 'r', on: '2026-12-23' }]).code, 0);
  assert.equal(run(days, [{ id: 'r', on: '2026-12-22' }]).code, 1);
});

test('compare: numbers, dates and people; two spellings of one name are one person', () => {
  const d = desc({ sample: { type: 'number' }, population: { type: 'number' }, tester: { type: 'person' }, owner: { type: 'person' }, from: { type: 'date' }, to: { type: 'date' } }, [
    { kind: 'compare', field: 'sample', is: '<=', than: { field: 'population' } },
    { kind: 'compare', field: 'tester', is: '!=', than: { field: 'owner' } },
    { kind: 'compare', field: 'from', is: '<', than: { field: 'to' } },
  ]);
  assert.equal(run(d, [{ id: 'r', sample: 5, population: 5, tester: 'Ada', owner: 'Bo', from: '2026-01-01', to: '2026-01-02' }]).code, 0);
  assert.deepEqual(got(run(d, [{ id: 'r', sample: 6, population: 5, tester: 'Ada Example', owner: ' ada  example', from: '2026-01-02', to: '2026-01-02' }])),
    ['r sample rule-a', 'r tester rule-b', 'r from rule-c']);
  assert.equal(run(d, [{ id: 'r', sample: 6 }]).code, 0, 'an empty side is the business of "need"');
});

test('unique and agree', () => {
  const d = desc({ name: { type: 'text' }, period: { type: 'text' }, due: { type: 'date' } }, [
    { kind: 'unique', fields: ['name', 'period'] }, { kind: 'agree', by: ['name'], fields: ['due'] },
  ]);
  const a = { id: 'a', name: 'VAT', period: 'Q1', due: '2027-01-01' };
  assert.equal(run(d, [a, { ...a, id: 'b', period: 'Q2' }]).code, 0);
  assert.deepEqual(got(run(d, [a, { ...a, id: 'b', due: '2027-01-02' }])), ['b name rule-a', 'b due rule-b']);
});

test('count: a group whose own key is empty is not one of the groups asked for', () => {
  const d = desc({ parent: { type: 'text' } }, [{ kind: 'count', by: ['parent'], when: { parent: { filled: true } }, min: 2 }]);
  const r = run(d, [{ id: 'a' }, { id: 'b', parent: 'a' }, { id: 'c', parent: 'a' }]);
  assert.deepEqual(r.findings, []);
  assert.equal(run(d, [{ id: 'a' }, { id: 'b', parent: 'a' }]).code, 1);
});

test('count: too many, too few, and a group in which nothing matches', () => {
  const d = desc({ topic: { type: 'text' }, role: { type: 'choice', values: ['accountable', 'informed'] } }, [
    { kind: 'count', by: ['topic'], when: { role: 'accountable' }, min: 1, max: 1 },
  ]);
  const rows = (...roles) => roles.map((role, i) => ({ id: `r${i}`, topic: 'price', role }));
  assert.equal(run(d, rows('accountable', 'informed')).code, 0);
  assert.match(run(d, rows('informed')).findings[0].message, /0 found, at least 1 expected/);
  assert.match(run(d, rows('accountable', 'accountable')).findings[0].message, /2 found, at most 1 expected/);
  const whole = desc({ a: { type: 'text' } }, [{ kind: 'count', min: 2 }]);
  assert.equal(run(whole, [{ id: 'one' }]).findings[0].id, null);
});

test('total: decimals add up as a person expects', () => {
  const d = desc({ h: { type: 'number' }, who: { type: 'person' } }, [{ kind: 'total', field: 'h', by: ['who'], is: '<=', than: 0.3 }]);
  assert.equal(run(d, [{ id: 'a', h: 0.1, who: 'Ada' }, { id: 'b', h: 0.2, who: 'ada' }]).code, 0);
  assert.equal(run(d, [{ id: 'a', h: 0.2, who: 'Ada' }, { id: 'b', h: 0.2, who: 'ada' }]).code, 1);
});

test('ref and covered: both ends of a link between two registers', () => {
  const d = desc({ system: { type: 'ref', to: 'landscape' } }, [{ kind: 'covered', register: 'landscape', field: 'system', when: { lifecycle: 'run' } }]);
  const landscape = [{ id: 'shop', lifecycle: 'run' }, { id: 'old', lifecycle: 'retire' }];
  assert.equal(run(d, [{ id: 'r', system: 'shop' }], { others: { landscape } }).code, 0);
  assert.deepEqual(got(run(d, [{ id: 'r', system: 'shpo' }], { others: { landscape } })), ['r system unknown-reference', '* system rule-a']);
  const alone = run(d, [{ id: 'r', system: 'shop' }]);
  assert.equal(alone.code, 2);
  assert.equal(alone.unmeasured.length, 1, 'one missing register is said once');
});

test('files: a file nobody recorded is a finding; no file at all is not a pass', () => {
  const root = temp();
  const d = load('asset-rights');
  const row = { ...d.example[0] };
  put(root, 'assets/hero.png', 'x');
  const opts = { root, settings: { assetFiles: ['assets/**/*.png'] } };
  assert.equal(run(d, [row], opts).code, 0);
  put(root, 'assets/new/other.png', 'x');
  const r = run(d, [row], opts);
  assert.deepEqual([r.code, r.findings[0].message], [1, 'assets/new/other.png has no row']);
  assert.equal(run(d, [{ ...row, file: 'assets' }], opts).code, 0, 'a row may name a folder');
  assert.equal(run(d, [row], { ...opts, settings: { assetFiles: ['fonts/*.woff2'] } }).code, 2);
  assert.deepEqual(got(run(d, [{ ...row, expires: '2026-12-23' }], { ...opts, settings: { assetFiles: ['assets/*.png'] } })), ['hero inUse used-after-expiry']);
});

test('2 wins over 1, the findings stay, and an empty register is not a clean one', () => {
  const d = desc({ a: { type: 'text', required: true }, b: { type: 'ref', to: 'other' } });
  const r = run(d, [{ id: 'r', b: 'x' }]);
  assert.deepEqual([r.code, r.findings.length], [2, 1]);
  assert.equal(run(d, []).code, 2);
  assert.equal(run(d, [], { emptyBecause: 'looked and found none' }).code, 0);
});

test('rows keep their line in JSON; a spreadsheet gives the same rows, also a European one', () => {
  const root = temp();
  const d = load('asset-rights');
  const j = readRows(put(root, 'a.json', '{ "register": "asset-rights",\n "notes": 1 }'), d);
  assert.match(j.error, /does not know "notes"/);
  const text = `{\n  "emptyBecause": "a \\" { [ b",\n  "register": "asset-rights",\n  "rows": [\n    { "id": "a", "channels": ["x"] },\n\n    {\n "id": "b" } ]\n}`;
  assert.deepEqual(readRows(put(root, 'b.json', text), d).lines, [5, 7]);
  assert.match(readRows(put(root, 'c.json', { register: 'other', rows: [] }), d).error, /"register": "asset-rights"/);

  const row = { id: 'hero', file: 'a.png', licence: { title: 'L', url: 'https://example.com/l', checkedOn: ON }, channels: ['site', 'app'], inUse: true };
  const head = 'id,file,licence.title,licence.url,licence.checkedOn,channels,inUse';
  const line = `hero,a.png,L,https://example.com/l,${ON},site;app,TRUE`;
  const csv = readRows(put(root, 'd.csv', `\uFEFF${head}\r\n${line}\r\n,,,,,,\r\n`), d);
  assert.deepEqual([csv.rows, csv.lines], [[row], [2]]);
  const euro = readRows(put(root, 'e.csv', `${head.replaceAll(',', ';')}\n${line.replaceAll(/,/g, '|').replace('site;app', '"site;app"').replaceAll('|', ';')}`), d);
  assert.deepEqual(euro.rows, [row]);
  const debt = load('tech-debt');
  assert.equal(readRows(put(root, 'f.csv', 'id;hoursPerMonth\na;3,5'), debt).rows[0].hoursPerMonth, 3.5);
  assert.equal(readRows(put(root, 'g.csv', 'id,hoursPerMonth\na,many'), debt).rows[0].hoursPerMonth, 'many');
  assert.match(readRows(put(root, 'h.csv', 'id,id\na,b'), debt).error, /two columns/);
});

test('a description that would check less than it says is refused', () => {
  const base = load('tech-debt');
  const bad = (change) => descriptionProblems({ ...base, ...change }, { acts: ['legal-advice'] }).join('\n');
  assert.match(bad({ colour: 1 }), /not a key/);
  assert.match(bad({ regulated: ['nothing'] }), /reserved-acts/);
  assert.match(bad({ rules: [{ id: 'a', kind: 'due', field: 'reviewby', why: 'w' }] }), /not declared/);
  assert.match(bad({ rules: [{ id: 'a', kind: 'due', field: 'item', why: 'w' }] }), /date/);
  assert.match(bad({ rules: [{ id: 'a', kind: 'forbid', when: { state: 'opened' }, why: 'w' }] }), /not one of its values/);
  assert.match(bad({ rules: [{ id: 'a', kind: 'forbid', when: { state: { like: 'x' } }, why: 'w' }] }), /not a condition/);
  assert.match(bad({ rules: [{ id: 'a', kind: 'toString', why: 'w' }] }), /kind must be one of/);
  assert.match(bad({ rules: [{ id: 'a', kind: 'count', max: { setting: 'x' }, why: 'w' }] }), /setting "x"/);
  assert.match(bad({ rules: [base.rules[0], base.rules[0]] }), /two rules/);
  assert.match(bad({ fields: { ...base.fields, verdict: { type: 'choice', about: 'v', values: ['compliant'] } } }), /reads as a ruling/);
  assert.match(bad({ fields: { ...base.fields, id: { type: 'text', about: 'x' } } }), /built in/);
  assert.match(bad({ fields: { ...base.fields, x: { type: 'text', about: 'x', requird: true } } }), /does not take requird/);
  assert.equal(Object.keys(RULE_KEYS).length, 11, 'a new rule kind is added to FORMAT and to the site page as well');
});

test('loading: a wrong, misnamed or repeated description is reported and never used', () => {
  const plugins = temp();
  const plug = (name, files) => {
    put(plugins, `${name}/.claude-plugin/plugin.json`, { name });
    for (const [f, d] of Object.entries(files)) put(plugins, `${name}/registers/${f}`, d);
  };
  plug('one', { 'tech-debt.json': load('tech-debt') });
  plug('two', { 'tech-debt.json': load('tech-debt'), 'rights.json': load('asset-rights'), 'broken.json': '{' });
  const l = loadDescriptions({ pluginsDir: plugins, enabled: null });
  assert.deepEqual([...l.registers.keys()], [], 'two plugins describe tech-debt, so neither is used');
  assert.deepEqual(l.problems.map((p) => p.id ?? path.basename(p.file)).sort(), ['broken', 'rights', 'tech-debt']);
  assert.equal(loadDescriptions({ pluginsDir: plugins, enabled: new Set(['two']) }).registers.get('tech-debt').plugin, 'two');
  assert.match(checkRegister('rights', { root: temp(), loaded: l }).unmeasured[0], /description cannot be used/);
});

test('the command: result, line, notice, and the limit read from the project configuration', () => {
  const plugins = temp();
  put(plugins, 'one/.claude-plugin/plugin.json', { name: 'one' });
  put(plugins, 'one/registers/tech-debt.json', { ...load('tech-debt'), regulated: ['legal-advice'] });
  put(plugins, 'one/registers/asset-rights.json', load('asset-rights'));
  const root = temp();
  const cli = (...args) => {
    const r = spawnSync(process.execPath, [CLI, 'register', ...args, '--plugins-dir', plugins], { cwd: root, encoding: 'utf8', env: { ...process.env, EMBERDOOR_PROJECT_DIR: root } });
    return { code: r.status, out: r.stdout, err: r.stderr };
  };
  assert.equal(cli('check').code, 2, 'a project that keeps nothing was not measured');
  assert.match(cli('check', 'tech-debt').out, /does not keep it yet/);
  assert.equal(cli('check', 'nothing').code, 2);
  assert.equal(cli('check', '--on').code, 2);
  assert.equal(cli('chekc').code, 2);
  assert.equal(cli('list').code, 0);
  assert.match(cli('show', 'tech-debt').out, /Notice: Draft for review by a qualified lawyer/);

  const example = cli('example', 'tech-debt');
  assert.equal(example.code, 0);
  put(root, '.emberdoor/registers/tech-debt.json', example.out);
  const missing = cli('check', 'tech-debt');
  assert.equal(missing.code, 1);
  assert.match(missing.out, /^\.emberdoor\/registers\/tech-debt\.json:4 {2}debt-1 {2}evidence {2}evidence-missing: src\/orders\/retry\.js is not in the project$/m);
  put(root, 'src/orders/retry.js', '');
  const clean = cli('check');
  assert.equal(clean.code, 0);
  assert.match(clean.out, /1 row, 0 findings -> every rule holds\nA clean check says .*\nNotice: Draft/);
  assert.equal(cli('check', 'tech-debt', '--on', '2099-02-01').code, 1);
  assert.equal(cli('check', 'tech-debt', '--on', 'soon').code, 2);

  put(root, 'assets/hero.png', 'x');
  put(root, '.emberdoor/registers/asset-rights.csv', cli('example', 'asset-rights', '--csv').out);
  assert.match(cli('check', 'asset-rights').out, /Which files need a rights row\?/);
  put(root, '.emberdoor/config.json', { marketing: { assetFiles: ['assets/*.png'] } });
  const both = cli('check', '--json');
  assert.equal(both.code, 0, both.out);
  assert.deepEqual(JSON.parse(both.out).map((r) => [r.id, r.code]), [['asset-rights', 0], ['tech-debt', 0]]);
  put(root, '.emberdoor/registers/tech-debt.csv', 'id');
  assert.match(cli('check', 'tech-debt').out, /both tech-debt\.json and tech-debt\.csv exist/);
});

test('one name in two forms of the same letters is one person', () => {
  const d = desc({ a: { type: 'person' }, b: { type: 'person' } }, [{ kind: 'compare', field: 'a', is: '!=', than: { field: 'b' } }]);
  assert.equal(run(d, [{ id: 'r', a: 'Nicol\u00f2', b: 'Nicolo\u0300' }]).code, 1);
});

test('too many files to look through is not a pass', async () => {
  const { MAX_WALK } = await import('../lib/check-kinds.mjs');
  assert.ok(MAX_WALK > 0);
  const root = temp();
  for (let i = 0; i < 6; i += 1) put(root, `assets/${i}.png`, 'x');
  const d = load('asset-rights');
  const r = checkRows(d, [{ ...d.example[0], file: 'assets' }], { on: ON, root, settings: { assetFiles: ['assets/*.png'] }, maxWalk: 3 });
  assert.equal(r.code, 2);
  assert.match(r.unmeasured.join(), /too many files/);
});

test('today is the day where the person is', () => assert.equal(today(new Date(2026, 11, 25, 0, 30)), '2026-12-25'));

test('a rule that is advice is told and changes no result; the example of a register must follow it all the same', () => {
  const rule = { kind: 'need', when: { kind: 'a' }, fields: ['page'] };
  const fields = { kind: { type: 'text' }, page: { type: 'text' } };
  const d = desc(fields, [{ ...rule, advice: true }]);
  const r = run(d, [{ id: 'one', kind: 'a' }]);
  assert.equal(r.code, 0);
  assert.deepEqual([r.findings.length, r.advice.length, r.advice[0].rule], [0, 1, 'rule-a']);
  assert.equal(run(d, [{ id: 'one', kind: 'b' }]).advice, undefined);
  assert.equal(run(desc(fields, [rule]), [{ id: 'one', kind: 'a' }]).code, 1);
  assert.equal(checkExample({ ...d, example: [{ id: 'x', kind: 'a' }] }).length, 1);
  assert.match(descriptionProblems({ ...d, rules: [{ ...d.rules[0], advice: 'yes' }] }).join(), /advice/);
  const [plugins, root] = [temp(), temp()];
  put(plugins, 'one/.claude-plugin/plugin.json', { name: 'one' });
  put(plugins, 'one/registers/sample.json', d);
  put(root, '.emberdoor/registers/sample.json', { register: 'sample', rows: [{ id: 'one', kind: 'a' }] });
  const cli = spawnSync(process.execPath, [CLI, 'register', 'check', 'sample', '--plugins-dir', plugins], { cwd: root, encoding: 'utf8', env: { ...process.env, EMBERDOOR_PROJECT_DIR: root } });
  assert.equal(cli.status, 0, cli.stderr);
  assert.match(cli.stdout, /advice, not a finding yet: .*rule-a/);
});
