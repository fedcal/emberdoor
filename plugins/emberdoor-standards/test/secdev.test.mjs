/** The ten checks behind the pack std-secdev, through the command a person runs, and the pack on this repository. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';

import { checkResultProblems } from '../../emberdoor-core/lib/checks.mjs';
import { loadSchema, validate } from '../../emberdoor-core/lib/emberdoor.mjs';
import { allowedStatuses, applicability, findPack, loadPacks, resolvePack, runControlChecks } from '../../emberdoor-core/lib/packs.mjs';
import { packSources } from '../../emberdoor-core/lib/plugins.mjs';
import { PRACTICES } from '../lib/repo-practices.mjs';
import { PLUGIN, folder, json } from './search.mjs';

const PLUGINS = path.dirname(PLUGIN);
const REPO = path.dirname(PLUGINS);
const SCRIPT = path.join(PLUGIN, 'scripts', 'check-repo-practices.mjs');
const run = (root, ...more) => spawnSync(process.execPath, [SCRIPT, '--root', root, ...more], { encoding: 'utf8', timeout: 60_000 });
function check(practice, files, options) {
  const r = run(folder(files, options), '--only', practice, '--json');
  const value = json(r);
  assert.equal(value.code, r.status, 'the code printed is the exit code');
  return value;
}

const SHA = 'a'.repeat(40);
const flow = (body, on = 'pull_request:') => ({ '.github/workflows/ci.yml': `name: ci\non:\n  ${on}\njobs:\n  a:\n    steps:\n${body.map((l) => `      ${l}\n`).join('')}` });
const release = (body) => flow(body, "push:\n    tags: ['v*']");
const pkg = (value) => JSON.stringify(value);
const RULESET = JSON.stringify({ name: 'main', target: 'branch', enforcement: 'active', rules: [{ type: 'pull_request' }] });
const api = (props) => JSON.stringify({ openapi: '3.1.0', components: { schemas: { Order: { type: 'object', properties: props } } } });

/** For each practice: files that keep it, files that break it, files it cannot judge. */
const CASES = {
  disclosure: [
    { 'SECURITY.md': 'Report privately to security@example.com. We follow coordinated disclosure.' },
    { 'SECURITY.md': 'We take security seriously.' },
    { 'SECURITY.md': Buffer.from([0xff, 0x00, 0x81]) },
  ],
  'release-sbom': [
    release(['- run: npm sbom --sbom-format cyclonedx > app.cdx.json', '- run: gh release create v1 app.cdx.json']),
    release(['- run: gh release create v1 app.zip']),
    flow(['- run: npm test']),
  ],
  'pinned-actions': [
    flow([`- uses: actions/checkout@${SHA} # v7`, '- uses: ./.github/actions/local']),
    flow([`- uses: actions/checkout@${SHA}`, '- uses: actions/setup-node@v7']),
    { 'a.txt': 'no workflow' },
  ],
  lockfiles: [
    { 'app/package.json': pkg({ dependencies: { a: '1' } }), 'app/package-lock.json': '{}' },
    { 'app/package.json': pkg({ dependencies: { a: '1' } }), 'other/package-lock.json': '{}' },
    { 'a.txt': 'no manifest' },
  ],
  'dependency-updates': [
    { '.github/dependabot.yml': 'version: 2\nupdates:\n  - package-ecosystem: npm\n' },
    { 'package.json': pkg({ dependencies: { a: '1' } }) },
    { 'renovate.json': Buffer.from([0xff, 0x00, 0x81]) },
  ],
  'tests-on-pr': [
    flow(['- run: node --test --experimental-test-coverage --test-coverage-lines=80']),
    flow(['- run: npm run lint']),
    { 'a.txt': 'no workflow' },
  ],
  'owners-and-rules': [
    { '.github/CODEOWNERS': '* @team\n', '.github/rulesets/main.json': RULESET },
    { '.github/CODEOWNERS': '* @team\n' },
    { '.github/CODEOWNERS': Buffer.from([0xff, 0x00, 0x81]), '.github/rulesets/main.json': RULESET },
  ],
  'secret-scanning': [
    { '.gitleaks.toml': 'title = "rules"\n' },
    { 'a.txt': 'nothing' },
    { '.gitleaks.toml': Buffer.from([0xff, 0x00, 0x81]) },
  ],
  'accessibility-in-ci': [
    { ...flow(['- run: npm run test:a11y']), 'package.json': pkg({ scripts: { 'test:a11y': 'pa11y-ci' } }) },
    { ...flow(['- run: npm test']), 'package.json': pkg({ scripts: { test: 'vitest', 'test:a11y': 'pa11y-ci' } }) },
    { 'a.txt': 'no workflow' },
  ],
  'api-times': [
    { 'openapi.json': api({ createdAt: { type: 'string', format: 'date-time' }, status: { type: 'string' } }) },
    { 'openapi.json': api({ createdAt: { type: 'string' } }) },
    { 'a.json': '{}' },
  ],
};

