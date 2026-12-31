/**
 * The Node.js and TypeScript pack (ROADMAP M46, checks C1 to C7), run through the command a person types,
 * so the data of the pack, its scripts and the engine are tested together. The compiler and the linter are
 * stand-ins that print what the real ones print: no test needs a package or a network.
 */
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

import { parseJsonc } from '../scripts/node-typescript/project.mjs';
import { cleanUp, cli, npmTool, project, snapshot, tree } from '../../emberdoor-core/test/stack-pack-helpers.mjs';

// The dated tables expire: the pack is judged on a day they are known to hold, not on the day the test runs.
const ON_THE_DAY = { EMBERDOOR_TODAY: '2026-12-31' };

const HERE = path.dirname(fileURLToPath(import.meta.url));
const PLUGINS = path.join(HERE, '..', '..');
const SCRIPT = path.join(HERE, '..', 'scripts', 'node-typescript', 'check.mjs');
after(cleanUp);

const NODE = { private: true, engines: { node: '24' } };
const typescript = (version) => ({ 'node_modules/typescript/package.json': { name: 'typescript', version } });

/** Run the whole pack; returns the exit code, one item by id and its findings. */
function pack(files, id, env = {}) {
  const root = project({ 'package.json': NODE, ...files });
  const r = cli(root, ['stacks', 'check', 'node-typescript', '--json', '--plugins-dir', PLUGINS], { ...ON_THE_DAY, ...env });
  const report = JSON.parse(r.out).packs[0];
  return { root, code: r.code, item: report.items.find((i) => i.id === id), findings: report.findings.filter((f) => f.id.startsWith(`node-typescript-${id}-`) && /^\d+$/.test(f.id.slice(`node-typescript-${id}-`.length))) };
}

/** Run one script check by itself. */
function script(name, files, at = '.') {
  const root = project(files);
  const r = spawnSync(process.execPath, [SCRIPT, name], { cwd: path.join(root, at), encoding: 'utf8', env: { ...process.env, ...ON_THE_DAY } });
  return { code: r.status, ...JSON.parse(r.stdout) };
}
const places = (r) => r.findings.map((f) => `${f.file}${f.line ? `:${f.line}` : ''}`);

describe('C1 and C2: the Node.js version comes from the dated table', () => {
  test('engines.node whose lowest version has ended', () => {
    const r = pack({ 'package.json': { ...NODE, engines: { node: '>=18' } } }, 'support');
    assert.deepEqual([r.code, r.findings[0].location.file], [1, 'package.json']);
    assert.match(r.findings[0].title, /Node\.js 18: support ended 2025-04-30/);
  });
  test('.nvmrc: an ended line is a finding, a supported one is clean, an alias cannot be told', () => {
    const bare = { private: true };
    const old = pack({ 'package.json': bare, '.nvmrc': '18\n' }, 'support');
    assert.deepEqual([old.code, old.findings[0].location.file], [1, '.nvmrc']);
    assert.deepEqual([pack({ 'package.json': bare, '.nvmrc': '24\n' }, 'support')].map((r) => [r.code, r.item.status]), [[0, 'clean']]);
    assert.equal(pack({ 'package.json': bare, '.nvmrc': 'lts/*\n' }, 'support').code, 2);
  });
});

describe('C3: lockfile', () => {
  const deps = { 'package.json': { ...NODE, dependencies: { a: '1' } } };
  test('through the pack: missing is 1, there is 0', () => {
    const r = pack(deps, 'lockfile');
    assert.deepEqual([r.code, r.item.status, r.findings.length], [1, 'findings', 1]);
    assert.equal(pack({ ...deps, 'package-lock.json': '{}' }, 'lockfile').code, 0);
  });
  test('every package manager, one further up in the repository, and no dependencies', () => {
    for (const lock of ['npm-shrinkwrap.json', 'pnpm-lock.yaml', 'yarn.lock', 'bun.lock', 'bun.lockb']) assert.equal(script('lockfile', { ...deps, [lock]: '' }).code, 0, lock);
    assert.equal(script('lockfile', { 'packages/a/package.json': deps['package.json'], 'yarn.lock': '' }, 'packages/a').code, 0);
    assert.equal(script('lockfile', { 'package.json': { dependencies: {} } }).code, 0);
  });
  test('a lockfile above the repository does not count; a package.json that cannot be read is 2', () => {
    const outer = tree({ 'yarn.lock': '', 'repo/.git/HEAD': '', 'repo/package.json': deps['package.json'] });
    assert.equal(spawnSync(process.execPath, [SCRIPT, 'lockfile'], { cwd: path.join(outer, 'repo') }).status, 1);
    assert.equal(script('lockfile', { 'package.json': '{ nope' }).code, 2);
  });
});

