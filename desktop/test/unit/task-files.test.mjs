/** The rules of a group and the map of its states: read from the main branch of the remote only, written with a difference that a person saw. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { approvalIn, changeOf, SHAPES, taskRulesOf } from '../../src/core/tasks/rules.mjs';
import { inKernel } from '../repository.mjs';

const { APPROVAL_RULES, LIST_RULES, RULES, TASK_EXAMPLES, TASK_INVALID, TASK_VALID } = await import(inKernel('test/task-contract-fixtures.mjs').href);
const [TASKS, TRACKER] = ['tasks.json', 'tracker.json'];
const COMMIT = 'c'.repeat(40);
const json = (value) => `${JSON.stringify(value, null, 2)}\n`;

/** What the reader of the main branch answers for a file with this text. */
const onMain = (text) => ({ state: 'read', text, branch: 'main', commit: COMMIT });
const STAND = { 'task-rules.v1': (doc) => ['found', 'empty'].includes(taskRulesOf(onMain(json(doc))).state), 'approval.v1': (doc) => approvalIn(json(doc)).state === 'valid' };
const MINE = ({ 0: id }) => Object.hasOwn(STAND, id);

/** A schema without what is only text, as task-contracts.test.mjs of the plugin compares it. `named`: the keys are names of fields. */
function bare(node, named = false) {
  if (Array.isArray(node)) return node.map((one) => bare(one));
  if (node === null || typeof node !== 'object') return node;
  return Object.fromEntries(Object.entries(node).filter(([key]) => named || !['$schema', '$id', 'title', 'description'].includes(key)).map(([key, one]) => [key, bare(one, !named && key === 'properties')]));
}

test('the app holds both contracts as they are in the plugin', () => {
  for (const [id, shape] of Object.entries(SHAPES)) assert.deepEqual(shape, bare(JSON.parse(readFileSync(inKernel(`schemas/${id}.schema.json`), 'utf8'))), id);
});

test('what the contracts accept is accepted, and what they refuse gives no right', () => {
  for (const [id, stands] of Object.entries(STAND)) {
    assert.ok(stands(TASK_VALID[id]), id);
    for (const [what, change] of TASK_INVALID[id]) assert.equal(stands(change(TASK_VALID[id])), false, `${id}: ${what}`);
  }
  for (const [id, what, doc] of TASK_EXAMPLES.filter(MINE)) assert.ok(STAND[id](doc), `${id}: ${what}`);
});

test('the rules that no schema can hold are applied too, each at the place that the contract names', () => {
  for (const [what, doc, place] of [...APPROVAL_RULES, ...LIST_RULES]) {
    const { problems } = doc.schema === 'approval.v1' ? approvalIn(json(doc)) : taskRulesOf(onMain(json(doc)));
    assert.deepEqual(problems.map(({ at }) => `${at}: `), [place], what);
    assert.equal(STAND[doc.schema](doc), false, what);
  }
});

const ASK = { taking: 'ask', analysisReady: 'ask', merged: 'ask', done: 'ask' };
const NOTHING = { members: null, approvers: [], automatic: ASK, limits: { openTasksEach: null, splitAfterDays: null }, analysisLanguage: null };

test('the rules of the example are read whole, and what a file does not say is asked and has no limit', () => {
  const read = { state: 'found', problems: [], branch: 'main', commit: COMMIT };
  assert.deepEqual(taskRulesOf(onMain(json(RULES))), { ...read, members: RULES.members, approvers: RULES.approvers.analysis, automatic: { ...ASK, taking: 'alone-and-tell' }, limits: RULES.limits, analysisLanguage: 'it' });
  const least = { schema: RULES.schema, members: RULES.members, approvers: RULES.approvers };
  assert.deepEqual(taskRulesOf(onMain(json(least))), { ...read, ...NOTHING, members: RULES.members, approvers: RULES.approvers.analysis });
});

