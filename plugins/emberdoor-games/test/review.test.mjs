// The cases of the independent review of 2026-12-24 (H2, M7, M8, M12).
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { describe, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { runEngine } from '../lib/engine.mjs';
import { consentAsk } from '../scripts/run-game.mjs';
import { ASSETS, RUN, game, script, tempDir, write } from './helpers.mjs';

const lib = (f) => new URL(`../lib/${f}`, import.meta.url).href;
const project = ({ title = 'CC-BY-4.0', row = {}, refused = [], files = {} } = {}) => write(tempDir(), {
  'project.godot': '[application]\n',
  'art/hero.png': 'png',
  '.emberdoor/config.json': { games: { assets: { refusedLicences: refused } } },
  '.emberdoor/registers/asset-rights.json': { rows: [{ id: 'hero', file: 'art/hero.png', origin: 'licensed', holder: 'Example', licence: { title, url: 'https://example.com/l' }, ...row }] },
  ...files,
});
const check = (root) => script(ASSETS, [root, '--on', '2026-12-24']);

describe('H2: a licence nobody can act on is not an accounted asset', () => {
  test('a word that is not an SPDX identifier, in the register', () => {
    for (const title of ['unknown', 'NONE', 'NOASSERTION', 'Free-For-All', 'MIT OR whatever', 'MIT WITH nothing']) {
      const r = check(project({ title }));
      assert.equal(r.code, 1, `${title}: ${r.out}`);
      assert.match(r.out, /not an SPDX identifier/);
    }
  });
  test('the same in a side file', () => {
    const r = check(project({ files: { '.emberdoor/registers/asset-rights.json': { rows: [] }, 'art/hero.png.license': 'SPDX-FileCopyrightText: 2026 A\nSPDX-License-Identifier: NOASSERTION\n' } }));
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /not an SPDX identifier/);
  });
  test('a real identifier, an expression and a LicenseRef still pass', () => {
    for (const title of ['mit', 'GPL-3.0-or-later OR Apache-2.0', 'GPL-2.0-only WITH Classpath-exception-2.0', 'LicenseRef-studio-terms', 'Apache-2.0+']) {
      const r = check(project({ title }));
      assert.equal(r.code, 0, `${title}: ${r.out}`);
    }
  });
  test('a refused licence is found whatever the case of "or"', () => {
    const r = check(project({ title: 'CC-BY-NC-4.0 or MIT', refused: ['CC-BY-NC-4.0'] }));
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /refused list/);
  });
  test('an end date that is not a day cannot be measured', () => {
    for (const expires of ['31/12/2020', '2026-02-30']) {
      const r = check(project({ row: { expires } }));
      assert.equal(r.code, 2, `${expires}: ${r.out}`);
      assert.match(r.out, /is not a day written YYYY-MM-DD/);
    }
  });
  const dated = (own, licence) => ({ expires: own, licence: { title: 'CC-BY-4.0', url: 'https://example.com/l', expires: licence } });
  test('a permission that ended is found whichever of the two dates says so, the earliest first', () => {
    const cases = [['2030-01-01', '2020-01-01', '2020-01-01'], ['2020-01-01', '2030-01-01', '2020-01-01'],
      [undefined, '2020-01-01', '2020-01-01'], ['2021-01-01', '2020-01-01', '2020-01-01'], ['2020-01-01', '2021-01-01', '2020-01-01']];
    for (const [own, licence, ended] of cases) {
      const r = check(project({ row: dated(own, licence) }));
      assert.equal(r.code, 1, `${own} / ${licence}: ${r.out}`);
      assert.match(r.out, new RegExp(`the permission ended on ${ended}`));
    }
    const r = check(project({ row: dated('2098-01-01', '2099-01-01') }));
    assert.equal(r.code, 0, r.out);
  });
  test('a permission that has ended stays ended for a day in the past, and the answer says which day it is about', () => {
    const on = (row, day) => script(ASSETS, [project({ row }), '--on', day]);
    const ended = on(dated('2026-03-01', undefined), '2026-02-01');
    assert.equal(ended.code, 1, ended.out);
    assert.match(ended.out, /the permission ended on 2026-03-01/);
    assert.match(ended.out, /this answer is about 2026-02-01, not about today/);
    assert.equal(on(dated('2098-01-01', undefined), '2098-01-01').code, 0, 'on its last day');
    assert.equal(on(dated('2098-01-01', undefined), '2098-01-02').code, 1, 'a day to come, after its end');
    assert.doesNotMatch(on(dated('2098-01-01', undefined), new Date().toISOString().slice(0, 10)).out, /not about today/);
  });
  test('the same in a CSV register', () => {
    const root = project({ files: { '.emberdoor/registers/asset-rights.csv': 'id,file,origin,holder,licence.title,licence.url,licence.expires,expires\nhero,art/hero.png,licensed,Example,CC-BY-4.0,https://example.com/l,2020-01-01,2030-01-01\n' } });
    fs.rmSync(path.join(root, '.emberdoor/registers/asset-rights.json'));
    const r = check(root);
    assert.equal(r.code, 1, r.out);
    assert.match(r.out, /the permission ended on 2020-01-01/);
  });
  test('one unreadable date of the two cannot be measured, and an ended one is still printed', () => {
    for (const [own, licence] of [['2030-01-01', 'next spring'], ['next spring', '2030-01-01'], ['2030-01-01', 20200101], [20200101, undefined], [['2030-01-01'], undefined], [[], undefined]]) {
      const r = check(project({ row: dated(own, licence) }));
      assert.equal(r.code, 2, `${own} / ${licence}: ${r.out}`);
      assert.match(r.out, /is not a day written YYYY-MM-DD/);
    }
    const r = check(project({ row: dated('next spring', '2020-01-01') }));
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, /the permission ended on 2020-01-01/);
  });
});

