/**
 * A file that begins with a byte order mark, as some editors write it. The mark stays where it is, it is no part of the text, and
 * no page and no dialog draws it as a sign that nobody explains.
 */
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { createAnalysisBranch } from '../../src/computer/tasks/analysis-branch.mjs';
import { createDigest } from '../../src/computer/tasks/digest.mjs';
import { markBetween, marksInDifference, withoutMark } from '../../src/core/tasks/byte-order-mark.mjs';
import { dialogOf } from '../../src/core/tasks/write-dialog.mjs';
import { joined, withPart } from '../../src/parts/analysis/pieces.mjs';
import { pageOf } from '../../src/parts/analysis/page.mjs';
import { commands } from '../../src/parts/analysis/computer.mjs';
import writeWords from '../../src/parts/task/write-words.mjs';
import { createDrafts } from '../../src/services/tasks/drafts.mjs';
import { createMemoryStore } from '../memory-store.mjs';
import { page } from '../tasks/analysis-page.mjs';
import { repository } from '../tasks/analysis-repo.mjs';
import { whole } from '../tasks/analysis-text.mjs';
import { approvalsWorld, withTable } from '../tasks/approvals.mjs';
import { taskFrom } from '../tasks/platform.mjs';

const MARK = '\ufeff';
const TWO = `${MARK}${whole({ risks: 'One.\n\nTwo.' })}`;
const PATH = 'docs/tasks/70/analysis.md';
/** The mark, and the sign that is drawn for what nobody sees. */
const DRAWN = /[\ufeff\ufffd]/;
/** Without the title, so that the mark is right before a part. */
const bare = (more) => whole(more).replace('# Move a booking\n\n', '');

test('only the one at the very start is the mark of the file', () => {
  assert.deepEqual([withoutMark(`${MARK}a`), withoutMark(`a${MARK}`), withoutMark(`${MARK}${MARK}a`), withoutMark('')], ['a', `a${MARK}`, `${MARK}a`, '']);
  assert.deepEqual([markBetween('a', `${MARK}a`), markBetween(`${MARK}a`, 'b'), markBetween(`${MARK}a`, `${MARK}b`), markBetween('a', 'b')], ['added', 'removed', 'there', null]);
});

describe('correcting', () => {
  test('a version goes on from one that begins with the mark, and only what was corrected changes', async () => {
    const s = await page({ texts: [TWO] });
    assert.doesNotMatch(s.words(), DRAWN);
    await s.press('correct-analysis');
    await s.press('analysis-piece-risks-1-open');
    s.type('analysis-piece-risks-1', 'Two, corrected.');
    await s.press('keep-piece');
    assert.doesNotMatch(s.words(), DRAWN);
    await s.press('save-analysis');
    const { text, versions } = await s.branch.read();
    assert.deepEqual([versions.length, text], [2, TWO.replace('Two.', 'Two, corrected.')]);
  });

  test('another sign that nobody sees is refused as before, the same one further on included', async () => {
    const s = await page({ texts: [TWO] });
    await s.press('correct-analysis');
    await s.press('analysis-piece-risks-1-open');
    s.type('analysis-piece-risks-1', `${MARK}Two.`);
    await s.press('keep-piece');
    assert.equal(s.status(), 'error.analysis-hidden-signs');
    for (const text of [`${MARK}${TWO}`, TWO.replace('Two.', `Two.${MARK}`)]) {
      const other = await page({ texts: [text] });
      await other.press('correct-analysis');
      await other.press('analysis-piece-risks-0-open');
      other.type('analysis-piece-risks-0', 'One, corrected.');
      await other.press('keep-piece');
      await other.press('save-analysis');
      assert.equal((await other.branch.read()).versions.length, 1);
    }
  });

  test('a part goes back to what it was, and the mark stays', () => {
    const [before, now] = [`${MARK}${bare()}`, `${MARK}${bare({ goal: 'Mine.' })}`];
    assert.deepEqual(withPart(now, before, 'en', 'goal'), { ok: true, text: before });
    assert.equal(withPart(now, bare(), 'en', 'goal').text, before);
    assert.equal(withPart(bare({ goal: 'Mine.' }), before, 'en', 'goal').text, bare());
  });

  test('of two people who changed the text, a mark that comes or goes is no choice, and is not in what they see', () => {
    const join = (base, mine, theirs) => joined({ language: 'en', base, mine, theirs });
    const [old, mine, theirs] = [bare(), bare({ goal: 'Mine.' }), bare({ risks: 'Theirs.' })];
    const both = bare({ goal: 'Mine.', risks: 'Theirs.' });
    assert.deepEqual([join(old, mine, MARK + theirs).text, join(old, MARK + mine, theirs).text, join(old, MARK + mine, MARK + theirs).text], [MARK + both, MARK + both, MARK + both]);
    assert.deepEqual([join(MARK + old, MARK + mine, theirs).text, join(MARK + old, mine, MARK + theirs).text, join(MARK + old, MARK + mine, MARK + theirs).text], [both, both, MARK + both]);
    const { conflicts } = join(old, mine, MARK + bare({ goal: 'Theirs.' }));
    assert.deepEqual(conflicts.map(({ id }) => id), ['goal']);
    assert.doesNotMatch(JSON.stringify(conflicts), DRAWN);
  });
});

