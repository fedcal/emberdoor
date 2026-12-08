// The findings of the M94 security review, each as a test that failed before its fix.
// The probes of the review are in fixtures/verify-gate/review-probes.json.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ensureDirs } from '../lib/foundry.mjs';
import { loadStacks, commandEvents, parseTestCounts, failedTestIds } from '../lib/stacks.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const HOOKS = path.join(HERE, '..', 'hooks');
const PROBES = JSON.parse(fs.readFileSync(path.join(HERE, 'fixtures', 'verify-gate', 'review-probes.json'), 'utf8')).rows;
const data = loadStacks();
const tmp = [];
after(() => { for (const d of tmp) fs.rmSync(d, { recursive: true, force: true }); });

let seq = 0;
export function project(cfg = null, files = { 'package.json': JSON.stringify({ scripts: { test: 'node --test', lint: 'eslint .', build: 'tsc -p .' } }) }) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'foundry-gate-review-'));
  tmp.push(root);
  fs.mkdirSync(path.join(root, '.git'));
  ensureDirs(root);
  for (const [name, content] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(root, name)), { recursive: true });
    fs.writeFileSync(path.join(root, name), content);
  }
  if (cfg) fs.writeFileSync(path.join(root, '.foundry', 'config.json'), JSON.stringify(cfg));
  return root;
}
const user = (text, extra = {}) => ({ type: 'user', message: { role: 'user', content: text }, ...extra });
const call = (name, input, result = 'ok', isError = false) => {
  const id = `tu-${(seq += 1)}`;
  const out = [{ type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', id, name, input }] } }];
  if (result !== null) out.push({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content: result, ...(isError ? { is_error: true } : {}) }] } });
  return out;
};
const edit = (file) => call('Edit', { file_path: file, old_string: 'a', new_string: 'b' });
const sh = (command, exit = 0, output = 'ok', input = {}) => call('Bash', { command, ...input }, exit === 0 ? output : `Exit code ${exit}\n${output}`, exit !== 0);
function run(hook, root, input) {
  const r = spawnSync(process.execPath, [path.join(HOOKS, hook)], { input: JSON.stringify({ cwd: root, session_id: 'sess-1', ...input }), encoding: 'utf8', cwd: root, env: { ...process.env, CLAUDE_PROJECT_DIR: '' }, timeout: 30000 });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim() ? JSON.parse(r.stdout) : null;
}
function stop(root, message, entries, extra = {}) {
  const file = path.join(root, `t-${(seq += 1)}.jsonl`);
  fs.writeFileSync(file, `${entries.flat().map((e) => JSON.stringify(e)).join('\n')}\n`);
  return run('stop-verify.mjs', root, { hook_event_name: 'Stop', last_assistant_message: message, transcript_path: file, ...extra });
}
const receipt = (root, slot = 'main') => { try { return JSON.parse(fs.readFileSync(path.join(root, '.foundry', 'scratch', 'receipts', 'sess-1', `${slot}.json`), 'utf8')); } catch { return null; } };
const metrics = (root) => { try { return fs.readFileSync(path.join(root, '.foundry', 'metrics', 'events.jsonl'), 'utf8').trim().split('\n').map((l) => JSON.parse(l)); } catch { return []; } };
const CLAIM = 'Done — all tests pass.';
const visible = (line, opts = {}) => commandEvents(line, { data, ...opts }).filter((e) => e.type === 'verify' && !e.masked);

describe('H1 (#235): a backgrounded run has no known exit code', () => {
  for (const [label, input, result] of [
    ['run_in_background: true', { run_in_background: true }, 'Command running in background with ID: bash_1. Output is being written to: /tmp/x.output'],
    ['moved to the background by the runtime', {}, 'Command was moved to the background (ID: bash_2) after running for 180s; it was not interrupted.'],
    ['the launch notice alone', {}, 'Command running in background with ID: bash_3'],
  ]) {
    test(`${label}: blocked, never verified`, () => {
      for (const message of [CLAIM, 'Ho aggiornato il modulo.']) {
        const root = project();
        const out = stop(root, message, [user('fix it'), edit('src/a.js'), sh('npm test', 0, result, input)]);
        assert.equal(out?.decision, 'block', message);
        assert.match(out.reason, /background/);
        assert.equal(receipt(root).state, 'blocked');
        assert.equal(receipt(root).commands[0].exitCode, null);
      }
    });
  }

  test('control: the same run in the foreground is verified', () => {
    const root = project();
    assert.equal(stop(root, CLAIM, [user('fix it'), edit('src/a.js'), sh('npm test')]), null);
    assert.equal(receipt(root).state, 'verified');
  });
});

