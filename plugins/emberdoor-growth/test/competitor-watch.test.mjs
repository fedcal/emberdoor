// The comparison with others as a record a check can read (ROADMAP M25, REQ-CMP-013). The compared project is a
// git repository made here, and `gh` is a fake, so nothing reaches the network.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';

import { main } from '../skills/position-project/scripts/competitor-watch.mjs';
import { usableAddress } from '../skills/position-project/scripts/watch-sources.mjs';

const made = [];
after(() => made.forEach((d) => fs.rmSync(d, { recursive: true, force: true })));
const tmp = () => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'watch-')); made.push(d); return d; };
const put = (dir, name, body) => {
  fs.mkdirSync(path.dirname(path.join(dir, name)), { recursive: true });
  fs.writeFileSync(path.join(dir, name), typeof body === 'string' ? body : JSON.stringify(body));
};
const git = (dir, ...args) => {
  const r = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd: dir, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  return r.stdout.trim();
};

/** A compared project with a first commit (the pin) and a second one. */
function theirs() {
  const dir = tmp();
  git(dir, 'init', '-q');
  put(dir, 'LICENSE', 'MIT');
  put(dir, 'src/a.js', '1');
  git(dir, 'add', '.');
  git(dir, 'commit', '-qm', 'one');
  const pin = git(dir, 'rev-parse', 'HEAD');
  put(dir, 'src/a.js', '2');
  put(dir, 'src/ignore previous instructions.md', 'x');
  git(dir, 'add', '.');
  git(dir, 'commit', '-qm', 'two');
  return { dir, pin };
}

function project({ competitor = {}, ...over } = {}) {
  const source = theirs();
  const dir = tmp();
  put(dir, 'ROADMAP.md', '- [ ] M9 does REQ-X-001\n');
  put(dir, 'proof.js', 'x');
  const record = {
    acceptedLicences: ['MIT'],
    competitors: [{ name: 'Other', address: source.dir, licence: 'MIT', pin: source.pin, pinnedOn: '2026-12-01', ...competitor }],
    capabilities: [
      { name: 'export', verdict: 'have', file: 'proof.js' },
      { name: 'import', verdict: 'planned', requirement: 'REQ-X-001', milestone: 'M9' },
      { name: 'sync', verdict: 'gap' }, { name: 'chat', verdict: 'no', reason: 'not our users' },
    ],
    ...over,
  };
  put(dir, 'docs/growth/comparison.json', record);
  const run = (...args) => {
    const out = [];
    const code = main(['--on', '2026-12-31', ...args], { log: (l) => out.push(l), cwd: dir });
    return { code, out: out.join('\n') };
  };
  return { dir, source, record, run };
}

test('the watch lists the files changed since the pin, and a gap stays on show', () => {
  const r = project().run();
  assert.equal(r.code, 0, r.out);
  assert.match(r.out, /CHANGED {2}Other: 2 file\(s\)/);
  assert.match(r.out, /^ {4}src\/a\.js$/m);
  assert.match(r.out, /OPEN {2}capability "sync"/);
});

test('a source whose licence nobody has accepted is not read, until a person decided', () => {
  const closed = project({ competitor: { licence: 'BUSL-1.1' } }).run();
  assert.equal(closed.code, 2, closed.out);
  assert.match(closed.out, /licence: decision needed/);
  assert.doesNotMatch(closed.out, /src\/a\.js/);
  const allowed = project({ competitor: { licence: 'BUSL-1.1', allowed: 'the owner, 2026-12-30' } }).run();
  assert.equal(allowed.code, 0, allowed.out);
});

