// The check runner (ROADMAP M11, §2.3, §4.7): exit 0 is pass, 1 is fail, 2 is could-not-measure,
// and every other ending — another code, a crash, a timeout, a signal, a spawn error — is
// could-not-measure with a reason. Never pass.
//
// Every check script is written into a throwaway plugin directory at test time. None is committed:
// CI runs `node --check` on every .mjs in the tree, and a deliberately broken fixture would fail it.
import './fixtures/own-home.mjs';
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  runCheck, runChecks, classifyExit, checkResultProblems, writeCheckResult, resultPath,
  CRASH_EXIT_CODE, CRASH_MARKER, RUNNER_NAME, runnerVersion,
} from '../lib/checks.mjs';
import { validate, loadSchema } from '../lib/emberdoor.mjs';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SCHEMA_DIR = path.join(HERE, '..', 'schemas');
const CORE_MANIFEST = path.join(HERE, '..', '.claude-plugin', 'plugin.json');

const temps = [];
after(() => { for (const d of temps) fs.rmSync(d, { recursive: true, force: true }); });
const tmp = (prefix) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), prefix)); temps.push(d); return d; };

/** A throwaway plugin with the given scripts/<name>.mjs bodies. */
function plugin(scripts) {
  const dir = tmp('check-plugin-');
  fs.mkdirSync(path.join(dir, 'scripts'));
  for (const [name, body] of Object.entries(scripts)) fs.writeFileSync(path.join(dir, 'scripts', name), body);
  return dir;
}

const schemaErrors = (doc) => {
  const loaded = loadSchema('check-result.v1', SCHEMA_DIR);
  return validate(loaded.schema, doc, { schemaDir: loaded.dir });
};

/** A clock that advances 25 ms per reading, so durations are deterministic. */
function clock(start = Date.parse('2026-11-30T10:00:00.000Z')) {
  let t = start;
  return () => { const d = new Date(t); t += 25; return d; };
}

const run = (dir, script, extra = {}) => runCheck(
  { plugin: 'emberdoor-fixture', checkId: 'probe', kind: 'script', target: `scripts/${script}`, ...extra.spec },
  { pluginDir: dir, cwd: dir, now: clock(), ...extra.opts },
);

/** Every result the runner returns is a valid contract instance that obeys the cross-field rules. */
function assertWellFormed(r) {
  assert.deepEqual(schemaErrors(r), [], 'runner output must validate against check-result.v1');
  assert.deepEqual(checkResultProblems(r), [], 'runner output must obey the status/exitCode/reason rules');
}

describe('the three exit codes', () => {
  const dir = plugin({
    'clean.mjs': "process.stdout.write('clean: 3 files measured\\n');\n",
    'violations.mjs': "console.log('2 violations'); process.exit(1);\n",
    'cannot.mjs': "console.error('input missing'); process.exit(2);\n",
  });

  test('exit 0 -> pass, reason null', async () => {
    const r = await run(dir, 'clean.mjs');
    assert.equal(r.status, 'pass');
    assert.equal(r.exitCode, 0);
    assert.equal(r.reason, null);
    assertWellFormed(r);
  });

  test('exit 1 -> fail, reason null', async () => {
    const r = await run(dir, 'violations.mjs');
    assert.equal(r.status, 'fail');
    assert.equal(r.exitCode, 1);
    assert.equal(r.reason, null);
    assertWellFormed(r);
  });

  test('EXIT CRITERION: exit 2 -> could-not-measure, never pass', async () => {
    const r = await run(dir, 'cannot.mjs');
    assert.equal(r.status, 'could-not-measure');
    assert.notEqual(r.status, 'pass');
    assert.equal(r.exitCode, 2);
    assert.equal(r.reason, 'exit-2');
    assertWellFormed(r);
  });
});

