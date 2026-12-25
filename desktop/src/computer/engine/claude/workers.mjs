/**
 * The agents at work, out of what the program says of its tasks
 * (https://code.claude.com/docs/en/agent-sdk/typescript, SDKTaskStartedMessage and those after it).
 *
 * A worker is a task of the kind `local_agent`. A command, a watch and what the program runs for itself (`ambient`) are
 * none. Its id is `task_id`, which its messages carry as `agent_id`; the name of its agent is `subagent_type`. Nothing is
 * taken from a description, a summary or a prompt: a model writes those, and one word in them has the form of a name.
 *
 * The same worker can start again under its id. Each run has a `run_id`, and those of one worker, compared as text, are in
 * the order in which the runs began: so an end that comes late is known to be of the earlier one.
 */
import { isName } from '../../../core/engine/events.mjs';

const WORKER = 'local_agent';
const LONGEST_TOOL = 100;
/** A worker is heard at least this often while it speaks. An event for each message would be many times as many. */
const EVERY_MS = 5_000;
const ENDS = Object.freeze({ completed: 'completed', failed: 'failed', stopped: 'stopped', killed: 'stopped' });

const toolOf = (name) => (isName(name) && name.length <= LONGEST_TOOL ? { tool: name } : {});
const blocksOf = (message, type) => (Array.isArray(message?.content) ? message.content.filter((one) => one?.type === type) : []);
const isStart = ({ task_type: type, subagent_type: agent, ambient }) => ambient !== true && (type === WORKER || (type === undefined && isName(agent)));

/** The runs of one worker, by what the program calls them, in the order in which they began. */
function createRuns() {
  let names = [];
  return {
    count: () => names.length,
    /** A new run. Without a name it is only the next one. */
    add(name = null) { names = [...names, name]; return names.length; },
    /** Which run a name is of: null when it began before the last one and nobody heard it begin. */
    of(name) {
      const at = names.indexOf(name);
      if (at >= 0) return at + 1;
      const last = names.findLast((one) => one !== null) ?? null;
      return last === null || name > last ? 'new' : null;
    },
  };
}

/** Who is there and in which run, and what is said of each. */
function createRoster({ say, now }) {
  /** By the id of the worker: `{ runs, agent, parent, call, isAtWork, isBehind, heardAt, tool }`. */
  const all = new Map();
  const shown = (id, { runs, agent, parent }, run = runs.count()) => ({ id, run, agent, parent });
  const change = (id, more) => all.set(id, { ...all.get(id), ...more });

  function start(id, { run_id: name, subagent_type: agent, parent_task_id: parent, tool_use_id: call, is_backgrounded: isBehind }) {
    const before = all.get(id);
    const runs = before?.runs ?? createRuns();
    runs.add(name);
    all.set(id, { runs, agent: isName(agent) ? agent : before?.agent ?? null, parent: all.has(parent) ? parent : before?.parent ?? null, call, isBehind: isBehind !== false, isAtWork: true, heardAt: now(), tool: null });
    say({ kind: 'worker-started', worker: shown(id, all.get(id)) });
  }
  /** Which run the message is of. One that nobody heard begin is told as new, and one that is late has a lower number. */
  function runOf(id, message) {
    const { runs } = all.get(id);
    if (message.run_id === undefined) return runs.count();
    const run = runs.of(message.run_id);
    if (run === 'new') { start(id, message); return runs.count(); }
    return run;
  }
  function busy(id, tool) {
    const one = all.get(id);
    if (!one.isAtWork) return;
    const time = now();
    if (one.tool === (tool ?? one.tool) && time - one.heardAt < EVERY_MS) return;
    change(id, { heardAt: time, tool: tool ?? one.tool });
    say({ kind: 'worker-busy', worker: shown(id, one), ...toolOf(tool) });
  }
  function end(id, status, message) {
    const one = all.get(id);
    const isNamed = message.run_id !== undefined;
    const run = runOf(id, message);
    if (run === null) return;
    // Told once for each run; a late end of an earlier run goes on to the port, which knows that it is one.
    if (run === one.runs.count()) { if (!all.get(id).isAtWork) return; change(id, { isAtWork: false }); }
    say({ kind: 'worker-ended', worker: shown(id, one, run), status: isNamed || one.runs.count() === 1 ? ENDS[status] ?? 'not-known' : 'not-known' });
  }
  return { all, start, change, runOf, busy, end, shown: (id) => shown(id, all.get(id)) };
}

/** What the program says of one of its tasks. */
function createTasks({ all, start, change, runOf, busy, end }) {
  return (message) => {
    const { subtype, task_id: id } = message;
    if (!isName(id)) return;
    if (subtype === 'task_started') {
      if (!isStart(message)) return;
      const known = all.get(id)?.runs.of(message.run_id);
      if (known === undefined || known === 'new' || message.run_id === undefined) start(id, message);
      return;
    }
    if (!all.has(id)) return;
    if (subtype === 'task_notification') end(id, message.status, message);
    if (subtype === 'task_updated') {
      const { status, is_backgrounded: isBehind } = message.patch ?? {};
      if (typeof isBehind === 'boolean') change(id, { isBehind });
      if (Object.hasOwn(ENDS, String(status))) end(id, status, message);
    }
    if (subtype === 'task_progress' && runOf(id, message) === all.get(id).runs.count()) busy(id, message.last_tool_name);
  };
}

export function createWorkers({ say, now = () => performance.now() }) {
  const roster = createRoster({ say, now });
  const { all, busy, end, shown } = roster;
  const hearTask = createTasks(roster);
  /** Which worker made a call, by the id of the call: a question names the call only. */
  const calls = new Map();
  /** What a worker says or does. The names of the tools are in the calls themselves. */
  function hearMessage({ agent_id: id, message }) {
    const uses = blocksOf(message, 'tool_use');
    for (const { id: call } of uses) if (typeof call === 'string') calls.set(call, isName(id) ? id : null);
    if (all.has(id)) busy(id, uses.at(-1)?.name);
  }
  /** A worker for which the conversation waits ends with the answer to the call that started it, and has no notice of its own. */
  function hearAnswers({ message, tool_use_result: result, parent_tool_use_id: parent }) {
    if ((parent ?? null) !== null) return;
    for (const { tool_use_id: call, is_error: isError } of blocksOf(message, 'tool_result')) {
      const [id, one] = [...all].find(([, { call: mine, isBehind, isAtWork }]) => mine === call && !isBehind && isAtWork) ?? [];
      if (one && result?.status !== 'async_launched') end(id, isError === true ? 'failed' : 'completed', { });
    }
  }
  /** It waits for the service, and tries again. */
  function hearWait({ subagent_retry: retry }) {
    if (isName(retry?.agent_id) && all.get(retry.agent_id)?.isAtWork) say({ kind: 'waiting-for-service', worker: shown(retry.agent_id) });
  }

  return Object.freeze({
    hear(message) {
      const { type, subtype } = message;
      if (type === 'system' && subtype === 'api_retry') say({ kind: 'waiting-for-service' });
      else if (type === 'system' && String(subtype).startsWith('task_')) hearTask(message);
      else if (type === 'assistant' || type === 'user') { hearMessage(message); if (type === 'user') hearAnswers(message); } else if (type === 'tool_progress') hearWait(message);
    },
    /** The worker that made this call, as an event names it, or null: the conversation itself made it, or nobody knows. */
    ofCall(call) { const id = calls.get(call) ?? null; return id !== null && all.has(id) ? shown(id) : null; },
  });
}
