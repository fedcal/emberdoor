/** What a person types on the page of an analysis while the app is saving or taking something away: none of it is lost. */
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { open, until } from '../tasks/write-page.mjs';
import { whole } from '../tasks/analysis-text.mjs';

/** `work` happens while the answer to `command` is on its way. */
function during(s, command, work) {
  const { ask } = s.d;
  s.d.ask = async (asked, input) => { const reply = await ask(asked, input); if (asked === command) { s.d.ask = ask; await work(); } return reply; };
}

describe('typed while the app is at work', () => {
  const kept = async (s) => (await s.d.drafts.read(s.d.id)).draft?.text ?? '';

  test('words typed while a version is saved are not in it, stay on the page, and go into a new draft', async () => {
    // Still in the window when the version is there, on their way to the disk, and on the disk already.
    for (const wait of [() => {}, () => new Promise((go) => { setTimeout(go, 505); }), (s) => until(() => !s.session.isUnsaved())]) {
      const s = await open();
      s.type('write-part-goal', 'Why.');
      during(s, 'analysis.save', () => { s.type('write-part-outside', 'Typed meanwhile.'); return wait(s); });
      await s.press('save-form');
      assert.deepEqual([s.session.getState().view, s.status(), s.d.branch.count()], ['analysisWrite', 'analysisWrite.saved.before', 1]);
      assert.doesNotMatch(s.d.branch.last(), /Typed meanwhile/);
      assert.equal(s.value('write-part-outside'), 'Typed meanwhile.');
      await s.settled();
      assert.match(await kept(s), /Typed meanwhile\./);
      assert.match(s.words(), /Save as version 2/);
      await s.press('save-form');
      assert.deepEqual([s.session.getState().view, s.status(), s.d.branch.count()], ['task', 'analysis.saved', 2]);
      assert.match(s.d.branch.last(), /Typed meanwhile\./);
    }
  });

  test('when those words cannot be saved the page says so and keeps them', async () => {
    const s = await open();
    s.type('write-part-goal', 'Why.');
    during(s, 'analysis.save', () => { s.d.full(true); s.type('write-part-outside', 'Typed meanwhile.'); });
    await s.press('save-form');
    assert.deepEqual([s.session.getState().view, s.value('write-part-outside'), s.session.isUnsaved()], ['analysisWrite', 'Typed meanwhile.', true]);
    assert.ok(s.byId('write-lost'));
    s.d.full(false);
    await s.press('write-again');
    assert.match(await kept(s), /Typed meanwhile\./);
  });

  test('a letter typed in a condition while it is taken away goes with it, and the next words are saved', async () => {
    // Before the next save by itself, and after it began.
    for (const wait of [() => {}, () => new Promise((go) => { setTimeout(go, 600); })]) {
      const s = await open({ texts: [whole()], tab: 'conditions' });
      await s.press('open-C2');
      during(s, 'analysis.fill', () => { s.type('write-C2-what', 'One letter more'); return wait(); });
      await s.press('drop-C2');
      assert.equal(s.byId('write-C2-what'), undefined);
      s.session.showInForm('text');
      s.type('write-part-risks', 'Other words.');
      await s.settled();
      assert.equal(s.byId('write-lost'), undefined);
      assert.match(await kept(s), /Other words\./);
      assert.doesNotMatch(await kept(s), /One letter more/);
    }
  });

  test('a letter typed in a condition that is not taken away after all is kept', async () => {
    const s = await open({ tab: 'conditions' });
    await s.press('add-condition');
    s.type('write-C1-what', 'Mine');
    await s.settled();
    s.d.agree(false);
    during(s, 'analysis.fill', () => { s.type('write-C1-what', 'Mine, longer'); });
    await s.press('drop-C1');
    await s.settled();
    assert.equal(s.value('write-C1-what'), 'Mine, longer');
    assert.match(await kept(s), /Mine, longer/);
  });
});
