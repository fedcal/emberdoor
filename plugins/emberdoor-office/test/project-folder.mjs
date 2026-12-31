/**
 * A project as Emberdoor leaves it: a gate that stopped an agent and one that stopped the main session, tokens
 * of two agents, four lessons, a signal and a handoff. Every private text holds the word MARKER.
 */
import fs from 'node:fs';
import path from 'node:path';
import { dataFolder } from './helpers.mjs';

export const before = (seconds) => new Date(Date.now() - seconds * 1000).toISOString();
const usage = (agent, input, output) => ({ ts: before(3), kind: 'usage', session: 's-1', agent, model: 'claude-opus-5-6', source: 'otel', input, output, cacheRead: 28000, cacheCreation: 0, note: 'MARKER' });

export const METRICS = () => [
  { ts: before(4), kind: 'gate_blocked', gate: 'rm-recursive-force', session: 's-1', agentType: 'emberdoor-dev:spring-engineer', toolUseId: 't-0', reason: 'MARKER', file: 'MARKER/path', tool: 'Bash' },
  { ts: before(2), kind: 'gate_blocked', gate: 'verify-before-claiming', session: 's-1', agentType: 'main', toolUseId: 'none', variant: 'phrase', note: 'MARKER' },
  usage('spring-engineer', 1000, 300), usage('appsec-reviewer', 200, 40),
  { ts: before(2), kind: 'subagent_return', agent: 'emberdoor-dev:spring-engineer', tokens: 410 },
];

export function putIn(project, file, content) {
  const full = path.join(project, file);
  fs.mkdirSync(path.dirname(full), { recursive: true });
  fs.writeFileSync(full, typeof content === 'string' ? content : JSON.stringify(content));
}

export function projectFolder(t, { metrics = METRICS(), state = '.emberdoor' } = {}) {
  const project = dataFolder(t);
  const put = (file, content) => putIn(project, `${state}/${file}`, content);
  put('config.json', {});
  if (metrics) put('metrics/events.jsonl', `${metrics.map((l) => JSON.stringify(l)).join('\n')}\n`);
  put('scratch/corrections/candidates.jsonl', '{"sentence":"MARKER"}\n'.repeat(4));
  put('blackboard/w1/spring-engineer.json', { schema: 'handoff.v2', producedBy: 'spring-engineer', to: ['test-strategist'], wave: 'w1', status: 'awaiting-reply', artifacts: [], summary: 'MARKER' });
  put('blackboard/w1/reviewer.signals.json', [{ schema: 'signal.v1', id: 'x', producedBy: 'reviewer', question: 'MARKER' }]);
  return project;
}
