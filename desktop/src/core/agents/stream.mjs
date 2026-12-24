/**
 * What the program prints, put into the app's own words. Each message is one of the types that Anthropic
 * documents for the Agent SDK (https://code.claude.com/docs/en/agent-sdk/typescript, read 2026-12-24 for
 * 2.1.358). `read` takes what is known and one message, and gives back what is known now and what to say:
 *
 *   { say: 'event', event }     something for the office
 *   { say: 'text', ... }        a text of the conversation: kept apart, never in an event
 *   { say: 'part', text }       a few more letters of the answer being written
 *   { say: 'about', agent, text }  what an agent was asked to do, in the words of who called it
 *   { say: 'ask', request }     a call that waits for a yes or a no; { say: 'withdrawn', id } when it no longer does
 *   { say: 'reply', id, ok, body }  the answer to something the app asked the program
 *   { say: 'started', mode, plugins, broken }  what the session says of itself at the first turn
 *   { say: 'mode', mode }       the permission mode changed
 *   { say: 'limit', until }     a limit of the plan is reached
 *   { say: 'turn', outcome, use }  a turn is over
 *   { say: 'unsupported', id }  the program asks for something this app does not do
 *
 * A type that is not known is nothing to say, because new versions add some.
 */
import { MAIN } from './office.mjs';

export const nothingKnown = () => Object.freeze({ agents: {}, trouble: null });

const KINDS_OF_TROUBLE = {
  rate_limit: 'limit', billing_error: 'limit', authentication_failed: 'sign-in', oauth_org_not_allowed: 'sign-in', account_on_hold: 'sign-in', cloud_credential_error: 'sign-in',
};
const ENDS = { completed: 'completed', failed: 'failed', stopped: 'stopped', killed: 'stopped' };
const TURNS = { error_max_budget_usd: 'budget', error_max_turns: 'turns' };
const event = (name, fields = {}) => ({ say: 'event', event: { event: name, ...fields } });
const about = (id) => (id === MAIN ? {} : { agent_id: id });
const blocks = (message) => (Array.isArray(message.message?.content) ? message.message.content.filter((b) => b !== null && typeof b === 'object') : []);
const textOf = (message) => (typeof message.message?.content === 'string' ? message.message.content : blocks(message).filter((b) => b.type === 'text').map((b) => b.text).join('\n'));
const nothing = (known) => [known, []];
/** The documentation gives the unit for the other fields of this kind, seconds, and not for this one. */
const moment = (value) => { if (!Number.isFinite(value)) return null; return value < 1e11 ? value * 1000 : value; };

/** Who a message is from. The number of the call that started the agent is the older way to say it. */
function whoIs(known, message) {
  if (message.agent_id) return message.agent_id;
  if (!message.parent_tool_use_id) return MAIN;
  return Object.values(known.agents).find((a) => a.call === message.parent_tool_use_id)?.id ?? null;
}

function assistant(known, message) {
  const who = whoIs(known, message);
  const trouble = who === MAIN && message.error ? message.error : known.trouble;
  if (who === null) return [{ ...known, trouble }, []];
  const text = textOf(message);
  const said = text === '' ? [] : [{ say: 'text', id: message.uuid, who, from: who, text, replaces: message.supersedes ?? [] }];
  const calls = blocks(message).filter((b) => b.type === 'tool_use').map((b) => event('PreToolUse', { ...about(who), tool_name: b.name, tool_use_id: b.id }));
  return [{ ...known, trouble }, [...said, ...calls]];
}

function user(known, message) {
  const who = whoIs(known, message);
  if (who === null) return nothing(known);
  const results = blocks(message).filter((b) => b.type === 'tool_result');
  const returned = results.map((b) => event(b.is_error === true ? 'PostToolUseFailure' : 'PostToolUse', { ...about(who), tool_use_id: b.tool_use_id }));
  // An agent that its caller waits for ends when the call does; one in the background says so itself.
  const waited = results.flatMap((b) => Object.values(known.agents).filter((a) => a.call === b.tool_use_id && !a.background).map((a) => [a, b.is_error === true ? 'failed' : 'completed']));
  const ended = waited.reduce(([k, out], [a, how]) => { const [next, more] = end(k, a.id, how); return [next, [...out, ...more]]; }, [known, []]);
  const text = who === MAIN ? '' : textOf(message);
  const asked = text === '' ? [] : [{ say: 'text', id: message.uuid, who, from: 'caller', text, replaces: [] }];
  return [ended[0], [...asked, ...returned, ...ended[1]]];
}

function end(known, id, outcome) {
  const agent = known.agents[id];
  if (!agent) return nothing(known);
  const { [id]: _gone, ...agents } = known.agents;
  return [{ ...known, agents }, [event('SubagentStop', { agent_id: id, agent_type: agent.type, outcome })]];
}

function started(known, message) {
  if (message.task_type !== 'local_agent' || message.ambient === true) return nothing(known);
  const id = message.task_id;
  // Depth 1 was called by the conversation. Deeper, the caller is named or it is not known.
  const parent = message.parent_task_id ?? (message.spawn_depth === 1 ? MAIN : undefined);
  const agents = { ...known.agents, [id]: { id, type: message.subagent_type, call: message.tool_use_id, background: message.is_backgrounded === true } };
  const description = typeof message.description === 'string' && message.description !== '' ? [{ say: 'about', agent: id, text: message.description }] : [];
  return [{ ...known, agents }, [event('SubagentStart', { agent_id: id, agent_type: message.subagent_type, parent_agent_id: parent }), ...description]];
}

