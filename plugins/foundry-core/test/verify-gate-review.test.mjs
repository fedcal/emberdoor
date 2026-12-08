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
import { loadStacks, commandEvents } from '../lib/stacks.mjs';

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

export { user, call, edit, sh, run, stop, receipt, metrics, CLAIM, visible };
