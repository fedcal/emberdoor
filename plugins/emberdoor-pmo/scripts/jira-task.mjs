#!/usr/bin/env node
/**
 * Reads and writes the tasks of one Jira Cloud site, given only the NAME of a key: it finds the value itself, so that the
 * program that starts it never holds it. One JSON object on standard input, one on standard output, no arguments, no file.
 *
 *   { "do", "site": "example.atlassian.net", "email", "key": "store:<name>" | "env:<NAME>", "cloudId"?, ... }
 *
 * `site` comes from the project's committed file. **The name of the key and the email come from the person, never from a file of the
 * project:** whoever chooses the name chooses which secret is sent to the site as a password. Only https://<name>.atlassian.net is
 * called or, with `cloudId`, which a key with scopes needs, https://api.atlassian.com/ex/jira/<cloudId>, after it has said that it
 * is that site. How a key is put in the store is in lib/jira-key.mjs. **On Windows only `env:` is accepted**: how to read its store
 * is not decided.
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
 * detail }. `list` also answers `next`: where to go on, or null at the end. `abilities` that Jira answers to an account which does not
 * see the project is `not-read` with `account` and `accountName`: the key is right, and the project is what is missing.
 *
 * `change` is { kind, place, target, with, because? }. `target` is the id of the task, null for create. `with`, by kind:
 *   state { transition, from, to }    a transition that `transitions` gave, the state it was seen in, the one it leads to
 *   assignee { from, to }             accountIds, or null for nobody
 *   comment { text }                  plain text
 *   create { type, title, text }      `type` is an id that `types` gave
 * `accountId` is the account that the person was shown. `writeId` is new for each change and the same for every repetition of it,
 * 16 characters or more, and never used by another computer. `sentAt` is about the attempts BEFORE this one: null, "there was none",
 * or { first, last }, when the first and the last of them began. Not the time of this one: with that, nothing is ever sent.
 *
 * Writing answers { state: "answered", account, accountName, at, call: { what, before, after, readBack?, outcome, reason? },
 * detail?, made? }. `made` is the key of the new task or the id of the comment. `outcome` is:
 *   done       what was read back is what was asked. Detail `by-anybody`: after an earlier attempt, and another person may have done it
 *   refused    Jira said no, or something was not as it was shown: this program has changed nothing
 *   not-sent   proven: nothing left the computer, or nothing arrived. It may be sent
 *   unknown    everything else. It is not sent again: `look` only reads, and a repeated write looks before it sends
 * No answer at all, because this program was stopped or its output was cut, is `unknown` too.
 *
 * **Nothing is ever sent twice by itself.** Jira has no key against repetitions, so every write reads first; a comment and a new
 * task carry `writeId` as a property (`emberdoor.write`) that is looked for. After an earlier attempt, "nothing arrived" is said only
 * of a state and a person, of which Jira keeps the history, and needs all of this: five minutes since the last one began, a clock
 * that agrees with Jira's within one minute, both then and now, and the history of the task, read directly, without that change. A
 * run whose clock does not agree sends nothing (`not-sent`, detail `clocks-differ`).
 *
 * **A comment or a new task that is not found stays `unknown`** and is not sent again. A comment may have been there and be deleted
 * (detail `not-seen`), and for a new task there is only Jira's search, which may lag (detail `search-may-lag`). The person looks in
 * Jira and, if it is not there, makes it as a new change.
 *
 * **One limit of that proof.** A request that a network or a proxy holds back, and that arrives after those five minutes, is not
 * seen in time: if it is sent again in between, it is written twice.
 *
 * **What the caller must hold,** because this program keeps nothing and cannot see another run of itself:
 *   1. One write at a time for each task, and for each `writeId` of a new one. The caller has seen the earlier run end before the next starts.
 *   2. A list of the attempts of each `writeId`. Before each `write`, and never for a `look`, which is not an attempt, it saves when that
 *      one begins. `sentAt` is made from the attempts that were there before: the first and the last. An answer `unknown`, or none,
 *      leaves the list as it is; `done`, `refused` or `not-sent`, also from a `look`, settles all of them, and the list is emptied.
 *   3. `sentAt: null` only when that list is empty. Null after an `unknown`, while the search lags, makes a new task twice.
 *
 * One run takes up to 60 seconds for the key, while the system may ask the person to unlock the store, and 100 for the calls: it is not
 * ended from outside before 160 seconds. It sends nothing later than 90 seconds after its start. Its answer is at most 4 MiB for `read`; `list` stops after about 8 MiB.
 *
 * `reason` is one of interface 2.1, or `already-so`, `changed` and `not-allowed` of 2.2. `detail` says more, from a closed list, and
 * `note` puts some of them in a sentence. `retryAfter` is the seconds that Jira asks to wait: this program never waits by itself.
 * No sentence of Jira's errors is passed on, only the names of the `fields` it refused.
 *
 * Exit: 0 read or done, 3 in part or unknown, 2 neither. Never 1: Node uses it for its own failures.
 */
