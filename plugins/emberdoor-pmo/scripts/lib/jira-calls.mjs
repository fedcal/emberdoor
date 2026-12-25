/**
 * The calls to Jira Cloud that `jira-task.mjs` needs, and what is read out of each answer.
 *
 * Every function answers `{ ok: true, ... }` or `{ ok: false, reason, detail }` and never throws for something expected.
 * Nothing is tried twice here. No text of an error of Jira, and no address that Jira sends, goes any further.
 *
 * The paths and shapes are those of Atlassian's published description of its REST API, version 3
 * (developer.atlassian.com/cloud/jira/platform/swagger-v3.v3.json, read on 2026-12-25).
 */
import { isKeyOf, isProjectKey } from './jira-input.mjs';
import { authorization } from './jira-key.mjs';

export const MARK = 'emberdoor.write';
export const MAX_COMMENTS = 500;
const MAX_ANSWER = 16 * 1024 * 1024;
const MAX_LIST = 8 * 1024 * 1024;
const MAX_TASK = 4 * 1024 * 1024;
const MAX_TEXT = 256 * 1024;
const MAX_DEPTH = 40;
const MAX_PAGES = 10;
const PAGE = '100';
const LIMITS = { callMs: 20_000, totalMs: 100_000 };

/** Only these prove that there was no connection to send on: no address, nobody listening, a certificate refused. Any other code can also belong to a connection that stood. */
const NEVER_LEFT = /^(ECONNREFUSED|ENOTFOUND|EAI_AGAIN|UND_ERR_CONNECT_TIMEOUT|CERT_[A-Z_]+|ERR_TLS_CERT_ALTNAME_INVALID|DEPTH_ZERO_SELF_SIGNED_CERT|SELF_SIGNED_CERT_IN_CHAIN|UNABLE_TO_GET_ISSUER_CERT(_LOCALLY)?|UNABLE_TO_VERIFY_LEAF_SIGNATURE)$/;

const no = (reason, detail, more = {}) => ({ ok: false, reason, detail, ...more });
const malformed = () => no('unexpected-answer', 'malformed');
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isText = (v) => typeof v === 'string' && v !== '';
export const utc = (ms) => new Date(ms).toISOString().replace(/\.\d{3}Z$/, 'Z');

/* ---------------------------------------------------------------- one call */

const REFUSALS = { 400: 'not-allowed', 401: 'not-signed-in', 403: 'no-right', 404: 'not-found-or-no-right', 409: 'changed', 413: 'not-allowed', 422: 'not-allowed', 429: 'too-many-requests' };

/** `arrived`: 'no', it cannot have; 'refused', Jira said no; 'unknown', nobody can tell. Only a write looks at it. */
function refusal(status, headers, fields) {
  const seconds = Number(headers.get('retry-after') ?? NaN);
  const wait = Number.isInteger(seconds) && seconds >= 0 ? { retryAfter: seconds } : {};
  const known = REFUSALS[status];
  if (known) return no(known, status === 401 ? 'key-refused' : `http-${status}`, { arrived: 'refused', ...wait, ...(fields.length ? { fields } : {}) });
  if (status >= 300 && status < 400) return no('unexpected-answer', 'redirect', { arrived: 'unknown' });
  return no('unexpected-answer', `http-${status}`, { arrived: 'unknown', ...wait });
}

function broken(error, signal, reading) {
  if (signal.aborted) return no('no-network', 'time-limit', { arrived: 'unknown' });
  if (reading) return no('unexpected-answer', 'cut-answer', { arrived: 'unknown' });
  const never = NEVER_LEFT.test(String(error?.cause?.code ?? ''));
  return no('no-network', 'no-answer', { arrived: never ? 'no' : 'unknown' });
}

async function textOf(res) {
  const parts = [];
  let size = 0;
  for await (const part of res.body ?? []) {
    size += part.length;
    if (size > MAX_ANSWER) return null;
    parts.push(part);
  }
  return Buffer.concat(parts).toString('utf8');
}

