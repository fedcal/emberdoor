// M156 · nothing goes to production without a recent rehearsal of the way back: REQ-DELIV-040, -044.
import { test, describe, afterEach, after } from 'node:test';
import assert from 'node:assert/strict';
import { run } from '../lib/cli.mjs';
import { rehearsalJob } from '../lib/deploy-job.mjs';
import { entryOf, fileOfRun } from '../lib/environment-runs.mjs';
import { renderPromote } from '../lib/promote.mjs';
import { cycle } from './fixtures/cycle.mjs';
import { at, digestsOf, rehearsal } from './fixtures/history.mjs';
import { kernel } from './fixtures/kernel.mjs';
import { git } from './fixtures/platform.mjs';
import { cleanTemps } from './fixtures/project.mjs';
import { runJob } from './fixtures/runner.mjs';
import { shellTarget, shellTenant } from './fixtures/shell-target.mjs';

let c;
afterEach(async () => { await c?.close(); c = null; });
after(cleanTemps);

/** An approved release, with what was rehearsed in acceptance. */
async function approved(runs) {
  c ??= await cycle();
  c.upTo(145);
  c.p.state.environments.acceptance = { id: 'acceptance', runs: runs({ commit: git(c.p.remote, ['rev-parse', 'main~1']) }) };
  return c.promote();
}
const checkOf = (r) => r.promotion.checks.find((x) => x.id === 'rehearsal');

test('a recent rehearsal lets the release go on, and the answer says when it was', async () => {
  const r = await approved((base) => [rehearsal(base)]);
  assert.equal(r.exitCode, 0, r.reason);
  assert.deepEqual(r.rollback, { possible: true, rehearsal: { at: at(-600), ref: 'run/900' } });
  assert.ok(renderPromote(r, { page: true }, kernel).includes(`Can be rolled back. Last rehearsal: ${at(-600)}`));
});

test('without one, with an old one or with one that proves nothing, production is refused with the reason', async () => {
  const old = new Date(Date.parse(at(0)) - 91 * 86_400_000).toISOString().replace('.000Z', 'Z');
  const cases = [
    [() => [], /never rehearsed/],
    [(b) => [rehearsal({ ...b, at: old })], /older than 90 days/],
    [(b) => [rehearsal({ ...b, ended: 'bad' })], /did not end well/],
    [(b) => [rehearsal({ ...b, onMain: false })], /not run the pipeline of the default branch/],
    [(b) => [rehearsal({ ...b, asked: digestsOf('r5') })], /does not show that another version was deployed/],
    [(b) => [rehearsal({ ...b, after: digestsOf('r6') })], /did not come back/],
    [(b) => [rehearsal({ ...b, after: null })], /does not show/],
    [(b) => [rehearsal({ ...b, job: 'deployment', asked: null })], /never rehearsed/],
    [() => [rehearsal({ commit: 'f'.repeat(40) })], /cannot be read/],
  ];
  for (const [runs, reason] of cases) {
    const r = await approved(runs);
    assert.equal(r.exitCode, 1, String(reason));
    assert.deepEqual([checkOf(r).status, reason.test(checkOf(r).reason)], ['fail', true], checkOf(r).reason);
  }
});

test('a rehearsal of another way of deploying does not count any more', async () => {
  c = await cycle();
  c.p.changeTenant((t) => { t.environments.find((e) => e.role === 'production').commands.deploy.push('--other'); });
  const r = await approved((base) => [rehearsal(base)]);
  // `main~1` is the squash of the task, which has the commands of before.
  assert.match(checkOf(r).reason, /the way of deploying changed/);
  assert.equal(r.exitCode, 1);
});

test('when the platform does not say what was rehearsed, the answer is no yes and no no', async () => {
  c = await cycle();
  c.upTo(145);
  c.p.state.environments.acceptance = { raw: { status: 500, json: {} } };
  const r = await c.promote();
  assert.deepEqual([r.exitCode, checkOf(r).status], [2, 'could-not-measure']);
});

describe('a rehearsal in the record', () => {
  test('the one that the platform confirms is written there, with its time, once', async () => {
    await approved((base) => [rehearsal(base)]);
    await c.promote();
    const copies = Object.entries(c.p.record()).filter(([f]) => f.startsWith('environments/acceptance/'));
    assert.equal(copies.length, 1);
    assert.equal(JSON.parse(copies[0][1]).run.at, at(-600));
  });
  test('one written by hand, with no run behind it or with a run that did something else, opens nothing', async () => {
    for (const runs of [() => [], (b) => [rehearsal({ ...b, ended: 'bad' })]]) {
      await approved(runs);
      const { path, bytes } = fileOfRun(entryOf({ tenant: 'orders' }, 'acceptance', rehearsal({ commit: git(c.p.remote, ['rev-parse', 'main']) })));
      if (!Object.hasOwn(c.p.record(), path)) c.addToRecord(path, bytes);
      const r = await c.promote();
      assert.equal(r.exitCode, 1, r.reason);
      assert.equal(checkOf(r).status, 'fail');
      await c.close();
      c = null;
    }
  });
});

test('the job of a rehearsal deploys the version that is asked for, goes back, and tests what it came back to', async () => {
  const tenant = shellTenant();
  c = await cycle({ tenant });
  c.upTo(95);
  const target = shellTarget(c.root);
  const [NEW, OLD] = ['r7', 'r6'].map((r) => Object.fromEntries(digestsOf(r).map((d) => [d.component, d.digest])));
  for (const id of ['api', 'web']) target.runs('acceptance', id, OLD[id]);
  const emberdoor = async (args) => {
    const lines = [];
    const { root, env, http } = c.ctx();
    const code = await run(args, { root, kernel, env: { ...env, ...target.env }, http, out: (s) => lines.push(s), errOut: () => {} });
    return { code, out: lines.join('\n') };
  };
  const acceptance = tenant.environments.find((e) => e.id === 'acceptance');
  const rehearse = () => runJob(rehearsalJob(tenant, acceptance, { ask: ['--release', 'r-7'] }), { root: c.root, emberdoor, env: { ...c.ctx().env, ...target.env }, limitMs: 4000 });
  const good = await rehearse();
  assert.equal(good.ok, true, JSON.stringify([good.steps, good.read('emberdoor-promotion.json').reason]));
  assert.deepEqual(target.calls(), [`api ${NEW.api}`, `web ${NEW.web}`, `web ${OLD.web}`, `api ${OLD.api}`]);
  assert.deepEqual(target.seen('acceptance', 'api'), [OLD.api, OLD.api]);
  target.say('refuse-web');
  const bad = await rehearse();
  assert.equal(bad.ok, false, 'the new version was never whole, so nothing was rehearsed');
  assert.deepEqual(target.seen('acceptance', 'api'), [OLD.api, OLD.api], 'and it still went back');
});
