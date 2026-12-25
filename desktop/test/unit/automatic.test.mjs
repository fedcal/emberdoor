/** What happens by itself (slice D7): what a rule can be about, who can switch it on, and when it asks again. Every name is invented. */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { canBeByRule, howOf, isKept, NAMES, nextRules, NOTHING_KEPT, STEP_OF, STRICT, strictest, withAgreed, withMine, withStopped, withoutStopped } from '../../src/core/tasks/automatic.mjs';
import { CHANGE_KINDS } from '../../src/core/tasks/platform.mjs';
import { changeOf, SHAPES, taskRulesOf } from '../../src/core/tasks/rules.mjs';
import { mapsOf } from '../../src/core/tasks/state-map.mjs';
import { STEPS } from '../../src/core/tasks/steps.mjs';
import { NEVER_BY_RULE, whyNotChange } from '../../src/core/tasks/write-rules.mjs';
import { opened, json, MAP, MOVE, PLACE, RULES, TAKE, TASK, TO_ANALYSIS } from '../tasks/automatic-app.mjs';

const onMain = (doc) => taskRulesOf({ state: 'read', text: typeof doc === 'string' ? doc : json(doc), branch: 'main', commit: 'a'.repeat(40) });
const ON = onMain(RULES);
const AGREED = withAgreed(NOTHING_KEPT, 'taking', 'state', { account: '7', place: PLACE, at: '2026-12-25T10:00:00Z' });
const mapped = (doc, delivery = null) => mapsOf({ found: doc ? { state: 'read', text: json(doc) } : { state: 'absent' }, delivery });
const how = (more = {}) => howOf({ rules: ON, kept: AGREED, change: TO_ANALYSIS, task: TASK, account: '7', people: ['7'], maps: mapped(MAP), ...more });

describe('what a rule can be about', () => {
  test('the four names of the contract, each a step of the app, and never what only a person does', () => {
    assert.deepEqual([...NAMES].sort(), Object.keys(SHAPES['task-rules.v1'].properties.automatic.properties).sort());
    for (const name of NAMES) assert.ok(STEPS.includes(STEP_OF[name]), name);
    for (const because of NAMES) for (const kind of NEVER_BY_RULE) assert.equal(canBeByRule({ kind, because }), false, `${because} ${kind}`);
    assert.deepEqual(CHANGE_KINDS.flatMap((kind) => NAMES.filter((because) => canBeByRule({ kind, because })).map((because) => `${because} ${kind}`)).sort(), ['taking assignee', 'taking state'], 'the others wait for a decision on E-30');
    for (const because of ['approval', 'approve', 'trial', 'production', 'publish', '__proto__', 'constructor', 'toString', '']) for (const kind of CHANGE_KINDS) assert.equal(canBeByRule({ kind, because }), false, `${because} ${kind}`);
  });

  test('a change says its rule: one that does not exist, or that is not about it, is refused before anything is read', () => {
    assert.equal(whyNotChange(TO_ANALYSIS), null);
    assert.equal(whyNotChange({ ...TO_ANALYSIS, because: 'take' }), 'no-rule');
    assert.equal(whyNotChange({ ...TO_ANALYSIS, kind: 'comment' }), 'no-rule');
    for (const kind of NEVER_BY_RULE) assert.equal(whyNotChange({ kind, place: PLACE, target: null, with: {}, because: 'done' }), 'never-by-rule');
  });

  test('no file switches on an approval, the answer of a trial or production: with such a name nothing at all is on', () => {
    for (const name of ['approval', 'analysisApproval', 'trial', 'production', 'merge', 'publish']) {
      const rules = onMain({ ...RULES, automatic: { taking: 'alone-and-tell', [name]: 'alone-and-tell' } });
      assert.deepEqual([rules.state, how({ rules })], ['damaged', 'ask'], name);
    }
    assert.equal(how({ rules: onMain({ ...RULES, automatic: { taking: 'alone' } }) }), 'ask');
  });
});

