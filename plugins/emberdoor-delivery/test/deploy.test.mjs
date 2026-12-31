// M155 · the outcome of a deployment is what runs there, not what the command said: REQ-DELIV-049, and the order of -045.
// The steps of the generated job run on a fixture platform; deploy, observe and verify are real shell scripts.
import { test, describe, beforeEach, afterEach, after } from 'node:test';
import assert from 'node:assert/strict';

import { run } from '../lib/cli.mjs';
import { deployJob } from '../lib/deploy-job.mjs';
import { digestsIn, outcomeOfDeploy } from '../lib/observe.mjs';
import { cycle } from './fixtures/cycle.mjs';
import { digestsOf } from './fixtures/history.mjs';
import { kernel } from './fixtures/kernel.mjs';
import { cleanTemps } from './fixtures/project.mjs';
import { runJob } from './fixtures/runner.mjs';
import { shellTarget, shellTenant } from './fixtures/shell-target.mjs';

const [NEW, OLD] = ['r7', 'r6'].map((r) => Object.fromEntries(digestsOf(r).map((d) => [d.component, d.digest])));
const WORK = 'development';
/** Longer than every script needs, and far shorter than the ones that hang. */
const LIMIT = 4000;

let c;
let target;
const tenant = shellTenant();
beforeEach(async () => {
  c = await cycle({ tenant });
  c.upTo(56);
  target = shellTarget(c.root);
  for (const id of ['api', 'web']) target.runs(WORK, id, OLD[id]);
});
afterEach(() => c.close());
after(cleanTemps);

async function emberdoor(args) {
  const lines = [];
  const { root, env, http } = c.ctx();
  const code = await run(args, { root, kernel, env: { ...env, ...target.env }, http, out: (s) => lines.push(s), errOut: () => {} });
  return { code, out: lines.join('\n') };
}
const deploy = (edit = (e) => e) => {
  const environment = edit(structuredClone(tenant.environments.find((e) => e.id === WORK)));
  const job = deployJob(tenant, environment, { ask: ['--branch', 'feature/ORD-142', '--commit', c.commit] });
  return runJob(job, { root: c.root, emberdoor, env: { ...c.ctx().env, ...target.env }, limitMs: LIMIT });
};
const outcome = (r, id) => r.steps.find((s) => s.id === id).outcome;
const back = (e) => ({ ...e, rollback: { strategy: 'previous-digest' } });

test('a deployment that goes well: each component once, looked at before and after', async () => {
  const r = await deploy();
  assert.equal(r.ok, true, JSON.stringify(r.steps));
  assert.deepEqual(target.calls(), [`api ${NEW.api}`, `web ${NEW.web}`]);
  assert.equal(r.read('emberdoor-after.json').verdict, 'deployed');
  assert.deepEqual(target.seen(WORK, 'web'), [NEW.web, NEW.web]);
});

describe('a deploy command that hangs is stopped, the environment is looked at, and nothing is deployed a second time blind', () => {
  test('it had done its work: the new digests are there, and the job goes on to the verification', async () => {
    target.say('hang-after-web');
    const r = await deploy();
    assert.deepEqual([outcome(r, 'deploy-web'), outcome(r, 'settled'), outcome(r, 'verify'), r.ok], ['bad', 'good', 'good', true], JSON.stringify(r.steps));
    assert.deepEqual(target.calls(), [`api ${NEW.api}`, `web ${NEW.web}`]);
    assert.equal(r.read('emberdoor-after.json').verdict, 'deployed');
  });

  test('it was the first of two: the second is not started, and the environment is known to be mixed', async () => {
    target.say('hang-after-api');
    const r = await deploy();
    assert.deepEqual([outcome(r, 'deploy-api'), outcome(r, 'deploy-web'), outcome(r, 'verify'), r.ok], ['bad', 'skipped', 'skipped', false]);
    assert.deepEqual(target.calls(), [`api ${NEW.api}`]);
    assert.equal(r.read('emberdoor-after.json').verdict, 'mixed');
  });

  test('it had done nothing: the old digests are there, so the deployment failed', async () => {
    target.say('hang-before-api');
    const r = await deploy();
    assert.deepEqual([r.ok, r.read('emberdoor-after.json').verdict, outcome(r, 'verify')], [false, 'not-deployed', 'skipped']);
    assert.equal(target.calls().length, 1);
  });

  test('it stopped half way: the targets differ, nothing is verified, and the next run deploys nothing', async () => {
    target.say('hang-between-api');
    const r = await deploy();
    assert.deepEqual([r.ok, r.read('emberdoor-after.json').verdict], [false, 'mixed']);
    target.unsay('hang-between-api');
    const next = await deploy();
    assert.deepEqual([outcome(next, 'before'), outcome(next, 'decide'), next.read('emberdoor-before.json').verdict], ['bad', 'skipped', 'mixed']);
    assert.equal(target.calls().length, 1, 'no second deployment');
  });

  test('nobody can look afterwards: unknown, exit 2, nothing goes on, and nothing goes back either', async () => {
    target.say('blind-after-web');
    const r = await deploy(back);
    const settled = r.steps.find((x) => x.id === 'settled');
    assert.deepEqual([settled.exit, r.read('emberdoor-after.json').verdict], [2, 'unknown']);
    assert.deepEqual(['verify', 'back-web', 'back-api', 'returned'].map((id) => outcome(r, id)), Array(4).fill('skipped'));
    assert.equal(target.calls().length, 2);
  });
});