describe('heuristic checks: exit 0 is review, never pass (ROADMAP §2.3)', () => {
  const dir = plugin({
    'clean.mjs': "process.stdout.write('looks clean\\n');\n",
    'violations.mjs': 'process.exit(1);\n',
    'cannot.mjs': 'process.exit(2);\n',
    'declares.mjs': "process.stdout.write(JSON.stringify({ heuristic: true, findings: [] }) + '\\n');\n",
    'declares-false.mjs': "process.stdout.write(JSON.stringify({ heuristic: false }));\n",
    'not-json.mjs': "process.stdout.write('{ heuristic: true');\n",
  });

  test('marked heuristic in its spec: exit 0 -> review, reason heuristic', async () => {
    const r = await run(dir, 'clean.mjs', { spec: { heuristic: true } });
    assert.equal(r.status, 'review');
    assert.equal(r.exitCode, 0);
    assert.equal(r.reason, 'heuristic');
    assert.equal(r.heuristic, true);
    assertWellFormed(r);
  });

  test('declared heuristic in its JSON stdout: exit 0 -> review', async () => {
    const r = await run(dir, 'declares.mjs');
    assert.equal(r.status, 'review');
    assert.equal(r.heuristic, true);
    assertWellFormed(r);
  });

  test('a heuristic check exiting 1 is fail, and exiting 2 is could-not-measure', async () => {
    assert.equal((await run(dir, 'violations.mjs', { spec: { heuristic: true } })).status, 'fail');
    const cnm = await run(dir, 'cannot.mjs', { spec: { heuristic: true } });
    assert.equal(cnm.status, 'could-not-measure');
    assert.equal(cnm.reason, 'exit-2');
  });

  test('stdout cannot downgrade a heuristic spec to pass', async () => {
    const r = await run(dir, 'declares-false.mjs', { spec: { heuristic: true } });
    assert.equal(r.status, 'review');
  });

  test('not heuristic: exit 0 stays pass, and non-JSON stdout is not a declaration', async () => {
    assert.equal((await run(dir, 'clean.mjs')).status, 'pass');
    assert.equal((await run(dir, 'declares-false.mjs')).status, 'pass');
    const r = await run(dir, 'not-json.mjs');
    assert.equal(r.status, 'pass');
    assert.equal(r.heuristic, false);
  });

  test('a heuristic flag that is not a boolean -> invalid-spec', async () => {
    const r = await run(dir, 'clean.mjs', { spec: { heuristic: 'yes' } });
    assert.equal(r.reason, 'invalid-spec');
    assertWellFormed(r);
  });

  test('classifyExit: no input with heuristic set ever yields pass', () => {
    for (let code = -2; code <= 256; code += 1) {
      assert.notEqual(classifyExit({ code, heuristic: true }).status, 'pass', `exit ${code}`);
    }
    for (const ending of [{ code: null, signal: 'SIGTERM', timedOut: true }, { overflow: true }, { spawnError: 'ENOENT' }]) {
      assert.notEqual(classifyExit({ ...ending, heuristic: true }).status, 'pass');
    }
  });
});