describe('it goes by itself only when everybody agreed', () => {
  test('the stricter of the group and the person wins, in both directions', () => {
    const group = { alone: ON, ask: onMain({ ...RULES, automatic: { taking: 'ask' } }), silent: onMain({ ...RULES, automatic: undefined }) };
    const mine = { as: AGREED, ask: { ...AGREED, mine: { taking: 'ask' } } };
    const table = Object.entries(group).flatMap(([g, rules]) => Object.entries(mine).map(([m, kept]) => [g, m, how({ rules, kept })]));
    assert.deepEqual(table, [['alone', 'as', 'alone'], ['alone', 'ask', 'ask'], ['ask', 'as', 'ask'], ['ask', 'ask', 'ask'], ['silent', 'as', 'ask'], ['silent', 'ask', 'ask']]);
  });

  test('rules that were not read, or are not there, ask', () => {
    for (const state of ['absent', 'not-fetched', 'main-branch-differs', 'no-repository', 'link']) assert.equal(how({ rules: taskRulesOf({ state, text: null }) }), 'ask', state);
    assert.equal(how({ kept: null }), 'ask', 'what this computer keeps could not be read');
  });

  test('the first time is asked: for each kind of change, each account and each place', () => {
    assert.equal(how({ kept: NOTHING_KEPT }), 'first');
    assert.equal(how({ change: { ...TAKE, with: { from: [], to: ['7'] } } }), 'first', 'the state was agreed, not the person');
    assert.equal(how({ account: '8', people: ['8'] }), 'first');
    assert.equal(how({ kept: withAgreed(NOTHING_KEPT, 'taking', 'state', { account: '7', place: 'example/other', at: '2026-12-25T10:00:00Z' }) }), 'first');
    assert.equal(how(), 'alone');
  });

  test('a change that is more than its rule asks', () => {
    const kept = withAgreed(AGREED, 'taking', 'assignee', { account: '7', place: PLACE, at: '2026-12-25T10:00:00Z' });
    const of = (change) => how({ change, kept });
    assert.equal(of(TAKE), 'alone');
    assert.equal(of({ ...TAKE, with: { from: ['9'], to: ['7'] } }), 'ask', 'it is somebody else’s');
    assert.equal(of({ ...TAKE, with: { from: [], to: ['9'] } }), 'ask', 'for another person');
    assert.equal(of({ ...TAKE, with: { from: [], to: ['7', '9'] } }), 'ask');
    assert.equal(of({ ...TO_ANALYSIS, with: { ...TO_ANALYSIS.with, to: 'Done' } }), 'ask', 'not the state of that step');
    for (const given of [{ from: 'open', to: 'closed' }, { from: 'Todo', to: 'In Progress' }]) assert.equal(of({ ...TO_ANALYSIS, with: { item: null, ...given } }), 'ask', 'it is not a card of a board');
    const onJira = { place: 'example.atlassian.net/PRE', target: 'jira:example.atlassian.net/PRE#PRE-70', because: 'taking' };
    for (const change of [{ ...onJira, kind: 'assignee', with: { from: null, to: '7' } }, { ...onJira, kind: 'state', with: { transition: '11', from: 'Todo', to: 'In Progress' } }]) assert.equal(of(change), 'ask', 'on Jira every change asks');
    assert.equal(how({ maps: mapped({ stepStates: { 'to-do': 'Todo' } }) }), 'ask', 'no state is matched to the step');
    assert.equal(how({ task: null }), 'ask');
  });

  test('a card is moved only from a state that the group matched to "to do", and to nothing else', () => {
    const from = (state, more = {}) => how({ change: { ...TO_ANALYSIS, with: { ...TO_ANALYSIS.with, from: state } }, ...more });
    assert.deepEqual(['Todo', 'Backlog'].map((state) => from(state)), ['alone', 'alone']);
    for (const state of ['Done', 'On Hold', 'In Progress', 'Elsewhere', 'todo', '', null, undefined]) assert.equal(from(state), 'ask', String(state));
    for (const state of ['Done', null]) assert.equal(from(state, { kept: NOTHING_KEPT }), 'ask', 'nor does the first time promise it');
    assert.equal(from('Todo', { maps: mapped({ stepStates: { 'in-analysis': 'In Progress' } }) }), 'ask', 'nothing is matched to "to do"');
  });

  test('a card is moved only when the person has the task, alone, and this is known', () => {
    for (const people of [[], ['9'], ['7', '9'], ['9', '7'], null, undefined]) assert.equal(how({ people }), 'ask', String(people));
  });

  test('the states of the delivery file, or of a file that cannot be read, move nothing', () => {
    const delivery = json({ tracker: { stateMap: { Todo: 'planned', 'In Progress': 'in-progress' } } });
    const only = mapped(null, delivery);
    assert.deepEqual([only.state, only.source], ['known', 'delivery']);
    for (const maps of [only, mapped(null), mapped({ stepStates: 3 }), mapsOf({ found: { state: 'not-fetched' }, delivery })]) assert.equal(how({ maps }), 'ask', maps.source ?? maps.why);
    assert.equal(how({ maps: { ...mapped(MAP), source: 'delivery' } }), 'ask', 'whatever it matches');
  });

  test('a name that nobody has said the meaning of lets nothing go, and is not told as if it did', () => {
    const rules = onMain({ ...RULES, automatic: Object.fromEntries(NAMES.map((name) => [name, 'alone-and-tell'])) });
    assert.equal(rules.state, 'found');
    assert.deepEqual(strictest(rules, NOTHING_KEPT), { taking: 'alone-and-tell', analysisReady: 'ask', merged: 'ask', done: 'ask' });
    for (const because of ['analysisReady', 'merged', 'done']) for (const kind of CHANGE_KINDS) assert.equal(how({ rules, change: { ...MOVE, kind, because } }), 'ask', `${because} ${kind}`);
  });

  test('after a failure it asks for that task, and for the others the choice holds', () => {
    const kept = withStopped(AGREED, 'taking', TASK, { at: '2026-12-25T10:00:00Z', outcome: 'refused' });
    assert.deepEqual([how({ kept }), how({ kept, task: 'github:example/orders#71' })], ['ask', 'alone']);
    assert.equal(how({ kept: withoutStopped(kept, 'taking', TASK) }), 'alone');
  });

  test('who asks to be asked is asked a first time again afterwards', () => {
    const asked = withMine(AGREED, 'taking', 'ask');
    assert.deepEqual([how({ kept: asked }), how({ kept: withMine(asked, 'taking', null) })], ['ask', 'first']);
    for (const name of NAMES) assert.equal(STRICT.mine[name], 'ask');
  });

  test('what is kept here is believed only when it is whole', () => {
    for (const good of [NOTHING_KEPT, AGREED, STRICT, withStopped(AGREED, 'done', TASK, { at: '2026-12-25T10:00:00Z', outcome: null })]) assert.equal(isKept(good), true);
    for (const wrong of [null, {}, { ...AGREED, mine: { taking: 'alone-and-tell' } }, { ...AGREED, mine: { production: 'ask' } }, { ...AGREED, agreed: { taking: { state: true } } }, { ...AGREED, agreed: { taking: { merge: AGREED.agreed.taking.state } } }, { ...AGREED, stopped: { taking: [] } }, { ...AGREED, stopped: { taking: { [TASK]: {} } } }, { ...AGREED, more: 1 }]) assert.equal(isKept(wrong), false, JSON.stringify(wrong));
  });
});

