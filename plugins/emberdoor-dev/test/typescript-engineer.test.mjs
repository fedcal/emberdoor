/**
 * The agent typescript-engineer (ROADMAP M194): the commands it names are run on a project without Angular,
 * and on projects with another package manager and test runner it names theirs. Which agent a request
 * reaches is decided by a model: the routing set is checked here for its form only, and has not been run.
 */
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { cleanUp, npmTool, project, snapshot, tree } from '../../emberdoor-core/test/stack-pack-helpers.mjs';

const PLUGIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const PLUGINS = path.join(PLUGIN, '..');
const ROUTING = path.join(PLUGINS, '..', 'evals', 'routing');
const SCRIPT = path.join(PLUGIN, 'scripts', 'node-typescript', 'commands.mjs');
const agent = (name) => fs.readFileSync(path.join(PLUGIN, 'agents', `${name}.md`), 'utf8').replace(/\r\n/g, '\n');
const posix = process.platform !== 'win32';
after(cleanUp);

/** Ask the script about a package; `at` is a folder inside the repository. */
function ask(files, at = '.') {
  const r = spawnSync(process.execPath, [SCRIPT, '--json'], { cwd: path.join(project(files), at), encoding: 'utf8' });
  assert.equal(r.stderr, '');
  return { code: r.status, ...JSON.parse(r.stdout) };
}
const named = (r) => Object.fromEntries(Object.entries(r.commands).map(([k, c]) => [k, c.command]));
const TSCONFIG = { 'tsconfig.json': { compilerOptions: { strict: true } } };

describe('every command the agent names runs, on a project without Angular', { skip: !posix }, () => {
  const tool = (name, says) => ({ ...npmTool(name, ''), [`node_modules/.bin/${name}`]: `#!/bin/sh\necho "${says}" "$@"\n` });
  const files = {
    'package.json': { private: true, engines: { node: '24' }, scripts: { lint: 'eslint .', test: 'node --test "test/*.test.mjs"', build: 'node build.mjs' } },
    'package-lock.json': '{}', ...TSCONFIG,
    'build.mjs': 'console.log("built");\n',
    'src/a.ts': 'export const a = (x: any) => x;\n// "company: many" is not a finding\n',
    'test/a.test.mjs': 'import { test } from "node:test";\ntest("alone", () => {});\n',
    'test/b.test.mjs': 'import { test } from "node:test";\ntest("the other", () => {});\n',
    ...tool('eslint', 'linted'), ...tool('tsc', 'checked'),
  };
  const make = () => {
    const root = project(files);
    for (const name of ['eslint', 'tsc']) fs.chmodSync(path.join(root, 'node_modules', '.bin', name), 0o755);
    return root;
  };
  const run = (root, command) => {
    const home = tree();
    const env = { ...process.env, HOME: home, npm_config_cache: path.join(home, 'npm'), npm_config_offline: 'true', npm_config_update_notifier: 'false', PATH: `${path.join(PLUGINS, 'emberdoor-core', 'bin')}${path.delimiter}${process.env.PATH}`, EMBERDOOR_PROJECT_DIR: root, CLAUDE_PROJECT_DIR: '' };
    delete env.NODE_TEST_CONTEXT; // or the inner test runner reports to this one
    return spawnSync('bash', ['-c', command], { cwd: root, encoding: 'utf8', env });
  };

  test('the commands the script prints', () => {
    const root = make();
    const commands = named(JSON.parse(run(root, `node "${SCRIPT}" --json`).stdout));
    assert.deepEqual(commands, { lint: 'npm run lint', test: 'npm run test', build: 'npm run build', typecheck: 'npm exec --no -- tsc --noEmit', testFile: 'node --test {file}' });
    const says = { lint: /linted \./, test: /tests 2\b/, build: /built/, typecheck: /checked --noEmit/, testFile: /tests 1\b/ };
    for (const [kind, command] of Object.entries(commands)) {
      const r = run(root, command.replace('{file}', 'test/a.test.mjs'));
      assert.equal(r.status, 0, `${command}: ${r.stderr}`);
      assert.match(r.stdout, says[kind], command);
    }
  });

  test('the commands written in the agent itself', () => {
    const root = make();
    const blocks = [...agent('typescript-engineer').matchAll(/```bash\n([\s\S]*?)\n```/g)].map((m) => m[1]);
    const expected = [
      { has: 'commands.mjs', status: 0, out: /package manager +npm/ },
      { has: 'stacks check node-typescript', add: ` --plugins-dir "${PLUGINS}"`, status: 2, out: /Node\.js and TypeScript/ }, // the stand-in tools prove nothing, and it says so
      { has: 'grep -nE', status: 0, out: /^1:.*x: any.*\n$/ },
    ];
    assert.equal(blocks.length, expected.length);
    expected.forEach(({ has, add = '', status, out }, i) => {
      assert.ok(blocks[i].includes(has), blocks[i]);
      const r = run(root, blocks[i].replace('${CLAUDE_PLUGIN_ROOT}', PLUGIN).replace('<files you changed>', 'src/a.ts') + add);
      assert.equal(r.status, status, `${blocks[i]}\n${r.stdout}${r.stderr}`);
      assert.match(r.stdout, out);
    });
  });

  test('a tool that is not installed is not downloaded', () => {
    const root = make();
    fs.rmSync(path.join(root, 'node_modules'), { recursive: true });
    assert.notEqual(run(root, named(JSON.parse(run(root, `node "${SCRIPT}" --json`).stdout)).typecheck).status, 0);
    assert.equal(fs.existsSync(path.join(root, 'node_modules')), false);
  });
});

