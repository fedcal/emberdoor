#!/usr/bin/env node
/**
 * Per-hook latency and per-tool-call chain latency (evals/perf, items 1 and 2).
 *
 * Every hook registered in plugins/*\/hooks/hooks.json is spawned the way Claude Code spawns it:
 * `node <script>` with the JSON payload on stdin, CLAUDE_PLUGIN_ROOT and CLAUDE_PROJECT_DIR set,
 * cwd at the project. Timing is spawn-to-exit wall time (closed model: one hook at a time).
 *
 * - The case list is checked against hooks.json: a registration with no case fails the run.
 * - Every case's exit status and decision are recorded on its first run and must not change.
 * - A spawn of an empty .mjs is timed the same way: it is the Node start-up floor.
 * - "cold" = the first spawn of each case in this run (the page cache cannot be purged here).
 * - Cases run round-robin so drift in machine load spreads over all of them.
 * - Chains (item 2): the hooks one tool call triggers, timed both sequentially and concurrently.
 *   Claude Code runs the hooks matched for one event in parallel, so the concurrent figure is the
 *   one a user waits for; PreToolUse and PostToolUse are separate events and add.
 *
 * Usage: node evals/perf/bench-hooks.mjs [--n 200] [--chain-n 100] [--scratch <dir>]
 * Writes evals/perf/results/hooks.json.
 */
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { performance } from 'node:perf_hooks';
import os from 'node:os';
import { pathToFileURL } from 'node:url';
import { pluginFolders } from '../../plugins/emberdoor-core/lib/plugins.mjs';
import { REPO, LIB, stats, timeNode, machineInfo, freshProject, writeResult, flags, scratchRoot } from './lib.mjs';

const f = flags(process.argv.slice(2));
const N = Number(f.n || 200);
const CHAIN_N = Number(f['chain-n'] || 100);
const scratch = scratchRoot(f);
const proj = freshProject(scratch, 'hooks');
const SESSION = 'bench-session-0001';
const plug = (p) => path.join(REPO, 'plugins', p);

// ---------------------------------------------------------------- fixtures
const { writeFact, buildIndex } = await import(pathToFileURL(LIB).href);
const TOPICS = ['database', 'auth', 'release', 'billing', 'search', 'cache', 'queue', 'logging', 'deploy', 'testing'];
for (let i = 0; i < 19; i += 1) {
  const t = TOPICS[i % TOPICS.length];
  writeFact(proj, {
    type: 'decision', scope: 'project', confidence: 'high', source: `bench-${i}`, expires: null,
    title: `Bench fact ${i} about ${t} policy number ${i}`,
    body: `**Why:** synthetic benchmark fact ${i} on ${t}.\n**How to apply:** follow the ${t} rule ${i}.`,
    tags: [t, `tag${i}`],
  });
}
buildIndex(proj);
fs.mkdirSync(path.join(proj, 'src'), { recursive: true });
fs.writeFileSync(path.join(proj, 'src', 'existing.ts'), 'export const a = 1;\n');
fs.mkdirSync(path.join(proj, '.emberdoor', 'blackboard', 'w1'), { recursive: true });
const bbFile = path.join(proj, '.emberdoor', 'blackboard', 'w1', 'agent.json');
fs.writeFileSync(bbFile, JSON.stringify({ schema: 'finding.v1', producedBy: 'agent', id: 'F-1' }));
const floor = path.join(proj, 'empty.mjs');
fs.writeFileSync(floor, '');

// A call and its result, as Claude Code writes them: the receipt gate (M94) reads how a command
// ended, so a transcript of calls with no results would measure its blocking path instead.
let lineSeq = 0;
const line = (cmd) => {
  const id = `tu-${(lineSeq += 1)}`;
  return `${JSON.stringify({ message: { role: 'assistant', content: [{ type: 'tool_use', id, name: 'Bash', input: { command: cmd } }] } })}\n${JSON.stringify({ message: { role: 'user', content: [{ type: 'tool_result', tool_use_id: id, is_error: false, content: '' }] } })}`;
};
const smallT = path.join(proj, 'transcript-small.jsonl');
fs.writeFileSync(smallT, Array.from({ length: 50 }, (_, i) => line(i === 49 ? 'npm test' : `ls ${i}`)).join('\n'));
const bigT = path.join(proj, 'transcript-20mb.jsonl');
{
  const filler = line(`echo ${'x'.repeat(2000)}`);
  const count = Math.ceil((20 * 2 ** 20) / filler.length);
  fs.writeFileSync(bigT, `${Array.from({ length: count }, () => filler).join('\n')}\n${line('npm test')}`);
}

