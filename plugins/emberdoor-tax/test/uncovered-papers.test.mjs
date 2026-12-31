/** REQ-CONS-FIN-025: where a country has no tax pack, a paper closes only with dated sources, marked as unread, and the yes of a person. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { packReasons, sourceLine, yesQuestion } from '../lib/uncovered-papers.mjs';

const PLUGIN = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const core = (file) => import(new URL(`file://${path.join(PLUGIN, '..', 'emberdoor-core', 'lib', file)}`));
const { decide, queue } = await core('decisions.mjs');
const { evaluateGate } = await core('playbook-gates.mjs');
const tmp = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'uncovered-')));
after(() => fs.rmSync(tmp, { recursive: true, force: true }));

const ON = '2026-12-20';
const NOW = new Date(2026, 11, 20, 11, 0);
const RATE = { id: 'rate', publisher: 'Example authority', url: 'https://example.org/rates', retrieved: '2026-12-02', expires: '2099-12-31' };
const PAPER = 'notes/course.md';
const MARKED = `# Course sold abroad\n\nThe rate there is 10% [src:rate].\n\n${sourceLine(RATE)}\n`;
const fact = (country) => ({ id: `c-${country}`, country, topic: 'customers', answered: true, fact: 'One company', source: 'https://example.com/list', saidBy: 'Ada Example' });

let n = 0;
/** A project with facts about `countries` and a paper that the analyst hands over in the wave `now`. */
function project({ countries = ['XX'], text = MARKED, sources = [RATE], artifacts = [PAPER], agent = 'tax-position-analyst' } = {}) {
  const root = path.join(tmp, `u${n += 1}`);
  const put = (rel, doc) => { const f = path.join(root, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, typeof doc === 'string' ? doc : JSON.stringify(doc)); };
  put('.claude/settings.json', { enabledPlugins: { 'emberdoor-tax@emberdoor': true, 'emberdoor-accounting@emberdoor': true } });
  if (countries.length) put('.emberdoor/registers/cross-border-facts.json', { register: 'cross-border-facts', rows: countries.map(fact) });
  put('.emberdoor/blackboard/now/tax-position-analyst.json', { schema: 'handoff.v2', producedBy: agent, to: ['emberdoor-orchestrator'], wave: 'now', status: 'complete', artifacts: artifacts.map((p) => ({ path: p })), summary: 'The paper is there.' });
  if (text !== null) put(PAPER, text);
  if (sources) put(`${PAPER}.sources.json`, sources);
  const check = (...args) => {
    const r = spawnSync(process.execPath, [path.join(PLUGIN, 'scripts', 'uncovered-papers-check.mjs'), '--root', root, '--on', ON, ...(args.length ? args : ['--wave', 'now'])], { cwd: root, encoding: 'utf8', timeout: 30_000 });
    return { code: r.status, out: r.stdout + r.stderr };
  };
  const ask = (question = yesQuestion(countries)) => put('.emberdoor/registers/sign-offs.json', { register: 'sign-offs', rows: [{ id: 'course', file: PAPER, question, reader: 'a tax professional there', preparedBy: 'tax-position-analyst', askedOn: '2026-12-19' }] });
  const answer = async (choose = 'sign', more = {}) => {
    const { id } = queue(root, ON).items.find((i) => i.kind === 'sign-off');
    const r = await decide(root, id, { choose, by: 'Ada Example', ...(choose === 'refuse' ? { reason: 'Nobody will.' } : {}) }, { interactive: true, now: NOW, ask: async () => id, ...more });
    return r.code;
  };
  return { root, put, check, ask, answer };
}
const signed = async (options) => { const p = project(options); p.ask(); assert.equal(await p.answer(), 0); return p; };

test('dated sources, marked as unread, and the yes of a person: the wave may close', async () => {
  const r = (await signed()).check();
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /No tax pack in use covers XX\. Papers handed over: notes\/course\.md/);
});

test('without the yes it may not, whatever the words of the paper: the text is never judged', () => {
  const said = ['The rate there is nineteen per cent.', 'There is no VAT on courses sold to companies there.', 'Nothing to report.', 'Dort f\u00e4llt keine Steuer an.'];
  for (const text of said) {
    const p = project({ text: `# Course\n\n${text}\n`, sources: [] });
    const silent = p.check();
    assert.equal(silent.code, 1, text);
    assert.match(silent.out, /no-yes-of-the-person: nobody was asked/);
    p.ask();
    assert.match(p.check().out, /the answer of the person is "waiting": they give it in a terminal of their own/);
  }
});

