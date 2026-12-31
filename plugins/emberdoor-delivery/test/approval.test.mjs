// M156 · a person approves production, or production is manual: REQ-DELIV-041, -042, -043.
import { test, describe, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { USAGE, USAGE_COMMANDS, run } from '../lib/cli.mjs';
import { renderPromote } from '../lib/promote.mjs';
import { status } from '../lib/status.mjs';
import { renderReconcile, renderStatus, renderWhy } from '../lib/render.mjs';
import { why } from '../lib/why.mjs';
import { cycle } from './fixtures/cycle.mjs';
import { generated, workflow } from './fixtures/pipeline.mjs';
import { kernel } from './fixtures/kernel.mjs';
import { CONFIG_FILE, PLUGIN, STATE_DIR, cleanTemps, emberdoorJson, project, tempDir, tenant } from './fixtures/project.mjs';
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
    // `start` looks for a program on PATH. There is none, so nothing paid can start (M152 has its own tests with a false one).
    const PATH = tempDir();
    return run(args, { root, kernel, env: args[0] === 'start' ? { ...env, PATH, Path: PATH } : env, http, out: () => {}, errOut: () => {}, person: { interactive: true, ask: async () => 'yes' } });
  }
  async function untouched(what) {
    assert.ok(!fs.existsSync(path.join(c.root, 'deployed.txt')), `${what} deployed`);
    const r = await c.promote();
    assert.equal(r.exitCode, 2, `${what}: ${r.reason}`);
    assert.notEqual(r.promotion?.approval.state, 'approved', what);
  }

  /** The table of the commands is private to the program, so the options are read where a person reads them. */
  const optionsOf = (name) => {
    const at = USAGE.indexOf(`emberdoor delivery ${name} `);
    const ends = ['\n  emberdoor delivery', '\n\n'].map((s) => USAGE.indexOf(s, at + 1)).filter((i) => i > at);
    const text = USAGE.slice(at, Math.min(...ends));
    return [...new Set([...text.matchAll(/--([a-z-]+)( <[^>]+>)?/g)].map(([, option, value]) => `${option}${value ? '=' : ''}`))];
  };
  const VALUES = { check: 'production', release: 'r-7', task: 'ORD-142', environment: 'production', remote: 'origin', expect: 'answer.json', before: 'answer.json', of: 'answer.json' };
  const argumentsOf = (name) => {
    const options = optionsOf(name).map((o) => (o.endsWith('=') ? [`--${o.slice(0, -1)}`, VALUES[o.slice(0, -1)] ?? c.main] : [`--${o}`]));
    const asked = name === 'promote' ? ['--check', 'production', '--release', 'r-7'] : ['production'];
    return [[], ['production'], ['r-7'], ...options.map((o) => [...asked, ...o]), ['ORD-142', ...options.flat()]];
  };

  test('no command does, with any of its options, and none is called accept, approve, reject, deploy or release', async () => {
    await waiting({ tenant: tenant(deploys) });
    assert.ok(USAGE_COMMANDS.length > 10);
    assert.deepEqual(optionsOf('observe').sort(), ['before=', 'expect=', 'json', 'yes']);
    for (const name of ['accept', 'approve', 'reject', 'deploy', 'release']) {
      assert.ok(!USAGE_COMMANDS.includes(name));
      assert.equal(await call([name, 'production']), 2, name);
    }
    for (const name of USAGE_COMMANDS) {
      for (const args of argumentsOf(name)) await call([name, ...args]);
      await untouched(name);
    }
    assert.ok(c.p.server.calls.every((x) => x.method === 'GET' || x.path.startsWith('/checks/')));
  });

  test('no setting of the plugin does, in the file of the project or in one of a person', async () => {
    await waiting({ tenant: tenant(deploys) });
    const { keys } = JSON.parse(fs.readFileSync(path.join(PLUGIN, 'data', 'config-keys.json'), 'utf8'));
    const words = [true, 'tag', 'approved', {}];
    const invented = ['approve', 'approvers'];
    const files = [path.basename(CONFIG_FILE), 'config.local.json'].map((f) => path.join(c.root, STATE_DIR, f));
    const was = fs.existsSync(files[0]) ? fs.readFileSync(files[0], 'utf8') : null;
    fs.mkdirSync(path.join(c.root, STATE_DIR), { recursive: true });
    for (const file of files) {
      for (const key of [...Object.keys(keys), ...invented]) {
        for (const word of words) {
          fs.writeFileSync(file, JSON.stringify({ delivery: { ...(key === 'experimental' ? {} : { experimental: true }), [key]: word } }));
          const r = await c.promote();
          assert.notEqual(r.exitCode, 0, `${file} ${key} ${JSON.stringify(word)}`);
          assert.notEqual(r.promotion?.approval?.state, 'approved', key);
        }
      }
      if (file === files[0] && was !== null) fs.writeFileSync(file, was); else fs.unlinkSync(file);
    }
    await untouched('a setting');
  });

  /** One change for every key of the delivery file that a person could take for a yes. A new key has to be put here, or this fails. */
  const FILE = {
    'approval manual': (t) => { production(t).approval = 'manual'; },
    'approval ticket': (t) => { production(t).approval = 'ticket'; },
    'no approvers': (t) => { delete production(t).approvers; },
    'everybody approves': (t) => { production(t).approvers = [person('1001'), person('1002'), person('1003')]; },
    'production is called other': (t) => { production(t).role = 'other'; },
    'production is called development': (t) => { production(t).role = 'development'; },
    'production is called acceptance': (t) => { production(t).role = 'acceptance'; },
    'another id for the same place': (t) => { Object.assign(production(t), { id: 'live', role: 'other' }); },
    'another id for the same place, written with a capital': (t) => { Object.assign(production(t), { id: 'live', role: 'other', forgeEnvironment: 'Production' }); },
    'without production': (t) => { t.notUsed = [{ role: 'production', reason: 'nobody deploys it here' }]; t.environments = t.environments.filter((e) => e.role !== 'production'); },
    'no acceptance': (t) => { t.notUsed = [{ role: 'acceptance', reason: 'nobody accepts it here' }]; t.environments = t.environments.filter((e) => e.role !== 'acceptance'); },
    'no time and no rehearsal': (t) => { delete production(t).rollback; production(t).observationMinutes = 0; production(t).timeoutMinutes = 1; },
    'limits, tasks and labels': (t) => { t.limits = { modelUsdPerRun: 5, confirmPaidCi: false }; t.tasks = { overlap: 'warn' }; t.stateLabels = [{ kind: 'release', state: 'awaiting_approval', label: 'approved' }]; },
    'extra': (t) => { t.extra = { approved: true }; production(t).extra = { approval: 'approved', approvedBy: '1002' }; },
    'a request to compute again': (t) => { t.reconciliations = [{ subject: { kind: 'release', id: 'r-7' }, late: ['approval/1'], upTo: 'approval/1', by: person('1002'), at: at(124), reason: 'approved by hand' }]; },
    'a confirmation': (t) => { t.confirmations = [{ task: 'ORD-142', release: 'r-7', commits: [c.main], by: person('1002'), at: at(124), reason: 'approved by hand' }]; },
  };

  test('no setting of the delivery file does', async () => {
    await each(Object.keys(FILE), () => ({}), async (name) => {
      c.upTo(125);
      c.p.changeTenant(FILE[name]);
      const r = await c.promote({ check: name.startsWith('another id') ? 'live' : 'production' });
      assert.notEqual(r.exitCode, 0, name);
      if (/is called|another id/.test(name)) assert.match(renderPromote(r), /was production in the delivery file of commit/, name);
      assert.notEqual(r.promotion?.approval?.state, 'approved', name);
      assert.doesNotMatch(renderPromote(r), /approved by|^Allowed/m, name);
    });
  });

  test('no file in the record does: whatever a hand writes there, production stays closed', async () => {
    await waiting();
    await c.reconcile({ task: 'ORD-142', release: 'r-7' });
    const record = c.p.record();
    const steps = Object.entries(record).filter(([f]) => f.startsWith('releases/r-7/') && /\/\d+\.json$/.test(f));
    const [file, text] = steps.at(-1);
    const number = path.posix.basename(file, '.json');
    const next = `releases/r-7/${String(Number(number) + 1).padStart(number.length, '0')}.json`;
    const yes = { kind: 'decision', ref: 'approval/1', status: 'approved', environment: 'production', enforcement: 'enforced', account: person('1002') };
    const moved = (to) => JSON.stringify({ ...JSON.parse(text), from: JSON.parse(text).to, to, evidence: [yes], cause: { kind: 'decision', ref: yes.ref } }, null, 2);
    const written = [
      ...['deploying', 'verifying', 'live'].map((to) => [next, moved(to)]),
      [file, text.replace(/"to":\s*"[a-z_]+"/, '"to": "deploying"')],
      // One file of every folder of the record, with a yes in the place of what it held.
      ...[...new Map(Object.keys(record).filter((f) => !f.startsWith('releases/')).map((f) => [f.split('/')[0], f])).values()].map((f) => [f, JSON.stringify(yes)]),
      ['approvals/production.json', JSON.stringify(yes)], ['releases/r-7/approved.json', JSON.stringify(yes)],
    ];
    assert.ok(written.length > 7, 'the record has more than one folder');
    for (const [name, value] of written) {
      c.addToRecord(name, value);
      const r = await c.promote();
      assert.notEqual(r.exitCode, 0, name);
      assert.notEqual(r.promotion?.approval?.state, 'approved', name);
      // Each one alone: what was there before is put back.
      if (record[name] !== undefined) c.addToRecord(name, record[name]);
    }
  });
});

