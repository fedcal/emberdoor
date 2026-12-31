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

const STANDING = ['--standing', '2026-11-17', '--given-by', 'maintainer', '--cannot-undo', 'nothing'];

/** A repository with v1.0.0 published and 1.0.1 prepared: support changed an agent, legal only its version. */
function project(tagged = '2026-12-01T00:30:00+02:00') {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'release-records-'));
  // By default v1.0.0 is of 1 December 2026 where whoever made it was, and of 30 November in UTC.
  const env = { ...process.env, GIT_COMMITTER_DATE: tagged };
  const git = (...args) => { const r = spawnSync('git', ['-c', 'user.name=E', '-c', 'user.email=e@example.com', '-c', 'commit.gpgsign=false', '-c', 'tag.gpgsign=false', ...args], { cwd: root, encoding: 'utf8', env }); assert.equal(r.status, 0, r.stderr); };
  const write = (files) => { for (const [f, text] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(root, f)), { recursive: true }); fs.writeFileSync(path.join(root, f), text); } git('add', '-A'); git('commit', '-qm', 'x'); };
  const at = (v) => ({ '.claude-plugin/marketplace.json': `{"metadata":{"version":"${v}"}}`, 'CHANGELOG.md': `## [${v}]\n`, ...Object.fromEntries(['support', 'legal', 'odd'].map((p) => [`plugins/emberdoor-${p}/.claude-plugin/plugin.json`, `{"version":"${v}"}`])) });
  git('init', '-q', '-b', 'main');
  write({ ...at('1.0.0'), 'plugins/emberdoor-support/agents/a.md': 'one\n' });
  git('tag', 'v1.0.0');
  write({ ...at('1.0.1'), 'plugins/emberdoor-support/agents/a.md': 'two\n', 'plugins/emberdoor-odd/lib/x.mjs': '1\n' });
  const runIn = (env, ...args) => spawnSync(process.execPath, [SCRIPT, '--root', root, ...args], { encoding: 'utf8', timeout: 60_000, env: { ...process.env, ...env } });
  return { root, git, write, runIn, run: (...args) => runIn({}, ...args) };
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
  assert.equal(plan.waves[0].gate.authorisation, 'this release was approved by the maintainer on 2026-12-30');
  assert.doesNotMatch(plan.rollback, /fault/);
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

test('a standing instruction is written as one, never as a yes to this release', () => {
  const { root, run } = project();
  assert.equal(run(...STANDING).status, 0);
  const { gate } = read(root, 'plan.json').waves[0];
  assert.equal(gate.authorisation, 'authorised in advance by the maintainer, standing instruction of 2026-11-17', 'given before the last release, as such an instruction is');
  assert.doesNotMatch(JSON.stringify(gate), /approved/i);
  assert.equal(run('--check').status, 0);
  const without = run('--standing', '2026-11-17', '--cannot-undo', 'nothing');
  assert.equal(without.status, 2);
  assert.match(without.stderr, /--given-by/);
  for (const args of [['--standing', '2026-11-17', ...SAID], [...STANDING, '--approved-by', 'maintainer'], ['--given-by', 'maintainer', ...SAID], ['--standing', '2999-01-01', ...STANDING.slice(2)], ['--standing', 'yes', ...STANDING.slice(2)], ['--standing', '2026-11-17', '--given-by', 'ada@example.com', '--cannot-undo', 'nothing']]) assert.equal(run(...args).status, 2, args.join(' '));
});

const yesOn = (day, ...more) => ['--approved-by', 'maintainer', '--approved-on', day, '--cannot-undo', 'nothing', ...more];

