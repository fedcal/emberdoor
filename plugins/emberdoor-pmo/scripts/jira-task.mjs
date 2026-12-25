#!/usr/bin/env node
/**
 * Reads and writes the tasks of one Jira Cloud site, given only the NAME of a key: it finds the value itself, so that the
 * program that starts it never holds it. One JSON object on standard input, one on standard output, no arguments, no file.
 *
 *   { "do", "site": "example.atlassian.net", "email", "key": "store:<name>" | "env:<NAME>", "cloudId"?, ... }
 *
 * `site` comes from the project's committed file. Only https://<name>.atlassian.net is called or, with `cloudId`, which a key
 * with scopes needs, https://api.atlassian.com/ex/jira/<cloudId>, after it has said that it is that site. How a key is put in
 * the store is in lib/jira-key.mjs. **On Windows only `env:` is accepted**: how to read its store is not decided.
 *
 *   do           also needs                                   value
 *   places                                                    [{ id: "<site>/<KEY>", name }]
 *   abilities    place                                        { account, accountName, can: { <kind>: true | false | "not-known" } }
 *   types        place                                        [{ id, name }], the kinds of task that can be created
 *   list         place, filter?: { open, days, mine },        [task], without comments, which `unread` says
 *                next?, pages? (1 to 10, 100 tasks each)
 *   read         id: "jira:<site>/<KEY>#<KEY>-<n>"            task, the record of interface 1.1
 *   transitions  id                                           { now, offered: [{ id, name, to, needs }] }, as Jira gives them
 *   write, look  change, accountId, writeId, sentAt           see below
 *
 * Reading answers { state: "ok", value, at }, { state: "partial", value, at, reason, detail } or { state: "not-read", reason,
 * detail }. `list` also answers `next`: where to go on, or null at the end.
 *
 * `change` is { kind, place, target, with, because? }. `target` is the id of the task, null for create. `with`, by kind:
 *   state { transition, from, to }    a transition that `transitions` gave, the state it was seen in, the one it leads to
 *   assignee { from, to }             accountIds, or null for nobody
 *   comment { text }                  plain text
 *   create { type, title, text }      `type` is an id that `types` gave
 * `accountId` is the account that the person was shown. `writeId` is new for each change and the same for every repetition of it,
 * 16 characters or more. `sentAt` is null, "this was never sent", or the time of the first attempt.
 *
 * Writing answers { state: "answered", account, accountName, at, call: { what, before, after, readBack?, outcome, reason? },
 * detail?, made? }. `made` is the key of the new task or the id of the comment. `outcome` is:
 *   done       sent once, and what was read back is what was sent. Also: it had already happened, with this `writeId`
 *   refused    Jira said no, or something was not as it was shown: nothing has changed
 *   not-sent   it did not happen, and may be sent
 *   unknown    nobody can tell. Nothing may be sent before `look` has found out
 *
 * **Nothing is ever sent twice by itself.** Jira has no key against repetitions, so every write reads first; a comment and a new
 * task carry `writeId` as a property (`emberdoor.write`) that is looked for. With a `sentAt`, "it did not happen" is believed two
 * minutes after it, when that request cannot arrive any more. A new task is looked for with Jira's search, which may lag:
 * finding none proves nothing, so that answer stays `unknown` (detail `search-may-lag`), and it is never sent a second time.
 * This rests on the caller: keep the time of the first attempt before starting a write, also in case this program is stopped
 * halfway. A new task sent again with `sentAt: null` while the search lags would be made twice.
 *
 * One run takes up to 60 seconds for the key, while the system may ask the person to unlock the store, and 100 for the calls.
 *
 * `reason` is one of interface 2.1, or `already-so`, `changed` and `not-allowed` of 2.2. `detail` says more, from a closed list, and
 * `note` puts some of them in a sentence. `retryAfter` is the seconds that Jira asks to wait: this program never waits by itself.
 * No sentence of Jira's errors is passed on, only the names of the `fields` it refused.
 *
 * Exit: 0 read or done, 3 in part or unknown, 2 neither. Never 1: Node uses it for its own failures.
 */
