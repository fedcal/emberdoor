/**
 * When the inventory may call itself complete or fresh (REQ-ADOPT-001, -006): everything that could
 * not be opened, was too large, had a name that cannot be used or was cut by a limit makes the
 * result "not complete" and the exit code 2, and the lists it touches say so.
 */
import { test, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { cleanup, fewNeighbours, tmpDir } from './scan-helpers.mjs';
import { project, run, stored, entry, git, ENV } from './inventory-helpers.mjs';
import { dockerfile, dotenv, yamlBlocks } from '../lib/inventory/env-declare.mjs';
import { envReads } from '../lib/inventory/env-read.mjs';
import { loadRules } from '../lib/inventory/build.mjs';
import { readManifest } from '../lib/inventory/modules.mjs';
import { walk } from '../lib/scan/safe-fs.mjs';

after(cleanup);
const POSIX = process.platform !== 'win32';
const CLOSED = { skip: (!POSIX || process.getuid?.() === 0) && 'needs a user that a mode can stop' };

/** Exit 2 from every command, the reason by name, and no word of a complete or fresh inventory. */
function notComplete(root, named, ...args) {
  const built = run(root, 'build', ...args);
  assert.equal(built.code, 2, built.all);
  assert.match(built.err, named);
  assert.match(built.out, /not complete/i);
  const inv = stored(root);
  assert.equal(inv.complete, false);
  assert.ok(inv.environment.mayBeIncomplete.length > 0, 'the lists of variables carry the caveat');
  assert.ok(inv.reading.mayBeIncomplete.length > 0, 'the reading list carries the caveat');
  const status = run(root, 'status');
  assert.equal(status.code, 2);
  assert.doesNotMatch(status.out, /fresh/);
  for (const view of ['env', 'reading', 'modules', 'files', 'ignored']) {
    const shown = run(root, 'show', view);
    assert.equal(shown.code, 2, view);
    assert.match(shown.out, /not complete/i, view);
  }
  assert.equal(run(root, 'show', 'env', '--json').code, 2);
  return inv;
}

describe('REQ-ADOPT-001: complete is said only when everything was read', () => {
  for (const ignored of [false, true]) {
    test(`a folder git cannot open${ignored ? ', which its rules ignore' : ''}`, CLOSED, () => {
      const root = project({ 'a.js': '1\n', ...(ignored ? { '.gitignore': 'closed/\n' } : {}), 'closed/b.js': '1\n', 'closed/.env': 'X=1\n' }, { add: false });
      fs.chmodSync(path.join(root, 'closed'), 0o000);
      try { notComplete(root, /could-not-measure: closed\//); } finally { fs.chmodSync(path.join(root, 'closed'), 0o755); }
    });
  }

  test('any other warning of git', () => {
    const root = project({ 'a.js': '1\n' });
    git(root, 'config', 'core.excludesFile', path.join(root, 'closed-rules'));
    fs.writeFileSync(path.join(root, 'closed-rules'), 'x\n');
    if (!POSIX || process.getuid?.() === 0) return;
    fs.chmodSync(path.join(root, 'closed-rules'), 0o000);
    assert.equal(run(root, 'build').code, 2);
    assert.equal(run(root, 'status').code, 2);
  });

  test('a text over the limit, of code and of variables', () => {
    const long = 'x'.repeat(4_000_001);
    const code = notComplete(project({ 'big.js': `process.env.ONLY_HERE;\n//${long}\n`, '.env': 'ONLY_HERE=\n' }), /could-not-measure: big\.js is larger than the limit/);
    assert.equal(entry(code, 'big.js').reason, 'too-large');
    notComplete(project({ '.env': `REAL=1\n#${long}\n`, 'a.js': 'process.env.REAL;\n' }), /could-not-measure: \.env /);
  });

  test('a text under it is read', () => {
    const root = project({ 'big.js': `process.env.ONLY_HERE;\n//${'x'.repeat(3_900_000)}\n` });
    assert.equal(run(root, 'build').code, 0);
    assert.equal(entry(stored(root), 'big.js').state, 'scanned');
    assert.equal(run(root, 'status').code, 0);
  });

  /** The first bytes of each kind, then zeros up to a size over the limit. */
  const large = (hex, size = 4_200_000) => { const b = Buffer.alloc(size); Buffer.from(hex, 'hex').copy(b); return b; };
  const withFiles = (binary, text = {}) => {
    const root = project({ 'a.js': '1;\n', ...text });
    for (const [rel, bytes] of Object.entries(binary)) fs.writeFileSync(path.join(root, rel), bytes);
    git(root, 'add', '-A');
    git(root, 'commit', '-qm', 'two');
    return root;
  };

  test('pictures, sound, video, fonts and archives of any size are named, and all is still complete', () => {
    const tar = Buffer.alloc(4_200_000);
    tar.write('ustar', 257);
    const media = {
      'a.png': large('89504e470d0a1a0a'), 'B.JPG': large('ffd8ffe0'), 'c.gif': large('474946383961'), 'd.webp': large('524946460000000057454250'),
      'e.mp3': large('49443304'), 'f.wav': large('524946460000000057415645'), 'g.mp4': large('000000206674797069736f6d'), 'h.webm': large('1a45dfa3'),
      'i.woff2': large('774f4632'), 'j.ttf': large('0001000000'), 'k.zip': large('504b0304'), 'l.tar': tar, 'm.tgz': large('1f8b08'), 'small.png': large('89504e470d0a1a0a', 100),
    };
    const root = withFiles(media);
    const built = run(root, 'build', '--budget', '1000');
    assert.equal(built.code, 0, built.err);
    assert.match(built.out, /skipped 14: is a picture, sound, video, font or archive/);
    const inv = stored(root);
    for (const rel of Object.keys(media)) assert.deepEqual([entry(inv, rel).state, entry(inv, rel).reason, 'id' in entry(inv, rel)], ['skipped', 'media', false], rel);
    const shown = run(root, 'show', 'files').out;
    for (const rel of Object.keys(media)) assert.ok(shown.includes(rel), rel);
    const s = run(root, 'status');
    assert.equal(s.code, 0, s.all);
    fs.appendFileSync(path.join(root, 'a.png'), 'x');
    assert.equal(run(root, 'status').code, 1);
  });

  // git records other times and no file number on Windows, so a file is never as its record there.
  test('a size that changes is noticed for a file whose record does not match and whose bytes are not compared', () => {
    const root = withFiles({ 'a.png': large('89504e470d0a1a0a') });
    fs.utimesSync(path.join(root, 'a.png'), new Date(2000, 0, 1), new Date(2000, 0, 1));
    assert.equal(run(root, 'build', '--budget', '1000').code, 0);
    assert.equal(run(root, 'status').code, 0);
    fs.appendFileSync(path.join(root, 'a.png'), 'x');
    const after = run(root, 'status');
    assert.equal(after.code, 1, after.all);
    assert.match(after.out, /a\.png/);
  });

  test('the name alone or the first bytes alone are not enough', () => {
    const words = Buffer.from(`process.env.HIDDEN;\n${'x'.repeat(4_100_000)}`);
    notComplete(withFiles({ 'words.png': words }), /could-not-measure: words\.png is larger/);
    notComplete(withFiles({ 'picture.dat': large('89504e470d0a1a0a') }), /could-not-measure: picture\.dat is larger/);
    notComplete(withFiles({ 'one.zip': large('89504e470d0a1a0a') }), /could-not-measure: one\.zip is larger/);
    const small = withFiles({ 'words.png': Buffer.from('words\n'), '.env.png': large('89504e470d0a1a0a', 100) });
    assert.equal(run(small, 'build').code, 0);
    assert.equal(entry(stored(small), 'words.png').state, 'scanned');
    assert.notEqual(entry(stored(small), '.env.png').reason, 'media', 'an environment file stays one');
  });

  test('two names that are not UTF-8 are two entries', () => {
    const root = project({ 'a.js': '1\n' });
    const blob = git(root, 'hash-object', '-w', 'a.js').trim();
    const row = (byte) => Buffer.concat([Buffer.from(`100644 ${blob}\tx`), Buffer.from([byte, 0])]);
    execFileSync('git', ['-C', root, 'update-index', '-z', '--index-info'], { env: ENV, input: Buffer.concat([row(0xff), row(0xfe)]) });
    const inv = notComplete(root, /has a name this program cannot open/);
    assert.equal(inv.entries.filter((e) => e.reason === 'unusable-name').length, 2);
    assert.equal(new Set(inv.entries.map((e) => e.path)).size, inv.entries.length);
  });

  test('more names in one file than the limit', () => {
    const many = (line) => Array.from({ length: 5200 }, (_, i) => line(i)).join('\n');
    notComplete(project({ 'a.js': many((i) => `process.env.N${i};`) }), /could-not-measure: a\.js .*limit/);
    notComplete(project({ 'a.sh': many((i) => `echo $N${i}`) }), /could-not-measure: a\.sh .*limit/);
    notComplete(project({ 'package.json': { exports: Object.fromEntries(Array.from({ length: 300 }, (_, i) => [`./e${i}`, `./f${i}.js`])) } }), /could-not-measure: package\.json .*limit/);
  });

  test('an environment file that is a link is not read, and the lists say so', { skip: !POSIX && 'links need a privilege on Windows' }, () => {
    const root = project({ 'a.js': 'process.env.A;\n', 'shared/x': '1\n' });
    fs.symlinkSync('shared/x', path.join(root, '.env'));
    assert.equal(run(root, 'build').code, 0);
    assert.match(stored(root).environment.mayBeIncomplete.join(), /1 environment file\(s\) not opened/);
  });

  test('all read: exit 0, and no caveat', () => {
    const root = project({ 'a.js': 'process.env.A;\n', '.env': 'A=1\n' });
    const built = run(root, 'build');
    assert.equal(built.code, 0);
    assert.doesNotMatch(built.all, /not complete/i);
    assert.deepEqual([stored(root).complete, stored(root).environment.mayBeIncomplete, stored(root).reading.mayBeIncomplete], [true, [], []]);
  });
});

describe('REQ-ADOPT-006: fresh is said only of what was compared', () => {
  const T = new Date('2026-01-01T00:00:00Z');
  for (const [name, rel, before, later] of [
    ['an environment file', '.env', 'A=one\n', 'A=two\n'], ['data', 'data.json', '{"a":1}', '{"a":2}'], ['code', 'a.js', 'one();', 'two();'],
  ]) {
    test(`${name} that git tracks, changed at the same length and given its old time back`, () => {
      const root = project({ [rel]: before });
      const file = path.join(root, rel);
      fs.utimesSync(file, T, T);
      assert.equal(run(root, 'build').code, 0);
      const fresh = run(root, 'status');
      assert.deepEqual([fresh.code, /not compared/i.test(fresh.out)], [0, rel === '.env'], fresh.all);
      fs.writeFileSync(file, later);
      fs.utimesSync(file, T, T);
      const s = run(root, 'status');
      assert.equal(s.code, 1);
      assert.ok(s.out.includes(rel));
    });
  }

  test('files with no id of git are named as not compared', () => {
    const root = project({ '.gitignore': '.env\n', '.env': 'A=1\n', 'a.js': '1;\n', 'b.js': '1;\n' });
    fs.writeFileSync(path.join(root, 'new.js'), '1;\n');
    fs.writeFileSync(path.join(root, 'b.js'), '2;\n');
    assert.equal(run(root, 'build').code, 0);
    fs.writeFileSync(path.join(root, '.env'), 'A=1\nB=2\n');
    const s = run(root, 'status');
    assert.equal(s.code, 0);
    assert.match(s.out, /Not compared: 3 files/);
    for (const rel of ['.env', 'new.js', 'b.js']) assert.match(s.out, new RegExp(`^ +${rel.replace('.', '\\.')}`, 'm'));
    git(root, 'add', '-A');
    const added = run(root, 'status');
    assert.equal(added.code, 1);
    assert.match(added.out, /changed +new\.js/);
    assert.equal(run(root, 'build').code, 0);
    assert.match(run(root, 'status').out, /^ +new\.js/m, 'staged and not committed: no id');
  });

  test('more files than are shown: the command that names them all is given, and names them', () => {
    const many = Array.from({ length: 30 }, (_, i) => `n${String(i).padStart(2, '0')}.js`);
    const root = project({ 'a.js': '1;\n' });
    for (const rel of many) fs.writeFileSync(path.join(root, rel), '1;\n');
    assert.equal(run(root, 'build').code, 0);
    const short = run(root, 'status');
    assert.equal(short.code, 0);
    assert.match(short.out, /and 10 more: emberdoor inventory status --all/);
    const all = run(root, 'status', '--all');
    assert.equal(all.code, 0);
    for (const rel of many) assert.ok(all.out.includes(rel), rel);
    assert.doesNotMatch(all.out, /more/);
    assert.equal(run(root, 'status', '--other').code, 2);
  });

  test('with no git freshness is not measured, and paths that came and went are named', () => {
    const root = project({ 'a.js': '1;\n', 'b.js': '1;\n' }, { repository: false });
    const built = run(root, 'build');
    assert.equal(built.code, 0);
    assert.match(built.out, /Not measured: .*fresh/);
    const same = run(root, 'status');
    assert.equal(same.code, 2);
    assert.match(same.err, /freshness is not measured/);
    fs.rmSync(path.join(root, 'b.js'));
    fs.writeFileSync(path.join(root, 'c.js'), '1;\n');
    const s = run(root, 'status');
    assert.equal(s.code, 1, 'what came and went is a finding, also with no git');
    assert.match(s.err, /could-not-measure: freshness is not measured/);
    assert.match(s.out, /added +c\.js/);
    assert.match(s.out, /removed +b\.js/);
  });

  test('a file that changed is a finding also when another could not be read: exit 1, and both are said', () => {
    const root = project({ '.emberdoor/config.json': { inventory: { maxFileBytes: 40 } }, 'a.js': '1;\n', 'big.txt': 'x'.repeat(400) });
    assert.equal(run(root, 'build').code, 2);
    assert.equal(run(root, 'status').code, 2, 'nothing changed, and one file was not read');
    fs.writeFileSync(path.join(root, 'a.js'), '2;\n');
    const s = run(root, 'status');
    assert.equal(s.code, 1, s.all);
    assert.match(s.out, /changed +a\.js/);
    assert.match(s.err, /could-not-measure: big\.txt/);
  });

  for (const [where, options] of [['with git', {}], ['with git, nothing tracked', { add: false }], ['with no git', { repository: false }]]) {
    for (const [what, closed] of [['file', 'a.js'], ['folder', 'd'], ['project folder', '.']]) {
      test(`a ${what} that cannot be read is not a change, then or now, ${where}`, CLOSED, () => {
        const root = project({ 'a.js': '1;\n', 'd/b.js': '1;\n', 'd/e/f.js': '1;\n', 'dx.js': '1;\n' }, { ...options, ...(closed === '.' ? { base: fewNeighbours() } : {}) });
        const unread = (...args) => {
          fs.chmodSync(path.join(root, closed), closed === '.' ? 0o300 : 0o000);
          try { return run(root, ...args); } finally { fs.chmodSync(path.join(root, closed), 0o755); }
        };
        run(root, 'build');
        const now = unread('status');
        assert.deepEqual([now.code, now.out], [2, ''], now.all);
        assert.match(now.err, /could-not-measure/);
        fs.writeFileSync(path.join(root, 'new.js'), '1;\n');
        fs.rmSync(path.join(root, 'dx.js'));
        const both = run(root, 'status');
        assert.equal(both.code, 1, both.all);
        if (closed !== '.') {
          const found = unread('status');
          assert.equal(found.code, 1, found.all);
          assert.deepEqual(found.out.trim().split('\n').map((l) => l.split(/ +/)[1]).sort(), ['dx.js', 'new.js']);
        }
        assert.equal(unread('build').code, 2);
        const then = run(root, 'status');
        assert.deepEqual([then.code, then.out], [2, ''], then.all);
      });
    }
  }

  /** `status` and `build` of a project whose git fails at its call number `k`; 0 is never. `calls` is how many there were. */
  function withGitFailing(root, k, command) {
    const dir = tmpDir('inventory-git-');
    const count = path.join(dir, 'count');
    const real = execFileSync('/bin/sh', ['-c', 'command -v git'], { encoding: 'utf8' }).trim();
    fs.writeFileSync(path.join(dir, 'git'), `#!/bin/sh\necho x >> '${count}'\n[ "$(wc -l < '${count}' | tr -d ' ')" = ${k} ] && exit 128\nexec '${real}' "$@"\n`, { mode: 0o755 });
    const r = run(root, command, { PATH: `${dir}${path.delimiter}${process.env.PATH}` });
    return { ...r, calls: fs.existsSync(count) ? fs.readFileSync(count, 'utf8').split('\n').length - 1 : 0 };
  }

  for (const [where, options] of [['committed', {}], ['staged', { commit: false }], ['not tracked', { add: false }]]) {
    test(`git that fails or is cut off at any of its calls is not a change, ${where}`, { skip: !POSIX && 'the stand-in for git is a shell script' }, () => {
      const root = project({ 'a.js': '1;\n', 'd/b.js': '1;\n' }, options);
      run(root, 'build');
      const { calls, code } = withGitFailing(root, 0, 'status');
      assert.equal(code, 0);
      assert.ok(calls >= 5, `${calls} calls`);
      const wrong = [];
      for (let k = 1; k <= calls; k += 1) {
        const r = withGitFailing(root, k, 'status');
        if (r.code === 1 || /^(changed|added|removed) /m.test(r.out)) wrong.push(`status, call ${k}: ${r.all}`);
        // A build that could not measure writes nothing, so only one that says 0 has to be looked at.
        if (withGitFailing(root, k, 'build').code !== 0) continue;
        const after = run(root, 'status');
        if (after.code !== 0) { wrong.push(`build, call ${k}: ${after.all}`); run(root, 'build'); }
      }
      assert.deepEqual(wrong, []);
    });
  }

  test('a file over the limit is a change when its size changed, not when it was only touched', () => {
    const root = project({ '.emberdoor/config.json': { inventory: { maxFileBytes: 40 } }, 'big.txt': 'x'.repeat(400), 'small.txt': 'x\n' });
    run(root, 'build');
    fs.utimesSync(path.join(root, 'big.txt'), 1, 1);
    const touched = run(root, 'status');
    assert.deepEqual([touched.code, touched.out], [2, ''], touched.all);
    fs.writeFileSync(path.join(root, 'small.txt'), 'x'.repeat(400));
    fs.appendFileSync(path.join(root, 'big.txt'), 'y');
    const grown = run(root, 'status');
    assert.equal(grown.code, 1);
    assert.match(grown.out, /changed +big\.txt[^]*changed +small\.txt/);
  });

  test('a project that became a repository since is not called fresh', () => {
    const root = project({ 'a.js': '1;\n' }, { repository: false });
    run(root, 'build');
    git(root, 'init', '-q');
    git(root, 'add', '-A');
    assert.equal(run(root, 'status').code, 2);
  });

  test('a submodule that moved to another commit', () => {
    const root = project({ 'b.js': '1\n' });
    const at = (c) => git(root, 'update-index', '--add', '--cacheinfo', `160000,${c.repeat(40)},lib`);
    at('1');
    git(root, 'commit', '-qm', 'two');
    assert.equal(run(root, 'build').code, 0);
    assert.doesNotMatch(run(root, 'status').out, /Not compared/);
    at('2');
    const s = run(root, 'status');
    assert.equal(s.code, 1);
    assert.match(s.out, /changed +lib/);
  });

  test('an inventory made under the earlier rules is not called fresh', () => {
    const root = project({ 'a.md': 'a\n' });
    run(root, 'build');
    const file = path.join(root, '.emberdoor', 'inventory', 'inventory.json');
    fs.writeFileSync(file, JSON.stringify({ ...stored(root), rules: 2 }));
    assert.equal(run(root, 'status').code, 2);
  });
});

describe('one hostile file does not hold the command', () => {
  const N = 3_900_000;
  const quick = (name, f) => test(name, () => {
    const start = Date.now();
    f();
    assert.ok(Date.now() - start < 20_000, `${Date.now() - start} ms`);
  });
  const rules = loadRules();
  const spaces = ' '.repeat(N);
  quick('a read followed by spaces', () => { for (const t of [`process.env${spaces}x`, `process.env.A${spaces}x`, `process.env.A ||${spaces}x`, `{ A }${spaces}x`, `process.env${' \n'.repeat(N / 2)}`]) envReads(t, 'javascript', rules); });
  quick('a list item followed by spaces', () => { for (const t of [`- A${spaces}x`, `- "A${spaces}x`, `- ${'"#'.repeat(N / 2)}`, `A: ${' #'.repeat(N / 2)}\u2028`, `- A${' #'.repeat(N / 2)}\u2028`]) yamlBlocks(`environment:\n  ${t}\n`, ['environment']); });
  quick('a Dockerfile of continued lines', () => dockerfile(`FROM x\nENV A=1 \\\n${'B=1 \\\n'.repeat(N / 6)}C=1\n`));
  quick('a Dockerfile of open quotes', () => dockerfile(`FROM x\nENV A=${'"\''.repeat(N / 2)}\n`));
  quick('variables with quotes, spaces and signs', () => { for (const t of [`A="${'\\"'.repeat(N / 2)}`, `A=${' #'.repeat(N / 2)}\u2028`, `A${spaces}x`, `A=${spaces}x`, 'A="x\n'.repeat(N / 5), 'x\n'.repeat(N / 2)]) dotenv(t); });
  quick('a manifest of many scripts', () => {
    const scripts = Object.fromEntries(Array.from({ length: 40_000 }, (_, i) => [`s${i}`, '']));
    const read = readManifest('package.json', JSON.stringify({ name: 'x', scripts }, null, 1));
    assert.deepEqual([read.scripts.length, read.scripts[0].line, read.scripts.at(-1).line], [40_000, 4, 40_003]);
    readManifest('package.json', JSON.stringify({ name: '"'.repeat(N / 2) }));
  });
  quick('text made for the search for assignments', () => {
    const root = project({ 'a.md': 'password'.repeat(120_000), 'b.md': `password${' '.repeat(950_000)}x`, 'c.md': 'password '.repeat(100_000), 'd.md': '://'.repeat(300_000), 'e.js': 'process.env.A || '.repeat(50_000), 'f.md': '<password>'.repeat(90_000) });
    assert.equal(run(root, 'build').code, 0);
  });
  quick('many files that read the same name', () => {
    const root = project({ '.env': 'A=1\n', ...Object.fromEntries(Array.from({ length: 24 }, (_, i) => [`s${i}.sh`, 'echo $A\n'.repeat(4900)])) });
    assert.equal(run(root, 'build').code, 0);
  });
  test('folders of links that lead to each other are cut by a limit, and it is said', { skip: !POSIX && 'links need a privilege on Windows', timeout: 50_000 }, () => {
    const root = tmpDir('inventory-links-');
    fs.mkdirSync(path.join(root, '.emberdoor'));
    fs.writeFileSync(path.join(root, '.emberdoor', 'config.json'), '{}');
    for (let i = 0; i < 12; i += 1) { fs.mkdirSync(path.join(root, `d${i}`)); for (let k = 0; k < 6 && i < 11; k += 1) fs.symlinkSync(`../d${i + 1}`, path.join(root, `d${i}`, `l${k}`)); }
    const r = run(root, 'build');
    assert.equal(r.code, 2);
    assert.match(r.err, /more than \d+ folders/);
    assert.ok(walk(root).gaps.some((g) => g.cap));
  });
});
