/** Matching the steps to the states of Jira (screen E-03, slice J2): where they come from, and which file they are written in. */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { commands } from '../../src/parts/taskStates/computer.mjs';
import { ALLOWED, answers, issue, JIRA_PLACE, JIRA_TASK, onJira, withPages } from '../tasks/jira-pages.mjs';
import { fileOf } from '../tasks/jira.mjs';

const NO_FILE = { state: 'absent', text: null };
/** The page over the invented Jira. `folder` is tracker.json of the working folder, `main` that of the main branch. */
function states(it, { folder = null, main = null } = {}) {
  const proposed = [];
  const run = it.run(commands(it.given, {
    platform: () => ({ places: async () => { throw new Error('GitHub is not asked'); } }), jira: () => it.jira, clock: () => 0,
    mainBranchFile: { read: async () => (main === null ? NO_FILE : { state: 'read', text: main, branch: 'main' }) },
    projectFileWriter: { read: async () => ({ text: folder, problem: null }), propose: async (...given) => { proposed.push(given[2].next); return { outcome: 'shown', id: 'p-1', lines: [] }; } },
  }));
  return { proposed, run: (name, more) => run(`taskStates.${name}`, more) };
}
const keep = async (it, ...issues) => {
  for (const one of issues) {
    it.site.jira.faults[`GET /issue/${one.key}`] = answers(one);
    await it.store.save([(await it.jira.read(`jira:${JIRA_PLACE}#${one.key}`)).value]);
  }
};

test('the states are those of the tasks that are here, those where they can go, and those of the file', withPages({}, async (it) => {
  await keep(it, issue(70), issue(71, 'To Do'), issue(72, 'On Hold'));
  const page = await states(it, { folder: JSON.stringify({ stepStates: { done: 'Shipped' } }) }).run('read');
  assert.deepEqual([page.state, page.provider, page.isFound, page.boards, page.board], ['read', 'jira', true, [], null]);
  assert.equal(page.partly, 'not-found-or-no-right', 'Jira did not say where PRE-72 can go');
  assert.deepEqual(page.options, ['Done', 'In Progress', 'On Hold', 'Shipped', 'To Do']);
  assert.deepEqual([page.counts, page.gone, page.choice.map], [{ 'To Do': 2, 'On Hold': 1 }, [], { done: 'Shipped' }], 'nobody has seen that the state of the file is gone');
}));

test('what is saved says that the map is of Jira, and one that says another platform is left as it is', withPages({}, async (it) => {
  await keep(it, issue(70));
  const mine = states(it);
  const { choice } = await mine.run('read');
  assert.equal(choice.map['in-analysis'], 'In Progress', 'a proposal by the names');
  assert.equal((await mine.run('preview', choice)).outcome, 'shown');
  const { provider, stepStates } = JSON.parse(mine.proposed[0]);
  assert.deepEqual([provider, stepStates['to-do']], ['jira', 'To Do']);
}));

test('when Jira does not say where a task can go the page has what is here, with why; without tasks nothing is invented', async () => {
  await withPages({}, async (it) => {
    assert.deepEqual((await states(it).run('read')).options, []);
    await keep(it, issue(70));
    it.site.jira.faults['GET /myself'] = answers({}, 401);
    const page = await states(it).run('read');
    assert.deepEqual([page.options, page.partly], [['To Do'], 'key-refused']);
  })();
  const it = await onJira({ file: fileOf({ site: 'http://elsewhere.example' }), faults: ALLOWED });
  const page = await states(it).run('read');
  it.close();
  assert.deepEqual([page.state, page.provider, page.reason], ['failed', 'jira', 'bad-site']);
});

test('the step of a task of Jira is read by the map of Jira, and never by one of the other platform', withPages({}, async (it) => {
  const givers = new Map();
  it.given.tasks.facts = { give: (name, read) => givers.set(name, read) };
  await keep(it, issue(70, 'In Progress'));
  states(it, { main: JSON.stringify({ provider: 'jira', stepStates: { 'in-development': 'In Progress' } }) });
  const task = await it.store.read(JIRA_TASK);
  assert.deepEqual(await givers.get('mapped')(task), ['in_development']);
  assert.equal(await givers.get('mapped')({ ...task, source: { ...task.source, provider: 'github' } }), null);
}));