const parsed = (text) => { try { return JSON.parse(text); } catch { return undefined; } };
/** Which fields Jira did not accept, by their names only: its sentences may repeat what was sent. */
const refusedFields = (text) => Object.keys(Object(parsed(text)?.errors)).filter((name) => /^[a-z][A-Za-z0-9_]{0,60}$/.test(name)).slice(0, 20);

/**
 * `get` and `send` for one site and one key. `parts` are the pieces of a path, each one encoded, so an address is always made
 * here and never taken from an answer. A redirect is not followed. The time limit covers the whole answer, not only its start.
 * `apart` is the largest difference seen between the clock of Jira and this one, or Infinity while Jira has not said its time.
 */
export function createClient({ site, cloudId, email, key, fetchImpl = fetch, now = Date.now, clock = () => performance.now(), limits = LIMITS }) {
  const root = `${cloudId ? `https://api.atlassian.com/ex/jira/${cloudId}` : `https://${site}`}/rest/api/3/`;
  const headers = { Authorization: authorization(email, key), Accept: 'application/json' };
  const end = clock() + limits.totalMs;
  let apart = null;
  const compareClocks = (res) => { apart = Math.max(apart ?? 0, Math.abs(Date.parse(res.headers.get('date') ?? '') - now())); };

  async function call(method, parts, query, body) {
    const left = Math.min(limits.callMs, Math.floor(end - clock()));
    if (left <= 0) return no('no-network', 'time-limit', { arrived: 'no' });
    const url = `${root}${parts.map(encodeURIComponent).join('/')}${query ? `?${new URLSearchParams(query)}` : ''}`;
    const signal = AbortSignal.timeout(left);
    const content = body === undefined ? {} : { body: JSON.stringify(body) };
    let res = null;
    try {
      res = await fetchImpl(url, { method, headers: { ...headers, ...(content.body ? { 'Content-Type': 'application/json' } : {}) }, redirect: 'manual', signal, ...content });
      compareClocks(res);
      const text = await textOf(res);
      if (res.status < 200 || res.status > 299) return refusal(res.status, res.headers, res.status === 400 && text ? refusedFields(text) : []);
      if (text === null) return no('too-large', 'answer-too-large', { arrived: 'unknown' });
      const value = text === '' && res.status === 204 ? null : parsed(text);
      return value === undefined || (value !== null && !isObject(value)) ? { ...malformed(), arrived: 'unknown' } : { ok: true, value };
    } catch (error) {
      if (res && (res.status < 200 || res.status > 299)) return refusal(res.status, res.headers, []);
      return broken(error, signal, res !== null);
    }
  }
  return {
    site,
    cloudId,
    apart: () => (Number.isFinite(apart) ? apart : Infinity),
    get: (parts, query) => call('GET', parts, query).then((r) => (r.ok && r.value === null ? malformed() : r)),
    send: (method, parts, body) => call(method, parts, null, body),
  };
}

/* ---------------------------------------------------------------- text: from Atlassian's document format and back */

const attribute = (node, name) => (isText(node.attrs?.[name]) ? node.attrs[name] : '');
const INLINE = {
  hardBreak: () => '\n',
  mention: (n) => attribute(n, 'text') || `@${attribute(n, 'id')}`,
  emoji: (n) => attribute(n, 'text') || attribute(n, 'shortName'),
  status: (n) => attribute(n, 'text'),
  date: (n) => { const ms = Number(n.attrs?.timestamp); return Number.isFinite(ms) && Math.abs(ms) < 8.64e15 ? utc(ms).slice(0, 10) : ''; },
  inlineCard: (n) => attribute(n, 'url'), blockCard: (n) => attribute(n, 'url'), embedCard: (n) => attribute(n, 'url'),
};
/** The address of a link is shown when it is not the text itself, so that a text cannot hide where it leads. */
function words(node) {
  const text = isText(node.text) ? node.text : '';
  const href = [node.marks ?? []].flat().find((m) => m?.type === 'link')?.attrs?.href;
  return isText(href) && href !== text ? `${text} (${href})` : text;
}
const nameOf = (type) => (/^[A-Za-z]{1,40}$/.test(String(type)) ? type : 'unknown part');