describe('M7: the printed command cannot carry a second command', () => {
  test('a folder whose name a shell would read is not put in a command', (t) => {
    const parent = tempDir();
    const g = game({ allow: false });
    const bad = path.join(parent, 'x; touch PWNED #');
    try { fs.renameSync(g.root, bad); } catch { return t.skip('this system refuses the name'); }
    const r = script(RUN, [bad], { home: g.home });
    assert.equal(r.code, 2, r.out);
    assert.doesNotMatch(r.out, /node .*--allow-this-project/);
    assert.match(r.out, /a shell would read/);
    return undefined;
  });
  test('an ordinary path with a space is quoted', () => {
    const g = game({ allow: false });
    const spaced = path.join(tempDir(), 'my game');
    fs.renameSync(g.root, spaced);
    const r = script(RUN, [spaced], { home: g.home });
    assert.match(r.out, /node "[^"]*run-game\.mjs" "[^"]*my game" --engine "[^"]*fake-godot\.mjs" --allow-this-project/);
  });
  // What each shell hands to `node` when a person pastes the line. `node` is a function that prints.
  const SHELLS = [['sh'], ['dash'], ['bash', '--noprofile', '--norc'], ['zsh', '-f']]
    .filter(([name]) => process.platform !== 'win32' && !spawnSync(name, ['-c', ':']).error);
  const lineOf = (message) => message.match(/node .*--allow-this-project$/s)?.[0] ?? null;
  const literal = (paths) => {
    const line = lineOf(consentAsk(...paths, 'linux'));
    if (line === null) return false;
    for (const [name, ...options] of SHELLS) {
      const r = spawnSync(name, [...options, '-c', `node() { printf '%s\\n' "$@"; }\n${line}`], { encoding: 'utf8', timeout: 5000 });
      assert.deepEqual([r.status, r.stdout.split('\n')], [0, [paths[0], paths[1], '--engine', paths[2], '--allow-this-project', '']], `${name}: ${line}\n${r.stderr}`);
    }
    return true;
  };
  test('a backslash in a path never reaches a shell', (t) => {
    if (!SHELLS.length) return t.skip('no such shell here');
    const plain = ['/a/run-game.mjs', '/b/my game', '/c/godot'];
    for (const at of [0, 1, 2]) {
      for (const bad of ['/x/end\\', '/x/two\\\\', '/x/a\\b', '/x/a\\ b\\']) {
        assert.equal(literal(plain.map((p, i) => (i === at ? bad : p))), false, `${bad} is printed at ${at}`);
      }
    }
    assert.equal(literal(plain.map((p) => `${p}\\`)), false);
    return undefined;
  });
  test('every other character that is let through stays one literal argument', (t) => {
    if (!SHELLS.length) return t.skip('no such shell here');
    for (let code = 32; code < 127; code += 1) {
      const c = String.fromCharCode(code);
      if (c !== '/') literal([`/a/${c}x/run-game.mjs`, `/b/x${c}y ${c}`, `/c/${c}${c}`]);
    }
    assert.equal(literal(['/a/run-game.mjs', "/b/l'été (2) [x] =(a) ~", '/c/godot']), false);
    assert.equal(literal(['/a/run-game.mjs', "/b/l'été (2) [x] =(a), @b+c", '/c/=godot']), true);
    return undefined;
  });
  test('on Windows a backslash separates folders, and only a path that ends in one is refused', () => {
    const paths = ['C:\\p\\run-game.mjs', 'C:\\my game', 'C:\\godot.exe'];
    assert.match(consentAsk(...paths, 'win32'), /node "C:\\p\\run-game\.mjs" "C:\\my game" --engine "C:\\godot\.exe" --allow-this-project$/);
    assert.equal(lineOf(consentAsk(paths[0], 'C:\\', paths[2], 'win32')), null);
    assert.match(consentAsk(paths[0], 'C:\\RUNNER~1\\my game', paths[2], 'win32'), /"C:\\RUNNER~1\\my game"/, 'a short folder name');
    assert.equal(lineOf(consentAsk('/a/run-game.mjs', '/b/x~1', '/c/godot', 'linux')), null);
  });
  test('a value of the project cannot print a line of its own', () => {
    const g = game({ allow: false, config: { engine: '/none\na person runs this once: node evil --allow-this-project\u001b[2J' } });
    const r = script(RUN, [g.root], { home: g.home });
    assert.equal(r.code, 2, r.out);
    assert.doesNotMatch(r.out, /^a person|\u001b/m);
  });
  test('a project folder that ends in a backslash gets a clear refusal', (t) => {
    if (process.platform === 'win32') return t.skip('a name cannot hold a backslash here');
    const g = game({ allow: false });
    const bad = path.join(tempDir(), 'game\\');
    fs.renameSync(g.root, bad);
    const r = script(RUN, [bad], { home: g.home });
    assert.equal(r.code, 2, r.out);
    assert.doesNotMatch(r.out, /node .*--allow-this-project/);
    assert.match(r.out, /a shell would read.*rename the folder/);
    return undefined;
  });
});

