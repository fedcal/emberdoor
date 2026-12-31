// The finished jobs of the printed pipeline count while its run goes on: the job that asks runs inside it. A server on this machine
// answers as GitHub's API is described; nothing here was tried on GitHub.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';

import { textsIn } from '../lib/adapters/github-artifact.mjs';
import { promote } from '../lib/promote.mjs';
import { reconcile } from '../lib/reconcile.mjs';
import { at, digestsOf, sha } from './fixtures/history.mjs';
import { history, routes, run as check, suite } from './fixtures/github-history.mjs';
import { RUN, digestOf, ownRun, storage, zipOf } from './fixtures/github-own.mjs';
import { platform } from './fixtures/platform.mjs';
import { MARKER_TOKEN, cleanTemps, tenant } from './fixtures/project.mjs';
import { recordingServer } from './fixtures/server.mjs';

const open = [];
after(async () => { for (const x of open) await x.close(); cleanTemps(); });

const file = () => tenant((t) => { t.tracker = { provider: 'github', project: 'example/orders', credentials: { token: 'FORGE_READ_TOKEN' } }; });

async function project({ now, edit, change = () => {}, over } = {}) {
  const p = await platform({ tenant: file() });
  const data = history((d) => { d.statuses.two = []; ownRun(d, { now, edit }); change(d); });
  const kept = await recordingServer((key) => storage(data)(key));
  data.storage = kept.url;
  const server = await recordingServer((key) => routes(data, over)(key));
  open.push(p, server, kept);
  const root = p.clone();
  const ctx = () => { const base = p.ctx(root); return { ...base, http: { client: { ...base.http.client, baseUrl: server.url } } }; };
  return { p, data, server, kept, ctx, ask: () => reconcile(ctx(), { task: '70' }) };
}
const subject = (r) => r.subjects[0];
/** What a step says, without when it was written. */
const plain = (r) => subject(r).added.map((s) => ({ to: s.to, at: s.at, cause: s.cause }));

describe('a run that still goes on', () => {
  test('its finished jobs take the task to ready to merge, and the finished run gives the very same steps', async () => {
    const going = await project({ now: 65 });
    const first = await going.ask();
    assert.deepEqual([first.exitCode, subject(first).state], [0, 'mergeable'], JSON.stringify(first));
    const done = await project({ now: 66 });
    const second = await done.ask();
    assert.deepEqual(plain(second), plain(first));
    // The record that was begun during the run is right after it as well: nothing is added, and nothing refused.
    ownRun(going.data, { now: 66 });
    const again = await going.ask();
    assert.deepEqual([again.exitCode, subject(again).outcome, subject(again).added], [0, 'ok', []], JSON.stringify(again));
  });

  test('each job counts from its end, and the one that runs says nothing', async () => {
    const x = await project({ now: 41 });
    const seen = [];
    for (const now of [41, 46, 50, 56, 60, 63]) {
      ownRun(x.data, { now });
      const r = await x.ask();
      assert.equal(r.exitCode, 0, `${now}: ${JSON.stringify(r)}`);
      seen.push([now, subject(r).state]);
    }
    // At 46 the other pipeline of the commit has not ended: 50. The tests from outside count when `look` saw the same digests: 63.
    assert.deepEqual(seen, [[41, 'in_verification'], [46, 'in_verification'], [50, 'dev_queued'], [56, 'in_functional_test'], [60, 'in_functional_test'], [63, 'mergeable']]);
  });

  test('the job that deploys to development can ask from inside its own run, and gets the digests of the build', async () => {
    const x = await project({ now: 51 });
    const r = await promote(x.ctx(), { check: 'development', task: '70', commit: sha('two'), readOnly: true });
    assert.deepEqual(r.promotion?.components, digestsOf('two').map((c) => ({ id: c.component, digest: c.digest })), JSON.stringify(r));
    // What is left has no reader for GitHub yet, or needs the commit, which is not in this clone. So it is not allowed, and nothing is refused.
    const left = r.promotion.checks.filter((c) => c.status !== 'pass').map((c) => [c.id, c.status]);
    assert.deepEqual([r.verdict, left], ['could-not-measure', ['same-tree', 'receipt', 'not-halted', 'registry'].map((id) => [id, 'could-not-measure'])], JSON.stringify(r));
  });

  test('the archive is read where the platform keeps it, and no credential goes there', async () => {
    const x = await project({ now: 65 });
    const r = await x.ask();
    assert.ok(x.kept.calls.length >= 5);
    assert.ok(x.kept.calls.every((c) => c.authorization === null && c.method === 'GET'));
    assert.ok(x.server.calls.every((c) => c.authorization === `Bearer ${MARKER_TOKEN}`));
    assert.ok(!JSON.stringify([r, x.p.record()]).includes('sig=secret'));
  });
});