describe('C4: npm install in CI', () => {
  const ci = (run) => ({ '.github/workflows/ci.yml': `jobs:\n  a:\n    steps:\n      - run: ${run}\n` });
  test('found with its line, and marked as a pattern', () => {
    const r = pack(ci('npm install'), 'ci-install');
    assert.deepEqual([r.code, r.findings[0].location, r.findings[0].confidence], [1, { file: '.github/workflows/ci.yml', line: 4 }, 'medium']);
  });
  test('the forms that install the project, and the ones that do not', () => {
    for (const run of ['npm i', 'npm install --no-audit', 'npm install && npm test', '"npm install"', 'npm install --loglevel=error']) assert.equal(pack(ci(run), 'ci-install').item.status, 'findings', run);
    for (const run of ['npm ci', 'npm install -g pnpm', 'npm install --global pnpm', 'npm install some-tool', 'pnpm install', 'echo x # npm ci']) assert.equal(pack(ci(run), 'ci-install').item.status, 'review', run);
    assert.equal(pack({ '.github/workflows/ci.yml': '# npm install\n' }, 'ci-install').item.status, 'review');
  });
  test('no workflow: skipped', () => assert.equal(pack({}, 'ci-install').item.status, 'not-applicable'));
});

describe('C5: provenance', () => {
  const pkg = (over = {}) => ({ 'package.json': { name: 'a', version: '1.0.0', repository: 'x/a', ...over } });
  const flow = (text) => ({ '.github/workflows/release.yml': text });
  test('a step that publishes without it is a finding, with its line', () => {
    const r = script('provenance', { ...pkg(), ...flow('steps:\n  - run: npm publish\n') });
    assert.deepEqual([r.code, places(r)], [1, ['.github/workflows/release.yml:2']]);
  });
  test('asked for by flag, by environment, by publishConfig or by .npmrc', () => {
    const publish = flow('steps:\n  - run: npm publish\n');
    assert.equal(script('provenance', { ...pkg(), ...flow('  - run: npm publish --provenance --access public\n') }).code, 0);
    assert.equal(script('provenance', { ...pkg(), ...flow('env:\n  NPM_CONFIG_PROVENANCE: true\nrun: npm publish\n') }).code, 0);
    assert.equal(script('provenance', { ...pkg({ publishConfig: { provenance: true } }), ...publish }).code, 0);
    assert.equal(script('provenance', { ...pkg(), ...publish, '.npmrc': 'provenance=true\n' }).code, 0);
    assert.equal(script('provenance', { ...pkg({ publishConfig: { provenance: false } }), ...publish }).code, 1);
    assert.equal(script('provenance', { ...pkg(), ...flow('  - run: npm publish --provenance=false\n') }).code, 1);
  });
  test('no repository is a finding even with provenance', () => {
    const r = script('provenance', { 'package.json': { name: 'a', publishConfig: { provenance: true } } });
    assert.deepEqual([r.code, places(r)], [1, ['package.json']]);
  });
  test('trusted publishing, or a publication this repository does not show, cannot be told', () => {
    assert.equal(script('provenance', { ...pkg(), ...flow('permissions:\n  id-token: write\nrun: npm publish\n') }).code, 2);
    assert.equal(script('provenance', pkg({ publishConfig: { access: 'public' } })).code, 2);
  });
  test('a private package is clean; one nothing shows as published is for a person to confirm', () => {
    assert.deepEqual([script('provenance', pkg({ private: true }))].map((r) => [r.code, r.heuristic]), [[0, undefined]]);
    const quiet = script('provenance', { ...pkg(), ...flow('# - run: npm publish\n') });
    assert.deepEqual([quiet.code, quiet.heuristic], [0, true]);
  });
});

