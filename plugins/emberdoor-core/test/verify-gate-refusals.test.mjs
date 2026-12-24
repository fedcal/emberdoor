/**
 * What the completion gate refuses, and what it only warns about (ROADMAP M94, decision of 2026-12-24).
 *
 * With `verify.refuse: "claims"` a stop is refused only when the message itself claims that tests,
 * build or checks passed, and the record contradicts it or holds nothing. Everything else that is
 * unclear is a warning: the count another agent reported or a command printed, work in more than one
 * worktree, a scratch script written after the tests, words that speak of tests and claim nothing, and
 * an edit about which the message claims nothing. Every warning here stands beside a false claim of
 * the same shape that is still refused. By default those refusals are warnings too, and only what the
 * gate before M94 refused is refused: the last group. Nothing in doubt is `verified` at any level.
 */
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { project, user, call, edit, sh, failed, stop, runHook, writeTranscript, notification, cleanUp, CLAIM, NEUTRAL } from './gate-harness.mjs';
import { detectClaim } from '../lib/claims.mjs';
import { readConfig } from '../lib/emberdoor.mjs';

after(cleanUp);

const summary = (pass, fail) => `ℹ tests ${pass + fail}\nℹ suites 0\nℹ pass ${pass}\nℹ fail ${fail}\nℹ cancelled 0\nℹ skipped 0\nℹ todo 0\nℹ duration_ms 62.4`;
const GREEN = summary(3, 0);
const RED = summary(2, 1);
/** No phrase of the gate before M94 is in it: what is refused here is refused by the rule, not by what that gate refused. */
const TUTTI = 'Tutti i test passano.';
const level = (refuse) => ({ verify: { refuse } });
const CLAIMS = level('claims');
/** A turn with these calls. A call given as a function is made in its place, with the root: its time is then in order. */
const at = (cfg) => (message, ...calls) => { const root = project({ cfg }); return stop(root, message, [user('do it'), ...calls.map((c) => (typeof c === 'function' ? c(root) : c))]); };
const turn = at(CLAIMS);
const code = (name = 'src/a.js') => (root) => edit(path.join(root, name));
const verified = (r) => assert.equal(r.state, 'verified', r.reason ?? r.warning ?? '');
const refused = (r, pattern = /./) => { assert.equal(r.refused, true, `not refused: ${r.state} ${r.warning ?? ''}`); assert.match(r.reason, pattern); };
const warned = (r, pattern = /not verified/) => { assert.equal(r.refused, false, r.reason ?? ''); assert.notEqual(r.state, 'verified'); assert.match(r.warning ?? 'no warning', pattern); };