import process from 'node:process';
import { startedDirectly } from '../lib/entry.mjs';
import { KEY_NAME, readKey as readKeyByName, withoutKey } from './lib/jira-key.mjs';
import {
  MARK, commentText, createClient, documentOf, plainText, readAccount, readComments, readIssue, readList, readPlaces, readRights,
  readTask, readTransitions, readTypes, utc,
} from './lib/jira-calls.mjs';

const SETTLED_MS = 120_000;
const CLOCKS_MS = 300_000;
const MAX_INPUT = 1024 * 1024;
const MAX_CANDIDATES = 20;

const NOTES = {
  'bad-input': 'The input is not one that this program accepts, so nothing was read or sent.',
  'tls-off': 'NODE_TLS_REJECT_UNAUTHORIZED is 0, so the site could not be told from another one. The key was not read.',
  'store-not-supported': 'The key store of this system cannot be read yet. On Windows only env:<NAME> is accepted.',
  'store-tool-missing': 'The program that reads the key store of this system is not installed.',
  'key-not-found': 'There is no key under that name, or the store is locked.',
  'key-refused': 'Jira does not accept this key with this email.',
  'other-site': 'The cloudId belongs to another site.',
  'other-account': 'The key belongs to another account than the one that was shown.',
  'search-may-lag': 'The search does not show it, which proves nothing: Jira may show a new task only later.',
  'too-early': 'It is not there, but the first request may still arrive.',
};

/* ---------------------------------------------------------------- the input */

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const only = (value, names) => isObject(value) && Object.keys(value).every((k) => names.includes(k));
const matches = (pattern) => (v) => typeof v === 'string' && pattern.test(v);
const PROJECT = '[A-Z][A-Z0-9_]{1,49}';
const ACCOUNT = matches(/^[A-Za-z0-9][A-Za-z0-9:._-]{3,127}$/);
const isAccountOrNobody = (v) => v === null || ACCOUNT(v);
const isId = matches(/^[0-9]{1,20}$/);
const isName = (v) => typeof v === 'string' && v.length > 0 && v.length <= 255;
/** Text that comes back as it was sent: no control characters, no spaces around it. */
const isPlain = (max) => (v) => typeof v === 'string' && v.length <= max && v === v.trim() && !/[\u0000-\u0009\u000b-\u001f\u007f]/.test(v);
const isTime = (v) => matches(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/)(v) && Number.isFinite(Date.parse(v));

const projectOf = (place, site) => new RegExp(`^${site.replaceAll('.', '\\.')}/(${PROJECT})$`).exec(String(place))?.[1] ?? null;
function taskKeyOf(id, site) {
  const found = new RegExp(`^jira:([^#]+)#((${PROJECT})-[1-9][0-9]{0,11})$`).exec(String(id));
  return found && projectOf(found[1], site) === found[3] ? found[2] : null;
}

const WITH = {
  state: { transition: isId, from: isName, to: isName },
  assignee: { from: isAccountOrNobody, to: isAccountOrNobody },
  comment: { text: (v) => isPlain(30_000)(v) && v !== '' },
  create: { type: isId, title: (v) => isPlain(255)(v) && v !== '' && !v.includes('\n'), text: isPlain(30_000) },
};
function isChange(change, { site }) {
  if (!only(change, ['kind', 'place', 'target', 'with', 'because']) || !Object.hasOwn(WITH, String(change.kind))) return false;
  const rules = WITH[change.kind];
  const project = projectOf(change.place, site);
  const target = change.kind === 'create' ? change.target === null : taskKeyOf(change.target, site)?.startsWith(`${project}-`);
  return Boolean(project && target && only(change.with, Object.keys(rules)) && Object.entries(rules).every(([name, ok]) => ok(change.with[name])));
}

