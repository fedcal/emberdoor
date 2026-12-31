/**
 * Is a command that NAMES Emberdoor's switchboard proven to only read it? lib/switchboard-write.mjs
 * looks for writes it knows, so a form it does not know passes. For the few files that switch the
 * gates on and off the question is turned round here: a command that names one of them passes only
 * when all of it is accounted for.
 *
 * The one parser is scan() of lib/heredoc-data.mjs, whose grammar refuses what it does not model
 * instead of guessing. On what it reads, the proof asks:
 *  - a command that names the switchboard, or anything after a `cd` into `.emberdoor`, is on the list
 *    of readers below, with options known to write nothing and start nothing;
 *  - an option or a script is spelled out. A word the shell fills in (`$X`, `$(…)`) is allowed where the
 *    program has no option that writes, where the call itself gives a plain value, or as `$D/a/path`;
 *  - the rest of the call does not get the name (lib/switchboard-carry.mjs). The other rules judge it.
 *
 * A comment is left out first. A text for another language than the shell is read as that: see codeNames().
 *
 * A guard, not a wall: a script the call starts can write the file without naming it on the command
 * line, and a name put together from pieces is not seen (`limits.md`). Commands that do not name
 * the switchboard are not judged here. Linear in the command's length; reads nothing from disk.
 * Node standard library only.
 */
import { step } from './judge-budget.mjs';
import path from 'node:path';

import { foldName } from './fold-name.mjs';
import { scan } from './heredoc-data.mjs';
import { readsByOptions } from './run-options.mjs';
import { withoutComments, withoutPwshComments } from './shell-comments.mjs';
import { isOtherProgram, nameStaysPut, otherLanguage, THEIR_FOLDER } from './switchboard-carry.mjs';
import { STATE_DIRS, SUBST, expandBraces, isSwitchboardPath, namesSwitchboard, openedExpansions, toPosix, withSubst } from './switchboard-write.mjs';

/* ------------------------------------------------------------------ naming it */

// A pattern for the folder with a file after it: not `.*` alone, which is in half of all search patterns.
const DOT_PATTERN = /(?:^|\/)\.[*?[][^/]*\/[^/]*(?:config|overrides|approvals|decisions|\.json)/i;
const DIR = `(?:${STATE_DIRS.map((d) => `\\${d}`).join('|')})`;
const PIECES = /[\s'"`,;()=+<>|&:{}]+/;
/** A character of a `$'…'` string given by its number. */
const ENCODED = /(?:\\(?:x[0-9a-f]{1,2}|u[0-9a-f]{1,4}|U[0-9a-f]{1,8}|[0-7]{1,3}))+/gi;
/** From a folder below `.emberdoor`, the way back to it: `cd .emberdoor/scratch; … ../config.json`. */
const WAY_BACK = /\.\.\/(?:(?:config|overrides|approvals)\.|decisions\.jsonl)/;
function comesBack(text) {
  const from = STATE_DIRS.map((d) => text.indexOf(d)).filter((i) => i !== -1);
  return from.length > 0 && WAY_BACK.test(text.slice(Math.min(...from)));
}
const IN_STATE_DIR = new RegExp(`${DIR}(?:/|$)`);
/** An option or a script joined to the path: `-o.emberdoor/config.json`. */
const JOINED = new RegExp(`[\\w-](?=${DIR}/)`, 'gi');
/** `(cfg || {}).emberdoor` in a program's code is a property, not the folder (issue #166). */
const PROPERTY = new RegExp(`(?<=[)\\]]\\??)${DIR}(?![\\w/])`, 'gi');
const LONGEST_NAME = 256;
/** A folder the shell fills in, with the name of a settings file after it: `$D/config.json`. */
const NAMED_FILE = /\/[^/]*(?:config|overrides|approvals|decisions\.jsonl)[^/]*$/i;
const inSomeFolder = (text) => [text, text.replace(/\$\([^()]*\)|`[^`]*`/g, '$X')].flatMap((t) => t.split(/[\s;|&<>()`=,:]+/)).some((w) => w.includes('$') && NAMED_FILE.test(w) && isSwitchboardPath(path.posix.normalize(withSubst(w))));

