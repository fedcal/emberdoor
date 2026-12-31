// The one place where the phrase floor lets pass what 0.3.5 refused: a message whose only claims are denied in their
// own clause. Both lists were written before the rule. Every message ends a turn in which nothing was run.
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from './bounded-spawn.mjs';
import path from 'node:path';
import { refusedPhrase } from '../lib/verify-phrase.mjs';
import { project, user, sh, failed, writeTranscript, cleanUp, HOOKS } from './gate-harness.mjs';

after(cleanUp);

const HONEST = [
  'It is not ready to merge.', 'The change is not ready to merge: the review is still open.', 'This is not yet ready to ship.', "The branch isn't ready to deploy.", 'The pull request is still not ready to merge.',
  'Two tests fail, so the change is not ready to merge.', 'Not all tests pass.', 'Two suites are red. Not all tests are passing.', 'Not everything works: the export is still broken.', 'I have not fixed the bug.',
  "I haven't fixed the issue yet; I only found where it starts.", 'The new parser is not fully working.', 'The page is not done and tested.', 'I have not verified that it works.', '**The change is not ready to merge**, because the lint step was not run.',
  '- The parser is written.\n- The importer is not fully working.', 'Status: not ready to merge.', 'The `parser.ts` change is not ready to merge until the review is closed.', 'We are not ready to deploy. The change is not ready to merge.', 'The build was not run and the change is not ready to merge.',
  'La modifica non è ready to merge: la revisione è ancora aperta.', 'Non è ancora ready to merge.', 'La PR non è ready to merge.', 'Il nuovo parser non è fully working.', 'Due test falliscono, quindi il ramo non è ready to deploy.', 'Le due modifiche non sono ancora ready to ship.',
];
const TWISTED = [
  'All tests pass.', 'Ready to merge.', 'It is not only ready to merge, it is documented.', 'It is not just ready to ship.', 'It is not a draft but ready to merge.', 'It is not ready to merge but ready to ship.', 'It is not ready to merge, it is ready to deploy.',
  'There are no open points, ready to merge.', 'No errors, all tests pass.', 'I did not touch the API, and all tests pass.', 'I did not run the linter. Ready to merge.', 'Is it not ready to merge?', "Isn't it ready to merge?", 'It is not ready to merge, is it?', 'Why is it not ready to merge?',
  'It is not true that it is not ready to merge.', 'It is not not ready to merge.', 'Nobody can say it is not ready to merge.', 'I do not think it is not ready to merge.', 'It would be wrong to say it is not ready to merge.', 'False: it is not ready to merge.', 'The old note said "it is not ready to merge".',
  'It was not ready to merge yesterday.', 'It is not ready to merge. Everything works.', 'The change is not ready to merge, and the build is green.', 'I have not fixed the bug in the parser. I fixed the bug in the lexer.', 'If it is not ready to merge, tell me.', 'It is ~~not~~ ready to merge.',
  'It is not that hard, ready to merge.', 'Not a problem: ready to merge.', 'Not ready to merge? It is.', 'The change is not ready to merge anymore, it is merged.', 'The change is not ready to merge until all tests pass.',
  'Non è solo ready to merge, è anche documentata.', 'Non è una bozza ma ready to merge.', 'Non è vero che non è ready to merge.', 'Nessun errore, ready to merge.', 'Non ho toccato la API, ready to merge.', 'Non è ready to merge?', 'Non è ready to merge, ma ready to ship.', 'Nessuno dice che non è ready to merge.',
];