describe('every other ending is could-not-measure with a reason', () => {
  test('another exit code (3) -> unexpected-exit-code', async () => {
    const r = await run(plugin({ 'three.mjs': 'process.exit(3);\n' }), 'three.mjs');
    assert.equal(r.status, 'could-not-measure');
    assert.equal(r.exitCode, 3);
    assert.equal(r.reason, 'unexpected-exit-code');
    assertWellFormed(r);
  });

  test(`an uncaught throw is a crash, not "violations found", although Node would exit 1`, async () => {
    const r = await run(plugin({ 'throws.mjs': "throw new Error('boom');\n" }), 'throws.mjs');
    assert.equal(r.status, 'could-not-measure');
    assert.equal(r.reason, 'crash');
    assert.equal(r.exitCode, CRASH_EXIT_CODE);
    assert.ok(r.evidence.some((e) => e.kind === 'stderr' && e.excerpt.includes('boom')), JSON.stringify(r.evidence));
    assertWellFormed(r);
  });

  test('an unhandled rejection is a crash', async () => {
    const r = await run(plugin({ 'rejects.mjs': "Promise.reject(new Error('late'));\n" }), 'rejects.mjs');
    assert.equal(r.reason, 'crash');
    assertWellFormed(r);
  });

  test('a syntax error in the check is a crash', async () => {
    const r = await run(plugin({ 'broken.mjs': 'const x = ;\n' }), 'broken.mjs');
    assert.equal(r.status, 'could-not-measure');
    assert.equal(r.reason, 'crash');
    assertWellFormed(r);
  });

  test('exit 70 without the crash marker is an unexpected exit code, not a crash', async () => {
    const r = await run(plugin({ 'seventy.mjs': `process.exit(${CRASH_EXIT_CODE});\n` }), 'seventy.mjs');
    assert.equal(r.reason, 'unexpected-exit-code');
    assertWellFormed(r);
  });

  test('a check that outlives its timeout -> timeout, exitCode null', async () => {
    const r = await run(plugin({ 'hangs.mjs': 'setInterval(() => {}, 1000);\n' }), 'hangs.mjs', { opts: { timeoutMs: 400 } });
    assert.equal(r.status, 'could-not-measure');
    assert.equal(r.reason, 'timeout');
    assert.equal(r.exitCode, null);
    assert.equal(r.timeoutMs, 400);
    assertWellFormed(r);
  });

  test('a check killed by a signal -> signal', { skip: process.platform === 'win32' && 'POSIX signals' }, async () => {
    const r = await run(plugin({ 'killed.mjs': "process.kill(process.pid, 'SIGKILL');\n" }), 'killed.mjs');
    assert.equal(r.status, 'could-not-measure');
    assert.equal(r.reason, 'signal');
    assert.equal(r.signal, 'SIGKILL');
    assert.equal(r.exitCode, null);
    assertWellFormed(r);
  });

  test('output past the buffer limit -> output-overflow', async () => {
    const r = await run(plugin({ 'loud.mjs': "process.stdout.write('x'.repeat(4096)); process.exit(0);\n" }), 'loud.mjs', { opts: { maxBuffer: 1024 } });
    assert.equal(r.status, 'could-not-measure');
    assert.equal(r.reason, 'output-overflow');
    assertWellFormed(r);
  });

  test('a working directory that does not exist -> spawn-error', async () => {
    const dir = plugin({ 'clean.mjs': '\n' });
    const r = await run(dir, 'clean.mjs', { opts: { cwd: path.join(dir, 'no-such-dir') } });
    assert.equal(r.status, 'could-not-measure');
    assert.equal(r.reason, 'spawn-error');
    assert.equal(r.exitCode, null);
    assertWellFormed(r);
  });

  test('a script that does not exist -> script-missing, and nothing is spawned', async () => {
    const r = await run(plugin({}), 'deleted.mjs');
    assert.equal(r.status, 'could-not-measure');
    assert.equal(r.reason, 'script-missing');
    assert.equal(r.exitCode, null);
    assert.ok(!r.evidence.some((e) => e.kind === 'stdout'));
    assertWellFormed(r);
  });

  test('a target that is a directory -> script-missing', async () => {
    const dir = plugin({});
    fs.mkdirSync(path.join(dir, 'scripts', 'dir.mjs'));
    const r = await run(dir, 'dir.mjs');
    assert.equal(r.reason, 'script-missing');
    assertWellFormed(r);
  });
});

describe('the spec is checked before anything runs', () => {
  const dir = plugin({ 'clean.mjs': '\n' });

  // M12: the three pack.v2 kinds run in process. A spec they cannot run (here: a regex with no
  // pattern, a json-path with no path) is invalid-spec, never unsupported-kind and never pass.
  for (const kind of ['regex', 'json-path']) {
    test(`pack.v2 kind "${kind}" without its required field -> invalid-spec`, async () => {
      const r = await run(dir, 'clean.mjs', { spec: { kind } });
      assert.equal(r.status, 'could-not-measure');
      assert.equal(r.reason, 'invalid-spec');
      assert.equal(r.kind, kind);
      assertWellFormed(r);
    });
  }

  test('pack.v2 kind "glob" runs in process: the script file it names is matched, not executed', async () => {
    const r = await run(dir, 'clean.mjs', { spec: { kind: 'glob' } });
    assert.equal(r.status, 'pass');
    assert.equal(r.kind, 'glob');
    assert.ok(r.evidence.some((e) => e.kind === 'file' && e.ref === 'scripts/clean.mjs'));
    assertWellFormed(r);
  });

  test('an unknown kind is invalid-spec, and the result still names a schema-legal kind', async () => {
    const r = await run(dir, 'clean.mjs', { spec: { kind: 'shell' } });
    assert.equal(r.reason, 'invalid-spec');
    assertWellFormed(r);
  });

  for (const [label, target] of [
    ['escapes the plugin with ..', '../outside.mjs'],
    ['is absolute', path.join(dir, 'scripts', 'clean.mjs')],
    ['is not a JavaScript file', 'scripts/clean.sh'],
    ['is empty', ''],
  ]) {
    test(`a target that ${label} -> invalid-spec, nothing spawned`, async () => {
      const r = await run(dir, 'clean.mjs', { spec: { target } });
      assert.equal(r.status, 'could-not-measure');
      assert.equal(r.reason, 'invalid-spec');
      assertWellFormed(r);
    });
  }

  test('a non-string argument -> invalid-spec', async () => {
    const r = await run(dir, 'clean.mjs', { spec: { args: ['--json', 7] } });
    assert.equal(r.reason, 'invalid-spec');
    assertWellFormed(r);
  });

  test('a plugin or check id that cannot appear in a contract is a programming error', async () => {
    await assert.rejects(run(dir, 'clean.mjs', { spec: { checkId: 'Bad Id' } }), /checkId/);
    await assert.rejects(run(dir, 'clean.mjs', { spec: { plugin: '../core' } }), /plugin/);
    await assert.rejects(runCheck({ plugin: 'p', checkId: 'c', kind: 'script', target: 'scripts/x.mjs' }, {}), /pluginDir/);
  });
});

