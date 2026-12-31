/**
 * Git commands that skip the checks the repository runs on a commit or a push (REQ-ECCX-017, gate `git-hook-bypass`).
 *
 * The forms: `--no-verify` and its short `-n` where git has one; `core.hooksPath`, given with `-c`, `--config-env`, the
 * environment or `git config`; an alias that holds either; the variables with which hook managers are switched off;
 * and taking a file of `.git/hooks` away or its right to run. A read of the setting is no bypass.
 *
 * Reads the commands of lib/placed-commands.mjs: text that only names an option, such as a commit message, is no
 * command. Node standard library only.
 */
import { step } from './judge-budget.mjs';
import { commandName } from './shell-tokens.mjs';

export const BYPASS = 'git-hook-bypass';

export const BYPASS_WHY = Object.freeze({
  option: 'It tells git to skip the hooks, so the checks this repository runs on a commit or a push do not run. Run it without that option; if a hook fails, fix what it reports, or show the person what it says.',
  path: 'It points git at another folder for its hooks, so the checks this repository runs on a commit or a push may not run. Leave `core.hooksPath` as it is, or let the person change it.',
  variable: 'It sets a variable that switches the hooks of this repository off. Run it without the variable; if a hook fails, fix what it reports.',
  alias: 'It defines a git alias that skips the hooks. Define it without `--no-verify` and without `core.hooksPath`.',
  files: 'It takes away a hook of this repository, or its right to run, so its check no longer runs. If the hook fails, fix what it reports, or let the person change it.',
});

const WORTH_READING = /no-ver|hookspath|GIT_CONFIG|HUSKY|SKIP|LEFTHOOK|[\\/]hooks\b|\s-[A-Za-z]*n/i;
/** The subcommands that take `--no-verify`, each with the options whose next word is their value. */
const SKIPS = new Map([
  ['commit', /^(?:-[A-Za-z]*[mFCct]|--(?:message|file|author|date|template|reuse-message|reedit-message|fixup|squash|trailer|cleanup|pathspec-from-file))$/],
  ['merge', /^(?:-[A-Za-z]*[mFsX]|--(?:message|file|strategy|strategy-option|into-name|cleanup))$/],
  ['pull', /^(?:-[A-Za-z]*[sXo]|--(?:strategy|strategy-option|upload-pack|server-option))$/],
  ['push', /^(?:-o|--(?:repo|push-option|receive-pack|exec))$/],
  ['rebase', /^(?:-[A-Za-z]*[sXx]|--(?:onto|strategy|strategy-option|exec))$/],
  ['am', /^(?:--(?:directory|exclude|include|patch-format|resolvemsg))$/],
]);
/** `-n` is `--no-verify` for these two alone. The letters before it must take no value: `-mn` is a message. */
const SHORT = new Map([['commit', /^-[^-mFCctSu]*n/], ['am', /^-[^-CpS]*n/]]);
/** Cut short, git accepts it down to where `--no-verbose` begins to differ. */
const isLong = (a) => a.length >= '--no-veri'.length && '--no-verify'.startsWith(a);

const HOOKS_PATH = /^core\.hookspath(?:=|$)/i;
const ALIAS = /^alias\.[^=]+=?/i;
const HOLDS_BYPASS = /--no-veri|core\.hookspath/i;
const settingKind = (setting) => (HOOKS_PATH.test(setting) ? 'path' : ALIAS.test(setting) && HOLDS_BYPASS.test(setting) ? 'alias' : null);

/** `{ sub, args, settings }`: a call of git, with what `-c` and `--config-env` set before the subcommand. */
function gitParts(args) {
  const settings = [];
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i] ?? '';
    if (a === '-c' || a === '--config-env') settings.push(args[(i += 1)] ?? '');
    else if (a.startsWith('--config-env=')) settings.push(a.slice('--config-env='.length));
    else if (/^(?:-C|--git-dir|--work-tree|--namespace|--exec-path|--super-prefix)$/.test(a)) i += 1;
    else if (!a.startsWith('-')) return { sub: a, args: args.slice(i + 1).map((x) => x ?? ''), settings };
  }
  return { sub: '', args: [], settings };
}

