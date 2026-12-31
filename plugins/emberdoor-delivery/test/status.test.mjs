// M153 · one view of every task and release: REQ-DELIV-016, -054.
import { test, describe, before, after } from 'node:test';
import assert from 'node:assert/strict';

import { reconcile } from '../lib/reconcile.mjs';
import { run } from '../lib/cli.mjs';
import { EMBERDOOR_PARTS } from '../lib/capabilities.mjs';
import { linkFor } from '../lib/links.mjs';
import { cleanTemps, emberdoor, emberdoorJson, project, tenant } from './fixtures/project.mjs';
import { changedPart, platform } from './fixtures/platform.mjs';
import { digestsOf, releaseFacts, sha, taskFacts } from './fixtures/history.mjs';

let p;
let root;
before(async () => {
  p = await platform({
    tasks: { 'ORD-142': taskFacts(), 'ORD-150': taskFacts((f) => { f.id = 'ORD-150'; f.items[1].state = 'blocked'; f.changes = []; f.candidates = []; f.tests = []; }) },
    releases: { 'r-7': releaseFacts() },
  });
  root = p.clone();
  for (const options of [{ task: 'ORD-142', release: 'r-7' }, { task: 'ORD-150' }]) assert.equal((await reconcile(p.ctx(root), options)).exitCode, 0);
});
after(async () => { await p.close(); cleanTemps(); });

/** The command in this process, in both forms, with the clock of the fixture. */
async function both(...args) {
  const said = [];
  const go = (more) => run([...args, ...more], { ...p.ctx(root), out: (s) => said.push(s), errOut: () => {} });
  const codes = [await go([]), await go(['--json'])];
  return { codes, text: said[0], data: JSON.parse(said[1]) };
}

describe('status', () => {
  test('state, since when, who acts next and what is blocked; the text and --json hold the same', async () => {
    const { codes, text, data } = await both('status');
    assert.deepEqual(codes, [0, 0]);
    assert.deepEqual(data.tasks.map((t) => [t.id, t.state]).sort(), [['ORD-142', 'delivered'], ['ORD-150', 'blocked']]);
    assert.deepEqual(data.releases.map((r) => [r.id, r.state, r.items]), [['r-7', 'live', ['ORD-142']]]);
    const blocked = data.tasks.find((t) => t.id === 'ORD-150');
    assert.equal(blocked.waitsFor.actor, 'tracker');
    for (const x of [...data.tasks, ...data.releases]) {
      for (const v of [x.id, x.state, x.since, x.cause.ref, x.waitsFor?.actor, x.waitsFor?.needs, x.assignee?.accountId, x.cause.link].filter(Boolean)) assert.ok(text.includes(v), `${x.id}: ${v} is not in the text`);
    }
    assert.ok(text.includes(data.record.fetchedAt) && data.record.fetchedAt.startsWith('20'), 'the time of the last fetch');
  });

  test('one item only, and one that the record does not hold', async () => {
    assert.deepEqual((await both('status', 'ORD-150')).data.tasks.map((t) => t.id), ['ORD-150']);
    const none = await both('status', 'PAY-9');
    assert.deepEqual(none.codes, [1, 1]);
    assert.equal(none.data.verdict, 'unknown');
  });

  test('a clone that never read the record cannot say; with --fetch it can (real process)', () => {
    const dir = p.clone();
    const r = emberdoorJson(dir, ['status']);
    assert.deepEqual([r.status, r.data.verdict], [2, 'could-not-measure'], r.all);
    const f = emberdoorJson(dir, ['status', '--fetch'], { env: p.home() });
    // The clock of the process is the real one, and the fixture read its tracker days before: the record is shown, and that is said (-023).
    assert.deepEqual([f.status, f.data.verdict, /the tracker was last read well at/.test(f.data.reason)], [2, 'could-not-measure', true], f.all);
    assert.equal(f.data.tasks.length, 2);
  });

  test('a project that is no repository is could-not-measure, with no stack trace', () => {
    for (const args of [['status'], ['status', '--fetch'], ['why', 'x'], ['verify-ledger', '--fetch'], ['reconcile']]) {
      const r = emberdoor(project(tenant()), args);
      assert.equal(r.status, 2, `${args}: ${r.all}`);
      assert.doesNotMatch(r.all, /\n\s+at |fatal:/, args.join(' '));
    }
  });
});

