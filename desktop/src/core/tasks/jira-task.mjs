/**
 * What the app gives to the program for Jira and believes of its answers (interface 2.3 in docs/requirements/app-tasks-interfaces.md).
 * Pure. That program holds the key; this app knows only its name.
 *
 * Every answer is made again field by field, so what is not known here is dropped, and no sentence of the program or of Jira goes on.
 */
import { readText, valueOf } from '../json-text.mjs';
import { looksLikeSecret, looksLikeToken } from '../secrets.mjs';
import { CHANGE_KINDS, notRead, REASONS } from './platform.mjs';
import { idOf, isTime, problemsOf } from './task.mjs';

const isObject = (value) => typeof value === 'object' && value !== null && !Array.isArray(value);
const isWhole = (pattern, text) => typeof text === 'string' && !text.includes('\n') && pattern.test(text);
const isName = (value) => typeof value === 'string' && value !== '' && value.length <= 255;

const SITE = /^[a-z0-9][a-z0-9-]{0,62}\.atlassian\.net$/;
const PROJECT = /^[A-Z][A-Z0-9_]{1,49}$/;
const KEY = /^([A-Z][A-Z0-9_]{1,49})-[1-9][0-9]{0,11}$/;
const ACCOUNT = /^[A-Za-z0-9][A-Za-z0-9:._-]{3,127}$/;
const isProjectKey = (key) => isWhole(PROJECT, key);
/** Whether a place is a project of a site of Jira: a repository of GitHub never has this form, because its owner has no dot. */
export function isJiraPlace(place) {
  const [site, project, ...more] = String(place).split('/');
  return more.length === 0 && isWhole(SITE, site) && isProjectKey(project);
}
export const isJiraKey = (key) => isWhole(KEY, key);
/** Whether this is the key of a task of the project of `place`. */
export const isKeyIn = (place, key) => isJiraKey(key) && KEY.exec(key)[1] === place.split('/')[1];

/* ---------------------------------------------------------------- where: from the file of the project */

