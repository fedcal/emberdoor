/** M98, REQ-ECCA-006, D78: rule packs that install into a rules file, and what is refused. */
import './fixtures/own-home.mjs';
import { afterEach, describe, test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { globalRulesFile } from '../lib/config-layers.mjs';
import { globsMeet, packsThatMeet } from '../lib/rule-packs.mjs';
import { rulesCommand } from '../lib/user-rules-cli.mjs';
import { globMatches, patternClock, rulesProblems } from '../lib/user-rules.mjs';
import { makeRoot, outcome, runShell, runWrite } from './shell-corpus.mjs';

const OWN = globalRulesFile();
const roots = [];
afterEach(() => { for (const r of roots.splice(0)) fs.rmSync(r, { recursive: true, force: true }); fs.rmSync(OWN, { force: true }); });
const project = (opts) => { const root = makeRoot(opts); roots.push(root); return root; };
const rule = (over) => ({ id: 'no-generated', kind: 'path', action: 'block', paths: ['generated/**'], message: 'Say it so.', reason: 'Because.', ...over });
const pack = (name, rules, version = '1.0.0') => ({ schema: 'rules.v1', pack: { name, version }, rules });
// Each line is one argument: `list.forEach(out)` would also print the index and the list.
const run = (root, ...args) => { const lines = []; const say = (...t) => { assert.equal(t.length, 1, 'one line at a time'); lines.push(t[0]); }; const code = rulesCommand(args, { root, out: say, errOut: say }); return { code, text: lines.join('\n') }; };
const save = (root, data, name = 'pack.json') => { const file = path.join(root, name); fs.writeFileSync(file, JSON.stringify(data)); return file; };
const install = (root, data, ...more) => run(root, 'install', save(root, data), ...more);
const read = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));
const team = (root) => path.join(root, '.emberdoor', 'rules.json');

describe('a pack', () => {
  test('installs for every project of the person with no extra flag, and holds in a project that has no rules', async () => {
    const root = project();
    const { code, text } = install(root, pack('build', [rule()]));
    assert.equal(code, 0, text);
    assert.match(text, /build 1\.0\.0/);
    assert.equal(fs.existsSync(team(root)), false);
    assert.deepEqual(rulesProblems(read(OWN)), []);
    assert.equal(read(OWN).rules[0].pack, 'build');
    const other = project();
    assert.equal(outcome(await runWrite(other, 'generated/a.ts', 'x')).rule, 'rule:no-generated');
    assert.equal(outcome(await runShell(other, 'echo x > generated/a.ts')).rule, 'rule:no-generated');
  });

  test('installs in the project with --project, beside the rules that are there', () => {
    const root = project();
    fs.writeFileSync(team(root), JSON.stringify({ schema: 'rules.v1', rules: [rule({ id: 'mine', paths: ['mine/**'] })] }));
    assert.equal(install(root, pack('build', [rule()]), '--project').code, 0);
    assert.deepEqual(read(team(root)).rules.map((r) => [r.id, r.pack ?? null]), [['mine', null], ['no-generated', 'build']]);
    assert.equal(fs.existsSync(OWN), false);
  });

  test('can have two rules about the same files, and a new version with the same rules is recorded', () => {
    const root = project();
    const rules = [rule(), rule({ id: 'two', kind: 'content', pattern: 'x' })];
    assert.equal(install(root, pack('build', rules)).code, 0);
    assert.equal(install(root, pack('build', rules, '1.0.1')).code, 0);
    assert.deepEqual([read(OWN).packs.map((p) => p.version), read(OWN).rules.length], [['1.0.1'], 2]);
  });

  test('installed twice changes nothing; a version that only adds is taken; one that drops or changes a rule is left to a person', () => {
    const root = project();
    install(root, pack('build', [rule()]));
    const before = fs.readFileSync(OWN, 'utf8');
    assert.equal(install(root, pack('build', [rule()])).code, 0);
    assert.equal(fs.readFileSync(OWN, 'utf8'), before);
    assert.equal(install(root, pack('build', [rule(), rule({ id: 'two', paths: ['two/**'] })], '1.1.0')).code, 0);
    assert.deepEqual([read(OWN).packs[0].version, read(OWN).rules.length], ['1.1.0', 2]);
    const kept = fs.readFileSync(OWN, 'utf8');
    for (const looser of [[rule()], [rule({ action: 'warn' }), rule({ id: 'two', paths: ['two/**'] })]]) {
      const { code, text } = install(root, pack('build', looser, '2.0.0'));
      assert.equal(code, 1);
      assert.match(text, /a person/);
      assert.equal(fs.readFileSync(OWN, 'utf8'), kept);
    }
  });
});

