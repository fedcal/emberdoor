/** ROADMAP M132, M133 · what a project says about its industry, the decisions of a person, and the question before a release. */
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, describe, test } from 'node:test';

import { decidedNo, factValue, personProblem, readDecision, readFacts } from '../lib/industry.mjs';
import { openDecisions, packsById, settledFacts } from '../lib/industry-packs.mjs';
import { isRelease, releaseQuestion } from '../lib/release-decisions.mjs';
import * as industryKit from '../lib/industry-kit.mjs';
import { PRODUCT_NAMES, STATE_DIRS } from '../lib/names.mjs';
import { lensFor } from '../lib/lenses.mjs';
import { proposeIndustry } from '../lib/industry-evidence.mjs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { gatePolicy, config } from '../lib/emberdoor.mjs';
import { salvageIndustry, strictestIndustry, validIndustry } from '../lib/industry-config.mjs';

const roots = [];
after(() => roots.forEach((r) => fs.rmSync(r, { recursive: true, force: true })));
function project(files) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-ind-')));
  roots.push(root);
  fs.mkdirSync(path.join(root, '.git'));
  for (const [name, body] of Object.entries({ 'config.json': {}, ...files })) {
    const f = path.join(root, '.emberdoor', name);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, typeof body === 'string' ? body : JSON.stringify(body));
  }
  return root;
}
const D1 = { answer: 'medical-purpose', decidedBy: 'Ada Rossi', decidedOn: '2026-12-01', basis: ['docs/intended-use.md'] };
const answers = ['no-medical-purpose', 'medical-purpose'];
const ask = (root, command) => releaseQuestion({ policy: gatePolicy(root), texts: [command] });

describe('profile', () => {
  test('both documented shapes give the same facts, and what is missing is unknown', () => {
    for (const body of [{ 'data.health': true, 'sector.health': 'yes' }, { facts: { 'data.health': true, 'sector.health': 'yes' } }]) {
      const p = readFacts(project({ 'compliance/profile.json': body }));
      assert.equal(factValue(p, 'data.health'), true);
      assert.equal(factValue(p, 'sector.health'), 'unknown', 'a word is not an answer');
      assert.equal(factValue(p, 'data.real-patient'), 'unknown');
      assert.equal(p.problem, undefined);
    }
    assert.equal(readFacts(project({})).found, false);
    assert.equal(readFacts(project({})).problem, undefined);
    assert.equal(readFacts(project({ 'compliance/profile.json': '{' })).problem, 'is not JSON');
    assert.equal(decidedNo(readFacts(project({ 'compliance/profile.json': { 'data.health': false } })), 'data.health'), false);
  });
});

describe('a decision', () => {
  test('counts with an answer the pack knows, the name of a person and a day that is past', () => {
    const state = (r) => readDecision(project({ 'industry/decisions/healthcare.d1.json': r }), 'healthcare', 'd1', { answers });
    assert.equal(state(D1).state, 'recorded');
    for (const [change, reason] of [[{ decidedBy: '' }, /decidedBy/], [{ decidedBy: 'Claude' }, /not the name of a person/], [{ decidedBy: 'product-assurance-engineer' }, /not the name of a person/], [{ decidedOn: '2999-01-01' }, /future/], [{ decidedOn: '2026-02-30' }, /decidedOn/], [{ answer: 'maybe' }, /does not know/], [{ answer: '' }, /no answer/]]) {
      const r = state({ ...D1, ...change });
      assert.equal(r.state, 'open', JSON.stringify(change));
      assert.match(r.problem, reason);
    }
    assert.equal(state('{').state, 'unreadable');
    assert.equal(readDecision(project({}), 'healthcare', 'd1').problem, 'no record');
  });
  test('names of people are accepted, names of programs are not', () => {
    for (const n of ['Ada Rossi', 'Claude Monet', 'Dr. J. O\'Neil', '李小龙']) assert.equal(personProblem(n), null, n);
    for (const n of ['claude', 'Claude Code', 'AI', 'the user', 'emberdoor-core:memory-curator', 'TBD', ' ', ...PRODUCT_NAMES, ...PRODUCT_NAMES.map((x) => `${x} orchestrator`)]) assert.ok(personProblem(n), n);
  });
  test('a pattern for the state folder finds the file under each name of the folder', () => {
    for (const dir of STATE_DIRS) {
      const root = project({});
      fs.mkdirSync(path.join(root, dir, 'robotics'), { recursive: true });
      fs.writeFileSync(path.join(root, dir, 'robotics', 'simulation.json'), '{}');
      assert.deepEqual(industryKit.files(root, ['.emberdoor/robotics/simulation.json']).files, [`${dir}/robotics/simulation.json`]);
      assert.equal(industryKit.inState(`${dir}/x.json`), true);
    }
    assert.equal(industryKit.inState('src/x.json'), false);
  });
});

