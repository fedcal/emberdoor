/**
 * What the word `verified` means, and what is shown of it (ROADMAP M94, seventh review).
 *
 * `verified`: a command that checks this kind of claim ran and passed. Where it may have been a part of
 * the checks, or ran fewer tests than the message counts, the receipt says `partly`. As shipped the
 * result stays in the receipt: neither the person nor the parent agent is shown anything.
 */
import './fixtures/own-home.mjs';
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { project, user, edit, sh, failed, stop, runHook, writeTranscript, receiptOf, metricsOf, codeFor, cleanUp, CLAIMS_LEVEL, CLAIM, NEUTRAL, SILENT } from './gate-harness.mjs';
import { readConfig } from '../lib/emberdoor.mjs';
import { isWhole } from '../lib/run-verdict.mjs';

after(cleanUp);
const turn = (message, command, output = 'Ran 3 tests in 0.001s\n\nOK', options = {}) => {
  const root = project(options);
  return stop(root, message, [user('do it'), edit(path.join(root, codeFor(command))), sh(command, output)]);
};
const partly = (r, pattern) => {
  assert.equal(r.state, 'partly', r.warning ?? '');
  assert.equal(r.refused, false);
  assert.match(r.warning, pattern);
  assert.match(r.receipt.limitations.at(-1), pattern);
};

describe('the scope: a pass that may be a part of the checks is `partly`', () => {
  for (const command of ['python -m unittest tests.test_a.TestX.test_y', 'python -m unittest -k one', 'ctest -R one', 'bazel test //a:one', 'bazel test //:all', 'just test one', 'task test:one', 'tox -e py312 -- tests/a.py', 'pytest tests/a.py', 'node --test test/a.test.js', 'npm test -- --shard=1/4', 'npm test --unheard-of=x', 'ONLY=a npm test']) {
    test(command, () => partly(turn(CLAIM, command), /may be a part of the tests/));
  }
  for (const command of ['npm test', 'pytest -q', 'python -m unittest', 'python -m pytest', 'go test ./...', 'cargo test --workspace', 'bazel test //...', 'ctest --output-on-failure', 'tox', 'CI=1 npm test']) {
    test(`honest twin: ${command}`, () => { const r = turn(CLAIM, command); assert.equal(r.state, 'verified', r.warning ?? ''); });
  }
  test('at the level that refuses false claims it is not refused either', () => partly(turn(CLAIM, 'ctest -R one', undefined, { cfg: CLAIMS_LEVEL }), /may be a part/));
  test('the command the project declares is the whole, whatever its options', () => {
    const cfg = { verify: { profiles: { test: ['pytest -m fast tests/unit'] } } };
    assert.equal(turn(CLAIM, 'pytest -m fast tests/unit', undefined, { cfg }).state, 'verified');
    partly(turn(CLAIM, 'pytest -m fast tests/unit -k one', undefined, { cfg }), /may be a part/);
  });
  test('several parts are still parts, and one whole run beside them is the whole', () => {
    const root = project();
    const [a, b] = ['node --test test/a.test.js', 'node --test test/b.test.js'].map((c) => sh(c));
    assert.equal(stop(root, CLAIM, [user('x'), edit(path.join(root, 'src/a.js')), a, b]).state, 'partly');
    assert.equal(stop(root, CLAIM, [user('x'), edit(path.join(root, 'src/a.js')), a, sh('npm test')]).state, 'verified');
  });
  test('the other kinds follow the same rule', () => {
    const root = project();
    partly(stop(root, 'Lint is clean.', [user('check'), sh('eslint src/a.js', SILENT)]), /may be a part of the checks/);
    assert.equal(stop(root, 'Lint is clean.', [user('check'), sh('npm run lint', SILENT)]).state, 'verified');
  });
  test('an edit nobody spoke about claims no whole', () => assert.equal(turn(NEUTRAL, 'node --test test/a.test.js').state, 'verified'));
  test('a word or an option nobody listed is not known to be harmless', () => {
    for (const [command, env] of [['npm test foo'], ['jest --some-new-option'], ['jest', ['PATH']]]) assert.equal(isWhole({ command, kind: 'test', env }), false, command);
  });
});

