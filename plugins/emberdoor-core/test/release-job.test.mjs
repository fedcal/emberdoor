// M99: the shell steps of the `release` job, run as they are written with a stand-in `gh`. What GitHub
// itself does (the attestation, the draft that `gh release create` makes first) is not run here.
import { describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const REPO = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const TEXT = fs.readFileSync(path.join(REPO, '.github', 'workflows', 'release.yml'), 'utf8').replace(/\r\n/g, '\n');
const JOB = /^  release:\n(?:(?:    .*|\s*)\n)+/m.exec(TEXT)[0];

/** The steps of the job, in order: `{ name, uses, condition, run }`. */
const steps = JOB.split(/^      - /m).slice(1).map((s) => ({
  name: /^(?: {8})?name: (.+)$/m.exec(s)?.[1] ?? '',
  uses: /^(?: {8})?uses: (\S+)/m.exec(s)?.[1] ?? '',
  condition: /^(?: {8})?if: (.+)$/m.exec(s)?.[1] ?? '',
  run: (/^ {8}run: \|\n((?: {10}.*\n|\s*\n)+)/m.exec(s)?.[1] ?? /^ {8}run: (?!\|)(.+)$/m.exec(s)?.[1] ?? '').replace(/^ {10}/gm, ''),
}));
const index = (re) => { const i = steps.findIndex((s) => re.test(s.name) || re.test(s.uses)); assert.ok(i >= 0, String(re)); return i; };

/** A checkout of a tag, with or without the list builder, and a `gh` that writes down what it is asked. */
function world(t, { builder = true, exists = false, timings = 0, published = {}, unreadable = false, draft = false } = {}) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'release-job-')));
  t.after(() => fs.rmSync(dir, { recursive: true, force: true }));
  const [repo, bin, temp] = ['repo', 'bin', 'temp'].map((d) => { fs.mkdirSync(path.join(dir, d)); return path.join(dir, d); });
  const git = (...a) => { const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.invalid', ...a], { cwd: repo, encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  git('init', '-q');
  fs.writeFileSync(path.join(repo, 'CHANGELOG.md'), '## [1.2.3]\n\n- a change\n\n## [1.2.2]\n\n- older\n');
  if (builder) {
    fs.mkdirSync(path.join(repo, 'scripts'));
    fs.writeFileSync(path.join(repo, 'scripts', 'release-files.mjs'), "import fs from 'node:fs';\nfs.writeFileSync(process.argv[process.argv.indexOf('--out') + 1], '{}');\n");
  }
  git('add', '-A');
  git('commit', '-qm', 'x');
  const there = path.join(dir, 'published');
  fs.mkdirSync(there);
  for (const [name, text] of Object.entries(published)) fs.writeFileSync(path.join(there, name), text);
  const log = path.join(dir, 'gh.log');
  fs.writeFileSync(path.join(bin, 'gh'), `#!/bin/sh
echo "$*" >> "${log}"
case "$1 $2" in
  "release view") [ ${exists ? 0 : 1} = 0 ] || exit 1; case "$*" in *"--json assets"*) ls "${there}";; *isDraft*) echo ${draft};; esac;;
  "release download") ${unreadable ? 'exit 1' : 'while [ $# -gt 0 ]; do case "$1" in --pattern) name=$2;; --output) out=$2;; esac; shift; done; cp "' + there + '/$name" "$out"'};;
  "run list") echo 77;;
  "run download") mkdir -p "${temp}/bench/bench-hooks-linux" && echo '{}' > "${temp}/bench/bench-hooks-linux/bench-hooks-linux.json";;
  "api "*) ${timings ? 'echo bench-hooks-linux' : 'true'};;
esac
`, { mode: 0o755 });
  const output = path.join(dir, 'output');
  fs.writeFileSync(output, '');
  const env = { PATH: `${bin}:${path.dirname(process.execPath)}:/usr/bin:/bin`, HOME: dir, TAG: 'v1.2.3', VERSION: '1.2.3', SHA: git('rev-parse', 'HEAD'), GITHUB_REF: 'refs/tags/v1.2.3', GITHUB_REPOSITORY: 'o/r', RUNNER_TEMP: temp, GITHUB_OUTPUT: output, GITHUB_ENV: path.join(dir, 'env'), HAS_LIST: '' };
  const run = (step, over = {}) => { const r = spawnSync('bash', ['-c', step.run], { cwd: repo, env: { ...env, ...over }, encoding: 'utf8' }); return { code: r.status, out: r.stdout + r.stderr }; };
  const write = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };
  return { run, put: (name, text) => write(path.join(repo, name), text), asset: (name, text) => write(path.join(temp, 'assets', name), text), notes: () => fs.readFileSync(path.join(temp, 'notes.md'), 'utf8'), asked: () => (fs.existsSync(log) ? fs.readFileSync(log, 'utf8') : ''), output: () => fs.readFileSync(output, 'utf8'), later: () => Object.fromEntries((fs.existsSync(env.GITHUB_ENV) ? fs.readFileSync(env.GITHUB_ENV, 'utf8') : '').split('\n').filter(Boolean).map((l) => l.split('='))) };
}

