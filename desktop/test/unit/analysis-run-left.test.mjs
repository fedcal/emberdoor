/**
 * The document of a run that an app that was closed has left: whose it is, when it may be saved, and by what (REQ-DESK-200 to 206).
 * A real git, an engine in memory, no model.
 */
import { after, before, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { writeFile } from 'node:fs/promises';
import part from '../../src/parts/analysisRun/part.mjs';
import { complete, createSide, fileOf, full } from '../engine/analysis-side.mjs';
import { whole } from '../tasks/analysis-text.mjs';

/** What the port says when nobody could tell it what an earlier start of the app has left. */
const ANYTHING = { runId: 'left-1', taskId: null, folder: null, state: 'may-still-run' };

describe('the document of a run that was left', { skip: process.platform === 'win32' && 'not tried on Windows', timeout: 120_000 }, () => {
  const { open, page, prepare, done } = createSide();
  before(prepare);
  after(done);

  /** A run whose end could not be written down, and then the app that is opened again. */
  async function reopened(text, { around = (store) => store, ...more } = {}) {
    let isFull = true;
    const s = await open({ store: full((nth) => isFull && nth >= 2) });
    await s.start();
    await writeFile(fileOf(s), text);
    complete(s);
    assert.equal((await s.settled()).run.state, 'not-closed');
    isFull = false;
    return { again: await open({ repo: s.repo, store: around(s.store), ...more }), fill: (is) => { isFull = is; } };
  }
  const save = (s) => s.all['analysisRun.save'](s.request());
  const refs = (s) => s.git('for-each-ref', '--format=%(refname) %(objectname)');

  test('after a restart it is saved by one press, without a start, and to look is not to save', async () => {
    for (const [language, says, saved] of [['en', /how the work ended is not known[\s\S]*check of the security may be missing/, /How the work of the team ended is not known/], ['it', /non si sa com’è finito il lavoro[\s\S]*controllo della sicurezza può mancare/, /Non si sa com’è finito il lavoro/]]) {
      const { again } = await reopened(whole());
      const p = await page(again, language);
      assert.match(p.words(), says);
      assert.doesNotMatch(p.words(), /while the team was at work|mentre la squadra lavorava/);
      await p.press('analysis-run-again');
      await again.all['analysisRun.read'](again.request({ save: true, retry: true }));
      assert.equal((await again.read()).run.state, 'left');
      await p.press('run-save');
      const { run } = await again.read();
      assert.deepEqual([run.state, run.number, again.orders, again.stopped], ['saved', 1, [], []]);
      assert.equal(again.git('rev-list', '--count', 'main..analysis/70'), '1');
      assert.match(again.git('log', '-1', '--format=%B', 'analysis/70'), /^Team-End: not-known$/m, 'whoever reads the version later is told too');
      assert.match((await page(again, language)).words(), saved);
    }
  });

  test('with a part missing it is an interrupted analysis, and a press that the disk refuses can be repeated', async () => {
    const partial = await reopened(whole().replace(/\n## [^\n]*\n[\s\S]*$/, '\n'));
    assert.equal((await partial.again.read()).run.state, 'interrupted');
    assert.deepEqual(await save(partial.again), { outcome: 'interrupted' });
    const { again, fill } = await reopened(whole());
    fill(true);
    assert.deepEqual(await save(again), { outcome: 'not-closed' });
    assert.equal((await again.read()).run.state, 'not-closed');
    fill(false);
    const p = await page(again);
    await p.press('analysis-run-again');
    assert.deepEqual([(await again.settled()).run.number, again.orders], [1, []]);
  });

  test('while a program may be at work there, nobody knows whose, it is not offered and not saved', async () => {
    for (const hold of [ANYTHING, { ...ANYTHING, folder: '/elsewhere', taskId: 'mine' }, { ...ANYTHING, taskId: 'other', folder: 'mine' }]) {
      let held = [];
      const { again } = await reopened(whole(), { engine: { holds: () => held } });
      const { run: { folder } } = await again.read();
      const mine = { ...hold, folder: hold.folder === 'mine' ? folder : hold.folder, taskId: hold.taskId === 'mine' ? again.task.id : hold.taskId };
      const before_ = refs(again);
      const p = await page(again);
      assert.ok(p.byId('run-save'));
      // It is found between the page and the press.
      held = [mine];
      await p.press('run-save');
      assert.equal(p.status(), 'analysisRun.said.still-held');
      assert.equal(p.byId('run-save'), undefined);
      assert.deepEqual([(await again.read()).run.state, await save(again), refs(again)], ['not-known', { outcome: 'not-known' }, before_]);
      held = [];
      assert.deepEqual([await save(again), (await again.read()).run.number], [{ outcome: 'saved' }, 1], 'when it is gone it can be saved');
    }
  });

  test('a program that is found while the document is looked at stops the save just before it is written', async () => {
    let held = [];
    const { again } = await reopened(whole(), { engine: { holds: () => held } });
    const before_ = refs(again);
    // The author is asked last, just before the version is written.
    const { describe: asked } = again.given.workbench;
    let looks = 0;
    again.given.workbench.describe = async (...one) => { looks += 1; if (looks > 1) held = [ANYTHING]; return asked(...one); };
    const said = await save(again);
    assert.ok(held.length === 1, 'it was found meanwhile');
    assert.deepEqual([said, refs(again), (await again.read()).run.state], [{ outcome: 'not-known' }, before_, 'not-known']);
  });

  test('until the engine has said what was left, nothing is offered, saved or started', async () => {
    let answer;
    const known = new Promise((resolve) => { answer = () => resolve([ANYTHING]); });
    let held = [];
    const { again } = await reopened(whole(), { engine: { holds: () => held, heldNow: () => known } });
    const before_ = refs(again);
    let isOver = false;
    const all = Promise.all([again.read(), save(again), again.start()]).then((said) => { isOver = true; return said; });
    await new Promise((go) => { setTimeout(go, 300); });
    assert.equal(isOver, false, 'it waits');
    held = [ANYTHING];
    answer();
    const [read, saved, started] = await all;
    assert.deepEqual([read.run.state, saved, started, again.orders, refs(again)], ['not-known', { outcome: 'not-known' }, { outcome: 'not-started', reason: 'may-still-run' }, [], before_]);
  });

  test('a start and a save of the same task never go on together', async () => {
    let press;
    const [reached, go] = [Promise.withResolvers(), Promise.withResolvers()];
    /** The end of a save waits here until it is let go. */
    const around = (store) => ({ ...store, async write(collection, ...one) { if (collection === 'analysis-runs') { reached.resolve(); await go.promise; } return store.write(collection, ...one); } });
    const { again } = await reopened(whole(), { around, engine: { start: () => new Promise((resolve) => { press = () => resolve({ state: 'no', reason: 'declined' }); }) } });
    const starting = again.start();
    for (let i = 0; i < 500 && !press; i += 1) await new Promise((next) => { setTimeout(next, 10); });
    assert.ok(press, 'the dialog of the start is open');
    const before_ = refs(again);
    assert.deepEqual([await save(again), refs(again)], [{ outcome: 'left' }, before_], 'the dialog of a start is open');
    press();
    assert.deepEqual(await starting, { outcome: 'declined' });
    const saving = save(again);
    await reached.promise;
    assert.deepEqual(await again.start(), { outcome: 'not-started', reason: 'running' });
    go.resolve();
    assert.deepEqual(await saving, { outcome: 'saved' });
  });

  test('a document that was there before the run began is not the work of that run', async () => {
    const s = await open();
    await s.start();
    await writeFile(fileOf(s), whole());
    s.say('ready');
    s.say('phase-ended', { status: 'stopped' });
    s.say('run-ended', { ended: 'stopped' });
    assert.equal((await s.settled()).run.state, 'stopped');
    s.change({ fields: { text: { ...s.task.fields.text, read: 'The office wants another thing.' } } });
    const second = await open({ repo: s.repo, store: s.store, text: 'The office wants another thing.' });
    await second.start();
    const before_ = refs(s);
    const third = await open({ repo: s.repo, store: s.store, text: 'The office wants another thing.' });
    assert.equal((await third.read()).run.state, 'interrupted');
    assert.equal((await page(third)).byId('run-save'), undefined);
    assert.deepEqual([await save(third), refs(third)], [{ outcome: 'interrupted' }, before_]);
    // As soon as that run has written something of its own it is its document.
    await writeFile(fileOf(second), whole().replace(/\n$/, ' And more.\n'));
    assert.equal((await third.read()).run.state, 'left');
  });

  test('to save is a command of its own, which the log of the app notes', () => {
    assert.ok(part.commands.includes('analysisRun.save') && !part.quiet.includes('analysisRun.save'));
    for (const language of ['en', 'it']) assert.ok(part.words[language]['log.analysisRun.save']);
  });
});