/** `{ text, unread }`: plain text, and the kinds of parts that have none, such as a picture. */
export function plainText(doc) {
  const unread = new Set();
  const kids = (node) => (Array.isArray(node.content) ? node.content.filter(isObject) : []);
  const inside = (node, depth, between) => kids(node).map((k) => draw(k, depth + 1)).filter((t) => t !== '').join(between);
  const list = (node, depth, sign) => kids(node).map((k, i) => `${sign(k, i)} ${inside(k, depth + 1, '\n').replaceAll('\n', '\n  ')}`).join('\n');
  function draw(node, depth) {
    if (depth > MAX_DEPTH) { unread.add('nested too deeply'); return ''; }
    const { type } = node;
    if (type === 'text') return words(node);
    if (INLINE[type]) return INLINE[type](node);
    if (['paragraph', 'heading', 'codeBlock', 'taskItem', 'decisionItem', 'caption'].includes(type)) return kids(node).map((k) => draw(k, depth + 1)).join('');
    if (type === 'bulletList' || type === 'decisionList') return list(node, depth, () => '-');
    if (type === 'orderedList') return list(node, depth, (k, i) => `${i + 1}.`);
    if (type === 'taskList') return kids(node).map((k) => (k.type === 'taskItem' ? `[${k.attrs?.state === 'DONE' ? 'x' : ' '}] ` : '') + draw(k, depth + 1)).join('\n');
    if (type === 'tableRow') return inside(node, depth, ' | ');
    if (type === 'table') return inside(node, depth, '\n');
    if (type === 'rule') return '---';
    if (!kids(node).length) { if (!['doc', 'tableCell', 'tableHeader', 'listItem'].includes(type)) unread.add(nameOf(type)); return ''; }
    const title = ['expand', 'nestedExpand'].includes(type) ? attribute(node, 'title') : '';
    return [title, inside(node, depth, '\n\n')].filter(Boolean).join('\n\n');
  }
  // The empty paragraphs of the document itself are kept: they are lines that a person typed.
  const text = kids(doc).map((k) => [k.type, draw(k, 1)]).filter(([type, t]) => t !== '' || type === 'paragraph').map(([, t]) => t).join('\n\n');
  return { text, unread: [...unread] };
}

/** The document for a plain text: an empty line begins a paragraph, a single one is a break. `plainText` gives the same text back. */
export const documentOf = (text) => ({
  type: 'doc',
  version: 1,
  content: text.split('\n\n').map((part) => ({
    type: 'paragraph',
    content: part.split('\n').flatMap((line, i) => [...(i ? [{ type: 'hardBreak' }] : []), ...(line ? [{ type: 'text', text: line }] : [])]),
  })),
});

/* ---------------------------------------------------------------- what is read */

export async function readAccount(client) {
  if (client.cloudId) {
    const server = await client.get(['serverInfo']);
    if (!server.ok) return server;
    if (server.value.baseUrl !== `https://${client.site}`) return no('not-allowed', 'other-site');
  }
  const me = await client.get(['myself']);
  if (!me.ok) return me;
  if (!isText(me.value.accountId)) return malformed();
  return { ok: true, account: { provider: 'jira', accountId: me.value.accountId }, name: isText(me.value.displayName) ? me.value.displayName : '' };
}

/** All pages of a list that is counted, or the failure. */
async function readPages(client, parts, name, query = {}) {
  const all = [];
  for (let page = 0; page < MAX_PAGES * 10; page += 1) {
    const r = await client.get(parts, { ...query, startAt: String(all.length), maxResults: PAGE });
    if (!r.ok) return r;
    const items = r.value[name];
    if (!Array.isArray(items) || !items.every(isObject) || !Number.isInteger(r.value.total)) return malformed();
    all.push(...items);
    if (all.length >= r.value.total) return { ok: true, items: all };
    if (!items.length) return malformed();
  }
  return no('too-large', 'too-many-pages');
}

