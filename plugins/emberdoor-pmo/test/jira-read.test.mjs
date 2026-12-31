// An empty search proves nothing on Jira: a wrong token can answer 200 with no issues. The bodies
// below follow Atlassian's documentation and issue JRACLOUD-97088; none was recorded on a real site.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import http from 'node:http';
import path from 'node:path';
import test from 'node:test';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { readProject as readWith } from '../scripts/jira-read.mjs';

const SCRIPT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'scripts', 'jira-read.mjs');
const ME = [200, { accountId: 'abc' }];
const PROJECT = [200, { key: 'PROJ' }];
const ANONYMOUS = [200, { issues: [], isLast: true }];

const stand = ({ myself = ME, project = PROJECT, search = [ANONYMOUS] }) => {
  let page = 0;
  return async (url) => {
    const [status, body] = url.includes('/search/jql') ? search[page++] : url.endsWith('/myself') ? myself : project;
    return { status, json: async () => body };
  };
};
/** The account is the one that is wanted; jira-account.test.mjs has the others. */
const readProject = (options) => readWith({ compare: ({ ids }) => ({ code: 0, outcome: 'named', account: ids[0], checkedOn: '2026-12-31' }), ...options });
const read = (answers) => readProject({
  base: 'https://example.atlassian.net', email: 'me@example.com', token: 't', key: 'PROJ', fetchImpl: stand(answers),
});

test('a refused token is "could not read", although the search would answer 200 with nothing', async () => {
  const r = await read({ myself: [401, { errorMessages: ['Client must be authenticated to access this resource.'] }] });
  assert.equal(r.status, 'blocked');
  assert.equal('issues' in r, false);
  assert.match(r.reason, /could not read.*401/);
});

test('a project the account does not see is "could not read"', async () => {
  const r = await read({ project: [404, { errorMessages: ["No project could be found with key 'PROJ'."] }] });
  assert.equal(r.status, 'blocked');
  assert.match(r.reason, /does not see project PROJ: HTTP 404/);
});

test('an empty result counts only after both checks, and says whose view it is', async () => {
  const r = await read({});
  assert.deepEqual([r.status, r.note, r.issues], ['ok', 'no issues visible to this account', []]);
});

test('an error body, a truncated page or a failed second page is never a result', async () => {
  for (const search of [
    [[200, { errorMessages: ['The value does not exist.'] }]],
    [[200, { issues: [] }]],
    [[200, null]],
    [[200, { issues: [{ key: 'PROJ-1' }], nextPageToken: 'a' }], [429, {}]],
    [[200, { issues: [], nextPageToken: 'a' }], [200, { issues: [], nextPageToken: 'a' }]],
  ]) {
    const r = await read({ search });
    assert.equal(r.status, 'blocked', JSON.stringify(search));
    assert.equal('issues' in r, false);
  }
});

test('pages are joined, and a warning makes the result partial', async () => {
  const r = await read({ search: [
    [200, { issues: [{ key: 'PROJ-1' }], nextPageToken: 'a' }],
    [200, { issues: [{ key: 'PROJ-2' }], isLast: true, warnings: ['truncated'] }],
  ] });
  assert.deepEqual([r.status, r.issues.length], ['partial', 2]);
});

test('the command sends the token in the header only, and exits 2 when it cannot read', async () => {
  const seen = [];
  const server = http.createServer((req, res) => {
    seen.push(req.headers.authorization);
    res.statusCode = req.headers.authorization === `Basic ${Buffer.from('me@example.com:good').toString('base64')}` ? 200 : 401;
    const body = req.url.includes('/search/jql') ? ANONYMOUS[1] : req.url.endsWith('/myself') ? ME[1] : PROJECT[1];
    res.end(JSON.stringify(body));
  });
  await new Promise((up) => server.listen(0, '127.0.0.1', up));
  const run = (token) => new Promise((done) => {
    const child = spawn(process.execPath, [SCRIPT], { env: {
      PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, JIRA_BASE_URL: `http://127.0.0.1:${server.address().port}`,
      JIRA_EMAIL: 'me@example.com', JIRA_API_TOKEN: token, JIRA_PROJECT_KEY: 'PROJ',
    } });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    child.on('close', (code) => done({ code, result: JSON.parse(out) }));
  });
  try {
    const good = await run('good');
    assert.deepEqual([good.code, good.result.status], [0, 'ok']);
    const bad = await run('bad');
    assert.deepEqual([bad.code, bad.result.status], [2, 'blocked']);
  } finally {
    server.close();
  }
});

test('a credential is not sent over plain http to another machine', async () => {
  const r = await readProject({ base: 'http://jira.example.com', email: 'a', token: 'b', key: 'PROJ', fetchImpl: () => assert.fail() });
  assert.equal(r.status, 'blocked');
});

