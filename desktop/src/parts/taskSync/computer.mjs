/**
 * One task read again, and what a person decides about its two sides (screen E-10, REQ-DESK-186, 198 and 199).
 *
 *   - A reading changes only what was read. What the person wrote stays, and where both changed nothing is chosen for them.
 *   - A choice is kept only when both values are still those that the person saw: the platform is read once more before.
 *   - The text that is not chosen goes to the history first. When it cannot be written there, nothing changes.
 *   - Nothing is sent but through the service of the writes, after a press and a dialog. Reading again by itself never sends.
 */
import { createDigest } from '../../computer/tasks/digest.mjs';
import { createGithubRead } from '../../computer/tasks/github-read.mjs';
import { createJiraProgram } from '../../computer/tasks/jira-program.mjs';
import { CommandError } from '../../core/command-error.mjs';
import { limited } from '../../core/limit.mjs';
import { stepTo } from '../../core/tasks/jira-task.mjs';
import { arrived, changedThere, chosen, dropped, namesAt } from '../../core/tasks/merge-fields.mjs';
import { keptWith } from '../../core/tasks/github-task.mjs';
import { notRead } from '../../core/tasks/platform.mjs';
import { createAgain } from './again.mjs';
import { canBeSent, changesOf, valuesDone } from './changes.mjs';

/** Each reading is a call that counts for the person. */
const SELDOM = { most: 20, within: 60_000 };
const { sha256 } = createDigest();
/** The two sides of a field as one word: the window gives it back with a choice, to say which values the person saw. */
const seenOf = ({ fields }, name) => sha256(JSON.stringify([name, fields[name]]));
const isUnknown = ({ calls }) => calls.some(({ outcome }) => outcome === 'unknown');

/** The records of the tasks, as this part changes them. */
function createKeeping({ project, tasks }) {
  async function read(id) {
    const task = await tasks.store.read(id);
    if (!task) throw new CommandError('unexpected');
    return task;
  }
  /** The store writes in the project that is open, so it is asked for in the same breath. */
  async function save(request, task) {
    project.seen(request);
    const { refused } = await tasks.store.save([task]).catch((cause) => { throw cause instanceof CommandError ? cause : new CommandError('sync-not-kept', { cause }); });
    if (refused.length > 0) throw new CommandError('sync-not-kept');
  }
  /** What was not chosen, one line for each field. Trying again writes the same line, not a second one. */
  async function tell(task, told) {
    for (const one of told) {
      await tasks.history.add(task.id, { what: 'choice', id: `choice-${seenOf(task, one.field)}`, ...one }).catch((cause) => { throw new CommandError('sync-not-kept', { cause }); });
    }
  }
  /** Writes since when the task is not found, the first time only, and answers whether it did. An import that found it meanwhile is right. */
  async function lost(request, start, at) {
    const task = await read(request.id);
    if (task.notFoundSince || task.readAt !== start.readAt) return false;
    await save(request, { ...task, notFoundSince: at });
    return true;
  }
  return { read, save, tell, lost };
}

/** Reads one task from its platform, and remembers how it went while the app is open. */
function createReader({ given, platforms, keeping, again, now }) {
  const { project, tell } = given;
  const lastOf = new Map();
  const silent = new Map();
  const placeOf = (request) => `${request.project}\n${request.id}`;
  const time = () => now().toISOString().replace(/\.\d{3}Z$/, 'Z');

  /** `silent` is when a platform first gave no answer, as far as this run of the app has seen. */
  function noted(request, provider, answer, changed) {
    const isSilent = answer.state === 'not-read' && answer.reason === 'no-network';
    const wasSilent = silent.has(provider);
    if (isSilent && !wasSilent) silent.set(provider, time());
    if (!isSilent) silent.delete(provider);
    lastOf.set(placeOf(request), { state: answer.state, reason: answer.reason ?? null, detail: answer.detail ?? null, at: time(), changed, isBack: wasSilent && !isSilent });
  }

  /** The answer of the platform. What it said is in the record by then, beside what the person wrote. */
  async function read(request) {
    const start = await keeping.read(request.id);
    const { provider } = start.source;
    const platform = platforms[provider];
    if (!platform) throw new CommandError('unexpected');
    const left = project.left();
    const given = await platform.read(request.id);
    // A record of another task would take the place of that one.
    const answer = given.state === 'ok' && given.value.id !== request.id ? notRead('unexpected-answer') : given;
    project.seen(request);
    if (answer.state === 'not-read') {
      if (answer.notShown && await keeping.lost(request, start, time())) tell('task');
      noted(request, provider, answer, []);
      if (answer.reason === 'no-network') again.later(() => read(request).then(() => tell('taskSync'), () => {}), left);
      return answer;
    }
    again.stop();
    // Read here only now: an import may have changed it while the platform was asked.
    const before = await keeping.read(request.id);
    const after = keptWith(before, answer.value);
    await keeping.save(request, after);
    noted(request, provider, answer, changedThere(before, after));
    tell('task');
    return answer;
  }
  return { read, about: (request, provider) => ({ last: lastOf.get(placeOf(request)) ?? null, silentSince: silent.get(provider) ?? null, isTrying: again.isWaiting() }) };
}

