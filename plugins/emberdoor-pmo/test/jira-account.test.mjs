// ROADMAP M106 (REQ-CMP-006): the issues of the wrong company look like any other issues. The account Jira
// answers with is compared with the one the organisation profile names before a single issue is asked for.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const PLUGIN = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

/** Runs the command in a project whose profile names `wanted`, against a stand-in for Jira that says it is `me`. */
async function run(t, { wanted, me, script = path.join(PLUGIN, 'scripts', 'jira-read.mjs') }) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jira-account-'));
  const asked = [];
  const server = http.createServer((req, res) => {
    const what = new URL(req.url, 'http://stand.in').pathname.replace('/rest/api/3', '');
    asked.push(what);
    res.end(JSON.stringify({ '/myself': me, '/project/PROJ': { key: 'PROJ' }, '/search/jql': { issues: [{ key: 'PROJ-1' }], isLast: true } }[what]));
  });
  await new Promise((up) => server.listen(0, '127.0.0.1', up));
  t.after(() => { server.close(); fs.rmSync(dir, { recursive: true, force: true }); });
  const site = `127.0.0.1:${server.address().port}`;
  const facts = path.join(dir, '.emberdoor', 'memory', 'facts');
  fs.mkdirSync(facts, { recursive: true });
  if (wanted) {
    fs.writeFileSync(path.join(facts, 'fact-0001.md'), '---\nschema: fact.v1\nid: fact-0001\ntype: domain\ntitle: jira\ntags: [profile, field:account-jira]\n'
      + `expires: 2999-01-01\nsupersedes: null\n---\n\nValue: ${wanted(site)}\n`);
  }
  const out = path.join(dir, 'issues.json');
  fs.writeFileSync(out, 'from an earlier run');
  const child = spawn(process.execPath, [script, '--out', out], { cwd: dir, env: {
    PATH: path.dirname(process.execPath), SystemRoot: process.env.SystemRoot, EMBERDOOR_PROJECT_DIR: dir,
    JIRA_BASE_URL: `http://${site}`, JIRA_EMAIL: 'me@example.com', JIRA_API_TOKEN: 't', JIRA_PROJECT_KEY: 'PROJ',
  } });
  let text = '';
  child.stdout.on('data', (d) => { text += d; });
  const code = await new Promise((done) => child.on('close', done));
  return { code, said: JSON.parse(text), written: fs.existsSync(out) ? JSON.parse(fs.readFileSync(out, 'utf8')) : null, asked, site };
}

test('another account: exit 1, both named, and no project or issue was asked for', async (t) => {
  for (const [wanted, me] of [[(site) => `${site} ours-1`, { accountId: 'theirs-2' }], [() => 'acme.atlassian.net', { accountId: 'ours-1' }]]) {
    const r = await run(t, { wanted, me });
    assert.deepEqual([r.code, r.said.status, r.written], [1, 'other-account', null]);
    assert.deepEqual(r.asked, ['/myself']);
    assert.ok(r.said.reason.includes(me.accountId) && r.said.reason.includes(wanted(r.site)), r.said.reason);
  }
});

test('Jira does not say what the profile names: exit 2, and nothing was read', async (t) => {
  const r = await run(t, { wanted: () => 'me@acme.example', me: { accountId: 'ours-1', emailAddress: '' } });
  assert.deepEqual([r.code, r.said.status, r.written, r.asked], [2, 'blocked', null, ['/myself']]);
  assert.match(r.said.reason, /e-mail/);
});

test('the right account: the result holds who it was and on which day', async (t) => {
  const r = await run(t, { wanted: (site) => `${site} ours-1`, me: { accountId: 'ours-1' } });
  assert.deepEqual([r.code, r.said.status, r.written.issues.length], [0, 'ok', 1]);
  assert.equal(r.written.account.name, `${r.site} ours-1`);
  assert.equal(r.written.account.compared, true);
  assert.match(r.written.account.readOn, /^\d{4}-\d\d-\d\d$/);
});

test('a profile that names none: the issues are read, and the result says that nobody compared', async (t) => {
  const r = await run(t, { me: { accountId: 'ours-1' } });
  assert.deepEqual([r.code, r.written.account.compared], [0, false]);
  assert.match(r.said.note, /not compared/);
});

test('without the plugin that keeps the profile, nothing is read: exit 2', async (t) => {
  const alone = fs.mkdtempSync(path.join(os.tmpdir(), 'jira-alone-'));
  t.after(() => fs.rmSync(alone, { recursive: true, force: true }));
  for (const d of ['scripts', 'lib']) fs.cpSync(path.join(PLUGIN, d), path.join(alone, 'pmo', d), { recursive: true });
  const r = await run(t, { me: { accountId: 'ours-1' }, script: path.join(alone, 'pmo', 'scripts', 'jira-read.mjs') });
  assert.deepEqual([r.code, r.said.status, r.asked], [2, 'blocked', []]);
  assert.match(r.said.reason, /emberdoor-core/);
});
