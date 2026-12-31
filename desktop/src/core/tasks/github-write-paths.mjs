/**
 * What the app may ask GitHub, and what it may change there, for the writes of slice W1: this file is the whole list. A name of
 * a place, of a branch and a number have passed a pattern before they get here; everything else is sent as a value in a body.
 *
 * Paths, fields and types were read on docs.github.com on 25 December 2026, version 2026-03-10, and **none was called by hand**:
 * rest/issues/issues, rest/issues/comments, rest/issues/assignees, rest/collaborators/collaborators, rest/users/users, rest/repos/repos, rest/git/refs, and
 * graphql/reference/projects, repos and issues. That a label can be asked for by its name, and a commit by its number, is as it was known before.
 */
import { argumentsFor } from '../remote-paths.mjs';
import { hasOnly, isObject } from './write-rules.mjs';

export const PER_PAGE = 100;
/** The field of a Project that has the steps of the work. */
const STATUS = 'Status';

/** The body goes through the standard input: an argument can be read by every program of this computer. */
export function argumentsToSend(method, path) {
  const [api, flag, , ...rest] = argumentsFor(path);
  return [api, flag, method, ...rest.slice(0, -1), '--input', '-', path];
}

export function pathsIn(place) {
  const at = `repos/${place}`;
  return Object.freeze({
    me: 'user',
    person: (id) => `user/${id}`,
    repository: at,
    people: `${at}/assignees?per_page=${PER_PAGE}`,
    /**
     * Those who have a right on the repository, one page after the other, each with `permissions` (rest/collaborators/collaborators).
     * Only somebody who may write is answered. Who may write is picked from the answer: the page does not say what its filter holds.
     */
    writers: (page) => `${at}/collaborators?per_page=${PER_PAGE}&page=${page}`,
    canBeAssigned: (login) => `${at}/assignees/${encodeURIComponent(login)}`,
    label: (name) => `${at}/labels/${encodeURIComponent(name)}`,
    issues: `${at}/issues`,
    issue: (number) => `${at}/issues/${number}`,
    made: (login, since) => `${at}/issues?creator=${encodeURIComponent(login)}&state=all&sort=created&direction=desc&since=${since}&per_page=${PER_PAGE}`,
    comments: (number) => `${at}/issues/${number}/comments`,
    commentsSince: (number, since) => `${at}/issues/${number}/comments?since=${since}&per_page=${PER_PAGE}`,
    comment: (id) => `${at}/issues/comments/${id}`,
    refs: `${at}/git/refs`,
    branch: (name) => `${at}/git/ref/heads/${name}`,
    commit: (sha) => `${at}/git/commits/${sha}`,
    pull: (number) => `${at}/pulls/${number}`,
    /** The pull requests of one branch of this repository, open and closed, the newest first. */
    pullsOf: (branch) => `${at}/pulls?head=${encodeURIComponent(place.split('/')[0])}:${encodeURIComponent(branch)}&state=all&sort=created&direction=desc&per_page=10`,
    pullMerge: (number) => `${at}/pulls/${number}/merge`,
    /** As it is on the main branch of the platform: no `ref` is given. */
    file: (folder, name) => `${at}/contents/${folder}/${name}`,
    checks: (sha) => `${at}/commits/${sha}/check-runs?per_page=${PER_PAGE}`,
    status: (sha) => `${at}/commits/${sha}/status?per_page=${PER_PAGE}`,
  });
}

const FIELD = `field(name: "${STATUS}") { ... on ProjectV2SingleSelectField { id options { id name } } }`;
const BOARDS = `projectsV2(first: 100) { totalCount nodes { id title closed viewerCanUpdate ${FIELD} } }`;
/** The questions of GraphQL that only read. */
export const QUERIES = Object.freeze({
  item: `query Item($id: ID!) { node(id: $id) { ... on ProjectV2Item { id updatedAt project { id title closed viewerCanUpdate ${FIELD} } content { ... on Issue { number repository { nameWithOwner } } } fieldValueByName(name: "${STATUS}") { ... on ProjectV2ItemFieldSingleSelectValue { name } } } } }`,
  project: `query Project($id: ID!) { node(id: $id) { ... on ProjectV2 { id title closed viewerCanUpdate ${FIELD} } } }`,
  types: 'query Types($id: ID!) { node(id: $id) { ... on Repository { issueTypes(first: 100) { totalCount nodes { name isEnabled } } } } }',
  boards: `query Boards($id: ID!) { node(id: $id) { ... on Repository { ${BOARDS} owner { ... on ProjectV2Owner { ${BOARDS} } } } } }`,
  onProjects: 'query OnProjects($id: ID!) { node(id: $id) { ... on Issue { projectItems(first: 100, includeArchived: true) { totalCount nodes { id project { id title } } } } } }',
});
export const MUTATIONS = Object.freeze({
  addToProject: 'mutation AddToProject($project: ID!, $content: ID!) { addProjectV2ItemById(input: { projectId: $project, contentId: $content }) { item { id } } }',
  setStatus: 'mutation SetStatus($project: ID!, $item: ID!, $field: ID!, $option: String!) { updateProjectV2ItemFieldValue(input: { projectId: $project, itemId: $item, fieldId: $field, value: { singleSelectOptionId: $option } }) { projectV2Item { id } } }',
});

