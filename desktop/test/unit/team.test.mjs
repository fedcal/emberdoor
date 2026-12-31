/**
 * The team of a task (slice C11): the choice that is saved, and what the page shows. The program is the real one of the
 * plugin, read as a library; no model, account or network.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { atOf, candidatesOf, choiceFile, choiceFor, choicesOf, nextChanges, stageOf, viewOf } from '../../src/core/engine/team.mjs';
import { changeTeam, checkTeam, loadTeamRules, proposeTeam } from '../../../plugins/emberdoor-core/lib/task-team.mjs';

const rules = loadTeamRules();
const yes = (point, kinds) => ({ answer: 'yes', point, ...(kinds ? { kinds } : {}) });
const no = { answer: 'no', point: 'C1' };
const facts = (more = {}) => ({ touches: { ...Object.fromEntries(Object.keys(rules.areas).map((area) => [area, no])), code: yes('C1', ['python']), 'customer-data': yes('Risks'), ...more } });
const installed = Object.entries(rules.departments).map(([plugin, agents]) => ({ plugin, enabled: true, agents }));
const stamp = { by: { provider: 'github', accountId: '1' }, at: '2026-12-25T09:00:00Z' };
const DIGEST = `sha256:${'a'.repeat(64)}`;
const READER = 'emberdoor-workflow:code-reviewer';
const PRIVACY = 'emberdoor-legal:privacy-engineer';
const ruled = { team: proposeTeam(facts(), { rules, installed }).team, reader: READER };
const next = (changes, what, base = ruled) => nextChanges(changes, what, stamp, base);
const answerFor = (given, changes) => {
  const proposal = proposeTeam(given, { rules, installed });
  const having = (what) => changes.filter((one) => one.change === what);
  const change = changes.length === 0 ? null : changeTeam(proposal, { add: having('added').map((c) => c.agent), remove: having('removed').map((c) => c.agent), standIn: having('stands-in') });
  const team = change?.team ?? changeTeam(proposal).team;
  return { format: 1, proposal, change, check: { ...checkTeam(proposal, team.map((m) => m.id), team.flatMap((m) => m.standsIn.map(({ kind }) => ({ agent: m.id, kind })))), refused: change?.refused ?? [] } };
};
const view = (given, changes = [], saved = changes.length ? { state: 'found', saved: choiceFile('PRE-1', DIGEST, changes) } : { state: 'absent', saved: null }) => viewOf({ answer: answerFor(given, changes), saved, analysis: DIGEST, touches: given.touches });

test('a removal that is taken back, and an addition that is taken back, leave no entry', () => {
  const removed = next([], { act: 'remove', agent: 'emberdoor-dev:appsec-reviewer' });
  assert.deepEqual(removed.map(({ change }) => change), ['removed']);
  assert.deepEqual(next(removed, { act: 'add', agent: 'emberdoor-dev:appsec-reviewer' }), []);
  const added = next([], { act: 'add', agent: PRIVACY });
  assert.deepEqual(next(added, { act: 'remove', agent: PRIVACY }), []);
});

test('a stand-in is recorded with who chose, when, for which code, and never as the specialist', () => {
  const [entry] = next([], { act: 'stand-in', agent: 'emberdoor-dev:python-engineer', kind: 'go' });
  assert.deepEqual(entry, { agent: 'emberdoor-dev:python-engineer', change: 'stands-in', kind: 'go', specialist: 'no', ...stamp });
  assert.equal(next([], { act: 'stand-in', agent: 'emberdoor-dev:python-engineer' })[0].specialist, 'not-known');
  const other = next([entry], { act: 'stand-in', agent: 'emberdoor-dev:angular-engineer', kind: 'go' });
  assert.deepEqual(other.map(({ agent }) => agent), ['emberdoor-dev:angular-engineer']);
  const two = next([entry], { act: 'stand-in', agent: 'emberdoor-dev:python-engineer', kind: 'rust' });
  assert.deepEqual(two.map(({ kind }) => kind), ['go', 'rust'], 'one agent may stand in for two kinds of code');
  assert.equal(atOf(new Date('2026-12-25T09:00:00.123Z')), '2026-12-25T09:00:00Z');
});

test('the second reader leaves no removal behind when the last stand-in is taken back', () => {
  const given = facts({ code: yes('C1', ['go']) });
  const base = { team: proposeTeam(given, { rules, installed }).team.filter((id) => id !== READER), reader: READER };
  const chosen = next([], { act: 'stand-in', agent: 'emberdoor-dev:python-engineer', kind: 'go' }, base);
  const without = next(chosen, { act: 'remove', agent: READER }, base);
  assert.deepEqual(without.map(({ change }) => change), ['stands-in', 'removed']);
  assert.deepEqual(next(without, { act: 'no-stand-in', kind: 'go' }, base), []);
});

test('the contract cannot say that an added agent was taken back: the plugin refuses both ways of writing it', () => {
  const proposal = proposeTeam(facts(), { rules, installed });
  assert.equal(proposal.team.includes(PRIVACY), false);
  assert.equal(changeTeam(proposal, { remove: [PRIVACY] }).refused[0].why, 'not-in-team');
  assert.equal(changeTeam(proposal, { add: [PRIVACY], remove: [PRIVACY] }).refused.some(({ why }) => why === 'said-twice'), true);
});

test('the team is changed only while the task is assigned', () => {
  const step = (name, why, more = {}) => ({ step: name, why: [`task.why.${why}`, {}], lapsed: null, ...more });
  assert.equal(stageOf(step('in-development', 'to-develop')), 'assigned');
  assert.equal(stageOf(step('in-development', 'to-develop', { lapsed: 'withdrawn' })), 'after');
  assert.equal(stageOf(step('analysis-ready', 'to-approve')), 'before');
  assert.equal(stageOf(step('in-development', 'agents'), [], { phase: 'code' }), 'after');
  assert.equal(stageOf(step('in-analysis', 'agents'), [], { phase: 'analysis' }), 'before');
  assert.equal(stageOf(step('merged', 'merged')), 'after');
  assert.equal(stageOf(step('in-development', 'to-develop'), ['delivery']), 'unknown');
  // Before the approval the page only reads, so a record that was not read does not hide who writes the analysis.
  assert.equal(stageOf(step('analysis-ready', 'to-approve'), ['delivery']), 'before');
  assert.equal(stageOf(step('analysis-ready', 'to-approve'), ['delivery', 'approvals']), 'unknown');
  assert.equal(stageOf(step('to-do', 'differs')), 'unknown');
});

test('nobody is suggested to stand in, and nobody who checks or cannot edit is offered', () => {
  const given = facts({ code: yes('C1', ['go']) });
  const proposal = proposeTeam(given, { rules, installed });
  const ids = candidatesOf(proposal).map(({ id }) => id);
  assert.deepEqual(ids, ids.toSorted((one, other) => one.localeCompare(other)));
  assert.equal(ids.includes('emberdoor-dev:appsec-reviewer'), false);
  assert.equal(view(given).gaps.map((gap) => gap.kind).join(), 'go');
  assert.equal(view(given).rows.some((row) => row.standsIn.length > 0), false);
});

test('with a stand-in the code reviewer joins, and the gap is covered and not gone', () => {
  const given = facts({ code: yes('C1', ['go']) });
  const shown = view(given, next([], { act: 'stand-in', agent: 'emberdoor-dev:python-engineer', kind: 'go' }));
  assert.equal(shown.called.length, 1);
  assert.equal(shown.covered[0].specialist, 'no');
  assert.equal(shown.rows.find(({ id }) => id === 'emberdoor-dev:python-engineer').standsIn[0].specialist, 'no');
});

test('who cannot be removed is still there when a file asks for it', () => {
  const shown = view(facts(), [{ agent: 'emberdoor-dev:appsec-reviewer', change: 'removed', ...stamp }]);
  assert.equal(shown.refused[0].why, 'locked');
  assert.ok(shown.rows.find(({ id }) => id === 'emberdoor-dev:appsec-reviewer').lock);
  assert.ok(view(facts()).rows.find(({ id }) => id === 'emberdoor-dev:python-engineer').lock);
});

test('what is taken off says what is lost, and a choice for another analysis is to be confirmed', () => {
  const changes = next([], { act: 'remove', agent: READER });
  const stale = view(facts({ documents: yes('C1') }), next([], { act: 'remove', agent: 'emberdoor-research:technical-writer' }, { team: proposeTeam(facts({ documents: yes('C1') }), { rules, installed }).team, reader: READER }));
  assert.equal(stale.off.find(({ id }) => id === 'emberdoor-research:technical-writer').isRemoved, true);
  assert.ok(stale.off.find(({ isRemoved }) => isRemoved).loses.text);
  assert.equal(view(facts(), changes, { state: 'found', saved: choiceFile('PRE-1', `sha256:${'b'.repeat(64)}`, []) }).isStale, true);
  assert.equal(choiceFor({ state: 'absent', saved: null }), null);
  assert.deepEqual(choiceFor({ state: 'unreadable', saved: null }), {});
});

test('the order says who begins, who works together and who waits, also with who a person added', () => {
  const given = facts({ documents: yes('C1') });
  const writer = 'emberdoor-dev:python-engineer';
  const [first, second, third] = view(given).order;
  assert.deepEqual([first, second], [[writer], [writer, 'emberdoor-research:technical-writer']]);
  assert.equal(third.includes(PRIVACY), false);
  assert.equal(view(given, next([], { act: 'add', agent: PRIVACY })).order.at(-1).includes(PRIVACY), true);
  assert.deepEqual(view(given, [{ agent: 'emberdoor-dev:appsec-reviewer', change: 'removed', ...stamp }]).order, view(given).order, 'a refused choice changes no order');
});

test('a department that nobody calls says why, and one of whom a person added somebody is not among them', () => {
  const legal = (shown) => shown.notCalled.find(({ department }) => department === 'emberdoor-legal');
  assert.deepEqual(legal(view(facts())).reasons.flatMap(({ areas }) => areas).toSorted().filter((area, i, all) => all.indexOf(area) === i), ['ai-feature', 'dependencies', 'law', 'licences', 'new-personal-data']);
  assert.equal(legal(view(facts(), next([], { act: 'add', agent: PRIVACY }))), undefined);
  assert.equal(legal(view(facts({ licences: yes('C1') }))), undefined);
  assert.equal(view(facts()).notCalled.some(({ department }) => department === 'emberdoor-dev'), false);
});

test('code of another kind is never told as no code', async () => {
  const { reasonsSaid, sayId } = await import('../../src/parts/team/said.mjs');
  const { default: words } = await import('../../src/parts/team/words.mjs');
  const t = (key, values = {}) => words.en[key].replace(/\{(\w+)\}/g, (_, name) => values[name]);
  const say = sayId(t, words.en);
  const said = (given, id) => reasonsSaid(say, view(given).notCalled.find(({ department }) => department === id).reasons, t);
  const python = said(facts(), 'emberdoor-ops');
  assert.match(python, /names the code that changes, and it is not of this kind/);
  assert.doesNotMatch(python, /does not touch: code\b/);
  assert.match(said(facts({ code: { answer: 'no', point: 'src' } }), 'emberdoor-ops'), /does not touch: code/);
  assert.equal(reasonsSaid(say, [], t), null);
  const areas = said(facts(), 'emberdoor-legal');
  assert.equal(areas.match(/does not touch/g).length, 1, 'the areas of one department are one sentence');
});

test('who chose and when is told as far as the file and the task know it, and nothing else', () => {
  const task = { source: { provider: 'github' }, names: { 1: 'Luca', 9: 'Marta' } };
  const by = (provider, accountId) => ({ provider, accountId });
  const entry = (more) => ({ agent: PRIVACY, change: 'added', ...stamp, ...more });
  const [mine, hers, other, broken] = choicesOf([entry(), entry({ by: by('github', '9') }), entry({ by: by('jira', '9') }), entry({ by: 'me', at: 'yesterday' })], { task, me: by('github', '1') });
  assert.deepEqual(mine, { agent: PRIVACY, change: 'added', kind: null, at: stamp.at, by: { account: '1', name: 'Luca', isMe: true } });
  assert.deepEqual(hers.by, { account: '9', name: 'Marta', isMe: false });
  assert.deepEqual(other.by, { account: '9', name: null, isMe: false }, 'an account of another platform is another person');
  assert.deepEqual([broken.by, broken.at], [null, null]);
  assert.equal(choicesOf([entry()], { task: {}, me: null })[0].by.isMe, false);
});

test('every id of the rules has both texts, and an unknown one shows the plugin\'s own sentence', async () => {
  const { default: words } = await import('../../src/parts/team/words.mjs');
  const { default: departments, shortOf } = await import('../../src/parts/departments/words.mjs');
  const { sayId } = await import('../../src/parts/team/said.mjs');
  const keys = [
    ...[...rules.rules, rules.standIn].flatMap((rule) => [['why', rule.text], ['loses', rule.loses], ['lock', rule.lock], ['unknown', rule.whenUnknown]].filter(([, text]) => text).map(([field]) => `team.rule.${rule.id}.${field}`)),
    ...Object.keys(rules.areas).map((id) => `team.area.${id}`), ...Object.keys(rules.gaps).map((id) => `team.gap.${id}`), ...Object.keys(rules.doubts).map((id) => `team.doubt.${id}`),
  ];
  for (const language of ['en', 'it']) {
    assert.deepEqual(keys.filter((key) => !words[language][key]), [], language);
    const named = [...Object.keys(rules.departments), ...Object.keys(rules.rooms)].map((id) => `departments.does.${shortOf(id)}`);
    assert.deepEqual(named.filter((key) => !departments[language][key]), [], language);
    assert.deepEqual(rules.directory.filter(({ id }) => !departments[language][`departments.name.${shortOf(id)}`]).map(({ id }) => id), [], language);
  }
  const { JOBS } = await import('../../src/core/engine/jobs.mjs');
  const shipped = Object.values(rules.departments).flat();
  assert.deepEqual(shipped.filter((name) => !JOBS[name]), [], 'every shipped agent has a job title');
  for (const language of ['en', 'it']) assert.deepEqual(shipped.filter((name) => !words[language][`team.job.${name}`]), [], language);
  const say = sayId((key, values) => (key === 'team.english' ? `${values.text} (in English)` : key), words.en);
  assert.equal(say('team.rule.a-newer-rule.why', 'Something new.'), 'Something new. (in English)');
});