test('a no, another question, or a paper changed after the yes: it may not', async () => {
  const refused = project();
  refused.ask();
  assert.equal(await refused.answer('refuse'), 0);
  assert.match(refused.check().out, /"refused"/);
  const other = project();
  other.ask('May we publish this?');
  assert.equal(await other.answer(), 0);
  assert.equal(other.check().code, 1);
  const changed = await signed();
  changed.put(PAPER, `${MARKED}\nThere is no tax at all.\n`);
  assert.match(changed.check().out, /"changed"/);
});

test('a second country without a pack asks again: the yes was about the first', async () => {
  const p = await signed();
  p.put('.emberdoor/registers/cross-border-facts.json', { register: 'cross-border-facts', rows: ['XX', 'YY'].map(fact) });
  assert.equal(p.check().code, 1);
});

test('an agent cannot give the yes: with no terminal nothing is recorded', async () => {
  const p = project();
  p.ask();
  assert.equal(await p.answer('sign', { interactive: false }), 2);
  assert.equal(p.check().code, 1);
});

test('a value with no source, a source with no address or day, and one not marked as unread are each a finding, also after the yes', async () => {
  const cases = [
    [{ text: 'The rate there is 10%.\n', sources: [] }, /value-without-source: .*10%: no source beside it/],
    [{ sources: null }, /no-list-of-sources: .*course\.md\.sources\.json/],
    [{ text: 'The rate there is 10% [src:rate].\n' }, /source-not-marked: .*no professional has read it\. Add this line: - Example authority, https:\/\/example\.org\/rates, read on 2026-12-02/],
    [{ sources: [{ ...RATE, url: 'my notes' }] }, /the source rate has no web address/],
    [{ sources: [{ ...RATE, url: 'https://localhost' }] }, /has no web address/],
    [{ sources: [{ ...RATE, retrieved: '2026-02-30' }] }, /does not say on which day it was read/],
    [{ sources: [{ ...RATE, retrieved: '2026-12-21' }] }, /does not say on which day it was read/],
    [{ sources: [RATE, { ...RATE, id: 'other', url: undefined }] }, /the source other has no web address/],
  ];
  for (const [options, wanted] of cases) {
    const r = (await signed(options)).check();
    assert.equal(r.code, 1, JSON.stringify(options) + r.out);
    assert.match(r.out, wanted);
  }
});

test('with a pack for every country nothing more is asked; a country of a union needs its own', () => {
  assert.equal(project({ countries: ['IT', 'GB'], sources: null }).check().code, 0);
  assert.equal(project({ countries: ['FR'] }).check().code, 1);
  const off = project({ countries: ['IT'] });
  off.put('.claude/settings.json', { enabledPlugins: { 'emberdoor-tax@emberdoor': true, 'emberdoor-accounting@emberdoor': false } });
  assert.equal(off.check().code, 1, 'the pack of a plugin that is off checks nothing');
});

test('held although a pack exists: the first line says whether it is off or old, and the way out; the yes ends it', async () => {
  const first = (r) => r.out.split('\n')[0];
  const LATE = ['--wave', 'now', '--on', '2030-01-02'];
  const p = project({ countries: ['IT', 'GB'] });
  p.put('.claude/settings.json', { enabledPlugins: { 'emberdoor-tax@emberdoor': true, 'emberdoor-accounting@emberdoor': false } });
  assert.match(first(p.check()), /^GB, IT {2}pack-not-in-use: emberdoor-accounting has the tax pack and is not on\. Turn on emberdoor-accounting; or .*emberdoor decide/);
  assert.match(first(p.check(...LATE)), /is not on, and the pack .* had to be read again by \d{4}-\d\d-\d\d, so turning it on is not enough/);
  const { why } = evaluateGate(p.root, { scope_is_bounded: true }, 'now').find((r) => r.key === 'a_professional_will_read_uncovered_papers');
  assert.match(why, /Turn on emberdoor-accounting; or .*emberdoor decide/, 'whoever runs the waves reads it too');
  p.ask(yesQuestion(['GB', 'IT']));
  assert.equal(await p.answer(), 0);
  const ended = p.check();
  assert.equal(ended.code, 0, ended.out);
  const old = project({ countries: ['IT'] });
  assert.equal(old.check().code, 0);
  assert.match(first(old.check(...LATE)), /^IT {2}pack-not-in-use: the pack tax\/\S+ had to be read again by \d{4}-\d\d-\d\d, so it checks nothing\. .*emberdoor decide/);
  assert.doesNotMatch(first(old.check(...LATE)), /not on/);
  assert.doesNotMatch(project().check().out, /pack-not-in-use/, 'nobody wrote a pack for that country: there is nothing to turn on');
  const none = { packs: [], problems: [] };
  assert.match(packReasons(['IT'], { on: ON, loaded: none, installed: none })[0].message, /^no tax pack is installed here\. Install emberdoor-accounting/);
});

