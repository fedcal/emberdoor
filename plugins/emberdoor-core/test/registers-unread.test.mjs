/** A register check passes only when every row, file and register it names was read and compared. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { after, test } from 'node:test';

import { checkRegister, loadDescriptions } from '../lib/registers.mjs';
import { CLI, cleanUp, put, temp } from './helpers/decision-project.mjs';

after(cleanUp);
const ON = '2026-12-24';
const desc = (id, fields, rules = [], more = {}) => ({
  format: 'register.1', id, title: id, purpose: 'p', boundary: 'b', requirements: ['REQ-X'], ...more,
  fields: Object.fromEntries(Object.entries(fields).map(([k, v]) => [k, { about: k, ...v }])),
  rules: rules.map((r, i) => ({ id: `rule-${String.fromCharCode(97 + i)}`, why: 'because', ...r })), example: [{ id: 'x' }],
});
const plugin = (dir, name, ...ds) => { put(dir, `${name}/.claude-plugin/plugin.json`, { name }); for (const d of ds) put(dir, `${name}/registers/${d.id}.json`, d); };
function setup(...ds) { const plugins = temp('plg-'); plugin(plugins, 'one', ...ds); const root = temp('reg-'); fs.mkdirSync(path.join(root, '.emberdoor')); return { plugins, root }; }
const cli = ({ root, plugins }, ...args) => {
  const r = spawnSync(process.execPath, [CLI, 'register', ...args, '--plugins-dir', plugins], { cwd: root, encoding: 'utf8', timeout: 20_000, env: { ...process.env, EMBERDOOR_PROJECT_DIR: root } });
  return { code: r.status, all: r.stdout + r.stderr, out: r.stdout };
};
const keep = (s, id, rows, more = {}) => put(s.root, `.emberdoor/registers/${id}.json`, { register: id, rows, ...more });
const ob = desc('obligations', { due: { type: 'date' }, owner: { type: 'person' }, hours: { type: 'number' } }, [{ kind: 'due', field: 'due' }]);

test('H3: a file beside the registers that nobody read is named, and the answer is 2', () => {
  for (const name of ['Obligations2.json', 'tax_dates.csv', 'obligations.CSV', 'dates.xlsx', 'old/obligations.json']) {
    const s = setup(ob);
    keep(s, 'obligations', [{ id: 'a' }]);
    assert.equal(cli(s, 'check').code, 0);
    if (name === 'obligations.CSV') fs.rmSync(path.join(s.root, '.emberdoor/registers/obligations.json'));
    put(s.root, `.emberdoor/registers/${name}`, 'x');
    const r = cli(s, 'check');
    assert.equal(r.code, 2, name);
    assert.ok(r.all.includes(name.split('/')[0]), name);
    assert.equal(cli(s, 'check', '--json').code, 2);
  }
  const s = setup(ob);
  keep(s, 'obligations', [{ id: 'a' }]);
  put(s.root, '.emberdoor/registers/README.md', 'x');
  put(s.root, '.emberdoor/registers/.DS_Store', 'x');
  assert.equal(cli(s, 'check').code, 0, 'a readme is not a register');
});

test('H3: a finding in one of several registers is the answer, also beside an empty one', () => {
  const s = setup(ob, desc('zeta', { a: { type: 'text' } }));
  keep(s, 'obligations', [{ id: 'a', due: '2026-01-01' }]);
  keep(s, 'zeta', [{ id: 'a' }]);
  assert.equal(cli(s, 'check', '--on', ON).code, 1);
  keep(s, 'zeta', []);
  assert.equal(cli(s, 'check', '--on', ON).code, 1);
  assert.match(cli(s, 'check', '--on', ON).out, /zeta: 0 rows[^\n]*COULD NOT MEASURE/);
  keep(s, 'obligations', []);
  assert.equal(cli(s, 'check', '--on', ON).code, 2);
});

test('H3: every glob of a files rule must match something', { skip: process.platform === 'win32' }, () => {
  const files = desc('rooms', { file: { type: 'path' } }, [{ kind: 'files', match: { setting: 'where' }, field: 'file' }], { settings: { where: { key: 'one.where', type: 'list', ask: 'Which files?' } } });
  const s = setup(files);
  put(s.root, 'a/x.pdf', 'x');
  keep(s, 'rooms', [{ id: 'x', file: 'a/x.pdf' }]);
  const check = (...where) => { put(s.root, '.emberdoor/config.json', { one: { where } }); return cli(s, 'check', 'rooms'); };
  assert.equal(check('a/*.pdf').code, 0);
  for (const bad of ['b/*.pdf', 'a/*.PDF', '/a/*.pdf', '../a/*.pdf']) {
    const r = check('a/*.pdf', bad);
    assert.equal(r.code, 2, bad);
    assert.ok(r.all.includes(bad));
  }
  put(s.root, 'elsewhere/y.pdf', 'y');
  fs.symlinkSync(path.join(s.root, 'elsewhere/y.pdf'), path.join(s.root, 'a/link.pdf'));
  assert.equal(check('a/*.pdf').code, 2, 'a linked file is not compared, so it is said');
  fs.rmSync(path.join(s.root, 'a/link.pdf'));
  fs.symlinkSync(path.join(s.root, 'elsewhere'), path.join(s.root, 'a/more'));
  assert.equal(check('a/*.pdf').code, 0, 'a glob that cannot reach into the folder does not need it');
  assert.equal(check('a/**/*.pdf').code, 2);
  fs.rmSync(path.join(s.root, 'a/more'));
  if (process.getuid() === 0) return;
  put(s.root, 'a/shut/z.pdf', 'z');
  fs.chmodSync(path.join(s.root, 'a/shut'), 0);
  const shut = check('a/**/*.pdf');
  fs.chmodSync(path.join(s.root, 'a/shut'), 0o755);
  assert.equal(shut.code, 2);
});

