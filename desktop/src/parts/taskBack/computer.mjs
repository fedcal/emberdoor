/**
 * Pausing, going on, cancelling and opening again a cancelled task (screen E-29). What can be done is worked out from the facts
 * of the task, again at each press: the window only names a way and a reason. Each write goes through the one path (slice W1),
 * the state before the comment, so that a comment is never sent for a state that did not change. It is the same on GitHub and on Jira,
 * where a state is reached only by a step that Jira offers now for that task.
 *
 * A write whose end nobody knows is in the panel `taskSync`, with every other one of the task.
 */
import { randomUUID } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { createJiraProgram } from '../../computer/tasks/jira-program.mjs';
import { createMainBranchFile } from '../../computer/tasks/main-branch-file.mjs';
import { CommandError } from '../../core/command-error.mjs';
import { limited } from '../../core/limit.mjs';
import { plain } from '../../core/plain.mjs';
import { changeFor, commentWith, isHalf, isStale, lastArrived, leftAfter, mergesIn, NEEDS_REASON, pausedFrom, WAY_BACK, waysOf, whyNotReason, writesState } from '../../core/tasks/back.mjs';
import { trackerOf } from '../../core/tasks/jira-task.mjs';
import { TRACKER_NAME } from '../../core/tasks/rules.mjs';
import { mapsOf } from '../../core/tasks/state-map.mjs';
import { stepOf } from '../../core/tasks/step-of.mjs';
import { visibleText } from '../../core/tasks/suspect-text.mjs';
import { stepChange } from '../../core/tasks/take.mjs';
import { allKept } from '../../core/tasks/task.mjs';

/** Preparing asks the platform, and it counts for the person. */
const SELDOM = { most: 10, within: 60_000 };

/** The project matches the states of one platform. Those say nothing of a task of the other one, even under the same name. */
async function mapsNow({ delivery }, mainBranchFile, folder, { source: { provider } }) {
  const text = await delivery.text(folder);
  if (trackerOf(text) !== provider) return mapsOf({ found: { state: 'absent' }, delivery: null });
  return mapsOf({ found: await mainBranchFile.read(folder, TRACKER_NAME), delivery: text });
}

/** Everything about one task, read now; null when the app does not have it. */
async function situation(given, mainBranchFile, folder, id) {
  const { tasks } = given;
  const facts = await tasks.facts.read(id, { fresh: true });
  if (!facts) return null;
  const { task } = facts;
  const step = stepOf(facts);
  const state = task.fields.state.read;
  // The open writes first: one that ends in between is then in the history.
  const open = await tasks.writes.open();
  const history = await tasks.history.read(id);
  const line = lastArrived(history.entries, state);
  const found = waysOf({ ...facts, merges: mergesIn(id, history, open) }, step);
  const maps = found.can.some(writesState) ? await mapsNow(given, mainBranchFile, folder, task) : null;
  const looked = found.can.map((way) => ({ way, ...(writesState(way) ? changeFor(way, { task, maps, from: pausedFrom(line, state), at: step.at }) : { state: 'ready' }) }));
  return {
    facts, task, step, unsure: found.unsure, half: isHalf(line, state) ? line : null,
    can: looked.filter((one) => one.state === 'ready'),
    cannot: [...looked.filter((one) => one.state !== 'ready').map(({ way, state: why }) => ({ way, why })), ...found.cannot],
  };
}

const viewOf = ({ facts, step, unsure, half, can, cannot }) => ({
  state: 'read', step: step.step, unsure, cannot, ...(isStale(facts) ? { stale: true } : {}), version: facts.analysis?.version ?? null,
  half: half && { way: half.way, why: half.why },
  can: can.map(({ way, from, to }) => ({ way, ...(writesState(way) ? { from: from === null ? '' : plain(from), to: plain(to) } : {}) })),
});

const refused = (reason, detail = null) => ({ refused: { state: 'refused', reason, detail } });

/**
 * The ways with the change that the chosen one sends: `{ can }`, or `{ refused }`. Only Jira is asked something: which step leads
 * there now. No other one is tried.
 */
async function withStep(jira, { task, can }, way) {
  const one = can.find((found) => found.way === way);
  if (task.source.provider !== 'jira' || !one || !writesState(way)) return { can };
  const answer = await jira.transitions(task.id);
  if (answer.state === 'not-read') return refused(answer.reason, answer.detail);
  const { now, offered } = answer.value;
  if (now === one.to) return refused('already-so');
  if (now !== one.from) return refused('changed', 'changed-by-another');
  const { state, changes } = stepChange(task, one.to, offered);
  return state ? refused('not-allowed', state) : { can: [{ ...one, change: changes[0] }] };
}

/** The changes of one press, in the order in which they are sent, and the line that tells them. */
function planOf({ task, can, half }, way, reason) {
  if (way === 'rest') {
    if (!half) throw new CommandError('unexpected');
    return { line: { ...half, left: ['comment'] }, changes: [commentWith(task, half.why)] };
  }
  const one = writesState(way) ? can.find((found) => found.way === way) : null;
  if (!one) throw new CommandError('unexpected');
  const why = NEEDS_REASON.includes(way) ? reason.trim() : null;
  const changes = [one.change, ...(why === null ? [] : [commentWith(task, why)])];
  return { line: { what: WAY_BACK, id: `${WAY_BACK}:${randomUUID()}`, way, why, from: one.from, to: one.to, left: changes.map(({ kind }) => kind) }, changes };
}