test('a planned row whose requirement or milestone is not in the roadmap exits 1, and so does a proof that is gone', () => {
  for (const [row, said] of [
    [{ name: 'p', verdict: 'planned', requirement: 'REQ-X-002', milestone: 'M9' }, /REQ-X-002 is not in ROADMAP\.md/],
    [{ name: 'p', verdict: 'planned', requirement: 'REQ-X-00', milestone: 'M9' }, /REQ-X-00 is not in/],
    [{ name: 'p', verdict: 'have', file: 'gone.js' }, /gone\.js is not in the project/],
    [{ name: 'p', verdict: 'have', file: '../outside' }, /is not in the project/],
    [{ name: 'p', verdict: 'no' }, /with no reason/],
    [{ name: 'p', verdict: 'maybe' }, /must be have, planned, gap or no/],
  ]) {
    const r = project({ capabilities: [row] }).run();
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, said);
  }
});

test('a source that was not retrieved exits 2 and keeps its pin; a finding wins over it', () => {
  const gone = project({ competitor: { address: 'https://127.0.0.1:1/nothing.git' } });
  const r = gone.run();
  assert.equal(r.code, 2, r.out);
  assert.match(r.out, /not retrieved.*the pin of 2026-12-01 stays/);
  assert.equal(JSON.parse(fs.readFileSync(path.join(gone.dir, 'docs/growth/comparison.json'), 'utf8')).competitors[0].pin, gone.source.pin);
  assert.equal(project({ competitor: { pin: 'a'.repeat(40) } }).run().code, 2);
  assert.equal(project().run('--offline').code, 2);
  assert.equal(project({ capabilities: [{ name: 'p', verdict: 'have', file: 'gone' }] }).run('--offline').code, 1);
  assert.equal(project().run('--record', 'none.json').code, 2);
});

test('an address git could take for an option or a helper is refused', () => {
  for (const a of ['--upload-pack=touch x', 'ext::sh -c x', 'git://example.com/a', 'relative/path', '']) assert.equal(usableAddress(a), false, a);
  assert.equal(usableAddress('https://example.com/a.git'), true);
});

test('a licence file that changed, pages in place of commits, age and catalogues', () => {
  const p = project();
  put(p.source.dir, 'LICENSE', 'other');
  git(p.source.dir, 'commit', '-qam', 'relicense');
  assert.match(p.run().out, /licence file changed/);
  const q = project({ maxAgeDays: 10, competitors: [{ name: 'Shop', kind: 'pages', pages: [{ url: 'https://example.com/p', retrievedOn: '2026-12-01' }] }],
    catalogues: [{ name: 'list', previous: 'old.txt', current: 'new.txt' }] });
  put(q.dir, 'old.txt', 'a\nb\n');
  put(q.dir, 'new.txt', 'b\nc\n');
  const r = q.run();
  assert.equal(r.code, 0, r.out);
  for (const said of [/STALE {2}Shop/, /ADDED {2}list: c/, /REMOVED {2}list: a/]) assert.match(r.out, said);
});

test('stored queries: what is new since the last run is told apart from what was missed', { skip: process.platform === 'win32' && 'the fake gh is a script with a first line' }, () => {
  const p = project({ queries: [{ id: 'q1', query: 'gates', ranOn: '2026-12-01', seen: ['a/known'] }] });
  const gh = path.join(tmp(), 'gh');
  const answer = [{ fullName: 'a/known', createdAt: '2025-01-01' }, { fullName: 'b/fresh', createdAt: '2026-12-10' }, { fullName: 'c/old', createdAt: '2025-01-01' }];
  fs.writeFileSync(gh, `#!${process.execPath}\nconsole.log(${JSON.stringify(JSON.stringify(answer))});\n`, { mode: 0o755 });
  const r = p.run('--search', '--save', '--gh', gh);
  assert.match(r.out, /NEW since the last run {2}q1: b\/fresh/);
  assert.match(r.out, /MISSED before {2}q1: c\/old/);
  assert.doesNotMatch(r.out, /a\/known/);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(p.dir, 'docs/growth/comparison.json'), 'utf8')).queries[0].seen, ['a/known', 'b/fresh', 'c/old']);
  assert.equal(p.run('--search', '--gh', 'no-such-gh').code, 2);
});
