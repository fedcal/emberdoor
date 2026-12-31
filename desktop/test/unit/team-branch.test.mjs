/**
 * The team file on its branch (slice C11): real git in a temporary folder, the commands of the part, and the real program
 * of the plugin, which reads back what was written. No model, account or network.
 */
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { teamOf } from '../../src/computer/engine/team-of.mjs';
import { createRuns } from '../../src/services/engine/runs.mjs';
import { commands } from '../../src/parts/team/computer.mjs';
import { commands as departments } from '../../src/parts/departments/computer.mjs';
import { repository } from '../tasks/analysis-repo.mjs';
import { whole } from '../tasks/analysis-text.mjs';
import { taskFrom } from '../tasks/platform.mjs';

const PROGRAM = fileURLToPath(new URL('../../../plugins/emberdoor-core/scripts/task-team.mjs', import.meta.url));
const FILE = 'docs/tasks/70/team.json';
const ADDED = 'emberdoor-legal:privacy-engineer';
const SECURITY = 'emberdoor-dev:appsec-reviewer';
const DIGEST = `sha256:${'a'.repeat(64)}`;

/** Git's list of the branches is kept for two seconds (analysis-branch.mjs). */
const fresh = () => new Promise((resolve) => { setTimeout(resolve, 2100); });

