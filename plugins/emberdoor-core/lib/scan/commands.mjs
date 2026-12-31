/** Hook and helper commands: what runs, in which form, and which script it reaches. */
import fs from 'node:fs';
import path from 'node:path';
import { inside, toPosix } from './safe-fs.mjs';
import { matchContent } from './content.mjs';
import { analyseScript, judgeWritability } from './scripts.mjs';
import { safe } from './safe-text.mjs';
import { readCommand, baseName, quoted } from './read-shell.mjs';

const INTERPRETER = /^(node|deno|bun|python[0-9.]*|ruby|perl|php|sh|bash|zsh|dash|ksh|pwsh|powershell)$/;
const SCRIPT_FILE = /\.(mjs|cjs|js|ts|sh|bash|zsh|py|rb|pl|php|ps1)$/i;
const PLACED = /CLAUDE_(PLUGIN_ROOT|PROJECT_DIR)/;

const stagesOf = (read) => [...read.pipes.flat(), ...read.subs.flatMap(stagesOf)];

/** The stages of a command line, or of a program and its arguments kept as they are. */
export const readStages = (command, args) => (args
  ? stagesOf(readCommand([command, ...args].map(quoted).join(' ')))
  : command.split('\n').flatMap((line) => stagesOf(readCommand(line))));

/** `make`, `npm run` and package runners execute code that this command does not name. */
function hiddenRunner({ name, args }) {
  const sub = args.find((a) => !a.startsWith('-'));
  if (/^(make|just|task|npx|bunx|uvx|pipx|gradle|gradlew|mvn|rake)$/.test(name)) return name;
  if (/^(npm|pnpm|yarn|bun|uv|mise|poetry|cargo)$/.test(name) && /^(run|run-script|test|start|exec|dlx|build|install|ci)$/.test(sub ?? '')) return `${name} ${sub}`;
  return null;
}