import process from 'node:process';
import { startedDirectly } from '../lib/entry.mjs';
import { printJson } from '../lib/printable.mjs';
import { isId, isKeyOf, isName, isObject, projectOf, taskKeyOf, wrongField } from './lib/jira-input.mjs';
import { readKey as readKeyByName, withoutKey } from './lib/jira-key.mjs';
import {
  MARK, commentText, createClient, documentOf, plainText, readAccount, readComments, readIssue, readList, readPlaces, readRights,
  readTask, readTransitions, readTypes, utc,
} from './lib/jira-calls.mjs';

/** A run sends nothing after this long, and one call takes 20 seconds at most. */
const SEND_BY_MS = 90_000;
/** How far the clock of Jira and this one may be apart, in the run that sends and in the one that looks. */
const CLOCKS_MS = 60_000;
/** How long after its start an attempt can no longer arrive: 110 seconds, twice the clocks, and what is left for the way. */
const SETTLED_MS = 300_000;
/** From how long before the first attempt to look. More than the clocks, because Jira's time comes in whole seconds. */
const LOOK_BACK_MS = 2 * CLOCKS_MS;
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
  'not-seen': 'The comment is not there, which proves nothing: somebody may have deleted it.',
  'too-early': 'It is not there, but the last attempt may still arrive.',
  'too-late': 'This run waited too long, so it sent nothing.',
  'unmarked-comment': 'There is a comment of this account that may be this one.',
  'changed-since': 'It was changed as asked after the first attempt, and changed again since.',
  'clocks-differ': 'The clock of this computer and the one of Jira differ by more than a minute, or Jira did not say its time.',
  'by-anybody': 'It is as asked. Who made the change is not known.',
};

/* ---------------------------------------------------------------- reading */

const why = ({ reason, detail, retryAfter, fields }) => ({ reason, ...(detail ? { detail } : {}), ...(NOTES[detail] ? { note: NOTES[detail] } : {}), ...(retryAfter === undefined ? {} : { retryAfter }), ...(fields ? { fields } : {}) });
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
    const [task, r] = [await readValue(c, key, stateOf), await readTransitions(c, key)];
    if (!task.ok) return task;
    return r.ok ? { ok: true, value: { now: task.value, offered: r.offered } } : r;
  },
};

/** The account comes first: with a refused key Jira answers many readings with 200 and nothing. */
async function read(client, input, now) {
  const who = await readAccount(client);
  if (!who.ok) return notRead(who);
  const r = await READERS[input.do](client, input, now, who);
  if (!r.ok) return { ...notRead(r), ...(input.do === 'abilities' ? { account: who.account, accountName: who.name } : {}) };
  return { state: r.partial ? 'partial' : 'ok', value: r.value, at: utc(now), ...(r.partial ? why(r.partial) : {}), ...('next' in r ? { next: r.next } : {}) };
}

/* ---------------------------------------------------------------- writing: one handler for each kind */

const MALFORMED = { ok: false, reason: 'unexpected-answer', detail: 'malformed' };
const refuse = (reason, detail, fields) => ({ ok: false, reason, detail, ...(fields ? { fields } : {}) });
const CLOCKS = refuse('unexpected-answer', 'clocks-differ');

const stateOf = (issue) => (isName(issue.fields.status?.name) ? { ok: true, value: issue.fields.status.name } : MALFORMED);
function assigneeOf({ fields: { assignee } }) {
  if (assignee === null) return { ok: true, value: null };
  return isName(assignee?.accountId) ? { ok: true, value: assignee.accountId } : MALFORMED;
}
const readValue = async (client, key, valueOf) => {
  const r = await readIssue(client, key);
  return r.ok ? valueOf(r.issue) : r;
};