test('a text that cannot be laid out says that the mark is there, and does not draw it', async () => {
  const long = Array.from({ length: 4000 }, (_, i) => `- a **b** c${i}`).join('\n');
  assert.equal(pageOf(MARK).state, 'empty');
  assert.deepEqual(pageOf(TWO), pageOf(withoutMark(TWO)), 'one that is laid out is the same page, and counts no hidden sign');
  for (const [language, words] of [['en', /The file begins with a sign that nobody sees, the byte order mark/], ['it', /Il file comincia con un segno/]]) {
    const s = await page({ texts: [MARK + long], language });
    assert.match(s.words(), words);
    assert.doesNotMatch(s.words(), DRAWN);
  }
  assert.doesNotMatch((await page({ texts: [long] })).words(), /byte order mark/);
});

describe('what is sent', { skip: process.platform === 'win32' && 'not tried on Windows' }, () => {
  const made = [];
  after(() => Promise.all(made.map((one) => one.done())));

  test('in a real repository the bytes stay, and the difference of git says what happened to the mark', async () => {
    const s = await repository();
    made.push(s);
    const difference = (from, to) => s.git('-c', 'core.quotePath=false', 'diff-tree', '-r', '-p', '--full-index', from, to);
    const main = s.git('rev-parse', 'main');
    const first = await s.commit('analysis/70', { [PATH]: TWO });
    const branch = createAnalysisBranch(s.given);
    const task = taskFrom();
    const drafts = createDrafts({ dataStore: createMemoryStore().store, project: { need: () => s.folder, folder: () => s.folder } });
    const tasks = { store: { read: async () => task }, drafts, facts: { give() {}, read: async () => ({ taskNow: `sha256:${'0'.repeat(64)}` }) } };
    const all = commands({ project: { ...s.given.project, seen: () => s.folder }, tasks, tell() {}, askToConfirm: async () => true }, { branch });
    const { stamp } = await all['analysis.edit']({ id: task.id });
    await all['analysis.keep']({ id: task.id, field: 'risks:1', text: 'Two, corrected.', stamp });
    assert.deepEqual(await all['analysis.save']({ id: task.id }), { outcome: 'saved', number: 2 });
    const now = await branch.read(s.folder, '70');
    const text = TWO.replace('Two.', 'Two, corrected.');
    assert.deepEqual([now.text, now.document], [text, createDigest().sha256(text)]);
    const second = marksInDifference(difference(first, now.commit));
    assert.deepEqual([second.marks, second.text], [[], difference(first, now.commit)], 'the first line is not in it, so nothing is said');
    const title = await s.commit('analysis/70', { [PATH]: text.replace('Move', 'Moving') });
    const gone = await s.commit('analysis/70', { [PATH]: withoutMark(text) });
    for (const [from, to, marks] of [[main, first, ['added']], [now.commit, title, ['there']], [now.commit, gone, ['removed']], [gone, now.commit, ['added']]]) {
      const said = marksInDifference(difference(from, to));
      assert.deepEqual([said.marks, DRAWN.test(said.text)], [marks, false]);
    }
  });

  test('a mark that is not at the start of the file is still a sign that nobody sees', () => {
    for (const difference of ['@@ -4,2 +4,2 @@\n a\n-b\n+\ufeffc', '@@ -1,2 +1,2 @@\n a\n-b\n+\ufeffc', '@@ -4,2 +4 @@\n-\ufeffb\n a', '@@ -0,0 +1 @@\n+\ufeff\ufeffa']) assert.match(marksInDifference(difference).text, /\ufeff/);
  });

  const files = (value) => ({ state: 'ready', preview: { id: 'p', account: 'marta', change: { kind: 'commit', place: 'example/orders', target: 'analysis/70' }, done: 0, calls: [{ what: 'commit', before: null, after: '1'.repeat(40), more: [{ name: 'files', value }] }] } });
  const ONLY = '@@ -1,2 +1,2 @@\n-# Move\n+\ufeff# Move\n a';

  test('the page and the dialog say it in words', async () => {
    for (const [language, words] of [['en', /now begins with a sign that nobody sees, the byte order mark/], ['it', /adesso comincia con un segno/]]) {
      const s = await page({ language, prepared: files(ONLY) });
      await s.press('prepare-analysis');
      assert.match(s.words(), words);
      assert.doesNotMatch(s.words(), DRAWN);
    }
    const { lines } = dialogOf(files(ONLY).preview);
    const names = lines.map(([key]) => key);
    assert.ok(names.includes('confirm.task.write.mark.added') && !names.includes('confirm.task.write.hidden'), names.join());
    assert.doesNotMatch(JSON.stringify(lines), DRAWN);
    assert.ok(dialogOf(files('@@ -4 +4 @@\n-a\n+\ufeffb').preview).lines.some(([key]) => key === 'confirm.task.write.hidden'));
    for (const texts of [writeWords.en, writeWords.it]) for (const mark of ['added', 'removed', 'there']) assert.equal(texts[`confirm.task.write.mark.${mark}`], texts[`task.write.mark.${mark}`]);
  });
});

test('a yes that lapsed because the mark came or went says so, and shows no two lines that look the same', async () => {
  const text = whole({ changes: withTable({}) });
  for (const [before, now, mark] of [[text, MARK + text, 'added'], [MARK + text, text, 'removed'], [MARK + text, MARK + text.replace('Move', 'Moving'), 'there']]) {
    const world = approvalsWorld({ text: before });
    await world.approve();
    world.save(now);
    const { lapsed, change } = await world.look();
    assert.deepEqual([lapsed, change.mark, DRAWN.test(JSON.stringify(change.lines)), change.lines.length > 0], ['analysis-changed', mark, false, mark === 'there']);
  }
});