/** `{ path, sure }`: what names a script file; `sure` when it will be run, so it must exist. */
function scriptTokens(stages) {
  const out = [];
  for (const stage of stages) {
    const { word, args } = stage;
    const name = baseName(word);
    const usable = (a) => !a.startsWith('-') && !a.includes('://') && !a.startsWith('__SUB');
    if (/^(source|\.)$/.test(name) && args[0]) out.push({ path: args[0], sure: true });
    else if (INTERPRETER.test(name)) {
      let first = true;
      for (let i = 0; i < args.length; i += 1) {
        const a = args[i];
        if (/^-[a-z]*[cem]$|^--eval$/.test(a) && !(name === 'node' && a === '-m')) break;
        if (!usable(a)) continue;
        if (first || SCRIPT_FILE.test(a) || PLACED.test(a)) out.push({ path: a, sure: true });
        first = false;
      }
    } else {
      // A program named by path is itself the script.
      if (word.includes('/') && !/^\/(usr\/)?(local\/)?s?bin\//.test(word) && !word.includes('://')) out.push({ path: word, sure: true });
      for (const a of args) if (usable(a) && (SCRIPT_FILE.test(a) || PLACED.test(a))) out.push({ path: a, sure: PLACED.test(a) });
    }
  }
  return out;
}

const FROM_PROJECT = /^["']?(\$\{?(CLAUDE_PROJECT_DIR|PWD)\}?|\$env:CLAUDE_PROJECT_DIR|%CLAUDE_PROJECT_DIR%)([/\\"']|$)/i;

/** The file each stage runs, when the project that is open decides which file that is. */
function projectSupplied(stages) {
  return stages.flatMap(({ word, args }) => {
    const name = baseName(word);
    if (/^(source|\.)$/.test(name) || INTERPRETER.test(name)) {
      // Code given on the command line is not a file; `-m` and the like name a module.
      const at = args.findIndex((a) => !a.startsWith('-') || /^-[a-z]*[cem]$|^--eval$/.test(a));
      return at === -1 || args[at].startsWith('-') ? [] : [args[at]];
    }
    return word.includes('/') ? [word] : [];
  }).filter((p) => FROM_PROJECT.test(p) || !(/^([/~$%"'\\]|[A-Za-z]:|__SUB)/.test(p) || p.includes('://')));
}

function expand(token, dirs) {
  const map = { CLAUDE_PLUGIN_ROOT: dirs.pluginRoot, CLAUDE_PROJECT_DIR: dirs.projectDir, HOME: dirs.home };
  const out = token.replace(/\$\{(\w+)\}|\$(\w+)/g, (m, a, b) => map[a || b] ?? m).replace(/^~(?=\/|$)/, () => dirs.home ?? '~');
  return /\$|%\w+%/.test(out) || out.startsWith('~') ? null : path.resolve(dirs.projectDir || dirs.pluginRoot || dirs.base, out);
}

/** `installed`: a path outside the tree is software on the machine, not part of what is scanned. */
export function followScripts(ctx, stages, at, dirs, { installed = false } = {}) {
  for (const { path: token, sure } of scriptTokens(stages)) {
    const file = expand(token, dirs);
    if (file === null) { ctx.cnm(at, `the script path ${safe(token, 80)} uses a variable that cannot be resolved`); continue; }
    if (!sure && !fs.existsSync(file)) continue;
    const base = [dirs.base, dirs.pluginRoot].find((b) => b && inside(b, file));
    const shown = { ...at, path: base ? `${dirs.prefix ?? ''}${toPosix(path.relative(base, file))}` : path.basename(file) };
    if (!base && installed) continue;
    if (!base) {
      ctx.add('hook-script-outside-root', at, { key: token, content: token, detail: `the script ${safe(path.basename(file), 60)} is outside the tree and was not read` });
      ctx.cnm(at, 'a script outside the tree was not read');
      continue;
    }
    analyseScript(ctx, file, base, shown);
    judgeWritability(ctx, file, base, shown);
  }
}

/** One `{type: command, command, args}` entry. `dirs`: base, pluginRoot, projectDir, home, prefix. */
/** `binding`: what an acceptance of a match covers, when more than the command line decides. */
export function judgeCommand(ctx, hook, at, dirs, label, binding = null) {
  const args = Array.isArray(hook.args) ? hook.args.filter((a) => typeof a === 'string') : null;
  const whole = args ? [hook.command, ...args.map(quoted)].join(' ') : hook.command;
  const stages = readStages(hook.command, args);
  const content = binding === null ? whole : { binding, whole };
  matchContent(ctx, whole, 'command', at, { label, numbered: false, content });
  if (!args && /[;&|`<>]|\$\(/.test(hook.command)) ctx.add('hook-shell-string', at, { key: whole, content, detail: label });
  if (at.layer !== 'project' && at.layer !== 'local') {
    for (const file of projectSupplied(stages)) ctx.add('hook-path-from-project', at, { key: file, content, detail: `${label} runs ${safe(path.posix.basename(file), 60)} of the open project` });
  }
  followScripts(ctx, stages, at, dirs);
  for (const runner of stages.map(hiddenRunner).filter(Boolean)) ctx.cnm(at, `${label} runs ${safe(runner, 40)}; what that executes was not read`);
  const program = stages[0]?.name ?? '';
  return /^[\w.+-]{1,40}$/.test(program) ? program : '(program)';
}

/** A `hooks` object as found in settings.json, hooks.json or a plugin manifest. */
export function judgeHooks(ctx, hooks, at, dirs) {
  if (hooks === undefined || hooks === null) return;
  if (typeof hooks !== 'object' || Array.isArray(hooks)) { ctx.cnm(at, 'hooks do not have the expected shape and were not judged'); return; }
  for (const [event, entries] of Object.entries(hooks)) {
    const name = /^\w{1,40}$/.test(event) ? event : '(event)';
    if (!Array.isArray(entries)) ctx.cnm(at, `the ${name} hooks are not a list and were not judged`);
    for (const entry of Array.isArray(entries) ? entries : []) {
      if (!Array.isArray(entry?.hooks)) ctx.cnm(at, `a ${name} entry has no list of hooks and was not judged`);
      for (const hook of Array.isArray(entry?.hooks) ? entry.hooks : []) {
        if (typeof hook?.command !== 'string') {
          const kind = /^\w{1,20}$/.test(hook?.type) ? hook.type : 'unknown';
          ctx.cnm(at, `a ${name} hook of type ${kind} has no command and was not analysed`);
          continue;
        }
        // The event, the matcher and `if` decide when it runs, so they are part of what is accepted.
        const binding = [name, entry.matcher ?? null, hook.if ?? null];
        const program = judgeCommand(ctx, hook, at, dirs, `${name} hook`, binding);
        const key = [name, hook.command, ...(Array.isArray(hook.args) ? hook.args.filter((a) => typeof a === 'string') : [])].join(' ');
        ctx.add('hook-command', at, { key, content: { binding, key }, detail: `${name} runs ${program}` });
        if (name === 'PreToolUse') ctx.defence(`${at.layer}: a PreToolUse hook is configured`);
      }
    }
  }
}

const HELPERS = ['statusLine', 'apiKeyHelper', 'awsAuthRefresh', 'awsCredentialExport', 'otelHeadersHelper', 'fileSuggestion'];

export function judgeHelpers(ctx, settings, at, dirs) {
  for (const key of HELPERS) {
    const value = settings[key];
    const command = typeof value === 'string' ? value : value?.command;
    if (typeof command !== 'string') continue;
    const program = judgeCommand(ctx, { command }, at, dirs, key);
    ctx.add('helper-command', at, { key: `${key} ${command}`, content: command, detail: `${key} runs ${program}` });
  }
}