describe('the text of the rules', () => {
  test('only the names that changed are written, and the rest of the file stays', () => {
    const before = json(RULES);
    const next = nextRules(before, { taking: 'ask', done: 'alone-and-tell' });
    assert.deepEqual(JSON.parse(next), { ...RULES, automatic: { taking: 'ask', done: 'alone-and-tell' } });
    assert.equal(nextRules(before, { taking: 'alone-and-tell' }), before, 'nothing changed');
    assert.deepEqual(changeOf('tasks.json', before, next).problems, []);
    const { automatic: _, ...without } = RULES;
    assert.deepEqual(JSON.parse(nextRules(json(without), { merged: 'alone-and-tell' })).automatic, { merged: 'alone-and-tell' });
    assert.equal(nextRules(json(without), { merged: 'ask' }), json(without), 'a name that is not there asks already');
  });

  test('a file that is not there is not made, because it would say who approves', () => {
    assert.equal(nextRules(null, { taking: 'alone-and-tell' }), null);
  });
});

describe('the one path for writing, with a rule', () => {
  test('the first time it asks and says what will follow; then it goes, and the history says by whom', async () => {
    const it = await opened();
    const first = await it.press();
    assert.deepEqual([first.outcome, first.by, it.said.dialogs.length], ['done', 'press', 1]);
    assert.ok(it.said.dialogs[0].lines.some(([key]) => key === 'confirm.task.write.first-rule'));
    const second = await it.press({ task: 71 });
    assert.deepEqual([second.outcome, second.by, it.said.dialogs.length, it.writer.sent.length], ['done', 'rule', 1, 2]);
    assert.deepEqual((await it.history.read('github:example/orders#71')).entries.map(({ write }) => write.by), ['rule']);
  });

  test('who asks to be asked, or a task that stopped, does not wait for the main branch', async () => {
    const it = await opened();
    await it.press();
    it.writer.goes = 'refused';
    await it.press({ task: 71 });
    it.writer.goes = null;
    const { reads } = it.main;
    assert.deepEqual([(await it.press({ task: 71 })).by, it.main.reads], ['press', reads]);
    await it.automatic.choose('taking', 'ask');
    assert.deepEqual([(await it.press({ task: 72 })).by, it.main.reads], ['press', reads]);
  });

  test('a first time that is not agreed sends nothing, and the next one is a first time again', async () => {
    const it = await opened({ answer: false });
    assert.equal((await it.press()).outcome, 'cancelled');
    assert.equal((await it.press({ task: 71 })).outcome, 'cancelled');
    assert.deepEqual([it.said.dialogs.length, it.writer.sent.length], [2, 0]);
  });

  test('without a rule, a press asks as always, and its dialog promises nothing', async () => {
    const it = await opened({ rules: { ...RULES, automatic: {} } });
    for (const task of [70, 71]) assert.equal((await it.press({ task })).by, 'press');
    assert.equal(it.said.dialogs.length, 2);
    assert.equal(it.said.dialogs.flatMap(({ lines }) => lines).some(([key]) => key === 'confirm.task.write.first-rule'), false);
    const plain = await opened();
    await plain.press({ because: '' });
    assert.equal(plain.main.reads, 0, 'who gives no reason does not wait for the rules');
  });

  test('the rules are read again each time, from the main branch, and never from an older copy', async () => {
    const it = await opened();
    await it.press();
    it.main.found = { state: 'not-fetched', text: null };
    assert.equal((await it.press({ task: 71 })).by, 'press');
    it.main.found = null;
    it.main.rules = { ...RULES, automatic: { taking: 'ask' } };
    assert.equal((await it.press({ task: 72 })).by, 'press');
    it.main.rules = RULES;
    assert.equal((await it.press({ task: 73 })).by, 'rule');
    assert.equal(it.said.dialogs.length, 3);
  });

  test('the states are those of the map that is fetched with the rules, never an older copy or the file of this computer', async () => {
    const it = await opened();
    await it.press();
    const maps = [
      [null, 'the main branch has none by now'], ['not JSON', 'it cannot be read'],
      [{ ...MAP, provider: 'jira' }, 'they are the states of Jira, with the same names'], [{ ...MAP, provider: undefined }, 'nobody says of which platform they are'],
      [{ ...MAP, stepStates: { ...MAP.stepStates, 'to-do': 'Ready' } }, 'the group matched another state to "to do"'],
      [{ ...MAP, stepStates: { ...MAP.stepStates, 'in-analysis': 'Analysis' } }, 'and another one to "in analysis"'],
    ];
    for (const [index, [map, what]] of maps.entries()) {
      it.main.map = map;
      assert.equal((await it.press({ task: 80 + index })).by, 'press', what);
    }
    it.main.map = MAP;
    const { reads } = it.main;
    assert.deepEqual([(await it.press({ task: 90 })).by, it.main.reads - reads], ['rule', 1], 'one fetch for both files');
  });

  test('who has the task is read on the platform for that change; somebody else, or no answer, asks', async () => {
    const it = await opened();
    await it.press();
    for (const [index, people] of [['9'], ['7', '9'], []].entries()) {
      it.platform.people = people;
      assert.equal((await it.press({ task: 80 + index })).by, 'press', String(people));
    }
    it.platform.people = ['7'];
    for (const [index, answer] of [{ state: 'not-read', reason: 'no-network' }, { state: 'not-shown' }, { state: 'partial', value: { fields: { assignees: { read: ['7'] } } } }, { state: 'ok', value: { fields: {} } }].entries()) {
      it.platform.answer = answer;
      assert.equal((await it.press({ task: 90 + index })).by, 'press', JSON.stringify(answer));
    }
    it.platform.answer = null;
    it.platform.during = () => { throw new Error('no program'); };
    assert.equal((await it.press({ task: 95 })).by, 'press');
    it.platform.during = () => {};
    assert.equal((await it.press({ task: 96 })).by, 'rule');
    assert.equal(it.platform.asked.at(-1), 'github:example/orders#96');
  });

  test('the platform is not asked who has a task that no rule can let go', async () => {
    const it = await opened({ rules: { ...RULES, automatic: {} } });
    await it.press();
    assert.deepEqual(it.platform.asked, []);
  });

  test('another project opened while the platform is asked: it asks', async () => {
    const it = await opened();
    await it.press();
    it.platform.during = () => { it.project.open('/work/other'); };
    assert.equal((await it.press({ task: 71 })).by, 'press');
  });

  test('a refusal and an answer that is not clear bring that task back to asking, also after a restart, and nobody tries again', async () => {
    for (const goes of ['refused', 'unknown']) {
      const it = await opened();
      await it.press();
      it.writer.goes = goes;
      const failed = await it.press({ task: 71 });
      assert.deepEqual([failed.outcome, failed.by, it.writer.sent.length], [goes, 'rule', 2]);
      it.writer.goes = null;
      const later = it.again();
      assert.equal(later.writer.sent.length, 2, 'the app does nothing when it is opened');
      assert.deepEqual((await later.automatic.read()).stopped.map(({ name, task, outcome }) => [name, task, outcome]), [['taking', 'github:example/orders#71', goes]]);
      if (goes === 'refused') assert.equal((await later.press({ task: 71 })).by, 'press');
      assert.equal((await later.press({ task: 72 })).by, 'rule', 'for the others the choice holds');
    }
  });

  test('a crash in the middle leaves the task asking', async () => {
    const it = await opened();
    await it.press();
    it.writer.during = () => new Promise(() => {});
    void it.press({ task: 71 });
    await it.settled();
    assert.deepEqual((await it.again().automatic.read()).stopped.map(({ task, outcome }) => [task, outcome]), [['github:example/orders#71', null]]);
  });

  test('when it cannot be written down that it goes by itself, it asks', async () => {
    const it = await opened();
    await it.press();
    it.disk.full = true;
    assert.equal((await it.press({ task: 71 })).by, 'press');
  });

  test('what changed between the preview and the sending is not sent, with a rule either', async () => {
    const it = await opened();
    await it.press();
    const { preview } = await it.prepare({ task: 71 });
    it.writer.moved = true;
    const result = await it.writes.send(preview.id);
    assert.deepEqual([result.outcome, it.writer.sent.length], ['refused', 1]);
  });

  test('another project opened while the rules are read: it asks', async () => {
    const it = await opened();
    await it.press();
    it.main.during = () => { it.project.open('/work/other'); };
    assert.equal((await it.press({ task: 71 })).by, 'press');
  });

  test('under the example nothing is sent, and nothing is noted against the task', async () => {
    const it = await opened();
    await it.press();
    const { preview } = await it.prepare({ task: 71 });
    it.project.example = true;
    await assert.rejects(it.writes.send(preview.id), /example-open/);
    it.project.example = false;
    assert.deepEqual([it.writer.sent.length, (await it.automatic.read()).stopped], [1, []]);
  });

  test('the rules can be given once, so no part puts its own in their place', async () => {
    const it = await opened();
    assert.throws(() => it.writes.giveRules(async () => ({ how: 'alone' })), /twice/);
  });
});