const fakeKey = `AKIA${'1234567890ABCDEF'}`;
const bigBash = Array.from({ length: 2000 }, (_, i) => `echo "line ${i} of a generated script" >> out.txt`).join('\n'); // ~95 KB
const bigContent = 'export const lorem = `Lorem ipsum dolor sit amet, consectetur adipiscing elit.`;\n'.repeat(13000); // ~1 MB

// ---------------------------------------------------------------- cases
// event, plugin, script, matchOn (what the registration matcher is tested against), payload
const C = (id, plugin, script, event, matchOn, payload) => ({ id, plugin, script, event, matchOn, payload });
const bash = (command, ev = 'PreToolUse') => ({ hook_event_name: ev, tool_name: 'Bash', tool_input: { command }, session_id: SESSION });
const ps = (command, ev = 'PreToolUse') => ({ hook_event_name: ev, tool_name: 'PowerShell', tool_input: { command }, session_id: SESSION });
const write = (file, content) => ({ hook_event_name: 'PreToolUse', tool_name: 'Write', tool_input: { file_path: path.join(proj, file), content }, session_id: SESSION });
const post = (tool, input, ev = 'PostToolUse') => ({ hook_event_name: ev, tool_name: tool, tool_input: input, tool_response: { success: true, exit_code: 0, stdout: 'ok' }, session_id: SESSION });