/** Why the history does not prove that nobody set the field to `to` after `since`, or null when it does prove it. */
function notProvenBy(changelog, { field, leadsTo }, since) {
  const { histories, total } = Object(changelog);
  const when = (h) => Date.parse(h?.created);
  if (!Array.isArray(histories) || !Number.isInteger(total) || !histories.every((h) => Number.isFinite(when(h)) && Array.isArray(h.items))) return refuse('unexpected-answer', 'history-not-read');
  // Jira gives the newest first and may leave out old ones: they must reach back to before the first attempt.
  const reachesBack = histories.length >= total || (histories.length > 0 && when(histories.at(-1)) < since && when(histories[0]) >= when(histories.at(-1)));
  if (!reachesBack) return refuse('unexpected-answer', 'history-not-read');
  const did = histories.some((h) => when(h) >= since && h.items.some((i) => [i?.fieldId, i?.field].includes(field) && leadsTo(i)));
  return did ? refuse('changed', 'changed-since') : null;
}
const cannotTell = (before, failure) => ({ ok: true, before, found: 'cannot-tell', failure });

/** A value that is set: it is there, it is still as before, or somebody made it something else. */
const settable = (valueOf, field, leadsTo) => async (client, { key, withWhat: { from, to }, since }) => {
  const r = await readIssue(client, key, since === null ? {} : { expand: 'changelog' });
  if (!r.ok) return r;
  const { ok, value } = valueOf(r.issue);
  if (!ok) return MALFORMED;
  if (value === to) return { ok: true, before: value, found: 'there', readBack: to, anybody: true };
  if (value !== from) return { ok: true, before: value, found: 'other' };
  const doubt = since === null ? null : notProvenBy(r.issue.changelog, { field, leadsTo: (item) => leadsTo(item, to) }, since);
  return doubt ? cannotTell(value, doubt) : { ok: true, before: value, found: 'as-before' };
};

/**
 * Looks for the comment with this `writeId`. Jira does not promise the properties in the list, so they are asked for one by one.
 * After an earlier attempt "it is not there now" needs that every comment since then was read, and that none of this account could be ours.
 */
async function findComment(client, { key, withWhat: { text }, writeId, since, accountId }) {
  const r = await readComments(client, key);
  if (!r.ok) return r;
  const isSince = (c) => since !== null && Date.parse(c.created) >= since;
  const mine = r.comments.filter((c) => (c.author?.accountId ?? accountId) === accountId && (commentText(c) === text || isSince(c))).reverse();
  if (mine.length > MAX_CANDIDATES) return refuse('too-large', 'too-many-comments');
  let unmarked = false;
  for (const c of mine) {
    const mark = await client.get(['comment', c.id, 'properties', MARK]);
    if (!mark.ok && mark.detail !== 'http-404') return mark;
    const id = mark.ok ? mark.value.value?.id : undefined;
    if (id === writeId) return { ok: true, before: null, found: 'there', readBack: commentText(c), made: c.id };
    unmarked ||= isSince(c) && !isName(id);
  }
  if (unmarked) return cannotTell(null, refuse('changed', 'unmarked-comment'));
  if (since !== null && !r.ordered) return cannotTell(null, refuse('unexpected-answer', 'comments-not-in-order'));
  const allRead = r.steady && !(r.more && isSince(r.comments[0]));
  return since === null || allRead ? { ok: true, before: null, found: 'as-before' } : cannotTell(null, refuse('too-large', 'too-many-comments'));
}

