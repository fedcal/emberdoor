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