const CASES = [
  C('floor:empty-node', null, floor, 'floor', '', {}),
  C('session-start', 'emberdoor-core', 'session-start.mjs', 'SessionStart', 'startup', { hook_event_name: 'SessionStart', source: 'startup', session_id: SESSION }),
  C('prompt-context:relevant', 'emberdoor-core', 'prompt-context.mjs', 'UserPromptSubmit', '', { hook_event_name: 'UserPromptSubmit', prompt: 'What is our database policy for the release and cache?', session_id: SESSION }),
  C('prompt-context:irrelevant', 'emberdoor-core', 'prompt-context.mjs', 'UserPromptSubmit', '', { hook_event_name: 'UserPromptSubmit', prompt: 'Please rename the variable foo to bar in the helper.', session_id: SESSION }),
  C('guard-bash:allow-small', 'emberdoor-core', 'guard-bash.mjs', 'PreToolUse', 'Bash', bash('ls -la src')),
  C('guard-bash:allow-95KB', 'emberdoor-core', 'guard-bash.mjs', 'PreToolUse', 'Bash', bash(bigBash)),
  C('guard-bash:block-rm-rf', 'emberdoor-core', 'guard-bash.mjs', 'PreToolUse', 'Bash', bash('rm -rf ./build')),
  C('guard-bash:block-force-push', 'emberdoor-core', 'guard-bash.mjs', 'PreToolUse', 'Bash', bash('git push --force origin main')),
  C('guard-bash:pwsh-allow', 'emberdoor-core', 'guard-bash.mjs', 'PreToolUse', 'PowerShell', ps('Get-ChildItem src')),
  C('guard-bash:skill-shell', 'emberdoor-core', 'guard-bash.mjs', 'PreSkillShellCommand', 'Bash', bash('git status', 'PreSkillShellCommand')),
  C('guard-bash:skill-pwsh', 'emberdoor-core', 'guard-bash.mjs', 'PreSkillShellCommand', 'PowerShell', ps('Get-Location', 'PreSkillShellCommand')),
  C('guard-write:allow-new-small', 'emberdoor-core', 'guard-write.mjs', 'PreToolUse', 'Write', write('src/new.ts', 'export const x = 1;\n')),
  C('guard-write:allow-new-1MB', 'emberdoor-core', 'guard-write.mjs', 'PreToolUse', 'Write', write('src/big.ts', bigContent)),
  C('guard-write:block-secret', 'emberdoor-core', 'guard-write.mjs', 'PreToolUse', 'Write', write('src/config.ts', `const key = "${fakeKey}";`)),
  C('guard-write:escalate-unread-existing', 'emberdoor-core', 'guard-write.mjs', 'PreToolUse', 'Write', write('src/existing.ts', 'export const a = 2;\n')),
  C('connector-gate:read', 'emberdoor-core', 'connector-gate.mjs', 'PreToolUse', 'mcp__github__get_issue', { hook_event_name: 'PreToolUse', tool_name: 'mcp__github__get_issue', tool_input: { n: 1 }, session_id: SESSION }),
  C('connector-gate:outward', 'emberdoor-core', 'connector-gate.mjs', 'PreToolUse', 'mcp__slack__send_message', { hook_event_name: 'PreToolUse', tool_name: 'mcp__slack__send_message', tool_input: { text: 'hi' }, session_id: SESSION }),
  C('validate-contract:blackboard', 'emberdoor-core', 'validate-contract.mjs', 'PostToolUse', 'Write', post('Write', { file_path: bbFile })),
  C('validate-contract:other', 'emberdoor-core', 'validate-contract.mjs', 'PostToolUse', 'Edit', post('Edit', { file_path: path.join(proj, 'src/new.ts') })),
  C('track-read:read', 'emberdoor-core', 'track-read.mjs', 'PostToolUse', 'Read', post('Read', { file_path: path.join(proj, 'src/existing.ts') })),
  C('track-read:write', 'emberdoor-core', 'track-read.mjs', 'PostToolUse', 'Write', post('Write', { file_path: path.join(proj, 'src/new.ts') })),
  C('lateral-inject', 'emberdoor-core', 'lateral-inject.mjs', 'SubagentStart', '', { hook_event_name: 'SubagentStart', agent_type: 'emberdoor-dev:solution-architect', session_id: SESSION }),
  C('subagent-firewall', 'emberdoor-core', 'subagent-firewall.mjs', 'SubagentStop', '', { hook_event_name: 'SubagentStop', agent_type: 'emberdoor-dev:solution-architect', last_assistant_message: 'Here is the ADR.', session_id: SESSION }),
  C('strike-check', 'emberdoor-core', 'strike-check.mjs', 'SubagentStop', '', { hook_event_name: 'SubagentStop', agent_type: 'emberdoor-dev:solution-architect', last_assistant_message: 'Here is the ADR.', session_id: SESSION }),
  C('stop-verify:transcript-50-lines', 'emberdoor-core', 'stop-verify.mjs', 'Stop', '', { hook_event_name: 'Stop', last_assistant_message: 'Done - all tests pass.', transcript_path: smallT, session_id: SESSION }),
  C('stop-verify:transcript-20MB', 'emberdoor-core', 'stop-verify.mjs', 'Stop', '', { hook_event_name: 'Stop', last_assistant_message: 'Done - all tests pass.', transcript_path: bigT, session_id: SESSION }),
  C('stop-verify:subagent', 'emberdoor-core', 'stop-verify.mjs', 'SubagentStop', '', { hook_event_name: 'SubagentStop', agent_id: 'agent-1', agent_type: 'emberdoor-dev:solution-architect', last_assistant_message: 'Done - all tests pass.', agent_transcript_path: smallT, session_id: SESSION }),
  C('receipt-relay', 'emberdoor-core', 'receipt-relay.mjs', 'PostToolUse', 'Agent', post('Agent', { subagent_type: 'emberdoor-dev:solution-architect', prompt: 'x' })),
  C('precompact-persist', 'emberdoor-core', 'precompact-persist.mjs', 'PreCompact', '', { hook_event_name: 'PreCompact', trigger: 'auto', session_id: SESSION }),
  C('session-end', 'emberdoor-core', 'session-end.mjs', 'SessionEnd', '', { hook_event_name: 'SessionEnd', reason: 'other', session_id: SESSION }),
  C('model-switch', 'emberdoor-core', 'model-switch.mjs', 'PostModelSwitch', '', { hook_event_name: 'PostModelSwitch', session_id: SESSION }),
  C('settings-change', 'emberdoor-core', 'settings-change.mjs', 'ConfigChange', 'project_settings', { hook_event_name: 'ConfigChange', source: 'project_settings', file_path: path.join(proj, '.claude', 'settings.json'), session_id: SESSION }),
  C('action-ledger:bash', 'emberdoor-business', 'action-ledger.mjs', 'PostToolUse', 'Bash', post('Bash', { command: 'npm test' })),
  C('action-ledger:outward-bash', 'emberdoor-business', 'action-ledger.mjs', 'PostToolUse', 'Bash', post('Bash', { command: 'git push origin feature' })),
  C('action-ledger:mcp', 'emberdoor-business', 'action-ledger.mjs', 'PostToolUse', 'mcp__slack__send_message', post('mcp__slack__send_message', { text: 'hi' })),
  C('action-ledger:failure', 'emberdoor-business', 'action-ledger.mjs', 'PostToolUseFailure', 'Bash', { ...post('Bash', { command: 'npm test' }, 'PostToolUseFailure'), error: 'exit 1' }),
  C('action-ledger:failure-mcp', 'emberdoor-business', 'action-ledger.mjs', 'PostToolUseFailure', 'mcp__github__get_issue', { ...post('mcp__github__get_issue', {}, 'PostToolUseFailure'), error: 'x' }),
  C('action-ledger:skill-shell', 'emberdoor-business', 'action-ledger.mjs', 'PreSkillShellCommand', 'Bash', bash('git status', 'PreSkillShellCommand')),
  C('guard-claims:plain', 'emberdoor-growth', 'guard-claims.mjs', 'PreToolUse', 'Write', write('growth/landing.md', 'Emberdoor is a plugin suite for Claude Code.\n')),
  C('guard-claims:claims', 'emberdoor-growth', 'guard-claims.mjs', 'PreToolUse', 'Edit', { ...write('growth/landing.md', ''), tool_name: 'Edit', tool_input: { file_path: path.join(proj, 'growth/landing.md'), new_string: 'The #1 fastest, guaranteed best tool: 10x more productive, trusted by 10,000 teams.' } }),
];

