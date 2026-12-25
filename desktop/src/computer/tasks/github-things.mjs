/**
 * The things on GitHub that a write of slice W1 changes, one for each `what` of a call. Each one knows how it is read and sent:
 *
 *   read(at)          { ok, value, changedAt?, made?, more? }: what is there now. `changedAt` is when it was last touched, if the platform says so
 *   send(at, now, started)   sends once, with what `read` gave; answers as `writingOf` does
 *   madeIn(body)      the name of what was made, for a comment and a new task, which have nothing to `read` before
 *   back(at, made)    that one, read by its name: { ok, value, differs?, by }. `differs` is the detail that says what else is not as it was sent, or null
 *   find(at, since)   what an earlier attempt may have made, when nobody knows its name: { ok, candidates, detail? } | { ok: false }.
 *                     GitHub keeps no mark of ours, so words, account and time never say that one of them is it
 *
 * `at` is `{ calls, paths, change, call, done, account, number, git, project, known }`; `known` has the names that other writes made.
 */
import { MUTATIONS, PER_PAGE, QUERIES } from '../../core/tasks/github-write-paths.mjs';
import { MOST_CANDIDATES } from '../../core/tasks/write-rules.mjs';

const ODD = Object.freeze({ ok: false, reason: 'unexpected-answer' });
const no = (reason, detail) => ({ ok: false, reason, detail });
export const isSamePlace = (one, other) => typeof one === 'string' && one.toLowerCase() === other.toLowerCase();
const idOf = (user) => String(user?.id ?? '');
const namesIn = (list, name) => (Array.isArray(list) && list.every((one) => typeof one?.[name] === 'string') ? list.map((one) => one[name]).toSorted() : null);
/** One name on each line: a label may have a comma in it. */
const joined = (names) => (names.length === 0 ? null : names.join('\n'));
export const listOf = (names) => joined(names.toSorted());

/** An issue of this place, and not one that was moved elsewhere or a pull request, which has a number of the same row. */
export async function issueAt({ calls, paths, change }, number) {
  const answer = await calls.get(paths.issue(number));
  if (!answer.ok) return answer;
  const { body } = answer;
  if (typeof body?.title !== 'string' || !['open', 'closed'].includes(body.state) || Number.isNaN(Date.parse(body.updated_at))) return ODD;
  if (body.pull_request) return no('not-allowed', 'not-an-issue');
  const place = /\/repos\/([^/]+\/[^/]+)$/.exec(body.repository_url)?.[1];
  return isSamePlace(place, change.place) ? { ok: true, issue: body } : no('changed', 'moved');
}

const onIssue = (valueOf, bodyOf) => ({
  async read(at) {
    const answer = await issueAt(at, at.number);
    if (!answer.ok) return answer;
    const value = valueOf(answer.issue);
    return value === undefined ? ODD : { ok: true, value, changedAt: answer.issue.updated_at };
  },
  send: (at, now, started) => at.calls.send('PATCH', at.paths.issue(at.number), bodyOf(at.call.after, at.change), started),
});
const valueOfList = (names) => (names === null ? undefined : joined(names));
export const stateOf = ({ state }) => state;
export const closedAs = ({ state, state_reason: why }) => (state === 'closed' ? `closed: ${why ?? 'completed'}` : state);

/** An item of a Project, with its status and what that can be. */
export async function itemAt({ calls, change }, id, number) {
  const answer = await calls.ask(QUERIES.item, id);
  if (!answer.ok) return answer;
  const { project, content, updatedAt, fieldValueByName } = answer.body;
  if (!project?.field?.options) return no('not-allowed', 'no-status');
  if (String(content?.number) !== number || !isSamePlace(content.repository?.nameWithOwner, change.place)) return no('changed', 'other-item');
  return { ok: true, project, value: fieldValueByName?.name ?? null, changedAt: updatedAt };
}
/** The one option with this name, or null: with two of them nobody knows which one was meant. */
export function optionIn(project, name) {
  const found = project.field?.options?.filter((option) => option.name === name) ?? [];
  return found.length === 1 ? found[0].id : null;
}
const statusOf = (itemOf, numberOf) => ({
  async read(at) {
    const item = itemOf(at);
    const found = await itemAt(at, item, numberOf(at));
    if (!found.ok) return found;
    const option = optionIn(found.project, at.call.after);
    return option === null ? no('not-allowed', 'no-status') : { ok: true, value: found.value, changedAt: found.changedAt, more: { project: found.project.id, item, field: found.project.field.id, option } };
  },
  send: (at, { more }, started) => at.calls.change(MUTATIONS.setStatus, more, started),
});

const project = {
  async read(at) {
    const [{ made: number }] = at.done;
    const found = await issueAt(at, number);
    if (!found.ok) return found;
    const on = await at.calls.ask(QUERIES.onProjects, found.issue.node_id);
    if (!on.ok) return on;
    const { nodes, totalCount } = Object(on.body.projectItems);
    if (!Array.isArray(nodes) || totalCount > nodes.length) return ODD;
    const { id } = at.change.with.project;
    const item = nodes.find((one) => one?.project?.id === id);
    return { ok: true, value: item ? item.project.title : null, made: item?.id, more: { project: id, content: found.issue.node_id } };
  },
  send: (at, { more }, started) => at.calls.change(MUTATIONS.addToProject, more, started),
};

const isRecent = (one, since) => Date.parse(one.created_at) >= since;
const minute = (since) => new Date(since).toISOString().replace(/\.\d{3}Z$/, 'Z');