/* ------------------------------------------------------------ what a change may hold */

const matches = (pattern) => (value) => typeof value === 'string' && !value.includes('\n') && pattern.test(value);
export const isNumber = matches(/^[1-9]\d{0,14}$/);
export const isSha = matches(/^(?:[0-9a-f]{40}|[0-9a-f]{64})$/);
const isNode = matches(/^[A-Za-z0-9_=+/-]{1,200}$/);
const orNull = (fits) => (value) => value === null || fits(value);
/** No control character but a line end and a tab, and no half of a letter: it would come back as something else. */
const isClean = (value) => typeof value === 'string' && value.isWellFormed() && !/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/.test(value);
const isLongText = (value) => isClean(value) && value.length <= 65_536;
const isName = (value) => isClean(value) && /^\S(?:.*\S)?$/.test(value) && value.length <= 256;
const isIds = (value) => Array.isArray(value) && value.length <= 10 && value.every(isNumber) && new Set(value).size === value.length;
const isLabels = (value) => Array.isArray(value) && value.length <= 100 && value.every(isName) && new Set(value).size === value.length;
const fromTo = (fits, before = fits) => (value) => hasOnly(value, ['from', 'to']) && before(value.from) && fits(value.to);
const isNewProject = (value) => hasOnly(value, ['id', 'status']) && isNode(value.id) && orNull(isName)(value.status);
/** What the platform already holds is compared and never sent, so it may be of any form. */
const isAnyText = (value) => value === null || typeof value === 'string';

const FIELDS = { title: fromTo(isName, isAnyText), text: fromTo(isLongText, isAnyText), labels: fromTo(isLabels, Array.isArray) };
const WITH = {
  state: { item: orNull(isNode), from: isAnyText, to: isName },
  assignee: { from: isIds, to: isIds },
  comment: { text: (value) => isLongText(value) && value.trim() !== '' },
  close: { reason: (value) => ['completed', 'not_planned'].includes(value) },
  create: { title: isName, text: isLongText, project: orNull(isNewProject) },
  branch: { commit: isSha },
  commit: { commit: isSha, expected: orNull(isSha), base: orNull(isSha) },
};
/** What a change may leave out: absent is the same as null. */
const MAY = { create: { kind: orNull(isName), assignee: orNull(isNumber) } };
export const GITHUB_KINDS = Object.freeze([...Object.keys(WITH), 'fields']);

/** The number of the issue that a target names, or null. */
export function numberIn(target, place) {
  const start = `github:${place}#`;
  const number = typeof target === 'string' && target.startsWith(start) ? target.slice(start.length) : '';
  return isNumber(number) ? number : null;
}
const BRANCH = /^(?!.*\.\.)(?!.*\.(?:lock)?(?:\/|$))[A-Za-z0-9][A-Za-z0-9._-]*(?:\/[A-Za-z0-9][A-Za-z0-9._-]*)*$/;
export const isBranch = matches(BRANCH);

function isTargetOf(kind, target, place) {
  if (kind === 'create') return target === null;
  return kind === 'branch' || kind === 'commit' ? isBranch(target) && target.length <= 200 : numberIn(target, place) !== null;
}

/** Whether `with` and the target of a change are of the closed form of its kind. */
export function isGithubChange({ kind, place, target, with: given }) {
  if (!GITHUB_KINDS.includes(kind) || !isObject(given) || !isTargetOf(kind, target, place)) return false;
  if (kind === 'fields') return Object.keys(given).length > 0 && hasOnly(given, Object.keys(FIELDS)) && Object.entries(given).every(([name, value]) => FIELDS[name](value));
  const [rules, may] = [WITH[kind], MAY[kind] ?? {}];
  const isWhole = hasOnly(given, [...Object.keys(rules), ...Object.keys(may)]) && Object.entries(rules).every(([name, fits]) => Object.hasOwn(given, name) && fits(given[name]))
    && Object.entries(may).every(([name, fits]) => !Object.hasOwn(given, name) || fits(given[name]));
  // A new branch says where it starts, and one that is there already says where it is.
  return isWhole && (kind !== 'commit' || (given.expected === null) !== (given.base === null));
}

/** The branch of the delivery record, of every task (RECORD_BRANCH in plugins/emberdoor-delivery/lib/record-git.mjs). */
export const RECORD_BRANCH = 'emberdoor/delivery';
const ANSWER = matches(/^decisions\/(?!.*\.\.)[A-Za-z0-9][A-Za-z0-9._-]{0,62}\/[1-9]\d{0,5}\.json$/);
/** Where an answer goes, or null when the release or the number is none. */
export const pathOfAnswer = (release, number) => { const path = `decisions/${release}/${number}.json`; return ANSWER(path) ? path : null; };
/** The only thing that the app puts in the record: one new file, the answer of a person to a trial (ADR-0013, section 3). */
export const isOneAnswer = (changes) => changes.length === 1 && changes[0].status === 'A' && changes[0].mode === '100644' && ANSWER(changes[0].path);

/** Whether the name of a branch is one of this task: one of its parts is the key, or begins with the key and a hyphen (T31). */
export function carriesKey(branch, task) {
  const key = task.slice(task.indexOf('#') + 1);
  return key !== '' && branch.split('/').some((part) => part === key || part.startsWith(`${key}-`));
}
