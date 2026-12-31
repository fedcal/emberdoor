/**
 * Taking a task (screen E-09). Who has it is read from the platform before anything is planned; each change is prepared
 * by the one path for writing (slice W1) and shown, and sent only after a press, each with the question of the system.
 * A task of this computer changes only in its record. It also gives the fact `me`.
 */
import { createGithubCard } from '../../computer/tasks/github-card.mjs';
import { createGithubRead } from '../../computer/tasks/github-read.mjs';
import { createJiraProgram } from '../../computer/tasks/jira-program.mjs';
import { createMainBranchFile } from '../../computer/tasks/main-branch-file.mjs';
import { CommandError } from '../../core/command-error.mjs';
import { limited } from '../../core/limit.mjs';
import { plain } from '../../core/plain.mjs';
import { trackerOf } from '../../core/tasks/jira-task.mjs';
import { RULES_NAME, taskRulesOf, TRACKER_NAME } from '../../core/tasks/rules.mjs';
import { mapsOf } from '../../core/tasks/state-map.mjs';
import { stepOf } from '../../core/tasks/step-of.mjs';
import { allKept, withOwnNames } from '../../core/tasks/task.mjs';
import { isOpenWork, overLimit, TAKEN, takeOf } from '../../core/tasks/take.mjs';

/** A reading asks the platform, and it counts for the person. */
const SELDOM = { most: 10, within: 60_000 };
/** A list asks for the account for one task after the other. */
const STILL_MS = 2_000;
/** As long as the reason of a change may be (interface 2.2). */
const LONGEST_WHY = 100;

/** The account of this computer on the platform of a task; null where there is none to ask. It throws when it could not be read. */
function accountReader({ readers, clock }) {
  let last = null;
  return async (task) => {
    const { provider, place } = task.source;
    if (!Object.hasOwn(readers, provider)) return null;
    const serves = last?.place === place && clock() - last.at < STILL_MS;
    last = { place, at: clock(), answer: serves ? last.answer : readers[provider].abilities(place) };
    const answer = await last.answer;
    if (answer.state === 'not-read') throw new Error('the account could not be read');
    return answer.value.account;
  };
}

/** The tasks of this person that are open, without the one that is being taken; null when they are not all known. */
async function openWork(tasks, me, except) {
  const { tasks: entries, whole } = await tasks.store.entries();
  if (!whole) return null;
  const open = [];
  for (const { id } of entries) {
    if (id === except) continue;
    const facts = await tasks.facts.read(id).catch(() => null);
    if (!facts) return null;
    const { task } = facts;
    const mine = task.source.provider === 'local' || Boolean(me && task.fields.assignees.read?.includes(me.accountId));
    if (mine && isOpenWork(stepOf(facts).step)) open.push({ key: task.key, title: plain(task.fields.title.read ?? task.key) });
  }
  return open;
}

/** On Jira the state is read with the steps that it offers from there: only one of those can be asked for. */
async function freshOnJira(jira, task, { fields }) {
  const answer = await jira.transitions(task.id);
  if (answer.state === 'not-read') return { reason: answer.reason, detail: answer.detail ?? null };
  const { now, offered } = answer.value;
  const before = task.fields.state.read;
  return {
    offered, task: { ...task, fields: { ...task.fields, assignees: fields.assignees, state: { ...task.fields.state, read: now } } },
    moved: before === now ? null : { from: plain(before ?? ''), to: plain(now), isState: true },
  };
}

/**
 * The task as it is now: who has it and the state are read from the platform, the column of its card for one on a board.
 * `moved` says both columns when the card is not where the record has it.
 */
async function freshOf({ readers, card }, task) {
  const { provider } = task.source;
  const answer = await readers[provider].read(task.id);
  if (answer.state === 'not-read') return { reason: answer.reason, detail: answer.detail ?? null };
  if (provider === 'jira') return freshOnJira(readers.jira, task, answer.value);
  const { assignees, state } = answer.value.fields;
  const names = { ...task.names, ...answer.value.names };
  const fresh = (now) => ({ ...task, names, fields: { ...task.fields, assignees, state: now } });
  if (!task.source.projectItem) return { task: fresh(state), moved: null };
  // An earlier import kept the number of the card, which no write can name.
  if (/^\d+$/.test(task.source.projectItem)) return { state: 'old-card' };
  const column = await card(task);
  if (!column.ok) return { reason: column.reason };
  const [before, after] = [task.fields.state.read, column.value ?? state.read];
  // A record without a column holds the state of the issue, which is not one that a card can be moved from.
  return { task: fresh({ ...task.fields.state, read: after }), moved: before === after ? null : { from: plain(before ?? ''), to: plain(after ?? '') } };
}