describe('two packs whose globs meet', () => {
  const second = pack('house', [rule({ id: 'house-rule', kind: 'content', pattern: 'x', paths: ['**/*.ts'] })]);

  test('are refused with both names, both rules and both globs, and nothing is written', () => {
    const root = project();
    install(root, pack('build', [rule({ paths: ['generated/**'] })]));
    const before = fs.readFileSync(OWN, 'utf8');
    const { code, text } = install(root, second);
    assert.equal(code, 1);
    for (const said of ['build', 'house', 'no-generated', 'house-rule', 'generated/**', '**/*.ts']) assert.ok(text.includes(said), `${said}: ${text}`);
    assert.equal(fs.readFileSync(OWN, 'utf8'), before);
  });

  test('are refused also when one is in the project and the other is the person\'s', () => {
    const root = project();
    install(root, pack('build', [rule()]), '--project');
    assert.equal(install(root, second).code, 1);
    assert.equal(fs.existsSync(OWN), false);
  });

  test('are found by the check when somebody put them together by hand', () => {
    const root = project();
    install(root, pack('build', [rule()]), '--project');
    const data = read(team(root));
    data.rules.push({ ...second.rules[0], pack: 'house' });
    data.packs.push({ name: 'house', version: '1.0.0', sha256: '0'.repeat(64) });
    fs.writeFileSync(team(root), JSON.stringify(data));
    const { code, text } = run(root, 'check');
    assert.equal(code, 1);
    assert.match(text, /packs-meet/);
  });

  test('install side by side when their globs cannot name the same file', () => {
    const root = project();
    install(root, pack('build', [rule({ paths: ['generated/**'] })]));
    assert.equal(install(root, pack('docs', [rule({ id: 'docs', paths: ['docs/*.md'] })])).code, 0);
    assert.equal(read(OWN).packs.length, 2);
  });
});

describe('a pack is refused', () => {
  test('with an id that is taken, a mode switched on, a rule that says who accepted it, or no name', () => {
    const root = project();
    fs.writeFileSync(team(root), JSON.stringify({ schema: 'rules.v1', rules: [rule()] }));
    const accepted = rule({ id: 'b', paths: ['b/**'], origin: { candidate: 'c-0123456789ab', acceptedBy: 'A', on: '2026-12-31' }, examples: { stops: ['b/x'], passes: ['a'] } });
    for (const [data, said] of [
      [pack('build', [rule({ paths: ['z/**'] })]), /no-generated/], [{ ...pack('build', [rule({ id: 'b', paths: ['b/**'] })]), mode: 'review' }, /mode/],
      [pack('build', [accepted]), /accepted/], [{ schema: 'rules.v1', rules: [rule({ id: 'b' })] }, /"pack"/],
    ]) {
      const { code, text } = install(root, data, '--project');
      assert.notEqual(code, 0);
      assert.match(text, said);
      assert.equal(read(team(root)).rules.length, 1);
    }
  });

  test('and nothing is measured when the file, the place or the rules already there cannot be read', () => {
    const root = project();
    assert.equal(run(root, 'install', path.join(root, 'none.json')).code, 2);
    fs.writeFileSync(team(root), '{"schema":');
    assert.equal(install(root, pack('build', [rule()]), '--project').code, 2);
    assert.equal(fs.readFileSync(team(root), 'utf8'), '{"schema":');
    assert.equal(run(root, 'install').code, 2);
  });
});

test('the check names a rule of a pack that was changed after the install, and one taken out', () => {
  const root = project();
  install(root, pack('build', [rule(), rule({ id: 'two', paths: ['two/**'] })]), '--project');
  assert.equal(run(root, 'check').code, 0, run(root, 'check').text);
  const data = read(team(root));
  for (const changed of [{ ...data, rules: [data.rules[0], { ...data.rules[1], action: 'warn' }] }, { ...data, rules: [data.rules[0]] }]) {
    fs.writeFileSync(team(root), JSON.stringify(changed));
    const { code, text } = run(root, 'check');
    assert.equal(code, 1);
    assert.match(text, /pack-changed/);
  }
});

test('two globs meet exactly when one name matches both', () => {
  const globs = ['a', 'a/b', 'a/*', 'a/**', '**', '**/b', '*/b', '**/*.ts', 'a/?', 'a/*.ts', 'b/**/c', '**/b/**', 'a*', '*b', 'a/b.ts', 'x/**'];
  const names = ['a', 'b', 'x', 'ab', 'a/b', 'a/c', 'a/b.ts', 'a/x.ts', 'b.ts', 'b/c', 'b/a/c', 'x/b', 'x/b/c', 'a/b/c', 'a/b/c.ts', 'x/a.ts', 'b/b', 'a/.ts', 'x/y', 'ab/b', 'xb', 'b/b/c', 'x/b.ts', 'b/x.ts', 'b/b/b/c', 'a/bb', 'a/a', 'x/b/a.ts', 'b/a.ts/c', 'x/b/x'];
  for (const a of globs) for (const b of globs) {
    const seen = names.some((n) => globMatches(a, n) && globMatches(b, n));
    if (seen) assert.equal(globsMeet(a, b), true, `${a} and ${b}`);
    assert.equal(globsMeet(a, b), globsMeet(b, a), `${a} and ${b}`);
  }
  for (const [a, b] of [['generated/**', 'src/**'], ['*.ts', 'a/**'], ['a/?', 'a/bc'], ['docs/*.md', '**/*.ts'], ['a/b', 'a/c'], ['*', 'a/*']]) assert.equal(globsMeet(a, b), false, `${a} and ${b}`);
  assert.equal(globsMeet('generated/**', 'generated'), true, 'a folder and all it holds is also the folder itself, as in the gate');
  const from = performance.now();
  globsMeet('**/a'.repeat(50), '*a?'.repeat(66));
  assert.ok(performance.now() - from < 2000);
});

test('globs too long to compare in time are said to be so, and never taken for globs that do not meet', () => {
  const many = (name) => Array.from({ length: 41 }, (_, i) => ({ id: name + i, pack: name, paths: ['*a'.repeat(98) + name] }));
  const from = performance.now();
  assert.equal(packsThatMeet([...many('x'), ...many('y')], patternClock(300)), null);
  assert.ok(performance.now() - from < 3000);
});