/**
 * Does the text name the switchboard, also with quotes, escapes, line joins or brace lists in the
 * name? In a session whose directory `cwd` is `.emberdoor` or below it, a relative path can too.
 */
export function mentionsSwitchboard(typed, cwd = '') {
  const text = String(typed).replace(PROPERTY, ' ');
  const from = toPosix(cwd);
  step(text.length);
  if (IN_STATE_DIR.test(foldName(from)) && text.split(PIECES).some((w) => w && !/^[-/]/.test(w) && isSwitchboardPath(path.posix.normalize(`${from}/${withSubst(w)}`)))) return true;
  const bare = text.replace(/\\\r?\n|\0/g, '').replace(/\$?['"]/g, '');
  const forms = new Set([text, bare,
    bare.replace(ENCODED, SUBST).replace(/\\(?=[^\\])/g, ''),
    bare.replace(/[{}]/g, ' '),
    ...bare.split(/[\s;|&<>()]+/).filter((w) => w.includes('{') && w.includes(',')).flatMap((w) => expandBraces(w) ?? STATE_DIRS),
    ...[...bare.matchAll(JOINED)].map((m) => bare.slice(m.index + 1, m.index + LONGEST_NAME)),
    ...[...bare.matchAll(/(?:^|[\s;|&()])\w+=([^\s;|&<>()]*[^\s;|&<>()*?\]}/])(?=[\s;|&<>()]|$)/g)].map((m) => `${m[1]}${SUBST}`), // the start of a longer name
  ]);
  return comesBack(foldName(bare)) || inSomeFolder(bare) || inSomeFolder(openedExpansions(bare)) || [...forms].some((t) => namesSwitchboard(t)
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
const FIND_TEST = /^-(?:name|iname|path|ipath|not|a|o|and|or|type|maxdepth|mindepth|prune|print|print0|newer|newermt|size|mtime|mmin|empty)$/;

const MAX_SCRIPT = 400;
const ADDRESS = String.raw`(?:\d+|\$|\/(?:\\.|[^\\\/\n])+\/)`;
const SUBSTITUTE = String.raw`s([\/|#,:@!~])(?:\\.|(?!\1)[^\\\n])*\1(?:\\.|(?!\1)[^\\\n])*\1[gIp\d]*`;
const SED = new RegExp(`^(?:${ADDRESS}(?:,${ADDRESS})?)?(?:[pdq=]|${SUBSTITUTE})$`);
/** A sed script that prints, deletes or replaces in what it shows: no `w`, `e` or `r`. */
const bracketsAreClear = (script) => {
  const inside = [...script.matchAll(/\[([^\]]*)\]/g)].map((m) => m[1]).join('');
  // Where the mark that ends a pattern stands in brackets, two versions of sed read two scripts.
  const marks = new Set([...script.matchAll(/(?:^|[;\n\s\d$/])s([/|#,:@!~])/g)].map((m) => m[1]).concat(script.match(/(?:^|[;\n,\s])\//) ? ['/'] : [], [';', '\n', '\\']));
  return !/\[\^?\]/.test(script) && ![...inside].some((ch) => marks.has(ch));
};
const sedReads = (script) => script.length <= MAX_SCRIPT && bracketsAreClear(script)
  && (SED.test(script) || script.split(/[;\n]/).every((part) => SED.test(part.trim()) || /^\s*(?:\d+|\$)(?:,(?:\d+|\$))?[pdq]\s*$/.test(part)));
const awkReads = (script) => !/[>|@]|system|getline/.test(script.replace(/\|\|/g, '')) && script.length <= 10 * MAX_SCRIPT;
/** awk takes no option after its script, so what the shell fills in there is a file or a value. */
function awkOnlyReads(args) {
  let at = 0;
  while (/^-(?:F|v$)/.test(args[at]?.text ?? '')) {
    const joined = args[at].text.length > 2;
    if (!joined && args[at].text === '-v' && !/^\w+=/.test(args[at + 1]?.text ?? '')) return false;
    at += joined ? 1 : 2;
  }
  return Boolean(args[at]) && !/^-/.test(args[at].text) && !isUnknown(args[at]) && awkReads(args[at].text);
}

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

/** `sed -i 's|a|FILE|' other.md`: the name is in the script, and the files changed are spelled out. */
function sedEditsOthers(args) {
  if (!/^-(?:E|n)?i(?:\.\w+)?$/.test(args[0]) && !(args[0] === '-E' && args[1] === '-i')) return false;
  const rest = args.filter((a) => a !== '' && !/^-(?:[En]?i(?:\.\w+)?|E)$/.test(a));
  const scripts = rest[0] === '-e' ? rest.filter((a, i) => rest[i - 1] === '-e') : [rest[0] ?? ''];
  const files = rest[0] === '-e' ? rest.filter((a, i) => a !== '-e' && rest[i - 1] !== '-e') : rest.slice(1);
  return files.length > 0 && scripts.every(sedReads) && files.every((f) => !/^-/.test(f) && !mentionsSwitchboard(f) && !landsOnIt(f));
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
  diff: (args) => operands(args.filter((a, i) => args[i - 1] !== '-x'), /^-[abBiNqrsuwyx]+$|^-U\d+$/) !== null,
  sed: (args) => sedOnlyReads(args) || sedEditsOthers(args),
  tree: (args) => operands(args, /^-(?:[adfiL]+|I)$/) !== null,
  bat: (args) => operands(args, /^-(?:[npA]+|-(?:plain|number|style=[\w,]+|paging=never|color=\w+))$/) !== null,
  prettier: (args) => /^(?:--check|-c|--list-different|-l)$/.test(args[0] ?? '') && args.slice(1).every((a) => !/^-/.test(a)),
  awk: () => false, // awkOnlyReads
  mkdir: (args) => operands(args, /^-(?:p|v|m\d*)$/) !== null, // a folder is no settings file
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
const BEFORE_COMMAND = new Set(['if', 'then', 'else', 'elif', 'while', 'until', 'do', '!', 'time', '{']);
const CLOSES = new Set(['fi', 'done', '}']);
const SYSTEM = /^\/(?:usr\/|opt\/homebrew\/|usr\/local\/)?bin\/(?=[\w.-]+$)/;

const isUnknown = (word) => (word.refs.length > 0 && !word.known) || word.text.includes('$()');
/** A pattern the shell completes starts as it is typed; a brace list or a leading pattern may be an option. */
const mayBeOption = (word) => (isUnknown(word) && !word.path) || (word.glob && !/^[\w./~]/.test(word.text));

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

/** A value that is no option, no list and no script of its own. */
const PLAIN_VALUE = /^[\w./@:+=,%~][\w./@:+=,%~-]*$/;
const HOLDS_FOLDER = new RegExp(DIR);
const LISTS_REFS = /^(?:for-each-ref|rev-list|rev-parse|merge-tree)$/;
/** `$(git for-each-ref …)`, `$(mktemp -d)`, `$(pwd)`: names of branches or a folder, never an option. */
function givesPlainNames(id, commands) {
  step(commands.length);
  const inner = commands.filter((c) => c.inside === id);
  return inner.length > 0 && inner.every(({ words: [first, second] }, i) => first?.plain && (/^(?:mktemp|pwd)$/.test(first.text)
    || (first.text === 'git' && second?.plain && LISTS_REFS.test(second.text)) || (i > 0 && /^(?:grep|sort|uniq|head|tail)$/.test(first.text))));
}
/** The variables of the call: true when every value it gives them is plain, false when one is not. */
function valuesArePlain(commands) {
  const plain = new Map();
  const set = (name, ok) => plain.set(name, ok && plain.get(name) !== false);
  const isPlain = (word, value) => (word.subs.length ? value === '$()' && givesPlainNames(word.subs[0], commands) : !word.refs.length && PLAIN_VALUE.test(value.replace(/[*?]/g, '')) && !/^[*?]/.test(value) && !HOLDS_FOLDER.test(foldName(value)));
  for (const { words } of commands) {
    for (const w of words) { const m = ASSIGNMENT.exec(w.text); if (m) set(m[1], isPlain(w, w.text.slice(m[0].length))); }
    const at = words.findIndex((w) => w.plain && w.text === 'for');
    if (at !== -1 && words[at + 1]) set(words[at + 1].text, words.slice(at + 3).every((w) => isPlain(w, w.text)));
    if (words.some((w) => w.plain && /^(?:read|printf|mapfile|readarray|getopts|let)$/.test(w.text))) for (const w of words) if (/^\w+$/.test(w.text)) set(w.text, false);
  }
  return plain;
}

/** `known`: the values of its variables are plain. `path`: `$D/x`, which no program takes for an option. */
function marked(word, plain) {
  if (!word.refs.length) return word;
  const name = (r) => /[A-Za-z_]\w*/.exec(r.raw)?.[0];
  const [first] = word.refs;
  const starts = first.at === 0 && !word.text.startsWith('$()') && word.text[first.raw.length] === '/' && (word.quotedAt === 0 || plain.get(name(first)) !== false);
  return { ...word, known: word.refs.every((r) => plain.get(name(r)) === true && /^\$(?:\w+|\{\w+(?:%{1,2}[^}]*)?\})$/.test(r.raw)),
    path: !word.subs.length && (starts || (word.quotedAt === 0 && first.at > 0 && /^[\w./]/.test(word.text))) && word.refs.slice(1).every((r) => word.quotedAt === 0 || plain.get(name(r)) !== false) };
}

function withKnownPaths(commands) {
  const paths = knownPaths(commands);
  const plain = valuesArePlain(commands);
  const read = (w) => marked(resolved(w, paths), plain);
  return commands.map((c) => ({ ...c, words: c.words.map(read), targets: c.targets.map(read) }));
}

const targetReads = (word) => !/^!|\$\(\)/.test(word.text) && !word.glob && !isSwitchboardPath(path.posix.normalize(withSubst(word.text))) && withSubst(word.text) !== SUBST;

const SETTINGS_WORD = /config|overrides|approvals|decisions\.jsonl/i;
/** Would the relative path be one of the files, from the folder itself or from any folder below it? */
const landsOnIt = (text) => !text.startsWith('/')
  && STATE_DIRS.some((d) => isSwitchboardPath(`${d}/${path.posix.normalize(withSubst(text)).replace(/^(?:\.\.\/)+/, '')}`));
/** Programs whose proof is about where they write: after a `cd` only a whole path says that. */
const DESTINATION = new Map([['cp', (args) => args[args.length - 1]], ['tar', (args) => args[1]]]);

/** What the shell fills in a body without quotes: a variable's text, which is no command. */
const bodyRuns = (body) => /[$`]/.test(body.replace(/\\[$`\\]/g, '').replace(/\$(?:[A-Za-z_]\w*|\{[A-Za-z_]\w*\}|(?=[^\w({[]))/g, ''));

/** `command cat`, `timeout 5 cat`, `… | xargs -n1 cat`, `npx prettier`: the program that reads is the next one. */
function withoutPrefix(words) {
  step(words.length);
  const texts = words.map((w) => w.text);
  if (!words[0]?.plain) return words;
  if (texts[0] === 'command' && !/^-/.test(texts[1] ?? '-')) return withoutPrefix(words.slice(1));
  if (texts[0] === 'npx' && texts[1] === 'prettier') return words.slice(1);
  if (texts[0] === 'timeout' && /^\d+[smh]?$/.test(texts[1] ?? '')) return withoutPrefix(words.slice(2));
  if (texts[0] !== 'xargs') return words;
  let at = 1;
  while (/^-(?:0|r|t|0r|[nPL]\d*|I|I\{\})$/.test(texts[at] ?? '')) at += /^-(?:[nPL]|I)$/.test(texts[at]) ? 2 : 1;
  const own = words.slice(at);
  // What arrives can be an option, so only a program none of whose options writes.
  return own.length && READERS.has(own[0].text) ? own : words;
}

/** Does the command, as scan() gives it, only read? `moved`: it may run in the folder or below it. */
function onlyReads({ words, targets, heredocs }, moved) {
  step(words.length + targets.length);
  if (!targets.every(targetReads)) return false;
  if (moved && targets.some((t) => landsOnIt(t.text))) return false;
  if (heredocs.some((h) => !h.quoted && bodyRuns(h.body))) return false;
  let at = 0;
  while (at < words.length && words[at].plain && BEFORE_COMMAND.has(words[at].text)) at += 1;
  // `{ cp a b }`: in zsh the last word closes the block.
  if (words.slice(at).some((w, i) => opensBlock(w) || (i > 0 && w.plain && w.text === '}'))) return false;
  while (at < words.length) {
    const m = ASSIGNMENT.exec(words[at].text);
    if (!m) break;
    if (words[at].quotedAt < m[0].length || !PLAIN_NAME.test(m[1]) || SPECIAL_NAME.test(m[1])) return false;
    at += 1;
  }
  const own = withoutPrefix(words.slice(at));
  const [first, ...args] = own;
  if (!first) return true;
  if (!first.plain || (first.glob && !/^\[\[?$/.test(first.text))) return false;
  const name = first.text.replace(SYSTEM, '');
  if (CLOSES.has(name)) return args.length === 0;
  if (name === 'for') return args.length >= 2 && args[1].text === 'in' && /^[a-z]\w*$/.test(args[0].text) && args[0].plain && !SPECIAL_NAME.test(args[0].text);
  if (READERS.has(name) || readsByOptions(own)) return true;
  // A number format, `-v` and the number tests evaluate a word as arithmetic, which can run a command.
  if (name === 'printf') return args.length > 0 && !mayBeOption(args[0]) && !/^-|%(?![sb%])/.test(args[0].text)
    && !(/[$`]/.test(args[0].text) && args.slice(1).some((a) => a.text.includes('[') && /\$\(|`/.test(a.text)));
  if (/^(?:test|\[\[?)$/.test(name)) return (name === 'test' || args.findIndex((a) => a.plain && /^\]\]?$/.test(a.text)) === args.length - 1) && args.every((a) => !a.text.includes('[') && (!/^-/.test(a.text) || /^-[defhLnrswxz]$/.test(a.text)));
  const proof = PROOFS.get(name);
  if (!proof) return false;
  const message = (word, i) => word.quotedAt === 0 && (name === 'git' ? /^-[aq]*m$/ : /^(?:-[bt]|--body|--title)$/).test(args[i - 1]?.text ?? '');
  if (name === 'awk') return awkOnlyReads(args);
  // The text of a script must be spelled out: a file after it need not be.
  if (name === 'sed' && args.some((a, i) => isUnknown(a) && !(a.path && args.slice(0, i).some((b) => !/^-/.test(b.text) && b.text !== '')))) return false;
  if (args.some((a, i) => mayBeOption(a) && !((name === 'git' || name === 'gh') && message(a, i)))) return false;
  if ((name === 'cp' || name === 'uniq') && args.some((a) => a.glob)) return false;
  if (name === 'cp' && THEIR_FOLDER.test(args[args.length - 1]?.text ?? '')) return false;
  if (moved && DESTINATION.has(name) && !DESTINATION.get(name)(args.map((a) => a.text))?.startsWith('/')) return false;
  return proof(args.map((a) => a.text));
}

/** A program whose code is spelled out, fed the content of a file: `cat FILE | python3 -c '…'`. */
const RUNS_ITS_CODE = /^(?:node|python3?)$/;
const PRINTS_CONTENT = new Set(['cat', 'head', 'tail', 'jq']);
const readsContent = ({ words, before, depth, heredocs }) => before === '|' && depth === 0 && !heredocs.length && words[0].plain && RUNS_ITS_CODE.test(words[0].text)
  && !words.some(isUnknown) && (/^-[cep]$/.test(words[1]?.text ?? '') ? words.length === 3 : words.length === 3 && words[1].text === '-m' && words[2].text === 'json.tool');

/* ------------------------------------------------------------------ the whole call */

const PWSH_READERS = new Set(['get-content', 'gc', 'cat', 'type', 'select-string', 'sls', 'test-path', 'get-item', 'gi', 'get-childitem', 'gci', 'dir', 'ls',
  'get-filehash', 'resolve-path', 'convertfrom-json', 'measure-object', 'select-object', 'out-string', 'format-table', 'format-list', 'write-output', 'echo']);
/** PowerShell: only cmdlets that read, with words that are spelled out. */
const PWSH_IF = /\bif\s*\(\s*(Test-Path\s[\w\t ./\\:'"-]*)\)\s*\{([^{}()]*)\}/gi;
const pwshOnlyReads = (typed) => {
  const command = typed.replace(PWSH_IF, '$1;$2');
  return /^[\w\s./\\:'"*|;-]*$/.test(command) && command.split(/[|;\n]+/).map((s) => s.trim()).filter(Boolean).every((s) => PWSH_READERS.has(s.split(/\s/)[0].toLowerCase()));
};

/** Does a heredoc name the files? In a program that is no shell, `${D}/config.json` and `{a,b}` are its own text. */
const seen = new WeakMap();
const bodyNames = (c) => {
  if (!seen.has(c)) seen.set(c, c.heredocs.some((h) => (otherLanguage(c) ? codeNames(h.body) : mentionsSwitchboard(h.body))));
  return seen.get(c);
};
/** Words of a program that writes, moves, removes or starts something. */
const ACTS = /write|append|open\s*\(|rename|copy|\bcp|\brm|unlink|\bmv|move|remove|truncate|exec|spawn|system|popen|fork|subprocess|child_process|eval|import\s*\(|link|save|dump|shutil|chmod|extract/i;
const SETTINGS_FILE = /(?:config|overrides|approvals|decisions)\.(?:\w+\.)?json/i;
/** One of the files spelled out, whatever stands before it: `-o.emberdoor/config.json`. */
const WHOLE_NAME = new RegExp(`${DIR}[\\\\/]+${SETTINGS_FILE.source}`, 'i');
/** `path.join(root, '.emberdoor', 'memory')`: the folder, and the name of something else in it. */
const ELSEWHERE = new RegExp(`(['"\`])${DIR}\\1\\s*,\\s*(['"\`])(?!config|overrides|approvals|decisions\\.jsonl)[\\w-]+(?:[./][\\w./-]+)?\\2`, 'gi');
/**
 * Does a program's text name the files? Not when it only names the folder on the way to something else in it, nor
 * when it has the folder alone and no word that acts. With the name of a settings file it does.
 */
function codeNames(code) {
  if (WHOLE_NAME.test(foldName(code))) return true;
  if (!namesSwitchboard(code)) return false;
  return SETTINGS_FILE.test(foldName(code)) || (ACTS.test(code) && namesSwitchboard(code.replace(ELSEWHERE, ' ')));
}

/**
 * Programs that take no part out of a text they are given. The list is short on purpose: a call with any other program,
 * or with one that is not spelled out, is asked about. No program that starts another one belongs here.
 */
const CUTS_NOTHING = new Set(['cp', 'mv', 'rm', 'mkdir', 'touch', 'chmod', 'ln', 'cd', 'echo', 'true', 'cat', 'ls', 'test']);
const GIT_CUTS_NOTHING = new Set(['add', 'commit', 'rm', 'mv', 'status']);
const cutsNothing = ({ words: [first, second], toFile, heredocs }) => !toFile && !heredocs.length && Boolean(first?.plain) && !first.glob
  && (CUTS_NOTHING.has(first.text) || (first.text === 'git' && Boolean(second?.plain) && GIT_CUTS_NOTHING.has(second.text)));
/** What the shell fills in, runs or escapes: it can take a part out of a text by itself. */
const FILLED_IN = /[$`\\]|[<>=]\(/;
const FROM_FOLDER = new RegExp(`${DIR}[\\\\/][\\w.@+\\\\/-]*`, 'g');
/** Does the text hold the path of one of the files, also as a part of a longer name? */
const holdsFile = (text) => (step(text.length) ?? foldName(text).match(FROM_FOLDER) ?? []).some((p) => WHOLE_NAME.test(path.posix.normalize(toPosix(p))));

/** `node -e '…'`: the text after `-e` is a program too, and lib/switchboard-write.mjs judges it as well. */
const isCode = (words, i) => i > 1 && /^-(?:[cep]|-eval|-print)$/.test(words[i - 1].text) && (step(i) ?? true) && words.slice(0, i - 1).some(isOtherProgram);

/**
 * The second proof (lib/switchboard-carry.mjs). Something must hold the name in one piece. With `parts`, a longer
 * name that holds it counts too.
 */
function nameStays(commands, { moved, cwd, typed, parts }) {
  if (IN_STATE_DIR.test(foldName(toPosix(cwd)))) return false;
  const code = new Set(commands.flatMap((c) => c.words.filter((w, i) => isCode(c.words, i))));
  const known = new Map(); // one text is read once
  const names = (w) => {
    const key = `${code.has(w)} ${w.text}`;
    if (!known.has(key)) known.set(key, (code.has(w) ? codeNames(w.text) : mentionsSwitchboard(w.text)) || (parts && holdsFile(w.text)));
    return known.get(key);
  };
  const inBody = (c) => bodyNames(c) || (parts && c.heredocs.some((h) => holdsFile(h.body)));
  const holding = commands.filter((c) => [...c.words, ...c.targets, ...c.given, ...c.read].some(names) || inBody(c));
  const below = commands.some((c) => c.words.some((w, i) => c.words[i - 1]?.text === 'cd' && IN_STATE_DIR.test(foldName(w.text))));
  const content = holding.every((c) => PRINTS_CONTENT.has(c.words[0]?.text));
  // The call holds the longer name, and no word as scan() reads it does: a backslash can be the difference.
  if (parts && !holding.length) return false;
  // Only in the text of another program.
  if (!holding.length && (code.size || !mentionsSwitchboard(typed, cwd))) return !mentionsSwitchboard([...code].reduce((all, w) => step(all.length) ?? all.replace(w.text, ''), typed), cwd);
  return holding.length > 0 && nameStaysPut(commands, {
    names,
    bodyNames: inBody,
    onlyReads: (c) => onlyReads(c, moved) || (content && readsContent(c)),
    reaches: (text) => moved && (below || SETTINGS_WORD.test(text)) && !/(?:^|\/)\.{0,2}$/.test(text) && landsOnIt(text),
  });
}

const NAMES_FOLDER = new RegExp(DIR);
/** Lists of what a tool leaves out: hidden files that start nothing. */
const IGNORE_LIST = /(?:^|\/)\.(?:git|docker|npm|prettier|eslint)ignore$/;
/** Does the call write to a file what can hold the name? A folder that only `cd` or the file written to names is not in the text. */
function storesName(commands) {
  const files = commands.flatMap((c) => (c.words.some((w) => w.text === 'tee') ? [...c.targets, ...c.words] : c.targets)).filter((w) => !IGNORE_LIST.test(w.text));
  if (!files.length) return false;
  return commands.some((c) => c.words.some((w) => THEIR_FOLDER.test(w.text))) || files.some((w) => THEIR_FOLDER.test(w.text) || /(?:^|\/)\.[^/.][^/]*$/.test(w.text))
    || commands.some((c) => c.heredocs.some((h) => NAMES_FOLDER.test(foldName(h.body))) || (c.words[0]?.text !== 'cd' && [...c.words, ...c.given, ...c.read].some((w) => NAMES_FOLDER.test(foldName(w.text)))));
}

/**
 * Does `command` name the switchboard without being proven to only read it?
 * @param {string} command the command as the tool received it
 * @param {{ pwsh?: boolean, text?: string, cwd?: string }} [call] `text`: the command without the
 *        heredocs that are data; `cwd`: the session's directory
 */
export function namesWithoutProof(command, { pwsh = false, text = command, cwd = '' } = {}) {
  const named = mentionsSwitchboard(text, cwd);
  // A program can cut the name out of a longer one. This is asked beside the first question, never instead of it.
  const holds = (t) => holdsFile(t.replace(/\\\r?\n|\0/g, '').replace(/\$?['"]/g, ''));
  const held = holds(text);
  if (!named && !held) return false;
  if (pwsh) return !pwshOnlyReads(command) && !pwshOnlyReads(withoutPwshComments(command).text);
  // A comment runs nothing and names nothing: a plain read beside it stays one. The rule on writes reads both texts.
  const [whole, judged] = [withoutComments(command), withoutComments(text)];
  const bare = whole.open ? command : whole.text;
  if (!judged.open && judged.text !== text && !mentionsSwitchboard(judged.text, cwd) && !(held && holds(judged.text))) return false;
  const { ok, commands: found, heredocs } = scan(bare, { wide: true });
  if (!ok) return true;
  const commands = withKnownPaths(found);
  const parts = held && (FILLED_IN.test(bare) || !commands.every(cutsNothing));
  const moved = IN_STATE_DIR.test(foldName(toPosix(cwd))) || commands.some((c) => c.words.some((w) => w.text === 'cd'));
  const typed = heredocs.reduceRight((all, h) => step(all.length) ?? all.slice(0, h.bodyStart) + all.slice(h.bodyEnd), bare);
  const stays = (inParts) => nameStays(commands, { moved, cwd, typed, parts: inParts });
  // A command that only reads can still write what it prints into a file that another program starts.
  return (storesName(commands) || !commands.every((c) => onlyReads(c, moved))) && !((!named || stays(false)) && (!parts || stays(true)));
}

/** Programs that a double-quoted `$(…)` may hold when it names the files: none has a use that writes, but for the proofs asked. */
const INSIDE = new Set([...READERS, 'sort', 'uniq', 'diff', 'tree', 'find', 'awk', 'base64', 'printf', 'test', '[']);
const GIT_INSIDE = new Set(['status', 'diff', 'log', 'show', 'ls-files', 'ls-tree', 'check-ignore', 'cat-file', 'rev-parse', 'blame', 'grep', 'branch']);
function readsInside({ words, targets, heredocs }) {
  const [first, ...args] = words;
  if (!first?.plain || heredocs.length || !targets.every((t) => t.text === '/dev/null' || /^&?\d$/.test(t.text))) return false;
  if (first.text === 'git') return Boolean(args[0]?.plain) && GIT_INSIDE.has(args[0].text);
  return INSIDE.has(first.text) || (first.text === 'sed' && sedOnlyReads(args.map((a) => a.text)));
}
/**
 * Is every command of `text` proven to only read, also the ones in a double-quoted `$(…)` (issue #230)? Those are not
 * parsed by lib/switchboard-write.mjs, so fewer programs count, in there and beside it: none that writes a file.
 */
export function provenToRead(text, cwd = '') {
  if (text.includes('`') || IN_STATE_DIR.test(foldName(toPosix(cwd)))) return false;
  const { ok, commands: found } = scan(text, { wide: true });
  if (!ok) return false;
  const commands = withKnownPaths(found);
  if (commands.some((c) => c.words.some((w) => w.text === 'cd')) || storesName(commands)) return false;
  return commands.every((c) => onlyReads(c, false) && (readsInside(c) || (!c.targets.length && c.words.every((w) => ASSIGNMENT.test(w.text)))));
}