test('H3: covered by a register that is empty and does not say why is not covered', () => {
  const s = setup(desc('landscape', { life: { type: 'text' } }), desc('services', { system: { type: 'ref', to: 'landscape' } }, [{ kind: 'covered', register: 'landscape', field: 'system' }]));
  keep(s, 'services', [{ id: 'a' }]);
  keep(s, 'landscape', []);
  assert.equal(cli(s, 'check', 'services').code, 2);
  keep(s, 'landscape', [], { emptyBecause: 'we run nothing yet' });
  assert.equal(cli(s, 'check', 'services').code, 0);
  put(s.root, '.emberdoor/registers/landscape.json', '{');
  assert.equal(cli(s, 'check', 'services').code, 2);
});

test('H3: two plugins that describe one id: neither is used, both are named', () => {
  const s = setup({ ...ob, rules: [] });
  plugin(s.plugins, 'two', ob);
  keep(s, 'obligations', [{ id: 'a', due: '2020-01-01' }]);
  const r = cli(s, 'check', 'obligations');
  assert.equal(r.code, 2);
  assert.match(r.all, /one.*two|two.*one/);
  assert.equal(cli(s, 'list').code, 2);
});

test('H3: a spreadsheet column with a strange name loses nothing', () => {
  const s = setup(ob);
  const check = (csv) => { put(s.root, '.emberdoor/registers/obligations.csv', csv); return cli(s, 'check', 'obligations'); };
  for (const col of ['__proto__', '__proto__.owner', 'constructor']) {
    const r = check(`id,${col}\na,x`);
    assert.equal(r.code, 1, col);
    assert.match(r.all, /unknown-field/);
  }
  for (const head of ['id,owner,owner.', 'id,owner,owner.x', 'id,owner.,due']) assert.equal(check(`${head}\na,x,y`).code, 2, head);
});

test('H3: a description that cannot be used, or a folder of them nobody may open, is said by list', () => {
  const s = setup(ob, { ...ob, id: 'wrong', format: 'x' });
  const r = cli(s, 'list');
  assert.equal(r.code, 2);
  assert.match(r.all, /not loaded/);
  if (process.platform === 'win32' || process.getuid() === 0) return;
  const t = setup(ob);
  plugin(t.plugins, 'two', desc('zeta', { a: { type: 'text' } }));
  fs.chmodSync(path.join(t.plugins, 'two/registers'), 0);
  const shut = cli(t, 'list');
  fs.chmodSync(path.join(t.plugins, 'two/registers'), 0o755);
  assert.equal(shut.code, 2);
});

test('a finding is the answer also when the names of some agents could not be read, and both are said', { skip: process.platform === 'win32' || process.getuid?.() === 0 }, () => {
  const s = setup(ob);
  const agents = path.join(s.plugins, 'two/agents');
  plugin(s.plugins, 'two');
  fs.mkdirSync(agents, { recursive: true });
  const check = (due) => {
    keep(s, 'obligations', [{ id: 'a', owner: 'Ada', due }]);
    fs.chmodSync(agents, 0);
    try { return cli(s, 'check', 'obligations', '--on', ON); } finally { fs.chmodSync(agents, 0o755); }
  };
  for (const [due, code] of [['2026-01-01', 1], ['2027-01-01', 2]]) {
    const r = check(due);
    assert.equal(r.code, code, r.all);
    assert.match(r.all, /names of the agents/);
  }
});