/** Among the 100 newest tasks of this account in the project, whenever they were made. Not finding it proves nothing. */
async function findCreated(client, { project, withWhat, writeId }) {
  const jql = `project = "${project}" AND creator = currentUser() ORDER BY created DESC`;
  const r = await client.get(['search', 'jql'], { jql, fields: 'summary,description', properties: MARK, maxResults: '100' });
  if (!r.ok) return r;
  if (!Array.isArray(r.value.issues)) return MALFORMED;
  const made = r.value.issues.find((i) => i?.properties?.[MARK]?.id === writeId);
  if (!made || !isName(made.key)) return cannotTell(null, refuse('unexpected-answer', 'search-may-lag'));
  const fields = Object(made.fields);
  return { ok: true, before: null, found: 'there', readBack: isName(fields.summary) ? fields.summary : null, made: made.key, differs: !isKeyOf(project, made.key) || !sameText(fields, withWhat) };
}
const sameText = ({ description }, { text }) => (description ? plainText(description).text : '') === text;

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
    // The name of the new state is in a field that is called toString, which every object has.
    find: settable(stateOf, 'status', (item, to) => Object.hasOwn(item, 'toString') && item.toString === to),
    ready: transitionIsOffered,
    send: (c, { key, withWhat }) => c.send('POST', ['issue', key, 'transitions'], { transition: { id: withWhat.transition } }),
    readBack: (c, { key }) => readValue(c, key, stateOf),
  },
  assignee: {
    after: (w) => w.to,
    find: settable(assigneeOf, 'assignee', (item, to) => (item.to || null) === to),
    send: (c, { key, withWhat }) => c.send('PUT', ['issue', key, 'assignee'], { accountId: withWhat.to }),
    readBack: (c, { key }) => readValue(c, key, assigneeOf),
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
    made: (value, { project }) => (isKeyOf(project, value?.key) ? value.key : null),
    readBack: async (c, { withWhat }, made) => {
      const r = await readIssue(c, made);
      if (!r.ok) return r;
      const { summary } = r.issue.fields;
      return isName(summary) ? { ok: true, value: summary, differs: !sameText(r.issue.fields, withWhat) } : MALFORMED;
    },
  },
};

/** Sends once and reads back. Whatever is not certain is `unknown`, and only a refusal of Jira is `refused`. */
async function sendOnce(client, job, before) {
  const kind = KINDS[job.kind];
  if (job.age() > SEND_BY_MS) return { before, outcome: 'not-sent', failure: refuse('stopped', 'too-late') };
  // The caller saved the time of this attempt by this clock. With a wrong one, a later look could not trust it.
  if (client.apart() > CLOCKS_MS) return { before, outcome: 'not-sent', failure: CLOCKS };
  const sent = await kind.send(client, job);
  if (!sent.ok) return { before, outcome: { no: 'not-sent', refused: 'refused' }[sent.arrived] ?? 'unknown', failure: sent };
  const made = kind.made ? kind.made(sent.value, job) : undefined;
  if (made === null) return { before, outcome: 'unknown', failure: MALFORMED };
  const back = await kind.readBack(client, job, made);
  if (!back.ok) return { before, outcome: 'unknown', failure: back, made };
  if (back.value !== job.after || back.differs) return { before, readBack: back.value, outcome: 'unknown', failure: refuse('changed', 'read-back-differs'), made };
  return { before, readBack: back.value, outcome: 'done', made };
}

/** What the earlier attempts did, from what is there now. `not-sent` only with a proof: read directly, late enough, with clocks that agree. */
function verdict(client, job, now) {
  const { before, readBack, made } = now;
  const unknown = (failure) => ({ before, outcome: 'unknown', failure });
  if (now.found === 'there') {
    if (readBack !== job.after || now.differs) return { ...unknown(refuse('changed', 'read-back-differs')), readBack, made };
    return { before, readBack, made, outcome: 'done', ...(now.anybody ? { detail: 'by-anybody' } : {}) };
  }
  if (now.found === 'other') return unknown(refuse('changed', 'changed-by-another'));
  if (now.found === 'cannot-tell') return unknown(now.failure);
  if (!job.sentAt || job.now - Date.parse(job.sentAt.last) <= SETTLED_MS) return unknown(refuse('no-network', 'too-early'));
  if (client.apart() > CLOCKS_MS) return unknown(CLOCKS);
  // Jira keeps no trace of a comment that was deleted.
  if (job.kind === 'comment') return unknown(refuse('no-network', 'not-seen'));
  return { before, outcome: 'not-sent', failure: refuse('no-network', 'did-not-happen') };
}

