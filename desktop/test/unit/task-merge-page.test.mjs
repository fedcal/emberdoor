/** The panel of the merge (screen E-23) drawn, and what its computer side answers. Every answer is invented. */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { createGithubCalls } from '../../src/computer/tasks/github-calls.mjs';
import { createGithubMerge } from '../../src/computer/tasks/github-merge.mjs';
import { defaultPreferences } from '../../src/core/preferences.mjs';
import { createSession } from '../../src/core/session.mjs';
import { EVERY_PART, ON } from '../../src/parts/index.mjs';
import { commands } from '../../src/parts/taskMerge/computer.mjs';
import { createHistory } from '../../src/services/tasks/history.mjs';
import { createWrites } from '../../src/services/tasks/writes.mjs';
import { ANSWERS } from '../allowed/index.mjs';
import { createMemoryStore } from '../memory-store.mjs';
import { bundleScreens } from '../native/bundle.mjs';
import { givenOf } from '../tasks/github.mjs';
import { createMergeGithub, HEAD, NEW_HEAD, TASK } from '../tasks/merge-github.mjs';

const VIEW = ANSWERS['taskMerge.read'];
/** Interface 1.3: the button is there only at `ready-to-merge`, with the action of this part and nothing missing. */
const STEP = { step: 'ready-to-merge', at: 'ready-to-merge', waitsFor: 'me', action: 'taskMerge', missing: [], why: ANSWERS['task.read'].step.why, lapsed: null, notValid: 0 };
const RECORD = { id: TASK, key: '70', source: { provider: 'github', place: 'example/orders', url: null }, fields: { title: { read: 'Invented' }, text: { read: '' }, state: { read: 'Todo' }, assignees: { read: [] } }, comments: [], unread: [], readAt: '2026-01-01T00:00:00Z' };

const sha = (letter) => `sha256:${letter.repeat(64)}`;
/** What a merge takes (interface 1.3): the delivery record says `mergeable`, and nothing that may hold it was left unread. */
const FACTS = { task: RECORD, mapped: ['mergeable'], analysis: null, approvals: [], taskNow: sha('b'), delivery: { state: 'mergeable', since: '2026-12-25T08:00:00Z' }, deliveryRead: { answer: 'known', confirmed: true, change: 'open', released: false }, run: null, me: { provider: 'github', accountId: '583231' }, unread: [] };
const analysis = { version: 2, document: sha('a'), blocking: 0, missing: [] };
const answered = (answer, more = {}) => ({ valid: true, approval: { subject: { kind: 'analysis', id: '70', version: 2, document: sha('a'), task: sha('b') }, answer, by: FACTS.me }, ...more });

/** The computer side over an invented GitHub, with the one path for writing. `made` is the branch's commit on this computer. */
function computer({ made = HEAD, git = 'found', press = () => true, facts = {} } = {}) {
  const [known, here] = [{ ...FACTS, ...facts }, { git, made }];
  const github = createMergeGithub();
  // The branch of a task is its key.
  github.pull = { ...github.pull, head: { ...github.pull.head, ref: '70' } };
  const now = () => new Date('2026-12-25T10:00:00Z');
  const githubMerge = createGithubMerge(givenOf(), { startProgram: github.startProgram, now, wait: async () => {} });
  const dataStore = createMemoryStore().store;
  const writes = createWrites({ dataStore, askToConfirm: async () => press(github), tasks: { history: createHistory({ dataStore, now }), store: {} }, now, githubMerge });
  const told = [];
  const given = { project: { seen: () => '/work/orders', folder: () => '/work/orders' }, tell: (name) => told.push(name), tasks: { store: { read: async () => RECORD }, facts: { read: async () => ({ ...known }) }, writes } };
  const asked = commands(given, {
    calls: createGithubCalls({ gh: { start: (args, options) => github.startProgram('gh', args, options) }, now }),
    work: { read: async () => (here.git === 'found' ? { state: 'found', commit: here.made } : { state: here.git }) },
    files: async () => ['src/a.mjs'],
  });
  const read = () => asked['taskMerge.read']({ id: TASK });
  const merge = (head = HEAD) => asked['taskMerge.merge']({ id: TASK, head });
  const look = (writeId) => asked['taskMerge.look']({ id: TASK, writeId });
  return { github, asked, read, merge, look, told, know: (more) => Object.assign(known, more), move: (more) => Object.assign(here, more) };
}

