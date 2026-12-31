/** The versions of an analysis on its branch, and what the page asks for: read, correct, save, send (slice T7). The repositories are real, in a temporary folder. */
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { createAnalysisBranch } from '../../src/computer/tasks/analysis-branch.mjs';
import { runProgram } from '../../src/computer/tasks/program.mjs';
import { commands } from '../../src/parts/analysis/computer.mjs';
import { createDrafts } from '../../src/services/tasks/drafts.mjs';
import { createMemoryStore } from '../memory-store.mjs';
import { repository } from '../tasks/analysis-repo.mjs';
import { whole } from '../tasks/analysis-text.mjs';
import { taskFrom } from '../tasks/platform.mjs';

describe('the versions on their branch', { skip: process.platform === 'win32' && 'not tried on Windows' }, () => {
  const made = [];
  after(() => Promise.all(made.map((one) => one.done())));
  const AUTHOR = { name: 'Marta Riva', email: 'marta@example.invalid' };
  const PATH = 'docs/tasks/70/analysis.md';
  async function open(options) {
    const repo = await repository(options);
    made.push(repo);
    const branch = createAnalysisBranch(repo.given);
    const save = (more = {}) => branch.save(repo.folder, { key: '70', language: 'en', text: whole(), seen: null, message: 'Analysis of 70, version 1', author: AUTHOR, at: '2026-12-25T10:00:00Z', ...more });
    return { ...repo, branch, save, read: (key = '70') => branch.read(repo.folder, key) };
  }

  test('a save is a commit on the branch of the task, and nothing that the person has open changes', async () => {
    const s = await open();
    const [before, there] = [await s.state(), s.there()];
    assert.equal((await s.read()).state, 'absent');
    const first = await s.save();
    assert.equal(first.ok, true);
    const text = whole({ goal: 'Another reason, è così.\r\n' });
    const second = await s.save({ text, seen: first.commit, message: 'Analysis of 70, version 2' });
    assert.deepEqual(await s.state(), before);
    assert.deepEqual([s.refs(), s.there()], [['refs/heads/analysis/70'], there], 'nothing went to the platform');
    const found = await s.read();
    assert.deepEqual([found.state, found.language, found.path, found.commit, found.text, found.relation, found.unsent, found.there], ['found', 'en', PATH, second.commit, text, 'only-here', [first.commit, second.commit], null]);
    assert.deepEqual(found.versions.map(({ number, commit, by, at }) => [number, commit, by, at]), [[1, first.commit, 'Marta Riva', '2026-12-25T10:00:00Z'], [2, second.commit, 'Marta Riva', '2026-12-25T10:00:00Z']]);
    assert.equal(found.versions[0].text, whole());
    assert.equal(found.document, `sha256:${createHash('sha256').update(text).digest('hex')}`);
    assert.equal(s.git('rev-parse', `${first.commit}~1`), s.git('rev-parse', 'main'), 'it begins at the main branch, and not at the one that is open');
  });

  test('one that was saved by hand outside the app is a version, with the name of who saved it', async () => {
    const s = await open();
    const first = await s.save();
    const byHand = await s.commit('analysis/70', { [PATH]: whole({ risks: 'One.' }) });
    await s.commit('analysis/70', { 'docs/tasks/70/approvals/1.json': '{}' });
    const { versions, commit } = await createAnalysisBranch(s.given).read(s.folder, '70');
    assert.deepEqual([commit, versions.map(({ number, by }) => [number, by])], [byHand, [[1, 'Marta Riva'], [2, 'Luca']]], 'an answer beside it is no version');
    assert.equal((await createAnalysisBranch(s.given).save(s.folder, { key: '70', language: 'en', text: whole(), seen: first.commit, message: 'x', author: AUTHOR, at: '2026-12-25T11:00:00Z' })).detail, 'other-version', 'and a save does not take its place unseen');
  });

  test('two languages, a link and a name in other letters are errors, and nothing is saved over them', async () => {
    const s = await open();
    await s.commit('analysis/70', { [PATH]: whole(), 'docs/tasks/70/analisi.md': whole({}, 'it') });
    await s.commit('analysis/71', { 'docs/tasks/71/Analysis.md': whole() });
    await s.commit('analysis/72', { 'docs/tasks/72/analysis.md': 'x'.repeat(1024 * 1024 + 1) });
    await s.commit('analysis/73', { 'docs/tasks/73/analysis.md': Buffer.from([0x23, 0x20, 0xff, 0xfe]) });
    assert.deepEqual(await Promise.all(['70', '71', '72', '73'].map(async (key) => (await s.read(key)).state)), ['two-languages', 'other-name', 'too-large', 'not-utf8']);
    const at = s.git('rev-parse', 'analysis/70');
    assert.deepEqual([(await s.save()).detail, s.git('rev-parse', 'analysis/70')], ['two-languages', at]);
    const blob = s.git('rev-parse', 'main:README.md');
    const tree = (lines) => execFileSync('git', ['mktree'], { cwd: s.top, input: lines, encoding: 'utf8' }).trim();
    const link = ['analysis.md', '74', 'tasks', 'docs'].reduce((id, name, i) => tree(`${i === 0 ? '120000 blob' : '040000 tree'} ${id}\t${name}\n`), blob);
    s.git('update-ref', 'refs/heads/analysis/74', s.git('commit-tree', link, '-p', 'main', '-m', 'x'));
    assert.equal((await createAnalysisBranch(s.given).read(s.folder, '74')).state, 'not-a-file');
  });

  test('a newer one of the platform is read, and the next version goes on from it', async () => {
    const s = await open();
    const first = await s.save();
    s.git('push', '-q', 'origin', 'analysis/70');
    s.git('fetch', '-q');
    assert.deepEqual([(await createAnalysisBranch(s.given).read(s.folder, '70')).relation], ['same']);
    const newer = await s.commit('analysis/70', { [PATH]: whole({ risks: 'From a colleague.' }) });
    s.git('push', '-q', 'origin', 'analysis/70');
    s.git('fetch', '-q');
    s.git('update-ref', 'refs/heads/analysis/70', first.commit);
    const branch = createAnalysisBranch(s.given);
    const behind = await branch.read(s.folder, '70');
    assert.deepEqual([behind.relation, behind.commit, behind.versions.length, behind.unsent], ['behind', newer, 2, []]);
    const third = await branch.save(s.folder, { key: '70', language: 'en', text: whole({ risks: 'Both.' }), seen: newer, message: 'x', author: AUTHOR, at: '2026-12-25T11:00:00Z' });
    assert.equal(s.git('rev-parse', `${third.commit}~1`), newer);
    assert.deepEqual([(await branch.read(s.folder, '70')).relation, (await branch.read(s.folder, '70')).unsent], ['ahead', [third.commit]]);
    // Only on the platform: a branch of this computer is made from it.
    s.git('update-ref', '-d', 'refs/heads/analysis/70');
    const again = createAnalysisBranch(s.given);
    assert.equal((await again.read(s.folder, '70')).commit, newer);
    const fourth = await again.save(s.folder, { key: '70', language: 'en', text: whole({ risks: 'Again.' }), seen: newer, message: 'x', author: AUTHOR, at: '2026-12-25T12:00:00Z' });
    assert.equal(s.git('rev-parse', `${fourth.commit}~1`), newer);
  });

  test('two branches that have parted are told, and nothing is saved', async () => {
    const s = await open();
    const base = await s.commit('analysis/70', { [PATH]: whole() });
    await s.commit('analysis/70', { [PATH]: whole({ risks: 'There.' }) });
    s.git('push', '-q', 'origin', 'analysis/70');
    s.git('fetch', '-q');
    s.git('update-ref', 'refs/heads/analysis/70', base);
    const mine = await s.commit('analysis/70', { [PATH]: whole({ risks: 'Here.' }) });
    const { relation, commit, unsent } = await s.read();
    assert.deepEqual([relation, commit, unsent], ['apart', mine, null]);
    assert.equal((await s.save({ seen: mine, text: whole({ risks: 'More.' }) })).detail, 'apart');
  });

  test('a branch that somebody has open is not moved', async () => {
    const s = await open();
    const { commit } = await s.save();
    s.git('worktree', 'add', '-q', `${s.home}/open`, 'analysis/70');
    const { detail, folder } = await s.save({ seen: commit, text: whole({ risks: 'More.' }) });
    assert.deepEqual([detail, folder], ['branch-in-use', `${s.home}/open`], 'and the person is told where it is open');
    assert.equal(s.git('rev-parse', 'analysis/70'), commit);
    s.git('-C', folder, 'switch', '-q', '--detach');
    assert.equal((await s.save({ seen: commit, text: whole({ risks: 'More.' }) })).ok, true, 'a folder that only looks at the commit is in nobody\u2019s way');
    assert.deepEqual([s.git('-C', folder, 'rev-parse', 'HEAD'), s.git('-C', folder, 'status', '--porcelain')], [commit, '']);
  });

  test('a branch that somebody has open is not moved either to where the platform is', async () => {
    const s = await open();
    const { commit } = await s.save();
    const newer = await s.commit('analysis/70', { [PATH]: whole({ risks: 'From a colleague.' }) });
    s.git('push', '-q', 'origin', 'analysis/70');
    s.git('fetch', '-q');
    s.git('update-ref', 'refs/heads/analysis/70', commit);
    s.git('worktree', 'add', '-q', `${s.home}/open`, 'analysis/70');
    const branch = createAnalysisBranch(s.given);
    assert.equal((await branch.read(s.folder, '70')).relation, 'behind');
    const more = { key: '70', language: 'en', text: whole({ risks: 'More.' }), seen: newer, message: 'x', author: AUTHOR, at: '2026-12-25T11:00:00Z' };
    const said = await branch.save(s.folder, more);
    assert.deepEqual([said.detail, said.folder], ['branch-in-use', `${s.home}/open`]);
    assert.equal(s.git('rev-parse', 'analysis/70'), commit, 'the files that are open there would look changed');
  });

  test('a project with no platform, one inside a bigger repository, and one whose main branch is not known', async () => {
    const alone = await open({ platform: false });
    const { commit } = await alone.save({ key: 'LOCAL-t7kq2m' });
    const found = await alone.read('LOCAL-t7kq2m');
    assert.deepEqual([found.commit, found.unsent, found.path], [commit, [], 'docs/tasks/LOCAL-t7kq2m/analysis.md']);
    const inside = await open({ at: 'apps/shop' });
    await inside.save({ language: 'it', text: whole({}, 'it') });
    assert.equal((await inside.read()).path, 'apps/shop/docs/tasks/70/analisi.md');
    const lost = await open();
    lost.git('remote', 'set-head', 'origin', '-d');
    assert.equal((await lost.save()).detail, 'no-main-branch');
    const { given } = lost;
    assert.equal((await createAnalysisBranch({ ...given, project: { ...given.project, folder: () => lost.home } }).read(lost.home, '70')).state, 'no-repository');
  });

  test('after the merge, when its branch is gone, it is read from the main one', async () => {
    const s = await open();
    await s.commit('main', { [PATH]: whole() });
    s.git('push', '-q', 'origin', 'main');
    s.git('fetch', '-q');
    const { state, isMerged, versions } = await s.read();
    assert.deepEqual([state, isMerged, versions.length], ['found', true, 1]);
  });

  test('when a part of the history is not here, nobody knows which version it is', async () => {
    const s = await open();
    const first = await s.save();
    await s.save({ seen: first.commit, text: whole({ risks: 'More.' }) });
    s.git('push', '-q', 'origin', 'analysis/70');
    const copy = `${s.home}/copy`;
    execFileSync('git', ['clone', '-q', '--depth=1', '--branch', 'analysis/70', `file://${s.remote}`, copy], { stdio: 'ignore' });
    assert.equal((await createAnalysisBranch({ ...s.given, project: { ...s.given.project, folder: () => copy } }).read(copy, '70')).state, 'history-not-read');
  });

  test('under the example nothing is saved and nothing is noted', async () => {
    const s = await open();
    const branch = createAnalysisBranch({ ...s.given, project: { ...s.given.project, changing: () => async () => { throw new Error('example-open'); } } });
    await assert.rejects(branch.save(s.folder, { key: '70' }), { message: 'example-open' });
    await assert.rejects(branch.sent(s.folder, { key: '70' }), { message: 'example-open' });
    assert.deepEqual(s.refs(), []);
  });

  test('the name of who saves is the one that the person gave to git', async () => {
    const [s, nobody] = [await open(), await open({ signed: false })];
    assert.deepEqual(await s.branch.author(s.folder), { ...AUTHOR, emails: [AUTHOR.email] });
    assert.equal(await nobody.branch.author(nobody.folder), null);
  });

  test('many tasks without an analysis ask git once', async () => {
    const s = await open();
    let asked = 0;
    const branch = createAnalysisBranch(s.given, { startProgram: (...args) => { asked += 1; return runProgram(...args); } });
    await Promise.all(Array.from({ length: 300 }, (_, i) => branch.read(s.folder, String(i + 1000))));
    assert.ok(asked < 12, `${asked} programs`);
  });

  /* ---------------------------------------------------------------- the commands */

  const taskOf = (local) => (local ? taskFrom({ provider: 'local', place: '', sourceId: 'LOCAL-t7kq2m' }) : taskFrom());
  async function wired({ local = false, outcome = 'done', askToConfirm = async () => true, ...options } = {}) {
    const s = await open(options);
    const task = taskOf(local);
    const { store } = createMemoryStore();
    const [facts, prepared, told] = [new Map(), [], []];
    const project = { ...s.given.project, need: () => s.folder, seen: () => s.folder };
    const drafts = createDrafts({ dataStore: store, project });
    const writes = {
      prepare: async (change, about) => { prepared.push({ change, about }); return { state: 'ready', preview: { id: 'p', change } }; },
      send: async () => ({ outcome, calls: [{ what: 'commit', after: prepared.at(-1).change.with.commit, outcome }] }),
    };
    const tasks = { store: { read: async (id) => (id === task.id ? task : null) }, drafts, writes, facts: { give: (name, read) => facts.set(name, read), read: async () => ({ taskNow: `sha256:${'0'.repeat(64)}` }) } };
    const all = commands({ ...s.given, project, tasks, delivery: { read: async () => ({ state: 'found', repository: 'example/orders' }) }, tell: (name) => told.push(name), askToConfirm });
    const say = (name, more = {}) => all[name]({ id: task.id, ...more });
    const draft = (text, base = null) => drafts.save(task.id, { language: 'en', base, text, typing: null, place: null });
    return { ...s, task, prepared, told, say, draft, drafts, fact: () => facts.get('analysis')(task) };
  }

  test('a draft becomes a version, and then it is no draft any more', async () => {
    const s = await wired();
    assert.equal(await s.fact(), null);
    await assert.rejects(s.say('analysis.save'), { message: 'analysis-no-draft' });
    await s.draft(whole({ questions: '- [ ] And the shop?', risks: '' }));
    assert.deepEqual(await s.say('analysis.save'), { outcome: 'saved', number: 1 });
    assert.equal((await s.drafts.read(s.task.id)).state, 'absent');
    const { version, document, blocking, missing, approvable } = await s.fact();
    assert.deepEqual([approvable, version, blocking, missing, /^sha256:[a-f0-9]{64}$/.test(document)], [true, 1, 1, ['section:risks'], true]);
    assert.match(s.git('log', '-1', '--format=%B%an', 'analysis/70'), /^Analysis of 70, version 1\n\nTask-Text: sha256:0{64}\n+Marta Riva$/);
    assert.deepEqual(s.told, ['task']);
  });

  test('a version is the text that the person had before them, to the last character', async () => {
    const s = await wired();
    const text = `Before the first part, è così.  \r\n\r\n${whole({ goal: 'A line  \nwith two spaces\t' })}\n\n\n`;
    await s.draft(text);
    await s.say('analysis.save');
    const { commit } = await createAnalysisBranch(s.given).read(s.folder, '70');
    assert.equal(execFileSync('git', ['cat-file', 'blob', `${commit}:${PATH}`], { cwd: s.top, encoding: 'utf8' }), text);
  });

  test('a draft that cannot be saved stays, and says why', async () => {
    const s = await wired();
    await s.draft(whole());
    await s.say('analysis.save');
    const { commit, text } = await s.read();
    const base = { commit, text };
    const refused = async (words, from = base) => { await s.draft(words, from); const answer = await s.say('analysis.save'); assert.equal((await s.drafts.read(s.task.id)).state, 'found'); return answer; };
    assert.deepEqual(await refused(whole().replace('**C2.** The old time is free again', '**C2.** The customer moves it').replace('**C1.** The customer moves it', '**C1.** Something else')), { outcome: 'refused', reason: 'number-moved', numbers: ['C2'] });
    assert.equal((await refused(whole(), base)).reason, 'same-files');
    assert.equal((await refused(whole({ risks: 'x' }), null)).reason, 'other-version');
    await s.draft('a\u200bb', base);
    await assert.rejects(s.say('analysis.save'), { message: 'analysis-hidden-signs' });
    await s.drafts.save(s.task.id, { language: 'en', base, text: whole({ risks: 'x' }), typing: { field: 'risks:0', text: 'half' }, place: null });
    await assert.rejects(s.say('analysis.save'), { message: 'analysis-still-typing' });
    const nobody = await wired({ signed: false });
    await nobody.draft(whole());
    await assert.rejects(nobody.say('analysis.save'), { message: 'analysis-no-author' });
  });

  test('what nobody can read is never a fact', async () => {
    const s = await wired();
    await s.commit('analysis/70', { [PATH]: whole(), 'docs/tasks/70/analisi.md': whole({}, 'it') });
    await assert.rejects(s.fact(), { message: 'analysis-two-languages' });
    const other = await wired();
    await other.commit('analysis/70', { [PATH]: '\u0000'.repeat(10) + '`'.repeat(3) });
    const fact = await other.fact().catch((error) => error.message);
    assert.ok(fact === 'analysis-unreadable' || fact.missing.length > 11);
  });

  test('the versions go out one by one, each from where the one before it ended', async () => {
    const s = await wired();
    await s.draft(whole());
    await s.say('analysis.save');
    const one = await s.read();
    await s.draft(whole({ risks: 'More.' }), { commit: one.commit, text: one.text });
    await s.say('analysis.save');
    const main = s.git('rev-parse', 'main');
    assert.equal((await s.say('analysis.prepare')).left, 2);
    assert.deepEqual(s.prepared[0], { change: { kind: 'commit', place: 'example/orders', target: 'analysis/70', with: { commit: one.commit, expected: null, base: main }, because: '' }, about: { task: s.task.id } });
    assert.equal((await s.say('analysis.send', { preview: 'p' })).outcome, 'done');
    assert.equal((await s.say('analysis.prepare')).left, 1);
    assert.deepEqual([s.prepared[1].change.with.expected, s.prepared[1].change.with.base], [one.commit, null]);
    await s.say('analysis.send', { preview: 'p' });
    await assert.rejects(s.say('analysis.prepare'), { message: 'analysis-all-sent' });
    assert.equal(s.there().length, 1, 'the stand-in sent nothing, and only the service of the writes could');
  });

  test('a sending that is not certain changes nothing of what is known', async () => {
    const s = await wired({ outcome: 'unknown' });
    await s.draft(whole());
    await s.say('analysis.save');
    await s.say('analysis.prepare');
    await s.say('analysis.send', { preview: 'p' });
    assert.equal((await s.say('analysis.prepare')).left, 1);
  });

  test('the analysis of a task that is only here is never sent, whatever the page asks', async () => {
    for (const platform of [true, false]) {
      const s = await wired({ local: true, platform });
      await s.draft(whole());
      assert.equal((await s.say('analysis.save')).outcome, 'saved');
      const there = s.there();
      await assert.rejects(s.say('analysis.prepare'), { message: 'analysis-stays-here' });
      await assert.rejects(s.say('analysis.send', { preview: 'p' }), { message: 'analysis-stays-here' });
      assert.deepEqual([s.prepared, s.there(), s.refs()], [[], there, ['refs/heads/analysis/LOCAL-t7kq2m']]);
    }
  });

  /* ---------------------------------------------------------------- reading and correcting */

  /** A task with one version, saved by hand, and what the page does to correct it. */
  async function corrected(more = {}) {
    const s = await wired(more);
    await s.commit('analysis/70', { [PATH]: whole({ risks: 'One.\n\nTwo.' }) });
    let view = null;
    const press = async (name, given = {}) => { view = await s.say(`analysis.${name}`, { stamp: view?.stamp, ...given }); return view; };
    return { ...s, press, part: (id) => view.parts.find((one) => one.id === id) };
  }

  test('what is read says its version, what it lacks and who wrote it, and an older version is there as it was', async () => {
    const s = await wired();
    const { platform, ...absent } = await s.say('analysis.read');
    assert.ok(!Number.isNaN(Date.parse(platform.fetched)));
    assert.deepEqual(absent, { state: 'absent', where: { branch: 'analysis/70', files: [PATH, 'docs/tasks/70/analisi.md'] }, isLocal: false, draft: { state: 'absent', at: null } });
    await s.commit('analysis/70', { [PATH]: whole({ risks: 'One.' }) });
    await s.draft(whole({ risks: '[See](https://example.com/a) and [the goal](#goal).', estimate: '' }), { commit: (await createAnalysisBranch(s.given).read(s.folder, '70')).commit, text: whole({ risks: 'One.' }) });
    await new Promise((go) => { setTimeout(go, 2100); });
    await s.say('analysis.save');
    const now = await s.say('analysis.read');
    assert.deepEqual([now.number, now.last, now.missing, now.open, now.unsent, now.file], [2, 2, ['section:estimate'], [], 2, PATH]);
    assert.deepEqual(now.writers.filter(({ id }) => ['goal', 'risks'].includes(id)).map(({ names }) => names), [['Luca'], ['Marta Riva']]);
    assert.deepEqual([now.brief.outcome, now.brief.estimate], ['Something about outcome.', null]);
    assert.deepEqual([now.touches.problem, now.touches.unknown], ['no-table', 16]);
    const links = JSON.stringify(now.page.blocks).match(/"kind":"\w+"/g);
    assert.deepEqual(links, ['"kind":"refused"', '"kind":"heading"'], 'no address can be pressed');
    const first = await s.say('analysis.read', { version: 1 });
    assert.deepEqual([first.number, first.last, first.missing, first.brief.estimate], [1, 2, [], 'Something about estimate.']);
  });

  test('a paragraph is typed, kept and put back; when nothing is left of it there is no draft', async () => {
    const s = await corrected();
    await s.press('edit');
    assert.deepEqual([s.part('risks').pieces.map(({ text, by, isMine }) => [text, by, isMine]), s.part('risks').isChanged], [[['One.', 'Luca', false], ['Two.', 'Luca', false]], false]);
    const { stamp } = await s.press('edit');
    const { at } = await s.say('analysis.type', { stamp, field: 'risks:1', text: 'Two, bet' });
    assert.ok(!Number.isNaN(Date.parse(at)));
    const again = await s.press('edit');
    assert.deepEqual([again.typing, again.place, again.wasThere], [{ field: 'risks:1', text: 'Two, bet' }, 'risks', true]);
    await assert.rejects(s.say('analysis.back', { stamp, part: 'risks' }), { message: 'analysis-still-typing' });
    await s.press('keep', { field: 'risks:1', text: 'Two, better.' });
    assert.deepEqual([s.part('risks').pieces[1].isMine, s.part('risks').changes.map(({ kind, text }) => [kind, text])], [true, [['same', 'One.'], ['same', ''], ['removed', 'Two.'], ['added', 'Two, better.']]]);
    await assert.rejects(s.say('analysis.keep', { stamp, field: 'risks:0', text: 'x' }), { message: 'analysis-changed' }, 'a request about the text of before');
    await s.press('back', { part: 'risks' });
    assert.deepEqual([s.part('risks').isChanged, (await s.drafts.read(s.task.id)).state], [false, 'absent']);
  });

  test('to take a paragraph away the person says yes, and what breaks the document is refused', async () => {
    const answers = [false, true];
    const s = await corrected({ askToConfirm: async () => answers.shift() });
    await s.press('edit');
    assert.equal((await s.press('keep', { field: 'risks:0', text: ' ' })).parts.find(({ id }) => id === 'risks').pieces.length, 2);
    await s.press('keep', { field: 'risks:0', text: '' });
    assert.deepEqual(s.part('risks').pieces.map(({ text }) => text), ['Two.']);
    for (const [text, message] of [['## Risks', 'analysis-breaks-parts'], ['a\u200bb', 'analysis-hidden-signs']]) await assert.rejects(s.press('keep', { field: 'risks:0', text }), { message });
  });

  test('a version that arrived meanwhile is joined part by part, and where both wrote the person chooses', async () => {
    const s = await corrected();
    await s.press('edit');
    await s.press('keep', { field: 'risks:1', text: 'Mine.' });
    await s.commit('analysis/70', { [PATH]: whole({ risks: 'One.\n\nTheirs.', estimate: 'Longer.' }) });
    await new Promise((go) => { setTimeout(go, 2100); });
    assert.equal((await s.say('analysis.save')).reason, 'other-version');
    const { moved } = await s.press('edit');
    assert.deepEqual([moved.kind, moved.number, moved.by, moved.changed, moved.conflicts.map(({ id }) => id)], ['newer', 2, 'Luca', ['estimate'], ['risks']]);
    await assert.rejects(s.press('join', { choices: {}, seen: moved.commit }), { message: 'analysis-choose' });
    assert.match(moved.commit, /^[0-9a-f]{40}$/);
    const other = await s.press('join', { choices: { risks: 'mine' }, seen: moved.commit.replace(/^./, (one) => (one === '0' ? '1' : '0')) });
    assert.deepEqual([other.moved.commit, other.moved.conflicts.map(({ id }) => id), s.part('risks').pieces[1].text], [moved.commit, ['risks'], 'Mine.'], 'a choice about another version joins nothing');
    await s.press('join', { choices: { risks: 'mine' }, seen: moved.commit });
    assert.deepEqual([s.part('risks').pieces[1].text, s.part('estimate').pieces[0].text, s.part('estimate').isChanged], ['Mine.', 'Longer.', false]);
    assert.deepEqual(await s.say('analysis.save'), { outcome: 'saved', number: 3 });
  });

  test('a draft is thrown away only after a yes', async () => {
    const answers = [false, true];
    const s = await corrected({ askToConfirm: async () => answers.shift() });
    await s.press('edit');
    await s.press('keep', { field: 'risks:1', text: 'Mine.' });
    assert.deepEqual([await s.say('analysis.discard'), (await s.drafts.read(s.task.id)).state], [{ gone: false }, 'found']);
    assert.deepEqual([await s.say('analysis.discard'), (await s.drafts.read(s.task.id)).state], [{ gone: true }, 'absent']);
  });
});