describe('what a finished job kept and nobody can read is not known, and never deployed', () => {
  const names = { build: 0, 'end-to-end': 1, 'deploy-development': 2, 'functional-development': 3, 'look-development': 4 };
  const cases = {
    'it is not in the list': (d, i) => { d.artifacts[RUN].splice(i, 1); },
    'it has expired': (d, i) => { d.artifacts[RUN][i].expired = true; },
    'it does not open': (d, i) => { delete d.kept[d.artifacts[RUN][i].id]; },
    'it is another one than the list says': (d, i) => { d.kept[d.artifacts[RUN][i].id] = zipOf({ 'emberdoor-after.json': '{}' }); },
    'it was made when the job did not run': (d, i) => { d.artifacts[RUN][i].created_at = at(90); },
    'two of them have the name': (d, i) => { d.artifacts[RUN].push({ ...d.artifacts[RUN][i], id: 7999 }); },
  };
  for (const [name, change] of Object.entries(cases)) {
    test(name, async () => {
      for (const [job, i] of Object.entries(names)) {
        const x = await project({ now: 65, change: (d) => change(d, i) });
        const r = await x.ask();
        assert.deepEqual([r.exitCode, x.p.record()], [2, {}], `${job}: ${JSON.stringify(r)}`);
        assert.match(subject(r).reason, /what a finished job of run 950 kept/);
      }
    });
  }

  test('a list of files that is refused, or not whole', async () => {
    const x = await project({ now: 65, over: (url) => (url.includes('/artifacts?') ? { status: 403, json: {} } : null) });
    assert.equal((await x.ask()).exitCode, 2);
  });
});

describe('what does not count', () => {
  const state = async (options) => { const x = await project({ now: 65, ...options }); const r = await x.ask(); return subject(r).state; };

  test('a job with a name that Emberdoor does not print, and a run of another file', async () => {
    assert.equal(await state({ change: (d) => { d.runs.two.find((r) => r.name === 'build' && r.check_suite.id === RUN).name = 'Build'; } }), 'in_verification');
    assert.equal(await state({ change: (d) => { d.suites.two.at(-1).path = '.github/workflows/other.yml'; } }), 'in_verification');
  });

  test('a status on the commit, which whoever can push can write', async () => {
    const said = (d) => { d.statuses.two = [{ id: 1, context: 'emberdoor/tests/end-to-end', description: 'ran 8, failed 0, skipped 0', state: 'success', created_at: at(49), updated_at: at(49) }]; };
    assert.equal(await state({ now: 47, change: said }), 'in_verification');
  });

  test('how the job that writes the record ended', async () => {
    const x = await project({ now: 66, edit: (jobs) => { jobs.record[2] = 'failure'; }, change: (d) => { d.suites.two.at(-1).conclusion = 'failure'; } });
    assert.equal(subject(await x.ask()).state, 'mergeable');
  });

  test('a run of the same file for a release, on the same commit', async () => {
    assert.equal(await state({ change: (d) => {
      d.suites.two.push(suite(960, 60, { path: '.github/workflows/emberdoor-delivery.yml', event: 'release', status: 'in_progress', conclusion: null }));
      d.runs.two.push(check(990, 'build', null, 61, null, { check_suite: { id: 960 } }));
    } }), 'mergeable');
  });
});