/** A text on the main branch, or an answer without one, and the state it gives. In none of them may anybody approve. */
const NOBODY = [
  ['a list with no one on it', onMain(json({ ...RULES, approvers: { analysis: [] } })), 'empty'],
  ['no file', { state: 'absent', text: null }, 'absent'],
  ['a file with nothing in it', onMain(''), 'damaged', 'syntax'],
  ['half a file', onMain(json(RULES).slice(0, 80)), 'damaged', 'syntax'],
  ['a list written twice: two readers may choose differently', onMain(json(RULES).replace('"members"', '"approvers": { "analysis": [] },\n  "members"')), 'damaged', 'twice'],
  ['a comment, which the framework does not read', onMain(`// ours\n${json(RULES)}`), 'damaged', 'comment'],
  ['a field that would change what every object has', onMain(json(RULES).replace('"members"', '"__proto__": {},\n  "members"')), 'damaged', 'unknown'],
  ['a list, not an object', onMain('[]'), 'damaged', 'type'],
  ['a later contract', onMain(json({ ...RULES, schema: 'task-rules.v2' })), 'newer', 'newer'],
  ...['no-git', 'no-repository', 'no-main-branch', 'link', 'size', 'text', 'unreadable'].map((state) => [state, { state, text: null }, state]),
  ['a text that does not say which commit it is from', { state: 'read', text: json(RULES) }, 'unreadable'],
  ['the answer of the writer, which reads the working folder', { text: json(RULES), problem: null }, 'unreadable'],
  ['a state that nobody knows', { ...onMain(json(RULES)), state: 'fine' }, 'unreadable'],
  ['a state that every object has', { ...onMain(json(RULES)), state: 'constructor' }, 'unreadable'],
];

test('missing, damaged, empty and unreadable are different answers, and in none of them may anybody approve', () => {
  for (const [what, found, state, code] of NOBODY) {
    const { state: given, problems, branch, commit, ...rights } = taskRulesOf(found);
    assert.deepEqual([given, problems[0]?.code], [state, code], what);
    // Who is in the group is not known, which is another thing than a group of nobody.
    assert.deepEqual(rights, state === 'empty' ? { ...rights, members: RULES.members, approvers: [] } : NOTHING, what);
  }
});

const said = (name, before, next) => { const { problems, difference } = changeOf(name, before, next); return [problems.map(({ code }) => code), difference]; };
const MAP = '{\n  "provider": "jira",\n  "project": "PRE"\n}\n';

test('the difference has every line that changes, and a new file is all new', () => {
  const [none, { creates, added, removed, lines }] = said(TRACKER, MAP, MAP.replace('PRE', 'ORD'));
  assert.deepEqual([none, creates, added, removed], [[], false, 1, 1]);
  assert.deepEqual(lines.filter(({ kind }) => kind !== 'same').map(({ kind, text }) => [kind, text]), [['removed', '  "project": "PRE"'], ['added', '  "project": "ORD"']]);
  const [, made] = said(TASKS, null, json(RULES));
  assert.deepEqual([made.creates, made.lines.map(({ text }) => text).join('\n')], [true, json(RULES).trimEnd()]);
  assert.deepEqual(said(TASKS, json(RULES), json(RULES)), [[], null], 'nothing changes');
});

test('nothing is offered that the difference would not show as it is, or that the readers would refuse', () => {
  const [windows, token] = [MAP.replaceAll('\n', '\r\n'), `ghp_${'a1'.repeat(12)}`];
  for (const [what, name, before, next, code] of [
    ['other ends of the lines', TRACKER, MAP, windows, 'unseen'],
    ['one line with another end', TRACKER, MAP, MAP.replace(',\n', ',\n  "x": 1,\r\n'), 'unseen'],
    ['the end of the last line', TRACKER, MAP, MAP.trimEnd(), 'unseen'],
    ['a new file with the ends of Windows', TRACKER, null, windows, 'unseen'],
    ['a letter that turns the text around', TRACKER, MAP, MAP.replace('PRE', 'P\u202ERE'), 'hidden'],
    ['half a letter, which no file can hold', TRACKER, MAP, MAP.replace('PRE', '\ud800'), 'hidden'],
    ['a mark at the start that was not there', TRACKER, MAP, `\uFEFF${MAP}`, 'hidden'],
    ['what looks like a credential', TRACKER, MAP, MAP.replace('PRE', token), 'secret'],
    ['a map that is no object', TRACKER, MAP, '[]\n', 'type'],
    ['a map with a name twice', TRACKER, MAP, MAP.replace('"project"', '"provider"'), 'twice'],
    ['a login in place of an account', TASKS, null, json(LIST_RULES[0][1]), 'account'],
    ['a contract that this app does not know', TASKS, null, json({ ...RULES, schema: 'task-rules.v2' }), 'newer'],
    ['a step that may never go on alone', TASKS, json(RULES), json({ ...RULES, automatic: { production: 'alone-and-tell' } }), 'unknown'],
    ['more lines than a person can be shown', TRACKER, null, json({ a: Array(5000).fill(1) }), 'too-long'],
  ]) assert.deepEqual(said(name, before, next), [[code], null], what);
  assert.deepEqual(said(TRACKER, windows, windows.replace('PRE', 'ORD'))[0], [], 'the ends that the file has already are kept');
  assert.doesNotMatch(JSON.stringify(said(TRACKER, MAP.replace('PRE', token), MAP)[1].lines), /ghp_/, 'a credential that goes away is not shown');
  assert.throws(() => changeOf('delivery.json', MAP, MAP), /no such file/);
});
