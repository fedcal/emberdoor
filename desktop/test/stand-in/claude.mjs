/**
 * A stand-in for Claude Code: it reads and prints what the documentation of 2.1.358 describes, and never
 * uses a network or a model. STAND_IN names what it plays, STAND_IN_LOG a file where it writes what it was
 * given. It refuses an option it does not know and an answer that is not an answer, as the real one does.
 */
import { appendFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { parseArgs } from 'node:util';

const { STAND_IN: plays = 'normal', STAND_IN_LOG: log } = process.env;
const text = { type: 'string' };
const yes = { type: 'boolean' };
const { values: options } = parseArgs({
  options: {
    print: yes, 'input-format': text, 'output-format': text, verbose: yes, 'include-partial-messages': yes, 'forward-subagent-text': yes,
    'permission-mode': text, disallowedTools: text, 'permission-prompt-tool': text, 'permission-prompts': text, 'max-budget-usd': text, 'session-id': text, resume: text,
  },
});
const session = options['session-id'] ?? options.resume;
const note = (entry) => { if (log) appendFileSync(log, `${JSON.stringify(entry)}\n`); };
note({ args: process.argv.slice(2), env: process.env, cwd: process.cwd() });

let made = 0;
const uuid = () => `00000000-0000-4000-8000-${String(made += 1).padStart(12, '0')}`;
const print = (message) => process.stdout.write(`${JSON.stringify({ ...message, uuid: uuid(), session_id: session })}\n`);
const bare = (message) => process.stdout.write(`${JSON.stringify(message)}\n`);
const zero = { input_tokens: 0, output_tokens: 0, cache_creation_input_tokens: 0, cache_read_input_tokens: 0 };
const message = (content) => ({ id: `msg_${made}`, type: 'message', role: 'assistant', model: 'stand-in', content, stop_reason: null, stop_sequence: null, usage: zero });
const says = (content, more = {}) => print({ type: 'assistant', message: message([{ type: 'text', text: content }]), parent_tool_use_id: null, ...more });
const calls = (id, name, input, more = {}) => print({ type: 'assistant', message: message([{ type: 'tool_use', id, name, input }]), parent_tool_use_id: null, ...more });
const returns = (id, content, more = {}) => print({ type: 'user', message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, content, ...(more.wrong ? { is_error: true } : {}) }] }, parent_tool_use_id: more.parent ?? null, ...(more.agent ? { agent_id: more.agent } : {}) });
const system = (subtype, fields) => print({ type: 'system', subtype, ...fields });

const spent = { total_cost_usd: 0.0123, modelUsage: { 'stand-in': { inputTokens: 100, outputTokens: 20, cacheReadInputTokens: 5, cacheCreationInputTokens: 1, webSearchRequests: 0, costUSD: 0.0123, contextWindow: 200000, maxOutputTokens: 32000 } } };
const totals = { duration_ms: 10, duration_api_ms: 5, num_turns: 1, stop_reason: null, usage: zero, permission_denials: [], ...spent };
const succeeds = (more = {}) => print({ type: 'result', subtype: 'success', is_error: false, result: 'Done.', ...totals, ...more });
const fails = (subtype, more = {}) => print({ type: 'result', subtype, is_error: true, errors: [subtype], ...totals, ...more });

function init() {
  const plugins = plays === 'no-gates' ? [] : [{ name: 'foundry-core', path: '/plugins/foundry-core' }];
  const broken = plays === 'broken-gates' ? { plugin_errors: [{ plugin: 'foundry-core@foundry', type: 'hook-load-failed', message: 'hooks.json could not be read' }] } : {};
  system('init', { apiKeySource: 'none', claude_code_version: '2.1.358', cwd: process.cwd(), tools: ['Bash', 'Agent'], mcp_servers: [], model: 'stand-in', permissionMode: plays === 'never-asks' ? 'bypassPermissions' : 'default', slash_commands: [], output_style: 'default', skills: [], plugins, ...broken });
}

const pending = new Map();
/** Asks the app, and resolves with its answer. Without an app that answers, the call is refused. */
function ask(id, tool, input, more = {}) {
  if (options['permission-prompt-tool'] !== 'stdio') {
    system('permission_denied', { tool_name: tool, tool_use_id: id, message: 'Nobody can approve this.' });
    return Promise.resolve({ behavior: 'deny' });
  }
  bare({ type: 'control_request', request_id: `ask-${id}`, request: { subtype: 'can_use_tool', tool_name: tool, input, tool_use_id: id, ...more } });
  return new Promise((resolve) => { pending.set(`ask-${id}`, resolve); });
}