const COMMON = {
  site: matches(/^[a-z0-9][a-z0-9-]{0,62}\.atlassian\.net$/),
  email: matches(/^[^\s:@\u0000-\u001f]{1,64}@[^\s:@\u0000-\u001f]{1,190}$/),
  key: matches(KEY_NAME),
  cloudId: (v) => v === undefined || matches(/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/)(v),
};
const PLACE = { place: (v, { site }) => projectOf(v, site) !== null };
const TASK = { id: (v, { site }) => taskKeyOf(v, site) !== null };
const isFilter = (v) => v === undefined || (only(v, ['open', 'days', 'mine']) && [v.open, v.mine].every((x) => [undefined, true, false].includes(x)) && (v.days === undefined || (Number.isInteger(v.days) && v.days > 0 && v.days <= 3650)));
const LIST = { ...PLACE, filter: isFilter, next: (v) => v === undefined || v === null || (isName(v) || (typeof v === 'string' && v.length <= 8192 && v !== '')), pages: (v) => v === undefined || (Number.isInteger(v) && v >= 1 && v <= 10) };
const WRITING = { change: isChange, accountId: ACCOUNT, writeId: matches(/^[A-Za-z0-9][A-Za-z0-9_-]{15,99}$/), sentAt: (v) => v === null || isTime(v) };
const NEEDS = { places: {}, abilities: PLACE, types: PLACE, list: LIST, read: TASK, transitions: TASK, write: WRITING, look: WRITING };

/** The name of the first field that is not right, or null. The value is never repeated: somebody may have typed the key there. */
function wrongField(input) {
  if (!isObject(input)) return 'the input';
  if (!Object.hasOwn(NEEDS, String(input.do))) return 'do';
  const rules = { ...COMMON, ...NEEDS[input.do] };
  if (!only(input, ['do', ...Object.keys(rules)])) return 'an unknown field';
  return Object.keys(rules).find((name) => !rules[name](input[name], input)) ?? null;
}

/* ---------------------------------------------------------------- reading */

const why = ({ reason, detail, retryAfter, fields }) => ({ reason, detail, ...(NOTES[detail] ? { note: NOTES[detail] } : {}), ...(retryAfter === undefined ? {} : { retryAfter }), ...(fields ? { fields } : {}) });
const notRead = (failure) => ({ state: 'not-read', ...why(failure) });

const READERS = {
  places: (c) => readPlaces(c),
  types: (c, input) => readTypes(c, projectOf(input.place, input.site)),
  abilities: async (c, input, now, who) => {
    const r = await readRights(c, projectOf(input.place, input.site));
    return r.ok ? { ok: true, value: { account: who.account, accountName: who.name, can: r.can } } : r;
  },
  list: (c, input, now) => readList(c, projectOf(input.place, input.site), input, now),
  read: (c, input, now) => readTask(c, taskKeyOf(input.id, input.site), now),
  transitions: async (c, input) => {
    const key = taskKeyOf(input.id, input.site);
    const [task, r] = [await readState(c, key), await readTransitions(c, key)];
    if (!task.ok) return task;
    return r.ok ? { ok: true, value: { now: task.value, offered: r.offered } } : r;
  },
};

/** The account comes first: with a refused key Jira answers many readings with 200 and nothing. */
async function read(client, input, now) {
  const who = await readAccount(client);
  if (!who.ok) return notRead(who);
  const r = await READERS[input.do](client, input, now, who);
  if (!r.ok) return notRead(r);
  return { state: r.partial ? 'partial' : 'ok', value: r.value, at: utc(now), ...(r.partial ? why(r.partial) : {}), ...('next' in r ? { next: r.next } : {}) };
}

/* ---------------------------------------------------------------- writing: one handler for each kind */

const MALFORMED = { ok: false, reason: 'unexpected-answer', detail: 'malformed' };
const refuse = (reason, detail, fields) => ({ ok: false, reason, detail, ...(fields ? { fields } : {}) });

