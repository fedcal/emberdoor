/** `emberdoor inventory`: public interfaces, declared commands and a reading pass that continues (M137, REQ-ADOPT-002, -005, -006). */
import { test, after, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { cleanup } from './scan-helpers.mjs';
import { project, run, stored, git } from './inventory-helpers.mjs';
import { coverage } from '../lib/inventory/pass.mjs';
import { classOf } from '../lib/inventory/classes.mjs';

after(cleanup);
const HERE = path.dirname(fileURLToPath(import.meta.url));

const WORKSPACE = {
  'web/package.json': { name: 'web', main: 'src/index.js', scripts: { test: 'node --test' } },
  'web/src/index.js': 'export function renderPage() {}\nconst hidden = 1;\nexport default class AccountSettingsController2 {}\nexports.legacy = 1;\nexport { hidden as shown };\n',
  'api/pyproject.toml': '[project]\nname = "api"\n\n[project.scripts]\napi = "api.cli:main"\n',
  'api/api/cli.py': 'def main():\n    pass\n\ndef _private():\n    pass\n\nclass Server:\n    def method(self):\n        pass\n',
  'api/Makefile': 'PYTHON := python3\n.PHONY: test\ntest:\n\t$(PYTHON) -m pytest\nbuild: test\n\techo\n',
  'api/native/x.c': 'int main(void) { return 0; }\n',
};

describe('REQ-ADOPT-002: interfaces and commands, each with path:line and a basis', () => {
  test('two languages below the root', () => {
    const root = project(WORKSPACE);
    assert.equal(run(root, 'build').code, 0);
    const inv = stored(root);
    assert.deepEqual(inv.interfaces.map((i) => [i.path, i.line, i.name, i.basis]), [
      ['api/api/cli.py', 1, 'main', 'matched'], ['api/api/cli.py', 7, 'Server', 'matched'],
      ['web/src/index.js', 1, 'renderPage', 'matched'], ['web/src/index.js', 3, 'AccountSettingsController2', 'matched'],
      ['web/src/index.js', 4, 'legacy', 'matched'], ['web/src/index.js', 5, 'shown', 'matched'],
    ]);
    assert.match(inv.notMeasured.join('\n'), /public interfaces of c: no extractor/);
    assert.doesNotMatch(inv.notMeasured.join('\n'), /interfaces of .*(javascript|python)/);
    const api = inv.modules.find((m) => m.path === 'api');
    assert.deepEqual(api.commands.map((c) => [c.kind, c.script, c.path, c.line, c.basis]), [
      ['test', 'test', 'api/Makefile', 3, 'declared'], ['build', 'build', 'api/Makefile', 5, 'declared'],
      ['run', 'api', 'api/pyproject.toml', 5, 'declared'],
    ]);
    const shown = run(root, 'show', 'interfaces');
    assert.equal(shown.code, 0, shown.err);
    assert.match(shown.out, /renderPage +web\/src\/index\.js:1, matched/);
  });
});

describe('REQ-ADOPT-005: a reading pass can stop and go on', () => {
  const files = { 'CLAUDE.md': 'a'.repeat(400), 'README.md': 'b'.repeat(400), 'notes.md': 'c'.repeat(400), 'pic.png': '\x89PNG\0\0' };
  const numbers = (out) => /(\d+) scanned \+ (\d+) skipped = (\d+) entries[^]*?(\d+) read \+ (\d+) not read = (\d+) scanned/.exec(out).slice(1).map(Number);

  test('partial until every listed file is read, and the sums hold', () => {
    const root = project(files);
    assert.equal(run(root, 'read').code, 2, 'no inventory');
    run(root, 'build', '--budget', '100000');
    const start = run(root, 'read');
    assert.equal(start.code, 1);
    assert.match(start.out, /not started/);
    const [scanned, skipped, entries, read, not, total] = numbers(start.out);
    assert.equal(scanned + skipped, entries);
    assert.equal(read + not, total);
    assert.equal(total, scanned);
    assert.match(run(root, 'read', 'next', '--count', '2').out, /CLAUDE\.md\n +README\.md\n/);
    const half = run(root, 'read', 'done', 'CLAUDE.md', 'README.md');
    assert.equal(half.code, 1);
    assert.match(half.out, /partial/);
    run(root, 'build', '--budget', '100000');
    const next = run(root, 'read', 'next').out;
    assert.ok(next.includes('notes.md') && !next.includes('README.md'), 'it goes on, it does not start again');
    const rest = [...next.matchAll(/^ {4}(\S+)$/gm)].map((m) => m[1]);
    const end = run(root, 'read', 'done', ...rest);
    assert.equal(end.code, 0, end.out + end.err);
    assert.match(end.out, /complete/);
    fs.writeFileSync(path.join(root, 'README.md'), 'changed\n');
    git(root, 'commit', '-qam', 'two');
    run(root, 'build', '--budget', '100000');
    assert.match(run(root, 'read').out, /partial/, 'a changed file is to be read again');
  });

  test('a path that is not on the list is refused', () => {
    const root = project(files);
    run(root, 'build', '--budget', '100000');
    const r = run(root, 'read', 'done', 'pic.png');
    assert.equal(r.code, 2);
    assert.match(r.err, /not on the reading list/);
  });
});

describe('REQ-ADOPT-006: the assets that use the inventory', () => {
  const read = (p) => fs.readFileSync(path.join(HERE, '..', p), 'utf8');
  test('context-broker says whether it used it; emberdoor-init builds it and cites entries', () => {
    assert.match(read('agents/context-broker.md'), /Inventory: used|used the inventory/);
    assert.match(read('agents/context-broker.md'), /without one|no inventory/);
    const init = read('skills/emberdoor-init/SKILL.md');
    assert.match(init, /inventory build/);
    assert.match(init, /cite[^\n]*inventory entry/);
  });
});

test('a reading pass with nothing on the list measured nothing', () => {
  const c = coverage({ entries: [], reading: { read: [] } }, {}, new Map());
  assert.equal(c.state, 'not measured');
});

test('a Makefile `run` target is a run command, and cmd/main.go is an entry point', () => {
  const root = project({ 'svc/go.mod': 'module x\n', 'svc/cmd/main.go': 'package main\n\nfunc main() {}\n', 'svc/Makefile': 'run:\n\tgo run ./cmd\n' });
  assert.equal(run(root, 'build').code, 0);
  const [module] = stored(root).modules.filter((m) => m.path === 'svc');
  assert.deepEqual(module.entryPoints.map((e) => e.file), ['svc/cmd/main.go']);
  assert.deepEqual(module.commands.map((c) => [c.kind, c.script]), [['run', 'run']]);
});

test('a page about noticing something is not classed as a notice', () => {
  for (const p of ['NOTICE', 'notice.txt', 'NOTICE-third-party.md', 'LICENSE-MIT']) assert.equal(classOf(p), 'licence', p);
  assert.notEqual(classOf('docs/how-to/notice-altered-records.md'), 'licence');
});