/** [what, the facts, why it is not merged, what is missing]: requirement 234 begins at "ready to merge", and interface 1.3 says what that takes. */
const NOT_READY = [
  ['a task that nobody began', { mapped: ['planned'], delivery: null }, 'task.why.planned', []],
  ['a card that somebody moved, without a record', { delivery: null }, 'task.why.platform-only', ['delivery']],
  ['a record that says that the checks go on', { delivery: { state: 'in_verification', since: null } }, 'task.why.differs', []],
  ['a record that could not be read', { delivery: null, unread: ['delivery'] }, 'task.why.mergeable', ['delivery']],
  ['a record that GitHub does not confirm', { deliveryRead: { answer: 'known', confirmed: false, change: null } }, 'task.why.record-only', ['delivery']],
  ['a record that GitHub was not asked about', { deliveryRead: { answer: 'known', confirmed: null, change: null } }, 'task.why.record-only', ['delivery']],
  ['a record of which nobody says how it was read', { deliveryRead: null }, 'task.why.record-only', ['delivery']],
  ['approvals that could not be read', { approvals: null, unread: ['approvals'] }, 'task.why.mergeable', ['approvals']],
  ['an approval that lapsed', { analysis, approvals: [answered('yes')], taskNow: sha('c') }, 'task.why.lapsed', []],
  ['an analysis that nobody approved', { analysis }, 'task.why.not-approved', []],
  ['a withdrawal that waits to be written', { analysis, approvals: [answered('yes'), answered('withdrawn', { written: false })] }, 'task.why.lapsed', []],
  ['agents at work', { run: { phase: 'code', waiting: 0 }, mapped: ['in_development'] }, 'task.why.agents', []],
  ['an account that nobody knows', { me: null }, 'task.why.mergeable', ['me']],
];