test('M4: in a sheet that writes 3,5 a point is not guessed', () => {
  const s = setup(ob);
  const check = (v) => { put(s.root, '.emberdoor/registers/obligations.csv', `id;hours\na;${v}`); return cli(s, 'check', 'obligations').code; };
  assert.deepEqual(['3,5', '12', '-1,25', '1.000', '12.500', '1.5'].map(check), [0, 0, 0, 1, 1, 1]);
});

test('M5: letters that cannot be read are not replaced in silence', () => {
  const s = setup(ob);
  put(s.root, '.emberdoor/registers/obligations.csv', Buffer.from('id;owner\na;Cal\xf2', 'latin1'));
  const r = cli(s, 'check', 'obligations');
  assert.equal(r.code, 2);
  assert.match(r.all, /UTF-8/);
});

test('M6: a slow pattern stops, and the answer is 2; a pattern cannot leave its own brackets', () => {
  const s = setup(desc('codes', { code: { type: 'text', pattern: '(a+)+' } }));
  keep(s, 'codes', [{ id: 'a', code: `${'a'.repeat(40)}!` }]);
  const t = Date.now();
  const r = cli(s, 'check', 'codes');
  assert.equal(r.code, 2);
  assert.ok(Date.now() - t < 10_000);
  keep(s, 'codes', [{ id: 'a', code: 'aaa' }]);
  assert.equal(cli(s, 'check', 'codes').code, 0);
  keep(s, 'codes', [{ id: 'a', code: 'a'.repeat(5000) }]);
  assert.equal(cli(s, 'check', 'codes').code, 1, 'a code longer than any code is a finding');
  assert.match(cli(setup(desc('codes', { code: { type: 'text', pattern: 'a)|(?:b' } })), 'list').all, /pattern/);
  assert.match(cli(setup(desc('codes', { code: { type: 'text', pattern: `a${'b'.repeat(300)}` } })), 'list').all, /pattern/);
});

test('M7: the day it was judged on, and why it is empty, are part of the answer', () => {
  const s = setup(ob);
  keep(s, 'obligations', [{ id: 'a', due: '2020-01-01' }]);
  const past = cli(s, 'check', 'obligations', '--on', '2019-06-01');
  assert.equal(past.code, 0);
  assert.match(past.out, /judged as if it were 2019-06-01/);
  assert.doesNotMatch(cli(s, 'check', 'obligations').out, /as if it were/);
  assert.equal(JSON.parse(cli(s, 'check', '--json', '--on', '2019-06-01').out)[0].on, '2019-06-01');
  keep(s, 'obligations', [], { emptyBecause: 'x' });
  const empty = cli(s, 'check', 'obligations');
  assert.match(empty.out, /empty because: x/);
  assert.equal(JSON.parse(cli(s, 'check', '--json').out)[0].emptyBecause, 'x');
  keep(s, 'obligations', [], { emptyBecause: true });
  assert.equal(cli(s, 'check', 'obligations').code, 2);
});

test('M7: a key written twice in one JSON object loses the first, so the file is refused', () => {
  const s = setup(ob);
  for (const text of [
    '{"register":"obligations","rows":[{"id":"a","due":"2020-01-01"}],"rows":[{"id":"b"}]}',
    '{"register":"obligations","rows":[{"id":"a","due":"2020-01-01","due":"2099-01-01"}]}',
    '{"register":"obligations","rows":[{"id":"a","due":"2020-01-01","\\u0064ue":"2099-01-01"}]}',
  ]) {
    put(s.root, '.emberdoor/registers/obligations.json', text);
    const r = cli(s, 'check', 'obligations');
    assert.equal(r.code, 2);
    assert.match(r.all, /twice/);
  }
  put(s.root, '.emberdoor/registers/obligations.json', '{"register":"obligations","rows":[{"id":"id","notes":"id: \\"id\\", {"},{"id":"b","notes":"id"}]}');
  assert.equal(cli(s, 'check', 'obligations').code, 0);
});

