/**
 * Can the name of a settings file get from the command that holds it to another one? The second half of
 * the proof of lib/switchboard-reads.mjs: a command that names the files is proven to read them, and this
 * says that the rest of the call never gets the name, so that `cat FILE; npm test` is a plain read and a test.
 *
 * A name travels in a variable, in a pipe, in the output of `$( … )`, in a file that the call writes and
 * then runs, in a function or an alias. Each way is followed, or the answer is no:
 *  - a variable whose value holds the name counts as the name, and so does what comes from it;
 *  - what a naming command prints may go only to a command that reads;
 *  - a text that holds the name and is stored is data when no other command can run it (storedIsData);
 *  - a word that changes what later words mean (`alias`, `eval`, `PATH=…`, `source`) ends the proof, and so
 *    does a git command that rewrites the files of the project.
 *
 * `commands` come from scan() of lib/heredoc-data.mjs. Node standard library only; reads nothing from disk.
 */
import { step } from './judge-budget.mjs';
import path from 'node:path';

const ASSIGNED = /^([A-Za-z_]\w*)\+?=/;
const KEYWORDS = new Set(['if', 'then', 'else', 'elif', 'while', 'until', 'do', '!', 'fi', 'done', 'time', '{', '}']);
/** Builtins that only give a variable its value. */
const GIVES_VALUE = new Set(['export', 'local', 'readonly', 'declare', 'typeset']);
const CHANGES_SHELL = new Set(['alias', 'unalias', 'hash', 'rehash', 'trap', 'eval', 'source', '.', 'exec', 'enable', 'disable', 'autoload', 'zmodload',
  'emulate', 'setopt', 'unsetopt', 'shopt', 'bindkey', 'zle', 'compdef', 'sched', 'vared', 'function', 'coproc', 'fc', 'builtin', 'case', 'select', 'repeat', 'foreach']);
/** `set` with options that stop or show a script; `set -- a` gives values. */
const SET_OPTIONS = /^(?:[-+][eux]+|[-+][eux]*o|pipefail|errexit|nounset|xtrace)$/;
/** A variable that decides which program, file or shell a later command gets. */
const DECIDES = /^(?:path|fpath|cdpath|manpath|env|bash_env|zdotdir|ifs|shell|home|pwd|oldpwd|ld_\w+|dyld_\w+|git_\w+|gh_\w+|less\w*|\w*pager|\w*editor|bash\w*|zsh\w*|aliases|functions|commands|options|prompt\w*|ps\d|jq\w*|grep_\w+|posixly\w*)$/i;
/** git subcommands that leave the files of the project as they are. */
const GIT_KEEPS = new Set(['fetch', 'push', 'archive', 'worktree', 'merge-base', 'diff-tree', 'for-each-ref', 'rev-list', 'rev-parse', 'branch', 'tag', 'remote', 'init',
  'describe', 'shortlog', 'reflog', 'status', 'diff', 'log', 'show', 'ls-files', 'ls-tree', 'ls-remote', 'cat-file', 'hash-object', 'add', 'commit', 'grep', 'blame', 'check-ignore',
  'check-attr', 'show-ref', 'show-branch', 'cherry', 'range-diff', 'count-objects', 'name-rev', 'update-ref', 'notes', 'merge-tree', 'config', 'clone', 'bundle', 'var', 'version', '--version']);
const GIT_VALUE = new Set(['-C', '-c', '--git-dir', '--work-tree']);
/** Programs that work on the files they are given and run none of them. */
const RUNS_NOTHING = new Set(['cat', 'tee', 'echo', 'printf', 'cd', 'pwd', 'ls', 'mkdir', 'touch', 'cp', 'mv', 'rm', 'chmod', 'wc', 'head', 'tail', 'true', 'false', ':', 'test', '[',
  '[[', 'sleep', 'date', 'basename', 'dirname', 'sort', 'uniq', 'diff', 'cmp', 'cut', 'tr', 'grep', 'egrep', 'fgrep', 'rg', 'ugrep', 'stat', 'du', 'file', 'jq', 'git', 'gh', 'set', 'for',
  'mktemp', 'shasum', 'md5', 'curl', 'export', 'local', 'uptime', 'seq', 'nl', 'column', 'rmdir', 'ln', 'realpath', 'readlink', 'read', 'exit', 'wait', 'kill']);
