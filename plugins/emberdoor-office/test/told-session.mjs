/**
 * One session told once, for the three places that test a view: the reducer in Node, the page in a browser and
 * the pane in Claude Code's own test kit. It imports nothing, because the kit has no Node.
 *
 * Every private text of the project's files holds the word MARKER.
 */
export const START = Date.parse('2026-12-24T09:00:00.000Z');
export const NOW = START + 30_000;
export const SESSION = 's-1';
const at = (seconds) => new Date(START + seconds * 1000).toISOString();
const line = (seconds, event, more = {}) => ({ v: 1, ts: at(seconds), event, session_id: SESSION, ...more });

const spring = { agent_id: 'a-1', agent_type: 'emberdoor-dev:spring-engineer' };
const strategist = { agent_id: 'a-2', agent_type: 'emberdoor-quality:test-strategist' };
const explorer = { agent_id: 'a-3', agent_type: 'Explore' };

export const EVENTS = [
  line(0, 'SessionStart'), line(1, 'UserPromptSubmit'),
  line(2, 'SubagentStart', spring), line(2.1, 'SubagentStart', strategist), line(2.2, 'SubagentStart', explorer),
  line(10, 'PreToolUse', { ...spring, tool_name: 'Bash', tool_use_id: 't-1' }),
  line(11, 'PreToolUse', { ...strategist, tool_name: 'Bash', tool_use_id: 't-2' }),
  line(12, 'PermissionRequest', { ...strategist, tool_name: 'Bash', waiting_for: 'permission' }),
  line(13, 'PreToolUse', { ...explorer, tool_name: 'Read', tool_use_id: 't-3' }),
  line(14, 'PostToolUse', { ...explorer, tool_name: 'Read', tool_use_id: 't-3', duration_ms: 1000 }),
  line(20, 'SubagentStop', explorer),
];
export const RECORD = EVENTS.map((e) => `${JSON.stringify(e)}\n`).join('');

const metric = (seconds, more) => ({ ts: at(seconds), reason: 'MARKER', file: 'MARKER/path', ...more });
const METRICS = [
  metric(10.1, { kind: 'gate_blocked', gate: 'rm-recursive-force', session: SESSION, agentType: spring.agent_type, toolUseId: 't-1', tool: 'Bash' }),
  metric(25, { kind: 'gate_blocked', gate: 'verify-before-claiming', session: SESSION, agentType: 'main', toolUseId: 'none' }),
  metric(26, { kind: 'usage', session: SESSION, agent: 'spring-engineer', model: 'claude-opus-5-6', source: 'otel', input: 1000, output: 300, cacheRead: 28000, cacheCreation: 0 }),
];

/** The project's files, by their path below the project. */
export const FILES = {
  '.emberdoor/config.json': '{}',
  '.emberdoor/metrics/events.jsonl': METRICS.map((m) => `${JSON.stringify(m)}\n`).join(''),
  '.emberdoor/scratch/corrections/candidates.jsonl': '{"sentence":"MARKER"}\n'.repeat(4),
  '.emberdoor/blackboard/w1/strategist.json': JSON.stringify({ schema: 'handoff.v2', producedBy: 'test-strategist', to: ['spring-engineer'], wave: 'w1', status: 'awaiting-reply', artifacts: [], summary: 'MARKER' }),
};
/** When the files were written, in milliseconds. */
export const WRITTEN = START + 15_000;

/** What everybody must show at NOW: agent, pose, the gate and the handoff on the desk. */
export const TRUTH = [
  ['main conversation', 'blocked', 'verify-before-claiming', null],
  ['Explore', 'done', null, null],
  ['spring-engineer', 'blocked', 'rm-recursive-force', null],
  ['test-strategist', 'waiting', null, 'awaiting-reply'],
];

/** A reader over FILES for `readProject`. */
export const memoryReader = (root) => {
  const all = Object.entries(FILES).map(([file, text]) => [`${root}/${file}`, text]);
  return {
    join: (...parts) => parts.join('/'),
    text: async (file) => all.find(([name]) => name === file)?.[1] ?? null,
    list: async (dir) => {
      const below = all.map(([name]) => name).filter((name) => name.startsWith(`${dir}/`)).map((name) => name.slice(dir.length + 1));
      if (below.length === 0) return null;
      return [...new Set(below.map((name) => name.split('/')[0]))].map((name) => ({ name, folder: !below.includes(name), at: WRITTEN }));
    },
  };
};
