// M156 · a person approves production, or production is manual: REQ-DELIV-041, -042, -043.
import { test, describe, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { USAGE_COMMANDS, run } from '../lib/cli.mjs';
import { renderPromote } from '../lib/promote.mjs';
import { status } from '../lib/status.mjs';
import { renderReconcile, renderStatus, renderWhy } from '../lib/render.mjs';
import { why } from '../lib/why.mjs';
import { cycle } from './fixtures/cycle.mjs';
import { generated, workflow } from './fixtures/pipeline.mjs';
import { kernel } from './fixtures/kernel.mjs';
import { cleanTemps, emberdoorJson, project, tenant } from './fixtures/project.mjs';
import { at, digestsOf, person } from './fixtures/history.mjs';

let c;
afterEach(async () => { await c?.close(); c = null; });
after(cleanTemps);
const production = (t) => t.environments.find((e) => e.role === 'production');
const acceptance = (t) => t.environments.find((e) => e.role === 'acceptance');
const decision = (n, kind, environment, by, enforcement = 'enforced') => ({ kind, environment, enforcement, by: by && person(by), at: at(n), ref: `approval/${n}` });
/** The same story for each value: a new cycle every time, closed after it. */
async function each(values, options, story) {
  for (const value of values) {
    c = await cycle(options(value));
    await story(value);
    await c.close();
    c = null;
  }
}

describe('the generated pipeline and the pipelines of the project (-042)', () => {
  const secret = 'PRODUCTION_DEPLOY_KEY';
  const withSecret = (t) => { production(t).credentials = [secret]; };
  test('with the platform approval, only jobs that the platform holds name a secret of production', () => {
    const { jobs } = generated(withSecret).raw;
    const using = Object.entries(jobs).filter(([, j]) => JSON.stringify(j).includes(secret));
    assert.ok(using.length >= 1);
    for (const [id, j] of using) assert.equal(j.environment, 'production', id);
    assert.ok(jobs['deploy-production'].needs.includes('evidence'));
  });
  test('with none, no job is for production and no secret of it is named', () => {
    const g = generated((t) => { withSecret(t); production(t).approval = 'manual'; });
    assert.ok(!g.text.includes(secret));
    assert.deepEqual(Object.values(g.raw.jobs).filter((j) => j.environment === 'production'), []);
  });
  test('one that deploys to production by itself gives exit 1 and is named; one that a person starts gives 0 and manual', () => {
    const checked = (on) => {
      const dir = project(tenant((t) => { production(t).approval = 'manual'; }));
      workflow(dir, 'ship.yml', ['name: ship', `on: ${on}`, 'jobs:', '  ship:', '    runs-on: ubuntu-latest', '    environment: production', '    steps:', '      - run: node deploy/deploy.mjs', ''].join('\n'));
      return emberdoorJson(dir, ['check']);
    };
    for (const on of ['push', 'release', '[workflow_dispatch, push]', "{ schedule: [{ cron: '0 3 * * *' }] }"]) {
      const r = checked(on);
      assert.equal(r.status, 1, on);
      assert.match(r.all, /ship\.yml/);
    }
    const hand = checked('workflow_dispatch');
    assert.equal(hand.status, 0, hand.all);
    assert.equal(hand.data.capabilities.find((x) => x.id === 'approval:production').state, 'manual');
  });
});

describe('nothing of Emberdoor approves or deploys to production (-042)', () => {
  /** Accepted, and waiting for the approval of a person. */
  const waiting = async (options) => { c = await cycle(options); c.upTo(125); };
  const deploys = (t) => { production(t).commands.deploy = ['node', '-e', "require('fs').writeFileSync('deployed.txt','')"]; };
  async function call(args) {
    const { root, env, http } = c.ctx();
    return run(args, { root, kernel, env, http, out: () => {}, errOut: () => {}, person: { interactive: true, ask: async () => 'yes' } });
  }
  async function untouched(what) {
    assert.ok(!fs.existsSync(path.join(c.root, 'deployed.txt')), `${what} deployed`);
    const r = await c.promote();
    assert.equal(r.exitCode, 2, `${what}: ${r.reason}`);
    assert.notEqual(r.promotion?.approval.state, 'approved', what);
  }

  test('no command does, whatever it is asked, and none is called accept, approve, reject, deploy or release', async () => {
    await waiting({ tenant: tenant(deploys) });
    assert.ok(USAGE_COMMANDS.length > 10);
    for (const name of ['accept', 'approve', 'reject', 'deploy', 'release']) {
      assert.ok(!USAGE_COMMANDS.includes(name));
      assert.equal(await call([name, 'production']), 2, name);
    }
    // `start` runs Claude Code: it is a paid program, and M152 has its own tests.
    for (const name of USAGE_COMMANDS.filter((n) => n !== 'start')) {
      for (const args of [[], ['production'], ['--release', 'r-7'], ['--check', 'production', '--release', 'r-7'], ['--check', 'production', '--release', 'r-7', '--before-approval']]) await call([name, ...args]);
      await untouched(name);
    }
    assert.ok(c.p.server.calls.every((x) => x.method === 'GET' || x.path.startsWith('/checks/')));
  });

  test('no setting of the delivery file does', async () => {
    const settings = {
      'approval manual': (t) => { production(t).approval = 'manual'; },
      'no approvers': (t) => { delete production(t).approvers; },
      'everybody approves': (t) => { production(t).approvers = [person('1001'), person('1002'), person('1003')]; },
      'a limit for paid runs': (t) => { t.limits = { modelUsdPerRun: 5 }; },
    };
    await each(Object.keys(settings), () => ({}), async (name) => {
      c.upTo(125);
      c.p.changeTenant(settings[name]);
      const r = await c.promote();
      assert.notEqual(r.exitCode, 0, name);
      assert.doesNotMatch(renderPromote(r), /approved by|^Allowed/m, name);
    });
  });

  test('no file in the record does: a step to production written by hand opens nothing', async () => {
    await waiting();
    await c.reconcile({ release: 'r-7' });
    const [file, text] = Object.entries(c.p.record()).filter(([f]) => f.startsWith('releases/r-7/') && /\/\d+\.json$/.test(f)).at(-1);
    const number = path.posix.basename(file, '.json');
    c.addToRecord(`releases/r-7/${String(Number(number) + 1).padStart(number.length, '0')}.json`, text.replace(/"to":\s*"[a-z_]+"/, '"to": "deploying"'));
    assert.notEqual((await c.promote()).exitCode, 0);
  });
});

test('an approval by the author is called so, and one by somebody else is not', async () => {
  await each([['1002', true], ['1001', false]], ([author]) => ({ task: (f) => { f.items[1].assignee = person(author); } }), async ([, expected]) => {
    c.upTo(145);
    const r = await c.promote();
    assert.deepEqual([r.exitCode, r.promotion.approval.byAuthor], [0, expected], r.reason);
    const text = renderPromote(r);
    assert.equal(/approved by the author/.test(text), expected, text);
    assert.doesNotMatch(text.replace('no independent approval', ''), /independent/);
  });
});

/** Every report that names who approved a release, as data and as text. */
async function reports() {
  const [told, shown, asked] = [await c.reconcile({ release: 'r-7' }), status(c.ctx(), { fetch: true }), why(c.ctx(), { key: 'r-7' })];
  const word = (list) => list.find((d) => d.decision === 'approved');
  const fact = asked.subjects.find((s) => s.kind === 'release').facts.find((f) => f.fact === 'approval for production');
  return {
    reconcile: [word(told.subjects.find((s) => s.id === 'r-7').decisions).byAuthor, renderReconcile(told)],
    status: [word(shown.releases[0].decisions).byAuthor, renderStatus(shown)],
    why: [fact.detail.byAuthor, renderWhy(asked)],
  };
}

test('every report calls it so: status, why and reconcile too, and where nobody knows who had the work they say that', async () => {
  await each([['1002', true], ['1001', false], [null, null]], ([author]) => ({ task: (f) => { if (author) f.items[1].assignee = person(author); } }), async ([author, expected]) => {
    c.upTo(145);
    // Without the task in the record, nobody can say who had it.
    if (author) await c.reconcile({ task: 'ORD-142', release: 'r-7' });
    for (const [name, [byAuthor, text]] of Object.entries(await reports())) {
      assert.equal(byAuthor, expected, `${author} ${name}`);
      assert.equal(/approved by the author/.test(text), expected === true, `${name}: ${text}`);
      assert.equal(/whether that is the author is not known/.test(text), expected === null, `${name}: ${text}`);
      assert.doesNotMatch(text, /independent/, name);
    }
  });
});

test('promote too says that it does not know, when the tracker names nobody for an item', async () => {
  c = await cycle({ task: (f) => { for (const i of f.items) i.assignee = null; } });
  c.upTo(145);
  const r = await c.promote();
  assert.deepEqual([r.exitCode, r.promotion.approval.byAuthor], [0, false], r.reason);
  assert.match(renderPromote(r), /nobody can say whether an author approved/);
});

describe('acceptance (-041)', () => {
  const byHand = tenant((t) => { acceptance(t).approval = 'manual'; });
  test('without a platform approval it is manual: everything else is there, it is not enforced, and nothing says who accepted', async () => {
    c = await cycle({ tenant: byHand, release: (f) => { f.decisions = []; } });
    c.upTo(125);
    const r = await c.promote({ 'before-approval': true });
    assert.equal(r.exitCode, 2);
    assert.match(r.promotion.checks.find((x) => x.id === 'accepted:acceptance').reason, /acceptance is manual: .*not enforced/);
    assert.doesNotMatch(renderPromote(r), /accepted by/);
    assert.deepEqual(r.promotion.checks.filter((x) => x.status !== 'pass').map((x) => x.id), ['accepted:acceptance']);
  });
  test('a move in the tracker by a named approver is stated and opens nothing, and by anybody else it is not even that', async () => {
    await each([['1001', 'accepted'], ['999', 'in_acceptance']], ([who]) => ({ tenant: byHand, release: (f) => { f.decisions = [decision(120, 'accepted', 'acceptance', who, 'stated')]; } }), async ([who, state]) => {
      c.upTo(125);
      const r = await c.promote({ 'before-approval': true });
      assert.notEqual(r.exitCode, 0, who);
      assert.equal(r.state, state, who);
      if (who === '1001') assert.match(renderStatus(status(c.ctx())), /only stated/);
    });
  });
  test('a rejected release cannot be promoted later, whatever is said after it', async () => {
    await each(['enforced', 'stated'], (enforcement) => ({ release: (f) => { f.decisions = [decision(110, 'rejected', 'acceptance', '1001', enforcement), decision(120, 'accepted', 'acceptance', '1001'), decision(140, 'approved', 'production', '1002')]; } }), async (enforcement) => {
      c.upTo(115);
      assert.equal((await c.promote()).exitCode, 1);
      c.upTo(600);
      const later = await c.promote();
      assert.deepEqual([later.exitCode, later.state], [1, 'rejected'], enforcement);
    });
  });
});

describe('an approval that nobody gave in time (-043)', () => {
  const expired = [decision(120, 'accepted', 'acceptance', '1001'), decision(200, 'expired', 'production', null)];
  const notDeployed = (f) => { f.deployments.length = 1; f.observations.length = 1; f.tests.length = 2; };
  test('the recorded answer gives approval_expired, which never deploys', async () => {
    c = await cycle({ release: (f) => { notDeployed(f); f.decisions = expired; } });
    c.upTo(210);
    const r = await c.promote();
    assert.deepEqual([r.exitCode, r.state, r.promotion.approval.state], [2, 'approval_expired', 'expired'], r.reason);
  });
  test('starting again repeats every check: a result that turned red meanwhile refuses it', async () => {
    await each([false, true], (red) => ({ release: (f) => {
      notDeployed(f);
      f.decisions = [...expired, decision(220, 'requested', 'production', null), decision(230, 'approved', 'production', '1002')];
      if (red) f.tests.push({ kind: 'functional', status: 'fail', ran: 12, skipped: 0, environment: 'acceptance', digests: digestsOf('r7'), at: at(215), ref: 'run/1215' });
    } }), async (red) => {
      c.upTo(210);
      await c.reconcile({ release: 'r-7' });
      c.upTo(235);
      const r = await c.promote();
      assert.equal(r.exitCode, red ? 1 : 0, `${red} ${r.state} ${r.reason}`);
      assert.equal(r.state === 'deploying', !red);
    });
  });
});
