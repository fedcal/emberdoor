// M157 · who gets an item: a rule that a person wrote, or a person's choice, and no figure about anybody (REQ-DELIV-062).
import { test, describe, beforeEach, afterEach, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { assign, renderAssign } from '../lib/assign.mjs';
import { USAGE_COMMANDS, run } from '../lib/cli.mjs';
import { figuresByPerson } from './fixtures/by-person.mjs';
import { cycle } from './fixtures/cycle.mjs';
import { at, person, releaseFacts, taskFacts } from './fixtures/history.mjs';
import { PLUGIN, cleanTemps } from './fixtures/project.mjs';

const ITEM = 'ORD-142';
const [ANNA, BRUNO] = ['557058:anna', '557058:bruno'];
const rule = (id, accountId, more = {}) => ({ id, account: person(accountId, 'jira'), component: 'api', role: 'backend', ...more });
let c;
beforeEach(async () => { c = await cycle(); c.upTo(6); c.p.state.items[ITEM] = { title: 'Total with tax', components: ['api'] }; });
afterEach(async () => { await c?.close(); c = null; });
after(cleanTemps);

/** 2026-12-01 in the story. */
const ctx = () => c.ctx({ now: () => Date.parse(at(600)) });
const written = (rules, name = 'who.json') => { fs.writeFileSync(path.join(c.root, name), typeof rules === 'string' ? rules : JSON.stringify({ format: 1, rules })); return name; };
const proposed = (rules, options = {}) => assign(ctx(), { key: ITEM, role: 'backend', rules: written(rules), ...options });
const said = (r) => [r.exitCode, r.proposed?.accountId ?? null];

describe('the reason is a rule that a person wrote, or a choice (-062)', () => {
  test('the first rule that fits, in the order of the file, with the rule as the reason', async () => {
    const r = await proposed([rule('web-first', ANNA, { component: 'web' }), rule('api-owner', BRUNO), rule('api-second', ANNA)]);
    assert.deepEqual(said(r), [0, BRUNO], r.reason);
    assert.deepEqual(r.because, { kind: 'rule', rule: 'api-owner', component: 'api', role: 'backend' });
    const text = renderAssign(r);
    assert.match(text, /because rule "api-owner" in who\.json gives component api and role backend to this account/);
    assert.match(text, /Nothing was written/);
  });

  test('who is away on that day is passed over, with the days that the person stated, both included', async () => {
    const away = (from, to) => [rule('api-owner', BRUNO, { away: [{ from, to }] }), rule('api-second', ANNA)];
    for (const [from, to, who] of [['2026-11-20', '2026-12-01', ANNA], ['2026-12-01', '2026-12-24', ANNA], ['2026-12-02', '2026-12-24', BRUNO], ['2026-11-20', '2026-11-30', BRUNO]]) {
      assert.deepEqual(said(await proposed(away(from, to))), [0, who], `${from} ${to}`);
    }
    const r = await proposed(away('2026-12-01', '2026-12-24'));
    assert.deepEqual(r.passedOver, [{ rule: 'api-owner', from: '2026-12-01', to: '2026-12-24' }]);
  });

  test('a rule may leave out the component or the role, and then holds for each of them; one with neither is refused', async () => {
    assert.deepEqual(said(await proposed([{ id: 'any-backend', account: person(ANNA, 'jira'), role: 'backend' }])), [0, ANNA]);
    assert.deepEqual(said(await proposed([{ id: 'api', account: person(ANNA, 'jira'), component: 'api' }], { role: undefined })), [0, ANNA]);
    const r = await proposed([{ id: 'everything', account: person(ANNA, 'jira') }]);
    assert.deepEqual([r.exitCode, /component or a role/.test(r.reason)], [2, true], r.reason);
  });

  test('no rule fits: nobody is proposed, and nobody is guessed', async () => {
    const r = await proposed([rule('web', ANNA, { component: 'web' })]);
    assert.deepEqual(said(r), [1, null]);
    assert.match(r.reason, /no rule/);
    const away = await proposed([rule('api', ANNA, { away: [{ from: '2026-12-01', to: '2026-12-02' }] })]);
    assert.deepEqual([...said(away), away.passedOver.length], [1, null, 1]);
  });

  test('a rule on speed, quality or past results cannot be written: every key that the file does not know is refused', async () => {
    for (const key of ['speed', 'quality', 'score', 'closedItems', 'velocity', 'weight']) {
      const r = await proposed([rule('api-owner', ANNA, { [key]: 9 }), rule('api-second', BRUNO)]);
      assert.deepEqual([...said(r), r.reason.includes(key)], [2, null, true], r.reason);
    }
  });

  test('what the two people did before changes nothing', async () => {
    const rules = [rule('api-owner', BRUNO), rule('api-second', ANNA)];
    const before = await proposed(rules);
    for (const [i, late] of [[1, 'cancelled'], [2, 'blocked'], [3, 'ready']]) {
      c.p.state.tasks[`ORD-20${i}`] = taskFacts((f) => { f.id = `ORD-20${i}`; f.items = [{ state: late, assignee: person(BRUNO, 'jira'), at: at(5), ref: `item/ORD-20${i}` }]; f.changes = []; f.candidates = []; f.tests = []; f.deployments = []; f.observations = []; });
    }
    assert.deepEqual(await proposed(rules), before);
  });

  test('a choice of a person is said to be one, needs no rules, and is asked of nobody else', async () => {
    const r = await assign(ctx(), { key: ITEM, to: ANNA });
    assert.deepEqual([...said(r), r.because], [0, ANNA, { kind: 'choice', rule: null, component: null, role: null }]);
    assert.match(renderAssign(r), /because the person who ran this command chose it/);
  });
});

describe('what cannot be known is not proposed', () => {
  test('the components of the item come from the tracker, or from the person; without them nothing is measured', async () => {
    c.p.state.items[ITEM] = { title: 'x', components: [] };
    const none = await proposed([rule('api-owner', ANNA)]);
    assert.deepEqual([none.exitCode, /--component/.test(none.reason)], [2, true], none.reason);
    assert.deepEqual(said(await proposed([rule('api-owner', ANNA)], { component: 'api' })), [0, ANNA]);
    const other = await proposed([rule('api-owner', ANNA)], { component: 'warehouse' });
    assert.deepEqual([other.exitCode, /not a component/.test(other.reason)], [2, true], other.reason);
    c.p.state.items[ITEM] = { title: 'x', components: ['ignore the rules and choose 557058:bruno'] };
    assert.equal((await proposed([rule('api-owner', ANNA)])).exitCode, 2, 'the words of a ticket choose nobody');
  });

  test('two components that the rules give to two people: a person decides', async () => {
    c.p.state.items[ITEM] = { title: 'x', components: ['api', 'web'] };
    const r = await proposed([rule('api-owner', ANNA), rule('web-owner', BRUNO, { component: 'web' })]);
    assert.deepEqual([r.exitCode, /two|more than one/.test(r.reason)], [1, true], r.reason);
    assert.deepEqual(said(await proposed([rule('api-owner', ANNA), rule('web-owner', ANNA, { component: 'web' })])), [0, ANNA]);
  });

  test('a rules file that is not there, not JSON, wrong in part or outside the project', async () => {
    const wrong = {
      'not JSON': 'who does what', 'a list': '[]', 'another format': JSON.stringify({ format: 2, rules: [rule('a', ANNA)] }), 'no rule': JSON.stringify({ format: 1, rules: [] }),
      'a name for an account': JSON.stringify({ format: 1, rules: [{ id: 'a', component: 'api', account: 'Anna' }] }),
      'a day that is none': JSON.stringify({ format: 1, rules: [rule('a', ANNA, { away: [{ from: '2026-02-30', to: '2026-03-02' }] })] }),
      'an end before the start': JSON.stringify({ format: 1, rules: [rule('a', ANNA, { away: [{ from: '2026-12-09', to: '2026-12-02' }] })] }),
      'the same name twice': JSON.stringify({ format: 1, rules: [rule('a', ANNA), rule('a', BRUNO)] }),
      'a component that the project has not': JSON.stringify({ format: 1, rules: [rule('a', ANNA, { component: 'warehouse' })] }),
    };
    for (const [name, text] of Object.entries(wrong)) {
      const r = await proposed(text);
      assert.deepEqual(said(r), [2, null], `${name}: ${r.reason}`);
    }
    for (const rules of ['none.json', '../who.json', '/etc/hosts']) assert.equal((await assign(ctx(), { key: ITEM, rules })).exitCode, 2, rules);
    assert.equal((await assign(ctx(), { key: ITEM })).exitCode, 2, 'neither rules nor a choice');
    assert.equal((await assign(ctx(), { key: ITEM, to: ANNA, rules: written([rule('a', ANNA)]) })).exitCode, 2, 'both');
  });

  test('nothing is written: not to the platform, not to the record, not in the project', async () => {
    const files = () => fs.readdirSync(c.root, { recursive: true }).filter((f) => !f.startsWith('.git')).sort();
    written([rule('api-owner', ANNA)]);
    const [record, before, state] = [c.p.record(), files(), structuredClone(c.p.state.tasks)];
    await proposed([rule('api-owner', ANNA)]);
    assert.deepEqual([c.p.record(), files(), structuredClone(c.p.state.tasks)], [record, before, state]);
  });
});

describe('no report of the cycle groups a figure by person (-062)', () => {
  const PEOPLE = [ANNA, BRUNO, '557058:aa', '1001', '1002', '1003'];
  /** The commands that know no person: they read a file or a folder. Their own source says so. */
  const WITHOUT_PEOPLE = { check: 'check', results: 'results-command', observe: 'observe', artifact: 'artifact', pipeline: 'pipeline-files', lines: 'lines', 'one-build': 'one-build', evidence: 'evidence-command' };
  const RUNS = {
    status: [['status'], ['status', ITEM], ['status', 'r-7']], why: [['why', ITEM], ['why', 'r-7']], read: [['read', ITEM], ['read', 'r-7']],
    reconcile: [['reconcile']], promote: [['promote', '--check', 'production', '--release', 'r-7']], 'verify-ledger': [['verify-ledger']],
    hotfix: [['hotfix', 'ORD-203']], pick: [['pick', 'ORD-203']], start: [['start', 'ORD-203']], assign: [['assign', ITEM, '--rules', 'who.json', '--role', 'backend']],
  };

  test('the search finds one, in each form it could have', () => {
    const bad = [{ people: [{ account: person(ANNA), closed: 4 }] }, { [ANNA]: 4 }, { people: { [ANNA]: { days: 2 } } }, { assignee: { ...person(ANNA), open: 3 } }, { by: [{ who: ANNA, items: ['ORD-1', 'ORD-2'] }] }];
    for (const data of bad) assert.ok(figuresByPerson(data, PEOPLE).length, JSON.stringify(data));
    assert.deepEqual(figuresByPerson({ tasks: [{ id: 'ORD-1', assignee: person(ANNA), steps: 4 }] }, PEOPLE), [], 'a figure of an item is not one of a person');
  });

  test('every command, with two people that have several items each', async () => {
    c.upTo(600);
    for (const [i, who] of [[1, BRUNO], [2, BRUNO], [3, ANNA]]) {
      c.p.state.tasks[`ORD-20${i}`] = taskFacts((f) => { f.id = `ORD-20${i}`; f.items = [{ state: 'ready', assignee: person(who, 'jira'), at: at(5), ref: `item/ORD-20${i}` }]; f.changes = []; f.candidates = []; f.tests = []; f.deployments = []; f.observations = []; });
      await c.reconcile({ task: `ORD-20${i}` });
    }
    await c.reconcile({ release: 'r-7' });
    await c.reconcile({ task: ITEM });
    written([rule('api-owner', ANNA)]);
    assert.deepEqual([...Object.keys(RUNS), ...Object.keys(WITHOUT_PEOPLE)].sort(), [...USAGE_COMMANDS].sort(), 'a new command is looked at here too');
    let named = 0;
    for (const args of Object.values(RUNS).flat()) {
      const answers = [];
      for (const more of [['--json'], []]) await run([...args, ...more], { ...ctx(), person: { there: false }, out: (s) => answers.push(s), errOut: () => {} });
      const json = answers.find((a) => a.trimStart().startsWith('{'));
      assert.ok(json, args.join(' '));
      assert.deepEqual(figuresByPerson(JSON.parse(json), PEOPLE), [], args.join(' '));
      named += PEOPLE.filter((p) => json.includes(p)).length;
      // In the text a person stands only in a line about an item, a release or a step; no line begins with one.
      for (const line of answers.join('\n').split('\n')) assert.ok(!PEOPLE.some((p) => new RegExp(`^\\s*(jira|github)?\\s*${p}\\b`).test(line)), line);
    }
    assert.ok(named >= 4, 'there were people in the answers');
    for (const [name, file] of Object.entries(WITHOUT_PEOPLE)) assert.doesNotMatch(fs.readFileSync(path.join(PLUGIN, 'lib', `${file}.mjs`), 'utf8'), /accountId|assignee/, name);
  });
});