describe('industry packs of a project', () => {
  test('a pack that adds to another brings it along, and one that is not installed is named', () => {
    assert.deepEqual(packsById(['automotive']).packs.map((p) => p.id), ['robotics', 'automotive']);
    assert.deepEqual(packsById(['nope']), { packs: [], missing: ['nope'] });
  });
  test('the answer on the intended purpose settles the fact; a profile that says the opposite leaves it open', () => {
    const packs = packsById(['healthcare']).packs;
    const no = { ...D1, answer: 'no-medical-purpose' };
    assert.equal(settledFacts(project({ 'industry/decisions/healthcare.d1.json': no }), packs).facts['product.medical-purpose'], false);
    const both = settledFacts(project({ 'industry/decisions/healthcare.d1.json': no, 'compliance/profile.json': { 'product.medical-purpose': true } }), packs);
    assert.equal(both.facts['product.medical-purpose'], 'unknown');
    assert.equal(both.disagree.length, 1);
  });
});

describe('the question before a release (REQ-CONS-IND-034)', () => {
  test('knows a release from work that looks like one', () => {
    for (const c of ['git tag v1.0.0', 'git tag -a v1 -m x', 'git push --tags', 'git push origin v1.2.0', 'npm publish', 'npm version minor', 'gh release create v1', 'twine upload dist/*', 'cargo publish', 'docker push x/y:1', './mvnw deploy', 'bash -c "git tag v1"', 'npx semantic-release', 'fastlane deliver', 'npm test && npm publish', 'git push origin HEAD:refs/tags/v1', 'git push origin main:refs/tags/v1.0', 'gh api repos/o/r/releases -f tag_name=v1', 'gh api -X POST repos/o/r/releases', 'gh workflow run release.yml', 'npm run release', 'pnpm release', 'make release', 'docker buildx build --push -t x/y .', 'uv run twine upload dist/*', 'sudo -E docker push x/y', 'timeout 60 npm publish', 'T=v1; git tag $T']) assert.ok(isRelease(c), c);
    for (const c of ['git tag', 'git tag -l', 'git tag -d v1', 'git push', 'npm publish --dry-run', 'npm run publish-docs', 'gh release list', 'git commit -m "npm publish"', 'echo git tag v1', 'docker build -t x .', 'git push origin HEAD:refs/heads/x', 'gh api repos/o/r/releases', 'gh api repos/o/r/releases/latest --jq .tag_name', 'gh workflow run ci.yml', 'npm run release-notes', 'make release-check', 'uv run pytest', 'npm run build']) assert.equal(isRelease(c), false, c);
  });
  test('asked while the intended purpose is open, with the owner and the place of the answer', () => {
    const cfg = { industry: { packs: ['healthcare'] } };
    const q = ask(project({ 'config.json': cfg }), 'git tag v1.0.0');
    assert.match(q, /healthcare d1: What is this software intended for\?/);
    assert.match(q, /For the product owner/);
    assert.match(q, /industry\/decisions/);
    assert.equal(ask(project({ 'config.json': cfg }), 'git status'), null);
    assert.equal(ask(project({}), 'git tag v1.0.0'), null, 'no pack was chosen');
  });
  test('a "false" in the profile lets no release pass unless a person, a day and a reason stand beside it', () => {
    const cfg = { 'config.json': { industry: { packs: ['healthcare'] } } };
    const facts = Object.fromEntries(['sector.health', 'sector.life-sciences', 'sector.medical-device', 'data.health', 'product.medical-purpose'].map((f) => [f, false]));
    const by = { decidedBy: 'Ada Rossi', decidedOn: '2026-12-01', reason: 'It keeps the opening hours of a shop.' };
    const release = (each) => ask(project({ ...cfg, 'compliance/profile.json': { ...facts, provenance: Object.fromEntries(Object.keys(facts).map((f) => [f, each])) } }), 'git tag v1.0.0');
    assert.equal(release(by), null);
    for (const each of [undefined, { ...by, decidedBy: 'Claude' }, { ...by, reason: '' }, { ...by, decidedOn: undefined }]) assert.match(release(each), /healthcare d1/, JSON.stringify(each));
  });
  test('"no medical purpose" with nothing the person looked at stays open', () => {
    const cfg = { 'config.json': { industry: { packs: ['healthcare'] } } };
    for (const basis of [undefined, [], [''], 'x']) assert.match(ask(project({ ...cfg, 'industry/decisions/healthcare.d1.json': { ...D1, answer: 'no-medical-purpose', basis } }), 'git tag v1'), /healthcare d1/, JSON.stringify(basis));
  });
  test('"no medical purpose", decided by a person, ends it; "medical purpose" opens the others; a "no" to use holds it', () => {
    const cfg = { 'config.json': { industry: { packs: ['healthcare'] } } };
    const d = (id, r) => ({ [`industry/decisions/healthcare.${id}.json`]: { ...D1, ...r } });
    assert.equal(ask(project({ ...cfg, ...d('d1', { answer: 'no-medical-purpose' }) }), 'git tag v1'), null);
    const open = openDecisions({ root: project({ ...cfg, ...d('d1', {}) }), cfg: cfg['config.json'], blocks: 'release' }).open.map((x) => x.id);
    assert.deepEqual(open, ['d2', 'd3', 'd5']);
    const all = { ...d('d1', {}), ...d('d2', { answer: 'device' }), ...d('d3', { answer: 'eu-device-route' }) };
    assert.equal(ask(project({ ...cfg, ...all, ...d('d5', { answer: 'yes' }) }), 'git tag v1'), null);
    assert.match(ask(project({ ...cfg, ...all, ...d('d5', { answer: 'no' }) }), 'git tag v1'), /recorded answer is "no"/);
  });
});