/** What each change would send, in order; or why one of them cannot be prepared. */
async function preparedOf(writes, changes) {
  const made = [];
  for (const change of changes) {
    // Only the name of a rule: whether it goes without the dialog is said by the service of the rules, when it is sent.
    const answer = await writes.prepare({ ...change, because: 'taking' });
    if (answer.state !== 'ready') {
      if (answer.reason === 'already-so') continue;
      return { reason: answer.reason, detail: answer.detail ?? null, writeId: answer.writeId ?? null };
    }
    made.push({ change, preview: answer.preview });
  }
  return { made };
}

/** The project matches the states of one platform. Of a task of the other one nothing is matched. */
async function mapsNow({ mainBranchFile, delivery }, folder, provider) {
  const text = await delivery.text(folder);
  if (trackerOf(text) !== provider) return mapsOf({ found: { state: 'absent' }, delivery: null });
  return mapsOf({ found: await mainBranchFile.read(folder, TRACKER_NAME), delivery: text });
}

/** `limit` is null both when the group wrote none and when it could not be read; `limitRead` tells them apart. */
async function limitOf({ mainBranchFile, rulesOf }, folder) {
  const rules = rulesOf(await mainBranchFile.read(folder, RULES_NAME));
  return { limit: rules.limits.openTasksEach, limitRead: rules.wasRead };
}

async function accountOf(me, task) {
  try { return await me(task); } catch { return null; }
}

/** `{ view, plan }` for one task: the page's view, and what a press would send. */
async function lookAt(given, used, folder, { id, takeOver }) {
  const { tasks } = given;
  const none = (view) => ({ view, plan: null });
  const kept = await tasks.store.read(id);
  if (!kept) return none({ state: 'gone' });
  const isLocal = kept.source.provider === 'local';
  const fresh = isLocal ? { task: kept, moved: null } : await freshOf(used, kept);
  if (fresh.state) return none({ state: fresh.state });
  if (fresh.reason) return none({ state: 'unread', reason: fresh.reason, detail: fresh.detail ?? null });
  const me = await accountOf(used.me, kept);
  const planned = takeOf({ task: fresh.task, me, maps: isLocal ? null : await mapsNow(used, folder, kept.source.provider), takeOver, offered: fresh.offered });
  const holders = planned.holders.map((one) => plain(fresh.task.names?.[one] ?? one));
  const view = { state: planned.state, holders, moved: fresh.moved };
  if (!['ready', 'local'].includes(planned.state)) return none(view);
  const writes = await preparedOf(tasks.writes, planned.changes);
  if (!writes.made) return none({ ...view, state: 'refused', ...writes });
  // The platform had already all of it when the change was prepared.
  if (planned.changes.length > 0 && writes.made.length === 0) return none({ ...view, state: 'mine' });
  const [open, limit] = [await openWork(tasks, me, id), await limitOf(used, folder)];
  const rows = writes.made.flatMap(({ preview }) => preview.calls.map(({ what, before, after }) => ({ what, before: plain(before ?? ''), after: plain(after ?? '') })));
  return {
    view: { ...view, rows, open, ...limit, over: open !== null && overLimit(open.length, limit.limit), account: writes.made[0] ? plain(writes.made[0].preview.account) : null },
    plan: { id, task: fresh.task, made: writes.made },
  };
}

/** What the record says after a change that was done. */
const AFTER = Object.freeze({ assignee: (change) => ({ assignees: { read: [change.with.to].flat() } }), state: (change) => ({ state: { read: change.with.to } }) });

/** `called` are names of accounts as they were read just now, `{ [account]: name }`: they take the place of those of the record. */
async function keep({ tasks, tell }, id, fields, called = {}) {
  // The task was found just now, when who has it was read.
  const { notFoundSince: _, ...task } = await tasks.store.read(id);
  const next = { ...task, fields: { ...task.fields, ...Object.fromEntries(Object.entries(fields).map(([name, value]) => [name, { ...task.fields[name], ...value }])) } };
  // The change is on the platform by now, so the error does not say that nothing happened.
  try { allKept(await tasks.store.save([withOwnNames({ ...next, names: { ...task.names, ...called } })])); } catch (cause) { throw new CommandError('take-not-kept', { cause }); }
  tell('task');
  tell('tasks');
}

const isSamePeople = (some, others) => some !== null && [...some].sort().join() === [...others].sort().join();

/**
 * The write of a state does not look at who has the task, and the yes of the person was for who had it: it is read again.
 * Null when it is as expected, else why the state is not sent.
 */
async function holderMoved(reader, id, expected) {
  const answer = await reader.read(id);
  if (answer.state === 'not-read') return { reason: answer.reason, detail: answer.detail ?? null };
  return isSamePeople(answer.value.fields.assignees.read, expected) ? null : { reason: 'changed', detail: 'changed-by-another' };
}

/**
 * Somebody can take the task between that reading and the write, which does not look at who has it. So it is read once more
 * right after: `{ holders }` with their names when they are others, null when that could not be read, and nothing when all is as
 * it was. The state is written by then and stays: this only tells.
 */
