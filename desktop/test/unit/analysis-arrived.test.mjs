/** What arrives while an analysis is corrected: nothing that a person typed is lost, and nothing of a colleague goes away unseen (E-14). */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { page, TWO, until } from '../tasks/analysis-page.mjs';
import { whole } from '../tasks/analysis-text.mjs';

test('a version that arrives before the first letter loses nothing of what is typed after it', async () => {
  for (const arrives of [(s) => s.branch.add(whole({ risks: 'One.\n\nTwo.', estimate: 'Longer.' })), (s) => s.branch.answer('absent'), (s) => s.branch.answer('two-languages'), (s) => s.branch.answer('git-silent')]) {
    const s = await page({ texts: [TWO] });
    await s.press('correct-analysis');
    await s.press('analysis-piece-risks-0-open');
    arrives(s);
    s.type('analysis-piece-risks-0', 'My long correction');
    await until(() => !s.session.isUnsaved() || s.byId('analysis-lost'));
    assert.equal(s.byId('analysis-lost'), undefined, 'it is saved');
    await s.press('keep-piece');
    assert.match(s.words(), /My long correction[\s\S]*Parts that you changed: 1\./);
    assert.ok(s.byId('analysis-moved') && s.byId('discard-analysis'));
    const again = await page({ texts: [TWO], store: s.store });
    await again.press('correct-analysis');
    assert.match(again.words(), /My long correction/, 'also after the window was lost');
  }
});

test('the version that arrived before the first letter is told, and the corrections go on from it', async () => {
  const s = await page({ texts: [TWO] });
  await s.press('correct-analysis');
  await s.press('analysis-piece-risks-0-open');
  s.branch.add(whole({ risks: 'One.\n\nTwo.', estimate: 'Longer.' }));
  s.type('analysis-piece-risks-0', 'Mine.');
  await s.press('keep-piece');
  assert.match(s.words(), /Luca Conti saved version 2[\s\S]*It changes: Estimate\./);
  await s.press('join-analysis');
  await s.press('save-analysis');
  assert.deepEqual([s.status(), s.session.getState().analysis.data.number], ['analysis.saved', 3]);
  const saved = (await s.branch.read()).text;
  assert.ok(saved.includes('Mine.\n\nTwo.') && saved.includes('Longer.'));
});

test('after everything was put back and a version arrives, what is typed next is saved too', async () => {
  const s = await page({ texts: [TWO] });
  await s.press('correct-analysis');
  await s.press('analysis-piece-risks-0-open');
  s.type('analysis-piece-risks-0', 'Mine.');
  await s.press('keep-piece');
  await s.press('analysis-back-risks');
  s.branch.add(whole({ estimate: 'Longer.' }));
  await s.press('analysis-piece-risks-1-open');
  s.type('analysis-piece-risks-1', 'Another one.');
  await s.press('keep-piece');
  assert.deepEqual([s.byId('analysis-piece-risks-1'), s.status()], [undefined, undefined], 'the paragraph is kept');
  assert.match(s.words(), /Another one\.[\s\S]*Parts that you changed: 1\./);
});

test('a choice counts only for the two texts that were shown: when a third arrives they are shown again', async () => {
  const s = await page({ texts: [TWO] });
  await s.press('correct-analysis');
  await s.press('analysis-piece-risks-1-open');
  s.type('analysis-piece-risks-1', 'Mine.');
  await s.press('keep-piece');
  s.branch.add(whole({ risks: 'One.\n\nTheirs.' }));
  await s.press('leave-correcting');
  await s.press('correct-analysis');
  s.session.chooseText('risks', 'mine');
  s.branch.add(whole({ risks: 'One.\n\nTheirs.\n\nA third risk.' }), 'Sara Neri');
  await s.press('join-analysis');
  assert.deepEqual([s.status(), s.focus()], ['analysis.moved.again', 'analysis-moved']);
  assert.match(s.words(), /Sara Neri saved version 3[\s\S]*A third risk\.[\s\S]*Mine\./);
  assert.ok(s.byId('join-analysis').props.disabled && s.byId('save-analysis').props.disabled, 'nothing is chosen any more');
  s.session.chooseText('risks', 'theirs');
  await s.press('join-analysis');
  assert.equal(s.status(), 'analysis.joined');
  assert.match(s.words(), /A third risk\./);
});

test('a choice does not stay for a version that arrives while a paragraph is not let go', async () => {
  const s = await page({ texts: [TWO], agreed: false });
  await s.press('correct-analysis');
  await s.press('analysis-piece-risks-1-open');
  s.type('analysis-piece-risks-1', 'Mine.');
  await s.press('keep-piece');
  s.branch.add(whole({ risks: 'One.\n\nTheirs.' }));
  await s.press('leave-correcting');
  await s.press('correct-analysis');
  s.session.chooseText('risks', 'mine');
  await s.press('analysis-piece-goal-0-open');
  s.type('analysis-piece-goal-0', '');
  s.branch.add(whole({ risks: 'One.\n\nA third text.' }));
  await s.press('keep-piece');
  assert.match(s.words(), /A third text\./);
  assert.deepEqual(s.session.getState().analysisEdit.choices, {});
});

test('the same holds after the corrections went on from another version, and were then put back', async () => {
  const s = await page({ texts: [TWO] });
  const correct = async (id, text) => { await s.press(`analysis-piece-${id}-open`); s.type(`analysis-piece-${id}`, text); await s.press('keep-piece'); };
  await s.press('correct-analysis');
  await correct('risks-0', 'Mine.');
  s.branch.add(whole({ risks: 'One.\n\nTwo.', estimate: 'Longer.' }));
  await s.press('leave-correcting');
  await s.press('correct-analysis');
  await s.press('join-analysis');
  await s.press('analysis-back-risks');
  s.branch.add(whole({ risks: 'One.\n\nTwo.', estimate: 'Longer still.' }));
  await correct('risks-1', 'Another one.');
  assert.equal(s.byId('analysis-piece-risks-1'), undefined, 'the paragraph is kept');
  assert.match(s.words(), /saved version 3[\s\S]*Another one\.[\s\S]*Parts that you changed: 1\./);
});
