/**
 * `emberdoor tokens --budget` (ROADMAP M88): what Emberdoor itself adds to a session, against a ceiling.
 *
 *   eager    once per session: the names and descriptions of every agent and skill, plus the text
 *            the SessionStart hook injects in a project that has no facts yet
 *   mcp      names, descriptions and schemas of the tools of the plugins' MCP servers, by plugin
 *            (lib/mcp-surface.mjs). Reported with no ceiling here, and apart from the eager figure,
 *            because Claude Code loads a description only when it needs it
 *   recall   per prompt: what the UserPromptSubmit hook injects on a prompt no recorded fact
 *            answers, as the mean over the 20 frozen prompts of data/irrelevant-prompts.json
 *
 * The ceilings are `overheadBudget` in config.json (5,000 and 150 by default). Every token count is
 * an estimate at ~4 characters per token: the text is the real text, its token count is not.
 * Exit codes: 0 both within budget, 1 at least one over, 2 at least one could not be measured.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { activeFacts, config, estimateTokens, emberdoorInitialised, OVERHEAD_BUDGET } from './emberdoor.mjs';
import { eagerSurface } from './eager-surface.mjs';
import { enabledPluginNames } from './plugins.mjs';
import { mcpLines, mcpSurface } from './mcp-surface.mjs';
import { recallText } from './prompt-recall.mjs';
import { PRODUCT_NAMES } from './names.mjs';
import { NEW_STATE_DIR, stateName } from './state-folders.mjs';

const CORE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PROMPTS_FILE = path.join(CORE, 'data', 'irrelevant-prompts.json');
const RUNTIME_FILE = path.join(CORE, 'data', 'runtime-support.json');
const HOOK_TIMEOUT_MS = 30_000;
// A variable under any name we have had would change what the hook says.
const OWN_VARIABLE = new RegExp(`^(CLAUDE|${PRODUCT_NAMES.join('|')})_`, 'i');
const USAGE = 'usage: emberdoor tokens --budget [--enabled] [--json]';
export const NOT_COUNTED = 'facts, runbooks and CLAUDE.md text of your own project';

const readJson = (file) => JSON.parse(fs.readFileSync(file, 'utf8'));

/** The value AI_AGENT has in a session on the newest version a protection needs, so no preflight warning is counted. */
function sessionAgent() {
  const newest = readJson(RUNTIME_FILE).protections.map((p) => p.floor)
    .sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).pop();
  return `claude-code_${newest.replace(/\./g, '-')}_harness`;
}

/** Tokens of the real SessionStart output in a throwaway project with no facts. Throws when the hook did not run. */
export function sessionStartTokens(hook = path.join(CORE, 'hooks', 'session-start.mjs')) {
  const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'emberdoor-overhead-')));
  try {
    fs.mkdirSync(path.join(root, '.git'));
    fs.mkdirSync(path.join(root, NEW_STATE_DIR, 'memory', 'facts'), { recursive: true });
    const inherited = Object.entries(process.env).filter(([k]) => !OWN_VARIABLE.test(k));
    const r = spawnSync(process.execPath, [hook], {
      cwd: root, encoding: 'utf8', timeout: HOOK_TIMEOUT_MS,
      env: { ...Object.fromEntries(inherited), AI_AGENT: sessionAgent() },
      input: JSON.stringify({ hook_event_name: 'SessionStart', cwd: root, session_id: 'overhead', source: 'startup' }),
    });
    if (r.error || r.status !== 0) throw new Error(`the SessionStart hook did not run: ${r.error?.message ?? `exit ${r.status}`}`);
    return estimateTokens(JSON.parse(r.stdout).hookSpecificOutput.additionalContext);
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }
}

const figure = (tokens, budget, detail) => ({ tokens, budget, status: tokens > budget ? 'over' : 'within', basis: 'estimated', ...detail });
const unmeasured = (budget, reason) => ({ tokens: null, budget, status: 'could-not-measure', reason });

function measureEager(budget, { pluginsDir, enabled }) {
  const surface = eagerSurface({ ...(pluginsDir ? { pluginsDir } : {}), enabled });
  if (!surface.plugins) return unmeasured(budget, enabled ? 'none of the enabled plugins was found beside the kernel' : 'no plugin was found beside the kernel');
  try {
    const sessionStart = sessionStartTokens();
    return figure(surface.total + sessionStart, budget, { listing: surface.total, sessionStart, agents: surface.agents, skills: surface.skills, plugins: surface.plugins, byPlugin: surface.byPlugin });
  } catch (err) {
    return unmeasured(budget, err.message);
  }
}

function measureRecall(budget, root) {
  if (!emberdoorInitialised(root)) return unmeasured(budget, 'this project has no Emberdoor state; run `emberdoor init` first');
  const cfg = config(root);
  const { prompts } = readJson(PROMPTS_FILE);
  const each = prompts.map((p) => estimateTokens(recallText(root, p, cfg)));
  const mean = Math.round(each.reduce((n, t) => n + t, 0) / each.length);
  return figure(mean, budget, { prompts: each.length, facts: activeFacts(root).length, silent: each.filter((t) => t === 0).length, max: Math.max(...each) });
}