async function holdersAfter(given, reader, id, expected) {
  const answer = await reader.read(id).catch(() => null);
  // Also of a reading in part: on Jira that is a task whose comments did not all come.
  const now = answer?.value?.fields.assignees.read ?? null;
  if (now === null) return { holders: null };
  if (isSamePeople(now, expected)) return {};
  const { names = {} } = answer.value;
  // What has to reach the person is who has it. A record that could not take it is put right by the next reading.
  await keep(given, id, { assignees: { read: now } }, names).catch(() => {});
  return { holders: now.map((one) => plain(names[one] ?? one)) };
}

/** Whether a rule let it leave without the dialog, however it ended. Calls that were all not sent did not leave. */
const wentByRule = ({ by, calls }) => by === 'rule' && !calls?.every(({ outcome }) => outcome === 'not-sent');

/**
 * One change after the other; after one that is not done, nothing else is sent. `left` is what was not, `alone` what a rule
 * let go without the dialog, `holders` is of holdersAfter. The outcome `not-kept` is only for what a rule let go: an error
 * would take the place of telling that.
 */
async function send(given, reader, { id, task, made }) {
  const done = [];
  let holders = task.fields.assignees.read;
  const alone = [];
  let after = {};
  const stopped = (outcome, more) => ({ outcome, done, alone, failed: made[done.length].change.kind, left: made.slice(done.length).map(({ change }) => change.kind), ...more });
  for (const { change, preview } of made) {
    const moved = change.kind === 'state' ? await holderMoved(reader, id, holders) : null;
    if (moved) return stopped('refused', moved);
    const result = await given.tasks.writes.send(preview.id);
    if (wentByRule(result)) alone.push(change.kind);
    if (result.outcome !== 'done') {
      const failed = result.calls?.find(({ outcome }) => outcome !== 'done');
      return stopped(result.outcome, { reason: failed?.reason ?? null, detail: failed?.detail ?? null, writeId: result.writeId });
    }
    done.push(change.kind);
    if (change.kind === 'assignee') holders = [change.with.to].flat();
    try { await keep(given, id, AFTER[change.kind](change), change.kind === 'assignee' ? { [holders[0]]: preview.account } : {}); } catch (error) {
      if (alone.length === 0) throw error;
      return { outcome: 'not-kept', done, alone, left: made.slice(done.length).map(({ change: next }) => next.kind) };
    }
    if (change.kind === 'state') after = await holdersAfter(given, reader, id, holders);
  }
  return { outcome: 'done', done, alone, ...after };
}

function createTaking(given, used) {
  /** What was last shown: `{ folder, id, task, made, over }`. */
  let shown = null;

  async function read(folder, request) {
    shown = null;
    const { view, plan } = await lookAt(given, used, folder, { id: String(request.id), takeOver: request.takeOver === true });
    shown = plan && { ...plan, folder, over: view.over };
    return view;
  }

  async function take(folder, { id, why = '' }) {
    if (shown?.folder !== folder || shown.id !== id) return { outcome: 'stale' };
    if (typeof why !== 'string' || why.length > LONGEST_WHY) throw new CommandError('unexpected');
    if (shown.over && !why.trim()) return { outcome: 'why' };
    const plan = shown;
    shown = null;
    if (plan.over) await given.tasks.history.add(plan.id, { what: 'over-limit', why: why.trim() });
    if (plan.task.source.provider !== 'local') return send(given, used.readers[plan.task.source.provider], plan);
    await keep(given, plan.id, { state: { read: TAKEN } });
    return { outcome: 'done', done: ['local'] };
  }

  return { read: limited(read, SELDOM), take };
}

export function commands(given, adapters = {}) {
  const { project, tasks } = given;
  const readers = { github: adapters.githubRead ?? createGithubRead(given), jira: adapters.jira ?? createJiraProgram(given) };
  const clock = adapters.clock ?? (() => performance.now());
  const used = {
    readers,
    card: adapters.card ?? createGithubCard(given),
    mainBranchFile: adapters.mainBranchFile ?? createMainBranchFile(given),
    delivery: adapters.delivery ?? given.delivery,
    rulesOf: adapters.rulesOf ?? taskRulesOf,
    me: accountReader({ readers, clock }),
  };
  tasks?.facts?.give('me', used.me);
  const taking = createTaking(given, used);
  return {
    'taskTake.read': async (request) => taking.read(project.seen(request), request),
    'taskTake.take': project.changing
      ? project.changing(async (request) => taking.take(project.seen(request), request))
      : async (request) => taking.take(project.seen(request), request),
    'taskTake.look': async (request) => {
      project.seen(request);
      const result = await tasks.writes.look(String(request.writeId));
      return { outcome: result.outcome };
    },
  };
}