async function change(client, job, look) {
  const kind = KINDS[job.kind];
  const now = await kind.find(client, job);
  // A reading that failed says nothing about an attempt that was made earlier.
  if (!now.ok) return { before: null, outcome: look || job.sentAt ? 'unknown' : 'not-sent', failure: now };
  if (look || job.sentAt) {
    const earlier = verdict(client, job, now);
    if (look || earlier.outcome !== 'not-sent') return earlier;
  } else if (now.found === 'there') {
    return now.made ? verdict(client, job, now) : { before: now.before, readBack: now.readBack, outcome: 'refused', failure: refuse('already-so', 'already-so') };
  } else if (now.found === 'other') return { before: now.before, outcome: 'refused', failure: refuse('changed', 'changed-by-another') };
  const ready = kind.ready ? await kind.ready(client, job) : { ok: true };
  if (!ready.ok) return { before: now.before, outcome: ['not-allowed', 'changed'].includes(ready.reason) ? 'refused' : 'not-sent', failure: ready };
  return sendOnce(client, job, now.before);
}

function jobOf(input, now, age) {
  const { kind, place, target, with: withWhat } = input.change;
  const { site, writeId, sentAt, accountId } = input;
  // Where to look from: the first attempt, or a little before it for the clocks.
  const since = sentAt && Date.parse(sentAt.first) - LOOK_BACK_MS;
  return { kind, withWhat, after: KINDS[kind].after(withWhat), project: projectOf(place, site), key: target && taskKeyOf(target, site), writeId, sentAt, since, accountId, now, age };
}

const answered = (job, who, now, r) => ({
  state: 'answered',
  account: who?.account ?? null,
  accountName: who?.name ?? '',
  at: utc(now),
  call: { what: job.kind, before: r.before, after: job.after, ...('readBack' in r ? { readBack: r.readBack } : {}), outcome: r.outcome, ...(r.failure ? { reason: r.failure.reason } : {}) },
  ...(({ reason, ...more }) => more)(why(r.failure ?? { detail: r.detail })),
  ...(r.made ? { made: r.made } : {}),
});

/** Before anything was sent in this run: an earlier attempt, if there was one, stays unknown. */
const stopped = (input, now, failure, who = null) => answered(jobOf(input, now), who, now, { before: null, outcome: input.do === 'look' || input.sentAt ? 'unknown' : 'not-sent', failure });

async function writeOrLook(client, input, now, age) {
  const who = await readAccount(client);
  if (!who.ok) return stopped(input, now, who);
  const job = jobOf(input, now, age);
  if (who.account.accountId !== job.accountId) {
    const failure = refuse('changed', 'other-account');
    return input.do === 'look' || job.sentAt ? stopped(input, now, failure, who) : answered(job, who, now, { before: null, outcome: 'refused', failure });
  }
  return answered(job, who, now, await change(client, job, input.do === 'look'));
}

/* ---------------------------------------------------------------- one run */

/** Everything outside is handed in, so that a test needs no switch in the program. `age` is how long this run has lasted. Never throws. */
export async function runTask(input, { fetchImpl = fetch, readKey = readKeyByName, now = Date.now, age, limits, env = process.env } = {}) {
  const begun = now();
  const field = wrongField(input);
  if (field) return { ...notRead(refuse('not-allowed', 'bad-input')), field };
  const writing = input.do === 'write' || input.do === 'look';
  const stop = (failure) => (writing ? stopped(input, now(), failure) : notRead(failure));
  if (env.NODE_TLS_REJECT_UNAUTHORIZED === '0') return stop(refuse('not-allowed', 'tls-off'));
  const key = await readKey(input.key, { email: input.email });
  if (!key.ok) return stop(key);
  try {
    const client = createClient({ site: input.site, cloudId: input.cloudId, email: input.email, key: key.value, fetchImpl, now, ...(limits ? { limits } : {}) });
    return withoutKey(await (writing ? writeOrLook : read)(client, input, now(), age ?? (() => now() - begun)), input.email, key.value);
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

/** Since the program started, by the clock that also counts while the computer sleeps, and by the one that cannot be set. */
const sinceStart = () => Math.max(Date.now() - performance.timeOrigin, performance.now());

if (startedDirectly(import.meta.url)) {
  const result = process.argv.length > 2 ? { ...notRead(refuse('not-allowed', 'bad-input')), field: 'an argument' } : await runTask(await inputFrom(process.stdin), { age: sinceStart });
  process.stdout.write(`${printJson(result, 0)}\n`);
  process.exitCode = CODES[result.call?.outcome ?? result.state] ?? 2;
}
