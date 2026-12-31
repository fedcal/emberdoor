// What a release leaves besides its files (flow F06, issue 436): what it touches, who let it out, and the way back.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const SCRIPT = path.join(ROOT, 'scripts', 'release-records.mjs');
const read = (root, name) => JSON.parse(fs.readFileSync(path.join(root, 'docs/records/releases/v1.0.1', name), 'utf8'));
const SAID = ['--approved-by', 'maintainer', '--approved-on', '2026-12-30', '--cannot-undo', 'nothing'];

/** A repository with v1.0.0 published and 1.0.1 prepared: support changed an agent, legal only its version. */
function project() {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'release-records-'));
  const git = (...args) => { const r = spawnSync('git', ['-c', 'user.name=E', '-c', 'user.email=e@example.com', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', ...args], { cwd: root, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); };
  const write = (files) => { for (const [f, text] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), text); } git('add', '-A'); git('commit', '-qm', 'x'); };
  const at = (v) => ({ '.claude-plugin/marketplace.json': `{"metadata":{"version":"${v}"}}`, 'CHANGELOG.md': `## [${v}]\n`, ...Object.fromEntries(['support', 'legal', 'odd'].map((p) => [`plugins/emberdoor-${p}/.claude-plugin/plugin.json`, `{"version":"${v}"}`])) });
  git('init', '-q', '-b', 'main');
  write({ ...at('1.0.0'), 'plugins/emberdoor-support/agents/a.md': 'one\n' });
  git('tag', 'v1.0.0');
  write({ ...at('1.0.1'), 'plugins/emberdoor-support/agents/a.md': 'two\n', 'plugins/emberdoor-odd/lib/x.mjs': '1\n' });
  return { root, git, run: (...args) => spawnSync(process.execPath, [SCRIPT, '--root', root, ...args], { encoding: 'utf8', timeout: 60_000 }) };
}

test('the records say what the release touches, who let it out and how to go back', () => {
  const { root, git, run } = project();
  const made = run(...SAID);
  assert.equal(made.status, 0, made.stderr);
  const impact = read(root, 'change-impact.json');
  const files = Object.fromEntries(impact.departments.map((d) => [d.department, d.artefacts.map((a) => a.path)]));
  assert.deepEqual(files.support, ['plugins/emberdoor-support/agents/a.md']);
  assert.deepEqual(files.odd, ['plugins/emberdoor-odd/.claude-plugin/plugin.json'], 'no file that a user opens changed, so the manifest stands for the plugin');
  assert.equal(files.legal, undefined, 'only its version changed');
  assert.match(impact.change.summary, /1\.0\.1 after 1\.0\.0/);
  const plan = read(root, 'plan.json');
  assert.deepEqual([plan.waves[0].gate.approvedBy, plan.waves[0].gate.approvedOn], ['maintainer', '2026-12-30']);
  assert.match(plan.rollback, /never moved.*emberdoor#v1\.0\.0.*Cannot be undone: nothing/s);
  git('add', '-A'); git('commit', '-qm', 'records');
  assert.equal(run('--check').status, 0);
  const kernel = spawnSync(process.execPath, [path.join(ROOT, 'plugins/emberdoor-core/bin/emberdoor.mjs'), 'impact', 'check', 'docs/records/releases/v1.0.1/change-impact.json', '--base', 'v1.0.0'], { cwd: root, encoding: 'utf8' });
  assert.equal(kernel.status, 0, kernel.stdout + kernel.stderr);
});

test('nobody is written as the one who approved unless the command says who and when', () => {
  const { root, run } = project();
  for (const [args, why] of [
    [[], /--approved-by/], [SAID.slice(0, 2), /--approved-on/], [SAID.slice(0, 4), /--cannot-undo/],
    [['--approved-by', 'ada@example.com', ...SAID.slice(2)], /role/], [['--approved-by', 'maintainer', '--approved-on', '2999-01-01', ...SAID.slice(4)], /2999-01-01/], [['--approved-by', 'maintainer', '--approved-on', '30/12/2026', ...SAID.slice(4)], /YYYY-MM-DD/],
  ]) {
    const r = run(...args);
    assert.equal(r.status, 2, args.join(' '));
    assert.match(r.stderr, why);
  }
  assert.ok(!fs.existsSync(path.join(root, 'docs')));
});

test('--check: 1 for a version that is not published and has no records, 0 for a published one, 2 without tags', () => {
  const { root, git, run } = project();
  const none = run('--check');
  assert.equal(none.status, 1);
  assert.match(none.stderr, /v1\.0\.1\/change-impact\.json.*v1\.0\.1\/plan\.json/s);
  assert.equal(run(...SAID).status, 0);
  const file = path.join(root, 'docs/records/releases/v1.0.1/plan.json');
  const plan = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const broken of [{ ...plan, rollback: ' ' }, { ...plan, waves: [{ ...plan.waves[0], gate: {} }] }, { ...plan, goal: 7 }]) {
    fs.writeFileSync(file, JSON.stringify(broken));
    assert.equal(run('--check').status, 1);
  }
  git('tag', 'v1.0.1');
  fs.rmSync(path.join(root, 'docs'), { recursive: true });
  const old = run('--check');
  assert.equal(old.status, 0);
  assert.match(old.stdout, /published/);
  git('tag', '-d', 'v1.0.0', 'v1.0.1');
  assert.equal(run('--check').status, 2);
});

test('the gate runs on each pull request', () => {
  assert.match(fs.readFileSync(path.join(ROOT, '.github/workflows/validate.yml'), 'utf8'), /run: node scripts\/release-records\.mjs --check/);
});
