/**
 * GitHub as a `TaskPlatform` (interface 2.1), for the repository that the delivery file of the open project names, and
 * the boards of its owner. The person's own `gh` asks, with its own sign-in. Which questions exist is in
 * core/tasks/github-paths.mjs: all of them are a GET, so nothing is ever written there.
 *
 * `list` answers as the interface says and adds `rest`: what became of everything received, `next`, from where the
 * reading goes on when it is given back as `filter.from`, and `until`, when a limit of the platform ends. `rest.moved`
 * says that the list changed while it was read. `onPage`, `filter.known` and `filter.since` are as the interface says.
 */
import { answerOf, endsAll } from '../../core/remote-answer.mjs';
import { argumentsFor, isSameName } from '../../core/remote-paths.mjs';
import { commentOf, isRecent, sinceOf, sortItem, taskOfIssue, withComments } from '../../core/tasks/github-task.mjs';
import { cursorOf, hasNext, headersOf, LOGIN, pathsOf, placeOf, scopesMayRead, SIZES } from '../../core/tasks/github-paths.mjs';
import { CHANGE_KINDS, notRead, notShown, partial, readOk } from '../../core/tasks/platform.mjs';
import { ownProgram } from '../own-program.mjs';

const CALL_MS = 20_000;
/** For one reading of a list. What is left is read by going on from where it stopped. */
const MOST_CALLS = 1200;
/** Comments cost a call for each task that has them. After these, the others are said to be not read. */
const MOST_COMMENT_CALLS = 500;
const COMMENT_PAGES = 5;
/** Of 100 boards each. */
const BOARD_PAGES = 5;
/** Boards that are asked whether they hold items of the repository; the others stay where they are. */
const MOST_ASKED_BOARDS = 30;
/** Times in one reading that a page is read again because the list moved under it. */
const MOST_AGAIN = 3;
const TOO_LONG = 'ERR_CHILD_PROCESS_STDIO_MAXBUFFER';
const NOTHING = Object.freeze({ received: 0, drafts: 0, leftOut: 0, outside: 0, unseen: 0, duplicates: 0 });

const REASON = Object.freeze({ 'signed-out': 'not-signed-in', limit: 'too-many-requests', offline: 'no-network', unfinished: 'no-network', unreadable: 'unexpected-answer' });
const reasonOf = ({ state, missing }) => (state === 'no-access' ? (missing ? 'not-found-or-no-right' : 'no-right') : REASON[state]);
/** 410: a deleted issue, and also a version of the interface that is over. Only another question tells which. */
const WAS_THERE = /^HTTP\/[\d.]+ 410\b/;
const isAccountId =(id) => Number.isSafeInteger(id) && id > 0;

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
    if (answer.state !== 'read') return stop?.aborted && ended.code === null ? failed('stopped', { ends: true }) : failed(reasonOf(answer), { until: answer.until, ends: endsAll(answer), headers, wasThere: WAS_THERE.test(ended.stdout) });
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
      if (answer.body.map(commentOf).includes(null)) break;
      found.push(...answer.body);
      if (!hasNext(answer.headers.link)) return withComments(task, found, true);
    }
    return withComments(task, found, false);
  }
  return { ended: () => ended, read: async (task) => (task.unread.includes('comments') ? commentsOf(task) : task) };
}

/**
 * One page of the list. `entries` is everything received on it, so that whoever keeps them counts each one once:
 * `{ key, kind, task }`. A task outside the choice comes with its record, because one that is kept is updated.
 * `choice` are the tasks of the page that are in the choice, and `tasks` those of them that were not given before.
 * On a page that is read `again` what was given before is not a second copy: it is given, and not counted.
 */
async function sortPage(body, { toTask, comments, seen, known, again }) {
  const [choice, tasks, entries] = [[], [], []];
  const counts = { ...NOTHING };
  for (const one of body) {
    const { key = null, kind, task = null } = toTask(one);
    const before = key !== null && seen.has(key);
    if (before && !again) { counts.received += 1; counts.duplicates += 1; entries.push({ key, kind: 'duplicates', task: null }); continue; }
    if (key !== null) seen.add(key);
    const wanted = task && (kind === 'task' || known.has(task.id));
    const read = wanted ? await comments.read(task) : task;
    if (kind === 'task') choice.push(read);
    entries.push({ key, kind, task: read });
    if (before) continue;
    counts.received += 1;
    if (kind === 'task') tasks.push(read);
    else counts[kind] += 1;
  }
  return { choice, tasks, entries, counts };
}

