// The receipt gate (ROADMAP M94): a completion claim needs a receipt, rebuilt by the hook from
// the transcript and git, in which a command of the claimed kind exited 0 after the last edit.
// The four holes of the phrase-matching gate are the first four tests. The projects here have the
// shipped settings unless a test says otherwise: what nothing backs is read from the receipt.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { hookResult } from './hook-wire.mjs';
import { OTHER_WORDS, CLAIMS_LEVEL, isUnproved } from './gate-harness.mjs';
import { ensureDirs, validate, loadSchema } from '../lib/emberdoor.mjs';
import { contractProblems } from '../lib/contract-rules.mjs';
import { readTail, TAIL_BYTES } from '../lib/transcript.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HOOKS = path.join(HERE, '..', 'hooks');
const SCHEMA_DIR = path.join(HERE, '..', 'schemas');
const tmp = [];
after(() => { for (const d of tmp) fs.rmSync(d, { recursive: true, force: true }); });

/** An initialised Node project: the stack is detected, `npm test` and `npm run lint` are its profile. */
function initRoot(cfg = null, files = { 'package.json': JSON.stringify({ scripts: { test: 'node --test', lint: 'eslint .' } }) }) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-receipt-gate-'));
  tmp.push(root);
  ensureDirs(root);
  for (const [name, content] of Object.entries(files)) fs.writeFileSync(path.join(root, name), content);
  fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), JSON.stringify(cfg ?? {}));
  return root;
}

function runHook(name, input, root) {
  const r = spawnSync('node', [path.join(HOOKS, name)], { input: JSON.stringify({ cwd: root, session_id: 'sess-1', ...input }), encoding: 'utf8', cwd: root, env: { ...process.env, CLAUDE_PROJECT_DIR: '' } });
  return hookResult(r, name);
}

let seq = 0;
const at = () => new Date(Date.UTC(2026, 11, 8, 10, 0, (seq += 1))).toISOString();
const user = (text) => ({ type: 'user', timestamp: at(), message: { role: 'user', content: text } });
/**
 * A shell call and its result, as two transcript entries. `exit` null leaves the result out. By default
 * it printed a count of tests: exit code 0 in silence no longer verifies `npm test`. A call that succeeded in silence is recorded by Claude Code as "(Bash completed with no output)", never as
 * an empty string (observed in 123 of 123 such results, 2.1.339 to 2.1.352): an empty result is no evidence.
 */
