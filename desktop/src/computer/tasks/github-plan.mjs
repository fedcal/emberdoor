/**
 * What a change on GitHub would do: read now, and said as calls, always in the same order, so that one that stopped half way
 * goes on where it was. Everything here only reads. What a person has no right to do is said before they are asked.
 *
 * Each kind answers `{ ok, calls }` or `{ ok: false, reason, detail }`, given `at` of github-things.mjs with `repository`.
 */
import { carriesKey, isOneAnswer, QUERIES, RECORD_BRANCH } from '../../core/tasks/github-write-paths.mjs';
import { branchAt, closedAs, isSamePlace, issueAt, itemAt, listOf, optionIn, stateOf } from './github-things.mjs';

const no = (reason, detail) => ({ ok: false, reason, detail });
const one = (what, before, after, more) => ({ ok: true, calls: [{ what, before, after, ...(more ? { more } : {}) }] });
const CHANGED = no('changed', 'changed-by-another');
/** A value that is set: it has to be still what the person saw. */
const setting = (what, now, { from, to }) => (now === to ? no('already-so') : now !== from ? CHANGED : one(what, now, to));
/** Without it GitHub says yes to a change of people or labels and drops it (rest/issues/issues, "silently dropped"). */
const mayTriage = ({ repository: { permissions } }) => ['admin', 'maintain', 'push', 'triage'].some((name) => permissions?.[name] === true);
export const mayPush = ({ repository: { permissions } }) => ['admin', 'maintain', 'push'].some((name) => permissions?.[name] === true);
const isSameList = (some, others) => listOf(some) === listOf(others);

/** The names that the platform has now for these accounts, or why not: one of them may not be asked to do anything here. */
async function loginsOf(at, ids, there) {
  const logins = [];
  for (const id of ids) {
    const here = there.find((user) => String(user.id) === id);
    const answer = here ? { ok: true, body: here } : await at.calls.get(at.paths.person(id));
    if (!answer.ok) return answer;
    if (String(answer.body?.id) !== id || typeof answer.body.login !== 'string') return at.calls.odd;
    const may = here ? { ok: true } : await at.calls.get(at.paths.canBeAssigned(answer.body.login));
    if (!may.ok) return may.missing ? no('not-allowed', 'cannot-be-assigned') : may;
    logins.push(answer.body.login);
  }
  return { ok: true, logins };
}

async function assignee(at) {
  const { from, to } = at.change.with;
  if (!mayTriage(at)) return no('no-right', 'needs-triage');
  const found = await issueAt(at, at.number);
  if (!found.ok) return found;
  const there = found.issue.assignees;
  if (!Array.isArray(there)) return at.calls.odd;
  const ids = there.map(({ id }) => String(id));
  if (isSameList(ids, to)) return no('already-so');
  if (!isSameList(ids, from)) return CHANGED;
  const named = await loginsOf(at, to, there);
  return named.ok ? one('assignees', listOf(there.map(({ login }) => login)), listOf(named.logins)) : named;
}

async function state(at) {
  const { item, from, to } = at.change.with;
  if (item === null && !['open', 'closed'].includes(to)) return no('not-allowed', 'no-status');
  const found = item === null ? await issueAt(at, at.number) : await itemAt(at, item, at.number);
  if (!found.ok) return found;
  if (item === null) return setting('state', stateOf(found.issue), { from, to });
  const usable = whyNotProject(found.project, to);
  return usable ?? setting('state', found.value, { from, to });
}
function whyNotProject(project, status) {
  if (project.closed) return no('not-allowed', 'project-closed');
  if (project.viewerCanUpdate !== true) return no('no-right', 'project-scope');
  return status !== null && optionIn(project, status) === null ? no('not-allowed', 'no-status') : null;
}

async function fields(at) {
  const { title, text, labels } = at.change.with;
  if (labels && !mayTriage(at)) return no('no-right', 'needs-triage');
  const found = await issueAt(at, at.number);
  if (!found.ok) return found;
  const now = { title: found.issue.title, text: found.issue.body ?? '', labels: listOf(found.issue.labels.map(({ name }) => name)) };
  const wanted = [title && ['title', title.from ?? '', title.to], text && ['text', text.from ?? '', text.to], labels && ['labels', listOf(labels.from), listOf(labels.to)]].filter(Boolean).slice(at.done.length);
  // One that is already as asked keeps its place among the calls, and is not sent.
  if (wanted.every(([what, , to]) => now[what] === to)) return no('already-so');
  if (wanted.some(([what, from, to]) => now[what] !== from && now[what] !== to)) return CHANGED;
  // GitHub would make a label that is not there, and nobody was shown that.
  for (const name of wanted.some(([what]) => what === 'labels') ? labels.to.filter((label) => !labels.from.includes(label)) : []) {
    const there = await at.calls.get(at.paths.label(name));
    if (!there.ok) return there.missing ? no('not-allowed', 'no-label') : there;
    // Asked for "UI" it may answer with "ui": that one would be read back, and would not be what was shown.
    if (there.body?.name !== name) return no('not-allowed', 'no-label');
  }
  return { ok: true, calls: wanted.map(([what, , to]) => ({ what, before: now[what], after: to })) };
}

