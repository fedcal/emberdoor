/** The panel of the merge (screen E-23) drawn, and what its computer side answers. Every answer is invented. */
import assert from 'node:assert/strict';
import { after, before, describe, test } from 'node:test';
import { defaultPreferences } from '../../src/core/preferences.mjs';
import { createSession } from '../../src/core/session.mjs';
import { EVERY_PART, ON } from '../../src/parts/index.mjs';
import { commands } from '../../src/parts/taskMerge/computer.mjs';
import { createGithubCalls } from '../../src/computer/tasks/github-calls.mjs';
import { ANSWERS } from '../allowed/index.mjs';
import { bundleScreens } from '../native/bundle.mjs';
import { createMergeGithub, HEAD, NEW_HEAD, TASK } from '../tasks/merge-github.mjs';

const VIEW = ANSWERS['taskMerge.read'];
const STEP = { step: 'ready-to-merge', at: 'ready-to-merge', waitsFor: 'me', action: null, missing: ['delivery'], why: ANSWERS['task.read'].step.why, lapsed: null, notValid: 0 };
const RECORD = { id: TASK, key: '70', source: { provider: 'github', place: 'example/orders', url: null }, fields: { title: { read: 'Invented' }, text: { read: '' }, state: { read: 'Todo' }, assignees: { read: [] } }, comments: [], unread: [], readAt: '2026-01-01T00:00:00Z' };

/** The computer side over an invented GitHub. `made` is the commit of the task's branch on this computer. */
function computer({ made = HEAD, pulls = 1 } = {}) {
  const github = createMergeGithub();
  // The branch of a task is its key.
  github.pull = { ...github.pull, head: { ...github.pull.head, ref: '70' } };
  const inner = github.startProgram;
  const startProgram = async (file, args, options) => {
    if (!args.at(-1).includes('/pulls?')) return inner(file, args, options);
    const list = Array.from({ length: pulls }, () => ({ ...github.pull, base: { ...github.pull.base, sha: 'a'.repeat(40) }, title: 'Export' }));
    return { code: 0, stdout: `HTTP/2.0 200 OK\r\nDate: ${new Date().toUTCString()}\r\n\r\n${JSON.stringify(list)}`, stderr: '', reason: null, program: 9 };
  };
  const gh = { start: (args, options) => startProgram('gh', args, options) };
  const prepared = [];
  const writes = { prepare: async (change, about) => { prepared.push([change, about]); return { state: 'no', reason: 'changed', detail: 'moved-head' }; } };
  const given = { project: { seen: () => '/work/orders' }, tasks: { store: { read: async () => RECORD }, writes } };
  const asked = commands(given, { calls: createGithubCalls({ gh, now: () => new Date() }), work: { read: async () => (made ? { state: 'found', commit: made } : { state: 'absent' }) }, files: async () => ['src/a.mjs'] });
  return { github, asked, prepared };
}

describe('what the computer side says before a merge', () => {
  const read = (s) => s.asked['taskMerge.read']({ id: TASK });
  test('a pull request with nothing in the way, and its commit', async () => {
    const view = await read(computer());
    assert.deepEqual([view.state, view.blocker, view.head, view.base, view.targets], ['read', null, HEAD, 'develop', ['develop', 'rilascio-1.6']]);
  });
  test('a commit that is not the one of the result stops it', async () => {
    const view = await read(computer({ made: NEW_HEAD }));
    assert.equal(view.blocker.detail, 'moved-since-result');
  });
  test('a conflict comes with the files that both branches changed', async () => {
    const s = computer();
    s.github.pull = { ...s.github.pull, mergeable: false, mergeable_state: 'dirty' };
    const view = await read(s);
    assert.deepEqual([view.blocker.detail, view.conflicting], ['merge-conflict', ['src/a.mjs']]);
  });
  test('no pull request, and more than one, are said', async () => {
    assert.equal((await read(computer({ pulls: 0 }))).state, 'no-pull');
    assert.equal((await read(computer({ pulls: 2 }))).state, 'many-pulls');
  });
  test('the merge is of what was shown: another commit, or something not shown, is not prepared', async () => {
    const s = computer();
    assert.equal((await s.asked['taskMerge.merge']({ id: TASK, head: HEAD })).outcome, 'stale');
    await read(s);
    assert.equal((await s.asked['taskMerge.merge']({ id: TASK, head: NEW_HEAD })).outcome, 'stale');
    assert.equal(s.prepared.length, 0);
    assert.deepEqual(await s.asked['taskMerge.merge']({ id: TASK, head: HEAD }), { outcome: 'refused', reason: 'changed', detail: 'moved-head' });
    assert.deepEqual([s.prepared[0][0].with.head, s.prepared[0][1]], [HEAD, { task: TASK }]);
  });
  test('after a reading that is blocked there is nothing to press', async () => {
    const s = computer();
    s.github.runs = [];
    await read(s);
    assert.equal((await s.asked['taskMerge.merge']({ id: TASK, head: HEAD })).outcome, 'stale');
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

  for (const language of ['en', 'it']) {
    test(`with nothing in the way the button is there, in ${language}`, async () => {
      const page = await drawn(VIEW, language);
      assert.ok(page.includes(asDrawn(words(language)['taskMerge.free'])));
      assert.ok(page.includes('id="merge"'));
    });
    test(`what stops it takes the button away and says why, in ${language}`, async () => {
      const page = await drawn({ ...VIEW, blocker: { reason: 'not-allowed', detail: 'merge-conflict' }, conflicting: ['src/a.mjs'] }, language);
      assert.ok(!page.includes('id="merge"'));
      assert.ok(page.includes(asDrawn(words(language)['taskMerge.both'])) && page.includes('src/a.mjs'));
    });
    test(`an end that nobody knows says so and offers only a look, in ${language}`, async () => {
      const page = await drawn(VIEW, language, { outcome: 'unknown', writeId: 'w-1' });
      assert.ok(page.includes(asDrawn(words(language)['taskMerge.unknown'])));
      assert.ok(page.includes('id="look-merge"'));
    });
  }
  test('what was read back is the only thing that is said to be merged', async () => {
    assert.ok((await drawn(VIEW, 'en', { outcome: 'done' })).includes('id="merge-done"'));
    assert.ok(!(await drawn(VIEW, 'en', { outcome: 'refused', reason: 'no-right' })).includes('id="merge-done"'));
  });
});