const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh', 'fish', 'pwsh']);
const INTERPRETER = /^(?:node|deno|bun|python[\d.]*|ruby|perl|php|osascript|awk|gawk|sed|make|gmake|just|psql|sqlite3|vim?|ex|ed|expect|tclsh|Rscript)$/;
const STARTS_TEXT = /exec|system|spawn|eval|popen|import\s*\(|require\s*\(/;
/** Text of another language: the shell fills in nothing in it, and a list in braces is no list. */
const OTHER_LANGUAGE = /\.(?:[cm]?[jt]sx?|py|rb|pl|php|go|rs|java|kt|swift|cs|c|h|cpp|sql|jsonc?|jsonl|ya?ml|toml|xml|astro|vue|svelte|mdx?|markdown|txt|rst|adoc|html?|css|csv|tsv|svg|log|diff|patch)$/i;
const OTHER_PROGRAM = /^(?:node|deno|bun|python[\d.]*|ruby|perl|php|jq|psql|sqlite3)$/;
/** Files people read. Any other text may be a program, or the settings of one. */
const DOCUMENT = /\.(?:mdx?|markdown|txt|rst|adoc|html?|css|csv|tsv|svg|log|diff|patch)$/i;
const COPIES = /^(?:cp|mv|ln|install|rsync|ditto|scp|git mv)\b/;
/** A hook or a hidden file is started by other programs, whatever its text looks like. */
export const STARTED_BY_OTHERS = /(?:^|\/)\.[^/]+(?:\/[^/]*)?$|hook|husky/i;
/** A folder of such files: after a `cd` into it the name of the file does not say so. */
export const THEIR_FOLDER = /hook|husky|\.git\/|(?:^|\/)\.(?:git|config)(?:\/|$)/i;

/** How many times a value may pass from one variable to the next, against the order they are written in. */
const MAX_ROUNDS = 12;

const base = (text) => path.posix.basename(text);
const after = (words) => { step(words.length); let at = 0; while (at < words.length && words[at].plain && KEYWORDS.has(words[at].text)) at += 1; return words.slice(at); };
/** The command itself: without `then`, `time`, and values given to it alone. */
function body(words) {
  const rest = after(words);
  let at = 0;
  while (at < rest.length && ASSIGNED.test(rest[at].text)) at += 1;
  return rest.slice(at);
}
/** `name() {` */
const defines = ({ words }) => words.length === 2 && words[1].text === '()';
const variable = (ref) => /[A-Za-z_]\w*/.exec(ref.raw)?.[0] ?? '';

/** `printf -v n '%03d' 4`: a variable gets a number and text that is spelled out. A number that is not typed can run a command. */
const givesNumber = ([option, name, format, number, ...more]) => !more.length && [option, name, format, number].every((w) => w && !w.refs.length && !w.subs.length && !w.glob)
  && option.text === '-v' && /^[A-Za-z_]\w*$/.test(name.text) && !DECIDES.test(name.text) && /^[\w./-]*%0?\d{0,2}d[\w./-]*$/.test(format.text) && /^\d{1,9}$/.test(number.text);

function changesShell({ words }) {
  const rest = after(words);
  // zsh: `while true { … }`, `if [[ 1 ]] …`.
  if (rest.some((w, i) => w.plain && (w.text === '{' || (w.text === ']]' && i < rest.length - 1)))) return true;
  if (rest.some((w, i) => /^[A-Za-z_]\w*\[/.test(w.text) && /\]\+?=/.test(w.text) && (i === 0 || GIVES_VALUE.has(rest[0].text)))) return true;
  const own = body(words);
  const gives = !own.length ? rest : GIVES_VALUE.has(own[0].text) ? own.slice(1) : [];
  if (gives.some((w) => DECIDES.test((ASSIGNED.exec(w.text) ?? [0, w.text])[1]) || /^[-+]/.test(w.text))) return true;
  if (!own.length) return false;
  const [first, ...args] = own;
  if (first.text === 'for' && DECIDES.test(args[0]?.text ?? '')) return true;
  if (first.text === 'set') return !args.every((a) => a.plain && SET_OPTIONS.test(a.text));
  if (first.text === 'read') return args.some((a) => DECIDES.test(a.text));
  if (first.text === 'printf' || first.text === 'print') return /^-v/.test(args[0]?.text ?? '') && !givesNumber(args);
  // `$RUN …` can be any of these; `$DIR/run.sh` is a program.
  return CHANGES_SHELL.has(first.text) || (!first.plain && !first.text.includes('/')) || (first.glob && !/^\[\[?$/.test(first.text));
}

/** The subcommand and what follows it, past the options of git itself. */
function gitArguments(words) {
  let at = 1;
  while (at < words.length && /^-/.test(words[at].text) && words[at].text !== '--version') at += GIT_VALUE.has(words[at].text) ? 2 : 1;
  return words.slice(at);
}
/** `git rm a/b.md`: files given one by one. */
const namesItsFiles = (args) => args.length > 0 && args.every((a) => /^-/.test(a.text) || (!a.refs.length && !a.glob && !a.text.includes('$()') && /[\w-]\.\w+$/.test(a.text)));
function rewritesProject(own) {
  if (own[0]?.text !== 'git') return false;
  const [sub, ...args] = gitArguments(own);
  if (!sub?.plain) return true;
  return !GIT_KEEPS.has(sub.text) && !(/^(?:rm|mv)$/.test(sub.text) && namesItsFiles(args));
}

/** Can this command run a document called `name`? */
function runsDocument(own, name) {
  step(own.length);
  if (!own.length) return false;
  const texts = own.map((w) => w.text);
  const has = own.some((w) => standsFor(w, name));
  if (has && (base(texts[0]) === name || texts.slice(1).some((t) => SHELLS.has(base(t)) || base(t) === 'xargs'))) return true;
  const program = base(texts[0]);
  // These take the files to work on from the document.
  if (has && (program === 'patch' || program === 'xargs' || (program === 'tar' && texts.some((x) => /^(?:-\w*T|--files-from)/.test(x))))) return true;
  const operands = own.slice(1).filter((w) => !/^-./.test(w.text));
  if (SHELLS.has(program)) return !operands.length || has || operands[0].refs.some((r) => r.at + r.raw.length === operands[0].text.length) || operands[0].glob || operands[0].text.includes('$()');
  if (program === 'xargs' || program === 'find') return texts.some((t) => SHELLS.has(base(t)) || INTERPRETER.test(base(t)));
  return INTERPRETER.test(program) && has && (Boolean(operands[0]?.text.includes(name)) || STARTS_TEXT.test(texts.join(' ')));
}

/** The files the command writes its text to, null when one of them is not spelled out. */
function storedIn({ words, targets }) {
  step(targets.length);
  const own = body(words);
  const files = [...targets, ...(own[0]?.text === 'tee' ? own.slice(1).filter((w) => !/^-./.test(w.text)) : [])];
  const known = files.every((w) => { const slash = w.text.lastIndexOf('/'); return !w.text.includes('$()') && !w.glob && w.refs.every((r) => r.at < slash); });
  return known && files.every((w) => !STARTED_BY_OTHERS.test(w.text)) ? files.map((w) => base(w.text)) : null;
}

/** Is the heredoc of this command read by something that is not a shell? */
export const isOtherProgram = (word) => OTHER_PROGRAM.test(base(word?.text ?? ''));
export function otherLanguage(command) {
  const own = body(command.words);
  if (OTHER_PROGRAM.test(base(own[0]?.text ?? ''))) return command.after !== '|' || !/^python|^node/.test(base(own[0].text));
  const files = [...command.targets, ...(own[0]?.text === 'tee' ? own.slice(1).filter((w) => !/^-./.test(w.text)) : [])];
  return /^(?:cat|tee)?$/.test(own[0]?.text ?? '') && files.length > 0 && command.after !== '|' && files.every((w) => OTHER_LANGUAGE.test(w.text));
}

/** The heredocs, delimiter in quotes, that no shell of the call reads: a backtick or a `$(` in them is only text. */
export function notShell(commands) {
  const others = (c) => step(commands.length) ?? commands.filter((o) => o !== c).map((o) => body(o.words));
  return commands.filter((c) => c.heredocs.length && otherLanguage(c) && (isOtherProgram(body(c.words)[0])
    || (storedIn(c) ?? []).length > 0 && storedIn(c).every((name) => others(c).every((own) => isOtherProgram(own[0]) || !runsDocument(own, name)))))
    .flatMap((c) => c.heredocs.filter((h) => h.quoted));
}

/** The text of `command` is stored in files that no other command of the call can run. */
function storedIsData(command, commands) {
  const names = storedIn(command);
  step(commands.length);
  if (!names?.length) return false;
  const rest = commands.filter((c) => c !== command);
  const others = rest.map((c) => body(c.words));
  // `cp a.md b.sh`: from there the text can be run under another name.
  const copied = rest.some((c, i) => names.some((n) => [...c.words, ...c.read].some((w) => standsFor(w, n)))
    && (c.toFile || COPIES.test(others[i].slice(0, 2).map((w) => w.text).join(' ')) || (c.after === '|' && others.some((own) => /^(?:tee|dd|sponge)$/.test(own[0]?.text ?? '')))));
  if (!copied && names.every((n) => DOCUMENT.test(n))) return others.every((own) => names.every((n) => !runsDocument(own, n)));
  // `-O./a.sh`, `core.pager=./a.sh`: an option that starts it.
  if (others.some((own) => own.some((w) => names.some((n) => w.text.includes(n)) && /^-|=/.test(w.text)))) return false;
  // A program or its settings: nothing in the call may start one. `sed` and `awk` run a file given with `-f`.
  return others.every((own) => !own.length || (own[0].plain && (RUNS_NOTHING.has(own[0].text) || (/^(?:sed|awk|find)$/.test(own[0].text) && !own.some((w) => /^-(?:f|exec|ok|delete)/.test(w.text))))))
    && !commands.some((c) => [...c.words, ...c.targets].some((w) => THEIR_FOLDER.test(w.text)));
}

/** Does the word stand for this file? `*.md` does when the pattern can be its name. */
function standsFor(word, name) {
  step(word.glob ? 20 * (word.text.length + name.length) : word.text.length + 4);
  const last = base(word.text);
  if (word.text.includes(name) || last === '') return word.text.includes(name);
  if (!word.glob) return false;
  const pattern = last.split(/(\*+|\?|\[[^\]]*\])/).map((p, i) => (i % 2 ? '.*' : p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))).join('');
  return new RegExp(`^${pattern.replace(/(?:\.\*)+/g, '.*')}$`).test(name);
}
const TAKES_LINES = new Set(['read', 'mapfile', 'readarray']);

/** What holds the name: variables and substitutions (`found`), stored files (`files`), and whether a function prints it. */
function carriers(commands, holds, bodyNames) {
  const found = new Set();
  const files = new Set();
  const functions = new Set(commands.filter(defines).map((c) => c.words[0].text));
  let printed = false;
  const gives = (c) => [...files].some((f) => [...c.words, ...c.read].some((w) => standsFor(w, f))) || (printed && functions.has(body(c.words)[0]?.text));
  for (let round = 0, before = -1; before !== found.size + files.size + Number(printed); round += 1) {
    if (round > MAX_ROUNDS) return null;
    before = found.size + files.size + Number(printed);
    for (const c of commands) {
      step(c.words.length);
      const own = after(c.words);
      const naming = [...c.words, ...c.targets, ...c.given].some((w) => holds(w, found)) || bodyNames(c);
      printed ||= functions.size > 0 && naming;
      if (naming || gives(c)) for (const f of storedIn(c) ?? []) files.add(f);
      if (c.read.some((w) => [...files].some((f) => standsFor(w, f)))) {
        step(commands.length);
        for (const o of commands) if (TAKES_LINES.has(body(o.words)[0]?.text)) for (const w of body(o.words).slice(1)) if (/^\w+$/.test(w.text)) found.add(w.text);
      }
      if (c.inside && (gives(c) || [...c.words, ...c.given].some((w) => holds(w, found)) || bodyNames(c))) found.add(c.inside);
      for (const w of own) { const m = ASSIGNED.exec(w.text); if (m && holds(w, found)) found.add(m[1]); }
      if (own[0]?.text === 'for' && own.slice(2).some((w) => holds(w, found))) found.add(own[1].text);
    }
  }
  return { found, files, functions, gives };
}

/**
 * @param {object[]} commands every command of the call
 * @param {{ names: (word: object) => boolean, bodyNames: (command: object) => boolean, onlyReads: (command: object) => boolean, reaches: (text: string) => boolean }} ask
 *        `names`: does the word name a settings file? `bodyNames`: does a heredoc of the command? `onlyReads`: is the command proven to read?
 *        `reaches`: is it a relative path that may be one of them after a `cd`?
 */
export function nameStaysPut(commands, { names, bodyNames, onlyReads, reaches }) {
  // `found`: the variables that hold the name, and the numbers of the `$( … )` whose output can be it.
  const holds = (w, found) => names(w) || reaches(w.text) || w.refs.some((r) => variable(r) === '_' || found.has(variable(r))) || w.subs.some((id) => found.has(id));
  const carried = carriers(commands, holds, bodyNames);
  if (!carried) return false;
  const { found, files, functions, gives } = carried;
  const inWords = (c) => [...c.words, ...c.targets, ...c.given].some((w) => holds(w, found));
  const pipes = []; // by depth: does the pipe carry what a naming command printed?
  let earlier = false; // a command before this one holds the name
  let last = '';
  return commands.every((c) => {
    if (c.values || defines(c)) return true; // a list gives its values, `carriers` reads them
    const own = body(c.words);
    const naming = inWords(c);
    // After a `( … )` the parser does not say which command the pipe comes from.
    const piped = c.before === '|' && (pipes[c.depth] || (earlier && last === ')'));
    const closes = /^(?:done|fi|\})$/.test(c.words[0]?.text ?? '');
    pipes[c.depth] = c.after === '|' && (piped || naming || gives(c) || bodyNames(c) || (closes && earlier));
    earlier ||= naming || bodyNames(c);
    last = c.after;
    if (changesShell(c) || rewritesProject(own)) return false;
    if (!TAKES_LINES.has(own[0]?.text) && own.some((w) => /^\w+$/.test(w.text) && found.has(w.text)) && !own.some((w, i) => i === 1 && own[0].text === 'for')) return false; // `[ v -eq 1 ]`, `read v`
    const assigns = !own.length || own[0].text === 'local' || own[0].text === 'readonly' || own[0].text === 'declare' || own[0].text === 'typeset';
    if (assigns && !c.targets.length && !piped) return !after(c.words).some((w) => !ASSIGNED.test(w.text) && holds(w, found));
    if (own[0]?.text === 'cd' && own.slice(1).some((w) => holds(w, found))) return false;
    // `… < FILE` gives a command the content of the file: a shell or `xargs` would act on it.
    if (c.read.some((w) => holds(w, found)) && (SHELLS.has(base(own[0]?.text ?? '')) || base(own[0]?.text ?? '') === 'xargs')) return false;
    // The same for a file the call stored the name in, unless the program does nothing with what it is given.
    if (c.read.some((w) => [...files].some((f) => standsFor(w, f))) && !/^(?:done|fi|\})$/.test(own[0]?.text ?? '')
      && !TAKES_LINES.has(own[0]?.text) && !RUNS_NOTHING.has(own[0]?.text) && !onlyReads(c)) return false;
    if (!naming && !piped && !bodyNames(c)) return true;
    const tee = own[0]?.text === 'tee' && own.every((w) => !/^-./.test(w.text) || w.text === '-a') && !own.some((w) => holds(w, found)) && !c.targets.length;
    // A program that a function of the call stands for is not the program.
    if (c.words.some((w) => functions.has(w.text)) || (!tee && !onlyReads(c))) return false;
    return !(c.toFile || tee) || storedIsData(c, commands);
  });
}