describe('what the computer side says before and after a merge', () => {
  test('a pull request with nothing in the way comes with the whole preview, and nothing is sent', async () => {
    const s = computer();
    const view = await s.read();
    assert.deepEqual([view.state, view.blocker, view.head, view.base, view.targets], ['read', null, HEAD, 'develop', ['develop', 'rilascio-1.6']]);
    assert.equal(view.preview.account, 'octocat');
    assert.deepEqual(view.preview.rows.map(({ what }) => what), ['merge', 'commit', 'base', 'source', 'way']);
    assert.deepEqual(s.github.sent, []);
  });
  for (const [name, facts, why, missing] of NOT_READY) {
    test(`${name}: nothing is prepared, the page says why, and the command merges nothing`, async () => {
      const s = computer({ facts });
      const view = await s.read();
      assert.deepEqual([view.state, view.preview, view.notYet.why[0], view.notYet.missing], ['read', null, why, missing]);
      assert.deepEqual([(await s.merge()).outcome, s.github.sent], ['stale', []]);
    });
    test(`${name}, only after the page was read: the press merges nothing`, async () => {
      const s = computer();
      assert.ok((await s.read()).preview);
      s.know(facts);
      assert.deepEqual([(await s.merge()).outcome, s.github.sent], ['stale', []]);
    });
  }
  test('an approved analysis lets it go', async () => {
    const s = computer({ facts: { analysis, approvals: [answered('yes')] } });
    assert.equal((await s.read()).notYet, null);
    assert.equal((await s.merge()).outcome, 'done');
  });
  test('a commit that is not the one of the result stops it', async () => {
    const view = await computer({ made: NEW_HEAD }).read();
    assert.deepEqual([view.blocker.detail, view.preview], ['moved-since-result', null]);
  });
  test('a result that was never read here is not merged, and a branch that git cannot read is not the same as one that is not here (T35)', async () => {
    for (const [git, detail] of [['absent', 'not-read-here'], ['unreadable', 'not-readable-here'], ['no-repository', 'not-readable-here']]) {
      const s = computer({ git });
      const view = await s.read();
      assert.deepEqual([view.blocker.detail, view.preview, (await s.merge()).outcome, s.github.sent], [detail, null, 'stale', []], git);
    }
  });
  test('a branch that changed or went away here after the page was read is not merged', async () => {
    for (const change of [{ made: NEW_HEAD }, { git: 'absent' }, { git: 'unreadable' }]) {
      const s = computer();
      await s.read();
      s.move(change);
      assert.deepEqual([(await s.merge()).outcome, s.github.sent], ['stale', []], JSON.stringify(change));
    }
  });
  test('a repository that only squashes is not merged from here: the commit would not be in the branch', async () => {
    const s = computer();
    s.github.repository = { ...s.github.repository, allow_merge_commit: false, allow_squash_merge: true };
    assert.equal((await s.read()).blocker.detail, 'no-merge-way');
  });
  test('a conflict comes with the files that both branches changed', async () => {
    const s = computer();
    s.github.pull = { ...s.github.pull, mergeable: false, mergeable_state: 'dirty' };
    const view = await s.read();
    assert.deepEqual([view.blocker.detail, view.conflicting], ['merge-conflict', ['src/a.mjs']]);
  });
  test('no pull request, and more than one open, are said', async () => {
    const s = computer();
    s.github.pulls = [];
    assert.equal((await s.read()).state, 'no-pull');
    const open = { ...s.github.pull, title: 'Export', base: { ref: 'develop', sha: 'a'.repeat(40) } };
    s.github.pulls = [open, { ...open, number: 119 }];
    assert.equal((await s.read()).state, 'many-pulls');
  });
  test('the merge is of what was shown, once', async () => {
    const s = computer();
    assert.equal((await s.merge()).outcome, 'stale');
    await s.read();
    assert.equal((await s.merge(NEW_HEAD)).outcome, 'stale');
    assert.equal((await s.merge()).outcome, 'done');
    assert.equal((await s.merge()).outcome, 'stale');
    assert.equal(s.github.sent.length, 1);
  });
  test('a commit that arrives during the dialog sends nothing', async () => {
    const s = computer({ press: (github) => { github.pull = { ...github.pull, head: { ...github.pull.head, sha: NEW_HEAD } }; return true; } });
    await s.read();
    assert.deepEqual([(await s.merge()).detail, s.github.sent.length], ['moved-head', 0]);
  });
  test('after it was merged the page says so, and does not ask for a pull request', async () => {
    const s = computer();
    await s.read();
    await s.merge();
    const view = await s.read();
    assert.deepEqual([view.state, view.number, view.base, view.held], ['merged', 118, 'develop', null]);
  });
  test('a merge that nobody knows of holds the button, also when the app reads again', async () => {
    const s = computer();
    await s.read();
    s.github.goes = 'lost';
    const { outcome, writeId } = await s.merge();
    assert.equal(outcome, 'unknown');
    const view = await s.read();
    assert.deepEqual([view.held, view.preview ?? null], [writeId, null]);
    // It did arrive: the page says merged, and the open write is still there to be looked at.
    assert.equal(view.state, 'merged');
    s.github.pull = { ...s.github.pull, state: 'open', merged: false };
    const still = await s.read();
    assert.deepEqual([still.state, still.held, still.preview], ['read', writeId, null]);
    assert.equal((await s.merge()).outcome, 'stale');
  });
  test('the rest of the page is read again after a merge, also one that nobody knows of, and after a look at it', async () => {
    const s = computer();
    await s.read();
    assert.deepEqual([(await s.merge(NEW_HEAD)).outcome, s.told], ['stale', []], 'nothing was sent');
    assert.deepEqual([(await s.merge()).outcome, s.told], ['done', ['task']]);
    const other = computer();
    await other.read();
    other.github.goes = 'lost';
    const { outcome, writeId } = await other.merge();
    assert.deepEqual([outcome, other.told], ['unknown', ['task']]);
    await other.look(writeId);
    assert.deepEqual(other.told, ['task', 'task']);
  });
  test('after a reading that is blocked there is nothing to press', async () => {
    const s = computer();
    s.github.runs = [];
    await s.read();
    assert.equal((await s.merge()).outcome, 'stale');
  });
});

describe('the panel of the merge in the window', { skip: !ON.tasks }, () => {
  const ORDERS = { name: 'orders', path: '/work/orders' };
  /** The window on task A, with a merge that nobody knows the end of; the answer to a look comes when `answerLook` is called. */
  async function looking() {
    const reads = [];
    let answerLook;
    const looked = new Promise((resolve) => { answerLook = () => resolve({ ok: true, data: { outcome: 'done' } }); });
    const replies = { 'app.state': { settings: defaultPreferences('en'), person: '', version: '0.0.0', project: null }, ...ANSWERS, 'project.choose': ORDERS };
    const ask = async (command, input) => {
      if (command === 'taskMerge.look') return looked;
      if (command === 'taskMerge.read') { reads.push(input.id); return { ok: true, data: { ...VIEW, preview: null, held: `held-${input.id}` } }; }
      return { ok: true, data: command === 'settings.change' ? input : replies[command] };
    };
    const session = createSession({ ask, parts: EVERY_PART });
    await session.start();
    await session.chooseProject();
    await session.readMerge('A');
    return { session, reads, answerLook };
  }
  test('an answer that comes late does not take the place of another task', async () => {
    const { session, reads, answerLook } = await looking();
    const look = session.lookMerge('held-A');
    await session.readMerge('B');
    answerLook();
    await look;
    const { id, view, answer } = session.getState().taskMerge;
    assert.deepEqual([id, view.held, answer, reads], ['B', 'held-B', null, ['A', 'B']]);
  });
  test('an answer for the task that is still there is said, and the panel is read again', async () => {
    const { session, reads, answerLook } = await looking();
    const look = session.lookMerge('held-A');
    answerLook();
    await look;
    assert.deepEqual([session.getState().taskMerge.answer.outcome, reads], ['done', ['A', 'A']]);
  });
});