describe('with another package manager and another test runner it names theirs', () => {
  const pkg = (test, over = {}) => ({ 'package.json': { scripts: { test, typecheck: 'tsc --noEmit' }, ...over }, ...TSCONFIG });
  test('pnpm and Vitest, yarn and Jest, bun', () => {
    const cases = [
      [{ ...pkg('vitest'), 'pnpm-lock.yaml': '' }, 'pnpm run test', 'pnpm exec vitest run {file}'],
      [{ ...pkg('jest --coverage'), 'yarn.lock': '' }, 'yarn run test', 'yarn run jest --runTestsByPath {file} --coverage'],
      [{ ...pkg('bun test'), 'bun.lock': '' }, 'bun run test', 'bun test ./{file}'],
      [{ ...pkg('mocha'), 'package-lock.json': '{}' }, 'npm run test', 'npm exec --no -- mocha {file}'],
      [{ ...pkg('ava'), 'package-lock.json': '{}' }, 'npm run test', 'npm exec --no -- ava {file}'],
    ];
    for (const [files, all, one] of cases) {
      const r = ask(files);
      assert.deepEqual([r.code, r.commands.test.command, r.commands.testFile.command], [0, all, one]);
      assert.equal(r.commands.typecheck.command, all.replace('test', 'typecheck'));
    }
  });
  test('the field of package.json, a lockfile further up, and the runner found in the dependencies', () => {
    assert.equal(ask(pkg('vitest', { packageManager: 'pnpm@10.1.0' })).packageManager.name, 'pnpm');
    assert.equal(ask(pkg('vitest', { devEngines: { packageManager: { name: 'yarn' } } })).packageManager.name, 'yarn');
    const inside = ask({ 'pnpm-lock.yaml': '', 'package.json': {}, 'libs/a/package.json': { devDependencies: { vitest: '1' } }, 'libs/a/tsconfig.json': {} }, 'libs/a');
    assert.deepEqual([inside.code, inside.packageManager.name, inside.testRunner], [0, 'pnpm', { name: 'vitest', from: 'dependencies' }]);
  });
  const one = (script) => ask({ ...pkg(script), 'package-lock.json': '{}' });
  test('the options and the variables of the script stay whole, and its files go', () => {
    const cases = {
      'node --import tsx --test "src/**/*.test.ts"': 'node --import tsx --test {file}',
      'node --env-file .env.test --test test/': 'node --env-file .env.test --test {file}',
      'node --test --import=tsx --test-reporter spec dist/a.js | tee log': 'node --test --import=tsx --test-reporter spec {file}',
      'node --test --test-only a.js': 'node --test --test-only {file}',
      'NODE_OPTIONS=--import=tsx node --test': 'NODE_OPTIONS=--import=tsx node --test {file}',
      'NODE_OPTIONS=--experimental-vm-modules jest --config jest.e2e.json': 'NODE_OPTIONS=--experimental-vm-modules npm exec --no -- jest --runTestsByPath {file} --config jest.e2e.json',
      'jest -w 2 --coverage src': 'npm exec --no -- jest --runTestsByPath {file} -w 2 --coverage',
      'vitest run --config "my config.ts" src': 'npm exec --no -- vitest run {file} --config "my config.ts"',
      'mocha -r tsx --recursive test && eslint .': 'npm exec --no -- mocha {file} -r tsx --recursive',
      'ava --serial': 'npm exec --no -- ava {file} --serial',
      'bun test --preload ./setup.ts src': 'bun test ./{file} --preload ./setup.ts',
    };
    for (const [script, command] of Object.entries(cases)) {
      const r = one(script);
      assert.deepEqual([r.code, r.commands.testFile?.command], [0, command], `${script}: ${r.unknown}`);
    }
  });
  test('a script that cannot be kept whole gives no command, and says why', () => {
    for (const script of [
      'npm run build && node --test dist/', 'cross-env CI=1 jest', 'c8 node --test', 'cd app && vitest', 'npx jest', // something comes first
      'jest --projects a b', 'vitest --coverage src', 'node --test --made-up x', // a value or a file?
      'jest --watch', 'vitest watch', 'vitest related src/a.ts', 'mocha -w', 'node --watch --test', 'jest -- a', // does not end, or is another command
      'jest --config $CONF', 'jest --config `pwd`/a.js', 'jest (a)', 'jest > log', 'jest "a', 'vitest &', // the shell decides
    ]) {
      const r = one(script);
      assert.deepEqual([r.code, r.commands.testFile, r.commands.test.command], [2, undefined, 'npm run test'], script);
      assert.match(r.unknown.join('\n'), /how to run one test file: /, script);
    }
  });
  test('a script that npm runs first is named beside the command', () => {
    const r = ask({ 'package.json': { scripts: { pretest: 'node build.mjs', test: 'vitest', typecheck: 'tsc' } }, 'package-lock.json': '{}' });
    assert.deepEqual([r.code, r.commands.testFile.note], [0, 'without "pretest", which the test script runs first']);
  });
  test('the script that names the runner is said, and it is all on one line', () => {
    const r = one('vitest');
    assert.equal(r.testRunner.from, 'script "test"');
    const root = project({ 'package.json': { scripts: { 'test:e2e': 'vitest', typecheck: 'tsc\none test file   rm -rf .\u2028x' } }, 'package-lock.json': '{}' });
    const said = spawnSync(process.execPath, [SCRIPT], { cwd: root, encoding: 'utf8' }).stdout;
    assert.match(said, /vitest \(script "test:e2e"\)/);
    assert.equal(said.trim().split(/[\n\u2028]/).filter((l) => l.startsWith('one test file')).length, 1);
  });
  test('a tsconfig.json with references is built, because it checks nothing otherwise', () => {
    const r = ask({ 'package.json': { scripts: { test: 'vitest' } }, 'pnpm-lock.yaml': '', 'tsconfig.json': { files: [], references: [{ path: './app' }] } });
    assert.deepEqual(r.commands.typecheck, { command: 'pnpm exec tsc --build', note: 'writes build output' });
  });
});

