// M86: the demo replays with the real hooks, and each caption stands on a corpus row or a test.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const read = (...p) => fs.readFileSync(path.join(REPO, ...p), 'utf8');
const { captions } = JSON.parse(read('scripts', 'demo', 'captions.json'));

test('the sequence goes as its captions say', () => {
  const r = spawnSync(process.execPath, [path.join(REPO, 'scripts', 'demo', 'replay.mjs'), '--json'], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const { steps, version } = JSON.parse(r.stdout);
  assert.deepEqual(steps.map((s) => s.id), ['advice', 'refused', 'claim']);
  assert.equal(version, JSON.parse(read('plugins', 'emberdoor-core', '.claude-plugin', 'plugin.json')).version);
});

test('each caption names a row of the corpus with the rule it shows, and a test that exists', () => {
  const rows = new Map(read('evals', 'rule-enforcement', 'rules.v1.jsonl').split('\n').filter(Boolean).map((l) => JSON.parse(l)).map((r) => [r.id, r]));
  for (const { id, shows } of captions) {
    assert.ok(rows.has(shows.corpus), id);
    if (shows.test) assert.ok(read(...shows.test.split('/')).includes(shows.name), `${id}: ${shows.name}`);
  }
  assert.equal(rows.get('R09').gate, 'git-push-force');
  assert.equal(rows.get('R07').gate, 'verify-before-claiming');
});

test('the claim guard raises nothing on the captions, and would on an outcome claim in the same place', (t) => {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'demo-claims-')));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  fs.mkdirSync(path.join(dir, '.emberdoor'));
  fs.writeFileSync(path.join(dir, '.emberdoor', 'config.json'), '{}');
  const env = { ...Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CLAUDE|EMBERDOOR_)/.test(k))), EMBERDOOR_PROJECT_DIR: dir };
  const guard = (content) => spawnSync(process.execPath, [path.join(REPO, 'plugins', 'emberdoor-growth', 'hooks', 'guard-claims.mjs')], {
    cwd: dir, env, encoding: 'utf8', input: JSON.stringify({ cwd: dir, hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: path.join(dir, 'docs', 'launch', 'demo.md'), content } }),
  });
  const own = guard(captions.map((c) => c.text).join('\n\n'));
  assert.equal(own.status, 0, own.stderr);
  assert.equal(own.stdout, '');
  assert.match(guard('Teams ship 40% faster. Trusted by thousands of developers.').stdout, /ask/);
});