export async function readPlaces(client) {
  const r = await readPages(client, ['project', 'search'], 'values', { orderBy: 'key', status: 'live' });
  if (!r.ok) return r;
  if (!r.items.every((p) => isProjectKey(p.key))) return malformed();
  return { ok: true, value: r.items.map((p) => ({ id: `${client.site}/${p.key}`, name: isText(p.name) ? p.name : p.key })) };
}

export async function readTypes(client, project) {
  const r = await readPages(client, ['issue', 'createmeta', project, 'issuetypes'], 'issueTypes');
  if (!r.ok) return r;
  if (!r.items.every((t) => isText(t.id) && isText(t.name))) return malformed();
  // A sub-task needs a task above it, which `create` does not take.
  return { ok: true, value: r.items.filter((t) => t.subtask !== true).map(({ id, name }) => ({ id, name })) };
}

const RIGHTS = { state: 'TRANSITION_ISSUES', assignee: 'ASSIGN_ISSUES', create: 'CREATE_ISSUES', comment: 'ADD_COMMENTS' };
const NOT_HERE = ['fields', 'close', 'branch', 'commit', 'pull-request', 'review-request', 'merge', 'delete-branch', 'start-deployment', 'answer-deployment', 'move-main'];

export async function readRights(client, project) {
  const r = await client.get(['mypermissions'], { projectKey: project, permissions: ['BROWSE_PROJECTS', ...Object.values(RIGHTS)].join(',') });
  if (!r.ok) return r;
  if (!isObject(r.value.permissions)) return malformed();
  const may = (name) => { const have = r.value.permissions[name]?.havePermission; return typeof have === 'boolean' ? have : 'not-known'; };
  if (may('BROWSE_PROJECTS') === false) return no('not-found-or-no-right', 'cannot-browse');
  return { ok: true, can: { ...Object.fromEntries(Object.entries(RIGHTS).map(([kind, name]) => [kind, may(name)])), ...Object.fromEntries(NOT_HERE.map((kind) => [kind, false])) } };
}

/** `needs` are the names of fields that Jira wants filled in for that step and that have no value of their own. */
export async function readTransitions(client, key) {
  const r = await client.get(['issue', key, 'transitions'], { expand: 'transitions.fields' });
  if (!r.ok) return r;
  const all = r.value.transitions;
  if (!Array.isArray(all) || !all.every((t) => isText(t?.id) && isText(t.name) && isText(t.to?.name))) return malformed();
  const needs = (t) => Object.entries(Object(t.fields)).filter(([, f]) => f?.required === true && f.hasDefaultValue !== true).map(([id, f]) => (isText(f.name) ? f.name : id));
  return { ok: true, offered: all.filter((t) => t.isAvailable !== false).map((t) => ({ id: t.id, name: t.name, to: t.to.name, needs: needs(t) })) };
}

/* ---------------------------------------------------------------- one task */

const FIELDS = 'summary,description,status,assignee,priority,labels,fixVersions,attachment';
const bounded = (text) => (Buffer.byteLength(text) <= MAX_TEXT ? text : null);

function textField(fields) {
  if (!('description' in fields)) return { read: null, unread: ['text'] };
  if (fields.description === null) return { read: '', unread: [] };
  const { text, unread } = plainText(fields.description);
  const read = bounded(text);
  return { read, unread: read === null ? ['text: too large'] : unread.map((part) => `text: ${part}`) };
}