describe('the team file on its branch', { skip: process.platform === 'win32' && 'not tried on Windows' }, () => {
  const made = [];
  after(() => Promise.all(made.map((one) => one.done())));

  async function open({ signed = true, files = { 'docs/tasks/70/analysis.md': whole() } } = {}) {
    const repo = await repository({ signed });
    made.push(repo);
    await repo.commit('analysis/70', files);
    const task = taskFrom({ key: '70' });
    const facts = { task, mapped: null, delivery: null, run: null, me: null, unread: [], taskNow: 't', analysis: { version: 1, blocking: 0, missing: [], document: DIGEST }, approvals: [] };
    const yes = { valid: true, approval: { subject: { kind: 'analysis', id: task.key, version: 1, document: DIGEST, task: 't' }, by: { provider: 'github', accountId: '1' }, answer: 'yes' } };
    const now = { facts: { ...facts, approvals: [yes] }, meanwhile: null, asked: [], history: [], isFull: false, asks: [], says: () => true };
    const history = { add: async (id, line) => { if (now.isFull) throw new Error('no space'); now.history.push([id, line]); now.onRecord?.(id); } };
    const ask = async (folder, question) => {
      now.asked.push(question.ask);
      await now.meanwhile?.(question);
      const run = spawnSync(process.execPath, [PROGRAM], { cwd: folder, input: JSON.stringify(question), env: { PATH: process.env.PATH, HOME: repo.home }, encoding: 'utf8' });
      return JSON.parse(run.stdout);
    };
    const project = { ...repo.given.project, seen: (request) => { if (request.project !== project.folder()) throw Object.assign(new Error('other-project'), { code: 'other-project' }); return repo.folder; } };
    const askToConfirm = async (question) => { now.asks.push(question); return now.says(); };
    const given = { ...repo.given, project, askToConfirm, tell: () => {}, tasks: { history, store: { read: async () => task }, facts: { read: async () => now.facts } } };
    const delivery = { read: async () => ({ state: 'found', repository: 'example/orders' }) };
    const githubRead = { abilities: async () => ({ state: 'ok', value: { account: { provider: 'github', accountId: '583231' } } }) };
    const made_ = commands(given, { ask, delivery, githubRead, now: () => new Date('2026-12-25T10:00:00Z') });
    const request = (more) => ({ project: repo.folder, id: task.id, ...more });
    const read = (more) => made_['team.read'](request(more));
    /** What a page that is drawn now has shown, read without what the test lets happen meanwhile. */
    const shown = async () => { const { meanwhile } = now; now.meanwhile = null; const { seen } = await read(); now.meanwhile = meanwhile; return seen; };
    const change = async (act, more) => made_['team.change'](request({ act, seen: await shown(), ...more }));
    const tip = () => repo.git('rev-parse', 'analysis/70');
    const all = () => repo.git('for-each-ref', '--format=%(refname) %(objectname)');
    return { ...repo, task, now, ask, given, tip, all, read, shown, change, commands: made_ };
  }

  test('a press is one commit on the branch of the analysis that changes the team file and nothing else', async () => {
    const s = await open();
    const [before, from, there] = [await s.state(), s.tip(), s.there()];
    assert.deepEqual(await s.change('add', { agent: ADDED }), { outcome: 'saved' });
    assert.equal(s.git('rev-parse', `${s.tip()}~1`), from);
    assert.equal(s.git('diff-tree', '--no-commit-id', '--name-status', '-r', s.tip()), `A\t${FILE}`);
    assert.deepEqual(await s.state(), before);
    assert.deepEqual(s.there(), there, 'nothing went to the platform');
    const saved = JSON.parse(s.git('show', `${s.tip()}:${FILE}`));
    assert.deepEqual([saved.schema, saved.task, saved.changes.map(({ agent, change, by }) => [agent, change, by.accountId])], ['task-team.v1', '70', [[ADDED, 'added', '583231']]]);
    const view = await s.read();
    assert.deepEqual(view.refused, [], 'the program of the plugin takes what was written');
    assert.ok(view.rows.some((row) => row.id === ADDED && row.by === 'person'));
    const { team, brought, off } = await teamOf(s.task);
    assert.deepEqual([brought, off, team.includes(ADDED), team.includes(SECURITY)], [[ADDED], [], true, true]);
  });

  test('a choice is a line in the history of the task, with who made it, and nothing refused is', async () => {
    const s = await open();
    await s.change('stand-in', { agent: 'emberdoor-dev:appsec-reviewer', kind: 'go' });
    assert.deepEqual(s.now.history, []);
    await s.change('add', { agent: ADDED });
    const commit = s.tip();
    assert.deepEqual(s.now.history, [[s.task.id, { what: 'team', id: `team:${commit}`, act: 'add', agent: ADDED, kind: null, by: { provider: 'github', accountId: '583231' }, commit }]]);
    s.now.isFull = true;
    assert.deepEqual(await s.change('reset'), { outcome: 'saved', isInHistory: false }, 'the choice is on the branch, and it is said that the line is not there');
    assert.notEqual(s.tip(), commit);
  });

  test('a press takes and frees the seat of the agent, by the line in the history and the file on the branch', async () => {
    const s = await open();
    const seats = [];
    const { runs, settled } = createRuns({ engine: { holds: () => [], subscribe: () => {} }, factsOf: async () => s.now.facts, teamOf, onRecord: (listener) => { s.now.onRecord = listener; } });
    runs.seats(({ kind, agent }) => seats.push([kind, agent]));
    runs.of(s.task.id);
    await settled();
    for (const act of ['add', 'remove']) { await s.change(act, { agent: ADDED }); await settled(); }
    assert.deepEqual(seats, [['seat-taken', ADDED], ['seat-freed', ADDED]]);
  });

  test('the engine takes no choice that the program refuses, and none when the program cannot be asked', async () => {
    const s = await open();
    assert.equal(await teamOf(s.task), null, 'nobody chose');
    assert.deepEqual(s.now.asked, [], 'and for that no program is started');
    await s.change('add', { agent: ADDED });
    const by = { provider: 'github', accountId: '9' };
    s.now.meanwhile = async () => { throw new Error('team-no-program'); };
    await assert.rejects(teamOf(s.task), /team-no-program/);
    s.now.meanwhile = null;
    await s.commit('analysis/70', { [FILE]: JSON.stringify({ schema: 'task-team.v1', task: '70', analysis: DIGEST, changes: [{ agent: SECURITY, change: 'removed', by, at: '2026-12-25T10:30:00Z' }] }) });
    await fresh();
    await assert.rejects(teamOf(s.task), /team-not-allowed/);
    await s.commit('analysis/70', { [FILE]: null });
    await fresh();
    const { brought, off, team } = await teamOf(s.task);
    assert.deepEqual([brought, off, team.includes(SECURITY)], [[], [], true], 'a file that is gone is the team as proposed, asked of the program');
  });

  test('only names of the catalogue reach a commit or the history: any other text is refused', async () => {
    const s = await open();
    const at = s.tip();
    const text = 'nobody\n\nSigned-off-by: Marta <marta@example.invalid>';
    for (const [act, more] of [
      ['remove', { agent: text }], ['add', { agent: text }], ['add', { agent: ADDED, kind: text }], ['remove', { agent: { toString: 1 } }],
      ['no-stand-in', { kind: text }], ['no-stand-in', { agent: text }], ['reset', { agent: text }], ['confirm', { agent: text }], ['confirm', { kind: text }],
    ]) assert.deepEqual(await s.change(act, more), { outcome: 'refused', reason: 'not-allowed' }, `${act} ${JSON.stringify(more)}`);
    assert.deepEqual([s.tip(), s.now.history], [at, []]);
  });

  test('a page that is read again starts no program when nothing of its team has changed', async () => {
    const s = await open();
    const { mark } = await s.read();
    s.now.asked.length = 0;
    assert.deepEqual(await s.read({ mark }), { isSame: true });
    assert.deepEqual(s.now.asked, []);
    for (const change of [
      () => { s.now.facts = { ...s.now.facts, run: { phase: 'code', waiting: 0 } }; },
      async () => { await s.commit('analysis/70', { [FILE]: JSON.stringify({ schema: 'task-team.v1', task: '70', analysis: DIGEST, changes: [] }) }); await fresh(); },
    ]) {
      const { mark: before } = await s.read();
      await change();
      const next = await s.read({ mark: before });
      assert.ok(next.rows && next.mark !== before);
    }
  });

  test('the page gets who chose and when', async () => {
    const s = await open();
    await s.change('add', { agent: ADDED });
    s.now.facts = { ...s.now.facts, me: { provider: 'github', accountId: '583231' } };
    assert.deepEqual((await s.read()).choices, [{ agent: ADDED, change: 'added', kind: null, at: '2026-12-25T10:00:00Z', by: { account: '583231', name: null, isMe: true } }]);
  });

  test('reading writes nothing, neither does the page of the departments', async () => {
    const s = await open();
    const [before, refs] = [await s.state(), s.all()];
    const view = await s.read();
    assert.equal(view.stage, 'assigned');
    assert.ok(view.analysisTeam.length > 0);
    await departments(s.given, { ask: s.ask })['departments.read']({ project: s.folder });
    assert.deepEqual([await s.state(), s.all()], [before, refs]);
  });

  test('a team file that changed after it was looked at is not written over', async () => {
    const s = await open();
    await s.change('add', { agent: ADDED });
    let theirs;
    s.now.meanwhile = async (question) => {
      if (question.ask !== 'proposal') return;
      s.now.meanwhile = null;
      theirs = await s.commit('analysis/70', { [FILE]: JSON.stringify({ schema: 'task-team.v1', task: '70', analysis: DIGEST, changes: [] }) });
    };
    assert.deepEqual(await s.change('add', { agent: 'emberdoor-quality:performance-engineer' }), { outcome: 'refused', reason: 'branch-moved' });
    assert.equal(s.tip(), theirs);
  });

  test('a press counts only for the version that was on the page: another analysis is not confirmed unseen', async () => {
    const s = await open();
    await s.change('add', { agent: ADDED });
    const seen = await s.shown();
    const theirs = await s.commit('analysis/70', { 'docs/tasks/70/analysis.md': whole({ goal: 'Another goal.' }) });
    for (const [act, more] of [['confirm', {}], ['add', { agent: 'emberdoor-quality:performance-engineer' }]]) assert.deepEqual(await s.change(act, { ...more, seen }), { outcome: 'refused', reason: 'branch-moved' }, act);
    assert.equal(s.tip(), theirs);
    assert.deepEqual(await s.change('confirm'), { outcome: 'saved' }, 'once it was shown it can be confirmed');
  });

  test('going back to the proposal does not take away a choice of another person that was never shown', async () => {
    const s = await open();
    await s.change('add', { agent: ADDED });
    const seen = await s.shown();
    const other = { agent: 'emberdoor-quality:performance-engineer', change: 'added', by: { provider: 'github', accountId: '9' }, at: '2026-12-25T10:30:00Z' };
    const theirs = await s.commit('analysis/70', { [FILE]: JSON.stringify({ schema: 'task-team.v1', task: '70', analysis: seen.analysis, changes: [other] }) });
    assert.deepEqual(await s.change('reset', { seen }), { outcome: 'refused', reason: 'branch-moved' });
    assert.equal(s.tip(), theirs);
  });

  test('a press that does not say what was shown, or says only half of it, writes nothing', async () => {
    const s = await open();
    const [at, seen] = [s.tip(), await s.shown()];
    for (const said of [undefined, null, {}, { tip: seen.tip }, { analysis: seen.analysis }, { ...seen, analysis: DIGEST }]) assert.deepEqual(await s.change('add', { agent: ADDED, seen: said }), { outcome: 'refused', reason: 'branch-moved' });
    assert.equal(s.tip(), at);
  });

  test('a team file that is a link, or that cannot be read, is written over by no choice, and after a yes by the proposal', async () => {
    const s = await open();
    const blob = s.git('rev-parse', 'main:README.md');
    const tree = (lines) => execFileSync('git', ['mktree'], { cwd: s.top, input: lines, encoding: 'utf8' }).trim();
    const listed = (at) => s.git('ls-tree', at).split('\n').map((line) => `${line}\n`).join('');
    const task70 = tree(`${listed(`${s.tip()}:docs/tasks/70`)}120000 blob ${blob}\tteam.json\n`);
    const root = [['70', 'docs/tasks'], ['tasks', 'docs'], ['docs', null]].reduce((id, [name, parent]) => {
      const others = parent ? '' : listed(s.tip()).split('\n').filter((line) => line && !line.endsWith('\tdocs')).map((line) => `${line}\n`).join('');
      return tree(`${others}040000 tree ${id}\t${name}\n`);
    }, task70);
    s.git('update-ref', 'refs/heads/analysis/70', s.git('commit-tree', root, '-p', s.tip(), '-m', 'a link'));
    const at = s.tip();
    assert.deepEqual([await s.change('add', { agent: ADDED }), s.now.asks], [{ outcome: 'refused', reason: 'team-file-no-file' }, []]);
    // Nothing can be written there, so nobody is asked for a yes that would do nothing.
    assert.deepEqual([await s.change('reset'), s.now.asks], [{ outcome: 'refused', reason: 'team-file-no-file' }, []]);
    assert.deepEqual([(await s.read()).isUnreadable, (await s.read()).fault], [true, 'no-file']);
    await assert.rejects(teamOf(s.task), /team-not-read/);
    assert.equal(s.tip(), at);
    // Taken away first: the helper writes a file through a link, not in its place.
    await s.commit('analysis/70', { [FILE]: null });
    const bad = await s.commit('analysis/70', { [FILE]: '{ not json' });
    // Git's list of the branches is kept for a moment: without the wait the link is still what is read.
    await fresh();
    assert.equal((await s.change('add', { agent: ADDED })).reason, 'team-file-not-read');
    s.now.says = () => false;
    assert.deepEqual([await s.change('reset'), s.now.asks.length], [{ outcome: 'cancelled' }, 1]);
    assert.equal(s.tip(), bad);
  });

  test('back to the proposal takes the place of a file that cannot be read, and of one of another task after saying of which', async () => {
    const other = JSON.stringify({ schema: 'task-team.v1', task: 'PRE-71', analysis: DIGEST, changes: [] });
    const newer = JSON.stringify({ schema: 'task-team.v2', task: '70', analysis: DIGEST, changes: [], more: 'x' });
    for (const [text, line] of [['{ not json', ['confirm.team.reset.unreadable']], ['{}', ['confirm.team.reset.unreadable']], [newer, ['confirm.team.reset.newer']], [other, ['confirm.team.reset.other', { task: 'PRE-71' }]]]) {
      const s = await open({ files: { 'docs/tasks/70/analysis.md': whole(), [FILE]: text } });
      const view = await s.read();
      assert.deepEqual([view.isUnreadable, view.otherTask], [true, text === other ? 'PRE-71' : null]);
      const from = s.tip();
      assert.deepEqual(await s.change('reset'), { outcome: 'saved' });
      assert.deepEqual(s.now.asks, [{ title: ['confirm.team.reset.title'], lines: [line, ['confirm.team.reset.kept']], button: ['confirm.team.reset.button'] }]);
      assert.equal(s.git('rev-parse', `${s.tip()}~1`), from);
      assert.equal(s.git('diff-tree', '--no-commit-id', '--name-status', '-r', s.tip()), `M\t${FILE}`);
      const saved = JSON.parse(s.git('show', `${s.tip()}:${FILE}`));
      assert.deepEqual([saved.task, saved.changes], ['70', []]);
      assert.equal((await s.read()).isUnreadable, false);
      assert.deepEqual(await s.change('add', { agent: ADDED }), { outcome: 'saved' });
      assert.equal(s.now.asks.length, 1, 'a file that can be read is changed without a question, as before');
    }
  });

  test('what changes while that question is open is not written over', async () => {
    const s = await open({ files: { 'docs/tasks/70/analysis.md': whole(), [FILE]: '{ not json' } });
    const from = s.tip();
    const { approvals } = s.now.facts;
    s.now.says = () => { s.now.facts = { ...s.now.facts, approvals: [] }; return true; };
    assert.deepEqual(await s.change('reset'), { outcome: 'refused', reason: 'not-assigned' });
    s.now.facts = { ...s.now.facts, approvals };
    let theirs;
    s.now.says = async () => { theirs = await s.commit('analysis/70', { [FILE]: '{ theirs' }); await fresh(); return true; };
    assert.deepEqual(await s.change('reset'), { outcome: 'refused', reason: 'branch-moved' });
    assert.notEqual(theirs, from);
    assert.equal(s.tip(), theirs);
  });

  test('another project on the page is refused, before and while the choice is made', async () => {
    const s = await open();
    const at = s.tip();
    await assert.rejects(s.commands['team.change']({ project: '/elsewhere', id: s.task.id, act: 'add', agent: ADDED, seen: await s.shown() }), { code: 'other-project' });
    await assert.rejects(s.commands['team.read']({ project: '/elsewhere', id: s.task.id }), { code: 'other-project' });
    let folder = s.folder;
    s.given.project.folder = () => folder;
    s.now.meanwhile = async () => { folder = '/elsewhere'; };
    await assert.rejects(s.change('add', { agent: ADDED }), { code: 'other-project' });
    assert.equal(s.tip(), at);
    await assert.rejects(departments(s.given, { ask: s.ask })['departments.read']({ project: s.folder }), { message: 'other-project' });
    // The engine asks by task, and the records of the tasks are one set for each folder: here only the folder is missing.
    folder = null;
    await assert.rejects(teamOf(s.task), { message: 'no-project' });
  });

  test('the team changes only while the task is assigned', async () => {
    const s = await open();
    const at = s.tip();
    const answered = s.now.facts;
    for (const [facts, stage] of [
      [{ ...answered, approvals: [] }, 'before'],
      [{ ...answered, delivery: { state: 'in_development' } }, 'after'],
      [{ ...answered, approvals: null, unread: ['approvals'] }, 'unknown'],
      [{ ...answered, run: { phase: 'code', waiting: 0 } }, 'after'],
    ]) {
      s.now.facts = facts;
      assert.equal((await s.read()).stage, stage);
      assert.deepEqual(await s.change('add', { agent: ADDED }), { outcome: 'refused', reason: 'not-assigned' }, stage);
    }
    assert.equal(s.tip(), at);
  });

  test('without a name and an address in git nothing is written, and the reason is said', async () => {
    const s = await open({ signed: false });
    const at = s.tip();
    assert.deepEqual(await s.change('add', { agent: ADDED }), { outcome: 'refused', reason: 'no-author' });
    assert.equal(s.tip(), at);
  });

  test('what the program of the plugin refuses is not written', async () => {
    const s = await open();
    const at = s.tip();
    for (const [act, more] of [
      ['add', { agent: 'general-purpose' }],
      ['add', { agent: 'emberdoor-dev:no-such-agent' }],
      ['remove', { agent: 'emberdoor-dev:appsec-reviewer' }],
      ['stand-in', { agent: 'emberdoor-dev:appsec-reviewer', kind: 'go' }],
    ]) assert.equal((await s.change(act, more)).outcome, 'refused', `${act} ${more.agent}`);
    assert.equal(s.tip(), at);
  });
});