test('the country counts also when only a position or a figure names it', () => {
  const row = { id: 'p', treatment: 'Invoiced without tax', country: 'XX', tax: 'Example tax', period: '2026', facts: ['notes/course.md'], authority: { title: 'Example', url: 'https://example.com/a', checkedOn: '2026-12-02' }, uncertainty: 'not-determined', question: 'Was it right?', state: 'to-ask' };
  const p = project({ countries: [] });
  assert.equal(p.check().code, 0);
  p.put('.emberdoor/registers/tax-positions.json', { register: 'tax-positions', rows: [row] });
  assert.equal(p.check().code, 1);
});

test('what cannot be read is 2: the wave, a register, a hand-over, a paper, its sources', () => {
  assert.equal(project().check('--wave', 'later').code, 2);
  assert.equal(project().check('--wave', '../now').code, 2);
  assert.equal(project().check('--json').code, 2);
  assert.equal(project({ text: null }).check().code, 2);
  assert.equal(project({ artifacts: ['../secret.md'] }).check().code, 2);
  for (const [rel, doc] of [['.emberdoor/registers/tax-figures.json', '{'], ['.emberdoor/registers/tax-positions.json', { register: 'tax-positions', rows: [{ id: 'p', country: 'France' }] }], ['.emberdoor/blackboard/now/other.json', '{'], [`${PAPER}.sources.json`, '{'], [`${PAPER}.sources.json`, { a: 1 }]]) {
    const p = project();
    p.put(rel, doc);
    assert.equal(p.check().code, 2, `${rel} ${JSON.stringify(doc)}`);
  }
});

test('registers are no papers, and the hand-over of another department is not ours', () => {
  assert.equal(project({ artifacts: ['.emberdoor/registers/cross-border-facts.json'] }).check().code, 0);
  assert.equal(project({ artifacts: ['.emberdoor/blackboard/now/course.md'] }).check().code, 0, 'a limit that the page declares');
  assert.equal(project({ agent: 'technical-writer' }).check().code, 0);
  assert.equal(project({ agent: 'emberdoor-tax:tax-compliance-preparer' }).check().code, 1);
});

test('025.2 in every wave: a plan that names neither key does not close with a new country or an uncovered paper', async () => {
  const states = (p, gate = { scope_is_bounded: true }) => Object.fromEntries(evaluateGate(p.root, gate, 'now').map((r) => [r.key, r.state]));
  const p = await signed();
  assert.deepEqual([states(p).legal_knows_every_new_country, states(p).a_professional_will_read_uncovered_papers], ['fail', 'pass']);
  assert.equal(states(p, { scope_is_bounded: true, legal_knows_every_new_country: false }).legal_knows_every_new_country, 'fail', 'a plan cannot switch it off');
  const { stdout } = spawnSync(process.execPath, [path.join(PLUGIN, 'scripts', 'crossborder-facts-check.mjs'), '--root', p.root, '--on', ON, '--signals'], { encoding: 'utf8', timeout: 30_000 });
  p.put('.emberdoor/blackboard/now/tax-position-analyst.signals.json', stdout);
  assert.equal(states(p).legal_knows_every_new_country, 'pass');
  assert.equal(states(project()).a_professional_will_read_uncovered_papers, 'fail');
  assert.deepEqual(Object.keys(states(project({ countries: [] }))), ['scope_is_bounded'], 'a project with no such register is asked nothing');
  assert.deepEqual(states(p, {}), {}, 'an empty gate stays empty, and the script says so');
});
