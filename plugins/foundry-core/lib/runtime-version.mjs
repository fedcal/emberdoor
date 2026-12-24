/**
 * Which Claude Code is running (ROADMAP M95, REQ-ECCX-032).
 *
 * What a hook is actually given, measured on Claude Code 2.1.339 on 2026-12-08 with a
 * SessionStart and a UserPromptSubmit hook in `claude -p`, started from an emptied environment:
 *  - the hook INPUT has no version field (SessionStart: session_id, transcript_path, cwd,
 *    hook_event_name, source), and the hooks reference documents none;
 *  - the hook ENVIRONMENT has `AI_AGENT=claude-code_2-1-339_harness`. The Bash tool's
 *    environment has the same variable with another suffix (`_agent`). The variable is NOT in
 *    the documentation (hooks reference and environment-variable reference, read the same day),
 *    so it is an observed source that a release may rename or drop, and it was not measured on
 *    any older version: the versions the floors are about are exactly the unmeasured ones.
 * Hence two sources, in this order, and a third answer:
 *  1. `AI_AGENT`, when it has the measured shape. Free, and it names the running process.
 *  2. `claude --version`, the `claude` that PATH resolves, with a 3 s budget. It may be another
 *     installation than the session that is running (an update that landed after the session
 *     started, or a second install), so callers label it "the `claude` on PATH".
 *  3. could-not-measure, with the reason. Never a guess, and never "supported".
 */
import { spawnSync } from 'node:child_process';
import { planCommand } from '../scripts/win-spawn.mjs';

/** The subprocess budget, in milliseconds (fact-0030). */
export const VERSION_BUDGET_MS = 3000;

/** `"2.1.339"`, `"2.1.339 (Claude Code)"` or `"v2.1.339"` to `[2, 1, 339]`; anything else to null. */
export function parseVersion(text) {
  const m = /^\s*v?(\d{1,6})\.(\d{1,6})\.(\d{1,6})(?![\d.])/.exec(typeof text === 'string' ? text : '');
  return m ? [Number(m[1]), Number(m[2]), Number(m[3])] : null;
}

/** -1, 0 or 1. Numeric, part by part: "2.1.99" is older than "2.1.332". Throws on a non-version. */
export function compareVersions(a, b) {
  const x = parseVersion(a);
  const y = parseVersion(b);
  if (!x || !y) throw new Error(`not a version: ${JSON.stringify(x ? b : a)}`);
  for (let i = 0; i < 3; i += 1) {
    if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
  }
  return 0;
}

/** `claude-code_2-1-339_harness` to `"2.1.339"`; null for any other value. */
export function versionFromAgentEnv(value) {
  const m = /^claude-code_(\d{1,6})-(\d{1,6})-(\d{1,6})(?:_[A-Za-z0-9-]*)?$/.exec(typeof value === 'string' ? value : '');
  return m ? `${Number(m[1])}.${Number(m[2])}.${Number(m[3])}` : null;
}

/** How to start `claude --version` here; throws ENOENT on Windows when `claude` is not on Path. */
export function planVersionCommand({ platform = process.platform, env = process.env, exists, avoid } = {}) {
  return planCommand('claude', ['--version'], { platform, env, exists, avoid });
}

/**
 * Ask the `claude` on PATH. Returns `{ version }` or `{ reason }`; never throws.
 * `spawn`, `platform` and `exists` are parameters so every failure is testable on any OS.
 */
export function claudeVersionFromPath({ env = process.env, platform = process.platform, exists, avoid, spawn = spawnSync } = {}) {
  try {
    const plan = planVersionCommand({ platform, env, exists, avoid });
    const r = spawn(plan.command, plan.args, {
      env, encoding: 'utf8', timeout: VERSION_BUDGET_MS, windowsHide: true, stdio: ['ignore', 'pipe', 'ignore'], ...plan.options,
    });
    if (r.error) return { reason: `\`claude --version\` failed (${r.error.code || r.error.message})` };
    if (r.status !== 0) return { reason: `\`claude --version\` failed (exit ${r.status ?? r.signal})` };
    const first = String(r.stdout || '').split(/\r?\n/).find((l) => l.trim()) || '';
    const parsed = parseVersion(first);
    if (!parsed) return { reason: '`claude --version` printed no version' };
    return { version: parsed.join('.') };
  } catch (err) {
    if (err.skipped) return { reason: err.message };
    return { reason: err.code === 'ENOENT' ? '`claude` was not found on PATH' : `\`claude --version\` failed (${err.message})` };
  }
}

/**
 * `{ version, source, reason }`: source is "env" (AI_AGENT), "path" (`claude --version`) or null
 * with the reason. A `claude` of the project that `avoid` belongs to is not started. `allowSubprocess: false` stops at the environment.
 */
export function detectClaudeCodeVersion({ env = process.env, runPath = claudeVersionFromPath, allowSubprocess = true, avoid } = {}) {
  const agent = env.AI_AGENT;
  const fromEnv = versionFromAgentEnv(agent);
  if (fromEnv) return { version: fromEnv, source: 'env', reason: null };
  const why = agent ? 'AI_AGENT does not name a Claude Code version' : 'AI_AGENT is not set';
  if (!allowSubprocess) return { version: null, source: null, reason: why };
  let fromPath;
  try { fromPath = runPath({ env, avoid }) || {}; } catch (err) { fromPath = { reason: `\`claude --version\` failed (${err.message})` }; }
  if (fromPath.version && parseVersion(fromPath.version)) return { version: parseVersion(fromPath.version).join('.'), source: 'path', reason: null };
  return { version: null, source: null, reason: `${why} and ${fromPath.reason || '`claude --version` gave no answer'}` };
}