describe('what cannot be told is said, with exit 2', () => {
  const NPM = { 'package-lock.json': '{}' };
  const cases = {
    'two lockfiles': [{ 'package.json': { scripts: { test: 'vitest' } }, ...TSCONFIG, 'yarn.lock': '', 'pnpm-lock.yaml': '' }, /package manager: pnpm-lock\.yaml, yarn\.lock/],
    'a field against a lockfile': [{ 'package.json': { packageManager: 'yarn@4.0.0' }, ...TSCONFIG, 'package-lock.json': '{}' }, /package\.json says yarn, package-lock\.json/],
    'no lockfile and no field': [{ 'package.json': { scripts: { test: 'vitest' } }, ...TSCONFIG }, /package manager: no lockfile/],
    'Yarn without node_modules': [{ 'package.json': { scripts: { test: 'vitest' }, devDependencies: { typescript: '^5.9.0' } }, ...TSCONFIG, 'yarn.lock': '', '.pnp.cjs': '' }, /installed TypeScript version: .*package\.json asks for \^5\.9\.0/],
    'a test script that names no runner': [{ 'package.json': { scripts: { test: 'node scripts/test.mjs' }, devDependencies: { jest: '1' } }, ...TSCONFIG, ...NPM }, /names one this script knows/],
    'two runners': [{ 'package.json': { devDependencies: { jest: '1', vitest: '1' } }, ...TSCONFIG, ...NPM }, /vitest and jest are installed/],
    'no runner': [{ 'package.json': {}, ...TSCONFIG, ...NPM }, /no test script/],
    'no tsconfig.json': [{ 'package.json': { scripts: { test: 'vitest' } }, ...NPM }, /no tsconfig\.json/],
    'no package.json': [{}, /package\.json is not here/],
    'a package.json that is not JSON': [{ 'package.json': '{ nope' }, /not valid JSON/],
  };
  for (const [name, [files, reason]] of Object.entries(cases)) test(name, () => {
    const r = ask(files);
    assert.equal(r.code, 2);
    assert.match(r.unknown.join('\n'), reason);
  });
  test('Yarn without node_modules is not called "not installed"; a TypeScript above the package is found', () => {
    const said = (files, at = '.') => spawnSync(process.execPath, [SCRIPT], { cwd: path.join(tree(files), at), encoding: 'utf8' }).stdout;
    assert.doesNotMatch(said({ 'package.json': { packageManager: 'yarn@4.0.0' }, '.pnp.cjs': '' }), /not installed/);
    assert.match(said({ 'node_modules/typescript/package.json': { version: '5.9.3' }, 'a/package.json': { packageManager: 'npm@11.0.0' } }, 'a'), /TypeScript +5\.9\.3/);
  });
  test('a wrong argument; and asking changes nothing', () => {
    assert.equal(spawnSync(process.execPath, [SCRIPT, '--fix']).status, 2);
    const root = project({ 'package.json': { scripts: { test: 'vitest' } }, ...TSCONFIG });
    const before = snapshot(root);
    spawnSync(process.execPath, [SCRIPT], { cwd: root });
    assert.deepEqual(snapshot(root), before);
  });
});