describe('the merge drawn', { skip: !ON.tasks }, () => {
  let bundled;
  before(async () => { bundled = await bundleScreens(); });
  after(() => bundled?.remove());
  async function drawn(view, language = 'en', answer = null) {
    const replies = { 'app.state': { settings: defaultPreferences(language), person: '', version: '0.0.0', project: null }, 'project.choose': { name: 'orders', path: '/work/orders' }, ...ANSWERS, 'task.read': { task: RECORD, step: STEP, unread: [] }, 'taskMerge.read': view, 'taskMerge.merge': answer };
    const ask = async (command, input) => ({ ok: true, data: command === 'settings.change' ? input : replies[command] });
    const session = createSession({ ask, parts: EVERY_PART });
    await session.start();
    await session.chooseProject();
    await session.openTask(TASK);
    await session.show('task');
    await session.readMerge(TASK);
    if (answer) await session.mergeWork();
    return bundled.drawing.draw(session, ask);
  }
  const words = (language) => EVERY_PART.find((part) => part.id === 'taskMerge').words[language];
  const asDrawn = (text) => text.replaceAll('"', '&quot;').replaceAll('\'', '&#x27;');
  const pressable = (page) => page.includes('id="merge"');

  for (const language of ['en', 'it']) {
    test(`with nothing in the way the preview and the button are there, in ${language}`, async () => {
      const page = await drawn(VIEW, language);
      assert.ok(page.includes(asDrawn(words(language)['taskMerge.free'])) && page.includes('octocat'));
      assert.ok(pressable(page));
    });
    test(`what stops it takes the button away and says why, in ${language}`, async () => {
      const page = await drawn({ ...VIEW, preview: null, blocker: { reason: 'not-allowed', detail: 'merge-conflict' }, conflicting: ['src/a.mjs'] }, language);
      assert.ok(!pressable(page));
      assert.ok(page.includes(asDrawn(words(language)['taskMerge.both'])) && page.includes('src/a.mjs'));
    });
    test(`an end that nobody knows offers a look and no button, in ${language}`, async () => {
      const page = await drawn({ ...VIEW, preview: null, held: 'w-1', blocker: { reason: 'not-allowed', detail: 'one-is-unknown' } }, language);
      assert.ok(page.includes(asDrawn(words(language)['taskMerge.unknown'])));
      assert.ok(page.includes('id="look-merge"') && !pressable(page));
    });
    test(`what was merged says so, in ${language}`, async () => {
      const page = await drawn({ state: 'merged', number: 118, base: 'develop', commit: HEAD, held: null }, language);
      assert.ok(page.includes('id="merge-done"') && !pressable(page));
    });
  }
  for (const language of ['en', 'it']) {
    test(`without the delivery record there is no button, and the page names it, in ${language}`, async () => {
      const page = await drawn({ ...VIEW, preview: null, notYet: { why: ['task.why.platform-only', { state: 'Ready' }], missing: ['delivery'] } }, language);
      const task = EVERY_PART.find((part) => part.id === 'task').words[language];
      assert.ok(!pressable(page) && page.includes('id="merge-blocked"'));
      assert.ok(page.split(asDrawn(task['task.next.needs'].replace('{names}', task['task.fact.delivery']))).length > 1);
    });
    test(`a result that was not read here leads to it, in ${language}`, async () => {
      for (const [detail, text] of [['not-read-here', 'taskMerge.not-read'], ['not-readable-here', 'taskMerge.unreadable']]) {
        const page = await drawn({ ...VIEW, preview: null, blocker: { reason: 'not-allowed', detail } }, language);
        assert.ok(!pressable(page) && page.includes('id="merge-result"') && page.includes(asDrawn(words(language)[text])), detail);
      }
    });
  }
  test('a press that was refused never says merged', async () => {
    assert.ok(!(await drawn(VIEW, 'en', { outcome: 'refused', reason: 'no-right' })).includes('id="merge-done"'));
  });
});