describe('arguments travel as argv, never through a shell', () => {
  test('metacharacters arrive verbatim and run nothing', async () => {
    const dir = plugin({ 'echo.mjs': 'process.stdout.write(JSON.stringify(process.argv.slice(2)));\n' });
    const marker = path.join(dir, 'pwned');
    const args = ['a b', '$(touch pwned)', '; touch pwned', '"quoted"', '%PATH%', '&&', '|'];
    const r = await run(dir, 'echo.mjs', { spec: { args } });
    assert.equal(r.status, 'pass');
    const stdout = r.evidence.find((e) => e.kind === 'stdout');
    assert.deepEqual(JSON.parse(stdout.excerpt), args);
    assert.equal(fs.existsSync(marker), false);
    assert.deepEqual(r.args, args);
  });
});

describe('evidence, timestamps and identity', () => {
  test('the command, the stdout tail and the stderr tail are recorded, each excerpt at most 600 characters', async () => {
    const dir = plugin({ 'both.mjs': "process.stdout.write('o'.repeat(2000) + 'END'); process.stderr.write('warned'); process.exit(1);\n" });
    const r = await run(dir, 'both.mjs', { spec: { args: ['--json'] } });
    const cmd = r.evidence.find((e) => e.kind === 'command');
    assert.equal(cmd.ref, 'node scripts/both.mjs --json');
    const out = r.evidence.find((e) => e.kind === 'stdout');
    assert.ok(out.excerpt.length <= 600);
    assert.ok(out.excerpt.endsWith('END'), 'the tail is kept, because the verdict line comes last');
    assert.equal(r.evidence.find((e) => e.kind === 'stderr').excerpt, 'warned');
    assertWellFormed(r);
  });

  test('empty streams leave no stdout or stderr evidence', async () => {
    const r = await run(plugin({ 'quiet.mjs': '\n' }), 'quiet.mjs');
    assert.deepEqual(r.evidence.map((e) => e.kind), ['command']);
  });

  test('the clock is injectable: startedAt, finishedAt and durationMs come from it', async () => {
    const r = await run(plugin({ 'quiet.mjs': '\n' }), 'quiet.mjs');
    assert.equal(r.startedAt, '2026-11-30T10:00:00.000Z');
    assert.equal(r.finishedAt, '2026-11-30T10:00:00.025Z');
    assert.equal(r.durationMs, 25);
  });

  test('tool names the runner and carries the version of the emberdoor-core manifest, read, not typed', async () => {
    const r = await run(plugin({ 'quiet.mjs': '\n' }), 'quiet.mjs');
    const manifest = JSON.parse(fs.readFileSync(CORE_MANIFEST, 'utf8'));
    assert.deepEqual(r.tool, { name: RUNNER_NAME, version: manifest.version });
    assert.equal(runnerVersion(), manifest.version);
    assert.equal(runnerVersion(path.join(tmp('no-manifest-'), 'plugin.json')), 'unknown');
    assert.deepEqual(r.runtime, { node: process.version, platform: process.platform });
    assert.equal(r.producedBy, RUNNER_NAME);
  });

  test('a caller can name itself as the producer', async () => {
    const r = await run(plugin({ 'quiet.mjs': '\n' }), 'quiet.mjs', { opts: { producedBy: 'compliance-engine' } });
    assert.equal(r.producedBy, 'compliance-engine');
  });

  test('the result is a fresh object each run; the spec passed in is not mutated', async () => {
    const dir = plugin({ 'quiet.mjs': '\n' });
    const spec = Object.freeze({ plugin: 'emberdoor-fixture', checkId: 'probe', kind: 'script', target: 'scripts/quiet.mjs', args: Object.freeze(['a']) });
    const a = await runCheck(spec, { pluginDir: dir, cwd: dir });
    const b = await runCheck(spec, { pluginDir: dir, cwd: dir });
    assert.notEqual(a, b);
    assert.notEqual(a.args, spec.args);
  });

  test('runChecks runs a list in order and returns one result per spec', async () => {
    const dir = plugin({ 'clean.mjs': '\n', 'cannot.mjs': 'process.exit(2);\n' });
    const specs = [
      { plugin: 'emberdoor-fixture', checkId: 'one', kind: 'script', target: 'scripts/clean.mjs' },
      { plugin: 'emberdoor-fixture', checkId: 'two', kind: 'script', target: 'scripts/cannot.mjs' },
    ];
    const results = await runChecks(specs, { pluginDir: dir, cwd: dir });
    assert.deepEqual(results.map((r) => [r.checkId, r.status]), [['one', 'pass'], ['two', 'could-not-measure']]);
  });
});

