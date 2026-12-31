/** Residency, legacy assessment and baseline (ROADMAP M115, REQ-CONS-TECH-004, -010, -011). */
import './fixtures/own-home.mjs';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, test } from 'node:test';
import { fileURLToPath } from 'node:url';

import { loadSchema, validate } from '../../emberdoor-core/lib/emberdoor.mjs';
import { checkRows } from '../../emberdoor-core/lib/registers.mjs';

const SCHEMAS = fileURLToPath(new URL('../../emberdoor-core/schemas/', import.meta.url));
const made = [];
after(() => made.forEach((dir) => fs.rmSync(dir, { recursive: true, force: true })));
/** A folder with the given files; objects are written as JSON. */
function folder(files) {
  const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'mod-')));
  made.push(dir);
  for (const [rel, body] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), typeof body === 'string' ? body : JSON.stringify(body));
  }
  return dir;
}
function run(script, cwd, ...args) {
  const r = spawnSync(process.execPath, [fileURLToPath(new URL(`../scripts/${script}.mjs`, import.meta.url)), ...args], { cwd, encoding: 'utf8', timeout: 60_000 });
  return { code: r.status, text: `${r.stdout}${r.stderr}` };
}

const residency = JSON.parse(fs.readFileSync(new URL('../registers/data-residency.json', import.meta.url), 'utf8'));
const [row] = residency.example;
function regions(files, { allowed = ['eu-west-1', 'West Europe'], rows = [row] } = {}) {
  return run('check-residency', folder({
    '.emberdoor/config.json': allowed ? { architecture: { residency: { allowedRegions: allowed } } } : {},
    ...(rows ? { '.emberdoor/registers/data-residency.json': { register: 'data-residency', rows } } : {}), ...files,
  }));
}

test('residency: every recorded and declared region accepted 0; one outside 1 with its file and line', () => {
  const good = regions({ 'infra/main.tf': 'provider "aws" {\n  region = "eu-west-1"\n}\nresource "x" "y" {\n  location = "westeurope"\n}\n', 'docs/openapi.yaml': 'location: header\n' });
  assert.equal(good.code, 0, good.text);
  assert.match(good.text, /1 rows and 2 regions/);
  const bad = regions({ 'infra/main.tf': 'provider "aws" {\n  region = "us-east-1" # old\n}\n' });
  assert.equal(bad.code, 1);
  assert.match(bad.text, /infra\/main\.tf:2 +us-east-1/);
  assert.match(regions({ 'app.yml': 'env:\n  AWS_REGION: us-east-1\n' }).text, /app\.yml:2/);
  assert.match(regions({ 'fly.toml': 'primary_region = "iad"\n' }).text, /fly\.toml:1/);
  assert.equal(regions({}, { rows: [{ ...row, region: 'us-east-1' }] }).code, 1);
});

test('residency: a variable is followed to its value, and one with no value is not measured', () => {
  const main = 'provider "aws" {\n  region = var.region\n}\n';
  assert.equal(regions({ 'main.tf': main, 'vars.tf': 'variable "region" {\n  default = "eu-west-1"\n}\n' }).code, 0);
  assert.equal(regions({ 'main.tf': main, 'prod.tfvars': 'region = "us-east-1"\n' }).code, 1);
  const open = regions({ 'main.tf': main });
  assert.equal(open.code, 2);
  assert.match(open.text, /main\.tf:2/);
});

test('residency: no policy, no register or no row is 2, and no verdict about the law is printed', () => {
  assert.match(regions({}, { allowed: null }).text, /declare the regions you accept/);
  assert.equal(regions({}, { allowed: null }).code, 2);
  assert.equal(regions({}, { rows: null }).code, 2);
  assert.equal(regions({}, { rows: [] }).code, 2);
  assert.doesNotMatch(regions({}).text, /sovereign|compliant/i);
  assert.deepEqual(checkRows(residency, [{ ...row, legalEntity: undefined }], { on: '2026-12-31', files: false }).findings.map((f) => f.rule), ['missing-field']);
});

/** What the published schema says of a document; validate gives a list, or { errors }. */
const schemaErrors = (doc) => { const { schema, dir } = loadSchema(doc.schema, SCHEMAS); const r = validate(schema, doc, { schemaDir: dir }); return Array.isArray(r) ? r : r.errors; };
const finding = (evidence) => ({ schema: 'finding.v1', producedBy: 'x', id: 'f-1', severity: 'info', title: 't', summary: 's', failureScenario: 'n', confidence: 'high', evidence });
const review = (metrics, evidence = [{ kind: 'file', ref: 'app/main.py:3' }]) => ({ schema: 'review.v1', producedBy: 'x', target: 'app', dimension: 'legacy', verdict: 'pass', summary: 's', metrics, findings: [finding(evidence)] });
const assess = (doc, files = { 'requirements.txt': 'flask' }) => run('check-modernisation', folder({ 'r.json': doc, 'old/app/main.py': 'x', ...Object.fromEntries(Object.entries(files).map(([k, v]) => [`old/${k}`, v])) }), 'assessment', 'r.json', '--app', 'old');