async function readState(client, key) {
  const r = await readIssue(client, key);
  if (!r.ok) return r;
  const value = r.issue.fields.status?.name;
  return isName(value) ? { ok: true, value } : MALFORMED;
}
async function readAssignee(client, key) {
  const r = await readIssue(client, key);
  if (!r.ok) return r;
  const { assignee } = r.issue.fields;
  if (assignee === null) return { ok: true, value: null };
  return isName(assignee?.accountId) ? { ok: true, value: assignee.accountId } : MALFORMED;
}
/** A value that is set: it is there, it is still as before, or somebody made it something else. */
const settable = (readValue) => async (client, { key, withWhat: { from, to } }) => {
  const r = await readValue(client, key);
  if (!r.ok) return r;
  return { ok: true, before: r.value, found: r.value === to ? 'there' : r.value === from ? 'as-before' : 'other', ...(r.value === to ? { readBack: to } : {}) };
};

/** Looks for the comment with this `writeId`. Jira does not promise the properties in the list, so they are asked for one by one. */
async function findComment(client, { key, withWhat: { text }, writeId, sentAt, accountId }) {
  const r = await readComments(client, key);
  if (!r.ok) return r;
  const since = sentAt ? Date.parse(sentAt) - CLOCKS_MS : Infinity;
  const mine = r.comments.filter((c) => c.author?.accountId === accountId && (commentText(c) === text || Date.parse(c.created) >= since)).reverse();
  if (mine.length > MAX_CANDIDATES) return refuse('too-large', 'too-many-comments');
  for (const c of mine) {
    const mark = await client.get(['comment', c.id, 'properties', MARK]);
    if (!mark.ok && mark.detail !== 'http-404') return mark;
    if (mark.ok && mark.value.value?.id === writeId) return { ok: true, before: null, found: 'there', readBack: commentText(c), made: c.id };
  }
  return { ok: true, before: null, found: 'as-before' };
}
async function findCreated(client, { project, writeId, sentAt, now }) {
  const minutes = sentAt ? Math.max(0, Math.ceil((now - Date.parse(sentAt)) / 60_000)) : 0;
  const jql = `project = "${project}" AND creator = currentUser() AND created >= "-${minutes + CLOCKS_MS / 60_000}m" ORDER BY created DESC`;
  const r = await client.get(['search', 'jql'], { jql, fields: 'summary', properties: MARK, maxResults: '100' });
  if (!r.ok) return r;
  if (!Array.isArray(r.value.issues)) return MALFORMED;
  const made = r.value.issues.find((i) => i?.properties?.[MARK]?.id === writeId);
  return made && isName(made.key) ? { ok: true, before: null, found: 'there', readBack: made.fields?.summary, made: made.key } : { ok: true, before: null, found: 'cannot-tell' };
}

/** Only a transition that Jira offers now, that leads where the person was told, and that asks for nothing more. */
async function transitionIsOffered(client, { key, withWhat: { transition, to } }) {
  const r = await readTransitions(client, key);
  if (!r.ok) return r;
  const chosen = r.offered.find((t) => t.id === transition);
  if (!chosen) return refuse('not-allowed', 'not-offered');
  if (chosen.to !== to) return refuse('changed', 'leads-elsewhere');
  return chosen.needs.length ? refuse('not-allowed', 'needs-fields', chosen.needs) : { ok: true };
}