function skipsHooks(sub, args) {
  const valued = SKIPS.get(sub);
  if (!valued) return false;
  const short = SHORT.get(sub);
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    if (a === '--') return false;
    if (isLong(a) || short?.test(a)) return true;
    if (valued.test(a)) i += 1;
  }
  return false;
}

const CONFIG_VALUE = /^(?:-f|--file|--blob|--type|--default|--comment|--value|--url)$/;
const CONFIG_READS = /^(?:--get|--get-all|--get-regexp|--get-urlmatch|-l|--list)$/;
/** `git config`: does it set or remove a setting that skips the hooks? */
function configures(args) {
  if (args.some((a) => CONFIG_READS.test(a)) || /^(?:get|list)$/.test(args.find((a) => !a.startsWith('-')) ?? '')) return null;
  const words = args.filter((a, i) => !a.startsWith('-') && !CONFIG_VALUE.test(args[i - 1] ?? ''));
  const verb = ['set', 'unset'].includes(words[0]) ? words.shift() : null;
  const [key = '', ...value] = words;
  const removes = verb === 'unset' || args.some((a) => /^--unset(?:-all)?$/.test(a));
  if (HOOKS_PATH.test(key)) return value.length || removes ? 'path' : null;
  return value.length ? settingKind(`${key}=${value.join(' ')}`) : null;
}

/** What a variable set for a command does to the hooks. `null`: its value is not known. */
function variableKind([name, value]) {
  if (/^GIT_CONFIG_(?:KEY_\d+|PARAMETERS)$/.test(name)) return HOLDS_BYPASS.test(value ?? '') ? 'path' : null;
  if (name === 'HUSKY' || name === 'LEFTHOOK') return /^(?:0|false)$/i.test(value ?? '') ? 'variable' : null;
  if (name === 'HUSKY_SKIP_HOOKS') return value && value !== '0' ? 'variable' : null;
  return name === 'SKIP' && value ? 'variable' : null;
}

const HOOK_FILE = /(?:^|[\\/])\.git[\\/]hooks(?:[\\/]|$)/;
const TAKES = new Set(['rm', 'unlink', 'mv', 'del', 'erase', 'remove-item', 'ri', 'move-item', 'mi']);
/** A mode that takes the right to run away: `-x`, `a-x`, or a number with no odd digit. */
const NOT_RUN = /^(?:[ugoa]*-[rwst]*x[rwxst]*|[ugoa]*=[rwst]*|0?[0246]{3})$/;
function takesHook({ name, args }) {
  const known = args.filter((a) => a !== null);
  if (!known.some((a) => HOOK_FILE.test(a) && !a.endsWith('.sample'))) return false;
  // What is moved INTO the folder takes nothing away: only the sources of a move count.
  if (TAKES.has(name)) return !/^(?:mv|move-item|mi)$/.test(name) || known.slice(0, -1).some((a) => HOOK_FILE.test(a));
  return name === 'chmod' && known.some((a) => NOT_RUN.test(a));
}

/**
 * The key of BYPASS_WHY for the first command that skips the hooks of git, or null.
 * @param {{ name: string, args: (string|null)[], vars?: [string, string|null][] }[]} placed from placedCommands()
 */
export function hookBypass(command, placed) {
  if (!WORTH_READING.test(command.replace(/["'\\]/g, (c) => (c === '\\' ? c : ''))) && !WORTH_READING.test(command)) return null;
  const exported = [];
  for (const at of placed()) {
    step(at.args.length);
    const name = commandName(at.name);
    if (name === 'export' || name === 'declare') { exported.push(...at.args.map((a) => /^(\w+)=(.*)$/s.exec(a ?? '')).filter(Boolean).map((m) => [m[1], m[2]])); continue; }
    if (takesHook({ name, args: at.args })) return 'files';
    if (name !== 'git') continue;
    const { sub, args, settings } = gitParts(at.args);
    const kind = settings.map(settingKind).find(Boolean) ?? (sub === 'config' ? configures(args) : null);
    if (kind) return kind;
    if (skipsHooks(sub, args)) return 'option';
    // Only where a hook would run: `SKIP=x git status` skips nothing.
    const byVariable = SKIPS.has(sub) ? [...exported, ...(at.vars ?? [])].map(variableKind).find(Boolean) : null;
    if (byVariable) return byVariable;
  }
  return null;
}