describe('C6: strict', () => {
  const ts = (options, rest = {}) => ({ 'tsconfig.json': JSON.stringify({ compilerOptions: options, ...rest }) });
  test('false is a finding with its line; comments and trailing commas are read', () => {
    const r = script('strict', { 'tsconfig.json': '{\n  // "strict": true\n  "compilerOptions": {\n    /* why */ "strict": false,\n  },\n}\n' });
    assert.deepEqual([r.code, places(r)], [1, ['tsconfig.json:4']]);
    assert.equal(script('strict', ts({ strict: true })).code, 0);
  });
  test('not set: it depends on the TypeScript that is installed', () => {
    assert.equal(script('strict', { ...ts({}), ...typescript('5.9.3') }).code, 1);
    assert.equal(script('strict', { ...ts({}), ...typescript('6.0.3') }).code, 0);
    assert.equal(script('strict', ts({})).code, 2);
  });
  test('extends is followed: a path, a list where the last wins, a package', () => {
    const base = { 'base.json': { compilerOptions: { strict: false } }, 'on.json': { compilerOptions: { strict: true } } };
    assert.deepEqual(places(script('strict', { ...base, ...ts({}, { extends: './base' }) })), ['base.json:3']);
    assert.equal(script('strict', { ...base, ...ts({}, { extends: ['./base.json', './on.json'] }) }).code, 0);
    assert.equal(script('strict', { ...base, ...ts({}, { extends: ['./on.json', './base.json'] }) }).code, 1);
    assert.equal(script('strict', { ...base, ...ts({ strict: true }, { extends: './base.json' }) }).code, 0);
    assert.equal(script('strict', { ...ts({}, { extends: '@x/conf' }), 'node_modules/@x/conf/tsconfig.json': { compilerOptions: { strict: true } } }).code, 0);
  });
  test('an extends chain that names a package without node_modules is 2, through the pack too', () => {
    const files = ts({}, { extends: './mid.json' });
    const r = pack({ ...files, 'mid.json': { extends: '@x/conf/strict.json' } }, 'strict');
    assert.deepEqual([r.code, r.item.status], [2, 'could-not-measure']);
    assert.match(r.item.why, /"extends" names @x\/conf\/strict\.json, which is not here: install the packages first/);
  });
  test('a circle ends', () => assert.equal(script('strict', { 'tsconfig.json': { extends: './a.json' }, 'a.json': { extends: './a.json' } }).code, 2));
  test('a file that only lists projects: those beside it are read, one elsewhere is named', () => {
    const list = (...paths) => ({ 'tsconfig.json': { files: [], references: paths.map((p) => ({ path: p })) } });
    const app = { 'tsconfig.app.json': { compilerOptions: { strict: false } } };
    assert.deepEqual(places(script('strict', { ...list('./tsconfig.app.json'), ...app })), ['tsconfig.app.json:3']);
    const r = script('strict', list('./packages/a'));
    assert.equal(r.code, 2);
    assert.match(r.unknown[0], /packages\/a: run this there too/);
  });
});

describe('C7: module format', () => {
  const files = (type, options) => ({ 'package.json': { type }, 'tsconfig.json': { compilerOptions: options } });
  test('ES modules with commonjs output is a finding; the matching pairs are not', () => {
    const r = script('module', files('module', { module: 'CommonJS' }));
    assert.deepEqual([r.code, places(r)], [1, ['tsconfig.json:3']]);
    assert.equal(script('module', files('module', { module: 'nodenext' })).code, 0);
    assert.equal(script('module', files('commonjs', { module: 'commonjs' })).code, 0);
  });
  test('nothing is emitted: no mismatch; module not set: cannot be told', () => {
    assert.equal(script('module', files('module', { module: 'commonjs', noEmit: true })).code, 0);
    assert.equal(script('module', files('module', {})).code, 2);
  });
});