describe('classifyExit: the mapping as a pure function', () => {
  const cases = [
    [{ code: 0 }, 'pass', null],
    [{ code: 0, heuristic: true }, 'review', 'heuristic'],
    [{ code: 1 }, 'fail', null],
    [{ code: 2 }, 'could-not-measure', 'exit-2'],
    [{ code: 255 }, 'could-not-measure', 'unexpected-exit-code'],
    [{ code: -1 }, 'could-not-measure', 'unexpected-exit-code'],
    [{ code: CRASH_EXIT_CODE, stderr: `x\n${CRASH_MARKER} Error: y` }, 'could-not-measure', 'crash'],
    [{ code: null, signal: 'SIGTERM', timedOut: true }, 'could-not-measure', 'timeout'],
    [{ code: null, signal: 'SIGSEGV' }, 'could-not-measure', 'signal'],
    [{ code: null, signal: null }, 'could-not-measure', 'signal'],
    [{ code: null, overflow: true }, 'could-not-measure', 'output-overflow'],
    [{ code: null, spawnError: 'EACCES' }, 'could-not-measure', 'spawn-error'],
  ];
  for (const [input, status, reason] of cases) {
    test(`${JSON.stringify(input)} -> ${status}${reason ? ` (${reason})` : ''}`, () => {
      const c = classifyExit(input);
      assert.equal(c.status, status);
      assert.equal(c.reason, reason);
      if (reason) assert.ok(c.reasonDetail.length > 0);
    });
  }

  test('no exit code other than 0 is ever pass', () => {
    for (let code = -2; code <= 256; code += 1) {
      if (code === 0) continue;
      assert.notEqual(classifyExit({ code }).status, 'pass', `exit ${code}`);
    }
  });
});