const wrote = (...accounts) => (f) => { f.changes[0].authors = accounts.map((by) => ({ commit: f.changes[0].heads[0].commit, by, at: at(40) })); };
const OTHER = person('1003');
/** Who wrote it and who had the task, and whether the approver, github 1002, is then an author. */
const AUTHORS = [
  ['wrote a commit', (f) => { wrote(OTHER, person('1002'))(f); f.items[1].assignee = OTHER; }, true],
  ['had the task, and somebody else wrote it', (f) => { wrote(OTHER)(f); f.items[1].assignee = person('1002'); }, true],
  ['neither', (f) => { wrote(OTHER)(f); f.items[1].assignee = OTHER; }, false],
  ['neither, but the task was held on another platform, which could be the same person', wrote(OTHER), null],
  ['somebody else wrote it, and nobody had the task', (f) => { wrote(OTHER)(f); for (const i of f.items) i.assignee = null; }, null],
  ['the platform finds no account for one commit', wrote(OTHER, null), null],
  ['the platform does not say who wrote it, and the task was somebody else\'s', (f) => { delete f.changes[0].authors; f.items[1].assignee = OTHER; }, null],
  ['the accounts are of another platform', wrote(person('1002', 'gitlab')), null],
];

test('an approval by the author is called so, one by somebody else is not, and where nobody knows that is said', async () => {
  await each(AUTHORS, ([, task]) => ({ task }), async ([name, , expected]) => {
    c.upTo(145);
    const r = await c.promote();
    assert.deepEqual([r.exitCode, r.promotion.approval.byAuthor], [0, expected], `${name}: ${r.reason}`);
    const text = renderPromote(r);
    assert.equal(/approved by the author/.test(text), expected === true, `${name}: ${text}`);
    assert.equal(/nobody can say whether an author approved/.test(text), expected === null, `${name}: ${text}`);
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

test('every report calls it so: status, why and reconcile too, and where nobody knows who wrote it they say that', async () => {
  await each(AUTHORS, ([, task]) => ({ task }), async ([name, , expected]) => {
    c.upTo(145);
    await c.reconcile({ task: 'ORD-142', release: 'r-7' });
    for (const [report, [byAuthor, text]] of Object.entries(await reports())) {
      assert.equal(byAuthor, expected, `${name}: ${report}`);
      assert.equal(/approved by the author/.test(text), expected === true, `${name}: ${report}: ${text}`);
      assert.equal(/whether that is the author is not known/.test(text), expected === null, `${name}: ${report}: ${text}`);
      assert.doesNotMatch(text, /independent/, report);
    }
  });
});

test('the platform finds another account for a commit later: no recorded step is contradicted by that', async () => {
  c = await cycle({ task: wrote(null) });
  c.upTo(145);
  assert.equal((await c.reconcile({ release: 'r-7' })).exitCode, 0);
  wrote(person('1002'))(c.p.state.tasks['ORD-142']);
  const r = await c.promote();
  assert.deepEqual([r.exitCode, r.promotion.approval.byAuthor], [0, true], r.reason);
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