test('assessment: one choice with evidence that is there 0; a large one with too few alternatives 1', () => {
  assert.deepEqual(schemaErrors(review({ disposition: 'rehost' })), []);
  assert.equal(assess(review({ disposition: 'rehost' })).code, 0, assess(review({ disposition: 'rehost' })).text);
  assert.equal(assess(review({ disposition: 'replace', alternatives: ['rehost', 'replace'] })).code, 1, 'the choice is not its own alternative');
  assert.equal(assess(review({ disposition: 'replace', alternatives: ['rehost', 'refactor'] })).code, 0);
  assert.equal(assess(review({})).code, 1);
  assert.match(assess(review({ disposition: 'keep' }, [{ kind: 'file', ref: 'app/gone.py' }])).text, /f-1 points at no file/);
  assert.equal(assess(review({ disposition: 'keep' }, [{ kind: 'file', ref: '../r.json' }])).code, 1, 'outside the application');
  assert.equal(assess(review({ disposition: 'keep' }, [{ kind: 'command', ref: 'wc -l' }])).code, 1, 'a command with no output');
});

test('assessment: a stack nobody can recognise is 2', () => {
  const r = assess(review({ disposition: 'keep' }), {});
  assert.equal(r.code, 2);
  assert.match(r.text, /stack-not-detected/);
});

const task = (id) => ({ id, description: 'd', agent: 'a' });
const PLAN = { schema: 'plan.v1', producedBy: 'x', goal: 'g', waves: [{ id: 'w0', tasks: [task('baseline-orders')], gate: { testCommand: 'npm test' } }, { id: 'w1', tasks: [task('port-orders')], gate: { command: 'x' } }] };
function repository() {
  const dir = folder({ 'plan.json': PLAN });
  const git = (...args) => { const r = spawnSync('git', ['-c', 'user.name=T', '-c', 'user.email=t@example.com', '-c', 'commit.gpgsign=false', ...args], { cwd: dir, encoding: 'utf8', timeout: 20_000 }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
  git('init', '-q', '-b', 'main');
  git('commit', '-q', '--allow-empty', '-m', 'old');
  const base = git('rev-parse', 'HEAD');
  git('checkout', '-q', '-b', 'side');
  git('commit', '-q', '--allow-empty', '-m', 'side');
  const side = git('rev-parse', 'HEAD');
  git('checkout', '-q', 'main');
  git('commit', '-q', '--allow-empty', '-m', 'new');
  return { dir, base, side };
}

test('the plan of these tests is a valid plan.v1', () => assert.deepEqual(schemaErrors(PLAN), []));

test('baseline: a later task may start only after the old code passed, on this history', () => {
  const { dir, base, side } = repository();
  const go = (runs, more = {}) => { fs.writeFileSync(path.join(dir, 'runs.json'), JSON.stringify({ baseCommit: base, started: ['port-orders'], runs, ...more })); return run('check-modernisation', dir, 'baseline', 'plan.json', '--runs', 'runs.json'); };
  const pass = { command: 'npm test', commit: base, exitCode: 0 };
  assert.equal(go([pass]).code, 0, go([pass]).text);
  assert.match(go([]).text, /port-orders was started/);
  assert.equal(go([{ ...pass, exitCode: 1 }]).code, 1);
  assert.equal(go([{ ...pass, command: 'npm run lint' }]).code, 1, 'another command');
  assert.equal(go([], { started: [] }).code, 0);
  const other = go([{ ...pass, commit: side }]);
  assert.equal(other.code, 1);
  assert.match(other.text, /baseline-not-on-this-history/);
  assert.match(go([{ ...pass, commit: 'f'.repeat(40) }]).text, /baseline-not-on-this-history/);
});

test('baseline: other work in the first wave or no test command is 1; no plan and no repository are 2', () => {
  const { dir, base } = repository();
  fs.writeFileSync(path.join(dir, 'runs.json'), JSON.stringify({ baseCommit: base, runs: [] }));
  const go = (plan) => { fs.writeFileSync(path.join(dir, 'p.json'), JSON.stringify(plan)); return run('check-modernisation', dir, 'baseline', 'p.json', '--runs', 'runs.json').code; };
  assert.equal(go({ ...PLAN, waves: [{ ...PLAN.waves[0], tasks: [task('port-orders')] }] }), 1);
  assert.equal(go({ ...PLAN, waves: [{ ...PLAN.waves[0], gate: {} }] }), 1);
  assert.equal(run('check-modernisation', dir, 'baseline', 'none.json', '--runs', 'runs.json').code, 2);
  const bare = folder({ 'plan.json': PLAN, 'runs.json': { baseCommit: base, runs: [] } });
  assert.equal(run('check-modernisation', bare, 'baseline', 'plan.json', '--runs', 'runs.json').code, 2);
});