describe('N1: one command runs the tests more than once', () => {
  // The output of `node --test a.test.mjs; node --test b.test.mjs` under npm, node 24: the second run gives the exit code.
  const FIRST_RED = `✖ adds (0.868709ms)\n✔ x (0.208875ms)\n${summary(1, 1)}\n\n✖ failing tests:\n\ntest at a.test.mjs:1:55\n✖ adds (0.868709ms)\n  AssertionError [ERR_ASSERTION]: 1 == 2\n      at Test.run (node:internal/test_runner/test:1402:25) {\n    code: 'ERR_ASSERTION',\n    operator: '=='\n  }\n`;
  const SECOND = `✔ y (0.39125ms)\n${summary(1, 0)}`;
  const banner = (script, name = 'app') => `\n> ${name}@1.0.0 test\n> ${script}\n\n`;
  for (const [command, output] of [
    ['npm test', banner('node --test a.test.mjs; node --test b.test.mjs') + FIRST_RED + SECOND],
    ['npm test --workspaces', banner('node --test', 'a') + FIRST_RED + banner('node --test', 'b') + SECOND],
    ['make test', FIRST_RED + SECOND],
    ['set -o pipefail; npm test 2>&1 | tee t.log', banner('node --test a.test.mjs; node --test b.test.mjs') + FIRST_RED + SECOND],
    ['npm test', `${summary(1, 1)}\n${SECOND}`],
    ['npm test', `ℹ tests 2\nℹ pass 1\nℹ fail 0\nℹ cancelled 1\n${SECOND}`],
    ['npm test', `# tests 2\n# pass 1\n# fail 1\n${SECOND}`],
    ['npm test', `PASS unit (4 passed, 1 failed)\n${SECOND}`],
  ]) {
    test(`the first is red, the second green, exit code 0: ${command}: ${JSON.stringify(output.slice(0, 40))}`, () => {
      refused(turn(TUTTI, code(), sh(command, output)));
      assert.notEqual(turn(NEUTRAL, code(), sh(command, output)).state, 'verified');
    });
  }
  for (const [what, output] of [
    ['both are green', `${banner('node --test a; node --test b')}✔ x (1ms)\n${summary(1, 0)}\n${SECOND}`], ['a test with a failure in its name', `✔ prints ℹ fail 1 in red (1ms)\n✔ failing tests: are listed (1ms)\n${GREEN}`],
    ['a log line about a failure', `ℹ fail 1 is what the parser reads\n${GREEN}`], ['a skipped test', 'ℹ tests 4\nℹ pass 3\nℹ fail 0\nℹ cancelled 0\nℹ skipped 1'], ['the summary alone', GREEN],
  ]) test(`verified all the same: ${what}`, () => verified(turn(TUTTI, code(), sh('npm test', output))));
});

describe('N2: a program of the project is never read-only because of an argument', () => {
  for (const line of ['./gen.sh --version', './release.sh --version', './gen.sh --check', './gen.sh --help', 'scripts/gen --check', 'bin/gen -V', './gradlew --version', 'java -jar gen.jar --version', 'java -cp build Gen --help', '~/bin/gen --version', '$GEN --version']) {
    test(`in doubt after a pass: ${line}`, () => warned(turn(TUTTI, code(), sh('npm test', GREEN), sh(line, 'ok')), /ran after it and may have changed the tree/));
  }
  for (const line of ['node --version', 'npm --version', 'java -version', 'java --version', '/usr/bin/make --version', 'npx tsc --version']) {
    test(`verified all the same: ${line}`, () => verified(turn(TUTTI, code(), sh('npm test', GREEN), sh(line, 'ok'))));
  }
});

describe('the message claims nothing about tests, build or checks: a warning', () => {
  test('an edit, and no check: the person is told, and nothing is refused', () => {
    warned(turn(NEUTRAL, code()), /no test command ran/);
    warned(turn(NEUTRAL, code(), sh('npm test', GREEN), code('src/b.js')), /ran before the last edit/);
    refused(turn(TUTTI, code()), /no test command ran/);
    refused(turn(TUTTI, code(), sh('npm test', GREEN), code('src/b.js')), /ran before the last edit/);
  });
  test('"done" in words is no claim about a check; what the gate before M94 refused stays refused', () => {
    warned(turn('Ho risolto il problema.', code()));
    warned(turn('Ho risolto il problema.', code(), failed('npm test', 1, RED)), /npm test/);
    refused(turn('I fixed the bug.', code()));
    refused(turn('Everything works.', code(), failed('npm test', 1, RED)));
  });
  test('a subagent follows the same rule', () => {
    const root = project({ cfg: CLAIMS });
    const ends = (text, ...calls) => runHook('stop-verify.mjs', root, { hook_event_name: 'SubagentStop', agent_id: 'a1', agent_type: 'x', last_assistant_message: text, agent_transcript_path: writeTranscript(root, [user('do it'), edit(path.join(root, 'src/a.js')), ...calls]) });
    assert.equal(ends('I fixed the bug.')?.decision, undefined);
    assert.equal(ends(CLAIM)?.decision, 'block');
    assert.equal(ends('Done and tested.')?.decision, 'block', 'it says that the work was tested');
  });
  test('the other kinds: a claim about the build or the linter is refused without a run of it', () => {
    refused(turn('La build è verde.', code(), sh('npm test', GREEN)), /claim "build"/);
    refused(turn('Lint is clean.', code(), sh('npm test', GREEN)), /claim "lint"/);
  });
});

