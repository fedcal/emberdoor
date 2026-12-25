/**
 * ROADMAP M66: the hooks of emberdoor-office only record. A hook there that could answer Claude Code, block
 * a call or make it wait fails the build. Read from the text of each script and of the files it imports.
 */
import fs from 'node:fs';
import path from 'node:path';

const PLUGIN = 'emberdoor-office';
/** What a script would need in order to have a say. A nonzero exit is one of them: 2 blocks. */
const ANSWERS = [
  ['permissionDecision', /permissionDecision/], ['decision', /\bdecision\b/i], ['hookSpecificOutput', /hookSpecificOutput/],
  ['a write to stdout', /process\.stdout|console\.(?:log|info|debug|table|dir)\b/], ['an exit that is not 0', /process\.exit(?:Code\s*=|\()(?!\s*0\s*[;)\n])/],
];
const IMPORT = /\b(?:from|import)\s*\(?\s*['"](\.{1,2}\/[^'"]+)['"]/g;

function withImports(file, seen = new Set()) {
  if (seen.has(file)) return seen;
  seen.add(file);
  for (const [, target] of fs.readFileSync(file, 'utf8').matchAll(IMPORT)) withImports(path.resolve(path.dirname(file), target), seen);
  return seen;
}

function entryFaults(event, hook) {
  const faults = [];
  if (hook.type !== 'command' || !Array.isArray(hook.args)) faults.push('is not a command in exec form');
  // SessionEnd cannot hold anything up, and a background process may not live to write its line.
  if (hook.async !== true && event !== 'SessionEnd') faults.push('makes Claude Code wait: set "async": true');
  if ('onFailure' in hook || 'asyncRewake' in hook) faults.push('can stop or wake the session (onFailure, asyncRewake)');
  return faults;
}

export function checkRecordOnly({ root, plugin = PLUGIN }) {
  const dir = path.join(root, 'plugins', plugin);
  const file = path.join(dir, 'hooks', 'hooks.json');
  const label = path.relative(root, file);
  if (!fs.existsSync(dir)) return { status: 'clean', errors: [], unmeasured: [], hookFiles: 0 };
  try {
    const entries = Object.entries(JSON.parse(fs.readFileSync(file, 'utf8')).hooks).flatMap(([event, list]) => list.flatMap((e) => e.hooks).map((hook) => ({ event, hook })));
    const wiring = entries.flatMap(({ event, hook }) => entryFaults(event, hook).map((fault) => `${label}: ${event} ${fault}`));
    const scripts = new Set(entries.flatMap(({ hook }) => hook.args ?? []).filter((a) => a.endsWith('.mjs')).map((a) => path.resolve(a.replace('${CLAUDE_PLUGIN_ROOT}', dir))));
    const files = [...new Set([...scripts].flatMap((script) => [...withImports(script)]))];
    const code = files.flatMap((one) => ANSWERS.filter(([, sign]) => sign.test(fs.readFileSync(one, 'utf8'))).map(([what]) => `${path.relative(root, one)}: a hook of ${plugin} only records, and this file has ${what}`));
    const errors = [...wiring, ...code];
    return { status: errors.length > 0 ? 'drift' : 'clean', errors, unmeasured: files.length > 0 ? [] : [`${label}: no hook script found`], hookFiles: files.length };
  } catch (e) {
    return { status: 'unmeasured', errors: [], unmeasured: [`${label}: ${e.message}`], hookFiles: 0 };
  }
}