/** `{ date, scope, eager, recall }`. `enabledOnly` counts the plugins this project enables instead of all of them. */
export function measureOverhead(root, { enabledOnly = false, home = os.homedir(), pluginsDir, today = new Date().toISOString().slice(0, 10) } = {}) {
  const budget = { ...OVERHEAD_BUDGET, ...config(root).overheadBudget };
  const enabled = enabledOnly ? enabledPluginNames({ root, home }) : null;
  const eager = enabledOnly && !enabled
    ? unmeasured(budget.eagerTokens, 'no settings file names an enabled plugin')
    : measureEager(budget.eagerTokens, { pluginsDir, enabled });
  return { date: today, scope: enabledOnly ? 'enabled' : 'all', eager, recall: measureRecall(budget.recallTokens, root) };
}

/** The third figure of the report. It starts the servers, so it is asked for apart from the two that are read from files. */
export async function measureMcp(root, { enabledOnly = false, home = os.homedir(), pluginsDir } = {}) {
  const enabled = enabledOnly ? enabledPluginNames({ root, home }) : null;
  if (enabledOnly && !enabled) return { tokens: null, status: 'could-not-measure', unread: [{ plugin: 'every plugin', reason: 'no settings file names an enabled plugin' }] };
  const surface = await mcpSurface({ root, enabled, ...(pluginsDir ? { pluginsDir } : {}) });
  return surface.unread.length ? { ...surface, tokens: null, status: 'could-not-measure' } : { ...surface, status: 'reported', basis: 'estimated' };
}

export function overheadExit({ eager, recall, mcp }) {
  const states = [eager.status, recall.status, mcp?.status];
  if (states.includes('over')) return 1;
  return states.includes('could-not-measure') ? 2 : 0;
}

const count = (n) => n.toLocaleString('en-GB');
function headline(name, f) {
  const label = `  ${name.padEnd(34)}`;
  if (f.status === 'could-not-measure') return `${label}could not measure: ${f.reason}`;
  const verdict = f.status === 'over' ? `OVER by ${count(f.tokens - f.budget)}` : 'within budget';
  return `${label}~${count(f.tokens)} tokens  (budget ${count(f.budget)})  ${verdict} [${f.basis}]`;
}

export function renderOverhead(m, { stateDir = NEW_STATE_DIR } = {}) {
  const lines = [`Emberdoor's own token overhead, ${m.date}\n`, headline('eager, once per session', m.eager)];
  if (m.eager.tokens !== null) {
    lines.push(
      `      ~${count(m.eager.listing)}  names and descriptions of ${m.eager.agents} agents and ${m.eager.skills} skills in ${m.scope === 'all' ? `all ${m.eager.plugins} plugins found` : `${m.eager.plugins} enabled plugin${m.eager.plugins === 1 ? '' : 's'}`}`,
      `      ~${count(m.eager.sessionStart)}  session-start text in a project with no facts`,
      `      largest: ${m.eager.byPlugin.slice(0, 3).map((p) => `${p.plugin} ~${count(p.tokens)}`).join(', ')}`,
    );
  }
  if (m.mcp) {
    const [first, ...rest] = mcpLines(m.mcp);
    lines.push('', `  ${'MCP tools, no ceiling'.padEnd(34)}${first}`, ...rest.map((l) => `      ${l}`));
  }
  lines.push('', headline('recall, per irrelevant prompt', m.recall));
  if (m.recall.tokens !== null) {
    lines.push(m.recall.facts
      ? `      mean over ${m.recall.prompts} fixed prompts against this project's ${m.recall.facts} facts; ${m.recall.silent} prompts add nothing, the largest adds ~${count(m.recall.max)}`
      : '      this project has no facts yet, so there is nothing to recall: measure again once it has some');
  }
  lines.push('', `Not counted: ${NOT_COUNTED}.`, `Estimates use ~4 characters per token. Change the ceilings with \`overheadBudget\` in ${stateDir}/config.json.`);
  return lines.join('\n');
}

/** The command. Returns the exit code. */
export async function overheadCommand(args, { root }) {
  const unknown = args.filter((a) => !['--budget', '--enabled', '--json'].includes(a));
  if (unknown.length || !args.includes('--budget')) { console.error(USAGE); return 2; }
  const enabledOnly = args.includes('--enabled');
  const m = { ...measureOverhead(root, { enabledOnly }), mcp: await measureMcp(root, { enabledOnly }) };
  console.log(args.includes('--json') ? JSON.stringify(m, null, 2) : renderOverhead(m, { stateDir: stateName(root) }));
  return overheadExit(m);
}
