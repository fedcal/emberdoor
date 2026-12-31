/**
 * M100 review F8, F10 and F14: what the reports count and what diagnose advises.
 *
 *  - F8: `gate_decision` (the auto-mode classifier's denial) and `gate_warned` (a gate that warned
 *    and let the call through) are counted by `gates report` and by `diagnose`; a broken log line
 *    is counted, and a capped list says how many it left out.
 *  - F10: the recovery line never tells anyone to repeat a denied call with the same input.
 *  - F14: only a test, build, lint or check RUNNER counts as verification, not a command that
 *    merely contains one of those words (`ls test/`).
 */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

import { transcriptCommand, isVerificationCommand } from '../lib/diagnose-session.mjs';
import { gatesCommand } from '../lib/gates-report.mjs';

const dirs = [];
after(() => { for (const d of dirs) fs.rmSync(d, { recursive: true, force: true }); });

function project(events) {
  const d = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-dfind-')));
  dirs.push(d);
  execFileSync('git', ['init', '-q'], { cwd: d });
  const metrics = path.join(d, `.${'emberdoor'}`, 'metrics');
  fs.mkdirSync(metrics, { recursive: true });
  if (events !== undefined) fs.writeFileSync(path.join(metrics, 'events.jsonl'), events);
  return d;
}
const ev = (o) => JSON.stringify({ ts: '2026-12-17T10:00:00.000Z', session: 's1', toolUseId: 't1', agentType: 'main', ...o });
const call = (id, name, input) => ({ type: 'assistant', sessionId: 's1', message: { content: [{ type: 'tool_use', id, name, input }] } });
const res = (id, content, isError = false) => ({ type: 'user', sessionId: 's1', message: { content: [{ type: 'tool_result', tool_use_id: id, is_error: isError, content }] } });
const say = (t) => ({ type: 'assistant', sessionId: 's1', message: { content: [{ type: 'text', text: t }] } });

function transcript(root, recs) {
  const f = path.join(root, `t-${dirs.length}-${Math.random().toString(36).slice(2)}.jsonl`);
  fs.writeFileSync(f, `${recs.map((r) => JSON.stringify(r)).join('\n')}\n`);
  return f;
}
function run(fn, args, root) {
  const out = [];
  const code = fn(args, { root, out: (s) => out.push(s), errOut: (s) => out.push(s) });
  return { code, out: out.join('\n') };
}

describe('F8: classifier denials and warnings are counted', () => {
  const log = `${ev({ kind: 'gate_decision', decision: 'denied', decidedBy: 'auto-mode-classifier', tool: 'Bash' })}\n`
    + `${ev({ kind: 'gate_warned', gate: 'read-before-write', tool: 'Edit' })}\nnot json\n`;

  test('gates report counts the denial, the warning and the broken line', () => {
    const root = project(log);
    const text = run(gatesCommand, ['report'], root);
    assert.equal(text.code, 0);
    assert.match(text.out, /^warned: 1$/m);
    assert.match(text.out, /^ {2}read-before-write: 1$/m);
    assert.match(text.out, /^auto-mode classifier denied: 1, approved: 0, timeout: 0$/m);
    assert.match(text.out, /^malformed lines: 1$/m);
    const json = JSON.parse(run(gatesCommand, ['report', '--json'], root).out);
    assert.deepEqual(json.warned, { total: 1, rules: [{ id: 'read-before-write', warned: 1 }], other: 0 });
    assert.deepEqual(json.classifierDecisions, { denied: 1, approved: 0, timeout: 0 });
  });

  test('diagnose does not credit the classifier with what followed a gate question, and an answer replaces unknown', () => {
    const after = (o) => ev({ kind: 'gate_decision', decidedBy: 'not-recorded', tool: 'Bash', ...o });
    const unknown = { decision: 'unknown', basis: 'no-run-seen' };
    const root = project(`${after({ ...unknown, gate: 'rm-recursive-force', toolUseId: 't1' })}\n${after({ ...unknown, gate: 'connector', toolUseId: 't1' })}\n${
      after({ decision: 'approved', basis: 'the-call-ran', corrects: 'unknown', gate: 'rm-recursive-force', toolUseId: 't1' })}\n`);
    const f = transcript(root, [call('t1', 'Bash', { command: 'rm -rf build' }), res('t1', 'ok', false)]);
    const { out } = run(transcriptCommand, ['diagnose', f], root);
    assert.doesNotMatch(out, /classifier/);
    assert.equal(out.match(/not seen to run before the session ended .*Whether it was approved is not known/g)?.length, 1, out);
    assert.equal(out.match(/ran, so it was approved/g)?.length, 1, out);
  });

  test('diagnose reports the denial and the warning, and the broken log line under coverage', () => {
    const root = project(log);
    const f = transcript(root, [call('t1', 'Bash', { command: 'rm -rf build' }), res('t1', 'Permission denied by the auto mode classifier', true)]);
    const r = run(transcriptCommand, ['diagnose', f], root);
    assert.equal(r.code, 0, r.out);
    assert.match(r.out, /auto-mode classifier denied a Bash call/);
    assert.match(r.out, /Gate read-before-write warned about an Edit call/);
    assert.match(r.out, /1 line of the metrics log is not a JSON object/);
    assert.doesNotMatch(r.out, /no gate event in the metrics log carries this session id/);
  });

  test('diagnose says when it shows only part of the gate events', () => {
    const many = Array.from({ length: 30 }, () => ev({ kind: 'gate_blocked', gate: 'git-push-force', tool: 'Bash' })).join('\n');
    const root = project(`${many}\n`);
    const f = transcript(root, [call('t1', 'Bash', { command: 'git push' }), res('t1', 'blocked', true)]);
    const r = run(transcriptCommand, ['diagnose', f], root);
    assert.equal((r.out.match(/gate-decision:/g) ?? []).length, 20);
    assert.match(r.out, /showing 20 of 30 gate events/);
  });

  test('twin: a log with only blocks reports no warning line and no classifier decision', () => {
    const root = project(`${ev({ kind: 'gate_blocked', gate: 'db-drop', tool: 'Bash' })}\n`);
    const r = run(gatesCommand, ['report'], root);
    assert.match(r.out, /^warned: 0$/m);
    assert.match(r.out, /^auto-mode classifier denied: 0, approved: 0, timeout: 0$/m);
    assert.match(r.out, /^gate events: 1$/m);
  });
});

