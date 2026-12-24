/**
 * Is a command that NAMES Foundry's switchboard proven to only read it? lib/switchboard-write.mjs
 * looks for writes it knows, so a form it does not know passes. For the few files that switch the
 * gates on and off the question is turned round here: a command that names one of them passes only
 * when all of it is accounted for.
 *
 * The one parser is scan() of lib/heredoc-data.mjs, whose grammar refuses what it does not model
 * instead of guessing. On what it reads, the proof asks:
 *  - a command that names the switchboard, or anything after a `cd` into `.foundry`, is on the list
 *    of readers below, with options known to write nothing and start nothing;
 *  - an option or a script is spelled out. A word the shell fills in (`$X`, `$(…)`, a brace list)
 *    is allowed only where the program has no option that writes;
 *  - the rest of the call is on the same list, or is a plain command with nothing for the shell to
 *    fill in, which cannot receive the name. It is then judged by the other rules, as before.
 *
 * A guard, not a wall: a script the call starts can write the file without naming it on the command
 * line, and a name put together from pieces is not seen (`limits.md`). Commands that do not name
 * the switchboard are not judged here. Linear in the command's length; reads nothing from disk.
 * Node standard library only.
 */
import path from 'node:path';

import { foldName } from './fold-name.mjs';
import { scan } from './heredoc-data.mjs';
import { STATE_DIRS, SUBST, expandBraces, isSwitchboardPath, namesSwitchboard, toPosix, withSubst } from './switchboard-write.mjs';

/* ------------------------------------------------------------------ naming it */

// A pattern for the folder with a file after it: not `.*` alone, which is in half of all search patterns.
const DOT_PATTERN = /(?:^|\/)\.[*?[][^/]*\/[^/]*(?:config|overrides|approvals|\.json)/i;
const DIR = `(?:${STATE_DIRS.map((d) => `\\${d}`).join('|')})`;
const PIECES = /[\s'"`,;()=+<>|&:{}]+/;
/** A character of a `$'…'` string given by its number. */
const ENCODED = /(?:\\(?:x[0-9a-f]{1,2}|u[0-9a-f]{1,4}|U[0-9a-f]{1,8}|[0-7]{1,3}))+/gi;
/** From a folder below `.foundry`, the way back to it: `cd .foundry/scratch; … ../config.json`. */
const WAY_BACK = /\.\.\/(?:config|overrides|approvals)\./;
function comesBack(text) {
  const from = STATE_DIRS.map((d) => text.indexOf(d)).filter((i) => i !== -1);
  return from.length > 0 && WAY_BACK.test(text.slice(Math.min(...from)));
}
const IN_STATE_DIR = new RegExp(`${DIR}(?:/|$)`);
/** An option or a script joined to the path: `-o.foundry/config.json`. */
const JOINED = new RegExp(`[\\w-](?=${DIR}/)`, 'gi');
/** `(cfg || {}).foundry` in a program's code is a property, not the folder (issue #166). */
const PROPERTY = new RegExp(`(?<=[)\\]]\\??)${DIR}(?![\\w/])`, 'gi');
const LONGEST_NAME = 256;
/** A folder the shell fills in, with the name of a settings file after it: `$D/config.json`. */
const NAMED_FILE = /\/[^/]*(?:config|overrides|approvals)[^/]*$/i;
const inSomeFolder = (text) => [text, text.replace(/\$\([^()]*\)|`[^`]*`/g, '$X')].flatMap((t) => t.split(/[\s;|&<>()`=,:]+/)).some((w) => w.includes('$') && NAMED_FILE.test(w) && isSwitchboardPath(path.posix.normalize(withSubst(w))));

/**
 * Does the text name the switchboard, also with quotes, escapes, line joins or brace lists in the
 * name? In a session whose directory `cwd` is `.foundry` or below it, a relative path can too.
 */
