// Each build keeps the result of its checks (flow F04, issue 434): one check-result.v1 for the tests, for weak code, for weak
// dependencies and for secrets. The workflows are read here; only a run of them on GitHub shows that they work.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { auditVerdict, codeVerdict, secretVerdict, testsVerdict } from '../../../scripts/lib/kept-checks.mjs';
import { checkResultProblems } from '../lib/checks.mjs';
import { loadSchema, validate } from '../lib/emberdoor.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const workflow = (name) => fs.readFileSync(path.join(ROOT, '.github', 'workflows', name), 'utf8').replace(/\r\n/g, '\n');
const job = (text, name) => new RegExp(`^  ${name}:\\n(?:(?:    .*|\\s*)\\n)+`, 'm').exec(`${text}\n`)?.[0] ?? '';
const codes = (verdict, cases) => { for (const [name, input, code] of cases) assert.equal(verdict(input).code, code, name); };

test('tests: only "success" everywhere is a pass, and a leg that did not run was not measured', () => {
  codes(testsVerdict, [['all', 'success success', 0], ['one failed', 'success failure', 1], ['cancelled', 'success cancelled', 2], ['skipped', 'skipped success', 2], ['nothing', '', 2], ['failed and cancelled', 'cancelled failure', 1]]);
});

test('weak dependencies: an audit that looked at no package is no pass', () => {
  const report = (total, packages = 9) => ({ auditReportVersion: 2, vulnerabilities: total ? { 'left-pad': { severity: 'high' } } : {}, metadata: { vulnerabilities: { total }, dependencies: { total: packages } } });
  codes(auditVerdict, [
    ['clean', [{ folder: 'site', report: report(0) }], 0], ['found', [{ folder: 'site', report: report(0) }, { folder: 'desktop', report: report(1) }], 1],
    ['no package', [{ folder: 'site', report: report(0, 0) }], 2], ['the registry did not answer', [{ folder: 'site', report: { error: { code: 'ENOTFOUND' } } }], 2],
    ['no folder', [], 2], ['one could not be read', [{ folder: 'site', report: report(1) }, { folder: 'desktop', report: null }], 2],
  ]);
  assert.match(auditVerdict([{ folder: 'desktop', report: report(1) }]).text, /desktop: left-pad \(high\)/);
});

test('weak code: the analysis is of this commit and of every language, and the public record gives no detail', () => {
  const wanted = ['/language:actions', '/language:javascript-typescript'];
  const done = wanted.map((category) => ({ commit_sha: 'abc', category, error: '' }));
  const alert = { rule: { id: 'js/path-injection' }, most_recent_instance: { location: { path: 'lib/x.mjs' } } };
  const ask = (more) => ({ sha: 'abc', wanted, analyses: done, alerts: [], ...more });
  codes(codeVerdict, [
    ['clean', ask(), 0], ['open alerts', ask({ alerts: [alert, alert] }), 1], ['of another commit', ask({ sha: 'def' }), 2], ['one language only', ask({ analyses: done.slice(1) }), 2],
    ['ended with an error', ask({ analyses: [done[0], { ...done[1], error: 'out of memory' }] }), 2], ['alerts not read', ask({ alerts: null }), 2], ['analyses not read', ask({ analyses: null }), 2],
  ]);
  assert.doesNotMatch(codeVerdict(ask({ alerts: [alert, alert] })).text, /js\/|lib\/x|\b2\b/);
});

const repository = (files) => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'kept-checks-'));
  for (const [f, text] of Object.entries(files)) fs.writeFileSync(path.join(root, f), text);
  for (const args of [['init', '-q'], ['add', '-A']]) assert.equal(spawnSync('git', args, { cwd: root }).status, 0);
  return root;
};

test('secrets: a real key on the line of an example is found, and its value is never printed', () => {
  const key = ['AKIA', 'QQQQQQQQQQQQQQQQ'].join('');
  const example = ['AKIA', 'IOSFODNN7EXAMPLE'].join('');
  codes(secretVerdict, [['clean', repository({ 'a.txt': 'hello\n' }), 0], ['an example', repository({ 'a.txt': `${example}\n` }), 0], ['nothing tracked', repository({}), 2], ['no repository', fs.mkdtempSync(path.join(os.tmpdir(), 'kept-none-')), 2]]);
  const found = secretVerdict(repository({ 'a.txt': 'x\n', 'b.txt': `\n${example} ${key}\n` }));
  assert.equal(found.code, 1);
  assert.match(found.text, /b\.txt:2/);
  assert.ok(!found.text.includes(key));
});

const keep = (id, env, ...more) => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'kept-out-'));
  const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts', 'keep-check.mjs'), id, '--out', out, ...more], { cwd: ROOT, env: { ...process.env, ...env }, encoding: 'utf8', timeout: 60_000 });
  const file = path.join(out, `check-result-${id}.json`);
  return { status: r.status, said: r.stdout + r.stderr, kept: fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, 'utf8')) : null };
};

test('the record is valid, says how the check ended, and the command ends the same way', () => {
  const { schema, dir } = loadSchema('check-result.v1');
  for (const [results, status, code] of [['success success', 'pass', 0], ['success failure', 'fail', 1], ['cancelled', 'could-not-measure', 2]]) {
    const r = keep('tests', { RESULTS: results });
    assert.equal(r.status, code, r.said);
    assert.deepEqual([r.kept.checkId, r.kept.status], ['tests', status]);
    assert.deepEqual([...validate(schema, r.kept, { schemaDir: dir }), ...checkResultProblems(r.kept)], []);
  }
  const reported = keep('tests', { RESULTS: 'failure' }, '--report-only');
  assert.deepEqual([reported.status, reported.kept.status], [0, 'fail'], 'reported and kept, and the build goes on');
  assert.match(reported.said, /::warning::/);
  assert.equal(keep('unknown', {}).status, 2);
});

test('the workflow keeps three, each under a name that F04 knows, and nothing public tells what code scanning found', async () => {
  const { KINDS } = await import('../../emberdoor-standards/lib/build-checks.mjs');
  const text = workflow('validate.yml');
  const jobs = { tests: 'tests-complete', 'secret-scan': 'secrets', 'npm-audit': 'dependencies' };
  for (const [id, name] of Object.entries(jobs)) {
    const body = job(text, name);
    assert.match(body, new RegExp(`node scripts/keep-check\\.mjs ${id}\\b`), name);
    assert.match(body, new RegExp(`name: check-result-${id}\\n`), name);
    assert.match(body, /if: always\(\)\n\s+with:|if: always\(\)\n\s+uses: actions\/upload-artifact/, `${name} keeps a failure too`);
  }
  for (const kind of Object.values(KINDS)) assert.equal([...Object.keys(jobs), 'codeql'].filter((id) => kind.known.includes(id)).length, 1, kind.name);
  for (const name of ['validate.yml', 'release.yml']) assert.doesNotMatch(workflow(name), /keep-check\.mjs codeql|security-events|check-result-codeql/, 'the logs and files of a public repository are public');
});

test('the release attaches the three results of the tagged commit', () => {
  const release = job(workflow('release.yml'), 'release');
  assert.match(release, /"\$count" -eq 3/);
  assert.match(release, /--pattern 'check-result-\*'/);
  assert.match(release, /gh release upload "\$TAG"[^\n]*check-result-\*\.json/);
});