describe('a job that ended red', () => {
  const red = async (edit, now = 65) => { const x = await project({ now, edit }); const r = await x.ask(); return { r, state: subject(r).state, record: JSON.stringify(Object.values(x.p.record()).map(String)) }; };

  test('sends the task back, with or without a file, while the run goes on', async () => {
    for (const files of [{}, null]) {
      const { r, state } = await red((jobs) => { jobs['end-to-end'][2] = 'failure'; jobs['end-to-end'][3] = files; for (const j of ['deploy-development', 'functional-development', 'look-development']) delete jobs[j]; });
      assert.deepEqual([r.exitCode, state], [1, 'in_development'], JSON.stringify(r));
    }
  });

  test('a deployment whose digests are not there afterwards is a failed one', async () => {
    const { state } = await red((jobs) => {
      const job = jobs['deploy-development'];
      job[2] = 'failure';
      job[3]['emberdoor-after.json'] = JSON.stringify({ command: 'observe', verdict: 'not-deployed', components: digestsOf('one').map((c) => ({ id: c.component, status: 'pass', targets: [c.digest] })) });
      for (const j of ['functional-development', 'look-development']) delete jobs[j];
    });
    assert.equal(state, 'in_development');
  });

  test('other digests after the tests than before them: the tests do not count', async () => {
    const { state } = await red((jobs) => { jobs['look-development'][2] = 'failure'; jobs['look-development'][3]['emberdoor-still.json'] = JSON.stringify({ command: 'observe', verdict: 'mixed', components: [] }); });
    assert.notEqual(state, 'mergeable');
  });

  test('run again, the job that did not run again is still the one of before', async () => {
    const x = await project({ now: 65, edit: (jobs) => { jobs['end-to-end'][2] = 'failure'; for (const j of ['deploy-development', 'functional-development', 'look-development', 'record']) delete jobs[j]; } });
    assert.equal(subject(await x.ask()).state, 'in_development');
    const { two } = x.data.runs;
    const build = two.find((r) => r.name === 'build' && r.check_suite.id === RUN);
    two.push({ ...build, id: 970, attempt: 2 }, check(971, 'end-to-end', 'success', 70, 75, { attempt: 2, check_suite: { id: RUN } }));
    const bytes = zipOf({ 'emberdoor-results-end-to-end.json': JSON.stringify({ command: 'results', kind: 'end-to-end', evidence: { status: 'pass', ran: 8, failed: 0, skipped: 0 } }) });
    x.data.kept[7100] = bytes;
    x.data.artifacts[RUN].push({ id: 7100, name: 'end-to-end', expired: false, digest: digestOf(bytes), created_at: at(75), workflow_run: { id: RUN } });
    const r = await x.ask();
    assert.deepEqual([r.exitCode, subject(r).state, subject(r).added.at(-1).at], [0, 'dev_queued', at(75)], JSON.stringify(r));
  });
});

describe('an archive', () => {
  const files = { 'emberdoor-after.json': '{"a":1}', 'emberdoor-before.json': 'x'.repeat(5000) };
  test('is read whole, packed or not', () => {
    for (const method of [0, 8]) { const z = zipOf(files, { method }); assert.deepEqual(Object.fromEntries(textsIn(z, digestOf(z))), files); }
  });
  test('that is cut, too large, of another digest or with another name in it gives nothing', () => {
    const z = zipOf(files);
    assert.equal(textsIn(z, digestOf(Buffer.from('x'))), null);
    const bad = [z.subarray(0, z.length - 5), z.subarray(40), Buffer.alloc(0), zipOf({ '../emberdoor-after.json': '{}' }), zipOf({ 'emberdoor-after.json': 'x'.repeat(3 * 1024 * 1024) }), zipOf(files, { method: 12 }),
      zipOf(Object.fromEntries(Array.from({ length: 61 }, (_, i) => [`emberdoor-${i}.json`, '']))) ];
    for (const b of bad) assert.equal(textsIn(b, digestOf(b)), null);
  });
});