/** What the page shows, all of it from one reading of the record. */
function viewOf(task) {
  const { source: { provider, projectItem }, fields, names = {}, readAt, notFoundSince = null } = task;
  const side = (name) => ({ name, base: fields[name].base ?? null, mine: fields[name].mine, read: fields[name].read, seen: seenOf(task, name) });
  return {
    state: 'read', provider, readAt, notFoundSince, names, onBoard: projectItem !== null,
    conflicts: namesAt(task, 'conflict').map(side), unknown: namesAt(task, 'not-known').map(side),
    toSend: namesAt(task, 'to-send').map((name) => ({ ...side(name), canBeSent: canBeSent(task, name) })),
  };
}

const no = (reason, detail) => ({ state: 'no', reason, ...(detail ? { detail } : {}) });

/** The change as the writer takes it: `{ change }`, or why it cannot go. Only a state of Jira needs more, the step that Jira offers for it now. */
async function wholeOf(change, platforms) {
  if (change.kind !== 'state' || !change.target.startsWith('jira:')) return { change };
  const answer = await platforms.jira.transitions(change.target);
  if (answer.state === 'not-read') return { refusal: no(answer.reason, answer.detail) };
  const { now, offered } = answer.value;
  const { from, to } = change.with;
  if (now === to) return { refusal: no('already-so') };
  if (now !== from) return { refusal: no('changed', 'changed-by-another') };
  const { step, why } = stepTo(to, offered);
  return why ? { refusal: no('not-allowed', why) } : { change: { ...change, with: { transition: step.id, from, to } } };
}

/** The first thing that is to be sent, ready to be shown. Nothing is sent by it. */
async function firstOf(first, { platforms, writes }) {
  const { refusal, change } = await wholeOf(first, platforms);
  return refusal ?? writes.prepare(change);
}

/** Sends what is to be sent, one change at a time, and notes here what arrived. */
function createSending({ given: { project, tasks, tell }, platforms, keeping, reader }) {
  /** The last preview of each task: what is sent is what was shown last. */
  const shown = new Map();
  /** The open writes of this task, or null when nobody can tell. */
  async function openOf(id) {
    const { state, writes } = await tasks.writes.open();
    return state === 'ok' ? writes.filter(({ task }) => task === id).map((write) => ({ ...write, isUnknown: isUnknown(write) })) : null;
  }
  async function ownWrite({ id, write }) {
    if (!(await openOf(id))?.some(({ writeId }) => writeId === write)) throw new CommandError('unexpected');
    return write;
  }
  /** Whether what arrived is in the record too. When it is not, the next reading puts it there. */
  async function note(request, values, calls) {
    if (!values) return reader.read(request).then(({ state }) => state === 'ok', () => false);
    const done = valuesDone(values, calls);
    if (Object.keys(done).length === 0) return true;
    try { await keeping.save(request, arrived(await keeping.read(request.id), done)); return true; } catch { return false; }
  }
  return {
    openOf,
    async prepare(request) {
      const [first] = request.write ? [] : changesOf(await keeping.read(request.id));
      if (!request.write && !first) throw new CommandError('unexpected');
      const prepared = request.write ? await tasks.writes.resume(await ownWrite(request)) : await firstOf(first.change, { platforms, writes: tasks.writes });
      project.seen(request);
      if (prepared.state === 'ready') shown.set(request.id, { preview: prepared.preview.id, values: first?.values ?? null });
      return prepared;
    },
    async send(request) {
      const { preview, values } = shown.get(request.id) ?? {};
      if (!preview || preview !== request.preview) throw new CommandError('unexpected');
      const result = await tasks.writes.send(preview);
      const isDone = result.calls.some(({ outcome }) => outcome === 'done');
      const isNoted = isDone ? await note(request, values, result.calls) : true;
      tell('task');
      return { ...result, isNoted };
    },
    async look(request) {
      const result = await tasks.writes.look(await ownWrite(request));
      if (!isUnknown(result)) await reader.read(request).catch(() => {});
      return result;
    },
    letGo: async (request) => ({ answer: await tasks.writes.letGo(await ownWrite(request)) }),
  };
}

