// The in-process pack.v2 check kinds (ROADMAP M12, §4.7): glob, regex and json-path run through the
// M11 runner and produce check-result.v1. They yield evidence, never a verdict on a control, and a
// check that infers "absent, therefore clean" is review, never pass (§2.3).
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { runCheck, checkResultProblems } from '../lib/checks.mjs';
import { globToRegExp, parseJsonPath, confineTarget, specProblem, MAX_WALK } from '../lib/check-kinds.mjs';
import { validate, loadSchema } from '../lib/emberdoor.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA_DIR = path.join(HERE, '..', 'schemas');
const temps = [];
after(() => { for (const d of temps) fs.rmSync(d, { recursive: true, force: true }); });

/** A throwaway project with the given files (relative path -> content). */
function project(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'check-kinds-'));
  temps.push(dir);
  for (const [rel, body] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), body);
  }
  return dir;
}

const run = (dir, spec) => runCheck({ plugin: 'emberdoor-fixture', checkId: 'probe', ...spec }, { pluginDir: dir, cwd: dir });

function wellFormed(r) {
  const loaded = loadSchema('check-result.v1', SCHEMA_DIR);
  assert.deepEqual(validate(loaded.schema, r, { schemaDir: loaded.dir }), []);
  assert.deepEqual(checkResultProblems(r), []);
}

const dir = project({
  'docs/policy.md': 'Policy\r\nowner: security\r\n',
  'docs/nested/deep/note.mdx': 'note\n',
  'src/app.js': 'const token = process.env.TOKEN;\n',
  'node_modules/pkg/policy.md': 'ignored\n',
  'package.json': '\uFEFF{"license":"Apache-2.0","engines":{"node":">=22"},"files":["lib"]}',
  'broken.json': '{ not json',
});

describe('glob', () => {
  test('present and found -> pass, with each matched file as evidence', async () => {
    const r = await run(dir, { kind: 'glob', target: 'docs/**/*.{md,mdx}' });
    assert.equal(r.status, 'pass');
    assert.deepEqual(r.evidence.filter((e) => e.kind === 'file').map((e) => e.ref), ['docs/nested/deep/note.mdx', 'docs/policy.md']);
    wellFormed(r);
  });

  test('present and not found -> fail', async () => {
    const r = await run(dir, { kind: 'glob', target: 'SECURITY.md' });
    assert.equal(r.status, 'fail');
    wellFormed(r);
  });

  test('expect absent and nothing found -> review (heuristic), never pass', async () => {
    const r = await run(dir, { kind: 'glob', target: '**/*.pem', expect: 'absent' });
    assert.equal(r.status, 'review');
    assert.equal(r.reason, 'heuristic');
    assert.equal(r.heuristic, true);
    wellFormed(r);
  });

  test('expect absent and found -> fail', async () => {
    const r = await run(dir, { kind: 'glob', target: 'src/*.js', expect: 'absent' });
    assert.equal(r.status, 'fail');
    wellFormed(r);
  });

  test('node_modules is never walked', async () => {
    const r = await run(dir, { kind: 'glob', target: '**/policy.md' });
    assert.deepEqual(r.evidence.filter((e) => e.kind === 'file').map((e) => e.ref), ['docs/policy.md']);
  });

  test('a missing project root -> could-not-measure exit-2', async () => {
    const r = await runCheck({ plugin: 'emberdoor-fixture', checkId: 'probe', kind: 'glob', target: '*.md' }, { pluginDir: dir, cwd: path.join(dir, 'absent') });
    assert.equal(r.status, 'could-not-measure');
    assert.equal(r.reason, 'exit-2');
    wellFormed(r);
  });

  test(`a walk past ${MAX_WALK} entries is output-overflow, never a partial pass`, async () => {
    const big = project({});
    for (let i = 0; i <= MAX_WALK; i += 1) fs.writeFileSync(path.join(big, `f${i}`), '');
    const r = await run(big, { kind: 'glob', target: '**/*.md' });
    assert.equal(r.status, 'could-not-measure');
    assert.equal(r.reason, 'output-overflow');
    wellFormed(r);
  });
});