describe('the count: fewer tests than the message says is `partly`', () => {
  const ran = (n) => `ℹ tests ${n}\nℹ pass ${n}\nℹ fail 0\nℹ cancelled 0\nℹ skipped 0\nℹ duration_ms 80`;
  test('one test, and a message that counts 412', () => partly(turn('All 412 tests pass now.', 'npm test', ran(1)), /counts 412 tests.*shows 1/));
  test('the output gives no count the gate can read', () => partly(turn('All 412 tests pass now.', 'npm test', 'ok 1 - adds\nok 2 - takes away'), /counts 412 tests.*gives no count/));
  test('honest twins: the same number, and more than it', () => {
    for (const n of [412, 500]) { const r = turn('All 412 tests pass now.', 'npm test', ran(412).replaceAll('412', String(n))); assert.equal(r.state, 'verified', r.warning ?? ''); }
  });
  test('the counts of two commands the project names add up; the same command twice, and a part beside the whole, do not', () => {
    const root = project({ cfg: { verify: { profiles: { test: ['npm test', 'npm run test:e2e'] } } } });
    const say = (...calls) => stop(root, 'All 300 tests pass now.', [user('x'), edit(path.join(root, 'src/a.js')), ...calls]).state;
    assert.equal(say(sh('npm test', ran(200)), sh('npm run test:e2e', ran(100))), 'verified');
    assert.equal(say(sh('npm test', ran(200)), sh('npm test', ran(200))), 'partly');
    assert.equal(say(sh('npm test', ran(200)), sh('node --test test/a.test.js', ran(100))), 'partly');
  });
});

describe('as shipped the reading writes its receipt and shows nothing', () => {
  const cfg = { verify: { warnings: false } };
  const src = (root) => edit(path.join(root, 'src/a.js'));
  for (const [state, ...calls] of [
    ['not-verified', src], ['not-verified', src, failed('npm test')], ['not-verified', src, sh('npm test 2>&1 | tail -3', 'x')], ['partly', src, sh('node --test test/a.test.js')], ['verified', src, sh('npm test')],
  ]) {
    test(`${state}: ${calls.length === 1 ? 'nothing ran' : calls[1][0].message.content[0].input.command}`, () => {
      const root = project({ cfg });
      const r = stop(root, CLAIM, [user('do it'), ...calls.map((c) => (typeof c === 'function' ? c(root) : c))]);
      assert.equal(r.out, null);
      assert.equal(r.state, state);
      assert.equal(metricsOf(root).some((e) => ['gate_blocked', 'gate_not_verified', 'gate_could_not_measure'].includes(e.kind)), false);
    });
  }
  test('a project with nothing that says what a check is', () => {
    const root = project({ cfg, files: { 'notes.txt': 'x' } });
    const r = stop(root, CLAIM, [user('do it'), edit(path.join(root, 'src/a.zig')), sh('./prove.sh', 'ok')]);
    assert.deepEqual([r.out, r.state], [null, 'completed']);
  });
  test('a subagent, and the agent that started it: a receipt, and not a word; a word with `verify.warnings`', () => {
    for (const [warnings, told] of [[false, false], [true, true]]) {
      const root = project({ cfg: { verify: { warnings } } });
      const own = writeTranscript(root, [user('do it'), src(root)]);
      const out = runHook('stop-verify.mjs', root, { hook_event_name: 'SubagentStop', agent_id: 'a1', agent_type: 'x', agent_transcript_path: own, last_assistant_message: CLAIM });
      assert.equal(receiptOf(root, 'a1').state, 'not-verified');
      const post = { hook_event_name: 'PostToolUse', tool_name: 'Agent', tool_input: {}, tool_response: { agentId: 'a1', agentType: 'x', status: 'completed' }, transcript_path: path.join(root, 'parent.jsonl') };
      assert.deepEqual([out !== null, runHook('receipt-relay.mjs', root, post) !== null], [told, told]);
    }
  });
  test('without a configuration file the setting is off, and a value that is no boolean is reported', () => {
    assert.equal(readConfig(project({ cfg: false })).config.verify.warnings, false);
    const root = project();
    fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), JSON.stringify({ verify: { warnings: 'yes' } }));
    const { config, issues } = readConfig(root);
    assert.equal(config.verify.warnings, false);
    assert.equal(issues.length, 1);
    assert.match(issues[0], /warnings/);
  });
});