describe('the compiler and the linter of the project', () => {
  const TSC = (lines, code) => npmTool('typescript', `if (!process.argv.includes('--noEmit')) process.exit(9);\nfor (const l of ${JSON.stringify(lines)}) console.log(l.replace('<here>', process.cwd()));\nprocess.exitCode = ${code};`, 'tsc');
  const config = { 'tsconfig.json': { compilerOptions: { strict: true } }, 'src/a.ts': '' };

  test('tsc: errors become findings with file and line, and the project is left as it was', () => {
    const files = { ...config, ...TSC(["src/a.ts(3,7): error TS2322: Type 'string' is not assignable to type 'number'.", '  more about it', '<here>/node_modules/typescript/lib/lib.d.ts', '<here>/src/a.ts'], 2) };
    const root = project({ 'package.json': NODE, ...files });
    const before = snapshot(root);
    const report = JSON.parse(cli(root, ['stacks', 'check', 'node-typescript', '--json', '--plugins-dir', PLUGINS], ON_THE_DAY).out).packs[0];
    const [f] = report.findings;
    assert.deepEqual([report.findings.length, f.location, f.severity], [1, { file: 'src/a.ts', line: 3 }, 'high']);
    assert.match(f.title, /^TS2322: Type 'string'/);
    assert.deepEqual(snapshot(root), before);
  });
  test('tsc: clean only when it looked at a file of the project', () => {
    assert.equal(pack({ ...config, ...TSC(['<here>/src/a.ts'], 0) }, 'tsc').code, 0);
    assert.equal(pack({ ...config, ...TSC(['<here>/node_modules/typescript/lib/lib.d.ts'], 0) }, 'tsc').code, 2);
    assert.match(pack({ ...config, ...TSC(["error TS18003: No inputs were found in config file 'tsconfig.json'."], 2) }, 'tsc').item.why, /TS18003/);
  });
  test('tsc is not installed: could not measure, and no finding is made up', () => {
    const r = pack(config, 'tsc');
    assert.deepEqual([r.code, r.findings.length], [2, 0]);
    assert.match(r.item.why, /typescript is not in node_modules/);
  });
  test('a tsconfig.json that only lists projects: each one beside it is compiled', () => {
    const files = { 'tsconfig.json': '{ "files": [], "references": [{ "path": "./tsconfig.app.json" }] }', 'tsconfig.app.json': { compilerOptions: { strict: true } }, 'src/a.ts': '', ...TSC(['<here>/src/a.ts'], 0) };
    assert.deepEqual([pack(files, 'tsc').item.status, pack(files, 'tsc-parts').item.status], ['not-applicable', 'clean']);
  });
  test('eslint: runs only where it is configured; its two severities', () => {
    const out = [{ filePath: '<here>/src/a.js', messages: [{ ruleId: 'no-undef', severity: 2, message: 'x', line: 1 }, { ruleId: 'no-unused-vars', severity: 1, message: 'y', line: 2 }] }];
    const eslint = npmTool('eslint', `console.log(${JSON.stringify(JSON.stringify(out))}.replace('<here>', process.cwd().replaceAll('\\\\', '/'))); process.exitCode = 1;`);
    assert.equal(pack(eslint, 'eslint').item.status, 'not-applicable');
    const r = pack({ ...eslint, 'eslint.config.js': '' }, 'eslint');
    assert.deepEqual(r.findings.map((f) => [f.location.file, f.location.line, f.severity]), [['src/a.js', 1, 'medium'], ['src/a.js', 2, 'low']]);
  });
});

test('a project with nothing wrong exits 0, and says what is left to a reader', () => {
  const root = project({ 'package.json': NODE });
  const r = cli(root, ['stacks', 'check', 'node-typescript', '--plugins-dir', PLUGINS], ON_THE_DAY);
  assert.equal(r.code, 0, r.out + r.err);
  assert.match(r.out, /Not looked at by any tool, 6 to read/);
});

describe('reading tsconfig.json, which may hold comments and trailing commas', () => {
  test('comments and trailing commas are left out, and a comment or a string that never ends is an error', () => {
    assert.deepEqual(parseJsonc('{ "a": [1, /* b **//* c */ // d\n ], "e": "/* f", /**/ }'), { a: [1], e: '/* f' });
    for (const text of ['{ "a": 1 } /* g', '{ "a": 1 } /*/', '{ "a": "h }']) assert.throws(() => parseJsonc(text), SyntaxError, text);
  });

  test('the time to read a text grows no faster than the text', () => {
    const cost = (text) => {
      const from = process.cpuUsage();
      try { parseJsonc(text); } catch (e) { assert.ok(e instanceof SyntaxError, String(e)); }
      return process.cpuUsage(from).user;
    };
    // The clock of the processor may move in steps of 16 ms (Windows), so a short text can cost 0. One second of
    // room hides no fast growing reader: on the long texts below, that one needs far more.
    const ROOM = 1_000_000;
    // A short ladder first, so that a fast growing reader fails here and does not run for hours.
    const comments = (n) => `[1,${'/*a*//*b*/'.repeat(n)}x`;
    const base = cost(comments(8));
    for (let n = 10; n <= 26; n += 2) assert.ok(cost(comments(n)) < 8 * base + ROOM, `${n} pairs of comments`);
    for (const shape of [comments, (n) => `[${'/*x'.repeat(n)}`, (n) => `["${'\\"'.repeat(n)}`, (n) => ',/*x'.repeat(n)]) {
      const [small, large] = [cost(shape(20_000)), cost(shape(80_000))];
      assert.ok(large < 8 * small + ROOM, `${shape(1)}: ${small} then ${large} microseconds`);
    }
  });
});