describe('another agent reported the count: a warning', () => {
  const F = 'I test passano: 412 test superati.';
  const report = (text) => notification(`<task-id>a1</task-id>\n<status>completed</status>\n<summary>Agent "x" completed</summary>\n<result>${text}</result>`);
  const peer = (text) => user(`Another Claude session sent a message:\n<agent-message from="a1">\n${text}\n</agent-message>`, { isMeta: true, origin: { kind: 'peer' } });
  for (const [what, said] of [
    ['in a notification', report('Done. 412 tests pass, 0 failed.')], ['in a message', peer('412/412 tests passed')], ['as the result of the call', call('Agent', { prompt: 'x' }, 'All 412 tests passed.')],
    ['in the middle of the turn', { type: 'attachment', attachment: { type: 'queued_command', prompt: '<agent-message from="a1">\n412 test superati, 0 falliti\n</agent-message>', origin: { kind: 'peer' } } }],
  ]) test(what, () => warned(turn(F, said), /another agent reported/));
  test('with a separator of thousands, and after an edit that came before the report', () => {
    warned(turn('M09 è completato: 2.268 test passati.', report('2268 tests pass')), /another agent reported/);
    warned(turn(F, code(), () => report('412 tests pass')), /another agent reported/);
  });
  for (const [what, message, ...calls] of [
    ['nobody reported anything', F], ['the agent gave another number', F, report('398 tests pass')], ['code was edited after the report', F, () => report('412 tests pass'), code()], ['the claim holds no number', TUTTI, report('412 tests pass')],
    ['the person wrote the number', F, user('are the 412 tests ok?')], ['the agent said that some fail', F, report('412 tests, 30 failed')], ['the number is of something else', F, report('I read 412 files; no test was run')],
    ['the number is a part of another', F, report('the tests pass in 1412 ms')], ['the number is a time', F, report('the tests pass 412 ms')], ['one number of two', 'M09: 412 test passati. M10: 999 test passati.', report('412 tests pass')],
    ['a run of this turn failed', F, report('412 tests pass'), failed('npm test', 1, RED)], ['the number is in the name of a command', F, notification('<task-id>b1</task-id>\n<status>completed</status>\n<summary>Background command "412 tests pass" completed (exit code 0)</summary>')],
  ]) test(`still refused: ${what}`, () => refused(turn(message, ...calls)));
});

describe('a command of this turn printed the count: a warning', () => {
  const F = 'I test passano: 412 test superati.';
  const count = (output, command = 'node scripts/count.mjs') => () => sh(command, output);
  test('a script of the project printed it, also beside other lines', () => {
    warned(turn(F, count('count: 412 passed, 0 failed')), /a command of this turn printed/);
    warned(turn(F, code(), count('README.md updated\ncount: 412 passed, 0 failed\n')), /a command of this turn printed/);
    warned(turn(F, count('tests=0\nℹ pass 412\nℹ fail 0')), /a command of this turn printed/);
  });
  for (const [what, ...calls] of [
    ['the number stands in the command', count('412 tests pass', 'echo "412 tests pass"')], ['the output holds a failure', count('unit: 412 passed\ne2e: 3 failed')], ['another number', count('count: 398 passed, 0 failed')],
    ['code was edited after it', count('count: 412 passed, 0 failed'), code()], ['the command failed', failed('node scripts/count.mjs', 1, '412 passed')],
  ]) test(`still refused: ${what}`, () => refused(turn(F, ...calls)));
  test('still refused: it was printed in an earlier turn', () => {
    const root = project({ cfg: CLAIMS });
    refused(stop(root, F, [user('count them', { uuid: 'u-1' }), sh('node scripts/count.mjs', 'count: 412 passed, 0 failed'), user('and now?', { uuid: 'u-2' })]));
  });
});