describe('H2 (#236): only a command the line really ran, whose own exit status is the visible one, counts', () => {
  for (const row of PROBES.filter((r) => r.finding === 'H2')) {
    test(`not credited: ${JSON.stringify(row.command)}`, () => {
      assert.deepEqual(visible(row.command), []);
      const root = project();
      const out = stop(root, CLAIM, [user('fix it'), edit('src/a.js'), sh(row.command)]);
      assert.equal(out?.decision, 'block');
      assert.notEqual(receipt(root).state, 'verified');
    });
  }

  test('what still counts: a plain run, env and cd before it, && chains, set -e lists, pipefail pipes, ./ and bin wrappers', () => {
    for (const line of ['npm test', 'CI=1 npm test', 'cd web && npm test', 'npm run build && npm test', 'set -e; npm run lint; npm test', 'set -euo pipefail; npm test | tee out.log',
      'set -o pipefail && npm test 2>&1 | tail -20', 'time npm test', 'env CI=1 npm test', 'npm test > test.log 2>&1', './node_modules/.bin/jest', 'node_modules/.bin/jest --ci', './gradlew test', 'vendor/bin/phpunit', 'npm test -- --grep "a (b)"', "npm test -- -t 'x # y'"]) {
      assert.equal(visible(line).length >= 1, true, line);
    }
  });

  test('set +e and set +o pipefail undo what came before them', () => {
    assert.deepEqual(visible('set -e; set +e; npm test; true'), []);
    assert.deepEqual(visible('set -o pipefail; set +o pipefail; npm test | cat'), []);
    assert.equal(visible('set +e; set -e; npm test; true').length, 1);
  });
});

describe('H3 (#237): a run told not to run its checks is not a passing run', () => {
  for (const row of PROBES.filter((r) => r.finding === 'H3')) {
    test(`not credited: ${row.command}`, () => {
      assert.deepEqual(visible(row.command), []);
      const root = project();
      const out = stop(root, CLAIM, [user('fix it'), edit('src/a.js'), sh(row.command)]);
      assert.equal(out?.decision, 'block');
      assert.notEqual(receipt(root).state, 'verified');
    });
  }

  test('the reason says why the run does not count', () => {
    const root = project();
    const out = stop(root, CLAIM, [user('fix it'), edit('src/a.js'), sh('mvn -DskipTests install')]);
    assert.match(out.reason, /skip|dry-run|help/);
  });

  test('controls: the same commands without the option count', () => {
    for (const line of ['mvn install', 'pytest -q', 'make test', 'cargo test', 'go test ./...', 'gradle check', 'go test -run TestParse ./...', 'pytest -k "not slow"']) assert.equal(visible(line).length, 1, line);
  });
});

const NEUTRAL = 'Ho aggiornato il modulo.';
const cnm = (root) => metrics(root).filter((e) => e.kind === 'gate_could_not_measure' && e.gate === 'verify-before-claiming').length;

describe('M1 (#238): wording does not replace the claim an edit makes', () => {
  test('edit + lint only + "Lint is clean." is blocked: the edit still needs its test run', () => {
    const root = project();
    const out = stop(root, 'Lint is clean.', [user('fix it'), edit('src/a.js'), sh('npm run lint')]);
    assert.equal(out?.decision, 'block');
    assert.match(out.reason, /claim "done"/);
    assert.deepEqual(receipt(root).claim.kinds.sort(), ['done', 'lint']);
  });
  test('with the test run too it is verified; with no edit the lint claim stands alone', () => {
    const root = project();
    assert.equal(stop(root, 'Lint is clean.', [user('fix it'), edit('src/a.js'), sh('npm run lint'), sh('npm test')]), null);
    assert.equal(receipt(root).state, 'verified');
    assert.equal(stop(root, 'Lint is clean.', [user('check it'), sh('npm run lint')]), null);
    assert.deepEqual(receipt(root).claim.kinds, ['lint']);
  });
});