export function mentionsSwitchboard(typed, cwd = '') {
  const text = String(typed).replace(PROPERTY, ' ');
  const from = toPosix(cwd);
  if (IN_STATE_DIR.test(foldName(from)) && text.split(PIECES).some((w) => w && !/^[-/]/.test(w) && isSwitchboardPath(path.posix.normalize(`${from}/${withSubst(w)}`)))) return true;
  const bare = text.replace(/\\\r?\n|\0/g, '').replace(/\$?['"]/g, '');
  const forms = new Set([text, bare,
    bare.replace(ENCODED, SUBST).replace(/\\(?=[^\\])/g, ''),
    bare.replace(/[{}]/g, ' '),
    ...bare.split(/[\s;|&<>()]+/).filter((w) => w.includes('{') && w.includes(',')).flatMap((w) => expandBraces(w) ?? STATE_DIRS),
    ...[...bare.matchAll(JOINED)].map((m) => bare.slice(m.index + 1, m.index + LONGEST_NAME)),
    ...[...bare.matchAll(/(?:^|[\s;|&()])\w+=([^\s;|&<>()]*[^\s;|&<>()*?\]}/])(?=[\s;|&<>()]|$)/g)].map((m) => `${m[1]}${SUBST}`), // the start of a longer name
  ]);
  return comesBack(foldName(bare)) || inSomeFolder(bare) || [...forms].some((t) => namesSwitchboard(t)
    || t.split(PIECES).some((w) => DOT_PATTERN.test(w) && !w.includes('$') && isSwitchboardPath(w)));
}

/* ------------------------------------------------------------------ the readers */

/** No option of these writes a file or starts a program, so it does not matter what the shell fills in. */
const READERS = new Set(['cat', 'head', 'tail', 'wc', 'grep', 'egrep', 'fgrep', 'ls', 'stat', 'du', 'cmp', 'cut', 'tr', 'jq', 'md5', 'md5sum', 'shasum',
  'sha256sum', 'basename', 'dirname', 'realpath', 'readlink', 'echo', 'pwd', 'cd', 'true', 'false', ':', 'sleep', 'seq']);

const GREP = /^(?:-[acEFGHhiIlLnoPqrRsvwxe]+|-[ABCm]\d*|--(?:include|exclude|exclude-dir|color)(?:=.*)?)$/;
/** git subcommands that read, or record what is there, with their options. */
const GIT = new Map(Object.entries({
  status: /^(?:-s|-sb|-b|--short|--porcelain|--branch|--ignored)$/,
  diff: /^(?:--stat(?:=\d+)?|--name-only|--name-status|--cached|--staged|--quiet|--no-color|--no-ext-diff|--check|-U\d+|-w)$/,
  log: /^(?:--oneline|--stat|--name-only|--name-status|--all|--follow|--no-merges|--decorate|--graph|--date-order|-p|-n|-\d+|-n\d+|--(?:format|pretty|since|until|author|grep|diff-filter|date)=[\s\S]*)$/,
  show: /^(?:--stat(?:=\d+)?|--name-only|--name-status|--no-patch|-s|--(?:format|pretty)=[\s\S]*)$/,
  'ls-files': /^(?:-[cdmosvz]+|--others|--cached|--exclude-standard|--error-unmatch)$/, 'ls-tree': /^(?:-r|-d|--name-only)$/,
  'check-ignore': /^(?:-[vqn]+)$/, 'cat-file': /^-[pte]$/, 'rev-parse': /^(?:--short|--abbrev-ref|--show-toplevel|--verify|-q)$/, blame: /^-(?:L|w)$/,
  clean: /^(?:-[dxX]*n[dxX]*|--dry-run|-d)$/, grep: GREP, add: /^(?:-A|-u|-N|-n|--all)$/, commit: /^(?:-[aq]*m|-q|-a|-F|--amend|--no-edit)$/, branch: /^(?:-a|-r|-v+|--show-current|--list|--merged|--no-merged|--(?:sort|format)=.*)$/,
}));
const GH = new Map(Object.entries({ issue: /^(?:create|comment|edit|view|list|close)$/, pr: /^(?:create|comment|edit|view|list|close|checks|diff)$/, run: /^(?:view|list)$/ }));
const GH_OPTION = /^(?:-[tbFRlmaLsqcB]|--(?:title|body|body-file|repo|label|add-label|remove-label|milestone|assignee|state|limit|json|jq|comment|reason|base|head|log)(?:=[\s\S]*)?)$/;
const FIND_TEST = /^-(?:name|iname|path|ipath|not|a|o|and|or|type|maxdepth|mindepth|prune|print|print0|newer|size|mtime|mmin|empty)$/;