function sh(command, exit = 0, output = '3 tests passed') {
  const id = `tu-${(seq += 1)}`;
  const use = { type: 'assistant', timestamp: at(), message: { role: 'assistant', content: [{ type: 'tool_use', id, name: 'Bash', input: { command } }] } };
  if (exit === null) return [use];
  const content = exit === 0 ? output : `Exit code ${exit}\n${output}`;
  return [use, { type: 'user', timestamp: at(), message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, is_error: exit !== 0, content }] } }];
}
function edit(file, tool = 'Edit', ok = true) {
  const id = `tu-${(seq += 1)}`;
  return [
    { type: 'assistant', timestamp: at(), message: { role: 'assistant', content: [{ type: 'tool_use', id, name: tool, input: { file_path: file } }] } },
    { type: 'user', timestamp: at(), message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, is_error: !ok, content: ok ? 'ok' : 'The user rejected this edit.' }] } },
  ];
}
function transcript(root, entries) {
  const file = path.join(root, `t-${(seq += 1)}.jsonl`);
  fs.writeFileSync(file, `${entries.flat().map((e) => JSON.stringify(e)).join('\n')}\n`);
  return file;
}
const stop = (root, message, entries, extra = {}) => runHook('stop-verify.mjs', { hook_event_name: 'Stop', last_assistant_message: message, transcript_path: transcript(root, entries), ...extra }, root);
const why = (out) => out?.reason ?? out?.systemMessage ?? '';
const receiptOf = (root, slot = 'main', session = 'sess-1') => {
  const file = path.join(root, '.emberdoor', 'scratch', 'receipts', session, `${slot}.json`);
  return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null;
};
const metrics = (root) => { try { return fs.readFileSync(path.join(root, '.emberdoor', 'metrics', 'events.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)); } catch { return []; } };
/** Nothing backs the work of this project's one stop: refused, or a warning with no result out of sight. */
const unproved = (root) => isUnproved(receiptOf(root), metrics(root).some((e) => e.kind === 'gate_could_not_measure'));
const assertConforms = (receipt) => {
  const loaded = loadSchema('receipt.v1', SCHEMA_DIR);
  assert.deepEqual([...validate(loaded.schema, receipt, { schemaDir: loaded.dir }), ...contractProblems('receipt.v1', receipt)], []);
};

describe('the four holes of the phrase gate, closed (0 of 4 -> 4 of 4)', () => {
  test('1. a lint-only run plus "all tests pass" is blocked with `verify.refuse: "claims"`, and a warning by default, as 0.3.5 took the linter for a check', () => {
    const plain = initRoot();
    const lintOnly = [user('fix it'), edit('src/a.js'), sh('npm run lint')];
    assert.match(stop(plain, 'Done — all tests pass.', lintOnly)?.systemMessage ?? '', /no test command ran/);
    const root = initRoot(CLAIMS_LEVEL);
    const out = stop(root, 'Done — all tests pass.', lintOnly);
    assert.equal(out?.decision, 'block');
    assert.match(why(out), /verify-before-claiming/);
    assert.match(why(out), /npm test/, 'the reason names the project command that would back the claim');
    const receipt = receiptOf(root);
    assert.equal(receipt.state, 'blocked');
    assert.equal(receipt.commands[0].kind, 'lint');
    assertConforms(receipt);
  });

  test('2. a test run before the last Edit proves nothing', () => {
    const root = initRoot();
    const out = stop(root, 'Done — all tests pass.', [user('fix it'), sh('npm test'), edit('src/a.js')]);
    assert.equal(unproved(root), true);
    assert.match(why(out), /before the last edit/);
    assert.equal(receiptOf(root).commands[0].startedAfterLastEdit, false);
  });

  test('3. "fatto, i test passano" with no run is blocked where `verify.refuse` is "claims", and a warning by default', () => {
    const root = initRoot(CLAIMS_LEVEL);
    assert.equal(stop(root, 'Fatto, i test passano.', [user('sistemalo')])?.decision, 'block');
    const plain = initRoot();
    assert.match(stop(plain, 'Fatto, i test passano.', [user('sistemalo')])?.systemMessage ?? '', /not verified/);
  });

  test('4. a passing test run after the last edit is `verified`', () => {
    const root = initRoot();
    const out = stop(root, 'Done — all tests pass.', [user('fix it'), edit('src/a.js'), sh('npm test', 0, '# tests 3\n# pass 3\n# fail 0\n# skipped 0\n')]);
    assert.equal(out, null);
    const receipt = receiptOf(root);
    assert.equal(receipt.state, 'verified');
    assert.equal(receipt.commands[0].kind, 'test');
    assert.equal(receipt.commands[0].exitCode, 0);
    assert.equal(receipt.commands[0].startedAfterLastEdit, true);
    assert.equal(receipt.lastEdit.file, 'src/a.js');
    assert.ok(receipt.limitations.length > 0, 'limitations are mandatory');
    assertConforms(receipt);
  });

  for (const [runner, file] of [['bazel test //...', 'src/a.js'], ['tox', 'src/a.py'], ['bundle exec rspec', 'src/a.rb'], ['swift test', 'src/a.swift']]) {
    test(`4b. a runner outside the old fixed list backs the claim: ${runner}`, () => {
      const root = initRoot();
      assert.equal(stop(root, 'Done — all tests pass.', [user('fix it'), edit(file), sh(runner)]), null);
      assert.equal(receiptOf(root).state, 'verified');
    });
  }
});

describe('what counts as the last edit, and as a passing run', () => {
  const CLAIM = 'Done — all tests pass.';

  test('a file written through the shell after the test run is the last edit (M82)', () => {
    const root = initRoot();
    for (const write of ["sed -i 's/a/b/' src/a.js", 'echo "export const a = 2" > src/a.js', 'git checkout -- src/a.js']) {
      const out = stop(root, CLAIM, [user('fix it'), sh('npm test'), sh(write)]);
      assert.equal(unproved(root), true, write);
    }
  });

  test('the log a test run writes for itself is not an edit', () => {
    const root = initRoot();
    assert.equal(stop(root, CLAIM, [user('fix it'), edit('src/a.js'), sh('npm test > test.log 2>&1; tail -3 test.log', 0, '# pass 3\n# fail 0')]), null);
    assert.equal(stop(root, CLAIM, [user('fix it'), edit('src/a.js'), sh('set -o pipefail; npm test 2>&1 | tee test.log')]), null);
  });

  test('an exit code a pipeline or a command list hides is not an exit code', () => {
    const root = initRoot();
    // Each of these exits 0 whether or not the tests passed.
    for (const line of ['npm test 2>&1 | tail -20', 'npm test; echo finished', 'npm test || true']) {
      const out = stop(root, CLAIM, [user('fix it'), edit('src/a.js'), sh(line)]);
      assert.equal(out?.decision, undefined, `${line}: it ran, and shows no failure`);
      assert.match(out?.systemMessage ?? '', /not verified.*hides its exit code/, line);
      assert.equal(receiptOf(root).state, 'not-verified', line);
      assert.equal(receiptOf(root).commands[0].exitCode, null, line);
    }
    const other = initRoot();
    const away = stop(other, CLAIM, [user('fix it'), edit('src/a.js'), sh('npm test &')]);
    assert.equal(unproved(other), true, 'a run in the background has not ended');
    assert.match(why(away), /went to the background/);
    assert.equal(stop(root, CLAIM, [user('fix it'), edit('src/a.js'), sh('cd . && npm test && git status')]), null, 'an && list fails when the test command fails');
    assert.equal(stop(root, CLAIM, [user('fix it'), edit('src/a.js'), sh('set -e\nnpm test\necho finished')]), null, 'so does a script under set -e');
  });

  test('an edit the user rejected did not happen', () => {
    const root = initRoot();
    assert.equal(stop(root, CLAIM, [user('fix it'), sh('npm test'), edit('src/a.js', 'Edit', false)]), null);
  });

  test('a failed run, a run with no recorded result and a mention are not evidence', () => {
    const root = initRoot();
    assert.equal(stop(root, CLAIM, [user('fix it'), sh('npm test', 1, 'not ok 1 - sums')])?.decision, 'block');
    assert.equal(receiptOf(root).commands[0].exitCode, 1);
    stop(root, CLAIM, [user('fix it'), sh('npm test', null)]);
    assert.equal(unproved(root), true);
    assert.equal(receiptOf(root).commands[0].exitCode, null, 'an exit code nobody recorded is null, never 0');
    assert.equal(stop(root, CLAIM, [user('fix it'), sh('echo "npm test is green"')])?.decision, 'block');
    assert.equal(stop(root, CLAIM, [user('fix it'), sh('git commit -m "npm test green"')])?.decision, 'block');
  });

  test('a run from before this turn opened does not back the claim', () => {
    const root = initRoot();
    assert.equal(stop(root, CLAIM, [sh('npm test'), user('now update the changelog')])?.decision, 'block');
  });

  test('test counts come from a known runner and are null for an unknown one', () => {
    const root = initRoot({ verify: { profiles: { test: ['./ci.sh'] } } });
    assert.equal(stop(root, CLAIM, [user('fix it'), sh('./ci.sh', 0, '# pass 9\n# fail 0\n')]), null);
    const custom = receiptOf(root).commands[0];
    assert.deepEqual([custom.kind, custom.runner, custom.tests], ['test', null, null]);
    assert.equal(stop(root, CLAIM, [user('fix it'), sh('node --test', 0, '# pass 9\n# fail 0\n# skipped 1\n')]), null);
    assert.deepEqual(receiptOf(root).commands[0].tests, { passed: 9, failed: 0, skipped: 1 });
  });

  test('a claim of another kind needs a command of that kind', () => {
    const root = initRoot(CLAIMS_LEVEL);
    assert.equal(stop(root, 'The build is green.', [user('go'), sh('npm run lint')])?.decision, 'block');
    assert.equal(stop(root, 'Lint is clean now.', [user('go'), sh('npm run lint')]), null);
    assert.equal(stop(root, 'The build is green.', [user('go'), sh('npm run build')]), null);
  });

  test('verify.claims says which command kinds back which claim', () => {
    const root = initRoot({ verify: { claims: { done: ['test', 'build'] } } });
    assert.equal(stop(root, 'Fixed the bug, ready to merge.', [user('go'), edit('src/a.js'), sh('npm run build')]), null);
    const plain = initRoot();
    stop(plain, 'Fixed the bug, ready to merge.', [user('go'), edit('src/a.js'), sh('npm run build')]);
    assert.equal(unproved(plain), true);
  });
});

describe('a claim in wording no list contains', () => {
  // Deliberately a language lib/claims.mjs has no entry for: the trigger is the edit, not the words.
  const POLISH = 'Gotowe, wszystko dziala.';

  test('source edited this turn and no run: the turn is treated as a completion claim', () => {
    const root = initRoot();
    const out = stop(root, POLISH, [user('napraw to'), edit('src/a.js')]);
    assert.equal(unproved(root), true);
    assert.match(why(out), /not verified/, 'and the person is told');
    assert.equal(receiptOf(root).claim.source, 'edits');
  });

  test('the same turn after a passing test run is verified', () => {
    const root = initRoot();
    assert.equal(stop(root, POLISH, [user('napraw to'), edit('src/a.js'), sh('npm test')]), null);
    assert.equal(receiptOf(root).state, 'verified');
  });

  test('a turn that only edited documentation claims nothing', () => {
    const root = initRoot();
    assert.equal(stop(root, POLISH, [user('popraw README'), edit('README.md'), edit('docs/guide.mdx', 'Write')]), null);
    assert.equal(receiptOf(root), null);
  });

  test('a turn with no edit and no recognised claim is never inspected further', () => {
    const root = initRoot();
    assert.equal(stop(root, 'I verified the file exists, I have not run anything yet.', [user('look'), sh('ls -la')]), null);
    assert.equal(receiptOf(root), null);
  });

  test('verify.unrecognised: "silent" restores the list-only trigger', () => {
    const root = initRoot({ verify: { unrecognised: 'silent' } });
    assert.equal(stop(root, POLISH, [user('napraw to'), edit('src/a.js')]), null);
  });

  // M94 review M6 and I1 changed this on the maintainer's instruction: a turn with unrecognised
  // wording no longer passes its second stop as `completed` with nothing new. It is refused
  // twice at most, then released — still `completed`, never `verified`.
  // Since the decision of 2026-12-24 that holds for a claim in words, with `verify.refuse: "claims"`; unrecognised wording is a warning.
  test('on the continuation the gate forced, a false claim is refused again, then released as `completed`', () => {
    const root = initRoot(CLAIMS_LEVEL);
    const entries = [user('napraw to'), edit('src/a.js')];
    assert.equal(stop(root, POLISH, entries)?.decision, undefined);
    assert.equal(stop(root, OTHER_WORDS, entries)?.decision, 'block');
    assert.equal(stop(root, OTHER_WORDS, entries, { stop_hook_active: true })?.decision, 'block');
    assert.equal(stop(root, OTHER_WORDS, entries, { stop_hook_active: true })?.decision, undefined);
    const receipt = receiptOf(root);
    assert.equal(receipt.state, 'completed', 'not verified: nothing may report it as done');
    assertConforms(receipt);
    // In a turn of its own (the count above belongs to the turn that used it up).
    assert.equal(stop(initRoot(CLAIMS_LEVEL), 'Done — all tests pass.', [user('fix it'), edit('src/a.js')], { stop_hook_active: true })?.decision, 'block');
  });
});

describe('switches and failure modes', () => {
  const CLAIM = 'Done — all tests pass.';

  test('verify.gate: "phrase" selects the gate this one replaces', () => {
    const root = initRoot({ verify: { gate: 'phrase' } });
    assert.equal(stop(root, CLAIM, [user('fix it'), edit('src/a.js'), sh('npm run lint')]), null, 'the old gate accepts a lint for "all tests pass"');
    assert.equal(stop(root, 'Fatto, i test passano.', [user('sistemalo')]), null, 'and reads only its English list');
    assert.equal(receiptOf(root), null, 'the old gate writes no receipt');
  });

  test('verifyOnStop: false and enforcement: off switch it off; enforcement: warn does not (fact-0009)', () => {
    const entries = () => [user('fix it'), edit('src/a.js')];
    assert.equal(stop(initRoot({ verifyOnStop: false }), CLAIM, entries()), null);
    assert.equal(stop(initRoot({ enforcement: 'off' }), CLAIM, entries()), null);
    const warn = initRoot({ enforcement: 'warn' });
    assert.equal(stop(warn, CLAIM, entries())?.decision, 'block');
    const events = fs.readFileSync(path.join(warn, '.emberdoor', 'metrics', 'events.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    assert.ok(events.some((e) => e.kind === 'gate_blocked' && e.gate === 'verify-before-claiming'));
  });

  test('a project that never ran `emberdoor init` is left alone', () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-receipt-bare-'));
    tmp.push(root);
    assert.equal(stop(root, CLAIM, [user('fix it'), edit('src/a.js')]), null);
    assert.equal(fs.existsSync(path.join(root, '.emberdoor')), false);
  });

  test('a transcript that cannot be read is could-not-measure: no block, and the metric says so', () => {
    const root = initRoot();
    assert.equal(runHook('stop-verify.mjs', { last_assistant_message: CLAIM, transcript_path: path.join(root, 'missing.jsonl') }, root), null);
    assert.equal(runHook('stop-verify.mjs', { last_assistant_message: CLAIM }, root), null);
    const events = fs.readFileSync(path.join(root, '.emberdoor', 'metrics', 'events.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l));
    assert.equal(events.filter((e) => e.kind === 'gate_could_not_measure' && e.gate === 'verify-before-claiming').length, 2);
    assert.equal(receiptOf(root), null, 'no receipt is invented for a turn nobody could read');
  });

  test('a corrupt line inside the turn is skipped, not treated as the end of the evidence', () => {
    const root = initRoot();
    const file = transcript(root, [user('fix it'), edit('src/a.js')]);
    fs.appendFileSync(file, '{ this line is not json\n');
    assert.equal(runHook('stop-verify.mjs', { last_assistant_message: CLAIM, transcript_path: file }, root)?.decision, 'block');
  });

  test('git is read for the receipt and never decides the verdict', () => {
    const root = initRoot();
    spawnSync('git', ['init', '-q'], { cwd: root });
    fs.mkdirSync(path.join(root, 'src'));
    fs.writeFileSync(path.join(root, 'src', 'a.js'), 'export const a = 1;\n');
    assert.equal(stop(root, CLAIM, [user('fix it'), edit('src/a.js'), sh('npm test')]), null);
    const inRepo = receiptOf(root);
    assert.ok(inRepo.git.changedFiles.includes('src/a.js'), JSON.stringify(inRepo.git));
    const bare = initRoot();
    assert.equal(stop(bare, CLAIM, [user('fix it'), edit('src/a.js'), sh('npm test')]), null);
    const noRepo = receiptOf(bare);
    assert.equal(noRepo.git.commit, null);
    assert.ok(noRepo.limitations.some((l) => /git/i.test(l)), 'a tree state that could not be read is a limitation');
  });
});

test('a receipt the hook builds carries no acceptance block: it knows no requirement (#218)', () => {
  const root = initRoot();
  assert.equal(stop(root, 'Done — all tests pass.', [user('fix it'), edit('src/a.ts'), sh('npm test')]), null);
  const receipt = receiptOf(root);
  assert.equal(receipt.state, 'verified');
  assert.equal('acceptance' in receipt, false);
  assertConforms(receipt);
});

describe('PowerShell writes count as edits (#214)', () => {
  const ps = (command, exit = 0) => sh(command, exit).map((e) => (e.message.content[0].type === 'tool_use' ? { ...e, message: { ...e.message, content: [{ ...e.message.content[0], name: 'PowerShell' }] } } : e));

  test('a test run before a Set-Content of source is stale', () => {
    const root = initRoot();
    const out = stop(root, 'Done — all tests pass.', [user('fix it'), sh('npm test'), ps("Set-Content -Path src\\app.ts -Value 'export const a = 2;'")]);
    assert.equal(unproved(root), true);
    assert.match(why(out), /src\/app\.ts/, 'the reason names the file, not its content');
    assert.equal(receiptOf(root).lastEdit.file, 'src/app.ts');
  });

  test('the same write followed by a passing run is verified', () => {
    const root = initRoot();
    assert.equal(stop(root, 'Done — all tests pass.', [user('fix it'), ps("'export const a = 2;' | Out-File src/app.ts"), ps('npm test')]), null);
    assert.equal(receiptOf(root).state, 'verified');
  });

  test('a PowerShell write of source with unrecognised wording is a completion claim', () => {
    const root = initRoot();
    stop(root, 'Ho aggiornato il modulo.', [user('fix it'), ps("Add-Content src/app.ts '// x'")]);
    assert.equal(unproved(root), true);
  });

  test('a PowerShell write of documentation is not: the content is not mistaken for a source file', () => {
    const root = initRoot();
    assert.equal(stop(root, 'Ho aggiornato le note.', [user('note it'), ps("Set-Content README.md 'export const a = 2;'")]), null);
  });
});

describe('stack independence (#213)', () => {
  const CLAIM = 'Done — all tests pass.';
  const ZORB = { id: 'zorb', markers: ['zorb.toml'], profile: { test: 'zorb verify --all' }, recognise: { test: ['zorb verify'], lint: ['zorb tidy'] } };

  test('an invented stack declared in verify.stacks: its test command backs the claim, its lint does not', () => {
    const root = initRoot({ verify: { stacks: [ZORB] } }, { 'zorb.toml': 'name = "x"\n' });
    assert.equal(stop(root, CLAIM, [user('fix it'), edit('src/a.zb'), sh('zorb verify --all')]), null);
    assert.equal(receiptOf(root).state, 'verified');
    const out = stop(root, CLAIM, [user('fix it'), edit('src/a.zb'), sh('zorb tidy')]);
    assert.equal(out?.decision, 'block');
    assert.match(why(out), /zorb verify --all/, 'the reason names the command the project declared');
  });

  test('declared commands (verify.profiles) are honoured first, for any stack', () => {
    const root = initRoot({ verify: { profiles: { test: ['./prove.sh --all'] } } }, { 'notes.txt': 'x' });
    assert.equal(stop(root, CLAIM, [user('fix it'), edit('src/a.zb'), sh('./prove.sh --all')]), null);
    assert.equal(stop(root, CLAIM, [user('fix it'), edit('src/a.zb'), sh('./prove.sh')])?.decision, 'block', 'not the declared command');
  });

  test('no stack, nothing declared: a CI step of no known kind is recorded and warned about, never verified (review finding N5)', () => {
    const root = initRoot(null, { 'notes.txt': 'x' });
    fs.mkdirSync(path.join(root, '.github', 'workflows'), { recursive: true });
    fs.writeFileSync(path.join(root, '.github', 'workflows', 'ci.yml'), 'jobs:\n  a:\n    steps:\n      - run: ./quux glorp --strict\n');
    assert.equal(stop(root, CLAIM, [user('fix it'), edit('src/a.zb'), sh('./quux glorp --strict')])?.decision, 'block', 'a phrase 0.3.5 refuses');
    const out = stop(root, OTHER_WORDS, [user('fix it'), edit('src/a.zb'), sh('./quux glorp --strict')]);
    assert.equal(out?.decision, undefined, 'not blocked');
    assert.match(out?.systemMessage ?? '', /verify.*profiles/);
    const receipt = receiptOf(root);
    assert.equal(receipt.state, 'completed');
    assert.equal(receipt.commands[0].kind, 'check');
    assert.ok(receipt.limitations.some((l) => /CI runs/.test(l)), 'the receipt says which rule accepted the command');
    assert.ok(receipt.limitations.some((l) => /does not verify a claim/.test(l)));
    assertConforms(receipt);
    // An explicit claim with the step run before the edit, or a failing step: blocked, and the advice
    // names the configuration — a step of no known kind is never offered as what would verify.
    for (const entries of [[user('fix it'), sh('./quux glorp --strict'), edit('src/a.zb')], [user('fix it'), edit('src/a.zb'), sh('./quux glorp --strict', 3)]]) {
      const blocked = stop(root, CLAIM, entries);
      assert.equal(blocked?.decision, 'block');
      assert.match(blocked.reason, /verify.*profiles/);
    }
  });

  describe('no stack, nothing declared, no CI: what can still be measured decides', () => {
    const warned = (root, out) => {
      assert.equal(out?.decision, undefined, 'not blocked');
      assert.match(out?.systemMessage ?? '', /verify-before-claiming/);
      assert.match(out.systemMessage, /verify.*profiles/);
      assert.equal(metrics(root).filter((e) => e.kind === 'gate_could_not_measure' && e.gate === 'verify-before-claiming').length, 1);
      assert.equal(metrics(root).some((e) => e.kind === 'gate_blocked'), false);
      const receipt = receiptOf(root);
      assert.equal(receipt.state, 'completed', 'recorded as reported, never as verified');
      assertConforms(receipt);
    };

    test('an explicit claim and no command at all after the last edit: blocked — "nothing ran" needs no stack', () => {
      for (const entries of [[user('fix it'), edit('src/a.zb')], [user('fix it'), sh('./prove.sh'), edit('src/a.zb')], [user('fix it'), edit('src/a.zb'), sh('./prove.sh', 1)]]) {
        const root = initRoot(CLAIMS_LEVEL, { 'notes.txt': 'x' });
        const out = stop(root, CLAIM, entries);
        assert.equal(out?.decision, 'block', JSON.stringify(entries).slice(0, 200));
        assert.match(why(out), /verify.*profiles/, 'the advice names the configuration, not a stack');
        assert.equal(stop(root, CLAIM, entries, { stop_hook_active: true })?.decision, 'block', 'and again on the continuation');
      }
    });

    test('an explicit claim after a command the gate cannot classify ended cleanly: warned, could-not-measure', () => {
      const root = initRoot(null, { 'notes.txt': 'x' });
      warned(root, stop(root, OTHER_WORDS, [user('fix it'), edit('src/a.zb'), sh('./prove.sh --all')]));
      const other = initRoot(null, { 'notes.txt': 'x' });
      assert.equal(stop(other, CLAIM, [user('fix it'), edit('src/a.zb'), sh('./prove.sh --all')])?.decision, 'block', 'a phrase 0.3.5 refuses');
    });

    test('an edit and wording in no list: warned, could-not-measure — neither a block nor silence', () => {
      const root = initRoot(null, { 'notes.txt': 'x' });
      warned(root, stop(root, 'Ho sistemato il parser.', [user('fix it'), edit('src/a.zb')]));
    });
  });

  test('in that mode a command the shipped data recognises still verifies', () => {
    const root = initRoot(null, { 'notes.txt': 'x' });
    assert.equal(stop(root, CLAIM, [user('fix it'), edit('src/a.rs'), sh('cargo test', 0, 'running 3 tests\ntest result: ok. 3 passed; 0 failed; 0 ignored')]), null);
    assert.equal(receiptOf(root).state, 'verified');
  });
});

describe('SubagentStop: a completion claim without a verified receipt', () => {
  const sub = (root, message, entries, extra = {}) => runHook('stop-verify.mjs', {
    hook_event_name: 'SubagentStop', agent_id: 'agent-7', agent_type: 'emberdoor-dev:spring-engineer',
    last_assistant_message: message, agent_transcript_path: transcript(root, entries), transcript_path: path.join(root, 'parent-does-not-matter.jsonl'), ...extra,
  }, root);
  const relay = (root) => runHook('receipt-relay.mjs', { hook_event_name: 'PostToolUse', tool_name: 'Agent', tool_input: { subagent_type: 'emberdoor-dev:spring-engineer' } }, root);

  test('with `verify.refuse: "claims"` the subagent is stopped, and the parent sees the reason', () => {
    const root = initRoot(CLAIMS_LEVEL);
    const out = sub(root, 'Implemented the endpoint. All tests pass.', [user('add the endpoint'), edit('src/a.js')]);
    assert.equal(out?.decision, 'block');
    const receipt = receiptOf(root, 'agent-7');
    assert.equal(receipt.state, 'blocked');
    assert.equal(receipt.agent, 'emberdoor-dev:spring-engineer');
    assert.equal(receipt.event, 'SubagentStop');
    assertConforms(receipt);

    const told = relay(root);
    assert.equal(told?.hookSpecificOutput?.hookEventName, 'PostToolUse');
    const context = told.hookSpecificOutput.additionalContext;
    assert.match(context, /emberdoor-dev:spring-engineer/);
    assert.ok(context.includes(receipt.reason), 'the parent is given the reason the subagent was given');
    assert.equal(relay(root), null, 'a reason is relayed once');
  });

  test('a subagent that verified after the block leaves nothing to relay', () => {
    const root = initRoot(CLAIMS_LEVEL);
    assert.equal(sub(root, 'All tests pass.', [user('go'), edit('src/a.js')])?.decision, 'block');
    assert.equal(sub(root, 'All tests pass.', [user('go'), edit('src/a.js'), sh('npm test')], { stop_hook_active: true }), null);
    assert.equal(receiptOf(root, 'agent-7').state, 'verified');
    assert.equal(relay(root), null);
  });

  test('verify.subagents: false leaves subagent completions uncovered, and the main gate on', () => {
    const root = initRoot({ verify: { subagents: false } });
    assert.equal(sub(root, 'All tests pass.', [user('go'), edit('src/a.js')]), null);
    assert.equal(stop(root, 'All tests pass.', [user('go'), edit('src/a.js')])?.decision, 'block');
  });

  test('the relay stays silent with nothing to say and never blocks', () => {
    const root = initRoot();
    assert.equal(relay(root), null);
    assert.equal(runHook('receipt-relay.mjs', {}, root), null);
  });
});

describe('the transcript is read as a bounded tail (performance defect D6)', () => {
  test('20 MB of transcript: the bytes read stay under the window, and the verdict is the same', () => {
    const root = initRoot();
    const file = path.join(root, 'big.jsonl');
    const filler = JSON.stringify(sh(`echo ${'x'.repeat(2000)}`)[0]);
    const count = Math.ceil((20 * 2 ** 20) / (filler.length + 1));
    const fd = fs.openSync(file, 'w');
    const block = `${Array.from({ length: 1000 }, () => filler).join('\n')}\n`;
    for (let i = 0; i < count; i += 1000) fs.writeSync(fd, block);
    fs.writeSync(fd, `${[user('fix it'), ...edit('src/a.js'), ...sh('npm test')].map((e) => JSON.stringify(e)).join('\n')}\n`);
    fs.closeSync(fd);
    assert.ok(fs.statSync(file).size >= 20 * 2 ** 20);

    const tail = readTail(file);
    assert.ok(tail.bytesRead <= TAIL_BYTES, `${tail.bytesRead} bytes read`);
    assert.equal(tail.truncated, true);
    assert.doesNotThrow(() => JSON.parse(tail.lines[0]), 'the partial first line of the window is dropped');

    assert.equal(runHook('stop-verify.mjs', { last_assistant_message: 'Done — all tests pass.', transcript_path: file }, root), null);
    assert.equal(receiptOf(root).state, 'verified');
  });

  test('a small file is read whole and not reported as truncated', () => {
    const root = initRoot();
    const tail = readTail(transcript(root, [user('hi'), sh('ls')]));
    assert.equal(tail.truncated, false);
    assert.equal(tail.lines.length, 3);
  });
});