/** The record of interface 1.1, without comments, or null when the answer does not have the shape of a task of `project`. */
function taskOf(site, project, issue, now) {
  const [key, f] = [issue?.key, issue?.fields];
  if (!isKeyOf(project, key) || !isObject(f) || !isText(f.summary) || !isText(f.status?.name)) return null;
  if (f.assignee && !isText(f.assignee.accountId)) return null;
  if (f.description !== undefined && f.description !== null && !isObject(f.description)) return null;
  const place = `${site}/${project}`;
  const { read: text, unread } = textField(f);
  const names = (list) => (Array.isArray(list) ? list.map((v) => (isObject(v) ? v.name : v)).filter(isText) : []);
  const files = [f.attachment ?? []].flat().map((a) => `attachment: ${isText(a?.filename) ? a.filename : 'no name'}`);
  return {
    id: `jira:${place}#${key}`,
    key,
    source: { provider: 'jira', place, sourceId: key, projectItem: null, url: `https://${site}/browse/${key}` },
    fields: {
      title: { read: f.summary }, text: { read: text }, state: { read: f.status.name },
      assignees: { read: 'assignee' in f ? (f.assignee ? [f.assignee.accountId] : []) : null },
      ...(isText(f.priority?.name) ? { priority: { read: f.priority.name } } : {}),
      ...(names(f.fixVersions).length ? { milestone: { read: names(f.fixVersions).join(', ') } } : {}),
      ...(names(f.labels).length ? { labels: { read: names(f.labels) } } : {}),
    },
    comments: [],
    unread: [...('assignee' in f ? [] : ['assignees']), ...unread, ...files],
    readAt: utc(now),
  };
}

/** One task directly, never through the search. Jira finds a moved one under its old key: that is another place, and is said. */
export async function readIssue(client, key, extra = {}) {
  const r = await client.get(['issue', key], { fields: FIELDS, ...extra });
  if (!r.ok) return r;
  if (!isText(r.value.key) || !isObject(r.value.fields)) return malformed();
  return r.value.key === key ? { ok: true, issue: r.value } : no('not-found-or-no-right', 'moved');
}

/**
 * The newest comments, oldest first. `more`: there are others before them. `steady`: none came or went while the pages were read.
 * `ordered`: they came newest first, as Jira documents. Otherwise the ones that were left out may be the new ones.
 */
export async function readComments(client, key) {
  const found = new Map();
  const totals = new Set();
  let [ordered, before] = [true, Infinity];
  for (let at = 0; at < MAX_COMMENTS;) {
    const r = await client.get(['issue', key, 'comment'], { orderBy: '-created', startAt: String(at), maxResults: PAGE });
    if (!r.ok) return r;
    const { comments, total } = r.value;
    if (!Array.isArray(comments) || !Number.isInteger(total) || !comments.every((c) => isText(c?.id) && isObject(c.body) && Number.isFinite(Date.parse(c.created)))) return malformed();
    if (!comments.length && at < total) return malformed();
    totals.add(total);
    for (const c of comments) {
      ordered &&= Date.parse(c.created) <= before;
      before = Date.parse(c.created);
      found.set(c.id, c);
    }
    at += comments.length;
    if (at >= total) return { ok: true, comments: [...found.values()].reverse(), more: false, steady: totals.size === 1, ordered };
  }
  return { ok: true, comments: [...found.values()].slice(0, MAX_COMMENTS).reverse(), more: true, steady: totals.size === 1, ordered };
}

export const commentText = (comment) => plainText(comment.body).text;

function commentOf(comment) {
  const { text, unread } = plainText(comment.body);
  const kept = bounded(text);
  return {
    comment: { id: comment.id, author: isText(comment.author?.accountId) ? comment.author.accountId : '', at: utc(Date.parse(comment.created)), text: kept ?? '' },
    unread: kept === null ? [`comment ${comment.id}: too large`] : unread.map((part) => `comment ${comment.id}: ${part}`),
  };
}

