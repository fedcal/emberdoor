// What the two hooks of this plugin share, in the shape of emberdoor-growth's guard-claims: an unreadable payload is
// denied (exit 2), an answer is `ask` or `deny` on stdout, and nothing happens before `emberdoor init`, under
// enforcement "off", or until the project declares what the hook watches. No import from another plugin.
import fs from 'node:fs';
import path from 'node:path';
import { endHook, isHookEnd, writeAll } from './hook-end.mjs';
import { readPlain } from './safe-write.mjs';
import { hasState, stateFiles } from './state-folders.mjs';

export const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const silent = () => endHook(0);

function readJsonOr(file, fallback) {
  try {
    const value = JSON.parse(readPlain(file));
    return isObject(value) ? value : fallback;
  } catch {
    return fallback;
  }
}

/** Every `.emberdoor/` governing `cwd`, up to the outermost repository: a nested one cannot switch a gate off. */
function policyChain(cwd) {
  const ancestors = [];
  for (let dir = path.resolve(cwd || process.env.CLAUDE_PROJECT_DIR || process.cwd()); ; dir = path.dirname(dir)) {
    ancestors.push(dir);
    if (path.dirname(dir) === dir) break;
  }
  let top = -1;
  ancestors.forEach((d, i) => { if (fs.existsSync(path.join(d, '.git'))) top = i; });
  return top === -1 ? ancestors.filter(hasState).slice(0, 1) : ancestors.slice(0, top + 1).filter(hasState);
}

/** `{ chain, configs }`, or null when nothing governs or enforcement is off everywhere. */
function policy(cwd) {
  const chain = policyChain(cwd);
  const configs = chain.flatMap((d) => stateFiles(d, 'config.json')).map((file) => readJsonOr(file, {}));
  if (!chain.length || (configs.length && configs.every((c) => c.enforcement === 'off'))) return null;
  return { chain, configs: configs.map((c) => (isObject(c.marketing) ? c.marketing : {})) };
}

/** An override counts while it is unexpired, and only when every governing folder has it. */
function overridden(chain, gate) {
  const today = new Date().toISOString().slice(0, 10);
  const files = chain.flatMap((d) => stateFiles(d, 'overrides.json'));
  return files.length > 0 && files.every((file) => {
    const list = readJsonOr(file, {}).overrides;
    return Array.isArray(list) && list.some((o) => o?.gate === gate && /^\d{4}-\d{2}-\d{2}$/.test(o.expires ?? '') && o.expires >= today);
  });
}

export function answer(permissionDecision, permissionDecisionReason) {
  writeAll(1, JSON.stringify({ hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision, permissionDecisionReason } }));
  endHook(0);
}

export function refuseUnread(hook, problem) {
  writeAll(2, `Emberdoor gate \`${hook}\` denied this tool call because its hook input was unreadable: ${problem}.\n`
    + 'A gate that cannot see what it is gating fails closed. What a person can do: https://emberdoor.federicocalo.dev/en/reference/hooks/.\n');
  endHook(2);
}

/**
 * Run one gate. `watched(configs)` says whether the project declared anything for it, `off(configs)` whether it is
 * switched off; `work({ input, chain, configs })` answers or returns, and a return is silence.
 */
export function gate({ hook, id, watched, off = () => false }, work) {
  let cwd = '';
  const armed = () => {
    const found = policy(cwd);
    return found && watched(found.configs) && !off(found.configs) && !overridden(found.chain, id) ? found : null;
  };
  try {
    let input = null;
    let problem = null;
    try {
      const raw = fs.readFileSync(0, 'utf8').trim();
      input = raw ? JSON.parse(raw) : null;
      if (!raw) problem = 'stdin was empty';
      else if (!isObject(input)) problem = 'stdin is JSON, not an object';
    } catch {
      problem = 'stdin is not valid JSON';
    }
    cwd = typeof input?.cwd === 'string' ? input.cwd : '';
    if (!problem && typeof input.tool_name !== 'string') problem = 'tool_name is missing or not a string';
    if (!problem && typeof input.hook_event_name === 'string' && input.hook_event_name !== 'PreToolUse') problem = 'hook_event_name is not PreToolUse';
    const found = armed();
    if (!found) silent();
    if (problem) refuseUnread(hook, problem);
    work({ input, ...found });
    silent();
  } catch (error) {
    if (isHookEnd(error)) throw error;
    let on = true;
    try { on = armed() !== null; } catch { /* unreadable policy: stay closed */ }
    if (!on) silent();
    writeAll(2, `Emberdoor gate \`${hook}\` failed while checking this call, so it denied it. This is a defect in the gate.\n`);
    endHook(2);
  }
}
