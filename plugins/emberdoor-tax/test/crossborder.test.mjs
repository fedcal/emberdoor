/** REQ-CONS-FIN-025, criterion 1: facts about other countries, with open questions that are no mistakes. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'crossborder-facts-check.mjs');
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'crossborder-'));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

let n = 0;
function check(rows, ...args) {
  const root = path.join(tmp, `c${n += 1}`);
  fs.mkdirSync(path.join(root, '.emberdoor', 'registers'), { recursive: true });
  if (rows) fs.writeFileSync(path.join(root, '.emberdoor', 'registers', 'cross-border-facts.json'), JSON.stringify({ register: 'cross-border-facts', rows }));
  const r = spawnSync(process.execPath, [SCRIPT, '--root', root, '--on', '2027-01-20', '--json', ...args], { encoding: 'utf8', timeout: 30_000 });
  return { code: r.status, ...JSON.parse(r.stdout) };
}
const TOPICS = ['staff', 'servers', 'stock', 'customers', 'contracts', 'entities', 'residence'];
const fact = (topic, more) => ({ id: `xx-${topic}`, country: 'XX', topic, answered: true, fact: 'None', source: 'https://example.com/list', saidBy: 'Ada Example', ...more });
const ALL = TOPICS.map((t) => fact(t));

test('every question answered for a country: 0 and complete', () => {
  const r = check(ALL);
  assert.deepEqual([r.code, r.status, r.undetermined], [0, 'complete', []], JSON.stringify(r));
});

test('"where are staff located" is unanswered: undetermined with an ask, status review, exit 0', () => {
  const r = check(ALL.map((x) => (x.topic === 'staff' ? { id: x.id, country: 'XX', topic: 'staff', answered: false } : x)));
  assert.deepEqual([r.code, r.status, r.undetermined.length], [0, 'review', 1]);
  assert.equal(r.undetermined[0].state, 'undetermined');
  assert.match(r.undetermined[0].ask, /^ask: XX: where are staff located/);
});

test('a question nobody wrote down is asked too, for each country', () => {
  assert.equal(check([...ALL, fact('customers', { id: 'yy', country: 'YY' })]).undetermined.length, TOPICS.length - 1);
});

test('no register, an empty one, or an option that is not known: 2', () => {
  assert.equal(check(null).code, 2);
  assert.equal(check([]).code, 2);
  assert.equal(check(ALL, '--all').code, 2);
});

test('an answer with no document or nobody who gave it: 1', () => {
  for (const key of ['source', 'fact', 'saidBy']) assert.equal(check(ALL.map((x) => (x.topic === 'staff' ? { ...x, [key]: undefined } : x))).code, 1, key);
});

/** A project with the register for `countries` and, per wave, the signals that were written. */
function wave(countries, waves = {}, ...args) {
  const root = path.join(tmp, `w${n += 1}`);
  const put = (rel, doc) => { const file = path.join(root, '.emberdoor', rel); fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, typeof doc === 'string' ? doc : JSON.stringify(doc)); };
  put('registers/cross-border-facts.json', { register: 'cross-border-facts', rows: countries.map((country) => fact('customers', { id: `c-${country}`, country })) });
  put('blackboard/now/tax-position-analyst.json', {});
  for (const [name, doc] of Object.entries(waves)) put(`blackboard/${name}/tax-position-analyst.signals.json`, doc);
  const r = spawnSync(process.execPath, [SCRIPT, '--root', root, '--on', '2027-01-20', ...(args.length ? args : ['--wave', 'now'])], { encoding: 'utf8', timeout: 30_000 });
  return { code: r.status, out: r.stdout };
}
const signalsFor = (...countries) => JSON.parse(wave(countries, {}, '--signals').out);

test('025.2: a new country keeps the wave open until a signal.v1 to the legal side names it', () => {
  const silent = wave(['XX']);
  assert.equal(silent.code, 1, silent.out);
  assert.match(silent.out, /cannot close: no signal tells emberdoor-legal about XX/);
  const [signal, ...more] = signalsFor('XX');
  assert.deepEqual([signal.schema, signal.suggestedOwner, more], ['signal.v1', 'emberdoor-legal', []]);
  assert.equal(wave(['XX'], { now: [signal] }).code, 0);
});