function updated(known, { task_id: id, patch }) {
  const agent = known.agents[id];
  if (!agent || !patch) return nothing(known);
  if (ENDS[patch.status]) return end(known, id, ENDS[patch.status]);
  return patch.is_backgrounded === undefined ? nothing(known) : [{ ...known, agents: { ...known.agents, [id]: { ...agent, background: patch.is_backgrounded === true } } }, []];
}

/** The whole list of what goes on in the background: an agent that is no longer in it has ended, and how was not said. */
function background(known, { tasks }) {
  if (!Array.isArray(tasks)) return nothing(known);
  const going = new Set(tasks.map((t) => t?.task_id));
  return Object.values(known.agents).filter((a) => a.background && !going.has(a.id)).reduce(([k, out], a) => { const [next, more] = end(k, a.id, undefined); return [next, [...out, ...more]]; }, [known, []]);
}

const SYSTEM = {
  init: (known, m) => [known, [{ say: 'started', mode: m.permissionMode, plugins: (m.plugins ?? []).map((p) => p?.name), broken: (m.plugin_errors ?? []).map((e) => e?.plugin) }]],
  status: (known, m) => [known, m.permissionMode ? [{ say: 'mode', mode: m.permissionMode }] : []],
  task_started: started,
  task_updated: updated,
  task_notification: (known, m) => end(known, m.task_id, ENDS[m.status]),
  task_progress: (known, m) => [known, known.agents[m.task_id] ? [event('ToolProgress', { agent_id: m.task_id })] : []],
  background_tasks_changed: background,
  permission_denied: (known, m) => [known, [event('PermissionDenied', { agent_id: m.agent_id, tool_name: m.tool_name, tool_use_id: m.tool_use_id })]],
};

/** What the program counted: an estimate of its own, not a bill. Null when it did not say. */
export function useOf(message) {
  const models = Object.values(message.modelUsage ?? {});
  const add = (field) => models.reduce((sum, m) => sum + (Number.isFinite(m?.[field]) ? m[field] : 0), 0);
  const estimate = Number.isFinite(message.total_cost_usd) && message.total_cost_usd > 0 ? message.total_cost_usd : null;
  const tokens = models.length === 0 ? null : { input: add('inputTokens'), output: add('outputTokens'), cacheRead: add('cacheReadInputTokens'), cacheWrite: add('cacheCreationInputTokens') };
  return estimate === null && tokens === null ? null : { estimateUsd: estimate, tokens };
}

function result(known, message) {
  const interrupted = String(message.terminal_reason ?? '').startsWith('aborted');
  const wrong = message.is_error === true || message.subtype !== 'success';
  const outcome = interrupted ? 'stopped' : TURNS[message.subtype] ?? (wrong ? KINDS_OF_TROUBLE[known.trouble] ?? 'failed' : 'completed');
  return [{ ...known, trouble: null }, [event(outcome === 'completed' || outcome === 'stopped' ? 'Stop' : 'StopFailure', { outcome }), { say: 'turn', outcome, use: useOf(message) }]];
}

/** A call that waits for a person. `input` is kept whole: it goes back as it came. */
function control(known, message) {
  const { request, request_id: id } = message;
  // Anthropic's reference says to leave unanswered a dialog that the app never said it can draw.
  if (request?.subtype === 'request_user_dialog') return nothing(known);
  if (request?.subtype !== 'can_use_tool') return [known, [{ say: 'unsupported', id }]];
  const { tool_name: tool, input, agent_id: agent, decision_reason: reason, blocked_path: path } = request;
  return [known, [
    { say: 'ask', request: { id, tool, input: input ?? {}, call: request.tool_use_id, agent: agent ?? MAIN, reason: reason ?? null, path: path ?? null } },
    event('PermissionRequest', { agent_id: agent, tool_name: tool, tool_use_id: request.tool_use_id, waiting_for: 'permission' }),
  ]];
}

const TYPES = {
  assistant, user, result,
  system: (known, m) => (Object.hasOwn(SYSTEM, m.subtype ?? '') ? SYSTEM[m.subtype](known, m) : nothing(known)),
  stream_event: (known, m) => [known, m.event?.delta?.type === 'text_delta' && !m.parent_tool_use_id ? [{ say: 'part', text: String(m.event.delta.text) }] : []],
  tool_progress: (known, m) => { const who = whoIs(known, m); return [known, who === null || String(m.tool_use_id).startsWith('hook-') ? [] : [event('ToolProgress', { ...about(who), tool_name: m.tool_name, tool_use_id: m.tool_use_id })]]; },
  rate_limit_event: (known, m) => [known, m.rate_limit_info?.status === 'rejected' ? [{ say: 'limit', until: moment(m.rate_limit_info.resetsAt) }] : []],
  control_request: control,
  control_cancel_request: (known, m) => [known, [{ say: 'withdrawn', id: m.request_id }]],
  control_response: (known, m) => [known, [{ say: 'reply', id: m.response?.request_id, ok: m.response?.subtype === 'success', body: m.response?.response ?? {} }]],
};

export function read(known, message) {
  if (message === null || typeof message !== 'object' || !Object.hasOwn(TYPES, message.type ?? '')) return nothing(known);
  return TYPES[message.type](known, message);
}