/** Whether what was shown is still what this press would do. The facts may have changed while it was on the page. */
function isStillSo({ task, can, half }, { way, state, line, one }) {
  if (task.fields.state.read !== state) return false;
  if (way === 'rest') return half?.id === line.id;
  return isDeepStrictEqual(can.find((found) => found.way === way), one);
}

/** What each change would send, in order: `{ made }`, or why one of them cannot be prepared. */
async function preparedOf(writes, changes) {
  const made = [];
  for (const change of changes) {
    const answer = await writes.prepare(change);
    if (answer.state !== 'ready') return { refused: { state: 'refused', reason: answer.reason, detail: answer.detail ?? null } };
    made.push({ change, preview: answer.preview });
  }
  return { made };
}
/** The reason is given to its end: it is what everybody will read there. */
const rowsOf = (made) => made.flatMap(({ preview }) => preview.calls.map(({ what, before, after }) => ({ what, before: plain(before ?? ''), after: what === 'comment' ? visibleText(after) : plain(after ?? '') })));

/** The state is on the platform by now, so the error does not say that nothing happened. */
async function keep({ store }, id, state) {
  const { notFoundSince: _, ...task } = await store.read(id);
  try { allKept(await store.save([{ ...task, fields: { ...task.fields, state: { ...task.fields.state, read: state } } }])); } catch (cause) { throw new CommandError('back-not-kept', { cause }); }
}

/** One after the other; after one that is not done nothing else is sent. `isStill` is asked again after the first yes: what comes after it follows from it. */
async function sendAll({ tasks, tell }, { id, line, made }, isStill) {
  const done = [];
  let { left } = line;
  try {
    for (const { change: { kind, with: { to } }, preview } of made) {
      const result = await tasks.writes.send(preview.id, done.length === 0 ? { stillAllowed: isStill } : {});
      left = leftAfter(left, kind, result.outcome);
      if (result.outcome === 'done' && kind === 'state') await keep(tasks, id, to);
      const isNothing = kind === 'state' && ['cancelled', 'refused'].includes(result.outcome);
      await tasks.history.add(id, { ...line, left, ...(isNothing ? { ended: true } : {}) });
      if (result.outcome !== 'done') {
        const failed = result.calls?.find(({ outcome }) => outcome !== 'done');
        return { outcome: result.outcome, done, left: made.slice(done.length).map(({ change }) => change.kind), reason: failed?.reason ?? null, detail: failed?.detail ?? null };
      }
      done.push(kind);
    }
    return { outcome: 'done', done, left: [] };
  } finally { tell('task'); tell('tasks'); }
}

function createGoing(given, { mainBranchFile, jira }) {
  const { project, tasks, tell } = given;
  /** What was last shown: `{ folder, id, way, one, state, line, made }`: `one` is the way as it was found. */
  let shown = null;
  const now = (folder, id) => situation(given, mainBranchFile, folder, id);

  async function prepare(folder, { id, way, reason }) {
    shown = null;
    const problem = NEEDS_REASON.includes(way) ? whyNotReason(reason) : null;
    if (problem) return { state: 'reason', problem };
    const found = await now(folder, id);
    if (!found) return { state: 'gone' };
    const steps = await withStep(jira, found, way);
    if (steps.refused) return steps.refused;
    const { line, changes } = planOf({ ...found, ...steps }, way, reason);
    const ready = await preparedOf(tasks.writes, changes);
    if (ready.refused) return ready.refused;
    const { made } = ready;
    shown = { folder, id, way, one: found.can.find((each) => each.way === way), state: found.task.fields.state.read, line, made };
    return { state: 'ready', way, rows: rowsOf(made), account: plain(made[0].preview.account) };
  }

  async function send(folder, { id }) {
    if (shown?.folder !== folder || shown.id !== id) return { outcome: 'stale' };
    const plan = shown;
    shown = null;
    // Read of the open project, which can be another copy of the same repository by then.
    const isOpen = () => project.folder() === folder;
    const isStill = async (line) => { const found = isOpen() ? await now(folder, id) : null; return found !== null && isOpen() && isStillSo(found, { ...plan, line }); };
    if (!await isStill(plan.line)) return { outcome: 'stale' };
    // Before anything leaves, so that the reason is there whatever happens next.
    await tasks.history.add(id, plan.line);
    return sendAll(given, plan, () => isStill(plan.line));
  }

  return {
    prepare, send,
    async read(folder, { id }) { const found = await now(folder, id); return found ? viewOf(found) : { state: 'gone' }; },
    /** The comment is not wanted any more. The reason stays in the history. */
    async leave(folder, { id }) {
      const found = await now(folder, id);
      if (!found?.half) throw new CommandError('unexpected');
      await tasks.history.add(id, { ...found.half, left: [] });
      tell('task');
      return {};
    },
  };
}

export function commands(given, { mainBranchFile = createMainBranchFile(given), jira = createJiraProgram(given) } = {}) {
  const { project } = given;
  const going = createGoing(given, { mainBranchFile, jira });
  const about = (act) => async (request) => { const folder = project.seen(request); if (typeof request.id !== 'string') throw new CommandError('unexpected'); return act(folder, request); };
  const changing = project.changing ?? ((act) => act);
  return {
    'taskBack.read': about(going.read),
    'taskBack.prepare': about(limited(going.prepare, SELDOM)),
    'taskBack.send': changing(about(going.send)),
    'taskBack.leave': changing(about(going.leave)),
  };
}
