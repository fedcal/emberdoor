/**
 * What the session of a run with nobody present is started with (ROADMAP M136), so that no tool escapes the gates,
 * also one that Claude Code gets after this release.
 *
 *   allowedTools(sheet)    what runs without a question (`--allowedTools`)
 *   builtInTools(sheet)    the only built-in tools the session has (`--tools`): the vendor removes the others. It does
 *                          not cover connectors, and the vendor does not say whether it covers subagents
 *   runSettings()          a hook for EVERY tool that no gate of hooks.json sees (`--settings`): connector-gate.mjs, where
 *                          whatever no list names is outward and waits. A hook runs in subagents too, and a refusal
 *                          comes before the person's own allow rules. Hooks of the settings add up, and
 *                          `disableAllHooks: false` here wins over the same key of the project and the person
 *
 * A managed setting of an organisation (`allowManagedHooksOnly`) can still keep all of these hooks from running.
 */
import fs from 'node:fs';
import process from 'node:process';
import { fileURLToPath } from 'node:url';
import { loadActions } from './classify.mjs';

/** The gates that know a run with a name. */
const GATES = ['guard-bash.mjs', 'guard-write.mjs', 'connector-gate.mjs'];
const hook = (name) => fileURLToPath(new URL(`../../hooks/${name}`, import.meta.url));
const isShell = (t) => loadActions().shellTools.includes(t);

/**
 * The actions of the sheet are not here: with `dontAsk` they are refused unless the gate itself allows one, so a session
 * in which the gate does not run does none of them. Nor is a whole shell: each command is allowed by its own text.
 */
export function allowedTools(sheet) {
  const shells = sheet.tools.filter(isShell);
  return [...new Set([...sheet.tools.filter((t) => !isShell(t)), ...shells.flatMap((t) => (sheet.commands ?? []).map((c) => `${t}(${c})`))])];
}

export function builtInTools(sheet) {
  const actions = (sheet.actions ?? []).map((a) => a.tool);
  const all = [...sheet.tools, ...actions];
  // A connector is found through ToolSearch, and a skill is started by Skill.
  const needed = [...(all.some((t) => t.startsWith('mcp__')) ? ['ToolSearch'] : []), ...(sheet.skill ? ['Skill'] : [])];
  return [...new Set([...all.filter((t) => !t.startsWith('mcp__')), ...needed])];
}

/** The matchers of hooks.json that lead to a gate. Throws when a gate is not registered: then no run starts. */
function seenByAGate() {
  const groups = JSON.parse(fs.readFileSync(hook('hooks.json'), 'utf8')).hooks.PreToolUse;
  return GATES.flatMap((gate) => {
    const found = groups.filter((g) => g.hooks.some((h) => h.args?.some((a) => a.endsWith(`/${gate}`)))).map((g) => g.matcher);
    if (!found.length) throw new Error(`${gate} is not registered`);
    return found;
  });
}

export const runSettings = () => ({
  disableAllHooks: false,
  hooks: { PreToolUse: [{
    matcher: `^(?!(?:${seenByAGate().join('|')})$)`,
    hooks: [{ type: 'command', timeout: 15, onFailure: 'block', command: process.execPath, args: [hook('connector-gate.mjs')] }],
  }] },
});
