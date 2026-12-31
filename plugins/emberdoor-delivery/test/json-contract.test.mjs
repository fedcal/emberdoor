// M162 · what a program reads from the cycle: REQ-DELIV-055, and the page of an approval that waits, REQ-DELIV-042.
import { test, describe, after, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

import { USAGE_COMMANDS, run } from '../lib/cli.mjs';
import { linkFor } from '../lib/links.mjs';
import { waitingApprovals } from '../lib/approval-page.mjs';
import { reconcile } from '../lib/reconcile.mjs';
import { cycle } from './fixtures/cycle.mjs';
import { APPROVER, RED, say, storyOn } from './fixtures/confirmed.mjs';
import { at, person, releaseFacts, taskFacts } from './fixtures/history.mjs';
import { kernel } from './fixtures/kernel.mjs';
import { look } from './fixtures/newer-release.mjs';
import { MARKERS, git, platform } from './fixtures/platform.mjs';
import { CORE, MARKER_AWS, MARKER_TOKEN, PLUGIN, cleanEnv, cleanTemps, project, tempDir, tenant } from './fixtures/project.mjs';
import { PRIVATE } from './fixtures/receipts.mjs';
import { recordingServer } from './fixtures/server.mjs';
import { shipped } from './fixtures/source.mjs';
import { SHAPES, differenceIn, leavesOf, namesIn, seenIn, sometimesIn } from './fixtures/shapes.mjs';

let c;
let server;
afterEach(async () => { await c?.close(); await server?.close?.(); c = null; server = null; });
after(cleanTemps);
const environment = (t, role) => t.environments.find((e) => e.role === role);
const RUNS = 'https://github.com/example/orders/actions';
const PROMOTE = ['promote', '--check', 'production', '--release', 'r-7'];

/** One command in both forms, from the same moment. */
async function both(context, args) {
  const said = [];
  const codes = [];
  for (const more of [[], ['--json']]) codes.push(await run([...args, ...more], { ...context, out: (s) => said.push(s), errOut: () => {} }));
  assert.equal(said.length, 2, args.join(' '));
  return { codes, text: said[0], raw: said[1], data: JSON.parse(said[1]) };
}
const asked = (args) => both(c.ctx({ now: () => Date.parse(at(600)) }), args);

/** Said by its own word in the text. Every other string and number of the JSON stands in the text as it is. */
const YES = { pass: 'yes', fail: 'NO', 'could-not-measure': 'not measured' };
const VERDICT = {
  complete: /The file is complete|Every fact is recorded/, incomplete: /missing \(exit 1\)/, findings: /something to fix|The record has problems|Not explained/, shown: /This is what the record holds/,
  unknown: /Not found/, allowed: /^Allowed/m, refused: /^Refused/m, waits: /^Not yet/m, 'could-not-measure': /Could not measure/,
};
const SAID = {
  '.verdict': (v) => VERDICT[v], '.promotion.verdict': (v) => VERDICT[v], '.promotion.checks[].status': (v) => YES[v],
  '.subjects[].facts[].heldBy': (v) => (v === 'record-only' ? /only the record says so/ : /the platform holds it, unless the line says otherwise/),
  '.subjects[].facts[].status': (v) => (v === 'missing' ? / missing$/m : null),
  '.releases[].ageSeconds': () => /since \S+ \(\d+ (min|h|days)\)/, '.tasks[].ageSeconds': () => /since \S+ \(\d+ (min|h|days)\)/,
  '.tasks[].confirmed.meaning': () => /not verified/, '.tasks[].production[].confirmed': () => /as a person says/,
  '.releases[].cannotPromote': () => /this acceptance was only stated, so it does not open production/,
  // The text gives the first twelve signs of a commit in a sentence.
  '.tasks[].confirmed.commit': (v) => v.slice(0, 12), '.tasks[].confirmed.statedIn': (v) => v.slice(0, 12),
  '.tasks[].confirmed.review': () => /was not looked at here/,
  '.missing': (v) => (v === 0 ? null : `${v} missing`),
  '.mode': (v) => `${v} check`,
  // The platforms are read again for each of the two forms, so the second can change in between.
  '.promotion.checkedAt': () => /judged at \d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ/,
};
/** Not repeated in the text, each with its reason: the name and format of the document; a code, whose sentence is there; ids that only join parts of the JSON. */
const NOT_SAID = [/^\.(command|format)$/, /^\.promotion\.schema$/, /\.(code|values\b.*)$/, /\.doneBy\.(kind|id)$/, /\.(accounts\[\]\.provider|role)$/, /^\.(costs|planFacts)\[\]\.id$/, /\.plan\.id$/];

/** A 8 inside a digest is not the number 8. */
const hasWord = (text, word) => new RegExp(`(?<!\\w)${word.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?!\\w)`).test(text);

function sameAsText({ data, text }, name) {
  for (const [where, value] of leavesOf(data)) {
    if (typeof value === 'boolean' || NOT_SAID.some((r) => r.test(where))) continue;
    const own = SAID[where] ? SAID[where](value) : String(value);
    if (own === null) continue;
    assert.ok(own instanceof RegExp ? own.test(text) : hasWord(text, own), `${name}: ${where} = ${value} is not in the text\n${text}`);
  }
}
function noCredential({ raw, text }, name) {
  for (const secret of [MARKER_TOKEN, MARKER_AWS, ...MARKERS, ...PRIVATE]) for (const said of [raw, text]) assert.ok(!said.includes(secret), `${name} holds ${secret.slice(0, 12)}`);
}
/** What is wrong in a promotion.v1: its own schema says it, and that it speaks of the one subject that was asked for. */
function promotionProblems({ promotion, subject }) {
  const { schema, dir } = kernel.loadSchema('promotion.v1');
  const other = subject.kind === 'release' ? 'task' : 'release';
  return [
    ...kernel.validate(schema, promotion, { schemaDir: dir }),
    ...(promotion[subject.kind] === subject.id && !Object.hasOwn(promotion, other) ? [] : [`it does not name ${subject.kind} ${subject.id} alone`]),
  ];
}
/** The fields that are there only sometimes, and that some answer of this file had. */
const seen = new Set();
function holds(name, answer, codes) {
  const { command } = answer.data;
  assert.equal(differenceIn(SHAPES[command], answer.data), null, name);
  if (answer.data.promotion) assert.deepEqual(promotionProblems(answer.data), [], name);
  for (const s of answer.data.subjects ?? []) for (const f of s.facts) if (f.status === 'recorded') assert.ok(f.step && f.detail, `${name}: ${f.fact} has no step or no detail`);
  seenIn(SHAPES[command], answer.data).forEach((at) => seen.add(`${command}${at}`));
  assert.deepEqual(answer.codes, [answer.data.exitCode, answer.data.exitCode], name);
  if (codes !== undefined) assert.equal(answer.codes[0], codes, `${name}: ${answer.text}`);
  sameAsText(answer, name);
  noCredential(answer, name);
  return answer.data;
}

describe('the shapes that a program reads, and the same data in the text (-055)', () => {
  test('a comparison finds a key too many, a key too few and a wrong value', () => {
    const shape = SHAPES.promote;
    const good = { command: 'promote', format: 1, experimental: true, tenant: null, to: null, subject: null, state: null, promotion: null, changes: null, waitingApprovals: [], rollback: null, verdict: 'waits', exitCode: 2, reason: null };
    assert.equal(differenceIn(shape, good), null);
    assert.match(differenceIn(shape, { ...good, more: 1 }), /more: written down nowhere/);
    assert.match(differenceIn(shape, { ...good, reason: undefined }), /reason/);
    assert.match(differenceIn(shape, { ...good, format: 2 }), /format/);
    const { state, ...less } = good;
    assert.match(differenceIn(shape, less), /state: not there/);
  });

  test('status, why and promote --check, from the cut of a release to production', async () => {
    c = await cycle();
    await c.reconcile({ task: 'ORD-142' });
    const states = [];
    for (const [minutes, code] of [[95, 2], [110, 2], [125, 2], [145, 0], [600, 0]]) {
      c.upTo(minutes);
      const { promotion, subject } = holds(`promote at ${minutes}`, await asked(PROMOTE), code);
      assert.deepEqual(subject, { kind: 'release', id: 'r-7' });
      assert.equal(promotion.schema, 'promotion.v1');
      // The check itself: a field that is lost, one with another name and one too many are each a problem.
      const { release, provenance, ...rest } = promotion;
      for (const wrong of [{ ...rest, provenance }, { ...rest, release }, { ...promotion, more: 1 }, { ...promotion, task: 'ORD-142' }]) assert.notDeepEqual(promotionProblems({ promotion: wrong, subject }), []);
      const status = holds(`status at ${minutes}`, await asked(['status']), 0);
      states.push(status.releases[0].state);
      holds(`why at ${minutes}`, await asked(['why', 'r-7']));
    }
    assert.deepEqual(states, ['cut', 'in_acceptance', 'awaiting_approval', 'deploying', 'live']);
    assert.equal((await asked(['why', 'ORD-142'])).data.subjects[0].kind, 'task');
  });

  test('status, why and promote --check when there is little or nothing to say', async () => {
    c = await cycle();
    holds('status with no step', await asked(['status']), 0);
    await c.reconcile({ release: 'r-7' });
    holds('an item nobody recorded', await asked(['status', 'PAY-9']), 1);
    holds('why of what nobody recorded', await asked(['why', 'PAY-9']), 1);
    holds('no environment named', await asked(['promote']), 2);
    holds('an environment that is not there', await asked(['promote', '--check', 'moon', '--release', 'r-7']), 1);
    const ofTask = holds('a task', await asked(['promote', '--check', 'development', '--task', 'ORD-142', '--commit', c.commit]));
    assert.equal(ofTask.promotion.task, 'ORD-142');
    c.addToRecord('tasks/ORD-9/000001.json', '{');
    await run(['status', '--fetch'], { ...c.ctx(), out: () => {}, errOut: () => {} });
    const damaged = holds('a record with a problem', await asked(['status']), 1);
    assert.equal(damaged.problems.length, 1);
    holds('why of such a record', await asked(['why', 'r-7']), 1);
    const none = { root: project(tenant()), kernel, env: cleanEnv(), http: {} };
    for (const args of [['status'], ['why', 'r-7'], PROMOTE]) holds(`${args[0]} in a folder with no record`, await both(none, args), 2);
  });

  /** One answer of status, for a platform that is not the one of `cycle`. */
  const statusOf = (p, root, key) => both(p.ctx(root), ['status', ...(key ? [key] : [])]);

  test('status of a task that a person confirmed, after a release that failed', async () => {
    const p = await platform();
    try {
      const root = p.clone();
      say(p);
      const s = storyOn(p, 1);
      git(root, ['fetch', '-q', 'origin']);
      for (const facts of [s.first(), s.first(RED), s.newer(2, s.commits.rewritten)]) await look(p, root, facts);
      say(p, s.entry());
      await look(p, root, { task: s.id, facts: s.facts });
      const { tasks: [task] } = holds('a confirmed task', await statusOf(p, root, s.id), 0);
      assert.deepEqual([task.confirmed.by, task.production[0].problems.map((x) => x.code)], [APPROVER, ['failed']]);
      holds('why it is there', await both(p.ctx(root), ['why', s.id]));
    } finally { await p.close(); }
  });

  test('status of a release computed again, and of one that rests on a word and whose item changed hands', async () => {
    const p = await platform({ releases: { 'r-7': releaseFacts() } });
    try {
      const root = p.clone();
      await reconcile(p.ctx(root), { release: 'r-7' });
      p.state.releases['r-7'] = releaseFacts((f) => { f.tests.push({ ...f.tests[1], status: 'fail', at: at(104), ref: 'run/1104' }); });
      const { late, upTo } = (await reconcile(p.ctx(root), { release: 'r-7' })).subjects[0].canReconcile;
      p.changeTenant((t) => { t.schema = 'tenant.v2'; t.reconciliations = [{ subject: { kind: 'release', id: 'r-7' }, late, upTo, by: person('1002'), at: at(300), reason: 'It was written an hour late' }]; });
      await reconcile(p.ctx(root), { release: 'r-7' });
      const { releases: [release] } = holds('computed again', await statusOf(p, root), 0);
      assert.deepEqual([release.state, release.reconciled[0].late], ['rejected', ['run/1104']]);
      holds('why it was computed again', await both(p.ctx(root), ['why', 'r-7']));
    } finally { await p.close(); }

    c = await cycle({
      tenant: tenant((t) => { environment(t, 'acceptance').approval = 'manual'; }),
      release: (f) => { f.decisions = [{ kind: 'accepted', environment: 'acceptance', enforcement: 'stated', by: person('1001'), at: at(120), ref: 'comment/120' }]; },
      task: (f) => { f.items.push({ state: 'in-progress', assignee: person('557058:bb', 'jira'), at: at(30), ref: 'item/ORD-142' }); },
    });
    c.upTo(125);
    await c.reconcile({ release: 'r-7' });
    await c.reconcile({ task: 'ORD-142' });
    const { tasks: [task], releases: [stated] } = holds('a stated acceptance', await asked(['status']), 0);
    assert.deepEqual([stated.cannotPromote, task.assignee.accountId, task.assignedBefore.accountId], ['stated-acceptance', '557058:bb', '557058:aa']);
  });

  test('status of two open tasks that change the same file, and of one whose commits are not here', async () => {
    const p = await platform();
    try {
      const root = p.clone();
      const open = (id, commit) => taskFacts((f) => {
        Object.assign(f, { id, candidates: [], tests: [], deployments: [], observations: [] });
        f.items = f.items.map((i) => ({ ...i, ref: `item/${id}` }));
        Object.assign(f.changes[0], { merged: null, heads: [{ commit, at: at(20) }] });
      });
      const branch = (name) => {
        git(root, ['checkout', '-q', '-b', name, 'main']);
        fs.writeFileSync(path.join(root, 'same.txt'), name);
        git(root, ['add', '-A']);
        git(root, ['commit', '-q', '-m', name]);
        return git(root, ['rev-parse', 'HEAD']);
      };
      for (const [id, commit] of [['ORD-1', branch('ORD-1')], ['ORD-2', branch('ORD-2')], ['ORD-3', 'c'.repeat(40)]]) {
        p.state.tasks[id] = open(id, commit);
        await reconcile(p.ctx(root), { task: id });
      }
      const data = holds('overlaps', await statusOf(p, root), 0);
      assert.deepEqual([data.overlaps, data.notCompared], [[{ tasks: ['ORD-1', 'ORD-2'], files: ['same.txt'] }], ['ORD-3']]);
    } finally { await p.close(); }
  });

  test('check, offline and online, with a whole file, a file to fix and none', async () => {
    const at = (file, more = {}) => ({ root: project(file), kernel, env: cleanEnv(), http: {}, ...more });
    holds('a whole file', await both(at(tenant()), ['check', '--plans']), 0);
    holds('something missing', await both(at(tenant((t) => { delete t.chat; delete t.tracker.project; })), ['check', '--plans']), 1);
    holds('not valid', await both(at('{"tenant": 1}'), ['check']), 1);
    holds('no file', await both(at(undefined), ['check']));
    const repo = '/repos/example/orders';
    const rule = (name) => ({ json: { id: 1, name, can_admins_bypass: false, protection_rules: [{ type: 'required_reviewers', prevent_self_review: true, reviewers: [{ type: 'User', reviewer: { id: 1002, login: MARKERS[1] } }] }] } });
    server = await recordingServer({ [`GET ${repo}`]: { json: { private: true, full_name: 'example/orders' } }, [`GET ${repo}/branches/main`]: { json: { name: 'main', protected: true } }, [`GET ${repo}/environments/acceptance`]: rule('acceptance'), [`GET ${repo}/environments/production`]: rule('production') });
    const online = at(tenant(), { env: cleanEnv({ FORGE_READ_TOKEN: MARKER_TOKEN }), http: { client: { baseUrl: server.url } } });
    const r = holds('online', await both(online, ['check', '--online', '--plans']));
    assert.ok(r.reads.length >= 3 && r.asked);
    holds('online with no credential', await both(at(tenant()), ['check', '--online', '--plans']));
  });

  test('every field that is there only sometimes was in one of the answers above', () => {
    const all = Object.entries(SHAPES).flatMap(([command, shape]) => sometimesIn(shape).map((at) => `${command}${at}`));
    assert.ok(all.length > 5);
    assert.deepEqual(all.filter((at) => !seen.has(at)), []);
  });

  test('the reference names every field, at every depth, in the part of its own command', () => {
    const [common, ...parts] = fs.readFileSync(path.join(PLUGIN, 'references', 'json-output.md'), 'utf8').split(/^(?=## )/m);
    const general = [common, ...parts.filter((p) => /^## (?!`)/.test(p) && !/^## Codes/.test(p))].join('\n');
    const named = (part, key) => [...part.matchAll(/`([^`\n]+)`/g)].some(([, code]) => new RegExp(`(?<![\\w-])${key}(?![\\w-])`).test(code));
    for (const [command, shape] of Object.entries(SHAPES)) {
      const own = parts.find((p) => p.startsWith(`## \`${command}`));
      assert.ok(own, `${command} has its part`);
      assert.deepEqual(namesIn(shape).filter((key) => !named(own, key) && !named(general, key)), [], command);
    }
  });
});

describe('the answer that the desktop application reads (-055)', () => {
  const { _comment, ...sample } = JSON.parse(fs.readFileSync(path.join(PLUGIN, 'test', 'fixtures', 'json', 'app-reader-sample.json'), 'utf8'));
  /** The part of a shape that a sample speaks of. */
  const partOf = (shape, value) => {
    if (Array.isArray(shape)) return [Array.isArray(value) && value.length ? partOf(shape[0], value[0]) : shape[0]];
    if (typeof shape === 'function' || shape.or || shape.sometimes) return shape;
    return Object.fromEntries(Object.keys(value).map((k) => [k, shape[k] ? partOf(shape[k], value[k]) : () => false]));
  };
  test('every field of its sample has the place and the type that status prints', () => {
    assert.equal(differenceIn(partOf(SHAPES.status, sample), sample), null);
    assert.match(differenceIn(partOf(SHAPES.status, { ...sample, invented: 1 }), { ...sample, invented: 1 }), /invented/);
  });
  test('and what status prints passes the rules of that reader', async () => {
    c = await cycle();
    await c.reconcile({ task: 'ORD-142', release: 'r-7' });
    const { codes, data } = await asked(['status']);
    assert.deepEqual([data.command, data.format, data.verdict, data.exitCode, codes[1]], ['status', 1, 'shown', 0, 0]);
    for (const list of [data.tasks, data.releases]) assert.equal(new Set(list.map((x) => x.id)).size, list.length);
    assert.ok(data.tasks.length && data.releases.every((x) => Array.isArray(x.items) && x.items.every((k) => typeof k === 'string' && k)));
    for (const key of Object.keys(sample)) assert.ok(Object.hasOwn(data, key), key);
  });
});

test('the cycle goes from the cut to production with no application installed (-055)', () => {
  const dir = tempDir();
  const plugins = path.join(dir, 'plugins');
  for (const from of [PLUGIN, CORE]) fs.cpSync(from, path.join(plugins, path.basename(from)), { recursive: true });
  assert.deepEqual(fs.readdirSync(dir), ['plugins']);
  const env = cleanEnv();
  assert.deepEqual(fs.readdirSync(env.HOME), []);
  const child = path.join(plugins, path.basename(PLUGIN), 'test', 'fixtures', 'whole-cycle-child.mjs');
  const r = spawnSync(process.execPath, [child], { cwd: dir, env, encoding: 'utf8', timeout: 110_000 });
  assert.equal(r.status, 0, r.stderr);
  const { release, task } = JSON.parse(r.stdout);
  assert.deepEqual(release, ['cut', 'in_acceptance', 'awaiting_approval', 'deploying', 'live']);
  assert.equal(task, 'delivered');
  for (const { rel, text } of shipped((f) => f.endsWith('.mjs'))) assert.doesNotMatch(text, /desktop\/|electron/i, rel);
});

describe('an approval that waits (-042)', () => {
  test('status and promote give the page of the platform: the list of the runs, and the run itself when the platform named it', async () => {
    for (const [decisions, page, exact] of [[[], RUNS, false], [[{ kind: 'requested', environment: 'production', enforcement: 'enforced', by: null, at: at(122), ref: 'run/7001' }], `${RUNS}/runs/7001`, true]]) {
      c = await cycle({ release: (f) => { f.decisions.push(...decisions); } });
      c.upTo(125);
      const promotion = await asked(PROMOTE);
      const expected = [{ environment: 'production', page, exact }];
      assert.deepEqual([promotion.data.verdict, promotion.data.waitingApprovals], ['waits', expected]);
      assert.ok(promotion.text.includes(page), promotion.text);
      const before = await asked([...PROMOTE, '--before-approval']);
      assert.deepEqual([before.data.verdict, before.data.waitingApprovals], ['allowed', expected]);
      const status = await asked(['status']);
      // The record does not hold the first request, and status asks no platform.
      assert.ok(status.text.includes(RUNS), status.text);
      assert.deepEqual(status.data.releases[0].waitingApprovals, [{ environment: 'production', page: RUNS, exact: false }]);
      await c.close();
      c = null;
    }
  });

  test('the acceptance has one too, and a release that waits for nobody has none', async () => {
    c = await cycle();
    const seen = {};
    for (const minutes of [95, 110, 145, 600]) {
      c.upTo(minutes);
      await asked(PROMOTE);
      seen[minutes] = (await asked(['status'])).data.releases[0].waitingApprovals;
    }
    assert.deepEqual(seen, { 95: [], 110: [{ environment: 'acceptance', page: RUNS, exact: false }], 145: [], 600: [] });
  });

  test('no page is made up: another server, another platform or another pipeline has none, and one with no platform approval waits for no page', () => {
    const waits = (edit) => waitingApprovals(tenant(edit), 'awaiting_approval', () => 'run/7001');
    const none = [{ environment: 'production', page: null, exact: false }];
    assert.deepEqual(waits((t) => { t.forge.site = 'https://git.example.com'; }), none);
    assert.deepEqual(waits((t) => { t.forge.provider = 'gitlab'; }), none);
    assert.deepEqual(waits((t) => { t.ci = { provider: 'jenkins' }; }), none);
    assert.deepEqual(waits((t) => { t.forge.site = 'https://github.com/'; }), [{ environment: 'production', page: `${RUNS}/runs/7001`, exact: true }]);
    assert.deepEqual(waits((t) => { environment(t, 'production').approval = 'manual'; }), []);
    for (const ref of ['run/7001', 'change/3', 'commit/abc', 'release/r-7']) assert.equal(linkFor(tenant((t) => { t.forge.site = 'https://git.example.com'; }), ref), null, ref);
  });

  test('a reference that climbs out of its address leads to no page', () => {
    const waits = (ref) => waitingApprovals(tenant(), 'awaiting_approval', () => ref);
    const list = [{ environment: 'production', page: RUNS, exact: false }];
    for (const ref of ['run/1/../../../../../evil/repo/actions/runs/9', 'run/1/..', 'run/7001/attempts/2', 'run/abc', 'run/', 'job/7']) assert.deepEqual(waits(ref), list, ref);
    for (const ref of ['run/1/../../9', 'change/../../../evil/repo', 'release/./x', 'commit/..', 'run/1//2']) assert.equal(linkFor(tenant(), ref), null, ref);
    assert.equal(linkFor(tenant((t) => { t.tracker.site = 'https://example.atlassian.net'; }), 'item/../../evil'), null);
    assert.ok(linkFor(tenant(), 'release/v1..2'), 'two points inside a name climb nowhere');
  });

  test('no command writes an approval in the record, whatever a person answers', async () => {
    c = await cycle();
    c.upTo(125);
    await c.reconcile({ release: 'r-7' });
    const words = () => Object.entries(c.p.record()).filter(([f]) => f.startsWith('releases/') && /\/\d+\.json$/.test(f)).flatMap(([, s]) => JSON.parse(s).evidence.filter((e) => e.enforcement).map((e) => [e.status, e.environment, e.account?.accountId]));
    const before = words();
    assert.deepEqual(before, [['accepted', 'acceptance', '1001']]);
    // `start` runs Claude Code: it is a paid program, and M152 has its own tests.
    for (const name of USAGE_COMMANDS.filter((n) => n !== 'start')) {
      for (const args of [['r-7'], ['--release', 'r-7'], PROMOTE.slice(1)]) {
        await run([name, ...args], { ...c.ctx(), out: () => {}, errOut: () => {}, person: { interactive: true, ask: async () => 'yes' } });
      }
      assert.deepEqual(words(), before, name);
    }
    assert.equal((await asked(['status'])).data.releases[0].state, 'awaiting_approval');
    assert.ok(c.p.server.calls.every((x) => x.method === 'GET' || x.path.startsWith('/checks/')), 'and nothing is sent to the platform but the check of a commit');
  });
});