const sizeOf = (value) => Buffer.byteLength(JSON.stringify(value));
const ROOM_FOR_A_NOTE = 1024;
/** The last ones of a list, oldest first, that fit in `room` bytes together. */
function newestWithin(items, room) {
  const sizes = items.map((x) => sizeOf(x.comment) + sizeOf(x.unread) + 1);
  let [from, left] = [items.length, room];
  while (from > 0 && sizes[from - 1] <= left) { from -= 1; left -= sizes[from]; }
  return items.slice(from);
}

/** `{ ok, value }`, at most MAX_TASK bytes; with `partial` when the comments could not be read or do not all fit. */
export async function readTask(client, key, now) {
  const r = await readIssue(client, key);
  if (!r.ok) return r;
  const task = taskOf(client.site, key.slice(0, key.lastIndexOf('-')), r.issue, now);
  if (!task) return malformed();
  const room = MAX_TASK - sizeOf(task) - ROOM_FOR_A_NOTE;
  if (room < 0) return no('too-large', 'task-too-large');
  const c = await readComments(client, key);
  if (!c.ok) return { ok: true, value: { ...task, unread: [...task.unread, 'comments'] }, partial: c };
  const kept = newestWithin(c.comments.map(commentOf), room);
  const cut = kept.length < c.comments.length;
  const unread = [...task.unread, ...kept.flatMap((x) => x.unread), ...(cut || c.more ? [`comments before the last ${kept.length}`] : [])];
  return { ok: true, value: { ...task, comments: kept.map((x) => x.comment), unread }, partial: cut ? no('too-large', 'comments-too-large') : null };
}

/* ---------------------------------------------------------------- many tasks */

const query = (project, { open, days, mine }) => [`project = "${project}"`, open ? 'statusCategory != Done' : '', days ? `updated >= "-${days}d"` : '', mine ? 'assignee = currentUser()' : '']
  .filter(Boolean).join(' AND ').concat(' ORDER BY created ASC, key ASC');

async function readPage(client, project, filter, next, now) {
  const r = await client.get(['search', 'jql'], { jql: query(project, filter), fields: FIELDS, maxResults: PAGE, ...(next ? { nextPageToken: next } : {}) });
  if (!r.ok) return r;
  const { issues, nextPageToken = null, isLast, warnings } = r.value;
  if (!Array.isArray(issues) || (nextPageToken !== null && !isText(nextPageToken)) || (!nextPageToken && isLast !== true)) return malformed();
  if (nextPageToken !== null && nextPageToken === next) return malformed();
  const tasks = issues.map((i) => taskOf(client.site, project, i, now));
  return tasks.includes(null) ? malformed() : { ok: true, tasks: tasks.map((t) => ({ ...t, unread: [...t.unread, 'comments'] })), next: nextPageToken, warned: [warnings ?? []].flat().length > 0 };
}

/**
 * Up to `pages` pages from `next` on. A page that fails after others were read gives those, the reason, and the `next` to go on
 * from. The project is asked for first: a search in one that the account does not see could answer with nothing.
 */
export async function readList(client, project, { filter = {}, next = null, pages = MAX_PAGES }, now) {
  const seen = await client.get(['project', project]);
  if (!seen.ok) return seen;
  if (seen.value.key !== project) return no('not-found-or-no-right', 'moved');
  const found = new Map();
  let [at, size, warned] = [next, 0, false];
  for (let page = 0; page < pages; page += 1) {
    const r = await readPage(client, project, filter, at, now);
    const value = [...found.values()];
    if (!r.ok) return page ? { ok: true, value, next: at, partial: r } : r;
    size += sizeOf(r.tasks);
    if (page && size > MAX_LIST) return { ok: true, value, next: at, partial: no('too-large', 'more-to-read') };
    r.tasks.forEach((t) => found.set(t.id, t));
    warned ||= r.warned;
    at = r.next;
    if (!at) return { ok: true, value: [...found.values()], next: null, partial: warned ? no('too-large', 'jira-left-some-out') : null };
  }
  return { ok: true, value: [...found.values()], next: at, partial: no('too-large', 'more-to-read') };
}