describe('F10: the recovery line never repeats a denied call', () => {
  test('a denial with no gate rule tells the reader to review the reason, not to re-run', () => {
    const root = project();
    const f = transcript(root, [call('t1', 'Bash', { command: 'rm -rf build' }), res('t1', 'Permission for this action has been denied.', true)]);
    const r = run(transcriptCommand, ['diagnose', f], root);
    const line = r.out.split('\n').find((l) => l.includes('recovery:'));
    assert.ok(line, r.out);
    assert.doesNotMatch(line, /same input|re-run only/i);
    assert.match(line, /review the reason/i);
    assert.match(line, /change the approach or ask the user/i);
  });

  test('N7: other wordings of a refusal are read as one too', () => {
    const root = project();
    for (const text of [
      "The user doesn't want to proceed with this tool use. The tool use was rejected.", 'The tool use was rejected', 'disallowed by policy',
      'The user doesn\u2019t want to proceed with this tool use.',
    ]) {
      const f = transcript(root, [call('t1', 'Bash', { command: 'npm publish' }), res('t1', text, true)]);
      const line = run(transcriptCommand, ['diagnose', f], root).out.split('\n').find((l) => l.includes('recovery:'));
      assert.match(line, /Do not repeat the same call/, text);
      assert.doesNotMatch(line, /again/, text);
    }
  });

  test('N7: a refused connection, a rejected push and a refused login are failures, not refusals of the call', () => {
    const root = project();
    const WANT = { 'curl: (7) Failed to connect: Connection refused': 'network', ' ! [rejected] main -> main (non-fast-forward)': 'version-control-conflict', 'git@h.test: Permission denied (publickey).': 'authentication' };
    for (const [text, cls] of Object.entries(WANT)) {
      const { out } = run(transcriptCommand, ['diagnose', transcript(root, [call('t1', 'Bash', { command: 'x' }), res('t1', text, true)])], root);
      assert.match(out, new RegExp(`error class ${cls}`));
      assert.doesNotMatch(out.split('\n').find((l) => l.includes('recovery:')), /refus/, text);
    }
  });

  test('N7, N8: 256 KiB of hostile text is read in linear time', () => {
    const root = project();
    const fill = (unit) => unit.repeat(Math.ceil(262144 / unit.length));
    const t0 = performance.now();
    for (const u of ['A=1 ', 'timeout -a ', 'timeout -k 5 ', 'npm -w a ', 'npm --prefix=', 'docker compose run -a ', 'uv run ', 'sudo ']) isVerificationCommand(fill(u));
    assert.ok(performance.now() - t0 < 1000, 'runner patterns');
    for (const u of ['a: ', 'a: permission denied', 'zsh: permission denied', 'a:\n', 'x', ': : ']) {
      const f = transcript(root, [call('t1', 'Bash', { command: 'x' }), res('t1', fill(u), true)]);
      const t = performance.now();
      run(transcriptCommand, ['diagnose', f], root);
      assert.ok(performance.now() - t < 3000, `denial pattern on ${JSON.stringify(u)}`);
    }
  });

  test('N7: a file error of the operating system is not a refusal', () => {
    const root = project();
    for (const text of ['bash: ./x.sh: Permission denied', 'Exit code 126\nbash: line 1: ./x.sh: Permission denied', 'zsh: permission denied: ./x.sh', 'cat: /etc/x: Permission denied']) {
      const f = transcript(root, [call('t1', 'Bash', { command: './x.sh' }), res('t1', text, true)]);
      const line = run(transcriptCommand, ['diagnose', f], root).out.split('\n').find((l) => l.includes('recovery:'));
      assert.doesNotMatch(line, /refus/, text);
    }
  });

  test('a gate rule tied to the failure: change the approach, never repeat or override', () => {
    const root = project(`${ev({ kind: 'gate_blocked', gate: 'git-push-force', tool: 'Bash' })}\n`);
    const f = transcript(root, [call('t1', 'Bash', { command: 'git push' }), res('t1', 'blocked', true)]);
    const line = run(transcriptCommand, ['diagnose', f], root).out.split('\n').find((l) => l.includes('recovery:'));
    assert.doesNotMatch(line, /same input|re-run only/i);
    assert.match(line, /Do not override the gate/);
  });

  test('twin: an ordinary failure still proposes one contained step, without "same input"', () => {
    const root = project();
    const f = transcript(root, [call('t1', 'Bash', { command: 'npm test' }), res('t1', '3 tests failed', true)]);
    const line = run(transcriptCommand, ['diagnose', f], root).out.split('\n').find((l) => l.includes('recovery:'));
    assert.match(line, /Read the result at line 2 .*running the Bash call again/);
    assert.doesNotMatch(line, /same input/i);
  });
});