test('there is a case for every practice', () => {
  assert.deepEqual(Object.keys(CASES).sort(), Object.keys(PRACTICES).sort());
  assert.ok(Object.keys(PRACTICES).length >= 10);
});

for (const [practice, sets] of Object.entries(CASES)) {
  test(`${practice}: kept -> 0, broken -> 1, not readable or nothing to judge -> 2`, () => {
    assert.deepEqual(sets.map((files) => check(practice, files).code), [0, 1, 2]);
  });
}

test('a finding says where and what is missing', () => {
  const [found] = check('pinned-actions', CASES['pinned-actions'][1]).findings;
  assert.deepEqual([found.file, found.line, /setup-node@v7/.test(found.message)], ['.github/workflows/ci.yml', 8, true]);
});

test('disclosure needs a contact and a process, each one named when it is missing', () => {
  assert.match(check('disclosure', { 'SECURITY.md': 'Coordinated disclosure, please.' }).findings[0].message, /contact/);
  assert.match(check('disclosure', { 'SECURITY.md': 'Write to security@example.com' }).findings[0].message, /process/);
  assert.match(check('disclosure', { 'a.md': 'x' }).findings[0].message, /no SECURITY\.md/);
});

test('a test on a pull request with no threshold is a finding, and a threshold may stand in a configuration', () => {
  assert.match(check('tests-on-pr', flow(['- run: npx vitest run'])).findings[0].message, /threshold/);
  assert.equal(check('tests-on-pr', { ...flow(['- run: npx vitest run --coverage']), 'vitest.config.ts': 'coverage: { thresholds: { lines: 80 } }' }).code, 0);
  assert.equal(check('tests-on-pr', flow(['- run: npm test -- --coverage-threshold=80'], 'push:')).code, 1, 'not on a pull request');
});

test('a manifest with no dependency needs no lockfile, and a workspace may keep it above', () => {
  assert.equal(check('lockfiles', { 'package.json': pkg({ workspaces: ['a'] }), 'pnpm-lock.yaml': 'x', 'a/package.json': pkg({ dependencies: { b: '1' } }) }).code, 0);
  assert.equal(check('lockfiles', { 'a/package.json': pkg({ name: 'a' }) }).code, 2, 'nothing that needs one');
  for (const [file, text, lock] of [['Cargo.toml', '[dependencies]\na = "1"\n', 'Cargo.lock'], ['go.mod', 'module a\nrequire b v1\n', 'go.sum'], ['Gemfile', 'gem "a"\n', 'Gemfile.lock'], ['composer.json', '{"require":{"a":"1"}}', 'composer.lock'], ['pyproject.toml', '[project]\ndependencies = ["a"]\n', 'uv.lock']]) {
    assert.deepEqual([check('lockfiles', { [file]: text }).code, check('lockfiles', { [file]: text, [lock]: 'x' }).code], [1, 0], file);
  }
});

