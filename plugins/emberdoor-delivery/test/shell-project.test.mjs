// M154 · a project that is deployed by shell scripts reaches production with no change to the engine: REQ-DELIV-015.
// The scripts are real processes. The platform of the fixture reports only what they did: the digests that `observe` printed, the
// exit code of `verify`, and the result files that the functional tests wrote.
import { test, afterEach, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { run } from '../lib/cli.mjs';
import { deployJob } from '../lib/deploy-job.mjs';
import { cycle } from './fixtures/cycle.mjs';
import { at, digestsOf, person } from './fixtures/history.mjs';
import { kernel } from './fixtures/kernel.mjs';
import { cleanTemps } from './fixtures/project.mjs';
import { runJob } from './fixtures/runner.mjs';
import { shellTarget, shellTenant } from './fixtures/shell-target.mjs';

const FUNCTIONAL = `set -eu
mkdir -p functional/reports
seen=$(sh ci/observe.sh | sort -u | wc -l | tr -d ' ')
if [ "$seen" = 1 ]; then body=''; else body='<failure message="no single digest"/>'; fi
printf '<testsuite name="orders"><testcase name="one digest answers" classname="orders">%s</testcase></testsuite>' "$body" > functional/reports/out.xml
`;
const tenant = shellTenant((t) => { for (const e of t.environments) if (e.functional) e.functional.command = ['sh', 'ci/functional.sh']; });
const environmentOf = (id) => tenant.environments.find((e) => e.id === id);

let c;
let target;
let minute;
afterEach(() => c.close());
after(cleanTemps);

async function emberdoor(args) {
  const lines = [];
  const { root, env, http } = c.ctx();
  const code = await run(args, { root, kernel, env: { ...env, ...target.env }, http, out: (s) => lines.push(s), errOut: () => {} });
  return { code, out: lines.join('\n') };
}

/** Run the job of one environment, then put what the scripts really did into the facts of the platform. */
async function deployTo(id, ask, facts) {
  const environment = environmentOf(id);
  const job = await runJob(deployJob(tenant, environment, { ask }), { root: c.root, emberdoor, env: { ...c.ctx().env, ...target.env } });
  const settled = job.steps.find((s) => s.id === 'settled');
  if (settled.outcome === 'skipped') return job;
  const digests = job.read('emberdoor-after.json').components.map((x) => ({ component: x.id, digest: x.targets[0] }));
  const next = (more) => { minute += 1; return { environment: id, at: at(minute), ref: `run/${2000 + minute}`, ...more }; };
  facts.deployments.push(next({ status: settled.outcome === 'good' ? 'succeeded' : 'failed', digests }));
  facts.observations.push(next({ digests }));
  const verify = job.steps.find((s) => s.id === 'verify');
  facts.tests.push(next({ kind: 'verify', status: verify.exit === 0 ? 'pass' : 'fail', ran: 1, skipped: 0, commit: c.commit, digests }));
  if (environment.functional) {
    const { spawnSync } = await import('node:child_process');
    fs.rmSync(path.join(c.root, 'functional'), { recursive: true, force: true });
    spawnSync('sh', ['ci/functional.sh'], { cwd: c.root, env: { ...c.ctx().env, ...target.env, EMBERDOOR_ENVIRONMENT: id, EMBERDOOR_COMPONENT: 'api' } });
    const { evidence } = JSON.parse((await emberdoor(['results', 'functional', '--environment', id, '--json'])).out);
    facts.tests.push(next({ kind: 'functional', status: evidence.status, ran: evidence.ran, skipped: evidence.skipped, commit: c.commit, digests }));
  }
  return job;
}
const stateOf = async (kind, id) => (await c.reconcile({ [kind]: id })).subjects.find((s) => s.id === id).state;
const nothingDeployed = (f) => { f.deployments = []; f.observations = []; f.tests = f.tests.filter((t) => !t.environment); };

test('from the pull request to production, with nothing but shell scripts', async () => {
  c = await cycle({ tenant, task: (f) => { nothingDeployed(f); f.changes[0].merged = null; }, release: (f) => { nothingDeployed(f); f.decisions = []; } });
  target = shellTarget(c.root);
  fs.writeFileSync(path.join(c.root, 'ci', 'functional.sh'), FUNCTIONAL);
  const task = c.p.state.tasks['ORD-142'];
  const release = c.p.state.releases['r-7'];
  minute = 60;

  const development = await deployTo('development', ['--branch', 'feature/ORD-142', '--commit', c.commit], task);
  assert.equal(development.ok, true, JSON.stringify(development.steps));
  assert.equal(await stateOf('task', 'ORD-142'), 'mergeable');
  task.changes[0].merged = { commit: c.main, at: at(80) };

  minute = 95;
  const ask = ['--release', 'r-7', '--commit', c.main];
  assert.equal((await deployTo('acceptance', ask, release)).ok, true);
  assert.equal(await stateOf('release', 'r-7'), 'in_acceptance');

  // Nobody accepted it, then nobody approved it: the job of production deploys nothing.
  assert.deepEqual((await deployTo('production', ask, release)).steps.find((s) => s.id === 'decide').exit, 2);
  release.decisions.push({ kind: 'accepted', environment: 'acceptance', enforcement: 'enforced', by: person('1001'), at: at(120), ref: 'approval/120' });
  assert.equal(await stateOf('release', 'r-7'), 'awaiting_approval');
  assert.deepEqual((await deployTo('production', ask, release)).steps.find((s) => s.id === 'decide').exit, 2);
  assert.deepEqual(target.seen('production', 'api'), [null, null]);

  release.decisions.push({ kind: 'approved', environment: 'production', enforcement: 'enforced', by: person('1002'), at: at(140), ref: 'approval/140' });
  minute = 150;
  const production = await deployTo('production', ask, release);
  assert.equal(production.ok, true, JSON.stringify(production.steps));
  release.tests.push({ ...release.tests.at(-1), at: at(190), ref: 'run/2190' });
  assert.equal(await stateOf('release', 'r-7'), 'live');
  assert.equal(await stateOf('task', 'ORD-142'), 'delivered');

  for (const [i, id] of ['api', 'web'].entries()) assert.deepEqual(target.seen('production', id), Array(2).fill(digestsOf('r7')[i].digest));
  assert.equal(target.calls().length, 6, 'three environments, two components, once each');
});

test('the same project with scripts that fail does not get further', async () => {
  c = await cycle({ tenant, task: (f) => { nothingDeployed(f); f.changes[0].merged = null; } });
  target = shellTarget(c.root);
  fs.writeFileSync(path.join(c.root, 'ci', 'functional.sh'), FUNCTIONAL);
  minute = 60;
  target.say('sick');
  const job = await deployTo('development', ['--branch', 'feature/ORD-142', '--commit', c.commit], c.p.state.tasks['ORD-142']);
  assert.equal(job.ok, false);
  assert.equal(await stateOf('task', 'ORD-142'), 'in_development');
});
