/**
 * GitHub as a `TaskPlatform` (interface 2.1), for the repository that the delivery file of the open project names, and
 * the boards of its owner. The person's own `gh` asks, with its own sign-in. Which questions exist is in
 * core/tasks/github-paths.mjs: all of them are a GET, so nothing is ever written there.
 *
 * `list` answers as the interface says and adds `rest`: what became of everything received, `next`, from where the
 * reading goes on when it is given back as `filter.from`, and `until`, when a limit of the platform ends.
 */
import { answerOf, endsAll } from '../../core/remote-answer.mjs';
import { argumentsFor, isSameName } from '../../core/remote-paths.mjs';
import { commentOf, isRecent, sinceOf, sortItem, taskOfIssue, withComments } from '../../core/tasks/github-task.mjs';
import { cursorOf, headersOf, LOGIN, pathsOf, placeOf, scopesMayRead, SIZES } from '../../core/tasks/github-paths.mjs';
import { CHANGE_KINDS, notRead, partial, readOk } from '../../core/tasks/platform.mjs';
import { ownProgram } from '../own-program.mjs';

const CALL_MS = 20_000;
/** For one reading of a list. What is left is read by going on from where it stopped. */
const MOST_CALLS = 1200;
/** Comments cost a call for each task that has them. After these, the others are said to be not read. */
const MOST_COMMENT_CALLS = 500;
const COMMENT_PAGES = 5;
/** Of 100 boards each. */
const BOARD_PAGES = 5;
const TOO_LONG = 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER';
const NOTHING = Object.freeze({ received: 0, drafts: 0, leftOut: 0, outside: 0, unseen: 0, duplicates: 0 });

const REASON = Object.freeze({ 'signed-out': 'not-signed-in', limit: 'too-many-requests', offline: 'no-network', unfinished: 'no-network', unreadable: 'unexpected-answer' });
const reasonOf = ({ state, missing }) => (state === 'no-access' ? (missing ? 'not-found-or-no-right' : 'no-right') : REASON[state]);
const isAccountId = (id) => Number.isSafeInteger(id) && id > 0;

/**
 * `ask(path)` answers `{ body, headers }` or `{ reason, until, ends, large }`. `good(body)` says whether the body has the
 * form that was expected.
 */
function createAsker({ start, now, stop }) {
  let calls = 0;
  return async function ask(path, good = Array.isArray) {
    const failed = (reason, more = {}) => ({ reason, until: null, ends: false, large: false, headers: {}, ...more });
    if (stop?.aborted) return failed('stopped', { ends: true });
    if (calls >= MOST_CALLS) return failed('too-large', { ends: true });
    calls += 1;
    const ended = await start(argumentsFor(path), { timeoutMs: CALL_MS, signal: stop });
    if (ended.code === null && ended.reason === TOO_LONG) return failed('too-large', { large: true });
    const answer = answerOf(ended, now());
    const headers = headersOf(ended.stdout);
    if (answer.state !== 'read') return stop?.aborted && ended.code === null ? failed('stopped', { ends: true }) : failed(reasonOf(answer), { until: answer.until, ends: endsAll(answer), headers });
    return good(answer.body) ? { body: answer.body, headers } : failed('unexpected-answer', { headers });
  };
}

/** Reads the comments of the tasks, as long as the platform and the budget of this reading allow. */
function createCommentReader({ ask, paths }) {
  let left = MOST_COMMENT_CALLS;
  let ended = null;
  async function commentsOf(task) {
    const found = [];
    for (let page = 1; page <= COMMENT_PAGES && left > 0 && !ended; page += 1) {
      left -= 1;
      const answer = await ask(paths.comments(Number(task.key), page));
      if (answer.reason) { if (answer.ends) ended = answer; break; }
      const comments = answer.body.map(commentOf);
      if (comments.includes(null)) break;
      found.push(...comments);
      if (!cursorOf(answer.headers.link, { offset: 0, size: 1, since: null })) return withComments(task, found, true);
    }
    return withComments(task, found, false);
  }
  return { ended: () => ended, read: async (task) => (task.unread.includes('comments') ? commentsOf(task) : task) };
}

/** One page of the list: the tasks it adds, and what became of everything in it. */
async function sortPage(entries, { toTask, comments, seen }) {
  const tasks = [];
  const counts = { ...NOTHING, received: entries.length };
  for (const entry of entries) {
    const { kind, task } = toTask(entry);
    if (kind !== 'task') counts[kind] += 1;
    else if (seen.has(task.id)) counts.duplicates += 1;
    else { seen.add(task.id); tasks.push(await comments.read(task)); }
  }
  return { tasks, counts };
}