const mark = (writeId) => [{ key: MARK, value: { id: writeId } }];
const KINDS = {
  state: {
    after: (w) => w.to,
    find: settable(readState),
    ready: transitionIsOffered,
    send: (c, { key, withWhat }) => c.send('POST', ['issue', key, 'transitions'], { transition: { id: withWhat.transition } }),
    readBack: (c, { key }) => readState(c, key),
  },
  assignee: {
    after: (w) => w.to,
    find: settable(readAssignee),
    send: (c, { key, withWhat }) => c.send('PUT', ['issue', key, 'assignee'], { accountId: withWhat.to }),
    readBack: (c, { key }) => readAssignee(c, key),
  },
  comment: {
    after: (w) => w.text,
    find: findComment,
    send: (c, { key, withWhat, writeId }) => c.send('POST', ['issue', key, 'comment'], { body: documentOf(withWhat.text), properties: mark(writeId) }),
    made: (value) => (isId(value?.id) ? value.id : null),
    readBack: async (c, { key }, made) => {
      const r = await c.get(['issue', key, 'comment', made]);
      return !r.ok ? r : isObject(r.value.body) ? { ok: true, value: commentText(r.value) } : MALFORMED;
    },
  },
  create: {
    after: (w) => w.title,
    find: findCreated,
    send: (c, { project, withWhat, writeId }) => c.send('POST', ['issue'], {
      fields: { project: { key: project }, issuetype: { id: withWhat.type }, summary: withWhat.title, ...(withWhat.text ? { description: documentOf(withWhat.text) } : {}) },
      properties: mark(writeId),
    }),
    made: (value) => (matches(new RegExp(`^${PROJECT}-[1-9][0-9]{0,11}$`))(value?.key) ? value.key : null),
    readBack: async (c, { withWhat }, made) => {
      const r = await readIssue(c, made);
      if (!r.ok) return r;
      const { summary, description } = r.issue.fields;
      const sameText = (description ? plainText(description).text : '') === withWhat.text;
      return isName(summary) ? { ok: true, value: summary, differs: !sameText } : MALFORMED;
    },
  },
};

/** Sends once and reads back. Whatever is not certain is `unknown`, and only a refusal of Jira is `refused`. */
async function sendOnce(client, job, before) {
  const kind = KINDS[job.kind];
  const sent = await kind.send(client, job);
  if (!sent.ok) return { before, outcome: { no: 'not-sent', refused: 'refused' }[sent.arrived] ?? 'unknown', failure: sent };
  const made = kind.made ? kind.made(sent.value) : undefined;
  if (made === null) return { before, outcome: 'unknown', failure: MALFORMED };
  const back = await kind.readBack(client, job, made);
  if (!back.ok) return { before, outcome: 'unknown', failure: back, made };
  if (back.value !== job.after || back.differs) return { before, readBack: back.value, outcome: 'unknown', failure: refuse('changed', 'read-back-differs'), made };
  return { before, readBack: back.value, outcome: 'done', made };
}

/** What an earlier attempt did, from what is there now. */
function verdict(job, now) {
  const { before, readBack, made } = now;
  const unknown = (reason, detail) => ({ before, outcome: 'unknown', failure: refuse(reason, detail) });
  if (now.found === 'there') return readBack === job.after ? { before, readBack, made, outcome: 'done' } : { before, readBack, made, outcome: 'unknown', failure: refuse('changed', 'read-back-differs') };
  if (now.found === 'other') return unknown('changed', 'changed-by-another');
  if (now.found === 'cannot-tell') return unknown('unexpected-answer', 'search-may-lag');
  if (!job.sentAt || job.now - Date.parse(job.sentAt) < SETTLED_MS) return unknown('no-network', 'too-early');
  return { before, outcome: 'not-sent', failure: refuse('no-network', 'did-not-happen') };
}

async function change(client, job, look) {
  const kind = KINDS[job.kind];
  const now = await kind.find(client, job);
  // A reading that failed says nothing about an attempt that was made earlier.
  if (!now.ok) return { before: null, outcome: look || job.sentAt ? 'unknown' : 'not-sent', failure: now };
  if (look || job.sentAt) {
    const earlier = verdict(job, now);
    if (look || earlier.outcome !== 'not-sent') return earlier;
  } else if (now.found === 'there') {
    return now.made ? verdict(job, now) : { before: now.before, readBack: now.readBack, outcome: 'refused', failure: refuse('already-so', 'already-so') };
  } else if (now.found === 'other') return { before: now.before, outcome: 'refused', failure: refuse('changed', 'changed-by-another') };
  const ready = kind.ready ? await kind.ready(client, job) : { ok: true };
  if (!ready.ok) return { before: now.before, outcome: ['not-allowed', 'changed'].includes(ready.reason) ? 'refused' : 'not-sent', failure: ready };
  return sendOnce(client, job, now.before);
}

