/** Non-functional requirements with no measurable target, through the command a person runs. */
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { test } from 'node:test';

import { loadSchema, validate } from '../../emberdoor-core/lib/emberdoor.mjs';
import { hasTarget } from '../lib/nfr-targets.mjs';
import { PLUGIN, folder, json } from './search.mjs';

const SCRIPT = path.join(PLUGIN, 'scripts', 'check-nfr-targets.mjs');
const start = (root, ...more) => spawnSync(process.execPath, [SCRIPT, '--root', root, ...more], { encoding: 'utf8', timeout: 60_000 });
function check(files, { git = true, more = [] } = {}) {
  const r = start(folder(files, { git }), '--json', ...more);
  const value = json(r);
  assert.equal(value.code, r.status, 'the code printed is the exit code');
  return value;
}

const nfr = (then, over = {}) => ({
  schema: 'requirement.v1', producedBy: 'test-agent', id: 'REQ-1', kind: 'non-functional', title: 'Order page answers in time',
  acceptanceCriteria: [{ given: 'a load of 200 requests per second', when: 'a person opens an order', then }], priority: 'must', ...over,
});
const files = (...docs) => Object.fromEntries(docs.map((d, i) => [`docs/requirements/${i}.json`, JSON.stringify(d)]));

test('the fixtures are requirement.v1 artifacts', () => {
  const { schema, dir } = loadSchema('requirement.v1');
  assert.deepEqual(validate(schema, nfr('the page is fast'), { schemaDir: dir }), []);
});

test('a non-functional requirement without a measurable target -> 1, named', () => {
  const r = check(files(nfr('the page is fast'), nfr('the 95th percentile is at most 300 ms', { id: 'REQ-2' })));
  assert.equal(r.code, 1);
  assert.deepEqual(r.findings, [{ file: 'docs/requirements/0.json', id: 'REQ-1', title: 'Order page answers in time' }]);
  assert.equal(r.checked, 2);
});

test('each one with a target -> 0', () => {
  assert.equal(check(files(nfr('the answer arrives within 300 ms'))).code, 0);
});

test('a number in the condition is not a target', () => {
  assert.equal(check(files(nfr('the page feels fast'))).code, 1);
});

test('a functional requirement is not judged', () => {
  assert.deepEqual(check(files(nfr('the total is shown', { kind: 'functional' }), nfr('p95 <= 300 ms'))).findings, []);
});

test('a list of requirements, and the blackboard that git ignores, are read', () => {
  const r = check({ '.gitignore': '.emberdoor/blackboard/\n', '.emberdoor/blackboard/w1/requirements-analyst.json': JSON.stringify([nfr('it is quick'), nfr('99.9% monthly', { id: 'REQ-2' })]) });
  assert.deepEqual([r.code, r.checked, r.findings.map((f) => f.id)], [1, 2, ['REQ-1']]);
});

test('nothing to judge, a broken file or a wrong argument -> 2', () => {
  assert.equal(check({ 'a.md': 'no requirement' }).code, 2, 'no requirement at all');
  assert.equal(check(files(nfr('the total is shown', { kind: 'functional' }))).code, 2, 'none of them is non-functional');
  const broken = check({ ...files(nfr('it is quick')), 'docs/requirements/x.json': '{ "schema": "requirement.v1", ' });
  assert.deepEqual([broken.code, broken.findings.length], [2, 1]);
  assert.equal(start(folder({ 'a.md': 'x' }), '--no-such-option').status, 2);
});

test('what counts as a target', () => {
  for (const s of ['at most 300 ms', 'p95 ≤ 300 ms', '99.9% monthly', 'within 30 days', 'RPO <= 15 min', 'zero critical violations', 'no more than two retries', 'WCAG 2.2 Level AA', 'at least 5 000 sessions', 'fewer than 1 in 1000 requests fails', 'the image is below 200 MB']) assert.ok(hasTarget(s), s);
  for (const s of ['done in 2 steps or so', 'about 300 ms', 'within roughly 2 seconds', 'around 5 clicks', '~99% monthly', 'circa 10 minutes', 'within 300 ms or thereabouts', '3 or so retries', 'more or less 20 errors']) assert.ok(!hasTarget(s), `a hedge is no target: ${s}`);
  for (const s of ['about the order: at most 2 clicks', 'about 200 ms, and never more than 300 ms', 'within 2 minutes or the call fails', 'in 2 steps']) assert.ok(hasTarget(s), s);
  for (const s of ['fast', 'HTTP 200 is returned', 'secure and robust', 'as in version 2', 'see section 4', 'scalable to many users', 'no user is lost']) assert.ok(!hasTarget(s), s);
});