test('times in an OpenAPI document in YAML, and names that are not a time', () => {
  const doc = (more) => ({ 'api/openapi.yaml': `openapi: 3.1.0\ncomponents:\n  schemas:\n    Order:\n      properties:\n        created_at:\n          type: string\n${more}        format:\n          type: string\n        update:\n          type: string\n` });
  assert.equal(check('api-times', doc('')).code, 1);
  assert.equal(check('api-times', doc('          format: date-time\n')).code, 0);
  assert.equal(check('api-times', { 'openapi.json': '{ "openapi": "3.1.0", ' }).code, 2);
});

test('an unknown practice or argument is a 2, and the text names the boundary', () => {
  assert.equal(run(folder({ 'a.txt': 'x' }), '--only', 'nothing').status, 2);
  assert.equal(run(folder({ 'a.txt': 'x' }), '--no-such').status, 2);
  assert.match(run(folder(CASES['secret-scanning'][0]), '--only', 'secret-scanning').stdout, /Boundary: .*setting of the platform/);
});

/* --------------------------------------------------------------- the pack */

const loaded = loadPacks({ sources: packSources({ pluginsDir: PLUGINS, enabled: new Set(['emberdoor-standards', 'emberdoor-legal']) }) });
const secdev = resolvePack(loaded, findPack(loaded, 'standard/std-secdev').pack.key);

/** Read on 2026-12-31 in NIST.SP.800-218.pdf: the tasks this pack names. PW.3 is not one: the document moved it to PW.4. */
const TASKS = ['PO.3.2', 'PS.1.1', 'PS.3.2', 'PW.4.1', 'PW.4.4', 'PW.8.2', 'RV.1.3'];

test('the pack names only SSDF tasks that were read in the document, and marks what it did not read', () => {
  const named = secdev.controls.flatMap((c) => c.instrument.match(/\b(?:PO|PS|PW|RV)\.\d(?:\.\d)?/g) ?? []);
  assert.deepEqual([...new Set(named)].sort(), TASKS);
  assert.doesNotMatch(JSON.stringify(secdev.controls), /\[UNVERIFIED\]/);
  assert.match(JSON.stringify(secdev.header.sources), /NIST\.SP\.800-218\.pdf/);
});

test('each standard applies by its own adoption, and guidance never yields non-compliant', () => {
  for (const c of secdev.controls) {
    assert.equal(applicability(secdev, c, {}).status, 'undetermined', c.controlId);
    if (/SSDF|SAMM|CIS/.test(c.instrument)) assert.ok(!allowedStatuses(c).includes('non-compliant'), c.controlId);
  }
  const only = (fact) => secdev.controls.filter((c) => applicability(secdev, c, { 'adopts.ssdf': false, 'adopts.asvs': false, 'adopts.samm': false, 'adopts.cis-controls': false, 'product.web-ui': true, [fact]: true }).status === 'in-scope').length;
  for (const fact of ['adopts.ssdf', 'adopts.asvs', 'adopts.samm', 'adopts.cis-controls']) assert.ok(only(fact) > 0 && only(fact) < secdev.controls.length, fact);
});

test('all ten practices are used, and every control has a check', () => {
  const used = secdev.controls.flatMap((c) => (c.checks ?? []).map((k) => k.args[k.args.indexOf('--only') + 1]));
  assert.deepEqual([...new Set(used)].sort(), Object.keys(PRACTICES).sort());
  assert.ok(secdev.controls.every((c) => c.checks?.length));
});

test('on this repository the pack writes a check-result.v1 for each control: evidence, never a pass', async () => {
  const { schema, dir } = loadSchema('check-result.v1');
  const results = await Promise.all(secdev.controls.map((c) => runControlChecks(c, { projectDir: REPO })));
  for (const [i, [r]] of results.entries()) {
    const id = secdev.controls[i].controlId;
    assert.ok(r, id);
    assert.deepEqual([...validate(schema, r, { schemaDir: dir }), ...checkResultProblems(r)], [], id);
    assert.ok(['review', 'fail', 'could-not-measure'].includes(r.status), `${id}: ${r.status}`);
    assert.ok(!('verdict' in r) && !/\b(non-?)?compliant\b/i.test(JSON.stringify(r)), id);
  }
});
