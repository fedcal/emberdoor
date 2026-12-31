/**
 * A test run that executed no test (ROADMAP M140, `verify.emptyRun`). The outputs are recorded from the
 * tools (fixtures/empty-runs.json), not written by hand. By default the receipt says it and nothing more
 * is refused than before the setting existed; "warn" shows it and "deny" refuses the claim.
 */
import './fixtures/own-home.mjs';
import { after, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { project, user, edit, sh, failed, stop, cleanUp, NEUTRAL, runHook, writeTranscript } from './gate-harness.mjs';
import { readConfig } from '../lib/emberdoor.mjs';
import { outputVerdict } from '../lib/run-output.mjs';

after(cleanUp);
const { runs } = JSON.parse(fs.readFileSync(new URL('./fixtures/empty-runs.json', import.meta.url), 'utf8'));
/** In words the first gate does not know, so that what is seen is what this setting does. */
const PASS = 'Tutti i test passano.';
const at = (verify, message = PASS) => (...calls) => { const root = project({ cfg: { verify } }); return stop(root, message, [user('do it'), ...calls.map((c) => (typeof c === 'function' ? c(root) : c))]); };
const call = (r) => (r.exitCode === 0 ? sh(r.command, r.output) : failed(r.command, r.exitCode, r.output));
const RECORD = {}; const DENY = { emptyRun: 'deny' };
/** An empty run of these passed for a verified one: at "claims" the default does not start to refuse it. */
const ONCE_VERIFIED = ['rspec none', 'rspec skipped', 'ctest skipped', 'unittest skipped'];

describe('every recorded runner', () => {
  for (const r of runs) {
    const name = `${r.runner} ${r.suite}`;
    if (r.suite === 'some') {
      test(`${name}: tests ran, and no setting refuses it`, () => {
        for (const v of [RECORD, DENY, { refuse: 'claims', ...DENY }]) {
          const got = at(v)(call(r));
          assert.equal(got.refused, false, got.reason);
          assert.ok(['verified', 'partly'].includes(got.state), got.state);
          if (r.runner !== 'go-test') assert.match(got.receipt.limitations.join('\n'), /skipped 1 test beside 2 that passed/);
        }
      });
    } else if (name === 'go-test skipped') {
      test(`${name}: go prints no number, so the receipt says that it was not measured`, () => {
        const got = at(DENY)(call(r));
        assert.equal(got.refused, false);
        assert.match(got.receipt.limitations.join('\n'), /printed no number of tests this gate reads: whether some were skipped is not measured/);
      });
    } else {
      test(`${name}: not verified as shipped, refused by "deny"`, () => {
        const shipped = at(RECORD)(call(r));
        assert.equal(shipped.refused, false, shipped.reason);
        assert.equal(shipped.state, 'not-verified');
        assert.equal(at(DENY)(call(r)).refused, true);
        assert.equal(at({ refuse: 'claims' })(call(r)).refused, !ONCE_VERIFIED.includes(name));
        if (r.suite === 'skipped') assert.match(shipped.warning, /every test was skipped \(2\), so none ran/);
      });
    }
  }
});

describe('what "deny" leaves alone', () => {
  const EMPTY = sh('node --test', runs.find((r) => r.runner === 'node-test' && r.suite === 'none').output);
  const some = runs.find((r) => r.runner === 'node-test' && r.suite === 'some').output;
  const none = runs.find((r) => r.runner === 'node-test' && r.suite === 'none').output;
  const code = (root) => edit(path.join(root, 'src/a.js'));
  test('a message that claims nothing, and one that says it was not verified', () => {
    assert.equal(at(DENY, NEUTRAL)(code, EMPTY).refused, false);
    assert.equal(at(DENY, 'Not verified: the run executed no test.')(code, EMPTY).refused, false);
  });
  test('a claim about the build', () => assert.equal(at(DENY, 'La build è verde.')(EMPTY).refused, false));
  test('a run with a failure, or none at all: those are `verify.refuse`', () => {
    assert.equal(at(DENY)(code).refused, false);
    assert.equal(at(DENY)(code, failed('node --test', 1, 'ℹ tests 1\nℹ pass 0\nℹ fail 1')).refused, false);
  });
  test('an empty run and then a real one', () => assert.equal(at(DENY)(EMPTY, sh('node --test', some)).state, 'verified'));
  for (const last of ['node --test --test-name-pattern nothing', 'node --test --test-name-pattern nothing 2>&1 | tail -20']) {
    test(`a real run and then an empty one of a part: ${last}`, () => assert.equal(at(DENY)(sh('node --test', some), sh(last, none)).refused, false));
  }
  test('an empty run behind a pipe is refused as well, and only by "deny"', () => {
    const piped = sh('node --test 2>&1 | tail -20', none);
    const got = at(DENY)(piped);
    assert.equal(got.refused, true, got.warning);
    assert.match(got.reason, /ran, but its output reports that no test ran/);
    for (const v of [RECORD, { refuse: 'claims' }]) assert.equal(at(v)(piped).refused, false);
    assert.equal(at(DENY)(sh('node --test 2>&1 | tail -20', some)).refused, false);
    assert.equal(at(DENY)(sh('node --test 2>&1 | tail -2', none.split('\n').slice(-3).join('\n'))).refused, false);
  });
  test('a workspace whose last package has no test', () => {
    const got = at({ ...DENY, refuse: 'claims' })(sh('node --test', `${some}\n${none}`));
    assert.equal(got.refused, false, got.reason);
    assert.equal(got.state, 'verified');
  });
  test('and one with no test in any package is empty', () => assert.equal(outputVerdict({ runner: 'node-test' }, `${none}\n${none}`).empty, true));
});

describe('the setting', () => {
  const EMPTY = sh('node --test', runs.find((r) => r.runner === 'node-test' && r.suite === 'none').output);
  test('as shipped nothing is shown; "warn" shows it with the warnings off', () => {
    assert.equal(at({ warnings: false })(EMPTY).warning ?? null, null);
    const got = at({ warnings: false, emptyRun: 'warn' })(EMPTY);
    assert.equal(got.refused, false);
    assert.match(got.warning, /reports that no test ran/);
  });
  test('the default is "record", and another value is reported and not used', () => {
    assert.equal(readConfig(project({ cfg: {} })).config.verify.emptyRun, 'record');
    const { config, issues } = readConfig(project({ cfg: { verify: { emptyRun: 'refuse' } } }));
    assert.equal(config.verify.emptyRun, 'record');
    assert.match(issues.join('\n'), /"emptyRun": "record"\|"warn"\|"deny"/);
  });
  test('"deny" covers a subagent, unless `verify.subagents` is false', () => {
    const run = (verify) => {
      const root = project({ cfg: { verify } });
      const transcript = writeTranscript(root, [user('do it'), EMPTY]);
      return runHook('stop-verify.mjs', root, { hook_event_name: 'SubagentStop', session_id: 's', agent_id: 'a1', agent_type: 'worker', last_assistant_message: PASS, agent_transcript_path: transcript, transcript_path: transcript });
    };
    assert.match(JSON.stringify(run(DENY)), /"block"/);
    assert.doesNotMatch(JSON.stringify(run({ ...DENY, subagents: false })), /"block"/);
    assert.doesNotMatch(JSON.stringify(run(RECORD)), /"block"/);
  });
});