describe('going back, where the delivery file says so', () => {
  test('one component is new and the other failed: both get their old digests, the last one first', async () => {
    target.say('refuse-web');
    const run_ = deploy(back);
    const r = await run_;
    assert.equal(r.read('emberdoor-after.json').verdict, 'mixed');
    assert.deepEqual(target.calls(), [`api ${NEW.api}`, `web ${NEW.web}`, `web ${OLD.web}`, `api ${OLD.api}`]);
    assert.deepEqual([outcome(r, 'returned'), r.ok], ['good', false], 'the environment is as before, and the run is still a failed one');
    assert.deepEqual(target.seen(WORK, 'api'), [OLD.api, OLD.api]);
  });

  test('the new digests are there and do not pass: they are taken back', async () => {
    target.say('sick');
    const r = await deploy(back);
    assert.deepEqual([outcome(r, 'settled'), outcome(r, 'verify'), outcome(r, 'returned')], ['good', 'bad', 'good']);
    assert.deepEqual(target.seen(WORK, 'web'), [OLD.web, OLD.web]);
  });
});

describe('only a clean pass of the verification keeps the new version', () => {
  const ends = { 'exit 1': 'exit 1', 'exit 2': 'exit 2', 'exit 3': 'exit 3', 'another code': 'exit 77', 'a limit of time': 'exec sleep 30', 'a kill': 'kill -9 $$', 'no such command': null };
  for (const [name, does] of Object.entries(ends)) {
    test(`${name}: the old digests come back, and the run is a failed one`, async () => {
      const r = await deploy((e) => ({ ...back(e), commands: { ...e.commands, verify: does ? ['sh', '-c', does] : ['no-such-program-here'] } }));
      assert.deepEqual(['settled', 'verify', 'back-web', 'back-api', 'returned'].map((id) => outcome(r, id)), ['good', 'bad', 'good', 'good', 'good'], JSON.stringify(r.steps));
      assert.deepEqual([target.seen(WORK, 'web'), r.ok], [[OLD.web, OLD.web], false]);
    });
  }
  test('and a clean pass keeps it', async () => {
    const r = await deploy(back);
    assert.deepEqual([outcome(r, 'verify'), outcome(r, 'back-web'), r.ok], ['good', 'skipped', true]);
  });
});

test('nothing is deployed when the promotion is refused, or when nobody can say what runs there', async () => {
  c.p.state.tasks['ORD-142'].tests.find((t) => t.kind === 'unit').status = 'fail';
  assert.equal(outcome(await deploy(), 'decide'), 'bad');
  target.say('blind');
  assert.equal(outcome(await deploy(), 'before'), 'bad');
  assert.deepEqual(target.calls(), []);
});

test('the job that deploys writes nothing to the repository', async () => {
  const before = c.p.record();
  await deploy();
  assert.deepEqual(c.p.record(), before);
});

describe('what one look means', () => {
  const seen = (...targets) => [{ id: 'api', status: 'pass', targets }];
  const [now, old] = [new Map([['api', NEW.api]]), new Map([['api', OLD.api]])];
  test('every target counts', () => {
    assert.equal(outcomeOfDeploy(seen(NEW.api, NEW.api), now, old), 'deployed');
    assert.equal(outcomeOfDeploy(seen(NEW.api, OLD.api), now, old), 'mixed');
    assert.equal(outcomeOfDeploy(seen(OLD.api), now, old), 'not-deployed');
    assert.equal(outcomeOfDeploy(seen(), now, old), 'mixed', 'nothing runs there any more');
    assert.equal(outcomeOfDeploy(seen(), now, new Map([['api', null]])), 'not-deployed', 'nothing ran there before either');
    assert.equal(outcomeOfDeploy([{ id: 'api', status: 'could-not-measure', targets: [] }], now, old), 'unknown');
  });
  test('a file that is not an answer gives no digest', () => {
    for (const text of ['', '[]', '{}', '{"components":[]}', '{"components":[{"id":"api","digest":"latest"}]}', '{"command":"observe","verdict":"could-not-measure","components":[]}']) assert.equal(digestsIn(text), null, text);
  });
});