function jobOf(input, now) {
  const { kind, place, target, with: withWhat } = input.change;
  const { site, writeId, sentAt, accountId } = input;
  return { kind, withWhat, after: KINDS[kind].after(withWhat), project: projectOf(place, site), key: target && taskKeyOf(target, site), writeId, sentAt, accountId, now };
}

const answered = (job, who, now, r) => ({
  state: 'answered',
  account: who?.account ?? null,
  accountName: who?.name ?? '',
  at: utc(now),
  call: { what: job.kind, before: r.before, after: job.after, ...('readBack' in r ? { readBack: r.readBack } : {}), outcome: r.outcome, ...(r.failure ? { reason: r.failure.reason } : {}) },
  ...(r.failure ? (({ reason, ...more }) => more)(why(r.failure)) : {}),
  ...(r.made ? { made: r.made } : {}),
});

/** Before anything was sent in this run: an earlier attempt, if there was one, stays unknown. */
const stopped = (input, now, failure, who = null) => answered(jobOf(input, now), who, now, { before: null, outcome: input.do === 'look' || input.sentAt ? 'unknown' : 'not-sent', failure });

async function writeOrLook(client, input, now) {
  const who = await readAccount(client);
  if (!who.ok) return stopped(input, now, who);
  const job = jobOf(input, now);
  if (who.account.accountId !== job.accountId) {
    const failure = refuse('changed', 'other-account');
    return input.do === 'look' || job.sentAt ? stopped(input, now, failure, who) : answered(job, who, now, { before: null, outcome: 'refused', failure });
  }
  return answered(job, who, now, await change(client, job, input.do === 'look'));
}

/* ---------------------------------------------------------------- one run */

/** Everything outside is handed in, so that a test needs no switch in the program. Never throws. */
export async function runTask(input, { fetchImpl = fetch, readKey = readKeyByName, now = Date.now, limits, env = process.env } = {}) {
  const field = wrongField(input);
  if (field) return { ...notRead(refuse('not-allowed', 'bad-input')), field };
  const writing = input.do === 'write' || input.do === 'look';
  const stop = (failure) => (writing ? stopped(input, now(), failure) : notRead(failure));
  if (env.NODE_TLS_REJECT_UNAUTHORIZED === '0') return stop(refuse('not-allowed', 'tls-off'));
  const key = await readKey(input.key);
  if (!key.ok) return stop(key);
  try {
    const client = createClient({ site: input.site, cloudId: input.cloudId, email: input.email, key: key.value, fetchImpl, ...(limits ? { limits } : {}) });
    return withoutKey(await (writing ? writeOrLook : read)(client, input, now()), input.email, key.value);
  } catch {
    // Not expected, so for a write nobody knows how far it got.
    const failure = refuse('unexpected-answer', 'program-error');
    return writing ? answered(jobOf(input, now()), null, now(), { before: null, outcome: 'unknown', failure }) : notRead(failure);
  }
}

async function inputFrom(stream) {
  const parts = [];
  let size = 0;
  for await (const part of stream) {
    size += part.length;
    if (size > MAX_INPUT) return null;
    parts.push(part);
  }
  try { return JSON.parse(Buffer.concat(parts).toString('utf8')); } catch { return null; }
}

const CODES = { ok: 0, done: 0, partial: 3, unknown: 3 };

if (startedDirectly(import.meta.url)) {
  const result = process.argv.length > 2 ? { ...notRead(refuse('not-allowed', 'bad-input')), field: 'an argument' } : await runTask(await inputFrom(process.stdin));
  process.stdout.write(`${JSON.stringify(result)}\n`);
  process.exitCode = CODES[result.call?.outcome ?? result.state] ?? 2;
}
