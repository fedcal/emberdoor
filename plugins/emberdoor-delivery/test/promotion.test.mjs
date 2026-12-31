// M154 · nothing goes further that was not tested, received and accepted: REQ-DELIV-004, -035, -039, -040. Every case runs
// the command on the fixture platform, with real commits; each starts from a release that would be allowed.
import { test, describe, afterEach, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import { bytesOf, hashOf } from '../lib/advance.mjs';
import { run } from '../lib/cli.mjs';
import { renderPromote } from '../lib/promote.mjs';
import { evidenceFileOf, reduce } from '../lib/receipt-evidence.mjs';
import { status } from '../lib/status.mjs';
import { renderStatus } from '../lib/render.mjs';
import { cycle } from './fixtures/cycle.mjs';
import { kernel } from './fixtures/kernel.mjs';
import { cleanTemps, tenant } from './fixtures/project.mjs';
import { git } from './fixtures/platform.mjs';
import { at, digestsOf, person, sha } from './fixtures/history.mjs';
import { receiptFor } from './fixtures/receipts.mjs';

let c;
afterEach(async () => { await c?.close(); c = null; });
after(cleanTemps);

/** Approved, and not deployed yet: the moment in which the deploy job asks. */
const APPROVED = 145;
const start = async (options) => { c = await cycle(options); c.upTo(APPROVED); return c; };
const failing = (r) => r.promotion.checks.filter((x) => x.status === 'fail').map((x) => x.id);
const changed = (kind, edit) => (f) => edit(f.tests.find((t) => t.kind === kind && !t.environment), f);
/** The reduced receipt of a commit, as a hand can write it. */
const byHand = (commit, edit = () => {}) => {
  const entry = reduce(receiptFor(commit), { tenant: 'orders', commit, tree: git(c.root, ['rev-parse', `${commit}^{tree}`]), publishedAt: at(53) });
  edit(entry);
  const { path: file, bytes } = evidenceFileOf(entry);
  c.addToRecord(file, bytes);
};

test('a release that was tested, received, accepted and approved is allowed, with its exact digests', async () => {
  await start();
  const r = await c.promote();
  assert.deepEqual([r.exitCode, r.verdict, r.state], [0, 'allowed', 'deploying'], r.reason);
  assert.deepEqual(r.promotion.components, digestsOf('r7').map((d) => ({ id: d.component, digest: d.digest })));
  assert.deepEqual(r.promotion.approval, { kind: 'enforced', byAuthor: false, state: 'approved', by: person('1002'), at: at(140) });
  assert.equal(r.promotion.provenance, 'not-checked');
  const { schema, dir } = kernel.loadSchema('promotion.v1');
  assert.deepEqual(kernel.validate(schema, r.promotion, { schemaDir: dir }), []);
});

describe('each wrong promotion is refused, with its reason', () => {
  const cases = {
    'another tree: the release was built from something else': [{ release: (f) => { f.tree = sha('elsewhere'); } }, 'same-tree', /source tree/],
    'another tree: its digests were built from another commit': [{ task: (f) => { f.candidates.push({ ...f.candidates[0], commit: sha('older'), tree: sha('older tree'), ref: 'run/1049', at: at(49) }); } }, 'same-tree', /another source tree/],
    'another tree: the tests ran on something else': [{ task: changed('unit', (t) => { Object.assign(t, { tree: sha('elsewhere') }); }) }, 'unit', /no unit test ran on this source tree/],
    'a red run with a green receipt': [{ task: changed('unit', (t) => { t.status = 'fail'; }) }, 'unit', /red/],
    'no tests: no unit test ran': [{ task: changed('unit', (t) => { t.ran = 0; }) }, 'unit', /no test ran/],
    'no tests: there is no result at all': [{ task: (f) => { f.tests = f.tests.filter((t) => t.kind !== 'end-to-end'); } }, 'end-to-end', /no end-to-end test ran/],
    'an artefact with an address inside': [{ task: changed('one-build', (t) => { t.status = 'fail'; }) }, 'one-build', /address of an environment/],
  };
  for (const [name, [edits, id, reason]] of Object.entries(cases)) {
    test(name, async () => {
      await start(edits);
      const r = await c.promote();
      assert.deepEqual([r.exitCode, r.verdict], [1, 'refused'], JSON.stringify(r.promotion?.checks));
      assert.ok(failing(r).includes(id), failing(r).join());
      assert.match(r.promotion.checks.find((x) => x.id === id).reason, reason);
      assert.match(renderPromote(r), /Refused: /);
    });
  }

  test('a receipt for another commit', async () => {
    await start({ publish: false });
    await c.reconcile({ release: 'r-7' });
    git(c.root, ['checkout', '-q', '-b', 'other', 'main~1']);
    fs.writeFileSync(path.join(c.root, 'other.txt'), 'other work\n');
    git(c.root, ['add', '-A']);
    git(c.root, ['commit', '-q', '-m', 'other']);
    const other = git(c.root, ['rev-parse', 'HEAD']);
    git(c.root, ['checkout', '-q', 'main']);
    byHand(other);
    const r = await c.promote();
    assert.deepEqual([r.exitCode, failing(r)], [1, ['receipt:ORD-142']]);
    assert.match(r.reason, new RegExp(`no receipt for commit ${c.commit.slice(0, 12)}`));
  });

  test('a receipt with uncommitted files', async () => {
    await start({ publish: false });
    await c.reconcile({ release: 'r-7' });
    byHand(c.commit, (e) => { e.uncommittedFiles = 2; });
    const r = await c.promote();
    assert.deepEqual([r.exitCode, failing(r)], [1, ['receipt:ORD-142']]);
    assert.match(r.reason, /2 uncommitted files/);
  });

  test('an environment that is absent, or that is not whole', async () => {
    await start();
    const r = await c.promote({ check: 'staging' });
    assert.deepEqual([r.exitCode, failing(r)], [1, ['environment']]);
    assert.match(r.reason, /no environment staging/);
    await c.close();
    await start({ tenant: tenant((t) => { delete t.environments[2].commands.observe; }) });
    assert.match((await c.promote()).reason, /commands\.observe/);
  });

  test('every reason is given at once, not only the first', async () => {
    await start({ task: (f) => { for (const t of f.tests) if (!t.environment) t.status = 'fail'; }, release: (f) => { f.tree = sha('elsewhere'); } });
    assert.ok(failing(await c.promote()).length >= 3);
  });
});

/** One more step, well formed and chained, after the last one of the record. */
function forgeStep(folder, step) {
  const files = Object.entries(c.p.record()).filter(([f]) => new RegExp(`^${folder}/\\d+\\.json$`).test(f)).map(([, text]) => text);
  const last = files.map((t) => JSON.parse(t)).sort((a, b) => a.seq - b.seq).at(-1);
  const next = { schema: last.schema, tenant: last.tenant, subject: last.subject, seq: last.seq + 1, previous: hashOf(bytesOf(last)), from: last.to, ...step(last), actor: last.actor };
  // The order of the keys is the one that the engine writes: nothing about the form gives it away.
  const { schema, tenant: of, subject, seq, previous, from, actor, to, assignment, at: when, cause, evidence } = next;
  c.addToRecord(`${folder}/${seq}.json`, bytesOf({ schema, tenant: of, subject, seq, previous, from, actor, to, ...(assignment === undefined ? {} : { assignment }), at: when, cause, evidence }));
}

describe('an entry added to the record by hand', () => {
  test('for an approval is refused: the platform does not confirm it', async () => {
    c = await cycle();
    c.upTo(125);
    assert.equal((await c.reconcile({ release: 'r-7' })).subjects[0].state, 'awaiting_approval');
    const word = { kind: 'decision', ref: 'approval/140', status: 'approved', environment: 'production', enforcement: 'enforced', account: person('1002') };
    forgeStep('releases/r-7', () => ({ to: 'deploying', at: at(140), cause: { kind: 'decision', ref: word.ref }, evidence: [word] }));
    const r = await c.promote();
    assert.deepEqual([r.exitCode, r.verdict], [1, 'refused'], r.reason);
    assert.match(r.reason, /nothing confirms.*approval\/140/);
  });

  test('for a test run is refused', async () => {
    c = await cycle();
    c.upTo(102);
    assert.equal((await c.reconcile({ release: 'r-7' })).subjects[0].state, 'cut');
    const passed = ['verify', 'functional'].map((_, i) => ({ kind: 'test', ref: `run/110${i}`, status: 'pass', environment: 'acceptance', digests: digestsOf('r7') }));
    forgeStep('releases/r-7', () => ({ to: 'in_acceptance', at: at(105), cause: { kind: 'test', ref: passed[0].ref }, evidence: passed }));
    assert.deepEqual([(await c.promote()).exitCode, (await c.promote({ check: 'acceptance' })).exitCode], [1, 1]);
  });

  test('for a build is refused', async () => {
    c = await cycle();
    c.upTo(48);
    assert.equal((await c.reconcile({ task: 'ORD-142' })).subjects[0].state, 'in_verification');
    const built = { kind: 'candidate', ref: 'run/1050', commit: c.commit, tree: c.tree, digests: digestsOf('r7') };
    forgeStep('tasks/ORD-142', (last) => ({ to: 'dev_queued', assignment: last.assignment, at: at(50), cause: { kind: 'candidate', ref: built.ref }, evidence: [built] }));
    const r = await c.promote({ task: 'ORD-142', commit: c.commit, check: 'development' });
    assert.deepEqual([r.exitCode, r.verdict], [1, 'refused'], r.reason);
  });

  test('for a receipt opens nothing beside a red run or beside none', async () => {
    for (const [edit, id] of [[changed('unit', (t) => { t.status = 'fail'; }), 'unit'], [(f) => { f.tests = f.tests.filter((t) => t.kind !== 'unit'); }, 'unit']]) {
      await start({ publish: false, task: edit });
      await c.reconcile({ release: 'r-7' });
      byHand(c.commit);
      const r = await c.promote();
      assert.deepEqual([r.exitCode, failing(r)], [1, [id]]);
      await c.close();
    }
  });

  test('for a receipt beside a green run counts, and the answer says that no platform confirms it', async () => {
    await start({ publish: false });
    await c.reconcile({ release: 'r-7' });
    assert.equal((await c.promote()).exitCode, 1, 'without it: refused');
    byHand(c.commit);
    const r = await c.promote();
    assert.equal(r.exitCode, 0, r.reason);
    assert.match(r.promotion.checks.find((x) => x.id === 'receipt:ORD-142').reason, /no platform confirms a receipt/);
    assert.match(renderPromote(r), /no platform confirms a receipt/);
  });
});

describe('whose acceptance opens production', () => {
  const byHandAccepted = tenant((t) => { t.environments[1].approval = 'manual'; });
  const accepted = (enforcement) => ({ tenant: byHandAccepted, release: (f) => { f.decisions[0].enforcement = enforcement; } });

  test('a stated one does not: the release stays accepted, and status says why', async () => {
    await start(accepted('stated'));
    const r = await c.promote();
    assert.deepEqual([r.exitCode, r.state, failing(r)], [1, 'accepted', ['accepted:acceptance']]);
    const [shown] = status(c.ctx()).releases;
    assert.deepEqual([shown.state, shown.cannotPromote], ['accepted', 'stated-acceptance']);
    assert.match(renderStatus(status(c.ctx())), /only stated, so it does not open production/);
  });

  test('the same release with an enforced one is promoted', async () => {
    await start(accepted('enforced'));
    const r = await c.promote();
    assert.deepEqual([r.exitCode, r.state], [0, 'deploying'], r.reason);
  });
});

describe('the exit code that a pipeline reads before production', () => {
  async function command(args) {
    const lines = [];
    const { root, env, http } = c.ctx();
    const code = await run(['promote', '--check', 'production', '--release', 'r-7', ...args], { root, kernel, env, http, out: (s) => lines.push(s), errOut: (s) => lines.push(s) });
    return { code, text: lines.join('\n') };
  }
  const rejected = (f) => { f.decisions.push({ kind: 'rejected', environment: 'acceptance', enforcement: 'stated', by: person('1001'), at: at(130), ref: 'approval/130' }); };

  test('1 for a rejected release', async () => {
    await start({ release: rejected });
    const r = await command([]);
    assert.equal(r.code, 1, r.text);
    assert.match(r.text, /rejected/);
  });

  test('2 for one that waits: for its tests, for its acceptance and for its approval', async () => {
    c = await cycle();
    for (const minutes of [95, 110, 125]) {
      c.upTo(minutes);
      const r = await command([]);
      assert.equal(r.code, 2, `${minutes}: ${r.text}`);
    }
  });

  test('2 for one that could not be measured: no answer, no commit in this clone, a skipped test', async () => {
    await start();
    c.p.state.releases['r-7'] = { raw: { status: 500, json: {} } };
    assert.equal((await command([])).code, 2);
    await c.close();
    await start({ task: changed('unit', (t) => { t.skipped = 1; }) });
    assert.equal((await command([])).code, 2);
    await c.close();
    await start();
    const { env, http } = c.ctx();
    const shallow = c.p.clone();
    assert.equal(await run(['promote', '--check', 'production', '--release', 'r-7'], { root: shallow, kernel, env, http, out: () => {}, errOut: () => {} }), 2, 'the tested commit is on no branch of the remote');
  });

  test('0 only for a promoted one, and again when it is asked again', async () => {
    await start();
    assert.equal((await command([])).code, 0);
    assert.equal((await command([])).code, 0);
    assert.equal((await command(['--commit', c.commit])).code, 1, 'the pipeline of another commit');
  });

  test('before the approval is asked, a release that waits only for it is a 0, and says so', async () => {
    c = await cycle();
    c.upTo(110);
    assert.equal((await command(['--before-approval'])).code, 2, 'nobody accepted it yet');
    c.upTo(125);
    const r = await command(['--before-approval']);
    assert.equal(r.code, 0, r.text);
    assert.match(r.text, /a person still has to approve/);
  });

  test('where nothing holds production the answer never says approved', async () => {
    c = await cycle({ tenant: tenant((t) => { t.environments[2].approval = 'manual'; }), release: (f) => { f.decisions = f.decisions.filter((d) => d.kind !== 'approved'); } });
    c.upTo(145);
    const r = await command([]);
    assert.equal(r.code, 2, r.text);
    assert.match(r.text, /evidence complete, approval not enforced/);
    assert.doesNotMatch(r.text, /approved/);
  });

  test('a wrong question is 2', async () => {
    await start();
    for (const args of [['--task', 'ORD-142'], ['--release', '../x'], ['--commit', 'main']]) assert.equal((await command(args)).code, 2, args.join(' '));
  });
});

describe('a task goes to development', () => {
  const ask = (more = {}) => c.promote({ check: 'development', task: 'ORD-142', commit: c.commit, ...more });

  test('with its newest commit, and never with an older one', async () => {
    c = await cycle();
    c.upTo(56);
    assert.equal((await ask()).exitCode, 0, (await ask()).reason);
    assert.equal((await ask({ check: 'acceptance' })).exitCode, 1, 'only a release goes there');
    c.p.state.tasks['ORD-142'].changes[0].heads.push({ commit: sha('newer'), at: at(56) });
    const r = await ask();
    assert.deepEqual([r.exitCode, failing(r).includes('newest-commit')], [1, true]);
  });

  test('not when the main branch moved', async () => {
    c = await cycle();
    c.upTo(56);
    c.p.state.tasks['ORD-142'].changes[0].bases.push({ tree: sha('moved'), at: at(55) });
    assert.match((await ask()).reason, /main branch moved/);
  });
});

test('the skip of the end-to-end tests is in the answer, with its reason', async () => {
  await start({ tenant: tenant((t) => { t.endToEnd = { skip: true, reason: 'one page, no journey' }; }), task: (f) => { f.tests = f.tests.filter((t) => t.kind !== 'end-to-end'); } });
  const r = await c.promote();
  assert.equal(r.exitCode, 0, r.reason);
  assert.match(r.promotion.checks.find((x) => x.id === 'end-to-end').reason, /skipped by the delivery file: one page, no journey/);
});

test('one build: the address of an environment is found, also inside an archive, and what cannot be read is no pass', async () => {
  c = await cycle();
  const at_ = (name, bytes) => { const f = path.join(c.root, 'out', name); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, bytes); };
  const look = async () => run(['one-build', 'out', '--json'], { root: c.root, kernel, env: {}, out: (s) => { look.data = JSON.parse(s); }, errOut: () => {} });
  assert.equal(await look(), 2, 'nothing was built');
  at_('main.js', 'fetch("/config.json")');
  assert.equal(await look(), 0);
  at_('main.js', 'const api="https://ACCEPTANCE.orders.example.com/api"');
  assert.equal(await look(), 1);
  assert.deepEqual(look.data.found, [{ file: 'out/main.js', environments: ['acceptance'] }]);
  at_('main.js', 'https://acceptance.orders.example.com and https://orders.example.com');
  assert.equal(await look(), 1);
  assert.deepEqual(look.data.found[0].environments, ['acceptance', 'production']);
  const { gzipSync } = await import('node:zlib');
  at_('main.js', 'ok');
  at_('main.js.gz', gzipSync('https://dev.orders.example.com'));
  assert.equal(await look(), 1);
  at_('main.js.gz', gzipSync('ok').subarray(0, 12));
  assert.equal(await look(), 2);
});
