/** Hook and helper commands: what runs, in which form, and which script it reaches. */
import path from 'node:path';
import { inside, toPosix } from './safe-fs.mjs';
import { matchContent } from './content.mjs';
import { analyseScript, judgeWritability } from './scripts.mjs';
import { safe } from './safe-text.mjs';

const INTERPRETER = /^(node|deno|bun|python[0-9.]*|ruby|perl|php|sh|bash|zsh|pwsh|powershell)(\.exe)?$/;
const SCRIPT_FILE = /\.(mjs|cjs|js|ts|sh|bash|zsh|py|rb|pl|php|ps1)$/i;

/** Shell words, quoted and bare parts joined; redirection targets are not programs or scripts. */
const tokenise = (command) => (command.replace(/\d?>>?&?\s{0,5}[^\s;&|<>]+/g, ' ').match(/(?:"[^"]*"|'[^']*'|[^\s;&|<>"']+)+/g) || [])
  .map((t) => t.replace(/["']/g, ''));

function programOf(tokens) {
  const first = tokens.find((t) => !/^\w+=/.test(t)) || '';
  const name = first.split(/[\\/]/).pop();
  return /^[\w.+-]{1,40}$/.test(name) ? name : '(program)';
}

/** Tokens that name a script file, and whether any of them cannot be resolved. */
function scriptTokens(tokens) {
  const out = [];
  let interpreterSeen = false;
  for (const [i, t] of tokens.entries()) {
    if (t.startsWith('-')) {
      if (interpreterSeen && /^-[ce]$/.test(t)) break;
      continue;
    }
    if (INTERPRETER.test(t.split('/').pop())) { interpreterSeen = true; continue; }
    const placed = /CLAUDE_(PLUGIN_ROOT|PROJECT_DIR)/.test(t);
    const looks = SCRIPT_FILE.test(t) || placed || (interpreterSeen && t.includes('/'));
    // A program named by path is itself the script.
    const program = i === 0 && t.includes('/') && !t.startsWith('/bin/') && !t.startsWith('/usr/');
    if (looks || program) out.push(t);
    // Only the first argument of an interpreter is its script.
    interpreterSeen = false;
  }
  return out;
}

function expand(token, dirs) {
  const map = { CLAUDE_PLUGIN_ROOT: dirs.pluginRoot, CLAUDE_PROJECT_DIR: dirs.projectDir, HOME: dirs.home };
  const out = token.replace(/\$\{(\w+)\}|\$(\w+)/g, (m, a, b) => map[a || b] ?? m).replace(/^~(?=\/|$)/, () => dirs.home ?? '~');
  return /\$|%\w+%/.test(out) || out.startsWith('~') ? null : path.resolve(dirs.projectDir || dirs.pluginRoot || dirs.base, out);
}

function followScripts(ctx, tokens, at, dirs) {
  for (const token of scriptTokens(tokens)) {
    const file = expand(token, dirs);
    if (file === null) { ctx.cnm(at, `the script path ${safe(token, 80)} uses a variable that cannot be resolved`); continue; }
    const base = [dirs.base, dirs.pluginRoot].find((b) => b && inside(b, file));
    const shown = { ...at, path: base ? `${dirs.prefix ?? ''}${toPosix(path.relative(base, file))}` : path.basename(file) };
    if (!base) {
      ctx.add('hook-script-outside-root', at, { key: token, detail: `the script ${safe(path.basename(file), 60)} is outside the tree and was not read` });
      ctx.cnm(at, 'a script outside the tree was not read');
      continue;
    }
    analyseScript(ctx, file, base, shown);
    judgeWritability(ctx, file, base, shown);
  }
}

/** One `{type: command, command, args}` entry. `dirs`: base, pluginRoot, projectDir, home, prefix. */
export function judgeCommand(ctx, hook, at, dirs, label) {
  const args = Array.isArray(hook.args) ? hook.args.filter((a) => typeof a === 'string') : null;
  const whole = args ? [hook.command, ...args].join(' ') : hook.command;
  const tokens = args ? [hook.command, ...args] : tokenise(hook.command);
  matchContent(ctx, whole, 'command', at, { label, numbered: false });
  if (!args && /[;&|`<>]|\$\(/.test(hook.command)) ctx.add('hook-shell-string', at, { key: whole, detail: label });
  followScripts(ctx, tokens, at, dirs);
  return programOf(tokens);
}

/** A `hooks` object as found in settings.json, hooks.json or a plugin manifest. */
export function judgeHooks(ctx, hooks, at, dirs) {
  if (!hooks || typeof hooks !== 'object') return;
  for (const [event, entries] of Object.entries(hooks)) {
    const name = /^\w{1,40}$/.test(event) ? event : '(event)';
    for (const entry of Array.isArray(entries) ? entries : []) {
      for (const hook of Array.isArray(entry?.hooks) ? entry.hooks : []) {
        if (typeof hook?.command !== 'string') {
          const kind = /^\w{1,20}$/.test(hook?.type) ? hook.type : 'unknown';
          ctx.cnm(at, `a ${name} hook of type ${kind} has no command and was not analysed`);
          continue;
        }
        const program = judgeCommand(ctx, hook, at, dirs, `${name} hook`);
        const key = [name, hook.command, ...(Array.isArray(hook.args) ? hook.args.filter((a) => typeof a === 'string') : [])].join(' ');
        ctx.add('hook-command', at, { key, detail: `${name} runs ${program}` });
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
    ctx.add('helper-command', at, { key: `${key} ${command}`, detail: `${key} runs ${program}` });
  }
}
