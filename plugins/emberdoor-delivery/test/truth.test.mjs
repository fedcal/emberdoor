// M152 · the check says no more than it read: REQ-DELIV-002, -003, -006.
import { test, describe, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

import { run } from '../lib/cli.mjs';
import { MESSAGES } from '../lib/messages.mjs';
import { remotesOf } from '../lib/remotes.mjs';
import { codeOnly, EMBERDOOR, MARKER_TOKEN, PLUGIN, cleanEnv, cleanTemps, emberdoor, emberdoorJson, project, tempDir, tenant } from './fixtures/project.mjs';
import { recordingServer, fakeTime } from './fixtures/server.mjs';
import { kernel } from './fixtures/kernel.mjs';

const servers = [];
after(async () => { for (const s of servers) await s.close(); cleanTemps(); });
const cap = (r, id) => r.data?.capabilities.find((c) => c.id === id);
const codes = (c) => c.notes.map((n) => n.code);

describe('the files that the delivery file names', () => {
  test('an empty folder is not complete: each file that is not there is named', () => {
    const r = emberdoorJson(project(tenant(), { files: false }), ['check']);
    assert.equal(r.status, 1, r.all);
    assert.deepEqual(cap(r, 'component:api').notFound, ['backend']);
    assert.deepEqual(cap(r, 'environment:production').notFound, ['deploy/deploy.mjs', 'deploy/observe.mjs', 'deploy/smoke.mjs']);
    assert.deepEqual(cap(r, 'rollback:production').notFound, ['.emberdoor/runbooks/rollback-orders.md']);
    assert.deepEqual(cap(r, 'end-to-end').notFound, ['ci/e2e.mjs']);
    assert.equal(cap(r, 'environment:production').state, 'partial');
  });

  test('with them it is complete, and says that nothing was tried', () => {
    const r = emberdoorJson(project(tenant()), ['check']);
    assert.deepEqual([r.status, r.data.verdict], [0, 'complete'], r.all);
    const text = emberdoor(project(tenant()), ['check']).out;
    assert.match(text, /The file is complete\. Nothing was tried/);
    assert.doesNotMatch(text, /Ready|in order/);
  });

  test('a folder where a program is expected does not count as one', () => {
    const dir = project(tenant());
    fs.rmSync(path.join(dir, 'ci', 'e2e.mjs'));
    fs.mkdirSync(path.join(dir, 'ci', 'e2e.mjs'));
    assert.deepEqual(cap(emberdoorJson(dir, ['check']), 'end-to-end').notFound, ['ci/e2e.mjs']);
  });

  test('programs of the machine, installed tools and variables are not looked for', () => {
    for (const command of [['npm', 'run', 'e2e'], ['/usr/bin/make', 'e2e'], ['node_modules/.bin/tool', 'x'], ['sh', '-c', '$HOME/run.sh'], ['../tools/run.sh']]) {
      const r = emberdoorJson(project(tenant((t) => { t.endToEnd.command = command; })), ['check']);
      assert.deepEqual(cap(r, 'end-to-end').notFound, [], command.join(' '));
    }
  });
});

describe('the order of the text', () => {
  test('the verdict and what to fix come first; the facts about plans only with --plans', () => {
    const dir = project(tenant((t) => { delete t.tracker.credentials; }));
    const lines = emberdoor(dir, ['check']).out.split('\n');
    const at = (re) => lines.findIndex((l) => re.test(l));
    assert.ok(at(/something to fix/) >= 0 && at(/something to fix/) < 4, lines.slice(0, 6).join('\n'));
    assert.ok(at(/tracker\.credentials\.token/) < at(/environment:production/));
    assert.equal(at(/What the plans offer/), -1);
    assert.match(emberdoor(dir, ['check', '--plans']).out, /What the plans offer/);
  });
});

describe('every sentence has a code, so that a program can say it in another language', () => {
  const messagesIn = (v) => (Array.isArray(v) ? v.flatMap(messagesIn) : v && typeof v === 'object'
    ? [...('text' in v ? [v] : []), ...Object.values(v).flatMap(messagesIn)] : []);

  test('notes, reasons, needs, problems and costs carry code, values and text', () => {
    const full = emberdoorJson(project(tenant()), ['check']).data;
    const wrong = emberdoorJson(project(tenant((t) => { t.x = 1; delete t.components[0].id; t.environments[0].order = 'a'; })), ['check']).data;
    const all = messagesIn([full, wrong]);
    assert.ok(all.length > 20, `${all.length}`);
    for (const m of all) {
      assert.ok(Object.hasOwn(MESSAGES, m.code), `${m.code}: ${m.text}`);
      assert.ok(m.text.length > 5 && m.values && typeof m.values === 'object', m.code);
    }
    for (const c of full.capabilities) for (const n of [...c.notes, c.reason, c.needs].filter(Boolean)) assert.ok(n.code, JSON.stringify(n));
  });

  test('every code is explained in the reference, and the reference names no other', () => {
    const doc = fs.readFileSync(path.join(PLUGIN, 'references', 'json-output.md'), 'utf8').split('## Codes')[1];
    const listed = [...doc.matchAll(/^\| `([a-z0-9-]+)` \|/gm)].map((m) => m[1]).sort();
    assert.deepEqual(listed, Object.keys(MESSAGES).sort());
  });

  test('each kind of wrong value has a code of its own, with the limit as a value', () => {
    const cases = [
      [(t) => { t.schema = 'tenant.v9'; }, 'not-in-list', { known: ['tenant.v1'] }],
      [(t) => { t.environments[0].role = 'staging'; }, 'not-in-list', { known: ['development', 'acceptance', 'production', 'other'] }],
      [(t) => { t.environments[0].order = 'first'; }, 'wrong-type', { expected: 'integer', found: 'string' }],
      [(t) => { t.environments[0].label = 'x'.repeat(500); }, 'too-long', null],
      [(t) => { t.stateLabels = [{ kind: 'task', state: 'planned', label: '' }]; }, 'too-short', { limit: 1 }],
      [(t) => { t.environments[0].order = -5; }, 'too-low', null],
      [(t) => { t.environments[0].timeoutMinutes = 1e9; }, 'too-high', null],
      [(t) => { t.components = []; }, 'too-few', { limit: 1 }],
      [(t) => { t.stateLabels = Array(70).fill({ kind: 'task', state: 'planned', label: 'x' }); }, 'too-many', { limit: 60 }],
      [(t) => { t.tenant = 'Not An Id'; }, 'wrong-form', null],
      [(t) => { t.stateLabels = [{ kind: 'sprint', state: 'planned', label: 'x' }]; }, 'unknown-value', { known: ['task', 'release'] }],
    ];
    for (const [change, code, values] of cases) {
      const found = emberdoorJson(project(tenant(change)), ['check']).data.problems.find((p) => p.code === code);
      assert.ok(found, code);
      if (values) assert.deepEqual(found.values, values, code);
    }
  });

  test('every code is used', () => {
    const lib = path.join(PLUGIN, 'lib');
    const source = fs.readdirSync(lib, { recursive: true }).map(String).filter((f) => f.endsWith('.mjs') && f !== 'messages.mjs')
      .map((f) => fs.readFileSync(path.join(lib, f), 'utf8')).join('\n');
    for (const code of Object.keys(MESSAGES)) assert.ok(source.includes(`'${code.replace(/^part-/, '')}'`), code);
  });
});

describe('which repository was asked', () => {
  const REPO = '/repos/example/orders';
  const rule = (name) => ({ id: 1, name, can_admins_bypass: false, protection_rules: [{ type: 'required_reviewers', prevent_self_review: true, reviewers: [{ type: 'User', reviewer: { id: name === 'production' ? 1002 : 1001 } }] }] });
  const answers = { [`GET ${REPO}`]: { json: { private: false, full_name: 'example/orders' } }, [`GET ${REPO}/branches/main`]: { json: { name: 'main', protected: true } }, [`GET ${REPO}/environments/acceptance`]: { json: rule('acceptance') }, [`GET ${REPO}/environments/production`]: { json: rule('production') } };
  async function online({ file = codeOnly(tenant()), remotes = [], routes = answers, token = MARKER_TOKEN } = {}) {
    const server = await recordingServer(routes);
    servers.push(server);
    const time = fakeTime();
    const out = [];
    const root = project(file);
    if (remotes.length) {
      fs.mkdirSync(path.join(root, '.git'));
      fs.writeFileSync(path.join(root, '.git', 'config'), `[core]\n\tbare = false\n${remotes.map(([n, url]) => `[remote "${n}"]\n\turl = ${url}\n`).join('')}`);
    }
    const status = await run(['check', '--online', '--json'], { root, kernel, env: { FORGE_READ_TOKEN: token }, out: (s) => out.push(s), errOut: (s) => out.push(s), http: { client: { baseUrl: server.url, now: time.now, sleep: time.sleep, random: () => 0 } } });
    return { status, all: out.join('\n'), data: JSON.parse(out.join('\n')), server };
  }

  test('an enforced approval names what was asked, and says that it did not read the workflows', async () => {
    const r = await online({ remotes: [['origin', 'git@github.com:Example/orders.git']] });
    assert.equal(r.status, 0, r.all);
    const c = cap(r, 'approval:production');
    assert.equal(c.state, 'enforced');
    assert.deepEqual(c.notes.find((n) => n.code === 'approval-asked').values, { platform: 'GitHub', repository: 'example/orders', environment: 'production' });
    assert.ok(codes(c).includes('only-named-jobs-wait'));
    assert.deepEqual(r.data.asked, { host: new URL(r.server.url).host, repository: 'example/orders', variable: 'FORGE_READ_TOKEN' });
  });

  test('the file names a repository that this folder does not come from: a finding, on line or not', async () => {
    const remotes = [['origin', 'https://someone:PASSWORD@github.com/example/other.git']];
    const r = await online({ remotes });
    assert.equal(r.status, 1, r.all);
    assert.ok(codes(cap(r, 'forge')).includes('repository-differs'));
    assert.ok(cap(r, 'forge').finding);
    assert.ok(!r.all.includes('PASSWORD'));
  });

  test('a clone of a fork is not a finding when another remote is the repository', async () => {
    const r = await online({ remotes: [['origin', 'https://github.com/me/orders'], ['upstream', 'ssh://git@github.com/example/orders.git']] });
    assert.equal(r.status, 0, r.all);
  });

  test('a folder with no remote says that it was not compared', async () => {
    assert.ok(codes(cap(await online(), 'forge')).includes('repository-not-compared'));
  });

  test('an answer about another repository or environment is not used', async () => {
    const other = { ...answers, [`GET ${REPO}`]: { json: { private: false, full_name: 'somebody/else' } } };
    const wrongEnv = { ...answers, [`GET ${REPO}/environments/production`]: { json: rule('staging') } };
    for (const routes of [other, wrongEnv]) {
      const r = await online({ routes });
      assert.equal(cap(r, 'approval:production').state, 'could-not-measure');
      assert.equal(r.status, 2, r.all);
    }
  });

  test('a variable that holds something else is not sent anywhere, and is not printed', async () => {
    const r = await online({ token: 'marker-of-another-service' });
    assert.equal(r.server.calls.length, 0);
    assert.equal(r.status, 2, r.all);
    assert.match(r.all, /FORGE_READ_TOKEN does not hold a credential of GitHub/);
    assert.ok(!r.all.includes('marker-of-another-service'));
  });

  test('a server of the user\'s own is not asked, and gets no credential', async () => {
    const r = await online({ file: tenant((t) => { t.forge.site = 'https://git.example.com'; }) });
    assert.equal(r.server.calls.length, 0);
    assert.equal(cap(r, 'approval:production').state, 'could-not-measure');
  });

  test('the rule of the code platform does not hold a job of another pipeline', async () => {
    const r = await online({ file: tenant((t) => { t.ci = { provider: 'jenkins' }; }) });
    assert.equal(cap(r, 'approval:production').state, 'could-not-measure', r.all);
    assert.equal(cap(r, 'approval:production').reason.code, 'other-pipeline');
  });
});

describe('a file that is not an ordinary one', () => {
  test('nested too deep: said in our own words, and nothing crashes', () => {
    const r = emberdoorJson(project(`{"extra": ${'['.repeat(60_000)}${']'.repeat(60_000)}}`), ['check']);
    assert.equal(r.status, 1, r.all.slice(0, 300));
    assert.equal(r.data.problems[0].code, 'too-deep');
  });

  test('a folder in the place of the file gives exit 2', () => {
    const dir = tempDir();
    fs.mkdirSync(path.join(dir, '.emberdoor', 'delivery.json'), { recursive: true });
    const r = emberdoorJson(dir, ['check']);
    assert.deepEqual([r.status, r.data.problems[0].code], [2, 'file-refused'], r.all);
  });

  test('the file is read from the project only', (t) => {
    const other = path.join(tempDir(), 'other.json');
    fs.writeFileSync(other, '{"registryHost": "x"}');
    const dir = tempDir();
    fs.mkdirSync(path.join(dir, '.emberdoor'));
    try { fs.symlinkSync(other, path.join(dir, '.emberdoor', 'delivery.json')); } catch (err) {
      if (err.code === 'EPERM') { t.skip('this account may not create links'); return; }
      throw err;
    }
    const r = emberdoorJson(dir, ['check']);
    assert.deepEqual([r.status, r.data.problems[0].code], [2, 'file-refused'], r.all);
    assert.ok(!r.all.includes('registryHost'));
  });

  // Windows keeps no named pipe in a folder, so there is nothing to test there.
  if (process.platform !== 'win32') test('the check ends at once whatever is in the place of the file', () => {
    const dir = tempDir();
    fs.mkdirSync(path.join(dir, '.emberdoor'));
    assert.equal(spawnSync('mkfifo', [path.join(dir, '.emberdoor', 'delivery.json')]).status, 0);
    const r = spawnSync(process.execPath, [EMBERDOOR, 'delivery', 'check', '--json'], { cwd: dir, env: cleanEnv({ EMBERDOOR_PROJECT_DIR: dir }), encoding: 'utf8', timeout: 10_000, input: '' });
    assert.equal(r.status, 2, String(r.signal));
    assert.equal(JSON.parse(r.stdout).problems[0].code, 'file-refused');
  });

  test('a key with a name that every object has is still unknown', () => {
    for (const key of ['constructor', 'toString']) {
      const r = emberdoorJson(project(tenant((t) => { t[key] = 'x'; })), ['check']);
      assert.equal(r.status, 1, key);
      assert.match(r.data.problems[0].text, new RegExp(key));
    }
  });

  test('a key that does not look like a name is not repeated', () => {
    const r = emberdoorJson(project(tenant((t) => { t['hunter2!pass'] = 1; })), ['check']);
    assert.equal(r.status, 1);
    assert.ok(!r.all.includes('hunter2'), r.all);
  });
});

test('a linked worktree, and a folder inside it, give the remotes of the repository they belong to', () => {
  const main = tempDir();
  const linked = tempDir();
  const own = path.join(main, '.git', 'worktrees', 'one');
  fs.mkdirSync(own, { recursive: true });
  fs.mkdirSync(path.join(linked, 'inner'));
  fs.writeFileSync(path.join(main, '.git', 'config'), '[remote "origin"]\n\turl = https://github.com/example/orders.git\n');
  fs.writeFileSync(path.join(own, 'commondir'), '../..\n');
  fs.writeFileSync(path.join(linked, '.git'), `gitdir: ${own}\n`);
  assert.deepEqual([main, linked, path.join(linked, 'inner')].map((d) => remotesOf(d, kernel)), Array(3).fill(['example/orders']));
});

test('a crash is never a finding: exit 2, in text and in JSON, and the message is cleaned', async () => {
  const broken = { ...kernel, validate() { throw new Error('broken\u001b[31m'); } };
  for (const args of [['check'], ['check', '--json']]) {
    const lines = [];
    const print = (s) => lines.push(s);
    assert.equal(await run(args, { root: project(tenant()), kernel: broken, env: {}, out: print, errOut: print }), 2);
    assert.equal(lines.length, 1);
    assert.match(lines[0], /broken/);
    assert.ok(!lines[0].includes('\u001b') && !lines[0].includes('\\u001b'));
    if (args.length === 2) assert.deepEqual([JSON.parse(lines[0]).verdict, JSON.parse(lines[0]).reason.code], ['could-not-measure', 'unexpected-error']);
  }
  const lines = [];
  await run(['status', '--json'], { root: project(tenant()), kernel: broken, env: {}, out: (s) => lines.push(s), errOut: () => {} });
  assert.deepEqual([JSON.parse(lines[0]).verdict, JSON.parse(lines[0]).experimental], ['could-not-measure', true], 'the mark is there in a crash too');
});