/** What looks like ours and no other write made. `otherwise` is the word for none, and `isCut` says that there may be more than were read. */
function candidatesOf({ known }, names, { isCut = false, otherwise }) {
  const all = names.map(String).filter((name) => !known.includes(name));
  const detail = isCut || all.length > MOST_CANDIDATES ? 'too-many' : all.length > 0 ? 'may-be-ours' : otherwise;
  return { ok: true, candidates: all.slice(0, MOST_CANDIDATES), detail };
}

const comment = {
  send: (at, now, started) => at.calls.send('POST', at.paths.comments(at.number), { body: at.call.after }, started),
  madeIn: (body) => (Number.isSafeInteger(body?.id) ? String(body.id) : null),
  async back(at, made) {
    const answer = await at.calls.get(at.paths.comment(made));
    return !answer.ok ? answer : typeof answer.body?.body === 'string' ? { ok: true, value: answer.body.body, by: idOf(answer.body.user) } : ODD;
  },
  /** Any of this account since then may be it: the words can have been changed since. */
  async find(at, since) {
    const answer = await at.calls.get(at.paths.commentsSince(at.number, minute(since)));
    if (!answer.ok) return answer;
    if (!Array.isArray(answer.body)) return ODD;
    const mine = answer.body.filter((one) => idOf(one?.user) === at.account.accountId && isRecent(one, since));
    return candidatesOf(at, mine.map(({ id }) => id), { isCut: answer.body.length >= PER_PAGE });
  },
};

const kindOf = ({ change }) => change.with.kind ?? null;
/** The name that was shown, and no other: the account may have a new one since. */
const assigneesOf = ({ call }) => call.more.filter(({ name }) => name === 'assignee').map(({ value }) => value);
/**
 * What is not as it was asked, as a detail of the write, or null. GitHub leaves out in silence what the account may not say. Somebody
 * that a rule of the repository added takes nothing away. The title is the value itself, so it is not said here.
 */
function unlikeAsked({ change: { with: { text, kind = null, assignee = null } } }, issue) {
  const all = [
    ...((issue.body ?? '') === text ? [] : ['text-differs']),
    ...(kind === null || issue.type?.name === kind ? [] : ['kind-differs']),
    ...(assignee === null || (issue.assignees ?? []).some((user) => idOf(user) === assignee) ? [] : ['person-differs']),
  ];
  return all.length > 1 ? 'several-differ' : all[0] ?? null;
}
const issue = {
  send(at, now, started) {
    const [kind, assignees] = [kindOf(at), assigneesOf(at)];
    return at.calls.send('POST', at.paths.issues, { title: at.call.after, body: at.change.with.text, ...(kind === null ? {} : { type: kind }), ...(assignees.length === 0 ? {} : { assignees }) }, started);
  },
  madeIn: (body) => (Number.isSafeInteger(body?.number) ? String(body.number) : null),
  async back(at, made) {
    const found = await issueAt(at, made);
    return found.ok ? { ok: true, value: found.issue.title, differs: unlikeAsked(at, found.issue), by: idOf(found.issue.user) } : found;
  },
  /** That it is not in a list proves nothing: nobody says how soon a new task is there. */
  async find(at, since) {
    const answer = await at.calls.get(at.paths.made(at.account.name, minute(since)));
    if (!answer.ok) return answer;
    if (!Array.isArray(answer.body)) return ODD;
    const same = answer.body.filter((one) => !one?.pull_request && idOf(one?.user) === at.account.accountId && isRecent(one, since) && one.title === at.call.after);
    return candidatesOf(at, same.map(({ number }) => number), { isCut: answer.body.length >= PER_PAGE, otherwise: 'list-may-lag' });
  },
};

/** Where a branch is on the platform, or null when it is not there. */
export async function branchAt({ calls, paths, change }) {
  const answer = await calls.get(paths.branch(change.target));
  if (!answer.ok) return answer.missing ? { ok: true, value: null } : answer;
  const { ref, object } = Object(answer.body);
  return ref === `refs/heads/${change.target}` && typeof object?.sha === 'string' ? { ok: true, value: object.sha } : ODD;
}

export const THINGS = Object.freeze({
  state: {
    read: (at) => (at.change.kind === 'close' ? closing : at.change.with.item === null ? opening : inProject).read(at),
    send: (at, now, started) => (at.change.kind === 'close' ? closing : at.change.with.item === null ? opening : inProject).send(at, now, started),
  },
  assignees: onIssue(({ assignees }) => valueOfList(namesIn(assignees, 'login')), (after) => ({ assignees: after === null ? [] : after.split('\n') })),
  title: onIssue(({ title }) => title, (after) => ({ title: after })),
  text: onIssue(({ body }) => body ?? '', (after) => ({ body: after })),
  labels: onIssue(({ labels }) => valueOfList(namesIn(labels, 'name')), (after) => ({ labels: after === null ? [] : after.split('\n') })),
  comment,
  issue,
  project,
  status: statusOf(({ done }) => done[1].made, ({ done }) => done[0].made),
  branch: { read: branchAt, send: (at, now, started) => at.calls.send('POST', at.paths.refs, { ref: `refs/heads/${at.change.target}`, sha: at.call.after }, started) },
  commit: { read: branchAt, send: (at, now, started) => at.git.push({ project: at.project(), place: at.change.place, login: at.account.name, branch: at.change.target, commit: at.call.after, expected: at.call.before, base: at.change.with.base }, started) },
});
const opening = onIssue(stateOf, (after) => ({ state: after }));
const closing = onIssue(closedAs, (after, change) => ({ state: 'closed', state_reason: change.with.reason }));
const inProject = statusOf(({ change }) => change.with.item, ({ number }) => number);