const LIST = /^List the hook files/;
const PUBLISH = /^Publish the release/;

describe('the release job', { skip: process.platform === 'win32' && 'the job runs on Linux' }, () => {
  test('everything is prepared before anything is published: only the last working step writes to the release', () => {
    const publish = index(PUBLISH);
    const writes = steps.filter((s) => /gh release (create|upload|edit)/.test(s.run));
    assert.deepEqual(writes.map((s) => s.name), [steps[publish].name]);
    for (const re of [/attest-build-provenance/, LIST, /hook timings/, /notes/i]) assert.ok(index(re) < publish, String(re));
    assert.equal(steps[publish].condition, '', 'a step without a condition does not run after a failed one');
  });

  test('a new tag: the list is made, attested, and published with the release in one command', (t) => {
    const w = world(t, { timings: 1 });
    const list = w.run(steps[index(LIST)]);
    assert.equal(list.code, 0, list.out);
    assert.match(w.output(), /^present=true$/m);
    assert.match(steps[index(/attest-build-provenance/)].condition, /steps\.list\.outputs\.present == 'true'/);
    for (const re of [/notes/i, /hook timings/]) { const r = w.run(steps[index(re)]); assert.equal(r.code, 0, r.out); }
    assert.doesNotMatch(w.asked(), /release (create|upload)/);
    const r = w.run(steps[index(PUBLISH)]);
    assert.equal(r.code, 0, r.out);
    const create = w.asked().split('\n').find((l) => l.startsWith('release create'));
    assert.match(create, /release-files\.json/);
    assert.match(create, /bench-hooks-linux\.json/);
  });

  test('the notes quote the first start of each hook, or say that it was not measured', (t) => {
    const quote = steps[index(/first start/)];
    assert.ok(index(/^Take the hook timings/) < index(/first start/));
    const file = (node, cold, over = {}) => JSON.stringify({ format: 'emberdoor-bench-hooks', version: 1, n: 10, node: `v${node}.1.0`, platform: 'win32', hooks: { 'guard-bash': { p50: 20, p95: 22, max: 23, n: 10, ...(cold ? { cold } : {}) } }, ...over });
    const both = { 24: file(24, 41.5), 26: file(26, 43) };
    for (const [files, expected, whole] of [
      [both, /\| `guard-bash` \| 41\.5 \/ 20 \| 43 \/ 20 \|/, true],
      // A leg with no figure is named, and the figures of the other stay.
      [{ 24: both[24] }, /\| `guard-bash` \| 41\.5 \/ 20 \|\n\nNo figure from the Windows leg of Node 26\./, false],
      [{ ...both, 26: '{ cut' }, /41\.5 \/ 20 \|\n\nNo figure from the Windows leg of Node 26\./, false],
      [{ ...both, 26: file(26, null) }, /No figure from the Windows leg of Node 26\./, false],
      [{ ...both, 26: file(24, 43) }, /No figure from the Windows leg of Node 26\./, false],
      [{ ...both, 26: file(26, 43, { platform: 'linux' }) }, /No figure from the Windows leg of Node 26\./, false],
      [{ 24: file(24, null) }, /not measured for this release/, false],
      [{}, /not measured for this release/, false],
    ]) {
      const w = world(t);
      for (const name of ['cold-notes.mjs', 'lib/node-lts.mjs']) w.put(`scripts/${name}`, fs.readFileSync(path.join(REPO, 'scripts', name), 'utf8'));
      const lines = JSON.parse(fs.readFileSync(path.join(REPO, 'scripts', 'data', 'node-lts.json'), 'utf8'));
      w.put('scripts/data/node-lts.json', JSON.stringify({ ...lines, lines: lines.lines.filter((l) => ['24', '26'].includes(l.node)) }));
      for (const [node, text] of Object.entries(files)) w.asset(`bench-hooks-cold-windows-latest-node${node}.json`, text);
      assert.equal(w.run(steps[index(/^Take the notes/)]).code, 0);
      const r = w.run(quote);
      assert.equal(r.code, 0, r.out);
      assert.match(w.notes(), /^- a change$/m, 'the notes of the version stay');
      assert.match(w.notes(), expected);
      assert.equal(/::warning::/.test(r.out), !whole, r.out);
    }
  });

  test('an older tag without the script keeps its notes as they are', (t) => {
    const w = world(t);
    assert.equal(w.run(steps[index(/^Take the notes/)]).code, 0);
    assert.equal(w.run(steps[index(/first start/)]).code, 0);
    assert.doesNotMatch(w.notes(), /first start/i);
  });

  test('an older tag without the builder: a warning, no list, and the release goes on', (t) => {
    const w = world(t, { builder: false, exists: true, timings: 1 });
    // Started by hand from main, as an old tag has to be.
    const list = w.run(steps[index(LIST)], { GITHUB_REF: 'refs/heads/main' });
    assert.equal(list.code, 0, list.out);
    assert.match(list.out, /::warning::/);
    assert.match(w.output(), /^present=false$/m);
    w.run(steps[index(/hook timings/)]);
    const r = w.run(steps[index(PUBLISH)]);
    assert.equal(r.code, 0, r.out);
    assert.match(w.asked(), /release upload v1\.2\.3 .*bench-hooks-linux\.json/);
    assert.doesNotMatch(w.asked(), /release create|release-files/);
  });

  test('a re-run never deletes or replaces a file that is public: the same is left, a missing one is added', (t) => {
    const w = world(t, { exists: true, timings: 1, published: { 'release-files.json': '{}' } });
    for (const re of [LIST, /hook timings/]) assert.equal(w.run(steps[index(re)]).code, 0);
    const r = w.run(steps[index(PUBLISH)]);
    assert.equal(r.code, 0, r.out);
    const uploads = w.asked().split('\n').filter((l) => l.startsWith('release upload'));
    assert.equal(uploads.length, 1);
    assert.match(uploads[0], /bench-hooks-linux\.json/);
    assert.doesNotMatch(TEXT, /--clobber|delete-asset/);
  });

  test('a public list that differs stays, and the run fails and says so; other timings stay with a warning', (t) => {
    const w = world(t, { exists: true, timings: 1, published: { 'release-files.json': '{"other":1}', 'bench-hooks-linux.json': '{"other":1}' } });
    for (const re of [LIST, /hook timings/]) assert.equal(w.run(steps[index(re)]).code, 0);
    const r = w.run(steps[index(PUBLISH)]);
    assert.equal(r.code, 1);
    assert.match(r.out, /::error::.*release-files\.json/);
    assert.match(r.out, /::warning::.*bench-hooks-linux\.json/);
    assert.doesNotMatch(w.asked(), /release upload/);
  });

  test('a draft with a list that differs is not made public, and the last step promises nothing of a re-run', (t) => {
    const w = world(t, { exists: true, draft: true, published: { 'release-files.json': '{"other":1}' } });
    w.run(steps[index(LIST)]);
    assert.equal(w.run(steps[index(PUBLISH)]).code, 1);
    assert.doesNotMatch(w.asked(), /release edit/);
    const last = w.run(steps.at(-1), w.later());
    assert.match(last.out, /a re-run does not change that/);
    assert.doesNotMatch(last.out, /completes the release|re-run the failed jobs/i);
  });

  test('a draft whose files are right is made public', (t) => {
    const w = world(t, { exists: true, draft: true, published: { 'release-files.json': '{}' } });
    w.run(steps[index(LIST)]);
    assert.equal(w.run(steps[index(PUBLISH)]).code, 0);
    assert.match(w.asked(), /release edit v1\.2\.3 --draft=false/);
  });

  test('a public file that cannot be read back is not taken for the same one', (t) => {
    const w = world(t, { exists: true, published: { 'release-files.json': '{}' }, unreadable: true });
    assert.equal(w.run(steps[index(LIST)]).code, 0);
    assert.notEqual(w.run(steps[index(PUBLISH)]).code, 0);
    assert.doesNotMatch(w.asked(), /release upload/);
  });

  test('nothing to attach to a release that exists is not an error', (t) => {
    const w = world(t, { builder: false, exists: true });
    w.run(steps[index(LIST)]);
    assert.equal(w.run(steps[index(/hook timings/)]).code, 0);
    const r = w.run(steps[index(PUBLISH)]);
    assert.equal(r.code, 0, r.out);
    assert.doesNotMatch(w.asked(), /release (create|upload)/);
  });

  test('a list made from another ref than the tag would not pass the check: refused, with the command that works', (t) => {
    const r = world(t).run(steps[index(LIST)], { GITHUB_REF: 'refs/heads/main' });
    assert.equal(r.code, 1);
    assert.match(r.out, /gh workflow run release\.yml --ref v1\.2\.3 -f version=v1\.2\.3/);
  });

  test('a failure before the end says what is missing and how to complete it', (t) => {
    const last = steps.at(-1);
    assert.equal(last.condition, 'failure()');
    for (const exists of [false, true]) {
      const r = world(t, { exists }).run(last);
      assert.equal(r.code, 0, r.out);
      assert.match(r.out, exists ? /release v1\.2\.3 exists/ : /release v1\.2\.3 was not published/);
      assert.match(r.out, /re-run the failed jobs/i);
    }
  });
});