const added = (one, other) => Object.fromEntries(Object.keys(NOTHING).map((name) => [name, one[name] + other[name]]));

/**
 * Whether something left the list, or entered it, before the place where the page before ended: what stands there now
 * is not the last one that was read. A list followed by a cursor cannot be asked for one place, and is not checked.
 */
async function movedAt(ask, path, cursor, lastRead) {
  if (lastRead === null || cursor.after || cursor.offset === 0) return { moved: false };
  const answer = await ask(path({ ...cursor, size: 1, offset: cursor.offset - 1 }));
  return answer.reason ? answer : { moved: answer.body[0]?.number !== lastRead };
}

/**
 * Whether a page of numbered pages holds nothing that was read, so that something may lie between: `high` is the last
 * number read. Issues are in the order of their making, so one that was read, or an older one, shows that nothing does.
 */
const isApart = (cursor, body, high) => high !== null && !cursor.after && cursor.offset > 0 && !body.some((one) => one?.number <= high);
const pageBefore = ({ after, ...cursor }) => ({ ...cursor, offset: Math.max(0, cursor.offset - cursor.size) });

/**
 * Reads page after page from `first`, until there is no other one or the platform, the person or a limit stops it.
 * `next` of a reading that was cut is the last page that was read, not the one after: what moved between them is read
 * again and not lost. `next.read` is the last number read. A list that moved while it was read is read again from the
 * page before, and so is the first page after a pause: each is taken only when it holds something already read, or one
 * page further back. When that is not enough the reading goes on to the end, is never `ok`, and `next` is a page from
 * which nothing is missing.
 */
async function readPages({ ask, path, first, resumed, toTask, comments, known, onPage, at }) {
  const [tasks, seen] = [[], new Set()];
  let counts = NOTHING;
  let cursor = first;
  let [last, lastRead, again, rereading, gap, high] = [null, null, 0, false, null, first.read ?? null];
  const restOf = (next, until) => ({ ...counts, next, until, ...(gap && { moved: true }) });
  // A reading that goes on and is refused at once still says from when it can.
  const cut = (reason, until) => (!last && !resumed ? notRead(reason) : { ...partial(tasks, at, reason), rest: restOf(gap ?? last ?? cursor, until) });
  for (;;) {
    const answer = await ask(path(cursor));
    if (answer.large) {
      const size = SIZES[SIZES.indexOf(cursor.size) + 1];
      if (size) { cursor = { ...cursor, size }; continue; }
    }
    if (answer.reason) return cut(answer.reason, answer.until);
    const now = await movedAt(ask, path, cursor, lastRead);
    if (now.reason) return cut(now.reason, now.until);
    if (now.moved && again < MOST_AGAIN) {
      [cursor, lastRead, again, rereading] = [last, null, again + 1, true];
      continue;
    }
    if (now.moved) gap ??= last;
    if ((rereading || (resumed && !last)) && isApart(cursor, answer.body, high)) {
      if (again < MOST_AGAIN) {
        [cursor, again, rereading] = [{ ...pageBefore(cursor), read: high }, again + 1, true];
        continue;
      }
      gap ??= { ...cursor, offset: 0 };
    }
    const page = await sortPage(answer.body, { toTask, comments, seen, known, again: rereading });
    // Kept with the page: where to begin if it could not be kept, or if the reading is cut after it.
    const from = high === null ? cursor : { ...cursor, read: high };
    const end = answer.body.at(-1)?.number ?? null;
    high = end === null ? high : Math.max(end, high ?? 0);
    [last, lastRead, rereading] = [high === null ? cursor : { ...cursor, read: high }, end, false];
    tasks.push(...page.tasks);
    counts = added(counts, page.counts);
    await onPage({ tasks: page.choice, read: tasks.length, entries: page.entries, from });
    const ended = comments.ended();
    if (ended) return cut(ended.reason, ended.until);
    cursor = cursorOf(answer.headers.link, cursor);
    if (cursor) continue;
    if (gap || hasNext(answer.headers.link)) return { ...partial(tasks, at, 'unexpected-answer'), rest: restOf(gap ?? last, null) };
    return { ...readOk(tasks, at), rest: restOf(null, null) };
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
    if (!after && hasNext(answer.headers.link)) return { boards, reason: 'unexpected-answer' };
    // A token without the scope can be given an empty list: that is not "there is no board".
    if (!after) return { boards, reason: boards.length === 0 && scopesMayRead(scopes) === false ? 'no-right' : null };
  }
  return { boards, reason: 'too-large' };
}

