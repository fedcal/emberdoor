/**
 * What the panels say about one session: which gate stopped whom, tokens and cost, memory and handoffs.
 * Plain functions over what `readProject` let through. A figure says where it comes from, and what nobody
 * measured is null here and "not measured" on the screen, never 0.
 */
import { MAIN } from './office.mjs';

const PAGES = 'https://emberdoor.federicocalo.dev/en/reference/gates/';
/** The gates that have a page of their own. A test reads the folder of those pages. */
export const DOCUMENTED = Object.freeze(['chmod-777', 'command-too-long', 'connector', 'curl-pipe-shell', 'db-drop', 'emberdoor-config', 'emberdoor-config-write', 'git-clean-force', 'git-commit-default-branch', 'git-discard-work', 'git-push-force',
  'git-reset-hard-remote', 'history-rewrite', 'hooks-off', 'person-decision', 'project-folder-removal', 'protected-path','read-before-write', 'rm-recursive-force', 'second-state-folder', 'secrets', 'skill-shell-command', 'strike-check',
  'subagent-firewall', 'unreadable-input', 'verify-before-claiming']);
export function pageOf(gate) {
  const name = gate.startsWith('secret:') ? 'secrets' : gate === 'connector-approver' ? 'connector' : gate;
  return DOCUMENTED.includes(name) ? `${PAGES}${name}/` : PAGES;
}
const COUNTS = ['input', 'output', 'cacheRead', 'cacheCreation'];
const MILLION = 1_000_000;
/** Shares of the context window at which the name of the level changes. */
const LEVELS = [[85, 'high'], [60, 'rising'], [0, 'low']];

const short = (type) => type?.slice(type.indexOf(':') + 1) ?? null;
const add = (one, other) => (one === null && other === null ? null : (one ?? 0) + (other ?? 0));

/** The desk a gate belongs to: by the call when the record has it, else by the kind of agent when only one fits. */
function deskOf(event, session, callers) {
  const byCall = event.toolUseId ? callers.get(event.toolUseId) : undefined;
  if (byCall) return byCall;
  if (event.agentType === MAIN || event.agentType === null) return MAIN;
  const same = session.agents.filter((a) => a.type === event.agentType);
  return same.length === 1 ? same[0].id : null;
}

/** Who made each call, from the events of the session. */
const callersOf = (events) => new Map(events.filter((e) => e.tool_use_id).map((e) => [e.tool_use_id, e.agent_id ?? MAIN]));

function sumOf(rows) {
  const total = rows.reduce((sum, row) => Object.fromEntries(COUNTS.map((k) => [k, add(sum[k], row[k])])), Object.fromEntries(COUNTS.map((k) => [k, null])));
  return { ...total, models: [...new Set(rows.map((r) => r.model).filter(Boolean))].sort() };
}

/** The cost in the user's own prices, or null when one model of the rows has no price. */
function costOf(rows, prices) {
  if (!prices || rows.length === 0 || rows.some((r) => !Object.hasOwn(prices.models, r.model ?? ''))) return null;
  const amount = rows.reduce((sum, r) => sum + COUNTS.reduce((s, k) => s + ((r[k] ?? 0) * prices.models[r.model][k]) / MILLION, 0), 0);
  return { amount, currency: prices.currency, asOf: prices.asOf };
}
const spent = (rows, prices) => (rows.length === 0 ? null : { ...sumOf(rows), basis: 'measured', cost: costOf(rows, prices) });

export function levelOf(percent) {
  return LEVELS.find(([from]) => percent >= from)[1];
}
const pressure = (m, basis) => ({ percent: m.percent, level: levelOf(m.percent), basis, ts: m.ts });

/**
 * The last figure of each agent, in the order in which they were first recorded. `estimated`: Claude Code gives it to the
 * hook of the agent, and nobody has yet seen in a live session that it is the share of the agent's own model's window.
 */
function contextsOf(metrics) {
  const last = new Map(metrics.filter((m) => m.what === 'context' && m.agentId !== null).map((m) => [m.agentId, m]));
  return [...last].map(([id, m]) => ({ id, agentType: m.agentType, ...pressure(m, 'estimated') }));
}

/** The ids of the facts put into this session, or null when nothing of the project says that they are recorded. */
function factsGiven(session, project) {
  const recalls = project?.metrics?.filter((m) => m.what === 'facts') ?? [];
  return recalls.length === 0 ? null : [...new Set(recalls.filter((m) => m.session === session.id).flatMap((m) => m.ids))];
}

/** An agent of the session named by a handoff: only when one alone fits, and the handoff is not older than it. */
function senderOf(handoff, session) {
  const same = session.agents.filter((a) => a.id !== MAIN && (short(a.type) === short(handoff.from) || a.type === handoff.from));
  const one = same.length === 1 ? same[0] : null;
  return one && one.since && handoff.at >= Date.parse(one.since) ? one.id : null;
}

/** `session` is one of `view()`, `events` are those of the timeline, `project` is what `readProject` gave, or null. */
export function panelsFor(session, events, project) {
  const mine = events.filter((e) => e.session_id === session.id);
  const callers = callersOf(mine);
  const metrics = project?.metrics?.filter((m) => m.session === session.id) ?? [];
  const usage = metrics.filter((m) => m.what === 'usage');
  // The same tokens reach the project by two roads; the one that names the agents wins.
  const rows = usage.some((u) => u.source === 'otel') ? usage.filter((u) => u.source === 'otel') : usage;
  const agents = [...new Set(rows.map((r) => r.agent).filter(Boolean))].sort();
  const context = metrics.filter((m) => m.what === 'context' && m.agentId === null).at(-1) ?? null;
  const returns = (project?.metrics ?? []).filter((m) => m.what === 'return' && m.session === session.id && m.tokens !== null);
  return {
    measured: { gates: Array.isArray(project?.metrics), usage: rows.length > 0, context: context !== null, memory: project?.state === 'read' },
    gates: metrics.filter((m) => m.what === 'gate').map((g) => ({ ts: g.ts, kind: g.kind, gate: g.gate, agentType: g.agentType, agent: deskOf(g, session, callers), call: g.toolUseId, page: pageOf(g.gate) })),
    tokens: {
      session: spent(rows, project?.prices ?? null),
      agents: agents.map((name) => ({ name, ...spent(rows.filter((r) => r.agent === name), project?.prices ?? null) })),
      returns: returns.map((r) => ({ name: r.agentType, tokens: r.tokens, basis: 'estimated' })),
      budgets: metrics.filter((m) => m.what === 'budget').at(-1)?.passed ?? [],
      context: context === null ? null : pressure(context, 'measured'),
      contexts: contextsOf(metrics),
    },
    memory: {
      candidates: project?.candidates ?? null, signals: project?.signals ?? null, facts: factsGiven(session, project),
      handoffs: project?.handoffs?.map((h) => ({ ...h, fromId: senderOf(h, session) })) ?? null,
    },
  };
}
