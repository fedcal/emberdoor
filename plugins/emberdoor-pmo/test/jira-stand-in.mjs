// A Jira in memory for the tests of jira-task.mjs, on this computer only. The bodies follow Atlassian's published API
// description (swagger-v3.v3.json, read on 2026-12-25); none was recorded on a real site. Every key is invented here.
import assert from 'node:assert/strict';
import http from 'node:http';
import { runTask } from '../scripts/jira-task.mjs';

export const KEY = 'invented-key-for-this-test-only';
export const EMAIL = 'me@example.com';
export const PAIR = Buffer.from(`${EMAIL}:${KEY}`).toString('base64');
export const SITE = 'example.atlassian.net';
export const ME = '5b10a2844c20165700ede21g';
export const NOW = Date.parse('2026-12-25T10:00:00Z');
export const ID = `jira:${SITE}/PRE#PRE-70`;
export const WRITE = 'w-11111111-2222-3333';
export const doc = (text) => ({ type: 'doc', version: 1, content: [{ type: 'paragraph', content: [{ type: 'text', text }] }] });
export const base = { site: SITE, email: EMAIL, key: 'env:TEST_JIRA_KEY' };
export const change = (kind, withWhat) => ({ kind, place: `${SITE}/PRE`, target: kind === 'create' ? null : ID, with: withWhat, because: '' });
export const write = (kind, withWhat, more) => ({ ...base, do: 'write', change: change(kind, withWhat), accountId: ME, writeId: WRITE, sentAt: null, ...more });
export const MOVE = write('state', { transition: '21', from: 'To Do', to: 'In Progress' });
export const TAKE = write('assignee', { from: null, to: ME });
export const SAY = write('comment', { text: 'First line\nsecond line\n\nAnother paragraph' });
export const MAKE = write('create', { type: '10001', title: 'Export the bookings', text: 'They copy them by hand.' });

const minutes = (n) => new Date(NOW - n * 60_000).toISOString().replace('.000', '');
/** The times of the earlier attempts: the first one and the last one, in minutes before now. */
export const ago = (first, last = first) => ({ first: minutes(first), last: minutes(last) });

/**
 * A Jira in memory. `faults` maps "METHOD /path" to what happens instead, `lags` hides new items from the search, `marks: false`
 * loses the properties of comments. `now` is the clock of the site; the one of the program is ahead of it by `ahead`.
 */