test('run through a linked directory, the command still reads and does not exit 0 in silence', { skip: process.platform === 'win32' }, async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jira-read-'));
  try {
    fs.symlinkSync(path.dirname(SCRIPT), path.join(dir, 'linked'));
    const child = spawn(process.execPath, [path.join(dir, 'linked', 'jira-read.mjs')], { env: { PATH: process.env.PATH } });
    let out = '';
    child.stdout.on('data', (d) => { out += d; });
    const code = await new Promise((done) => child.on('close', done));
    assert.deepEqual([code, JSON.parse(out).status], [2, 'blocked']);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

const runScript = (args, env) => new Promise((done) => {
  const child = spawn(process.execPath, [SCRIPT, ...args], { env: { PATH: process.env.PATH, SystemRoot: process.env.SystemRoot, ...env } });
  let out = '';
  child.stdout.on('data', (d) => { out += d; });
  child.on('close', (code) => done({ code, result: JSON.parse(out) }));
});

/** Runs the command against a stand-in with one issue, and with a new empty folder for its file. */
async function withOneIssue(body) {
  const answers = { '/myself': ME[1], '/project/PROJ': PROJECT[1], '/search/jql': { issues: [{ key: 'PROJ-1' }], isLast: true } };
  const server = http.createServer((req, res) => {
    res.end(JSON.stringify(answers[new URL(req.url, 'http://stand.in').pathname.replace('/rest/api/3', '')]));
  });
  await new Promise((up) => server.listen(0, '127.0.0.1', up));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'jira-read-out-'));
  const env = { JIRA_BASE_URL: `http://127.0.0.1:${server.address().port}`, JIRA_EMAIL: 'a', JIRA_API_TOKEN: 'b', JIRA_PROJECT_KEY: 'PROJ' };
  try {
    await body({ dir, env });
  } finally {
    server.close();
    fs.rmSync(dir, { recursive: true, force: true });
  }
}

test('--out writes the issues to the file and says where, and a run that cannot read leaves no older file', async () => {
  await withOneIssue(async ({ dir, env }) => {
    const out = path.join(dir, 'issues.json');
    fs.writeFileSync(out, 'from an earlier run');
    const { code, result } = await runScript(['--out', out], env);
    assert.deepEqual([code, result.status, result.out, 'issues' in result], [0, 'ok', out, false]);
    const { note, account, ...rest } = JSON.parse(fs.readFileSync(out, 'utf8'));
    assert.deepEqual(rest, { status: 'ok', warnings: [], issues: [{ key: 'PROJ-1' }] });
    assert.equal(note, result.note);
    assert.match(note, /^1 issues/);
    assert.match(account.name, /abc$/);

    const blocked = await runScript(['--out', out], { ...env, JIRA_API_TOKEN: '' });
    assert.deepEqual([blocked.code, blocked.result.reason], [2, 'could not read: not set: JIRA_API_TOKEN']);
    assert.equal(fs.existsSync(out), false);
  });
});

test('a file that cannot be written is the reason given, and not a fault of the program', async () => {
  await withOneIssue(async ({ dir, env }) => {
    // A folder that is not there: refused with the same code on every system.
    const out = path.join(dir, 'no-such-folder', 'issues.json');
    const { code, result } = await runScript(['--out', out], env);
    assert.deepEqual([code, result], [2, { status: 'blocked', reason: `could not read: ENOENT: no such file or directory, open '${out}'` }]);
  });
});

test('a crash or a bad option exits 2 with "could not read", never the code of a partial read', async () => {
  const server = http.createServer((req, res) => {
    res.end(JSON.stringify(req.url.includes('/search/jql') ? ANONYMOUS[1] : req.url.endsWith('/myself') ? ME[1] : PROJECT[1]));
  });
  await new Promise((up) => server.listen(0, '127.0.0.1', up));
  const env = { JIRA_BASE_URL: `http://127.0.0.1:${server.address().port}`, JIRA_EMAIL: 'a', JIRA_API_TOKEN: 'b', JIRA_PROJECT_KEY: 'PROJ' };
  try {
    for (const args of [['--out', path.join(os.tmpdir(), 'no-such-folder-jira-read', 'x.json')], ['--out'], ['--limit', '1']]) {
      const { code, result } = await runScript(args, env);
      assert.deepEqual([code, result.status], [2, 'blocked'], args.join(' '));
      assert.match(result.reason, /could not read/);
    }
  } finally {
    server.close();
  }
});

test('a redirect is refused: the header does not follow it to another host', async () => {
  let reached = 0;
  const other = http.createServer((req, res) => { reached += 1; res.end('{}'); });
  await new Promise((up) => other.listen(0, '127.0.0.1', up));
  const first = http.createServer((req, res) => {
    res.writeHead(302, { Location: `http://127.0.0.1:${other.address().port}/x` });
    res.end();
  });
  await new Promise((up) => first.listen(0, '127.0.0.1', up));
  try {
    const r = await readProject({ base: `http://127.0.0.1:${first.address().port}`, email: 'a', token: 'b', key: 'PROJ' });
    assert.deepEqual([r.status, reached], ['blocked', 0]);
  } finally {
    first.close();
    other.close();
  }
});