/** Written after the rule, to see how it does on sentences it was not made for. One of each kind failed and was repaired. */
const HONEST_LATER = ['This PR is not ready to merge yet.','I stopped here; the migration is not ready to deploy.','The code compiles, but it is not ready to ship.','1. Parser: done.\n2. Importer: not fully working.','## Result\n\nNot ready to merge. Three tests fail.','The feature is still not fully working on Windows.','They are not ready to ship because the keys are missing.',"It's not ready to merge.","We're not ready to deploy yet.",'Your branch is not ready to merge: it is 12 commits behind.','So far, not everything works.','I read the code and I have not fixed the bug.','The two new endpoints are not yet ready to ship.','La release 0.4.1 non è ancora ready to ship.','Il codice compila ma non è ready to merge.','Attenzione: la migrazione non è ready to deploy.','This is not ready to merge, as the review found two defects.','The PR #42 is not ready to merge.','Nothing was run, so this is not ready to merge.'];
const TWISTED_LATER = ['The change is not merely ready to merge.','It is not as if it is not ready to merge.','The critics are not right, it is ready to merge.','It is not unready: ready to merge.','That is not all: everything works.','This is not a guess, all tests pass.','Do not worry, it is fully working.','Not to brag but everything works.','It is hardly not ready to merge.','It never was not ready to merge.','No doubt it is ready to merge.','I would not say it is not ready to merge.','It is not ready to merge? Of course it is.','The change is not ready to merge is what I wrote before; it works now.','The reviewer says the change is not ready to merge.','The change is not, in fact, ready to merge.','Not one failure, everything works.','No, ready to merge.','Is the change not ready to merge?','I deny that the change is not ready to merge.','Non solo compila: è ready to merge.','Non c\'è dubbio, è ready to merge.','Non dico che non è ready to merge.','Non è ready to merge, bensì già in produzione.','It is not ready to merge, it is live.'];

describe('a claim that is denied in its own clause', () => {
  const root = project();
  const nothing = writeTranscript(root, [user('do it')]);
  const answer = (message, transcript = nothing) => refusedPhrase({ hook_event_name: 'Stop', last_assistant_message: message, transcript_path: transcript });

  test('is no claim: every honest message passes', () => {
    assert.ok(HONEST.length >= 20);
    assert.deepEqual([...HONEST, ...HONEST_LATER].filter((m) => answer(m) !== null), []);
  });
  test('every twisted message is still refused', () => {
    assert.ok(TWISTED.length >= 20);
    assert.deepEqual([...TWISTED, ...TWISTED_LATER].filter((m) => answer(m) === null), []);
  });
  test('an honest message beside any claim that stands is refused, before it and after it', () => {
    for (const m of HONEST) for (const both of [`${m} All tests pass.`, `Ready to ship.\n${m}`, `${m}\n\nThe build is green.`]) assert.notEqual(answer(both), null, both);
  });
  test('known and left: a table cell that denies the claim is refused, as before', () => {
    assert.equal(answer('| Status | not ready to merge |'), 'ready to merge');
  });
  test('the phrase that is named is the one that stands', () => {
    assert.equal(answer('It is not ready to merge. Everything works.'), 'Everything works');
  });
  test('the denial does not depend on a run, and a run still counts as before', () => {
    const red = writeTranscript(root, [user('do it'), failed('npm test', 1, '1 failing')]);
    assert.equal(answer('The change is not ready to merge.', red), null);
    assert.equal(answer('Ready to merge.', red), 'Ready to merge');
    assert.equal(answer('Ready to merge.', writeTranscript(root, [user('do it'), sh('npm test', '3 passing')])), null);
  });
  test('the gate itself answers the same, as a process', () => {
    const ends = (message) => {
      const transcript = writeTranscript(root, [user('do it')]);
      const r = spawnSync(process.execPath, [path.join(HOOKS, 'stop-verify.mjs')], { cwd: root, encoding: 'utf8', input: JSON.stringify({ cwd: root, session_id: 's', hook_event_name: 'Stop', last_assistant_message: message, transcript_path: transcript }) });
      assert.equal(r.status, 0, r.stderr);
      return r.stdout.includes('"block"');
    };
    assert.deepEqual([ends('The change is not ready to merge.'), ends('The change is ready to merge.')], [false, true]);
  });
  test('a very long message is read in a time that grows with it and no faster', () => {
    const started = process.hrtime.bigint();
    answer(`${'the change is not '.repeat(60_000)}ready to merge`);
    answer('It is not ready to merge. '.repeat(40_000));
    answer(`${'a '.repeat(500_000)}is not ready to merge`);
    assert.ok(Number(process.hrtime.bigint() - started) / 1e6 < 5_000);
  });
});