const added = (one, other) => Object.fromEntries(Object.keys(NOTHING).map((name) => [name, one[name] + other[name]]));

/** Reads page after page from `first`, until there is no other one or the platform, the person or a limit stops it. */
async function readPages({ ask, path, first, resumed, toTask, comments, onPage, at }) {
  const tasks = [];
  const seen = new Set();
  let counts = NOTHING;
  let cursor = first;
  let pages = 0;
  // A reading that goes on and is refused at once still says from when it can.
  const cut = (reason, until) => (pages === 0 && !resumed ? notRead(reason) : { ...partial(tasks, at, reason), rest: { ...counts, next: cursor, until } });
  for (;;) {
    const answer = await ask(path(cursor));
    if (answer.large) {
      const size = SIZES[SIZES.indexOf(cursor.size) + 1];
      if (size) { cursor = { ...cursor, size }; continue; }
    }
    if (answer.reason) return cut(answer.reason, answer.until);
    const page = await sortPage(answer.body, { toTask, comments, seen });
    pages += 1;
    tasks.push(...page.tasks);
    counts = added(counts, page.counts);
    onPage(tasks.length);
    cursor = cursorOf(answer.headers.link, cursor);
    if (!cursor) return { ...readOk(tasks, at), rest: { ...counts, next: null, until: null } };
    const ended = comments.ended();
    if (ended) return cut(ended.reason, ended.until);
  }
}

/** The owner of the repository, who is who has its boards. */
async function ownerOf(ask, paths) {
  const answer = await ask(paths.repository, (body) => LOGIN.test(body?.owner?.login) && ['Organization', 'User'].includes(body.owner.type));
  return answer.reason ? answer : { type: answer.body.owner.type, login: answer.body.owner.login };
}

/** Why boards were not read: a token without the scope is told apart, so that the person can add it. */
const boardsReason = (answer) => (scopesMayRead(answer.headers['x-oauth-scopes']) === false ? 'no-right' : answer.reason);

const areBoards = (body) => Array.isArray(body) && body.every((one) => isAccountId(one?.number) && typeof one.title === 'string');

/** Every board of the owner, page after page. `reason` says why they are not all there; those that were read stay. */
async function readBoards(ask, paths, owner) {
  const boards = [];
  let after = null;
  let scopes;
  for (let page = 1; page <= BOARD_PAGES; page += 1) {
    const answer = await ask(paths.boards(owner.type, owner.login, after), areBoards);
    if (answer.reason) return { boards, reason: boardsReason(answer) };
    boards.push(...answer.body);
    scopes = answer.headers['x-oauth-scopes'];
    after = cursorOf(answer.headers.link, { offset: 0, size: 1, since: null })?.after ?? null;
    // A token without the scope can be given an empty list: that is not "there is no board".
    if (!after) return { boards, reason: boards.length === 0 && scopesMayRead(scopes) === false ? 'no-right' : null };
  }
  return { boards, reason: 'too-large' };
}

async function readPlaces({ ask, repository, at }) {
  const paths = pathsOf(repository);
  const owner = await ownerOf(ask, paths);
  if (owner.reason) return notRead(owner.reason);
  const { boards, reason } = await readBoards(ask, paths, owner);
  const open = boards.filter(({ state }) => state !== 'closed').map(({ number, title }) => ({ id: `${repository}/projects/${number}`, name: title, kind: 'project' }));
  const places = [{ id: repository, name: repository, kind: 'issues' }, ...open];
  return reason ? partial(places, at, reason) : readOk(places, at);
}

/** How the items of a board are read: who owns it, and which of its fields is the status. */
async function boardList({ ask, repository, board, much, at, now }) {
  const paths = pathsOf(repository);
  const owner = await ownerOf(ask, paths);
  if (owner.reason) return { reason: owner.reason };
  const fields = await ask(paths.fields(owner.type, owner.login, board));
  if (fields.reason) return { reason: boardsReason(fields) };
  const status = fields.body.find((one) => one?.name === 'Status' && one.data_type === 'single_select' && isAccountId(one.id))?.id ?? null;
  const toTask = (item) => {
    const { kind, issue, status: word, projectItem } = sortItem(item, { repository });
    if (kind !== 'task') return { kind: kind === 'left' ? 'leftOut' : kind === 'draft' ? 'drafts' : 'unseen' };
    const task = taskOfIssue(issue, { repository, at, status: word, projectItem });
    if (!task) return { kind: 'unseen' };
    return much === 'recent' && !isRecent(issue, now) ? { kind: 'outside' } : { kind: 'task', task };
  };
  return { path: (cursor) => paths.items(owner.type, owner.login, board, status, cursor), toTask };
}