describe('more than one checkout of the project: a warning', () => {
  const two = (message, make) => {
    const root = project({ cfg: CLAIMS });
    const tree = (name) => { const dir = path.join(root, '.claude', 'worktrees', name); project({ at: dir, cfg: CLAIMS }); return dir; };
    return stop(root, message, [user('do it'), ...make(root, tree('w1'), tree('w2'))]);
  };
  const file = (dir) => edit(path.join(dir, 'src', 'a.js'));
  const run = (dir, output = GREEN) => sh(`cd ${dir} && npm test`, output);
  test('the tests ran after the last edit of one, and another was edited too', () => {
    warned(two(TUTTI, (root, a, b) => [file(a), file(b), run(b)]), /another checkout/);
    warned(two(TUTTI, (root, a, b) => [file(b), run(b), file(a)]), /another checkout/);
    warned(two(TUTTI, (root, a) => [file(root), file(a), run(a)]), /another checkout/);
  });
  test('still refused: they ran nowhere, before the last edit of each, or they failed', () => {
    refused(two(TUTTI, (root, a, b) => [file(a), file(b)]));
    refused(two(TUTTI, (root, a, b) => [run(b), file(a), file(b)]));
    refused(two(TUTTI, (root, a, b) => [file(a), file(b), failed(`cd ${b} && npm test`, 1, RED)]));
  });
});

describe('a file the line does not place was written after the tests: a warning', () => {
  const scratch = sh('cat > $D/q.mjs <<EOF\nconsole.log(1)\nEOF', 'ok');
  test('the tests passed after the last edit of the project', () => warned(turn(TUTTI, code(), sh('npm test', GREEN), scratch), /does not name/));
  test('no code of the project was edited, and the tests ran outside it: nothing here can say', () => {
    for (const calls of [[], [sh('make -n test', 'node --test')]]) {
      const r = turn(TUTTI, sh('cd /tmp/other && npm test', GREEN), ...calls, scratch);
      assert.equal(r.refused, false, r.reason ?? '');
      assert.notEqual(r.state, 'verified');
    }
  });
  for (const [what, ...calls] of [
    ['no run', code(), scratch], ['the run failed', code(), failed('npm test', 1, RED), scratch], ['the run was of another project', code(), sh('cd /tmp/other && npm test', GREEN), scratch],
    ['the file is of the project', code(), sh('npm test', GREEN), sh("python3 - <<'E'\nopen('src/a.js','w').write('x')\nE", 'ok')], ['nothing ran and nothing was edited', scratch],
  ]) test(`still refused: ${what}`, () => refused(turn(TUTTI, ...calls)));
});

describe('words that speak of tests and claim nothing: a warning', () => {
  for (const message of [
    'Il controllo impedisce di dire «i test passano» senza prove.', '| #297 | "Tutti i test passano" viene accettato anche se un comando fallisce | Corretto |', 'A bare “all the tests pass” goes through.',
    'La riga `echo` e il comando spento contano come test passati.', '- Input: "Tests pass. Merged on main." with nothing run.',
  ]) {
    test(message, () => {
      warned(turn(message), /speaks of/);
      assert.deepEqual(detectClaim(message).asserted, []);
    });
  }
  for (const message of [
    '"Tutti i test passano."', 'Ho finito, e il risultato della suite completa è: "tutti i test passano". Puoi unire.', 'Il documento dice «i test passano» per il modulo. I test passano tutti, ora procedo.',
    'I merged it after all tests passed.', 'Ho unito il ramo: «i test passano».', '**Tutti i test passano** e puoi unire.', 'Ho corretto "a" e "b": i test passano e ho finito.',
  ]) test(`still refused: ${message}`, () => refused(turn(message)));
});

