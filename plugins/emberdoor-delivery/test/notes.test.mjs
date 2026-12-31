// What the check says when the delivery file and the code platform do not agree, or nothing can be asked.
import { test, after } from 'node:test';
import assert from 'node:assert/strict';

import { run } from '../lib/cli.mjs';
import { MARKER_TOKEN, cleanTemps, emberdoorJson, project, tenant } from './fixtures/project.mjs';
import { recordingServer, fakeTime } from './fixtures/server.mjs';
import { kernel } from './fixtures/kernel.mjs';

const servers = [];
after(async () => { for (const s of servers) await s.close(); cleanTemps(); });
const cap = (r, id) => r.data.capabilities.find((c) => c.id === id);
const said = (c) => Object.fromEntries(c.notes.map((n) => [n.code, n.text]));

test('rules between fields are said in words, and the exit code is 1', () => {
  const cases = [
    [(t) => { t.endToEnd = { skip: true, reason: 'nothing to drive yet', command: ['node', 'ci/e2e.mjs'] }; }, 'command-and-skip', 'give a command or a skip, not both'],
    [(t) => { delete t.endToEnd.results; }, 'command-and-results', 'needs command and results, or skip with a reason'],
    [(t) => { t.components[0].stack = 'custom'; delete t.components[0].verify; }, 'custom-needs-verify', 'the stack custom needs verify'],
    [(t) => { t.stateLabels = [{ kind: 'task', state: 'planned', label: 'a' }, { kind: 'task', state: 'planned', label: 'b' }]; }, 'repeated-label', 'one state has two labels'],
  ];
  for (const [change, code, text] of cases) {
    const r = emberdoorJson(project(tenant(change)), ['check']);
    assert.equal(r.status, 1, r.all);
    assert.equal(r.data.problems.find((p) => p.code === code)?.text, text, r.all);
  }
});

test('an environment that lists nobody is said so, and the exit code stays the same', () => {
  const nobody = (t) => { const p = t.environments.find((e) => e.id === 'production'); delete p.approvers; };
  const before = emberdoorJson(project(tenant()), ['check']);
  const r = emberdoorJson(project(tenant(nobody)), ['check']);
  assert.equal(r.status, before.status, r.all);
  assert.match(said(cap(r, 'approval:production'))['nobody-may-approve'], /nobody may approve here/);
  assert.equal(said(cap(before, 'approval:production'))['nobody-may-approve'], undefined);
});

const REPO = '/repos/example/orders';
const environment = (reviewers) => ({ json: { id: 1, name: 'x', can_admins_bypass: false, protection_rules: [{ type: 'required_reviewers', prevent_self_review: true, reviewers }] } });

async function online({ file = tenant(), routes = {}, token = MARKER_TOKEN, baseUrl } = {}) {
  const server = await recordingServer(routes);
  servers.push(server);
  const time = fakeTime();
  const out = [];
  const status = await run(['check', '--online', '--json'], {
    root: project(file), kernel, env: { FORGE_READ_TOKEN: token }, out: (s) => out.push(s), errOut: (s) => out.push(s),
    http: { client: { baseUrl: baseUrl ?? server.url, now: time.now, sleep: time.sleep, random: () => 0 } },
  });
  return { status, data: JSON.parse(out.join('\n')), server };
}

test('a platform that holds a job the file calls manual, with a team as reviewer, is said so', async () => {
  const answer = (name) => ({ ...environment([{ type: 'Team', reviewer: { id: 7 } }]), json: { ...environment([{ type: 'Team', reviewer: { id: 7 } }]).json, name } });
  const r = await online({
    file: tenant((t) => { t.environments.find((e) => e.id === 'production').approval = 'manual'; }),
    routes: { [`GET ${REPO}`]: { json: { private: false, full_name: 'example/orders' } }, [`GET ${REPO}/branches/main`]: { json: { name: 'main', protected: true } }, [`GET ${REPO}/environments/acceptance`]: answer('acceptance'), [`GET ${REPO}/environments/production`]: answer('production') },
  });
  const notes = said(cap(r, 'approval:production'));
  assert.equal(notes['file-says-manual'], 'The delivery file says "manual"; the platform does hold the job.');
  assert.equal(notes['team-reviewer'], 'A team is a reviewer; its members were not read.');
});

test('an environment with no name on the platform is not asked about', async () => {
  const r = await online({
    file: tenant((t) => { delete t.environments.find((e) => e.id === 'production').forgeEnvironment; }),
    routes: { [`GET ${REPO}`]: { json: { private: false, full_name: 'example/orders' } } },
  });
  const c = cap(r, 'approval:production');
  assert.equal(c.state, 'could-not-measure');
  assert.equal(c.reason.text, 'the environment names no forgeEnvironment');
  assert.ok(!r.server.calls.some((call) => JSON.stringify(call).includes('environments/production')));
});

test('no code platform, or no variable named: nothing is sent; a finding is 1, only unread is 2', async () => {
  for (const [change, code, text, exit] of [
    [(t) => { delete t.forge; }, 'no-code-platform', 'the delivery file names no code platform', 1],
    [(t) => { delete t.forge.credentials; }, 'no-variable-named', 'forge.credentials.token names no variable', 2],
  ]) {
    const r = await online({ file: tenant(change) });
    assert.equal(r.server.calls.length, 0);
    assert.equal(cap(r, 'approval:production').reason?.code, code, JSON.stringify(r.data));
    assert.equal(cap(r, 'approval:production').reason.text, text);
    assert.equal(r.status, exit);
    // A finding outranks what was not read (lib/check.mjs): 1 only when a part is a finding.
    assert.equal(r.data.capabilities.some((c) => c.finding), exit === 1, code);
  }
});

test('a platform that cannot be reached: exit 2, and it is named', async () => {
  const closed = await recordingServer({});
  await closed.close();
  const r = await online({ baseUrl: closed.url });
  assert.equal(r.status, 2, JSON.stringify(r.data));
  assert.equal(cap(r, 'approval:production').reason.text, 'GitHub could not be reached');
});
