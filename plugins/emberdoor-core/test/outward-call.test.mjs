/** REQ-DELIV-014: the shell gate asks before what the delivery cycle does that others see. */
import assert from 'node:assert/strict';
import path from 'node:path';
import { after, test } from 'node:test';

import { STATE_DIRS } from '../lib/names.mjs';
import { deploysOf, outwardCalls } from '../lib/outward-call.mjs';
import { bash, cleanUp, hook, put, temp } from './helpers/decision-project.mjs';

after(cleanUp);
const STATE = STATE_DIRS.at(-1);
const environments = [
  { id: 'team-a', commands: { deploy: ['sh', 'ci/deploy.sh'] } },
  { id: 'produzione', commands: { deploy: ['sh', 'ci/deploy.sh'] } },
  { id: 'cluster', commands: { deploy: ['kubectl', 'apply', '-f', 'k8s/app.yaml'] } },
  { id: 'inline', commands: { deploy: ['bash', '-c', 'shipit --to prod'] } },
  { id: 'none' },
];
function project(file = { environments }) {
  const root = temp('outward-');
  put(root, path.join(STATE, 'config.json'), { enforcement: 'strict' });
  if (file) put(root, path.join(STATE, 'delivery.json'), file);
  return root;
}
const root = project();

test('the deploy command is asked, with the environments it is for', () => {
  for (const c of ['sh ci/deploy.sh', 'bash -x ./ci/deploy.sh', './ci/deploy.sh', `cd ci && sh deploy.sh`, 'TAG=1 sudo sh ci/deploy.sh', 'npm test && sh ci/deploy.sh > log', "bash -c 'sh ci/deploy.sh'", 'echo "$(sh ci/deploy.sh)"', 'sh "ci/deploy.sh"', 'timeout 60 sh ci/deploy.sh']) {
    const r = bash(root, c);
    assert.deepEqual([r.decision, /outward-command.*team-a, produzione/s.test(r.reason)], ['ask', true], `${c}: ${r.reason}`);
  }
  for (const c of ['kubectl --context prod apply -f k8s/app.yaml', 'shipit --to prod']) assert.equal(bash(root, c).decision, 'ask', c);
});

test('reading the script, another command and a mention are not asked', () => {
  for (const c of ['cat ci/deploy.sh', 'cd x && cat ci/deploy.sh', 'git add ci/deploy.sh', 'chmod +x ci/deploy.sh', 'grep -n sh ci/deploy.sh', 'kubectl get pods', 'sh ci/test.sh', 'git commit -m "sh ci/deploy.sh is new"', 'emberdoor delivery check', 'emberdoor delivery setup --plan']) {
    const r = bash(root, c);
    assert.equal(r.decision, 'none', `${c}: ${r.reason}`);
  }
});

test('setup --apply is asked, with or without a delivery file, and what an unreadable file holds is not guessed', () => {
  for (const r of [root, project(null), project('{ not json')]) {
    for (const c of ['emberdoor delivery setup --apply', 'npx emberdoor delivery setup --json --apply', 'node /opt/bin/emberdoor.mjs delivery setup --apply']) {
      const said = bash(r, c);
      assert.deepEqual([said.decision, /setup --apply/.test(said.reason)], ['ask', true], c);
    }
  }
  assert.equal(bash(project('{ not json'), 'sh ci/deploy.sh').decision, 'none');
  for (const odd of [{ environments: 'x' }, { environments: [null, { commands: { deploy: 'sh x' } }, { commands: { deploy: [1] } }, { commands: { deploy: [] } }] }, []]) assert.equal(bash(project(odd), 'ls').decision, 'none', JSON.stringify(odd));
});

test('a command that a skill injects cannot be asked, so it is denied', () => {
  const r = bash(root, 'sh ci/deploy.sh', { hook_event_name: 'PreSkillShellCommand', command_name: 'ship' });
  assert.deepEqual([r.decision, /outward-command/.test(r.reason)], ['deny', true]);
});

test('PowerShell runs the same command', () => {
  const r = hook(project({ environments: [{ id: 'live', commands: { deploy: ['pwsh', '-File', 'ci/deploy.ps1'] } }] }), 'guard-bash.mjs', { tool_name: 'PowerShell', tool_input: { command: '& .\\ci\\deploy.ps1' } });
  assert.deepEqual([r.decision, /for live/.test(r.reason)], ['ask', true], r.reason);
});

test('an override suspends the question, and only that one', () => {
  const free = project();
  put(free, path.join(STATE, 'overrides.json'), { overrides: [{ gate: 'outward-command', reason: 'the pipeline is rehearsed by hand', expires: '2999-01-01' }] });
  assert.equal(bash(free, 'sh ci/deploy.sh').decision, 'none');
  assert.equal(bash(free, 'sh ci/deploy.sh; rm -rf x').decision, 'deny');
});

test('the work grows with the length of the command, not faster', () => {
  const deploys = deploysOf([root]);
  const time = (n) => { const t = process.hrtime.bigint(); outwardCalls([`${'sh ci/other.sh ; '.repeat(n)}sh ci/deploy.sh`], deploys); return Number(process.hrtime.bigint() - t); };
  time(2000);
  assert.ok(time(5000) < 1e9);
});