test('a yes from before the last release needs to have named this version, and is written as such', () => {
  const { root, run } = project();
  const early = run(...yesOn('2026-11-29'));
  assert.equal(early.status, 2);
  assert.match(early.stderr, /2026-11-29.*1\.0\.0.*2026-11-30.*--named 1\.0\.1.*ask/s);
  assert.doesNotMatch(early.stderr, /standing/, 'a yes is no standing instruction');
  assert.equal(run(...yesOn('2026-11-29', '--named', '1.0.0')).status, 2, 'it named another version');
  assert.ok(!fs.existsSync(path.join(root, 'docs')));
  assert.equal(run(...yesOn('2026-11-29', '--named', '1.0.1')).status, 0);
  assert.equal(read(root, 'plan.json').waves[0].gate.authorisation, 'this release was approved by the maintainer on 2026-11-29, by its number 1.0.1, before 1.0.0 was published');
  assert.equal(run('--check').status, 0);
  assert.equal(run('--standing', '2026-11-17', '--given-by', 'maintainer', '--named', '1.0.1', '--cannot-undo', 'nothing').status, 2, 'a standing instruction names no version');
  assert.equal(run(...yesOn('2026-12-30', '--named', '1.0.1')).status, 0);
  assert.equal(read(root, 'plan.json').waves[0].gate.authorisation, 'this release was approved by the maintainer on 2026-12-30');
});

test('the day of a tag is the earlier one of UTC and of the place where it was made', () => {
  for (const tagged of ['2026-12-01T00:30:00+02:00', '2026-11-30T20:00:00-05:00', '2026-11-30T12:00:00Z']) {
    const { run } = project(tagged);
    assert.equal(run(...yesOn('2026-11-30')).status, 0, tagged);
    assert.equal(run('--check').status, 0, tagged);
    assert.equal(run(...yesOn('2026-11-29')).status, 2, tagged);
  }
});

test('a role may have a full stop and brackets, and says nothing more than a role', () => {
  const { root, run } = project();
  for (const role of ['maintainer (interim)', 'resp. tecnico', 'Head of R&D', 'release approver']) {
    for (const args of [['--approved-by', role, '--approved-on', '2026-12-30'], ['--standing', '2026-11-17', '--given-by', role]]) {
      const r = run(...args, '--cannot-undo', 'nothing');
      assert.equal(r.status, 0, role + r.stderr);
      assert.ok(read(root, 'plan.json').waves[0].gate.authorisation.includes(`by the ${role}`));
      assert.equal(run('--check').status, 0, role);
    }
  }
  for (const role of ['maintainer (approved this release)', 'maintainer (said yes)', 'maintainer on 2026-12-30', 'maintainer, approved', '(maintainer)']) {
    assert.equal(run('--standing', '2026-11-17', '--given-by', role, '--cannot-undo', 'nothing').status, 2, role);
    assert.equal(run('--approved-by', role, '--approved-on', '2026-12-30', '--cannot-undo', 'nothing').status, 2, role);
  }
});

test('--check refuses who let it out when a hand changed the words', () => {
  const { root, run } = project();
  assert.equal(run(...SAID).status, 0);
  const file = path.join(root, 'docs/records/releases/v1.0.1/plan.json');
  const plan = JSON.parse(fs.readFileSync(file, 'utf8'));
  const says = (authorisation) => { fs.writeFileSync(file, JSON.stringify({ ...plan, waves: [{ ...plan.waves[0], gate: { ...plan.waves[0].gate, authorisation } }] })); return run('--check'); };
  for (const text of ['nobody was asked, 2026-12-30', 'this release was not approved by the maintainer on 2026-12-30', 'this release was approved by the maintainer, who was asleep, on 2026-12-30', 'this release was approved by the  on 2026-12-30', 'this release was approved by the maintainer on 2026-02-30', 'this release was approved by the maintainer on 2999-01-01',
    'this release was approved by the maintainer on 2026-11-29', 'this release was approved by the maintainer on 2026-11-29, by its number 1.0.2, before 1.0.0 was published', 'this release was approved by the maintainer on 2026-11-29, by its number 1.0.1, before 0.9.0 was published', 'this release was approved by the maintainer on 2026-12-30, by its number 1.0.1, before 1.0.0 was published', 'authorised in advance by the maintainer (approved this release), standing instruction of 2026-11-17', 'this release was approved by the ada@example.com on 2026-12-30', 'authorised in advance, standing instruction of 2026-11-17', 'x\nthis release was approved by the maintainer on 2026-12-30', 7, ['this release was approved by the maintainer on 2026-12-30']]) {
    const r = says(text);
    assert.equal(r.status, 1, String(text));
    assert.match(r.stderr, /who let the release out/);
  }
  assert.equal(says('this release was approved by the release manager on 2026-12-30').status, 0);
  assert.equal(says('authorised in advance by the maintainer, standing instruction of 2026-11-17').status, 0);
  assert.equal(says('this release was approved by the maintainer\r\n  on 2026-12-30\n').status, 0, 'a line break says nothing else');
  for (const name of ['plan.json', 'change-impact.json']) { const at = path.join(path.dirname(file), name); fs.writeFileSync(at, `\ufeff${fs.readFileSync(at, 'utf8')}`); }
  assert.equal(run('--check').status, 0, 'an editor put a byte order mark');
});