/** The types that the repository has switched on: `{ ok, names }`. Null in their place is an answer that nobody can read. */
export async function kindsIn(at) {
  const answer = await at.calls.ask(QUERIES.types, at.repository.node_id);
  if (!answer.ok) return answer;
  const { nodes } = Object(answer.body.issueTypes);
  if (!Array.isArray(nodes) || !nodes.every((one) => typeof one?.name === 'string' && typeof one.isEnabled === 'boolean')) return at.calls.odd;
  return { ok: true, names: nodes.filter(({ isEnabled }) => isEnabled).map(({ name }) => name) };
}
/** GitHub makes the issue and drops its type in silence when the account may not push, so it is refused before anybody is asked. */
async function whyNotKind(at, kind) {
  if (!mayPush(at)) return no('no-right', 'needs-push');
  const found = await kindsIn(at);
  if (!found.ok && found.reason !== 'unexpected-answer') return found;
  return found.names?.includes(kind) ? null : no('not-allowed', 'no-kind');
}

/** The same is true of a person (rest/issues/issues, "Only users with push access can set assignees for new issues"). */
async function personFor(at, id) {
  if (id === null || at.done.length > 0) return { ok: true, more: [] };
  if (!mayPush(at)) return no('no-right', 'needs-push');
  const named = await loginsOf(at, [id], []);
  return named.ok ? { ok: true, more: [{ name: 'assignee', value: named.logins[0] }] } : named;
}

async function create(at) {
  const { title, text, project, kind = null, assignee: person = null } = at.change.with;
  if (at.repository.has_issues !== true) return no('not-allowed', 'no-issues');
  const wrongKind = kind === null || at.done.length > 0 ? null : await whyNotKind(at, kind);
  if (wrongKind) return wrongKind;
  const given = await personFor(at, person);
  if (!given.ok) return given;
  const first = { what: 'issue', before: null, after: title, more: [{ name: 'text', value: text }, ...(kind === null ? [] : [{ name: 'kind', value: kind }]), ...given.more] };
  if (project === null) return { ok: true, calls: [first].slice(at.done.length) };
  const found = await at.calls.ask(QUERIES.project, project.id);
  if (!found.ok) return found;
  const wrong = whyNotProject(found.body, project.status);
  if (wrong) return wrong;
  const status = project.status === null ? [] : [{ what: 'status', before: null, after: project.status }];
  return { ok: true, calls: [first, { what: 'project', before: null, after: found.body.title }, ...status].slice(at.done.length) };
}

/**
 * Whether this branch may be written at all: one of the task, and never the one that the others start from. The record is of every
 * task: a commit may go on there, for a task, and `commits` looks at what is in it. The app never begins a record.
 */
function whyNotBranch({ change: { kind, target, with: { expected } }, repository, task }) {
  const isRecord = kind === 'commit' && target === RECORD_BRANCH;
  if (!task || !(isRecord || carriesKey(target, task))) return no('not-allowed', 'not-of-the-task');
  if (isRecord && expected === null) return no('not-allowed', 'no-record');
  if (typeof repository.default_branch !== 'string' || repository.default_branch === target) return no('not-allowed', 'default-branch');
  return null;
}

async function newBranch(at) {
  const { commit } = at.change.with;
  const [now, there] = [await branchAt(at), await at.calls.get(at.paths.commit(commit))];
  if (!now.ok) return now;
  if (now.value !== null) return now.value === commit ? no('already-so') : no('changed', 'branch-is-there');
  return there.ok ? one('branch', null, commit) : there.missing ? no('not-allowed', 'no-commit') : there;
}

async function commits(at) {
  const { commit, expected, base } = at.change.with;
  const now = await branchAt(at);
  if (!now.ok) return now;
  if (now.value === commit) return no('already-so');
  if (now.value !== expected) return now.value !== null && expected === null ? no('changed', 'branch-is-there') : CHANGED;
  // Of a new branch everything after `base` is shown, so the platform has to have `base` already.
  const start = expected === null ? await at.calls.get(at.paths.commit(base)) : { ok: true };
  if (!start.ok) return start.missing ? no('not-allowed', 'no-commit') : start;
  const project = at.project();
  if (!project) return no('not-allowed', 'no-repository');
  const all = await at.git.between({ project, from: expected ?? base, commit });
  if (!all.ok) return all;
  if (at.change.target === RECORD_BRANCH && !isOneAnswer(all.changes)) return no('not-allowed', 'not-an-answer');
  return one('commit', expected, commit, [{ name: 'message', value: all.message }, { name: 'author', value: all.authors }, { name: 'commits', value: String(all.commits) }, { name: 'files', value: all.difference }]);
}

const KINDS = {
  state,
  assignee,
  fields,
  create,
  comment: async (at) => { const found = await issueAt(at, at.number); return found.ok ? one('comment', null, at.change.with.text) : found; },
  close: async (at) => {
    const found = await issueAt(at, at.number);
    if (!found.ok) return found;
    return stateOf(found.issue) === 'closed' ? no('already-so') : one('state', 'open', closedAs({ state: 'closed', state_reason: at.change.with.reason }));
  },
  branch: async (at) => (whyNotBranch(at) ?? (mayPush(at) ? newBranch(at) : no('no-right', 'needs-push'))),
  commit: async (at) => (whyNotBranch(at) ?? (mayPush(at) ? commits(at) : no('no-right', 'needs-push'))),
};

export async function planOf(at) {
  const answer = await at.calls.get(at.paths.repository);
  if (!answer.ok) return answer;
  const { body: repository } = answer;
  // A repository that was renamed answers under its new name: what was shown would be written elsewhere.
  if (!isSamePlace(repository?.full_name, at.change.place)) return no('changed', 'moved');
  if (repository.archived === true) return no('not-allowed', 'archived');
  return KINDS[at.change.kind]({ ...at, repository });
}