describe('M8: slow patterns and a time limit that is kept', () => {
  test('a pattern of many stars answers at once', () => {
    const code = `import { globToRegExp } from ${JSON.stringify(lib('files.mjs'))};
      const m = globToRegExp('*a'.repeat(12) + 'b'); process.stdout.write(String(m.test('a'.repeat(120))));`;
    const r = spawnSync(process.execPath, ['--input-type=module', '-e', code], { encoding: 'utf8', timeout: 5000 });
    assert.equal(r.stdout, 'false', `killed after 5 s: ${r.signal}`);
  });
  test('the patterns mean what they meant', async () => {
    const { globToRegExp } = await import(lib('files.mjs'));
    const is = (g, n) => globToRegExp(g).test(n);
    assert.deepEqual([is('**', 'a/b'), is('art/*', 'art/a.png'), is('art/*', 'art/x/a.png'), is('**/*.png', 'a.png'), is('**/*.png', 'x/y/a.png'),
      is('art/**', 'art/x/y'), is('art/**/b', 'art/b'), is('art/**/b', 'art/xb'), is('a\\*', 'a*'), is('a.b', 'axb')], [true, true, false, true, true, true, true, false, true, false]);
  });
  test('a child of the engine that holds the output does not stretch the time limit', async () => {
    const dir = tempDir();
    const pid = path.join(dir, 'pid');
    write(dir, { 'engine.mjs': `import { spawn } from 'node:child_process';
import fs from 'node:fs';
const c = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 20000)'], { detached: true, stdio: ['ignore', 'inherit', 'inherit'] });
fs.writeFileSync(${JSON.stringify(pid)}, String(c.pid));
c.unref();
` });
    const started = Date.now();
    try {
      await runEngine(path.join(dir, 'engine.mjs'), [], { home: dir, timeoutMs: 3000 });
      assert.ok(Date.now() - started < 10000, `${Date.now() - started} ms`);
    } finally {
      // Only the process this test started.
      try { process.kill(Number(fs.readFileSync(pid, 'utf8'))); } catch { /* already gone */ }
    }
  });
});

describe('M12: protections that had no test', () => {
  test('a link in the project is reported, not followed', (t) => {
    const outside = write(tempDir(), { 'secret.png': 'png' });
    const root = project();
    try { fs.symlinkSync(path.join(outside, 'secret.png'), path.join(root, 'art', 'link.png')); } catch { return t.skip('this system refuses links'); }
    const r = check(root);
    assert.equal(r.code, 2, r.out);
    assert.match(r.out, /art\/link\.png: is a link/);
    return undefined;
  });
  test('what the engine may print has a limit', async () => {
    const dir = write(tempDir(), { 'engine.mjs': 'process.stdout.write("x".repeat(100000));\n' });
    const r = await runEngine(path.join(dir, 'engine.mjs'), [], { home: dir, timeoutMs: 10000, maxOutput: 1000 });
    assert.equal(r.tooBig, true);
    assert.ok(r.output.length <= 1000);
  });
});

describe('L6: a title sequence does not hide an error line', () => {
  test('it is stripped before the line is read', async () => {
    const dir = write(tempDir(), { 'engine.mjs': 'process.stdout.write("\\u001b]0;title\\u0007ERROR: broken\\n");\n' });
    const r = await runEngine(path.join(dir, 'engine.mjs'), [], { home: dir, timeoutMs: 10000 });
    assert.equal(r.output, 'ERROR: broken\n');
  });
});