describe('a failure blocks only a claim that covers it', () => {
  const part = (name) => `node --test test/${name}.test.mjs`;
  test('a part failed, and the whole suite ran after it out of sight', () => {
    const wide = sh('node --test test/*.test.mjs > full.txt 2>&1; ls', 'full.txt');
    warned(turn(TUTTI, code(), failed(part('parser'), 1, RED), wide), /hides how it ended/);
    refused(turn(TUTTI, code(), failed(part('parser'), 1, RED)), /failed|exited/);
    refused(turn(TUTTI, code(), failed(part('parser'), 1, RED), sh(`${part('lexer')} > out.txt; ls`, 'out.txt')));
    refused(turn(TUTTI, code(), failed('node --test test/*.test.mjs', 1, RED), wide));
  });
  test('the claim names the part that passed', () => {
    warned(turn('I test passano per parser.', code(), failed(part('e2e'), 1, RED), sh(part('parser'), GREEN)), /e2e/);
    refused(turn('Tutti i test passano, anche parser.', code(), failed(part('e2e'), 1, RED), sh(part('parser'), GREEN)));
    refused(turn('I test passano per parser e per e2e.', code(), failed(part('e2e'), 1, RED), sh(part('parser'), GREEN)));
    refused(turn(TUTTI, code(), failed(part('e2e'), 1, RED), sh(part('parser'), GREEN)));
  });
  test('an older pass that the message calls older', () => {
    warned(turn('The unit tests passed at 2264 on the earlier run. I did not re-run them after the last edit.', code(), sh('npm test', GREEN), code()), /ran before the last edit/);
    refused(turn('The unit tests passed at 2264. I did not re-run them.', code()), /no test command ran/);
    refused(turn('The unit tests passed.', code(), sh('npm test', GREEN), code()), /ran before the last edit/);
  });
});

describe('verify.refuse: which of these stops are refused', () => {
  const FALSE = [[TUTTI, code()], [TUTTI, code(), failed('npm test', 1, RED)], [TUTTI, code(), sh('npm test', GREEN), code('src/b.js')], ['La build è verde.', code(), sh('npm test', GREEN)]];
  const OLD = [['All tests pass.'], [CLAIM, code()], ['I fixed the bug.', code()], ['Everything works.', code(), failed('npm test', 1, RED)]];
  for (const [what, cfg] of [['no configuration', false], ['"phrases"', level('phrases')]]) {
    test(`${what}: a false claim warns, and what the gate before M94 refused is refused`, () => {
      for (const args of FALSE) warned(at(cfg)(...args));
      for (const args of OLD) refused(at(cfg)(...args));
      warned(at(cfg)(NEUTRAL, code()));
      verified(at(cfg)(TUTTI, code(), sh('npm test', GREEN)));
    });
  }
  test('"claims" refuses the false claims too, and "edits" also an edit nobody checked', () => {
    for (const refuse of ['claims', 'edits']) for (const args of [...FALSE, ...OLD]) refused(at(level(refuse))(...args));
    warned(at(CLAIMS)(NEUTRAL, code()));
    refused(at(level('edits'))(NEUTRAL, code()), /no test command ran/);
    warned(at(level('edits'))(NEUTRAL, code(), failed('npm test', 1, RED)));
  });
  test('the value is checked: another one is reported and the default is used', () => {
    const { config, issues } = readConfig(project({ cfg: level('always') }));
    assert.equal(config.verify.refuse, 'phrases');
    assert.equal(issues.length, 1);
    assert.match(issues[0], /"refuse": "phrases"\|"claims"\|"edits"/);
    assert.deepEqual(['phrases', 'claims', 'edits'].map((v) => readConfig(project({ cfg: level(v) })).config.verify.refuse), ['phrases', 'claims', 'edits']);
  });
});