describe('the line between typescript-engineer and angular-engineer', () => {
  test('is the nearest package.json, and the script says whose package it is', () => {
    const files = { 'package-lock.json': '{}', 'web/package.json': { dependencies: { '@angular/core': '1' }, scripts: { test: 'ng test' } }, 'libs/package.json': { scripts: { test: 'vitest' } }, 'libs/tsconfig.json': {} };
    assert.deepEqual([ask(files, 'web').angular, ask(files, 'libs').angular], [true, false]);
    const said = spawnSync(process.execPath, [SCRIPT], { cwd: path.join(project(files), 'web'), encoding: 'utf8' }).stdout;
    assert.match(said, /^Angular .*angular-engineer/);
  });
  test('each of the two hands over to the other', () => {
    assert.match(agent('typescript-engineer'), /`@angular\/core` \| `angular-engineer` \|/);
    assert.match(agent('angular-engineer'), /\| `typescript-engineer` \|/);
  });
});

describe('the routing set (form only: it has not been run)', () => {
  const text = fs.readFileSync(path.join(ROUTING, 'typescript.v1.jsonl'), 'utf8').replace(/\r\n/g, '\n');
  const rows = text.trim().split('\n').map((l) => JSON.parse(l));
  test('is the published one, with one expected agent that exists for each request', () => {
    const { 'typescript.v1.jsonl': pinned } = JSON.parse(fs.readFileSync(path.join(ROUTING, 'manifest.json'), 'utf8'));
    assert.equal(crypto.createHash('sha256').update(text).digest('hex'), pinned);
    assert.equal(new Set(rows.map((r) => r.id)).size, rows.length);
    assert.equal(new Set(rows.map((r) => r.prompt)).size, rows.length);
    for (const r of rows) assert.ok(fs.existsSync(path.join(PLUGIN, 'agents', `${r.expected}.md`)), `${r.id}: ${r.expected}`);
  });
  test('no request gives the answer away, and each group expects what its name says', () => {
    for (const r of rows) {
      assert.doesNotMatch(r.prompt, /-(?:engineer|architect|reviewer|guardian)\b/, r.id);
      if (r.group !== 'neighbour') assert.equal(r.expected, `${r.group}-engineer`, r.id);
      else assert.ok(!['typescript-engineer', 'angular-engineer'].includes(r.expected), r.id);
    }
    assert.deepEqual([...new Set(rows.map((r) => r.group))], ['typescript', 'angular', 'neighbour']);
  });
});