const MAX_SCRIPT = 400;
const ADDRESS = String.raw`(?:\d+|\$|\/(?:\\.|[^\\\/\n])+\/)`;
const SUBSTITUTE = String.raw`s([\/|#,:@!~])(?:\\.|(?!\1)[^\\\n])*\1(?:\\.|(?!\1)[^\\\n])*\1[gIp\d]*`;
const SED = new RegExp(`^(?:${ADDRESS}(?:,${ADDRESS})?)?(?:[pdq=]|${SUBSTITUTE})$`);
/** A sed script that prints, deletes or replaces in what it shows: no `w`, `e` or `r`. */
const sedReads = (script) => script.length <= MAX_SCRIPT && !/\[[^\]]*[\/|#,:@!~;][^\]]*\]/.test(script)
  && (SED.test(script) || script.split(';').every((part) => /^\s*(?:\d+|\$)(?:,(?:\d+|\$))?[pdq]\s*$/.test(part)));
const awkReads = (script) => !/[>|@]|system|getline/.test(script) && script.length <= MAX_SCRIPT;

/** Every option matches `allowed`; the words after it are the operands. */
function operands(args, allowed) {
  const out = [];
  for (const a of args) {
    if (!/^-./.test(a)) out.push(a);
    else if (!allowed.test(a)) return null;
  }
  return out;
}

function sedOnlyReads(args) {
  const scripts = args.filter((a, i) => args[i - 1] === '-e' || args[i - 1] === '-ne');
  const rest = operands(args.filter((a, i) => args[i - 1] !== '-e' && args[i - 1] !== '-ne'), /^-(?:n|E|r|nE|En|e|ne)$/);
  if (!rest) return false;
  if (!scripts.length) scripts.push(rest[0] ?? '');
  return scripts.every(sedReads);
}

function gitOnlyReads(args) {
  let i = 0;
  while (args[i] === '-C' || args[i] === '--no-pager') i += args[i] === '-C' ? 2 : 1;
  const allowed = GIT.get(args[i]);
  if (!allowed) return false;
  const rest = args.slice(i + 1);
  const end = rest.indexOf('--');
  // After `-e`, `--` is the value of that option and the options go on.
  if (end !== -1 && rest.slice(end).some((a) => a !== '--' && /^-/.test(a))) return false;
  const found = operands(end === -1 ? rest : rest.slice(0, end), allowed);
  if (args[i] === 'clean' && !rest.some((a) => /n/.test(a) && /^-/.test(a))) return false;
  return found !== null && !(args[i] === 'branch' && found.length && !rest.some((a) => /^--(?:list|merged|no-merged)$/.test(a)));
}

/** Programs that can write, each with the proof that this use of it does not. `args` are all spelled out. */
const PROOFS = new Map(Object.entries({
  sort: (args) => operands(args, /^-(?:[bdfghnrsuV]+|k[\d.,]+[bdfghnr]*|t.)$/) !== null,
  uniq: (args) => (operands(args, /^-[cdui]+$/) ?? ['', '']).length <= 1,
  diff: (args) => operands(args, /^-[abBiNqrsuwy]+$|^-U\d+$/) !== null,
  sed: sedOnlyReads,
  awk: (args) => { const found = operands(args.filter((a, i) => args[i - 1] !== '-F'), /^-F.*$/); return found !== null && awkReads(found[0] ?? ''); },
  find: (args) => args.every((a) => !/^-./.test(a) || FIND_TEST.test(a)),
  git: gitOnlyReads,
  gh: (args) => Boolean(GH.get(args[0])?.test(args[1])) && operands(args.slice(2), GH_OPTION) !== null,
  base64: (args) => operands(args, /^-i$/)?.length === 1,
  tar: (args) => /^-?c[zjJv]*f$/.test(args[0] ?? '') && args.slice(1).every((a) => !/^-/.test(a)) && args.length > 2 && !mentionsSwitchboard(args[1]),
  // The copy of a file leaves the file alone: the last word is where it goes.
  cp: (args) => { const found = operands(args, /^-[RrpfaLPnv]+$/); return found?.length >= 2 && !mentionsSwitchboard(found[found.length - 1]); },
}));

/* ------------------------------------------------------------------ one command */

const ASSIGNMENT = /^([A-Za-z_]\w*)=/;
/** Variables that no shell and no reader above gives a meaning to. */
const PLAIN_NAME = /^(?:[A-Za-z]|[a-z_]{2,}\d*|[A-Z][A-Z_]+\d*)$/;
const SPECIAL_NAME = /path|env|ifs|shell|pager|editor|home|pwd|prompt|alias|function|command|option|module|signal|status|hook|^(?:ps\d|ld_|dyld|git|gh_|less|bash|zsh|zdot|node|npm|python|jq|grep|posix|perl|ruby|awk|lc_|lang|tmp|null|argv|hist|visual|term|mail|random|seconds)/i;
const BEFORE_COMMAND = new Set(['if', 'then', 'else', 'elif', 'while', 'until', 'do', '!']);
const CLOSES = new Set(['fi', 'done']);
/** Shell words that change what a later command does, run text, or take their work from elsewhere. */
const ACTS_ON_SHELL = new Set(['alias', 'unalias', 'hash', 'rehash', 'trap', 'eval', 'source', '.', 'exec', 'command', 'builtin', 'enable', 'disable', 'set', 'setopt',
  'unsetopt', 'shopt', 'export', 'declare', 'typeset', 'local', 'readonly', 'integer', 'float', 'read', 'unset', 'function', 'autoload', 'zmodload', 'emulate', 'let',
  'getopts', 'mapfile', 'readarray', 'printf', 'print', 'vared', 'sched', 'bindkey', 'zle', 'compdef', 'fc', 'pushd', 'popd', 'time', 'coproc', 'noglob', 'nocorrect', '-',
  'repeat', 'foreach', 'end', 'select', 'case', 'esac', 'in', 'always', 'for', 'test', '[', '[[', ']]', ...BEFORE_COMMAND, ...CLOSES]);
const SYSTEM = /^\/(?:usr\/|opt\/homebrew\/|usr\/local\/)?bin\/(?=[\w.-]+$)/;

const isUnknown = (word) => word.refs.length > 0 || word.text.includes('$()');
/** A pattern the shell completes starts as it is typed; a brace list or a leading pattern may be an option. */
const mayBeOption = (word) => isUnknown(word) || (word.glob && (!/^[\w./~]/.test(word.text) || word.text.includes('{')));

/** `{` alone: a block, which in zsh can also follow a condition. */
const opensBlock = (word) => word.glob && word.text === '{';

/** `S=/some/path` once in the call: every later `$S/…` starts with that path. */
function knownPaths(commands) {
  const seen = new Map();
  for (const word of commands.flatMap((c) => c.words)) {
    const m = ASSIGNMENT.exec(word.text);
    if (/^[A-Za-z_]\w*$/.test(word.text)) seen.set(word.text, null); // `for W in …`, `read W`
    if (m) seen.set(m[1], !seen.has(m[1]) && !isUnknown(word) && !word.glob && /=\/[\w./@+-]+$/.test(word.text) ? word.text.slice(m[0].length) : null);
  }
  return seen;
}

/** The word with a known path in place of the variable it starts with. */
function resolved(word, paths) {
  const [ref] = word.refs;
  const value = ref && ref.at === 0 && word.refs.length === 1 && paths.get(ref.raw.replace(/[${}]/g, ''));
  return value ? { ...word, refs: [], text: value + word.text.slice(ref.raw.length) } : word;
}

function withKnownPaths(commands) {
  const paths = knownPaths(commands);
  return commands.map((c) => ({ ...c, words: c.words.map((w) => resolved(w, paths)), targets: c.targets.map((w) => resolved(w, paths)) }));
}

const targetReads = (word) => !/^!|\$\(\)/.test(word.text) && !word.glob && !isSwitchboardPath(path.posix.normalize(withSubst(word.text))) && withSubst(word.text) !== SUBST;

/** Would the relative path be one of the files, from the folder itself or from any folder below it? */
const landsOnIt = (text) => !text.startsWith('/')
  && STATE_DIRS.some((d) => isSwitchboardPath(`${d}/${path.posix.normalize(withSubst(text)).replace(/^(?:\.\.\/)+/, '')}`));
/** Programs whose proof is about where they write: after a `cd` only a whole path says that. */
const DESTINATION = new Map([['cp', (args) => args[args.length - 1]], ['tar', (args) => args[1]]]);

/** Does the command, as scan() gives it, only read? `moved`: it may run in the folder or below it. */
function onlyReads({ words, targets, heredocs }, moved) {
  if (!targets.every(targetReads) || words.some(opensBlock)) return false;
  if (moved && targets.some((t) => landsOnIt(t.text))) return false;
  if (heredocs.some((h) => !h.quoted && /[$`\\]/.test(h.body))) return false;
  let at = 0;
  while (at < words.length && words[at].plain && BEFORE_COMMAND.has(words[at].text)) at += 1;
  while (at < words.length) {
    const m = ASSIGNMENT.exec(words[at].text);
    if (!m) break;
    if (words[at].quotedAt < m[0].length || !PLAIN_NAME.test(m[1]) || SPECIAL_NAME.test(m[1])) return false;
    at += 1;
  }
  const [first, ...args] = words.slice(at);
  if (!first) return true;
  if (!first.plain || (first.glob && first.text !== '[')) return false;
  const name = first.text.replace(SYSTEM, '');
  if (CLOSES.has(name)) return args.length === 0;
  if (name === 'for') return args.length >= 2 && args[1].text === 'in' && /^[a-z]\w*$/.test(args[0].text) && args[0].plain && !SPECIAL_NAME.test(args[0].text);
  if (READERS.has(name)) return true;
  // A number format, `-v` and the number tests evaluate a word as arithmetic, which can run a command.
  if (name === 'printf') return args.length > 0 && !mayBeOption(args[0]) && !/^-|%(?![sb%])/.test(args[0].text);
  if (name === 'test' || name === '[') return args.every((a) => !a.text.includes('[') && (!/^-/.test(a.text) || /^-[defhLnrswxz]$/.test(a.text)));
  const proof = PROOFS.get(name);
  if (!proof) return false;
  const message = (word, i) => word.quotedAt === 0 && (name === 'git' ? /^-[aq]*m$/ : /^(?:-[bt]|--body|--title)$/).test(args[i - 1]?.text ?? '');
  if (args.some((a, i) => mayBeOption(a) && !((name === 'git' || name === 'gh') && message(a, i)))) return false;
  if ((name === 'cp' || name === 'uniq') && args.some((a) => a.glob)) return false;
  if (moved && DESTINATION.has(name) && !DESTINATION.get(name)(args.map((a) => a.text))?.startsWith('/')) return false;
  return proof(args.map((a) => a.text));
}

const LEAVES_FILES = new Set(['fetch', 'push', 'archive', 'worktree', 'merge-base', 'diff-tree', 'for-each-ref']);
/** A program whose code is spelled out, fed the content of a file: `cat FILE | python3 -c '…'`. */
const RUNS_ITS_CODE = /^(?:node|python3?)$/;
const PRINTS_CONTENT = new Set(['cat', 'head', 'tail', 'jq']);
const readsContent = ({ words, before, depth, heredocs }) => before === '|' && depth === 0 && !heredocs.length && words[0].plain && RUNS_ITS_CODE.test(words[0].text)
  && !words.some(isUnknown) && (/^-[cep]$/.test(words[1]?.text ?? '') ? words.length === 3 : words.length === 3 && words[1].text === '-m' && words[2].text === 'json.tool');

/** A plain command outside every block and pipe, with nothing for the shell to fill in. */
const receivesNothing = ({ words, before, depth, heredocs }) => words.length > 0 && depth === 0 && before !== '|' && !heredocs.length
  && words[0].plain && !words[0].glob && !ASSIGNMENT.test(words[0].text) && !ACTS_ON_SHELL.has(words[0].text)
  && (words[0].text !== 'git' || LEAVES_FILES.has(words[1]?.text)) // git can rewrite the project's files without naming them
  && !words.some((w) => isUnknown(w) || (w.glob && w.text.includes('{')));

/* ------------------------------------------------------------------ the whole call */

const PWSH_READERS = new Set(['get-content', 'gc', 'cat', 'type', 'select-string', 'sls', 'test-path', 'get-item', 'gi', 'get-childitem', 'gci', 'dir', 'ls',
  'get-filehash', 'resolve-path', 'convertfrom-json', 'measure-object', 'select-object', 'out-string', 'format-table', 'format-list', 'write-output', 'echo']);
/** PowerShell: only cmdlets that read, with words that are spelled out. */
const pwshOnlyReads = (command) => /^[\w\s./\\:'"*|;-]*$/.test(command)
  && command.split(/[|;\n]+/).map((s) => s.trim()).filter(Boolean).every((s) => PWSH_READERS.has(s.split(/\s/)[0].toLowerCase()));

/**
 * A backslash that ends a line right after a character: the shell joins the two lines before it reads
 * the words, so `<\` and `<` become `<<`, and `"\` and `-o"` become `-o`. After a space nothing joins.
 */
const JOINS_LINES = /(?<![ \t])\\\n|\\\r\n/;

/**
 * Does `command` name the switchboard without being proven to only read it?
 * @param {string} command the command as the tool received it
 * @param {{ pwsh?: boolean, text?: string, cwd?: string }} [call] `text`: the command without the
 *        heredocs that are data; `cwd`: the session's directory
 */
export function namesWithoutProof(command, { pwsh = false, text = command, cwd = '' } = {}) {
  // Not a place where scan() can be trusted, nor its word on which heredocs are data.
  if (!pwsh && JOINS_LINES.test(text)) return mentionsSwitchboard(command, cwd);
  if (!mentionsSwitchboard(text, cwd)) return false;
  if (pwsh) return !pwshOnlyReads(command);
  const { ok, commands: found } = scan(command);
  if (!ok) return true;
  const commands = withKnownPaths(found);
  const moved = IN_STATE_DIR.test(foldName(toPosix(cwd))) || commands.some((c) => c.words.some((w) => w.text === 'cd'));
  const rest = commands.filter((c) => !onlyReads(c, moved));
  if (!rest.length) return false;
  const names = (c) => [...c.words, ...c.targets].some((w) => mentionsSwitchboard(w.text)) || c.heredocs.some((h) => mentionsSwitchboard(h.body));
  const naming = commands.filter(names);
  const content = naming.every((c) => PRINTS_CONTENT.has(c.words[0]?.text));
  if (!rest.every((c) => receivesNothing(c) || (content && readsContent(c)))) return true;
  // With none, the name comes from two commands together, or from where the session is.
  return !naming.length || naming.some((c) => rest.includes(c) || c.toFile || c.words.some((w) => w.text === 'cd'))
    || commands.some((c) => c.words.some((w) => w.plain && (BEFORE_COMMAND.has(w.text) || w.text === 'for')));
}