function issueList({ repository, much, at }) {
  const paths = pathsOf(repository);
  const toTask = (issue) => {
    if (issue?.pull_request) return { kind: 'leftOut' };
    const task = taskOfIssue(issue, { repository, at });
    return task ? { kind: 'task', task } : { kind: 'unseen' };
  };
  return { path: (cursor) => paths.issues(cursor, much), toTask };
}

async function readAbilities({ ask, repository, at }) {
  const answer = await ask(pathsOf(repository).user, (body) => isAccountId(body?.id) && LOGIN.test(body.login));
  if (answer.reason) return notRead(answer.reason);
  // Which rights a write needs is not asked here: it is not known, and never taken for granted.
  const can = Object.fromEntries(CHANGE_KINDS.map((kind) => [kind, 'not-known']));
  return readOk({ account: { provider: 'github', accountId: String(answer.body.id) }, can }, at);
}

async function readList({ ask, repository, board }, { much, from, onPage, at, now }) {
  const list = board ? await boardList({ ask, repository, board, much, at, now }) : issueList({ repository, much, at });
  if (list.reason) return notRead(list.reason);
  const first = from ?? { offset: 0, size: SIZES[0], since: !board && much === 'recent' ? sinceOf(now) : null };
  return readPages({ ...list, ask, first, resumed: from !== null, onPage, at, comments: createCommentReader({ ask, paths: pathsOf(repository) }) });
}

/** One issue, asked for directly: a search can lag. */
async function readIssue({ ask, repository }, number, at) {
  const paths = pathsOf(repository);
  const answer = await ask(paths.issue(number), (body) => typeof body === 'object' && body !== null);
  if (answer.reason) return notRead(answer.reason);
  if (answer.body.pull_request) return notRead('not-found-or-no-right');
  const task = taskOfIssue(answer.body, { repository, at });
  return task ? readOk(await createCommentReader({ ask, paths }).read(task), at) : notRead('unexpected-answer');
}

/** `given` as the parts have it. `find` and `now` are for the tests. */
export function createGithubRead({ project, delivery, env, workbench }, { find = ownProgram, now = () => new Date() } = {}) {
  /** The repository of the open project and the program that asks, or why there is nobody to ask. */
  async function open(stop) {
    const folder = project.folder();
    const { state, repository } = folder ? await delivery.read(folder) : {};
    if (state !== 'found' || !repository) return { reason: 'not-found-or-no-right' };
    const start = await find('gh', { describe: workbench.describe, env, project: folder });
    if (!start) return { reason: 'program-missing' };
    return { repository, ask: createAsker({ start, now, stop }) };
  }
  const atNow = () => now().toISOString().replace(/\.\d{3}Z$/, 'Z');
  /** `place` is read only when it is of the repository of the open project. */
  async function openPlace(place, stop) {
    const wanted = placeOf(place);
    const opened = await open(stop);
    if (opened.reason) return opened;
    return wanted && isSameName(wanted.repository, opened.repository) ? { ...opened, board: wanted.board } : { reason: 'not-found-or-no-right' };
  }

  return Object.freeze({
    id: 'github',
    async abilities(place) {
      const opened = await openPlace(place);
      return opened.reason ? notRead(opened.reason) : readAbilities({ ...opened, at: atNow() });
    },
    async places() {
      const opened = await open();
      return opened.reason ? notRead(opened.reason) : readPlaces({ ...opened, at: atNow() });
    },
    async list(place, { much = 'recent', from = null } = {}, onPage = () => {}, stop = null) {
      const opened = await openPlace(place, stop);
      return opened.reason ? notRead(opened.reason) : readList(opened, { much, from, onPage, at: atNow(), now: now() });
    },
    async read(id) {
      const [, repository, number] = /^github:([^#\n]+)#([1-9][0-9]{0,9})$/.exec(String(id)) ?? [];
      const opened = await openPlace(repository);
      return opened.reason ? notRead(opened.reason) : readIssue(opened, number, atNow());
    },
  });
}