describe('what a person chooses', () => {
  test('to be asked, or as the group; never more than the group', async () => {
    const it = await opened();
    await it.press();
    await it.automatic.choose('taking', 'ask');
    assert.deepEqual([(await it.automatic.read()).how.taking, (await it.press({ task: 71 })).by], ['ask', 'press']);
    await it.automatic.choose('taking', null);
    assert.deepEqual([(await it.automatic.read()).how.taking, (await it.press({ task: 72 })).by, (await it.press({ task: 73 })).by], ['alone-and-tell', 'press', 'rule']);
    for (const [name, value] of [['taking', 'alone-and-tell'], ['production', 'ask'], ['__proto__', 'ask'], ['taking', 'yes']]) await assert.rejects(it.automatic.choose(name, value), /unexpected/, `${name} ${value}`);
  });

  test('to be asked, while the question of the first time is there: that yes is for once', async () => {
    const it = await opened();
    it.said.during = () => it.automatic.choose('taking', 'ask');
    await it.press();
    it.said.during = () => {};
    await it.automatic.choose('taking', null);
    assert.equal((await it.press({ task: 71 })).by, 'press');
  });

  test('a new project has nothing that goes by itself', async () => {
    const it = await opened({ rules: null });
    const { state, how: all, stopped } = await it.automatic.read();
    assert.deepEqual([state, new Set(Object.values(all)), stopped], ['absent', new Set(['ask']), []]);
  });

  test('a list on this computer that cannot be read asks everything, and a new choice begins from there', async () => {
    const it = await opened();
    await it.press();
    await it.damage();
    const read = await it.automatic.read();
    assert.deepEqual([read.mineRead, read.how.taking, (await it.press({ task: 71 })).by], [false, 'ask', 'press']);
    await it.automatic.choose('taking', null);
    assert.deepEqual((await it.automatic.read()).how, { taking: 'alone-and-tell', analysisReady: 'ask', merged: 'ask', done: 'ask' });
  });

  test('one project knows nothing of another', async () => {
    const it = await opened();
    await it.press();
    it.project.open('/work/other');
    assert.equal((await it.press({ task: 71 })).by, 'press');
  });
});

test('a change without a reason is as it was before the rules', () => {
  assert.equal(whyNotChange(MOVE), null);
});