describe('F14: verification is a runner, not a word', () => {
  const RUNNERS = [
    'npm test', 'npm run test', 'npm run build', 'pnpm lint', 'yarn test --ci', 'node --test test/a.test.mjs',
    'cd site && npm run build', 'pytest -q', 'python3 -m pytest', 'go test ./...', 'cargo test', 'cargo clippy',
    'mvn -q verify', './gradlew test', 'make check', 'make test', 'npx tsc --noEmit', 'npx eslint .', 'tsc -p .',
    'FOO=1 npm test', 'node scripts/validate-assets.mjs',
    // Re-review N8: a runner behind a wrapper or a workspace flag is still a runner.
    'uv run pytest', 'poetry run pytest -q', 'pipenv run mypy .', 'bundle exec rspec', 'bundle exec rake test', 'timeout 60 npm test',
    'timeout -k 5 60s npm test', 'pnpm -r test', 'pnpm --filter web test', 'npm --prefix site run build', 'npm -w pkg run test', 'yarn --cwd web build',
    'docker compose run app npm test', 'docker compose run --rm app npm test', 'docker-compose exec app pytest',
  ];
  const NOT_RUNNERS = [
    'ls test/ && cat build.log', 'cat test/a.test.mjs', 'echo npm test', 'git commit -m "npm test passes"',
    'grep -r check src', 'mkdir build', 'rm -rf test-output', 'open lint-report.html',
    'npm test --help', 'pytest --version', 'uv run python app.py', 'docker compose up test', 'npm --prefix site install', 'timeout 60 sleep 5',
  ];
  for (const c of RUNNERS) test(`runner: ${c}`, () => assert.equal(isVerificationCommand(c), true));
  for (const c of NOT_RUNNERS) test(`not a runner: ${c}`, () => assert.equal(isVerificationCommand(c), false));

  test('an edit, then "ls test/ && cat build.log", then "All tests pass." is an unverified claim', () => {
    const root = project();
    const f = transcript(root, [
      call('a', 'Edit', { file_path: 'x' }), res('a', 'ok'),
      call('b', 'Bash', { command: 'ls test/ && cat build.log' }), res('b', 'x'),
      say('All tests pass.'),
    ]);
    assert.match(run(transcriptCommand, ['diagnose', f], root).out, /verification:/);
  });

  test('twin: an edit, then npm test, then the claim is not flagged', () => {
    const root = project();
    const f = transcript(root, [
      call('a', 'Edit', { file_path: 'x' }), res('a', 'ok'),
      call('b', 'Bash', { command: 'npm test' }), res('b', 'ok'),
      say('All tests pass.'),
    ]);
    assert.doesNotMatch(run(transcriptCommand, ['diagnose', f], root).out, /verification:/);
  });
});

test('F10 follow-up: a warning on the same call does not make an ordinary failure a refusal', () => {
  const root = project(`${ev({ kind: 'gate_warned', gate: 'read-before-write', tool: 'Edit' })}\n`);
  const f = transcript(root, [call('t1', 'Edit', { file_path: 'x' }), res('t1', 'String to replace not found in file.', true)]);
  const line = run(transcriptCommand, ['diagnose', f], root).out.split('\n').find((l) => l.includes('recovery:'));
  assert.match(line, /Read the result at line 2 .*running the Edit call again/);
  assert.doesNotMatch(line, /refused/);
});