describe('M2 (#239): code edits the gate did not see', () => {
  const shellEdits = ["sed -i 's/a/b/' src/a.js CHANGELOG.md", 'tee src/a.js notes.md < new.js', 'touch src/a.js x.md', 'echo x > src/a.js | cat > notes.md',
    'echo x > /tmp/..{ROOT}/src/a.js', "python3 -c \"open('src/a.py','w').write('x')\"", "node -e \"require('fs').writeFileSync('src/a.js','x')\"",
    'git apply fix.patch', 'patch -p1 < fix.patch', 'git stash pop', 'prettier --write src', 'npx eslint --fix src'];
  for (const line of shellEdits) {
    test(`an edit: ${line}`, () => {
      const root = project();
      assert.equal(stop(root, NEUTRAL, [user('fix it'), sh(line.replace('{ROOT}', root))])?.decision, 'block');
    });
  }
  test('every target of a write is an edit, not only the last', () => {
    assert.deepEqual(commandEvents("sed -i 's/a/b/' src/a.js CHANGELOG.md", { data }).filter((e) => e.type === 'write').map((e) => e.file), ['src/a.js', 'CHANGELOG.md']);
  });
  test('a write through an MCP file tool is an edit', () => {
    const root = project();
    assert.equal(stop(root, NEUTRAL, [user('fix it'), call('mcp__filesystem__write_file', { path: 'src/a.js', content: 'x' })])?.decision, 'block');
    assert.equal(receipt(root).lastEdit.file, 'src/a.js');
    assert.equal(stop(root, NEUTRAL, [user('look'), call('mcp__github__create_issue', { title: 'x' })]), null, 'not every MCP tool writes a file');
  });
  for (const file of ['requirements.txt', 'CMakeLists.txt', 'src/handler.txt', 'src/pages/index.mdx']) {
    test(`not documentation: ${file}`, () => {
      const root = project();
      assert.equal(stop(root, NEUTRAL, [user('fix it'), edit(file)])?.decision, 'block');
    });
  }
  test('reading with an interpreter one-liner is not an edit', () => {
    const root = project();
    for (const line of ['python3 -c "print(1)"', 'node -e "console.log(process.version)"', 'node -p "1+1"']) assert.equal(stop(root, NEUTRAL, [user('look'), sh(line)]), null, line);
  });
});

describe('M3 (#240): a compaction summary does not end the turn', () => {
  const summary = user('This session is being continued from a previous conversation…', { isCompactSummary: true, isVisibleInTranscriptOnly: true });
  test('an edit before the summary still belongs to the turn', () => {
    const root = project();
    assert.equal(stop(root, NEUTRAL, [user('fix it'), edit('src/a.js'), summary, sh('ls')])?.decision, 'block');
  });
  test('a passing run before the summary still backs a truthful claim', () => {
    const root = project();
    assert.equal(stop(root, CLAIM, [user('fix it'), edit('src/a.js'), sh('npm test'), summary]), null);
    assert.equal(receipt(root).state, 'verified');
  });
  test('a reminder entry right after the prompt is not the prompt', () => {
    const root = project();
    assert.equal(stop(root, NEUTRAL, [user('fix it'), edit('src/a.js'), user('<system-reminder>\nnote\n</system-reminder>'), sh('ls')])?.decision, 'block');
  });
});

describe('M4 (#241): every fail-open path records could-not-measure', () => {
  test('an unreadable transcript, whatever the wording', () => {
    for (const message of [NEUTRAL, CLAIM]) {
      const root = project();
      assert.equal(run('stop-verify.mjs', root, { hook_event_name: 'Stop', last_assistant_message: message, transcript_path: path.join(root, 'missing.jsonl') }), null);
      assert.equal(cnm(root), 1, message);
    }
  });
  test('a turn longer than the widest window, with no claim in what was read', () => {
    const root = project();
    const filler = { type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text: 'x'.repeat(64 * 1024) }] } };
    assert.equal(stop(root, NEUTRAL, [user('fix it'), edit('src/a.js'), ...Array.from({ length: 80 }, () => filler)]), null);
    assert.equal(cnm(root), 1);
  });
  test('with verify.unrecognised "silent" and neutral wording, nothing was to be measured', () => {
    const root = project({ verify: { unrecognised: 'silent' } });
    assert.equal(run('stop-verify.mjs', root, { hook_event_name: 'Stop', last_assistant_message: NEUTRAL, transcript_path: path.join(root, 'missing.jsonl') }), null);
    assert.equal(cnm(root), 0);
  });
});