test('today is the day where the person is, before and after midnight in UTC', () => {
  const { runIn } = project();
  // Of these two places at least one is on another day than UTC, at any hour.
  for (const TZ of ['Pacific/Kiritimati', 'Etc/GMT+12']) {
    const day = (ahead) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(new Date(Date.now() + ahead * 86_400_000));
    assert.equal(runIn({ TZ }, '--approved-by', 'maintainer', '--approved-on', day(0), '--cannot-undo', 'nothing').status, 0, TZ);
    assert.equal(runIn({ TZ }, '--approved-by', 'maintainer', '--approved-on', day(1), '--cannot-undo', 'nothing').status, 2, TZ);
  }
});

test('--check goes red when the plugins change after the records', () => {
  const { root, git, write, run } = project();
  fs.writeFileSync(path.join(root, 'plugins/emberdoor-odd/lib/x.mjs'), '2\n');
  assert.match(run(...SAID).stderr, /not committed/);
  git('checkout', '-q', '--', 'plugins');
  assert.equal(run(...SAID).status, 0);
  git('add', '-A'); git('commit', '-qm', 'records');
  write({ 'docs/other.md': 'x\n' });
  assert.equal(run('--check').status, 0, 'a page is no plugin');
  fs.writeFileSync(path.join(root, 'plugins/emberdoor-odd/lib/new.mjs'), '1\n');
  assert.equal(run('--check').status, 1, 'not committed yet');
  git('add', '-A'); git('commit', '-qm', 'later');
  const late = run('--check');
  assert.equal(late.status, 1);
  assert.match(late.stderr, /plugins changed after/);
  assert.equal(run(...SAID).status, 0);
  assert.equal(run('--check').status, 0);
});

test('a security release says that the earlier version has the fault', () => {
  const { root, write, run } = project();
  write({ 'CHANGELOG.md': '## [Unreleased]\n\n## [1.0.1] — 2026-12-31\n\n### Security\n\n- A fault.\n\n## [1.0.0]\n' });
  const asked = run(...SAID);
  assert.equal(asked.status, 2);
  assert.match(asked.stderr, /--security/);
  assert.equal(run(...SAID, '--security', 'yes').status, 0);
  assert.match(read(root, 'plan.json').rollback, /1\.0\.0 has the security fault that 1\.0\.1 repairs/);
  assert.equal(run(...SAID, '--security', 'no').status, 0);
  assert.doesNotMatch(read(root, 'plan.json').rollback, /fault/);
  assert.equal(run(...SAID, '--security', 'perhaps').status, 2);
  const late = project();
  assert.equal(late.run(...SAID).status, 0);
  late.write({ 'CHANGELOG.md': '## [1.0.1]\n\n### Security\n\n- A fault.\n' });
  assert.equal(late.run('--check').status, 1, 'the changelog names security, and nobody answered');
  write({ 'CHANGELOG.md': '## [1.0.1]\n\n## [1.0.0]\n\n### Security\n\n- An old one.\n' });
  assert.equal(run(...SAID).status, 0, 'the section of another version');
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