/**
 * All the boards of the owner, those that hold items of the repository first. A board that cannot be asked, or an
 * answer that does not say so, only stays further down.
 */
async function heldFirst(ask, paths, owner, repository, boards) {
  const holding = new Set();
  const ofHere = (item) => isSameName(String(item?.content?.repository_url), `https://api.github.com/repos/${repository}`);
  for (const { number } of boards.slice(0, MOST_ASKED_BOARDS)) {
    const answer = await ask(paths.holds(owner.type, owner.login, number, repository));
    if (answer.ends) break;
    if (!answer.reason && answer.body.some(ofHere)) holding.add(number);
  }
  return [...boards.filter(({ number }) => holding.has(number)), ...boards.filter(({ number }) => !holding.has(number))];
}

async function readPlaces({ ask, repository, at }) {
  const paths = pathsOf(repository);
  const owner = await ownerOf(ask, paths);
  if (owner.reason) return notRead(owner.reason);
  const { boards, reason } = await readBoards(ask, paths, owner);
  const ordered = await heldFirst(ask, paths, owner, repository, boards.filter(({ state }) => state !== 'closed'));
  const open = ordered.map(({ number, title }) => ({ id: `${repository}/projects/${number}`, name: title, kind: 'project' }));
  const places = [{ id: repository, name: repository, kind: 'issues' }, ...open];
  return reason ? partial(places, at, reason) : readOk(places, at);
}

/** How the items of a board are read: who owns it, and which of its fields is the status. */
async function boardList({ ask, repository, board, much, at, now }) {
  const paths = pathsOf(repository);
  const owner = await ownerOf(ask, paths);
  if (owner.reason) return { reason: owner.reason, until: owner.until };
  const fields = await ask(paths.fields(owner.type, owner.login, board));
  if (fields.reason) return { reason: boardsReason(fields), until: fields.until };
  const status = fields.body.find((one) => one?.name === 'Status' && one.data_type === 'single_select' && isAccountId(one.id))?.id ?? null;
  const toTask = (item) => {
    const { kind, issue, status: word, projectItem } = sortItem(item, { repository });
    const key = Number.isSafeInteger(item?.id) ? String(item.id) : null;
    if (kind !== 'task') return { key, kind: kind === 'left' ? 'leftOut' : kind === 'draft' ? 'drafts' : 'unseen' };
    const task = taskOfIssue(issue, { repository, at, status: word, projectItem });
    if (!task) return { key, kind: 'unseen' };
    return { key, kind: much === 'recent' && !isRecent(issue, now) ? 'outside' : 'task', task };
  };
  return { path: (cursor) => paths.items(owner.type, owner.login, board, status, cursor), toTask };
}

function issueList({ repository, much, at, now }) {
  const paths = pathsOf(repository);
  const toTask = (issue) => {
    const key = Number.isSafeInteger(issue?.number) ? String(issue.number) : null;
    if (issue?.pull_request) return { key, kind: 'leftOut' };
    const task = taskOfIssue(issue, { repository, at });
    if (!task) return { key, kind: 'unseen' };
    return { key, kind: much === 'recent' && !isRecent(issue, now) ? 'outside' : 'task', task };
  };
  return { path: (cursor) => paths.issues(cursor, much), toTask };
}

/** The date from which changes are asked: 90 days back, or further when something kept here was read before that. */
const reachingBack = (now, since) => [sinceOf(now), since].filter(Boolean).sort()[0];

async function readAbilities({ ask, repository, at }) {
  const answer = await ask(pathsOf(repository).user, (body) => isAccountId(body?.id) && LOGIN.test(body.login));
  if (answer.reason) return notRead(answer.reason);
  // Which rights a write needs is not asked here: it is not known, and never taken for granted.
  const can = Object.fromEntries(CHANGE_KINDS.map((kind) => [kind, 'not-known']));
  return readOk({ account: { provider: 'github', accountId: String(answer.body.id) }, can }, at);
}