test('L6: an unreadable register does not print what is in it', { skip: process.platform === 'win32' }, () => {
  const s = setup(ob);
  fs.mkdirSync(path.join(s.root, '.emberdoor/registers'));
  fs.symlinkSync(put(s.root, 'secret.txt', 'hunter2-hunter2'), path.join(s.root, '.emberdoor/registers/obligations.json'));
  const r = cli(s, 'check', 'obligations');
  assert.equal(r.code, 2);
  assert.doesNotMatch(r.all, /hunter/);
});

test('M2: no text of a row reaches the terminal with a control or a direction character', () => {
  const s = setup(ob);
  const evil = '\u001b[1A\u001b[2K\u009b2J\u202e';
  keep(s, 'obligations', [{ id: `a${evil}`, due: '2020-01-01', [`x${evil}`]: 1, owner: `the user${evil}` }, { id: 'b', owner: `y${'z'.repeat(400)}`, due: `soon${evil}${'z'.repeat(400)}` }]);
  const r = cli(s, 'check', 'obligations');
  assert.equal(r.code, 1);
  assert.equal(/[\p{Cc}\p{Cf}]/u.test(r.all.replaceAll('\n', '')), false);
  assert.ok(r.all.split('\n').every((l) => l.length < 400), 'a long value is cut');
});

test('covered: a condition on a field the other register does not have is refused when both are loaded', () => {
  const plugins = temp('plg-');
  plugin(plugins, 'one', desc('landscape', { life: { type: 'choice', values: ['run'] } }), desc('services', { system: { type: 'ref', to: 'landscape' } }, [{ kind: 'covered', register: 'landscape', field: 'system', when: { lifecycle: 'run' } }]));
  const l = loadDescriptions({ pluginsDir: plugins, enabled: null });
  assert.deepEqual([...l.registers.keys()], ['landscape']);
  assert.match(l.problems[0].message, /lifecycle/);
  assert.equal(checkRegister('services', { root: temp(), loaded: l }).code, 2);
});

test('a permission that has ended stays ended for a day in the past; other dates are judged on the day asked', () => {
  const s = setup(desc('ports', { until: { type: 'date' }, state: { type: 'text' }, review: { type: 'date' } }, [
    { kind: 'due', field: 'until', permission: true },
    { kind: 'forbid', when: { state: 'accepted', until: { past: true } }, permission: true },
    { kind: 'due', field: 'review' },
  ]));
  const rules = (row, on) => { keep(s, 'ports', [{ id: 'a', ...row }]); return JSON.parse(cli(s, 'check', 'ports', '--json', '--on', on).out)[0].findings.map((f) => f.rule); };
  assert.deepEqual(rules({ until: '2020-01-01', state: 'accepted', review: '2020-01-01' }, '2019-06-01'), ['rule-a', 'rule-b']);
  assert.deepEqual(rules({ until: '2098-01-01', state: 'accepted' }, '2098-01-01'), [], 'on its last day');
  assert.deepEqual(rules({ until: '2098-01-01', state: 'accepted' }, '2098-01-02'), ['rule-a', 'rule-b'], 'a day to come, after its end');
  keep(s, 'ports', [{ id: 'a', until: '2020-01-01' }]);
  assert.match(cli(s, 'check', 'ports', '--on', '2019-06-01').out, /judged as if it were 2019-06-01, not today/);
});

test('a rule marked as a permission must hold a date that can pass', () => {
  const bad = (rule) => cli(setup(desc('ports', { until: { type: 'date' }, state: { type: 'text' } }, [rule])), 'list');
  assert.match(bad({ kind: 'due', field: 'until', permission: 'yes' }).all, /permission must be true/);
  assert.match(bad({ kind: 'forbid', when: { state: 'x' }, permission: true }).all, /permission needs a date that can be past/);
  assert.match(bad({ kind: 'need', when: { state: 'x' }, fields: ['until'], permission: true }).all, /does not take permission/);
});

test('every shipped rule about the end of a permission is marked as one', () => {
  const { registers } = loadDescriptions({ pluginsDir: path.resolve(import.meta.dirname, '..', '..'), enabled: null });
  const ends = { 'public-ports': 'exception-ended', vulnerabilities: 'acceptance-ended', 'asset-rights': 'used-after-expiry', 'test-authorisations': 'authorisation-expired', readiness: 'acceptance-expired' };
  for (const [id, rule] of Object.entries(ends)) assert.equal(registers.get(id).d.rules.find((r) => r.id === rule).permission, true, id);
});