const PLAYS = {
  async normal() {
    for (const piece of ['Hel', 'lo ', '\u{1F44B}']) print({ type: 'stream_event', event: { type: 'content_block_delta', index: 0, delta: { type: 'text_delta', text: piece } }, parent_tool_use_id: null });
    says('Hello \u{1F44B}');
    calls('call-1', 'Agent', { description: 'Look at the build', prompt: 'SECRET-PROMPT', subagent_type: 'foundry-ops:pipeline-engineer' });
    system('task_started', { task_id: 'a1', tool_use_id: 'call-1', description: 'SECRET-DESCRIPTION', subagent_type: 'foundry-ops:pipeline-engineer', task_type: 'local_agent', is_backgrounded: false, spawn_depth: 1 });
    const inside = { parent_tool_use_id: 'call-1', agent_id: 'a1' };
    calls('call-2', 'Read', { file_path: '/SECRET-PATH' }, inside);
    returns('call-2', 'SECRET-RESULT', { parent: 'call-1', agent: 'a1' });
    says('SECRET-REPORT', inside);
    returns('call-1', 'SECRET-REPORT');
    says('Done.');
    succeeds();
  },
  async background() {
    calls('call-1', 'Agent', { description: 'x', prompt: 'x', run_in_background: true });
    system('task_started', { task_id: 'a1', tool_use_id: 'call-1', description: 'One', subagent_type: 'Explore', task_type: 'local_agent', is_backgrounded: true, spawn_depth: 1 });
    returns('call-1', 'Started.');
    system('task_started', { task_id: 'a2', description: 'Two', subagent_type: 'Plan', task_type: 'local_agent', is_backgrounded: true, spawn_depth: 2, parent_task_id: 'a1' });
    system('task_started', { task_id: 'b1', description: 'Its own', task_type: 'local_bash', is_backgrounded: true });
    system('task_notification', { task_id: 'a2', status: 'failed', output_file: '/o', summary: 'SECRET' });
    succeeds();
  },
  async permission() {
    calls('call-1', 'Bash', { command: 'rm -r build', description: 'Clean' });
    const answer = await ask('call-1', 'Bash', { command: 'rm -r build', description: 'Clean' }, { permission_suggestions: [{ type: 'addRules', rules: [{ toolName: 'Bash' }], behavior: 'allow', destination: 'localSettings' }], decision_reason: 'It deletes files', decision_reason_type: 'other' });
    returns('call-1', answer.behavior === 'allow' ? 'gone' : answer.message ?? 'refused', { wrong: answer.behavior !== 'allow' });
    succeeds();
  },
  async write() { await ask('call-1', 'Write', { file_path: '/p/a.txt', content: 'x'.repeat(5000) }); succeeds(); },
  async withdrawn() {
    ask('call-1', 'Bash', { command: 'date' });
    bare({ type: 'control_cancel_request', request_id: 'ask-call-1' });
    succeeds();
  },
  async gate() {
    calls('call-1', 'Bash', { command: 'git push --force' });
    returns('call-1', 'Foundry: refused.', { wrong: true });
    succeeds();
  },
  async other() {
    bare({ type: 'control_request', request_id: 'dialog-1', request: { subtype: 'request_user_dialog', dialog_kind: 'x', payload: {} } });
    bare({ type: 'control_request', request_id: 'other-1', request: { subtype: 'elicitation', mcp_server_name: 'x', message: 'SECRET' } });
  },
  async error() { says('Not logged in', { error: 'authentication_failed' }); succeeds({ is_error: true, result: 'Not logged in', total_cost_usd: 0, modelUsage: {} }); },
  async limit() {
    print({ type: 'rate_limit_event', rate_limit_info: { status: 'rejected', resetsAt: 1798102800 } });
    says('You have reached your limit', { error: 'rate_limit' });
    succeeds({ is_error: true, result: 'limit', api_error_status: 429 });
  },
  async budget() { fails('error_max_budget_usd'); },
  async crash() { calls('call-1', 'Bash', { command: 'x' }); process.stderr.write('SECRET stack\n'); process.stdout.write('{"type":"assi', () => process.exit(7)); },
  async long() { says('x'.repeat(3_000_000)); succeeds(); },
  async noise() { process.stdout.write('not json\n[]\n{"type":"new_in_the_next_version"}\nnull\n'); succeeds(); },
  async silence() { calls('call-1', 'Bash', { command: 'sleep 1000' }); },
  async stubborn() { calls('call-1', 'Bash', { command: 'x' }); },
};
const turn = PLAYS[plays] ?? PLAYS.normal;
if (plays === 'stubborn') { process.on('SIGTERM', () => note({ signal: 'SIGTERM' })); setInterval(() => {}, 1000); }

const CONTROLS = {
  initialize: () => ({ commands: [], output_style: 'default', available_output_styles: [], models: [], agents: plays === 'no-plugin' ? [{ name: 'Explore', description: '' }] : [{ name: 'Explore', description: '' }, { name: 'foundry-core:context-broker', description: '' }], account: { email: 'SECRET@example.com', organization: 'SECRET', subscriptionType: 'max', apiKeySource: 'none', apiProvider: 'firstParty' } }),
  interrupt: () => { fails('error_during_execution', { terminal_reason: 'aborted_tools' }); return { still_queued: [], cancelled: [] }; },
  stop_task: ({ task_id: id }) => { system('task_updated', { task_id: id, patch: { status: 'killed' } }); return {}; },
};
const input = createInterface({ input: process.stdin });
input.on('line', (line) => {
  const given = JSON.parse(line);
  note({ given });
  if (given.type === 'user') { init(); turn(); return; }
  if (given.type === 'control_response') { const { request_id: id, response } = given.response; pending.get(id)?.(response); pending.delete(id); return; }
  if (given.type !== 'control_request' || !CONTROLS[given.request.subtype]) { process.stderr.write('bad input\n'); process.exit(1); }
  if (plays === 'mute') return;
  bare({ type: 'control_response', response: { subtype: 'success', request_id: given.request_id, response: CONTROLS[given.request.subtype](given.request) } });
});