/** The options of the field Status of a board, in their order; null when there is no such field, or no board. */
async function readStates({ reason, ask, repository, board }, at) {
  if (reason) return notRead(reason);
  if (!board) return readOk(null, at);
  const paths = pathsOf(repository);
  const owner = await ownerOf(ask, paths);
  if (owner.reason) return notRead(owner.reason);
  const fields = await ask(paths.fields(owner.type, owner.login, board));
  if (fields.reason) return notRead(boardsReason(fields));
  const field = fields.body.find((one) => one?.name === 'Status' && one.data_type === 'single_select');
  if (!field) return readOk(null, at);
  const names = Array.isArray(field.options) ? field.options.map((one) => one?.name?.raw) : [];
  return names.length > 0 && names.every((name) => typeof name === 'string' && name !== '') ? readOk([...new Set(names)], at) : notRead('unexpected-answer');
}

async function readList({ ask, repository, board }, { much, from, since, known, onPage, at, now }) {
  const list = board ? await boardList({ ask, repository, board, much, at, now }) : issueList({ repository, much, at, now });
  if (list.reason) return from ? { ...partial([], at, list.reason), rest: { ...NOTHING, next: from, until: list.until } } : notRead(list.reason);
  const first = from ?? { offset: 0, size: SIZES[0], since: !board && much === 'recent' ? reachingBack(now, since) : null };
  return readPages({ ...list, ask, first, resumed: from !== null, known: new Set(known), onPage, at, comments: createCommentReader({ ask, paths: pathsOf(repository) }) });
}

/** How many issues the search finds, or null when it did not say or did not finish. */
async function countOf(ask, path) {
  const answer = await ask(path, (body) => Number.isSafeInteger(body?.total_count));
  return answer.reason || answer.body.incomplete_results !== false || answer.body.total_count < 0 ? null : answer.body.total_count;
}

const isBody = (body) => typeof body === 'object' && body !== null;
/** Whether an answer is the issue that was asked for: one that was moved is answered with that of the other repository, under its number there. */
const isOf = ({ number, repository_url: url }, asked, repository) => String(number) === asked && isSameName(String(url).replace('https://api.github.com/repos/', ''), repository);

/** One issue, asked for directly: a search can lag. */
async function readIssue({ ask, repository }, number, at) {
  const paths = pathsOf(repository);
  const answer = await ask(paths.issue(number), isBody);
  const isGone = answer.reason === 'not-found-or-no-right' || answer.wasThere;
  if (answer.reason && !isGone) return notRead(answer.reason);
  if (isGone || !isOf(answer.body, number, repository)) {
    // An account that sees nothing of the repository gets the same answer for every issue, so the repository is asked too.
    const { body: found } = await ask(paths.repository, isBody);
    const isRenamed = found && !isSameName(String(found.full_name), repository);
    if (found && !isRenamed && found.has_issues !== false) return notShown();
    if (isGone || !isRenamed || String(answer.body.number) !== number) return notRead(answer.reason ?? 'not-found-or-no-right');
  }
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
    /** How many issues of the repository each choice has: null where it is not known. A board has no such count. */
    async count(place) {
      const opened = await openPlace(place);
      if (opened.reason || opened.board) return { recent: null, all: null };
      const paths = pathsOf(opened.repository);
      return { recent: await countOf(opened.ask, paths.count(opened.repository, sinceOf(now()))), all: await countOf(opened.ask, paths.count(opened.repository, null)) };
    },
    states: async (place) => readStates(await openPlace(place), atNow()),
    async list(place,{ much = 'recent', from = null, since = null, known = [] } = {}, onPage = () => {}, stop = null) {
      const opened = await openPlace(place, stop);
      return opened.reason ? notRead(opened.reason) : readList(opened, { much, from, since, known, onPage, at: atNow(), now: now() });
    },
    async read(id) {
      const [, repository, number] = /^github:([^#\n]+)#([1-9][0-9]{0,9})$/.exec(String(id)) ?? [];
      const opened = await openPlace(repository);
      return opened.reason ? notRead(opened.reason) : readIssue(opened, number, atNow());
    },
  });
}