test('a country told in an earlier wave is not new, and one added after it is', () => {
  const before = { before: signalsFor('XX') };
  assert.equal(wave(['XX'], before).code, 0);
  const r = wave(['XX', 'YY'], before);
  assert.equal(r.code, 1);
  assert.match(r.out, /about YY/);
  assert.doesNotMatch(r.out, /about XX/);
});

test('a signal to somebody else, or one that breaks its contract, tells nobody', () => {
  const [signal] = signalsFor('XX');
  for (const change of [{ suggestedOwner: 'emberdoor-deals' }, { asksFor: 'Look at it.' }, { evidence: [] }]) assert.equal(wave(['XX'], { now: [{ ...signal, ...change }] }).code, 1, JSON.stringify(change));
});

test('signals nobody can read, a wave that is not there, or no register: 2', () => {
  assert.equal(wave(['XX'], { now: '{' }).code, 2);
  assert.equal(wave(['XX'], {}, '--wave', 'later').code, 2);
  assert.equal(wave(['XX'], {}, '--wave', '../now').code, 2);
  assert.equal(check(null, '--wave', 'now').code, 2);
});

test('025.4: a position memo that states a rate with no source is refused, and passes once the rate names it', () => {
  const root = path.join(tmp, 'memo');
  fs.mkdirSync(path.join(root, '.git'), { recursive: true });
  const core = path.join(path.dirname(SCRIPT), '..', '..', 'emberdoor-core', 'scripts', 'dated-values-check.mjs');
  fs.writeFileSync(path.join(root, 'sources.json'), JSON.stringify([{ id: 'rate', publisher: 'Example authority', url: 'https://example.org/rates', retrieved: '2027-01-02', expires: '2099-12-31' }]));
  const memo = (text) => {
    fs.writeFileSync(path.join(root, 'memo.md'), `# Course sold abroad\n\n${text}\n`);
    return spawnSync(process.execPath, [core, 'memo.md', '--sources', 'sources.json', '--on', '2027-01-20'], { cwd: root, encoding: 'utf8', timeout: 30_000, env: { ...process.env, CLAUDE_PROJECT_DIR: root } });
  };
  const bare = memo('The rate there is 10%.');
  assert.equal(bare.status, 1, bare.stdout + bare.stderr);
  const sourced = memo('The rate there is 10% [src:rate].');
  assert.equal(sourced.status, 0, sourced.stdout + sourced.stderr);
});

test('forty countries fit in what one agent may send in a wave', () => {
  const many = Array.from({ length: 40 }, (_, i) => `${String.fromCharCode(65 + Math.floor(i / 26))}${String.fromCharCode(65 + (i % 26))}`);
  const signals = signalsFor(...many);
  assert.equal(signals.length, 2);
  assert.equal(wave(many, { now: signals }).code, 0);
});

test('no answer says where a tax is due', () => {
  assert.match(check(ALL).boundary, /does not say that a tax is due or not due/);
});

const REPO = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
test('finance, accounting and tax: each role agent has a reason, and the never line is on both pages', { skip: !fs.existsSync(path.join(REPO, 'site')) && 'an installed copy' }, () => {
  const read = (...parts) => fs.readFileSync(path.join(REPO, ...parts), 'utf8');
  const { departments } = JSON.parse(read('plugins', 'emberdoor-core', 'data', 'departments.json'));
  for (const [id, never] of [['emberdoor-accounting', /never issues financial statements/i], ['emberdoor-economics', /never says that a company is solvent or insolvent/i], ['emberdoor-tax', /never says that a tax is due/i]]) {
    const { roles } = departments.find((d) => d.id === id);
    assert.ok(roles.length, id);
    for (const r of roles) {
      assert.ok(r.reason.length > 20, r.agent);
      assert.ok(fs.existsSync(path.join(REPO, 'plugins', id, 'agents', `${r.agent.split(':')[1]}.md`)), r.agent);
    }
    const page = read('site', 'src', 'content', 'docs', 'en', 'plugins', `${id.replace('emberdoor-', '')}.md`);
    const limits = read('site', 'src', 'content', 'docs', 'en', 'start', 'limits.md');
    for (const text of [page, limits]) assert.match(text.replace(/\s+/g, ' '), never, id);
    assert.ok(limits.includes(`(\`${id}\`)`), id);
  }
});