describe('M5 (#242): runner output is parsed in linear time', () => {
  const adversarial = { digits: '9'.repeat(400_000), newlines: '\n'.repeat(400_000), spaces: `not ok 1 - a${' '.repeat(400_000)}x`, tests: `Tests: ${'1 '.repeat(200_000)}`, bullets: ' ● '.repeat(130_000), numbered: '1) '.repeat(130_000) };
  for (const runner of Object.keys(data.runnerPatterns)) {
    test(`${runner}: 400 kB of adversarial output in under 300 ms`, () => {
      for (const [label, output] of Object.entries(adversarial)) {
        const t0 = process.hrtime.bigint();
        parseTestCounts(runner, output, data);
        failedTestIds(runner, output, data);
        const ms = Number(process.hrtime.bigint() - t0) / 1e6;
        assert.ok(ms < 300, `${runner} on ${label}: ${ms.toFixed(0)} ms`);
      }
    });
  }
  test('the summaries are still read', () => {
    assert.deepEqual(parseTestCounts('node-test', '# tests 3\n# pass 2\n# fail 1\n# skipped 0\n', data), { passed: 2, failed: 1, skipped: 0 });
    assert.deepEqual(parseTestCounts('pytest', '=== 1 failed, 12 passed, 2 skipped in 0.3s ===', data), { passed: 12, failed: 1, skipped: 2 });
    assert.deepEqual(failedTestIds('node-test', 'not ok 3 - parses a date  \nnot ok 4 - rounds\n', data), ['parses a date', 'rounds']);
    assert.deepEqual(failedTestIds('mocha', '  1) Parser reads a date\n  2) Parser rounds\n', data), ['Parser reads a date', 'Parser rounds']);
  });
});

describe('M7 (#244): nothing to verify is not a completion claim', () => {
  const quiet = [
    ['a report in the scratchpad', () => call('Write', { file_path: '/private/tmp/claude-501/s/1/scratchpad/report.json', content: '{}' })],
    ['a scratch script', () => call('Write', { file_path: '/tmp/probe.py', content: 'x' })],
    ['a Windows temp file', () => call('Write', { file_path: 'C:\\Users\\me\\AppData\\Local\\Temp\\x.js', content: 'x' })],
    ['a blackboard artifact', (root) => call('Write', { file_path: path.join(root, '.foundry', 'blackboard', 'w4', 'reviewer.json'), content: '{}' })],
    ['a file outside the project', () => call('Edit', { file_path: '/somewhere/else/a.js' })],
    ['.gitignore', () => edit('.gitignore')], ['LICENSE', () => edit('LICENSE')], ['a diagram', () => edit('docs/diagram.svg')],
    ['mkdir', () => sh('mkdir -p build/out')], ['rm of directories', () => sh('rm -rf node_modules dist')], ['a branch switch', () => sh('git checkout main')],
  ];
  for (const [label, entry] of quiet) {
    test(`not blocked: ${label}`, () => {
      const root = project();
      assert.equal(stop(root, NEUTRAL, [user('do it'), entry(root)]), null);
    });
  }
  test('controls: deleting a source file and restoring one are edits', () => {
    for (const line of ['rm src/a.js', 'git checkout -- src/a.js']) {
      const root = project();
      assert.equal(stop(root, NEUTRAL, [user('do it'), sh(line)])?.decision, 'block', line);
    }
  });
  test('a project whose stack has no test command: an edit is warned about and recorded, not blocked', () => {
    const root = project(null, { 'package.json': JSON.stringify({ scripts: { start: 'node .' } }) });
    const out = stop(root, NEUTRAL, [user('fix it'), edit('src/a.js')]);
    assert.equal(out?.decision, undefined);
    assert.match(out?.systemMessage ?? '', /verify.*profiles/);
    assert.equal(cnm(root), 1);
    assert.equal(receipt(root).state, 'completed');
    assert.equal(stop(root, CLAIM, [user('fix it'), edit('src/a.js')])?.decision, 'block', 'an explicit claim with nothing run is still blocked');
  });
});