describe('regex', () => {
  test('a match is pass, and the evidence names file:line after CRLF normalisation', async () => {
    const r = await run(dir, { kind: 'regex', target: 'docs/*.md', pattern: '^owner:\\s*\\w+', flags: 'm' });
    assert.equal(r.status, 'pass');
    const hit = r.evidence.find((e) => e.kind === 'file');
    assert.equal(hit.ref, 'docs/policy.md:2');
    assert.equal(hit.excerpt, 'owner: security');
    wellFormed(r);
  });

  test('no match -> fail; expect absent with no match -> review', async () => {
    assert.equal((await run(dir, { kind: 'regex', target: 'src/*.js', pattern: 'eval\\(' })).status, 'fail');
    const r = await run(dir, { kind: 'regex', target: 'src/*.js', pattern: 'eval\\(', expect: 'absent' });
    assert.equal(r.status, 'review');
    wellFormed(r);
  });

  test('no file matches the target -> could-not-measure, not fail', async () => {
    const r = await run(dir, { kind: 'regex', target: 'missing/*.txt', pattern: 'x' });
    assert.equal(r.status, 'could-not-measure');
    assert.match(r.reasonDetail, /no file matches/);
    wellFormed(r);
  });

  test('a pattern that does not compile, or a g flag, is invalid-spec', async () => {
    for (const extra of [{ pattern: '(' }, { pattern: 'x', flags: 'g' }]) {
      const r = await run(dir, { kind: 'regex', target: 'src/*.js', ...extra });
      assert.equal(r.reason, 'invalid-spec');
      wellFormed(r);
    }
  });
});

describe('json-path', () => {
  test('present -> pass, with the value as the excerpt (BOM tolerated)', async () => {
    const r = await run(dir, { kind: 'json-path', target: 'package.json', path: '$.engines.node' });
    assert.equal(r.status, 'pass');
    assert.equal(r.evidence.find((e) => e.kind === 'file').excerpt, '">=22"');
    wellFormed(r);
  });

  test('equals compares the value; a different value is fail', async () => {
    assert.equal((await run(dir, { kind: 'json-path', target: 'package.json', path: "$['license']", equals: 'Apache-2.0' })).status, 'pass');
    assert.equal((await run(dir, { kind: 'json-path', target: 'package.json', path: '$.license', equals: 'MIT' })).status, 'fail');
    assert.equal((await run(dir, { kind: 'json-path', target: 'package.json', path: '$.files[0]', equals: 'lib' })).status, 'pass');
  });

  test('absent key -> fail; expect absent on an absent key -> review', async () => {
    assert.equal((await run(dir, { kind: 'json-path', target: 'package.json', path: '$.private' })).status, 'fail');
    assert.equal((await run(dir, { kind: 'json-path', target: 'package.json', path: '$.private', expect: 'absent' })).status, 'review');
  });

  test('a missing or unparseable file -> could-not-measure exit-2', async () => {
    for (const target of ['nope.json', 'broken.json']) {
      const r = await run(dir, { kind: 'json-path', target, path: '$.a' });
      assert.equal(r.status, 'could-not-measure');
      assert.equal(r.reason, 'exit-2');
      wellFormed(r);
    }
  });
});

describe('confinement and the spec subset', () => {
  for (const target of ['../outside.json', '/etc/passwd', 'C:\\x.json', 'a/../../b', '']) {
    test(`target ${JSON.stringify(target)} is invalid-spec`, async () => {
      const r = await run(dir, { kind: 'json-path', target, path: '$.a' });
      assert.equal(r.reason, 'invalid-spec');
      wellFormed(r);
    });
  }

  test('glob dialect', () => {
    assert.ok(globToRegExp('**/*.md').test('a/b/c.md'));
    assert.ok(globToRegExp('**/*.md').test('c.md'));
    assert.ok(!globToRegExp('*.md').test('a/c.md'));
    assert.ok(globToRegExp('docs/**').test('docs/a/b'));
    assert.ok(globToRegExp('a?.{js,mjs}').test('ab.mjs'));
    assert.ok(!globToRegExp('a.js').test('aXjs'));
  });

  test('json-path subset', () => {
    assert.deepEqual(parseJsonPath('$.a.b[2]["c d"]'), ['a', 'b', 2, 'c d']);
    assert.deepEqual(parseJsonPath('$'), []);
    for (const bad of ['a.b', '$..a', '$.a[*]', '$[?(@.a)]', 42]) assert.equal(parseJsonPath(bad), null);
  });

  test('confineTarget normalises and refuses escapes', () => {
    assert.equal(confineTarget('./docs\\a.md'), 'docs/a.md');
    assert.equal(confineTarget('..'), null);
  });

  test('specProblem keeps per-kind fields on their kind', () => {
    assert.match(specProblem({ kind: 'glob', target: 'a', pattern: 'x' }), /belong to regex/);
    assert.match(specProblem({ kind: 'regex', target: 'a', pattern: 'x', path: '$.a' }), /belong to json-path/);
    assert.match(specProblem({ kind: 'json-path', target: '*.json', path: '$.a' }), /one file/);
    assert.match(specProblem({ kind: 'json-path', target: 'a.json', path: '$.a', equals: 1, expect: 'absent' }), /cannot be combined/);
    assert.match(specProblem({ kind: 'glob', target: 'a', expect: 'maybe' }), /expect must be/);
    assert.equal(specProblem({ kind: 'glob', target: 'a/*.md' }), null);
  });
});