// ---------------------------------------------------------------- coverage against hooks.json
const registrations = [];
for (const p of pluginFolders(path.join(REPO, 'plugins'))) {
  const file = path.join(plug(p), 'hooks', 'hooks.json');
  if (!fs.existsSync(file)) continue;
  for (const [event, groups] of Object.entries(JSON.parse(fs.readFileSync(file, 'utf8')).hooks)) {
    for (const g of groups) for (const h of g.hooks) {
      const script = path.basename((h.args || [h.command]).find((a) => String(a).endsWith('.mjs')));
      registrations.push({ plugin: p, event, matcher: g.matcher || '', script });
    }
  }
}
const uncovered = registrations.filter((r) => !CASES.some((c) => c.plugin === r.plugin && c.script === r.script && c.event === r.event
  && (!r.matcher || r.matcher === '*' || new RegExp(`^(?:${r.matcher})$`).test(c.matchOn))));
if (uncovered.length) {
  console.error('hooks.json registrations with no benchmark case:', uncovered);
  process.exit(1);
}

// ---------------------------------------------------------------- runner
const hookPath = (c) => (c.plugin ? path.join(plug(c.plugin), 'hooks', c.script) : c.script);
const envFor = (c) => ({ CLAUDE_PROJECT_DIR: proj, ...(c.plugin ? { CLAUDE_PLUGIN_ROOT: plug(c.plugin) } : {}) });
const decisionOf = (r) => {
  if (r.status === 2) return 'deny(exit2)';
  const out = r.stdout.trim();
  if (!out) return `exit${r.status}:silent`;
  try {
    const j = JSON.parse(out);
    return `exit${r.status}:${j.hookSpecificOutput?.permissionDecision ?? j.decision ?? (j.hookSpecificOutput?.additionalContext ? 'context' : 'json')}`;
  } catch { return `exit${r.status}:text`; }
};
const inputs = new Map(CASES.map((c) => [c.id, JSON.stringify({ cwd: proj, ...c.payload })]));
const run = (c) => timeNode([hookPath(c)], { input: inputs.get(c.id), env: envFor(c), cwd: proj });

// Seed the read ledger is deliberately NOT done for src/existing.ts: the escalate case needs it unread.
// track-read:read records src/existing.ts, so it runs last in each round to keep the escalate case stable.
const order = [...CASES.filter((c) => c.id !== 'track-read:read'), CASES.find((c) => c.id === 'track-read:read')];
const ledgerDir = path.join(proj, '.emberdoor', 'scratch');
// lib/read-ledger.mjs keeps one `.emberdoor/scratch/<session>/read-ledger.txt` per session.
const resetLedger = () => {
  for (const d of fs.existsSync(ledgerDir) ? fs.readdirSync(ledgerDir) : []) fs.rmSync(path.join(ledgerDir, d, 'read-ledger.txt'), { force: true });
};