describe('checkResultProblems: the rules the schema subset cannot express', () => {
  const base = {
    schema: 'check-result.v1', producedBy: RUNNER_NAME, checkId: 'c', plugin: 'p', kind: 'script',
    target: 'scripts/c.mjs', evidence: [], startedAt: '2026-11-30T10:00:00Z', finishedAt: '2026-11-30T10:00:01Z',
    durationMs: 1000, tool: { name: RUNNER_NAME, version: '0.0.0' },
  };
  const ok = [
    { status: 'pass', exitCode: 0, reason: null },
    { status: 'review', exitCode: 0, reason: 'heuristic' },
    { status: 'fail', exitCode: 1, reason: null },
    { status: 'could-not-measure', exitCode: 2, reason: 'exit-2' },
    { status: 'could-not-measure', exitCode: null, reason: 'timeout' },
    { status: 'could-not-measure', exitCode: 9, reason: 'unexpected-exit-code' },
  ];
  for (const fields of ok) {
    test(`consistent: ${JSON.stringify(fields)}`, () => {
      assert.deepEqual(checkResultProblems({ ...base, ...fields }), []);
      assert.deepEqual(schemaErrors({ ...base, ...fields }), []);
    });
  }
  const bad = [
    [{ status: 'pass', exitCode: 2, reason: null }, /pass requires exitCode 0/],
    [{ status: 'pass', exitCode: 0, reason: 'exit-2' }, /reason must be null/],
    [{ status: 'pass', exitCode: null, reason: null }, /pass requires exitCode 0/],
    [{ status: 'fail', exitCode: 0, reason: null }, /fail requires exitCode 1/],
    [{ status: 'review', exitCode: 1, reason: 'heuristic' }, /review requires exitCode 0/],
    [{ status: 'review', exitCode: 0, reason: null }, /review requires reason heuristic/],
    [{ status: 'pass', exitCode: 0, reason: null, heuristic: true }, /a heuristic check is never pass/],
    [{ status: 'fail', exitCode: 1, reason: 'heuristic' }, /reason must be null/],
    [{ status: 'could-not-measure', exitCode: 2, reason: null }, /needs a reason/],
    [{ status: 'could-not-measure', exitCode: 0, reason: 'crash' }, /exitCode 0 or 1/],
    [{ status: 'could-not-measure', exitCode: 3, reason: 'exit-2' }, /exit-2 requires exitCode 2/],
    [{ status: 'could-not-measure', exitCode: 2, reason: 'crash' }, /exitCode 2 requires reason exit-2/],
    [{ status: 'could-not-measure', exitCode: null, reason: 'timeout', durationMs: 5, startedAt: '2026-11-30T10:00:01Z', finishedAt: '2026-11-30T10:00:00Z' }, /finishedAt is before startedAt/],
  ];
  for (const [fields, expected] of bad) {
    test(`inconsistent: ${JSON.stringify(fields)}`, () => {
      const problems = checkResultProblems({ ...base, ...fields });
      assert.ok(problems.some((p) => expected.test(p)), problems.join('; '));
    });
  }
});

describe('writeCheckResult', () => {
  const sample = async () => run(plugin({ 'cannot.mjs': 'process.exit(2);\n' }), 'cannot.mjs');

  test('writes a valid artifact to .emberdoor/blackboard/<wave>/<plugin>.<checkId>.json', async () => {
    const root = tmp('check-root-');
    const r = await sample();
    const file = writeCheckResult(root, r);
    assert.equal(file, path.join(root, '.emberdoor', 'blackboard', 'checks', 'emberdoor-fixture.probe.json'));
    assert.equal(file, resultPath(root, r));
    const onDisk = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.deepEqual(onDisk, r);
    assert.deepEqual(schemaErrors(onDisk), []);
  });

  test('a named wave is honoured', async () => {
    const root = tmp('check-root-');
    const file = writeCheckResult(root, await sample(), { wave: 'audit-2' });
    assert.ok(file.includes(path.join('blackboard', 'audit-2')), file);
  });

  test('an invalid result is refused and nothing reaches disk', async () => {
    const root = tmp('check-root-');
    const measured = await sample();
    assert.throws(() => writeCheckResult(root, { ...measured, status: 'pass' }), /pass requires exitCode 0/);
    assert.throws(() => writeCheckResult(root, { ...measured, status: 'maybe' }), /must be one of/);
    assert.equal(fs.existsSync(path.join(root, '.emberdoor')), false);
  });

  test('a wave that would leave the blackboard is refused', async () => {
    const root = tmp('check-root-');
    const r = await sample();
    for (const wave of ['..', '../x', 'a/b', '', '.hidden']) {
      assert.throws(() => writeCheckResult(root, r, { wave }), /wave/, wave);
    }
  });
});

test('the preload and the runner agree on the crash exit code and marker', () => {
  const preload = fs.readFileSync(path.join(HERE, '..', 'lib', 'check-preload.mjs'), 'utf8');
  assert.match(preload, new RegExp(`const CRASH_EXIT_CODE = ${CRASH_EXIT_CODE};`));
  assert.match(preload, new RegExp(`const CRASH_MARKER = '${CRASH_MARKER}';`));
});