const isChoice = (one) => typeof one?.name === 'string' && typeof one.keep === 'string' && typeof one.seen === 'string' && (one.own === undefined || typeof one.own === 'string');

/** The two decisions of a person: which side of each conflict stays, and that a change is not wanted any more. */
function createDeciding({ given: { project, tell, askToConfirm }, keeping, reader }) {
  return {
    async choose(request) {
      const { choices } = request;
      if (!Array.isArray(choices) || !choices.every(isChoice)) throw new CommandError('unexpected');
      const answer = await reader.read(request);
      if (answer.state === 'not-read') return { state: 'not-read', reason: answer.reason, ...(answer.detail ? { detail: answer.detail } : {}) };
      const task = await keeping.read(request.id);
      if (choices.some(({ name }) => !Object.hasOwn(task.fields, name))) throw new CommandError('unexpected');
      const { told = [], task: next, ...ended } = chosen(task, choices.map((one) => ({ ...one, seen: one.seen === seenOf(task, one.name) ? task.fields[one.name] : null })));
      if (ended.state !== 'chosen') return ended;
      project.seen(request);
      await keeping.tell(task, told);
      await keeping.save(request, next);
      tell('task');
      return { ...ended, toSend: changesOf(next).length > 0 };
    },
    async drop(request) {
      const { id, name, seen } = request;
      const before = await keeping.read(id);
      if (!Object.hasOwn(before.fields, name) || seenOf(before, name) !== seen) return { state: 'changed' };
      const line = [`confirm.taskSync.field.${name}`, { mine: [before.fields[name].mine ?? ''].flat().join(', ') }];
      if (!await askToConfirm({ title: ['confirm.taskSync.drop.title'], lines: [line, ['confirm.taskSync.drop.explain']], button: ['confirm.taskSync.drop.button'] })) return { state: 'cancelled' };
      project.seen(request);
      const task = await keeping.read(id);
      if (seenOf(task, name) !== seen) return { state: 'changed' };
      const { told, task: next } = dropped(task, name);
      await keeping.tell(task, [told]);
      await keeping.save(request, next);
      tell('task');
      return { state: 'dropped' };
    },
  };
}

export function commands(given, { platforms = { github: createGithubRead(given), jira: createJiraProgram(given) }, again = createAgain(), now = () => new Date() } = {}) {
  const { project } = given;
  const keeping = createKeeping(given);
  const reader = createReader({ given, platforms, keeping, again, now });
  const sending = createSending({ given, platforms, keeping, reader });
  const deciding = createDeciding({ given, keeping, reader });

  async function view(request) {
    const task = await given.tasks.store.read(request.id);
    if (!task) return { state: 'gone' };
    const { provider } = task.source;
    if (provider === 'local') return { state: 'local' };
    if (!platforms[provider]) return { state: 'no-way', provider, readAt: task.readAt };
    const writes = await sending.openOf(request.id);
    project.seen(request);
    return { ...viewOf(task), ...reader.about(request, provider), writes };
  }
  /** About the project and the task that the page shows. */
  const about = (act) => async (request) => { project.seen(request); if (typeof request.id !== 'string') throw new CommandError('unexpected'); return act(request); };
  const reading = limited(reader.read, SELDOM);
  return {
    'taskSync.state': about(view),
    'taskSync.read': about(async (request) => { await reading(request); return view(request); }),
    'taskSync.choose': project.changing(about(limited(deciding.choose, SELDOM))),
    'taskSync.drop': project.changing(about(deciding.drop)),
    'taskSync.prepare': about(limited(sending.prepare, SELDOM)),
    'taskSync.send': about(sending.send),
    'taskSync.look': about(limited(sending.look, SELDOM)),
    'taskSync.letGo': about(sending.letGo),
  };
}