/** The site in an address like `https://example.atlassian.net`, with nothing after it, or null. */
export function siteOf(address) {
  const found = typeof address === 'string' ? /^https:\/\/([^/?#@:\s]+)\/?$/i.exec(address)?.[1].toLowerCase() : null;
  return isWhole(SITE, found) ? found : null;
}

/**
 * What the delivery file says of Jira: `{ state: 'none' }` when the tasks are not there, `no-site` when they are and the address is
 * not one of Jira Cloud, else `{ state: 'found', site, project }`. `project` is null when the file has no key of a project.
 * The names of variables that the file can have are not looked at: a file of the project never chooses a key.
 */
export function jiraIn(text) {
  let tracker = null;
  try { tracker = valueOf(readText(text ?? '').root)?.tracker; } catch { return { state: 'none' }; }
  if (tracker?.provider !== 'jira') return { state: 'none' };
  const site = siteOf(tracker.site);
  return site ? { state: 'found', site, project: isProjectKey(tracker.project) ? tracker.project : null } : { state: 'no-site' };
}

/** On which platform the project keeps its tasks, from the text of its delivery file: the states that are matched are those of this one. */
export const trackerOf = (text) => (jiraIn(text).state === 'none' ? 'github' : 'jira');

/** On Jira a state is reached by a step that it offers now for this task: `{ step }`, or why there is none. No other one is tried. */
export function stepTo(to, offered) {
  const there = offered.filter((one) => one.to === to);
  const step = there.find(({ needs }) => needs.length === 0);
  return step ? { step } : { why: there.length > 0 ? 'needs-fields' : 'not-offered' };
}

/* ---------------------------------------------------------------- who: from the person, one for each site */

/** Where the name of a key can say that it is. The same form as in the program, which refuses any other. */
const KEY_NAME = /^(?:store:[A-Za-z0-9][A-Za-z0-9._-]{0,99}|env:[A-Za-z_][A-Za-z0-9_]{0,99})$/;
/**
 * A whole email, also with a sign that a shell reads: it is given to programs as an argument, never to a shell. A command to copy is
 * shown only for one without such signs (jira-link.mjs). It does not begin like an option, and has nothing that is not seen.
 */
const EMAIL = /^[^\s:@\p{C}-][^\s:@\p{C}]{0,63}@[\p{L}\p{N}][\p{L}\p{N}.-]{0,180}\.[\p{L}\p{N}-]{2,}$/u;
const CLOUD = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export const SIGN_INS = 'jira';

/** Whether this is the key itself, or may be: an email is long too, so there only the forms of a platform count. */
export function looksLikeKey(value) {
  const text = String(value).trim();
  return text.includes('@') ? looksLikeToken(text) : looksLikeSecret(text) || /^ATATT/.test(text) || /\S{60,}/.test(text);
}

/** The names of the fields that are wrong. A value that looks like the key itself is one: it is never kept. */
export function problemsOfSignIn({ email, key, cloudId = null } = {}) {
  return [
    ...(isWhole(EMAIL, email) && !looksLikeKey(email) ? [] : ['email']),
    ...(isWhole(KEY_NAME, key) && !looksLikeKey(key.slice(key.indexOf(':') + 1)) ? [] : ['key']),
    ...(cloudId === null || isWhole(CLOUD, cloudId) ? [] : ['cloudId']),
  ];
}
/** `{ email, key, cloudId? }` of a document of the store that is about this site, or null. */
export function signInFrom(content, site) {
  const value = isObject(content) && content.format === 1 && content.id === site ? content.value : null;
  if (!isObject(value) || problemsOfSignIn(value).length > 0) return null;
  return { email: value.email, key: value.key, ...(value.cloudId ? { cloudId: value.cloudId } : {}) };
}

/**
 * The sites in these documents of the store, without `site`: `{ site, email, key }`, by name. Both are null in one that this app cannot
 * read, which can be taken away like the others.
 */
export function signInsBeside(contents, site) {
  const sites = contents.filter((one) => one?.id !== site && siteOf(`https://${one?.id}`) === one?.id);
  return sites.map((one) => { const { email = null, key = null } = signInFrom(one, one.id) ?? {}; return { site: one.id, email, key }; }).sort((a, b) => (a.site < b.site ? -1 : 1));
}

/* ---------------------------------------------------------------- why not */

/** The details of the program that the app has a sentence for, and under which name. Of all others the reason says enough. */
const DETAILS = Object.freeze({
  'key-not-found': 'key-not-found', 'key-refused': 'key-refused', 'key-malformed': 'key-not-found',
  'store-not-supported': 'store-not-read', 'store-tool-missing': 'store-not-read', 'store-no-answer': 'store-not-read', 'store-refused': 'store-not-read', 'shell-no-answer': 'store-not-read',
  'other-site': 'other-site', 'other-account': 'other-account', 'bad-input': 'bad-change', 'clocks-differ': 'clocks-differ',
  'too-early': 'too-early', 'too-late': 'too-late', 'not-seen': 'not-seen', 'search-may-lag': 'list-may-lag', 'unmarked-comment': 'may-be-ours',
  'changed-since': 'changed-since', 'changed-by-another': 'changed-by-another', 'read-back-differs': 'read-back-differs', 'did-not-happen': 'did-not-happen',
  'by-anybody': 'by-anybody', 'no-answer': 'no-answer', 'cut-answer': 'no-answer', 'too-many-comments': 'too-many', moved: 'moved',
  'not-offered': 'not-offered', 'leads-elsewhere': 'leads-elsewhere', 'needs-fields': 'needs-fields', 'program-error': 'program-error', refused: 'platform-refused',
});
export const detailOf = (detail) => (typeof detail === 'string' && Object.hasOwn(DETAILS, detail) ? DETAILS[detail] : null);
const withDetail = (detail) => (detail ? { detail } : {});

/** "Could not read", with the detail that tells apart what the reasons of interface 2.1 do not: no name of a key, no key there, a key refused. */
export const jiraNotRead = (reason, detail = null) => ({ ...notRead(REASONS.includes(reason) ? reason : 'unexpected-answer'), ...withDetail(detail) });
/** The word that says why a reading failed, for the sentence of a page. */
export const TOLD = Object.freeze(['bad-site', 'no-key-name', 'key-not-found', 'key-refused', 'store-not-read', 'plugin-missing', 'not-on-windows', 'node-missing', 'claude-silent', 'other-site']);
export const whyNotRead = ({ reason, detail }) => (TOLD.includes(detail) ? detail : reason);

/* ---------------------------------------------------------------- what was read */

const listOf = (value, one) => { const all = Array.isArray(value) ? value.map(one) : [null]; return all.includes(null) ? null : all; };
const FIELDS = ['title', 'text', 'state', 'assignees', 'priority', 'milestone', 'labels'];

/** The record of interface 1.1 out of one of the program, or null when it is not a whole one of `place`. The address is made here. */
export function taskFrom(given, place) {
  if (!isObject(given) || !isObject(given.fields) || !isKeyIn(place, given.key)) return null;
  const [key, site] = [given.key, place.split('/')[0]];
  const source = { provider: 'jira', place, sourceId: key, projectItem: null, url: `https://${site}/browse/${key}` };
  if (given.id !== idOf(source)) return null;
  const fields = Object.fromEntries(FIELDS.filter((name) => isObject(given.fields[name])).map((name) => [name, { read: given.fields[name].read ?? null }]));
  const comments = listOf(given.comments, (one) => (isObject(one) ? { id: one.id, author: one.author, at: one.at, text: one.text } : null));
  const task = { id: idOf(source), key, source, fields, comments, unread: given.unread, readAt: given.readAt };
  return comments && problemsOf(task).length === 0 ? task : null;
}

const accountFrom = (account) => (account?.provider === 'jira' && isWhole(ACCOUNT, account.accountId) ? { provider: 'jira', accountId: account.accountId } : null);
const isRight = (value) => typeof value === 'boolean' || value === 'not-known';
const named = (idIs) => (one) => (idIs(one?.id) && isName(one.name) ? { id: one.id, name: one.name } : null);

/** What the value of each question has to be: made again, or null when it is not that. */
const VALUES = {
  places: (value, { site }) => listOf(value, named((id) => typeof id === 'string' && id.startsWith(`${site}/`) && isProjectKey(id.slice(site.length + 1)))),
  types: (value) => listOf(value, named((id) => isWhole(/^\d{1,20}$/, id))),
  abilities(value) {
    const account = accountFrom(value?.account);
    if (!account || !isObject(value.can)) return null;
    // A right that nobody spoke of is not known, and one that was not asked for is dropped.
    return { account, name: isName(value.accountName) ? value.accountName : account.accountId, can: Object.fromEntries(CHANGE_KINDS.map((kind) => [kind, isRight(value.can[kind]) ? value.can[kind] : 'not-known'])) };
  },
  transitions(value) {
    const offered = listOf(value?.offered, (one) => (isWhole(/^\d{1,20}$/, one?.id) && isName(one.name) && isName(one.to) && Array.isArray(one.needs) && one.needs.every(isName) ? { id: one.id, name: one.name, to: one.to, needs: [...one.needs] } : null));
    return offered && isName(value.now) ? { now: value.now, offered } : null;
  },
  read: (value, { place }) => taskFrom(value, place),
  list: (value, { place }) => listOf(value, (one) => taskFrom(one, place)),
};

const nextFrom = (next) => (typeof next === 'string' && next !== '' && next.length <= 8192 ? next : null);

/**
 * The answer to a question `about` a `{ site, place }`: `Read` of interface 2.1, with `detail`, and for a list with `next`, `isMore`,
 * `isStale` and the seconds in `retryAfter`. `isMore`: the program stopped after as many pages as it was asked for, and nothing went wrong.
 */
export function readingFrom(name, answer, about) {
  if (!isObject(answer) || !['ok', 'partial', 'not-read'].includes(answer.state)) return jiraNotRead('unexpected-answer', 'program-error');
  const wait = Number.isInteger(answer.retryAfter) && answer.retryAfter >= 0 && answer.retryAfter <= 86_400 ? { retryAfter: answer.retryAfter } : {};
  // Who answered is known also when the project is not seen: then the key is right, and the person can be told so.
  const who = name === 'abilities' && isName(answer.accountName) ? { name: answer.accountName } : {};
  // Jira takes the place in a list for some time only: after that it answers 400, and the list has to begin again.
  if (answer.state === 'not-read') return { ...jiraNotRead(answer.reason, detailOf(answer.detail)), ...wait, ...who, ...(name === 'list' && answer.detail === 'http-400' ? { isStale: true } : {}) };
  const value = VALUES[name](answer.value, about);
  if (value === null || !isTime(answer.at)) return jiraNotRead('unexpected-answer');
  const next = name === 'list' ? { next: nextFrom(answer.next) } : {};
  if (answer.state === 'ok') return { state: 'ok', value, at: answer.at, ...next };
  if (name === 'list' && answer.detail === 'more-to-read' && next.next) return { state: 'ok', value, at: answer.at, ...next, isMore: true };
  return { state: 'partial', value, at: answer.at, reason: jiraNotRead(answer.reason).reason, ...withDetail(detailOf(answer.detail)), ...next, ...wait };
}

/* ---------------------------------------------------------------- what is written */

export const JIRA_KINDS = Object.freeze(['state', 'assignee', 'comment', 'create']);
const isPlain = (most) => (text) => typeof text === 'string' && text.length <= most && text === text.trim() && !/[\u0000-\u0009\u000b-\u001f\u007f]/.test(text);
const isId = (id) => isWhole(/^\d{1,20}$/, id);
const isPerson = (id) => id === null || isWhole(ACCOUNT, id);
/** What Jira takes as a title: one line, one character less than GitHub. */
export const LONGEST_JIRA_TITLE = 255;
const WITH = Object.freeze({
  state: { transition: isId, from: isName, to: isName },
  assignee: { from: isPerson, to: isPerson },
  comment: { text: (text) => text !== '' && isPlain(30_000)(text) },
  create: { type: isId, title: (text) => text !== '' && isPlain(LONGEST_JIRA_TITLE)(text) && !text.includes('\n'), text: isPlain(30_000) },
});
/** Whether the program takes this change: the same closed list, so that what it would refuse is refused before the person is asked. */
export function isJiraChange({ kind, place, target, with: given }) {
  const rules = Object.hasOwn(WITH, kind) ? WITH[kind] : null;
  if (!rules || !isObject(given) || Object.keys(given).length !== Object.keys(rules).length) return false;
  const isTarget = kind === 'create' ? target === null : typeof target === 'string' && target.startsWith(`jira:${place}#`) && isKeyIn(place, target.slice(target.indexOf('#') + 1));
  return isTarget && Object.entries(rules).every(([name, isRightForm]) => Object.hasOwn(given, name) && isRightForm(given[name]));
}

const CODES = Object.freeze({ done: 0, unknown: 3, refused: 2, 'not-sent': 2 });
const isText = (value) => value === null || typeof value === 'string';
const MADE = { create: (made, { place }) => isKeyIn(place, made), comment: (made) => isId(made) };

/**
 * The answer to a `write` or a `look`, or null when it is not one that can be believed: then nobody knows how it ended. The code with
 * which the program ended has to say the same as its words.
 */
export function writtenFrom(answer, code, { change, account }) {
  const call = isObject(answer) && answer.state === 'answered' && isObject(answer.call) ? answer.call : null;
  if (!call || call.what !== change.kind || !Object.hasOwn(CODES, call.outcome) || CODES[call.outcome] !== code) return null;
  const made = Object.hasOwn(MADE, change.kind) && MADE[change.kind](answer.made, change) ? { made: answer.made } : {};
  // Only an answer without an account can come before Jira said who it is, and such a one is never `done`.
  const who = accountFrom(answer.account);
  if (call.outcome === 'done' && (who?.accountId !== account.accountId || (Object.hasOwn(MADE, change.kind) && !made.made))) return null;
  return {
    outcome: call.outcome, ...(isText(call.before) ? { before: call.before } : {}), ...(isText(call.readBack) ? { readBack: call.readBack } : {}),
    ...(typeof call.reason === 'string' ? { reason: call.reason } : {}), ...withDetail(detailOf(answer.detail)), ...made,
  };
}