const expected = {};
const cold = {};
const samples = Object.fromEntries(CASES.map((c) => [c.id, []]));
const mismatches = [];
const loads = [];
const t0 = Date.now();
for (let i = 0; i <= N; i += 1) {
  loads.push(os.loadavg()[0]);
  resetLedger();
  for (const c of order) {
    const r = run(c);
    if (r.error) throw r.error;
    const d = decisionOf(r);
    if (i === 0) { cold[c.id] = { ms: Math.round(r.ms * 100) / 100, decision: d, stderr: r.stderr.slice(0, 160) }; expected[c.id] = d; continue; }
    if (d !== expected[c.id]) mismatches.push({ id: c.id, i, got: d, expected: expected[c.id] });
    samples[c.id].push(r.ms);
  }
  if (i % 25 === 0) process.stderr.write(`round ${i}/${N} ${(Date.now() - t0) / 1000}s\n`);
}
const half = (a, k) => stats(a.slice(k * Math.floor(a.length / 2), (k + 1) * Math.floor(a.length / 2))).p50;
const perHook = CASES.map((c) => ({
  id: c.id, plugin: c.plugin, event: c.event, decision: expected[c.id], cold: cold[c.id].ms, warm: stats(samples[c.id]),
  driftP50: { firstHalf: half(samples[c.id], 0), secondHalf: half(samples[c.id], 1) },
  payloadBytes: Buffer.byteLength(inputs.get(c.id)),
  samples: samples[c.id].map((x) => Math.round(x * 100) / 100),
}));

// ---------------------------------------------------------------- chains (item 2)
const spawnAsync = (c) => new Promise((resolve) => {
  const p = spawn(process.execPath, [hookPath(c)], { cwd: proj, env: { ...process.env, ...envFor(c) } });
  p.stdout.resume(); p.stderr.resume();
  p.on('close', resolve);
  p.stdin.end(inputs.get(c.id));
});
const by = (id) => CASES.find((c) => c.id === id);
// Each phase is one hook event; hooks inside a phase run concurrently in Claude Code.
const CHAINS = {
  'Bash call, core (showcase set)': [['guard-bash:allow-small']],
  'Bash call, core + business': [['guard-bash:allow-small'], ['action-ledger:bash']],
  'Write call, core (showcase set)': [['guard-write:allow-new-small'], ['validate-contract:other', 'track-read:write']],
  'Write call, core + business + growth': [['guard-write:allow-new-small', 'guard-claims:plain'], ['validate-contract:other', 'track-read:write', 'action-ledger:bash']],
  'Read call, core': [['track-read:read']],
  'MCP call, core + business': [['connector-gate:read'], ['action-ledger:mcp']],
  'User prompt, core': [['prompt-context:relevant']],
};
const chains = {};
for (const [name, phases] of Object.entries(CHAINS)) {
  const seq = []; const par = [];
  for (let i = 0; i < CHAIN_N; i += 1) {
    resetLedger();
    let s = 0;
    for (const ph of phases) for (const id of ph) s += run(by(id)).ms;
    seq.push(s);
    const t = performance.now();
    for (const ph of phases) await Promise.all(ph.map((id) => spawnAsync(by(id))));
    par.push(performance.now() - t);
  }
  chains[name] = { phases, sequential: stats(seq), concurrentPerEvent: stats(par) };
}

const metricsFile = path.join(proj, '.emberdoor', 'metrics', 'events.jsonl');
const out = writeResult('hooks', {
  machine: machineInfo(), n: N, chainN: CHAIN_N, project: proj, registrations: registrations.length,
  loadavg1m: { min: Math.min(...loads), max: Math.max(...loads) },
  metricsLogBytesAtEnd: fs.existsSync(metricsFile) ? fs.statSync(metricsFile).size : 0,
  decisionMismatches: mismatches.slice(0, 50), mismatchCount: mismatches.length,
  coldDetails: cold, perHook, chains, wallSeconds: (Date.now() - t0) / 1000,
});
console.log(out);
