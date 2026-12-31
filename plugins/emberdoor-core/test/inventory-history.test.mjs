/** `emberdoor inventory history`: what the git history shows, with no message, name or diff (M138, REQ-ADOPT-018 to -020). */
import { test, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { cleanup, tmpDir, materialise } from './scan-helpers.mjs';
import { project, run, git, ENV } from './inventory-helpers.mjs';

after(cleanup);
const DAY = 86_400;
const START = 1_700_000_000;

/** One commit on a given day; `files` are written first, a null removes the file. */
function commit(root, day, message, files) {
  for (const [rel, text] of Object.entries(files)) {
    const full = path.join(root, rel);
    if (text === null) fs.rmSync(full);
    else { fs.mkdirSync(path.dirname(full), { recursive: true }); fs.writeFileSync(full, text); }
  }
  git(root, 'add', '-A');
  const date = `${START + day * DAY} +0000`;
  execFileSync('git', ['-C', root, 'commit', '-qm', message], { env: { ...ENV, GIT_AUTHOR_DATE: date, GIT_COMMITTER_DATE: date }, stdio: 'ignore' });
  return git(root, 'rev-parse', '--short=12', 'HEAD').trim();
}
const history = (root) => { const r = run(root, 'history', '--json'); return { ...r, data: r.code === 0 ? JSON.parse(r.out) : null }; };
const empty = () => project({}, { commit: false, add: false });

function planted() {
  const root = empty();
  const hashes = {};
  hashes.first = commit(root, 0, 'feat: start', { 'src/a.js': '1\n', 'src/b.js': '1\n', 'docs/guide.md': '# Guide\n\nSee `src/a.js`.\n' });
  git(root, 'tag', 'v1');
  commit(root, 10, 'fix(core): again', { 'src/a.js': '2\n', 'src/b.js': '2\n' });
  git(root, 'tag', 'v2');
  hashes.last = commit(root, 30, 'no convention here', { 'src/a.js': '3\n', 'src/b.js': '3\n', 'src/c.js': '1\n' });
  git(root, 'tag', 'v3');
  return { root, hashes };
}

describe('REQ-ADOPT-018: what was planted is what is read', () => {
  test('most changed, changed together, convention, release interval, each with the commits read', () => {
    const { root } = planted();
    const { code, data, err } = history(root);
    assert.equal(code, 0, err);
    assert.equal(data.commitsRead, 3);
    assert.deepEqual(data.mostChanged.slice(0, 2), [{ path: 'src/a.js', commits: 3 }, { path: 'src/b.js', commits: 3 }]);
    assert.deepEqual(data.changedTogether[0], { paths: ['src/a.js', 'src/b.js'], commits: 3 });
    assert.deepEqual(data.convention, { name: 'conventional commits', following: 2, of: 3 });
    assert.deepEqual(data.releases, { tags: 3, medianDaysBetween: 15 });
    const shown = run(root, 'history');
    assert.match(shown.out, /3 commits read/);
    assert.doesNotMatch(shown.out + JSON.stringify(data), /example\.invalid|no convention here|\ba@/);
  });

  test('a hidden character in a file name is written out in the JSON', () => {
    const root = empty();
    commit(root, 0, 'feat: start', { 'src/x\u3164y.js': '1\n' });
    commit(root, 1, 'fix: again', { 'src/x\u3164y.js': '2\n' });
    const { out, data } = history(root);
    assert.equal(data.mostChanged[0].path, 'src/x\u3164y.js');
    assert.match(out, /x\\u3164y/);
  });

  test('a shallow clone and a folder with no git read not measured, with the reason', () => {
    const { root } = planted();
    const clone = path.join(tmpDir('inventory-shallow-'), 'c');
    execFileSync('git', ['clone', '-q', '--depth', '1', `file://${root}`, clone], { env: ENV, stdio: 'ignore' });
    for (const [dir, why] of [[clone, /shallow/], [materialise(tmpDir('inventory-nogit-'), { 'a.md': 'a\n' }), /no git/]]) {
      const r = run(dir, 'history');
      assert.equal(r.code, 2, r.all);
      assert.match(r.all, why);
      assert.match(r.all, /not measured/);
    }
  });
});

describe('REQ-ADOPT-019: no secret leaves the history', () => {
  test('a message, a branch, a tag message and a removed line give nothing away', () => {
    const fake = () => `ghp_${crypto.randomBytes(27).toString('base64url').replace(/[-_]/g, 'a').slice(0, 36)}`;
    const secrets = [fake(), fake(), fake(), fake()];
    const root = empty();
    commit(root, 0, `feat: ${secrets[0]}`, { 'a.md': `# A\n\nkey ${secrets[3]}\n`, 'src/x.js': '1\n' });
    commit(root, 1, 'docs: remove', { 'a.md': '# A\n\nSee `src/x.js`.\n' });
    git(root, 'checkout', '-q', '-b', secrets[1]);
    git(root, 'tag', '-a', 'v1', '-m', secrets[2]);
    commit(root, 2, `fix: ${secrets[0]}`, { 'src/x.js': '2\n' });
    assert.equal(run(root, 'build').code, 0);
    const results = [run(root, 'history'), run(root, 'history', '--json')];
    assert.equal(results[0].code, 0, results[0].all);
    const said = results.map((r) => r.all).join('\n');
    const state = path.join(root, '.emberdoor');
    const written = fs.readdirSync(state, { recursive: true }).map((f) => path.join(state, f)).filter((f) => fs.statSync(f).isFile()).map((f) => fs.readFileSync(f, 'utf8')).join('\n');
    for (const secret of secrets) assert.ok(!said.includes(secret) && !written.includes(secret));
    assert.doesNotMatch(said, /^[+-](\S)/m);
  });
});

describe('REQ-ADOPT-020: documents older than what they describe', () => {
  test('both commits are named, and a conversion does not count as a review', () => {
    const { root, hashes } = planted();
    assert.deepEqual(history(root).data.stale, [{ document: 'docs/guide.md', documentCommit: hashes.first, path: 'src/a.js', pathCommit: hashes.last }]);
    commit(root, 40, 'docs: restyle', { 'docs/guide.md': 'Guide\n=====\n\nSee `src/a.js`.\n' });
    assert.equal(history(root).data.stale[0].documentCommit, hashes.first, 'the same words in another style');
    commit(root, 41, 'docs: convert', { 'docs/guide.md': null, 'docs/guide.rst': 'Guide\n=====\n\nSee ``src/a.js``.\n' });
    assert.equal(history(root).data.stale[0].documentCommit, hashes.first, 'the same words in another format');
    commit(root, 50, 'docs: read again', { 'docs/guide.rst': 'Guide\n=====\n\nSee ``src/a.js``, checked.\n' });
    assert.deepEqual(history(root).data.stale, []);
  });
});