describe('why', () => {
  test('a digest in production: item, commit, tests, receipt, approver and environments, each with its link', async () => {
    const { codes, text, data } = await both('why', digestsOf('r7')[0].digest);
    assert.deepEqual(codes, [0, 0], text);
    assert.deepEqual(data.subjects.map((s) => [s.kind, s.id]), [['release', 'r-7'], ['task', 'ORD-142']]);
    const fact = (kind, name) => data.subjects.find((s) => s.kind === kind).facts.find((f) => f.fact === name);
    assert.equal(fact('task', 'item').link, 'https://example.atlassian.net/browse/ORD-142');
    assert.equal(fact('task', 'commit').link, `https://github.com/example/orders/commit/${sha('two')}`);
    assert.equal(fact('task', 'tests before the merge').link, 'https://github.com/example/orders/actions/runs/1055');
    assert.deepEqual(fact('release', 'approval for production').detail.account, { provider: 'github', accountId: '1002' });
    assert.equal(fact('release', 'seen in production').detail.environment, 'production');
    for (const f of data.subjects.flatMap((s) => s.facts)) assert.ok(text.includes(f.ref), f.fact);
  });

  test('it says which facts only the record holds, and that the record states and does not prove', async () => {
    const { text, data } = await both('why', 'ORD-142');
    const held = Object.fromEntries(data.subjects.flatMap((s) => s.facts).map((f) => [f.fact, f.heldBy]));
    assert.deepEqual([held.receipt, held.item, held['tests before the merge']], ['record-only', 'platform', 'platform']);
    assert.match(text, /only the record says so/);
    assert.match(text, /The record states these facts/);
  });

  test('a fact that is not there is printed as missing, and the exit code is 1', async () => {
    const { codes, text, data } = await both('why', 'ORD-150');
    assert.deepEqual(codes, [1, 1]);
    assert.equal(data.verdict, 'incomplete');
    assert.match(text, /receipt +missing/);
    assert.equal(data.missing, data.subjects.flatMap((s) => s.facts).filter((f) => f.status === 'missing').length);
  });

  test('what nobody recorded is not explained', async () => {
    const { codes, data } = await both('why', 'sha256:0000');
    assert.deepEqual([codes[0], data.verdict, data.subjects], [1, 'unknown', []]);
  });
});

describe('the command line', () => {
  test('an argument nobody defined is refused, and nothing is looked at', async () => {
    for (const args of [['status', '--online'], ['why'], ['why', 'a', 'b'], ['status', '--remote'], ['status', '--remote', '--upload-pack=x'], ['status', '--remote', 'ext::sh'], ['reconcile', 'ORD-142'], ['check', 'x'], ['constructor']]) {
      const said = [];
      assert.equal(await run(args, { ...p.ctx(root), out: (s) => said.push(s), errOut: (s) => said.push(s) }), 2, args.join(' '));
      assert.match(said.join(''), /^Unknown argument/, args.join(' '));
    }
  });

  test('an error nobody expected is could-not-measure, exit 2, with no stack trace and still one JSON document', async () => {
    const ctx = p.ctx(root);
    const facts = changedPart(ctx.http.adapters.facts, 'forge', 'github', () => { throw new Error('broken\nadapter'); });
    const said = [];
    const io = { ...ctx, http: { adapters: { facts } }, out: (s) => said.push(s), errOut: (s) => said.push(s) };
    assert.deepEqual([await run(['reconcile'], io), await run(['reconcile', '--json'], io)], [2, 2]);
    const text = said.slice(0, 2).join('\n');
    assert.match(text, /broken\?adapter/);
    assert.doesNotMatch(text, /\n\s+at /);
    assert.equal(JSON.parse(said[2]).verdict, 'could-not-measure');
  });

  test('verify-ledger and reconcile have the same two forms', async () => {
    const v = await both('verify-ledger');
    assert.deepEqual([v.codes, v.data.steps], [[0, 0], 21]);
    for (const s of [...v.data.proves, ...v.data.doesNotProve]) assert.ok(v.text.includes(s), s);
  });

  test('the record is one of the parts that work today', () => {
    assert.equal(EMBERDOOR_PARTS.find((x) => x.id === 'record').state, 'available');
  });
});

test('links: the tracker\'s own page for an item, none when no template is known, and nothing hostile in them', () => {
  const t = tenant();
  assert.equal(linkFor(t, 'deployment/501'), null);
  assert.equal(linkFor(tenant((x) => { delete x.tracker; }), 'item/ORD-142'), null);
  assert.equal(linkFor(tenant((x) => { x.tracker = { provider: 'github' }; }), 'item/142'), 'https://github.com/example/orders/issues/142');
  assert.equal(linkFor(t, 'run/1?x=<script>'), 'https://github.com/example/orders/actions/runs/1%3Fx%3D%3Cscript%3E');
});