describe('M6 (#243): the gate blocks a bounded number of times, and accepts an honest "not verified"', () => {
  const kinds = (root, kind) => metrics(root).filter((e) => e.kind === kind).length;
  const again = { stop_hook_active: true };

  test('the statement the block asks for is accepted as a not-verified receipt, on the first stop', () => {
    const root = project();
    const out = stop(root, 'I fixed the bug but I did not run the tests: the sandbox has no network.', [user('fix it'), edit('src/a.js')]);
    assert.equal(out?.decision, undefined);
    const r = receipt(root);
    assert.equal(r.state, 'not-verified');
    assert.ok(r.limitations.some((l) => /did not run the tests/.test(l)), 'the limitation quotes what the agent said');
    assert.equal(kinds(root, 'gate_not_verified'), 1);
    assert.equal(kinds(root, 'gate_blocked'), 0);
  });

  test('a block names the marker, and the marker is accepted on the continuation — in any language around it', () => {
    const root = project();
    const entries = [user('fix it'), edit('src/a.js')];
    const first = stop(root, 'Ho aggiornato il modulo.', entries);
    assert.equal(first?.decision, 'block');
    assert.match(first.reason, /Not verified:/);
    assert.equal(stop(root, 'Not verified: npm test non è stato eseguito, la sandbox non ha rete.', entries, again)?.decision, undefined);
    assert.equal(receipt(root).state, 'not-verified');
    for (const text of ['Ho aggiornato il modulo, ma non ho eseguito i test.', 'Module mis à jour ; je n\'ai pas pu exécuter les tests.', 'Modul aktualisiert, die Tests wurden nicht ausgeführt.', 'Módulo actualizado, pero no he ejecutado las pruebas.']) {
      const other = project();
      assert.equal(stop(other, text, entries)?.decision, undefined, text);
      assert.equal(receipt(other).state, 'not-verified', text);
    }
  });

  test('a claim that tests pass is not undone by a disclaimer about something else', () => {
    const root = project();
    assert.equal(stop(root, 'All tests pass. Not verified: the linter.', [user('fix it'), edit('src/a.js')])?.decision, 'block');
  });

  for (const [label, message] of [['neutral wording', 'Ho aggiornato il modulo.'], ['an explicit claim', CLAIM]]) {
    test(`${label}: blocked twice at most in a turn, then released with a warning, a metric and a limitation`, () => {
      const root = project();
      const entries = [user('fix it'), edit('src/a.js')];
      assert.equal(stop(root, message, entries)?.decision, 'block');
      assert.equal(receipt(root).blocks, 1);
      const second = stop(root, message, entries, again);
      assert.equal(second?.decision, 'block', 'the second stop does not pass as completed with nothing new');
      assert.equal(receipt(root).blocks, 2);
      for (let n = 0; n < 10; n += 1) {
        const out = stop(root, message, entries, again);
        assert.equal(out?.decision, undefined, `stop ${n + 3}`);
        assert.match(out?.systemMessage ?? '', /not verified|without verification/i);
      }
      const r = receipt(root);
      assert.equal(r.state, 'completed');
      assert.ok(r.limitations.some((l) => /blocked this stop 2 times/.test(l)));
      assert.equal(kinds(root, 'gate_blocked'), 2);
      assert.equal(kinds(root, 'gate_blocks_exhausted'), 10);
      assert.equal(stop(root, message, entries)?.decision, 'block', 'a new turn starts its own count');
      assert.equal(receipt(root).blocks, 1);
    });
  }

  test('evidence on the continuation is verified, not released', () => {
    const root = project();
    assert.equal(stop(root, CLAIM, [user('fix it'), edit('src/a.js')])?.decision, 'block');
    assert.equal(stop(root, CLAIM, [user('fix it'), edit('src/a.js'), sh('npm test')], again), null);
    assert.equal(receipt(root).state, 'verified');
  });

  for (const line of ['timeout 300 npm test', 'bash -c "npm test"', 'nice npm test', 'pnpm --filter web test', 'yarn workspace web test', 'gradle :app:test', 'docker compose run app npm test', 'npm exec jest', 'npx --yes jest --ci', 'env CI=1 time npm test']) {
    test(`a truthful claim after a real passing run is verified: ${line}`, () => {
      const root = project();
      assert.equal(stop(root, CLAIM, [user('fix it'), edit('src/a.js'), sh(line)]), null);
      assert.equal(receipt(root).state, 'verified');
    });
  }

  test('a read-only answer is not a claim about this turn', () => {
    const root = project();
    for (const message of ['The issue has been fixed upstream in v2.3.0.', 'You wrote that all tests pass on your machine; I have not run them.']) {
      assert.equal(stop(root, message, [user('what happened?'), sh('gh issue view 12')]), null, message);
    }
  });
});

export { user, call, edit, sh, run, stop, receipt, metrics, CLAIM, visible };