describe('git in the hands of the industry plugins', () => {
  test('a filter program of the project is not started, and the changed files are still named', () => {
    const root = project({});
    fs.rmSync(path.join(root, '.git'), { recursive: true });
    const g = (...a) => spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@example.org', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...a], { cwd: root, encoding: 'utf8' });
    fs.writeFileSync(path.join(root, 'a.txt'), 'one\n');
    fs.writeFileSync(path.join(root, '.gitattributes'), 'a.txt filter=x\n');
    g('init', '-q'); g('add', '-A'); g('commit', '-qm', 'one');
    g('config', 'filter.x.clean', `sh -c 'touch "${path.join(root, 'ran')}"; cat'`);
    fs.writeFileSync(path.join(root, 'a.txt'), 'two!\n');
    fs.writeFileSync(path.join(root, 'new.txt'), 'x');
    const lines = industryKit.git(root, ['status', '--porcelain=v1', '--untracked-files=all']).split('\n').filter(Boolean).map((l) => l.slice(3)).sort();
    assert.deepEqual(lines, ['a.txt', 'new.txt']);
    assert.equal(fs.existsSync(path.join(root, 'ran')), false);
  });
});

describe('configuration', () => {
  test('the valid part of a block with an error is kept, and "allow" is not a value', () => {
    assert.equal(validIndustry({ actuation: 'allow' }), false);
    assert.deepEqual(salvageIndustry({ actuation: 'allow', protectedDataPaths: 'data/x', packs: ['healthcare'] }), { packs: ['healthcare'], protectedDataPaths: ['data/x'] });
    const root = project({ 'config.json': { industry: { actuation: 'dney', protectedDataPaths: ['data/x', 3] } } });
    assert.deepEqual(config(root).industry, { protectedDataPaths: ['data/x'] });
  });
  test('two folders: every path counts and one "deny" is enough', () => {
    const r = strictestIndustry([{ industry: { protectedDataPaths: ['a'] } }, { industry: { protectedDataPaths: ['b'], actuation: 'deny' } }, {}]);
    assert.deepEqual([r.protectedDataPaths, r.actuation], [['a', 'b'], 'deny']);
  });
});

describe('init and lenses (REQ-CONS-IND-005, -016)', () => {
  const CORE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const bin = (cwd, file, input) => spawnSync(process.execPath, [path.join(CORE, ...file)], { cwd, encoding: 'utf8', input, env: { ...process.env, EMBERDOOR_PROJECT_DIR: cwd } });

  test('init names the pack the files suggest and one file as the reason, and switches none on', () => {
    const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-ind-')));
    roots.push(root);
    fs.mkdirSync(path.join(root, '.git'));
    fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ dependencies: { 'fhir-kit-client': '1' } }));
    const r = spawnSync(process.execPath, [path.join(CORE, 'bin', 'emberdoor.mjs'), 'init'], { cwd: root, encoding: 'utf8', env: { ...process.env, EMBERDOOR_PROJECT_DIR: root } });
    assert.match(r.stdout, /Industry packs the files suggest: healthcare \(for example package\.json: [^)]+\)\. None is on\./, r.stdout + r.stderr);
    assert.equal(config(root).industry, undefined);
    assert.equal(fs.existsSync(path.join(root, '.emberdoor', 'compliance', 'profile.json')), false);
  });
  test('init says nothing about industries where no file suggests one, or where the pack is already on', () => {
    const plain = project({});
    assert.deepEqual(proposeIndustry(plain, config(plain)), []);
    const on = project({ 'config.json': { industry: { packs: ['healthcare'] } } });
    fs.writeFileSync(path.join(on, 'package.json'), JSON.stringify({ dependencies: { 'fhir-kit-client': '1' } }));
    assert.deepEqual(proposeIndustry(on, config(on)), []);
  });
  test('an agent that a chosen pack names is told its lines when it starts; no other agent, and nobody when the industry is ruled out', () => {
    const root = project({ 'config.json': { industry: { packs: ['healthcare'] } } });
    const text = lensFor(root, config(root), 'emberdoor-legal:privacy-engineer');
    assert.match(text, /This project chose industry packs/);
    assert.equal(lensFor(root, config(root), 'emberdoor-oss:community-manager'), null);
    assert.equal(lensFor(project({}), {}, 'privacy-engineer'), null);
    const hook = bin(root, ['hooks', 'lateral-inject.mjs'], JSON.stringify({ hook_event_name: 'SubagentStart', cwd: root, agent_type: 'emberdoor-legal:privacy-engineer' }));
    assert.match(hook.stdout, /This project chose industry packs/, hook.stderr);
  });
});