export async function stand(faults = {}) {
  const jira = {
    seen: [], status: 'To Do', assignee: null, comments: [], made: [], changes: [], lags: false, marks: true, now: NOW, ahead: 0, faults,
    transitions: [{ id: '21', name: 'Start', isAvailable: true, fields: {}, to: { id: '3', name: 'In Progress' } },
      { id: '31', name: 'Close', isAvailable: true, to: { id: '4', name: 'Done' }, fields: { resolution: { required: true, hasDefaultValue: false, name: 'Resolution' } } }],
  };
  const issue = (key, f) => ({ id: '1', key, self: 'https://elsewhere.example/x', fields: { summary: 'Export', description: doc('By hand.'), status: { name: jira.status }, assignee: jira.assignee && { accountId: jira.assignee }, priority: { name: 'High' }, labels: ['desk'], fixVersions: [], attachment: [{ filename: 'layout.png' }], ...f } });
  const at = () => new Date(jira.now).toISOString().replace('Z', '+0000');
  /** What the history of a task says of a change, the newest first. */
  const changed = (fieldId, to, toString) => jira.changes.unshift({ id: String(jira.changes.length), created: at(), author: { accountId: ME }, items: [{ field: fieldId, fieldId, to, toString }] });
  const madeSince = (jql) => { const m = /created >= "-(\d+)m"/.exec(jql)?.[1]; return m ? jira.made.filter((i) => Date.parse(i.created) >= jira.now - m * 60_000) : jira.made; };
  const routes = {
    'GET /myself': () => [200, { accountId: ME, displayName: 'Mia' }],
    'GET /serverInfo': () => [200, { baseUrl: `https://${SITE}` }],
    'GET /mypermissions': () => [200, { permissions: { BROWSE_PROJECTS: { havePermission: true }, TRANSITION_ISSUES: { havePermission: true }, ASSIGN_ISSUES: { havePermission: false }, CREATE_ISSUES: { havePermission: true } } }],
    'GET /project/PRE': () => [200, { key: 'PRE' }],
    'GET /project/search': () => [200, { startAt: 0, total: 1, isLast: true, values: [{ key: 'PRE', name: 'Bookings', secret: 'x' }] }],
    'GET /issue/createmeta/PRE/issuetypes': () => [200, { startAt: 0, total: 1, issueTypes: [{ id: '10001', name: 'Task', subtask: false }] }],
    'GET /issue/PRE-70': (b, q) => [200, { ...issue('PRE-70'), ...(q.get('expand') === 'changelog' ? { changelog: { startAt: 0, total: jira.changes.length, histories: jira.changes } } : {}) }],
    'GET /issue/PRE-70/transitions': () => [200, { transitions: jira.transitions }],
    'POST /issue/PRE-70/transitions': (b) => { const { id, name } = jira.transitions.find((t) => t.id === b.transition.id).to; jira.status = name; changed('status', id, name); return [204]; },
    'PUT /issue/PRE-70/assignee': (b) => { jira.assignee = b.accountId; changed('assignee', b.accountId, 'Mia'); return [204]; },
    'GET /issue/PRE-70/comment': (b, q) => { const from = Number(q.get('startAt')); return [200, { startAt: from, total: jira.comments.length, comments: [...jira.comments].reverse().slice(from, from + Number(q.get('maxResults'))).map(({ properties, ...c }) => c) }]; },
    'POST /issue/PRE-70/comment': (b) => { const id = String(10010 + jira.comments.length); jira.comments.push({ id, author: { accountId: ME }, created: at(), ...b }); return [201, jira.comments.at(-1)]; },
    'POST /issue': (b) => { const key = `PRE-${71 + jira.made.length}`; jira.made.push({ ...issue(key, b.fields), created: at(), properties: { 'emberdoor.write': b.properties[0].value } }); return [201, { id: '2', key }]; },
    'GET /search/jql': (b, q) => [200, { isLast: true, issues: jira.lags ? [] : madeSince(q.get('jql')) }],
  };
  const find = (what) => {
    const madeKey = /^GET \/issue\/(PRE-7[1-9])$/.exec(what)?.[1];
    if (madeKey) return () => [200, jira.made.find((i) => i.key === madeKey)];
    const comment = /^GET \/issue\/PRE-70\/comment\/(\d+)$/.exec(what)?.[1];
    if (comment) return () => [200, jira.comments.find((c) => c.id === comment)];
    const mark = /^GET \/comment\/(\d+)\/properties\/emberdoor\.write$/.exec(what)?.[1];
    if (mark) return () => { const p = jira.marks && jira.comments.find((c) => c.id === mark)?.properties?.[0]; return p ? [200, p] : [404, {}]; };
    return routes[what];
  };
  const server = http.createServer(async (req, res) => {
    let text = '';
    for await (const part of req) text += part;
    const url = new URL(req.url, 'http://stand.in');
    const what = `${req.method} ${url.pathname.replace(/^.*\/rest\/api\/3/, '')}`;
    jira.seen.push({ what, url: req.url, auth: req.headers.authorization, body: text });
    const answer = () => (find(what) ?? (() => [404, {}]))(text ? JSON.parse(text) : null, url.searchParams);
    res.setHeader('Date', new Date(jira.now).toUTCString());
    const fault = jira.faults[what] ?? jira.faults['*'];
    if (fault) return fault(res, answer, req, url);
    const [status, body] = answer();
    res.writeHead(status, { 'Content-Type': 'application/json' });
    return res.end(body === undefined ? '' : JSON.stringify(body));
  });
  await new Promise((up) => server.listen(0, '127.0.0.1', up));
  const { port } = server.address();
  const fetchImpl = (url, init) => {
    assert.ok(url.startsWith(`https://${SITE}/rest/api/3/`), `an address that is not of the site: ${url}`);
    return fetch(url.replace(`https://${SITE}`, `http://127.0.0.1:${port}`), init);
  };
  const deps = { fetchImpl, readKey: async () => ({ ok: true, value: KEY }), now: () => jira.now + jira.ahead, env: {} };
  return { jira, port, deps, writes: () => jira.seen.filter((r) => !r.what.startsWith('GET')).length, run: (input, more) => runTask(input, { ...deps, ...more }), close: () => { server.closeAllConnections(); server.close(); } };
}
/** One stand-in for one test, closed whatever happens. */
export const withJira = (faults, body) => async () => { const s = await stand(faults); try { await body(s); } finally { s.close(); } };

export const reply = (status, body, headers = {}) => (res) => { res.writeHead(status, headers); res.end(typeof body === 'string' ? body : JSON.stringify(body)); };
/** No answer ever comes: whoever uses it gives `run` a short limit. All the others have the limits of the program, so a computer that is busy changes no answer. */
export const silent = () => {};
export const cut = (res) => { res.writeHead(200, { 'Content-Length': '500' }); res.write('{"accountId":"5b1'); setTimeout(() => res.destroy(), 20); };
/** The change is made and the answer is lost. */
export const applied = (then) => (res, answer) => { answer(); then(res); };
export const drop = (res) => res.destroy();
/** The connection is lost and the request arrives only when `jira.late()` is called. */
export const arrivesLater = (jira) => (res, answer) => { Object.assign(jira, { late: answer }); res.destroy(); };
