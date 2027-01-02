/**
 * Options that start a program. `git grep`, `less` or `rg` only read, until an option makes them run a
 * command: `git grep --open-files-in-pager=…`, `less +!…`, `rg --pre …`. Two questions are answered here.
 *
 *  - onlyPrints(): may the call be exempt from the shell rules because it just searches or prints? Only when
 *    the reader understands all of it (scan() of lib/heredoc-data.mjs) and every option is on the closed list
 *    of its program below. An option that is not there is not called dangerous: the rules then read the call.
 *  - optionCommands(): the text of an option, a setting or a variable that may be a command, whatever the
 *    program (`--to-command='…'`, `-c alias.x='!…'`, `ProxyCommand=…`, `awk 'system("…")'`), so that every
 *    rule reads it alone. Calls in the code of `python3 -c` and its like: lib/program-calls.mjs. Not seen: text that a program takes from a file.
 *
 * everyCommand() joins the readers of the shell rules: the texts of lib/shell-comments.mjs, the commands inside a
 * command of lib/nested-commands.mjs (of a PowerShell string: lib/pwsh-scan.mjs), the ones in options, and each with its words spelled out
 * (lib/spelled-words.mjs), each inside the other.
 * Linear in the command's length. Node standard library only.
 */
import { refuseTooLarge, step } from './judge-budget.mjs';
import { scan } from './heredoc-data.mjs';
import { nestedCommands } from './nested-commands.mjs';
import { commandsInStrings } from './pwsh-scan.mjs';
import { shellReadings } from './shell-comments.mjs';
import { spelledOut } from './spelled-words.mjs';
import { codeIn, heredocCode, shellTextIn, startedBy } from './program-calls.mjs';
import { notShell } from './switchboard-carry.mjs';

/* ------------------------------------------------------------------ options that only read */

/**
 * `alone`: options accepted as they are, a value joined to them included. `value`: options whose next word is
 * their value, whatever it looks like. `plus`: a word that starts with `+` is an option too.
 */
const GIT = {
  grep: {
    alone: /^-(?:[acEFGHhIilLnoPpqrvWwz0-9]*(?:[efmABC][\s\S]+)?|-(?:cached|untracked|no-index|exclude-standard|recurse-submodules|ignore-case|word-regexp|invert-match|text|line-number|column|full-name|files-with-matches|files-without-match|name-only|null|only-matching|count|heading|break|show-function|function-context|and|or|not|all-match|quiet|fixed-strings|basic-regexp|extended-regexp|perl-regexp|no-color|(?:color|max-depth|max-count|context|after-context|before-context|threads)(?:=.*)?))$/,
    value: /^-[acEFGHhIilLnoPpqrvWwz]*[efmABC]$/,
  },
  log: {
    alone: /^-(?:\d+|[abcEFigmpPqstuwWz]|[nSGLUMCBX][\s\S]*|-(?:oneline|shortstat|numstat|name-only|name-status|summary|all|follow|merges|no-merges|first-parent|reverse|graph|no-decorate|patch|no-patch|no-color|no-ext-diff|no-textconv|cc|topo-order|date-order|author-date-order|pickaxe-regex|pickaxe-all|invert-grep|all-match|fixed-strings|extended-regexp|perl-regexp|regexp-ignore-case|left-right|cherry-pick|boundary|raw|check|full-history|no-notes|(?:stat|branches|tags|remotes|decorate|color|abbrev|abbrev-commit|format|pretty|since|until|after|before|author|committer|grep|diff-filter|date|max-count|skip|word-diff|unified|find-renames|find-copies|relative)(?:=[\s\S]*)?))$/,
    value: /^-(?:[nSGL]|-(?:since|until|after|before|author|committer|grep|max-count|skip|date|diff-filter))$/,
  },
  commit: {
    alone: /^-(?:[aqsvnioz]*(?:[mFCt][\s\S]+)?|S\w*|-(?:amend|no-edit|no-verify|signoff|no-signoff|no-gpg-sign|allow-empty|allow-empty-message|quiet|all|dry-run|only|include|verbose|status|no-status|(?:message|file|author|date|trailer|fixup|cleanup|reuse-message)(?:=[\s\S]*)?))$/,
    value: /^-(?:[aqsvnioz]*[mFCt]|-(?:message|file|author|date|trailer|fixup|cleanup|reuse-message))$/,
  },
  tag: {
    alone: /^-(?:[adfilsv]*(?:[mFu][\s\S]+)?|n\d*|-(?:list|delete|annotate|force|sign|no-sign|verify|ignore-case|(?:message|file|sort|format|points-at|contains|no-contains|merged|no-merged|cleanup|local-user|column|color)(?:=[\s\S]*)?))$/,
    value: /^-(?:[adfs]*[mFu]|-(?:message|file|sort|format|points-at|cleanup|local-user))$/,
  },
};
GIT.show = GIT.log;
const GH = {
  alone: /^-(?:[acdfilmorsuyn]|[btFRLqHBST][\s\S]+|-(?:draft|fill|fill-first|fill-verbose|squash|merge|rebase|auto|admin|delete-branch|comments|watch|required|fail-fast|approve|request-changes|yes|patch|name-only|paginate|no-maintainer-edit|help|(?:body|body-file|title|repo|label|add-label|remove-label|assignee|add-assignee|remove-assignee|milestone|project|add-project|reviewer|add-reviewer|state|limit|search|author|json|jq|template|head|base|comment|reason|subject|match-head-commit|interval|color)(?:=[\s\S]*)?))$/,
  value: /^-(?:[btFRLqHBST]|-(?:body|body-file|title|repo|label|add-label|remove-label|assignee|add-assignee|remove-assignee|milestone|project|add-project|reviewer|add-reviewer|state|limit|search|author|json|jq|template|head|base|reason|subject|match-head-commit|interval))$/,
};
const PROGRAMS = {
  rg: {
    alone: /^-(?:[acFhHiIlLnNoPqsSuUvwx0]*(?:[ABCEegtTmMjdfr][\s\S]+)?|-(?:files|files-with-matches|files-without-match|hidden|no-heading|heading|line-number|no-line-number|ignore-case|smart-case|case-sensitive|fixed-strings|word-regexp|multiline|only-matching|count|count-matches|invert-match|pcre2|null|follow|column|trim|vimgrep|json|stats|text|no-messages|with-filename|no-filename|no-ignore[a-z-]*|(?:glob|iglob|type|type-not|max-count|max-depth|max-columns|context|after-context|before-context|color|colors|regexp|file|replace|sort|sortr|threads|encoding)(?:=[\s\S]*)?))$/,
    value: /^-(?:[acFhHiIlLnNoPqsSuUvwx0]*[ABCEegtTmMjdfr]|-(?:glob|iglob|type|type-not|max-count|max-depth|max-columns|context|after-context|before-context|color|colors|regexp|file|replace|sort|sortr|threads|encoding))$/,
  },
  ag: { alone: /^-(?:[acFhHilLnoQrsSuUvwz0]*(?:[ABCGgm][\s\S]*)?|-(?:hidden|literal|ignore-case|smart-case|case-sensitive|word-regexp|files-with-matches|files-without-matches|count|nocolor|nogroup|nonumbers|numbers|column|(?:ignore|ignore-dir|depth)(?:=.*)?))$/, value: /^-(?:[Ggm]|-(?:ignore|ignore-dir|depth))$/ },
  less: { alone: /^-(?:[aAcCeEfFgGiIJLmMnNqQrRsSuUwWX]+|-(?:chop-long-lines|RAW-CONTROL-CHARS|raw-control-chars|quit-if-one-screen|no-init|LINE-NUMBERS|line-numbers|ignore-case|squeeze-blank-lines|no-lessopen))$/, value: /^$/, plus: true },
  more: { alone: /^-(?:[cdflsu]+|\d+)$/, value: /^$/, plus: true },
};
/** No option of these starts a program, writes a file or changes what a later word means. */
const ANY_OPTION = new Set(['grep', 'cat', 'head', 'tail', 'echo']);

const mayBeAnything = (word) => word.refs.length > 0 && word.refs[0].at === 0;

function optionsOnlyRead(words, { alone, value, plus = false }) {
  step(words.length);
  for (let i = 0; i < words.length; i += 1) {
    const { text } = words[i];
    if (text === '--') return true;
    if (mayBeAnything(words[i]) || (words[i].glob && /^[{*?[]/.test(text))) return false;
    if (plus && text.startsWith('+')) return false;
    if (!/^-./.test(text)) continue;
    if (value.test(text)) { i += 1; continue; }
    if (!alone.test(text)) return false;
  }
  return true;
}

function commandOnlyPrints(command, others) {
  const typed = command.words[0]?.text === 'sudo' ? command.words.slice(1) : command.words;
  // PowerShell finds a program in any letter case, with or without `.exe`.
  const plainName = (w) => ({ ...w, text: w.text.toLowerCase().replace(/\.exe$/, '') });
  const words = others ? typed.map((w, i) => (i ? w : plainName(w))) : typed;
  const [first, second] = words;
  if (!first?.plain) return false;
  const name = first.text;
  if (ANY_OPTION.has(name)) return true;
  // zsh evaluates the argument of a number format, and a substitution in it is run.
  if (name === 'printf') return !words.some((w) => /\$\(|`/.test(w.text));
  if (name === 'git') return Boolean(second?.plain) && Object.hasOwn(GIT, second.text) && optionsOnlyRead(words.slice(2), GIT[second.text]);
  if (name === 'gh') return Boolean(second?.plain) && /^(?:issue|pr)$/.test(second.text) && optionsOnlyRead(words.slice(2), GH);
  if (Object.hasOwn(PROGRAMS, name)) return optionsOnlyRead(words.slice(1), PROGRAMS[name]);
  return others;
}

/** One command, as scan() gives it: a program of the lists above, with options that start and write nothing. */
export const readsByOptions = (words) => (words[0]?.text === 'git' || Object.hasOwn(PROGRAMS, words[0]?.text ?? '')) && commandOnlyPrints({ words }, false);

/**
 * Does every command of the call only search or print, with options known to do no more?
 * `others`: what to answer for a program that is not in the lists (PowerShell has lists of its own).
 */
export function onlyPrints(text, { others = false } = {}) {
  // A backslash is no escape in PowerShell: where it would be one here, the words are not the same.
  if (others && /\\[\s'"]/.test(text)) return false;
  const { ok, commands } = scan(text);
  return ok && commands.every((c) => commandOnlyPrints(c, others));
}

/* ------------------------------------------------------------------ commands inside options */

const WORD_OR_END = /(?:\\[\s\S]|'[^']*'|"(?:\\[\s\S]|[^"\\])*"|[^\s;|&'"\\])+|[;|&\n]/g;
const QUOTED = /\\([\s\S])|'([^']*)'|"((?:\\[\s\S]|[^"\\])*)"/g;
const unquoted = (word) => word.replace(QUOTED, (all, one, single, double) => one ?? single ?? double.replace(/\\(["\\$`])/g, '$1'));
/** The text of a message is no command: `-m "…"`, `--body=…`. */
const MESSAGE = /^(?:-[aqsSv]*m|--(?:message|body|title|subject|notes|description|reason|comment|grep|trailer)=)/;
/** Words after which a command stands: of any program, and of git alone. */
const NEXT_IS_COMMAND = /^(?:-P|--(?:pager|pre|to-command|exec|rsh|command|editor|use-compress-program|extcmd|upload-pack|receive-pack)|-(?:exec|ok)(?:dir)?|(?:.*\/)?xargs)$/;
const NEXT_IN_GIT = /^(?:-x|--(?:tree|index|env|msg|commit|parent)-filter|foreach|run)$/;
/** `xargs -0 -I {} cp …`: its own options, before the command. */
const OPTIONS_FIRST = /^(?:(?:-\S*|\{\}|\d+)\s+)+/;
const RUNS_TEXT = /\b(?:system|popen|exec\w*|spawn\w*|qx)\s*[({]\s*(?:\\?["'`])([^"'`\\]*)/g;
/** `exec=…` in `--checkpoint-action=exec=…`, `!…` of an alias or of less. */
const BEFORE_COMMAND = /^(?:[\w.-]+=|[!+]+|\s+)+/;
const SHORT_OPTIONS = 4;

/** What a word gives to a program as the text of an option, a setting or a variable. */
function wordCommands(word) {
  const text = unquoted(word);
  if (!/\s/.test(text) || MESSAGE.test(text)) return [];
  const named = /^(?:-{0,2}[\w.-]+=|\+)/.exec(text);
  if (named) return [text.slice(named[0].length).replace(BEFORE_COMMAND, '')];
  const short = /^-[A-Za-z]+/.exec(text);
  if (short) return Array.from({ length: Math.min(SHORT_OPTIONS, short[0].length - 1) }, (_, i) => text.slice(i + 2).replace(BEFORE_COMMAND, ''));
  return text.startsWith('!') ? [text.replace(BEFORE_COMMAND, '')] : [];
}

/** The formats that take no number from the arguments. zsh works out the others, a width `*` and `%n` too. */
const NO_NUMBER = /^(?:[^%$`]|%%|%[-+ #0'\d.$]*[sbqc])*$/;
/** What may stand before the name of a command: `then`, `X=1`, `exec`. */
const BEFORE_NAME = /^(?:then|do|else|elif|if|while|until|time|command|builtin|exec|noglob|nocorrect|coproc|[-!{]|[A-Za-z_]\w*=.*)$/s;
/** `print` has a format only after `-f`. */
const PRINT_FORMAT = /^-[A-Za-z]*f/;
/** Programs that run a text as a command. */
const SHELL_WORD = /^(?:.*\/)?(?:ba|da|k|z)?sh$|^eval$/;
/** `printf '%d' 'path[$(…)]'` in zsh runs what stands in the number, also in '…'. `words`: one command, without its quotes. */
function numberCommands(words) {
  step(words.length);
  // Where the name stands is not judged: it may follow `exec`, a redirection, `f() {`.
  let at = ['printf', 'print'].map((name) => words.indexOf(name)).find((i) => i !== -1) ?? -1;
  while (at !== -1 && words[at + 1] === words[at]) at += 1;
  // `$P` may be the name too: there only where a name stands, and for a number with a `[`, the form that runs.
  const unknown = at === -1;
  if (unknown) at = words.findIndex((w) => !BEFORE_NAME.test(w));
  if (unknown && !words[at]?.startsWith('$')) return [];
  const hidden = (a) => /\$\(|`/.test(a) && (!unknown || a.includes('['));
  const args = words.slice(at + 1);
  if (words[at] === 'print' && !args.some((a) => PRINT_FORMAT.test(a))) return [];
  let i = 0;
  while (/^-./.test(args[i] ?? '') && args[i] !== '--') i += args[i] === '-v' ? 2 : 1;
  if (args[i] === '--') i += 1;
  const attached = args.slice(0, i).some((a) => /^-[A-Za-z]*f./s.test(a));
  if (unknown ? args.every((a) => hidden(a) || NO_NUMBER.test(a)) : !attached && NO_NUMBER.test(args[i] ?? '')) return [];
  // The quotes left in the argument hide nothing from zsh: it is read as typed, and as inside "…".
  return args.slice(attached || unknown ? 0 : i + 1).filter(hidden).flatMap((a) => [a, `"${a.replaceAll('"', '')}`]).flatMap((a) => nestedCommands(a).slice(0, -1).map((n) => n.text));
}

/** The commands that options, settings and variables of this command may run, each as a text of its own. */
export function optionCommands(command) {
  const cmd = String(command);
  step(cmd.length);
  const found = [];
  let next = null; // the words after an option whose value is a command, to the end of this command
  let git = false;
  let words = [];
  let shell = false;
  const texts = []; // that a shell of this call may run
  const end = () => {
    found.push(...numberCommands(words), ...codeIn(words).flatMap(startedBy), ...shellTextIn(words));
    shell ||= words.some((w) => SHELL_WORD.test(w));
    texts.push(...words.filter((w) => /\s/.test(w) && w.includes('print')), ...(words.includes('eval') && words.some((w) => w.includes('print')) ? [words.slice(words.indexOf('eval') + 1).join(' ')] : []));
    words = [];
    // In quotes the first word is the whole command; without them the command is all the words.
    if (next?.length) found.push(...new Set([...(/\s/.test(next[0]) ? [next[0]] : []), next.join(' ').replace(OPTIONS_FIRST, '')]));
    next = null;
    git = false;
  };
  for (const [word] of cmd.matchAll(WORD_OR_END)) {
    if (/^[;|&\n]$/.test(word)) { end(); continue; }
    found.push(...wordCommands(word));
    words.push(unquoted(word));
    if (next) next.push(unquoted(word));
    else if (NEXT_IS_COMMAND.test(word) || (git && NEXT_IN_GIT.test(word))) next = [];
    git ||= /(?:^|\/)git$/.test(word);
  }
  end();
  if (shell) found.push(...texts);
  for (const m of cmd.matchAll(RUNS_TEXT)) found.push(m[1]);
  return found.filter((text) => text.trim());
}

/* ------------------------------------------------------------------ every command of a call */

/** Honest calls stay far below: past it the text is made to cost time, and the gate says so by failing. */
const MOST_TEXT = 40;
/** What the readers of one text take beside its letters: thousands of short inner texts cost this, and not their length. */
const TEXT_STEPS = 200;

function withoutOtherPrograms(text) {
  if (!text.includes('<<')) return text;
  const { ok, commands } = scan(text, { wide: true });
  return !ok ? text : notShell(commands).sort((a, b) => b.bodyStart - a.bodyStart).reduce((all, h) => step(all.length) ?? all.slice(0, h.bodyStart) + all.slice(h.bodyEnd), text);
}

/**
 * Every text the rules read for one call: `command` under each reading, then the commands inside each, inner
 * ones and those of options, to any depth.
 * `quotedOnly`: without the inner commands, and the texts for a shell, that a reader of the whole call finds by itself.
 */
export function everyCommand(command, { pwsh = false, quotedOnly = false } = {}) {
  const typed = shellReadings(command, { pwsh });
  const all = new Set(typed);
  // What a program reads from a heredoc is no shell text, but for the commands it starts.
  const started = pwsh ? [] : typed.flatMap(heredocCode).flatMap(startedBy);
  // The text of a program or a page stays in what the rules read as typed, and has no commands inside it.
  const shell = new Map(pwsh ? [] : typed.map((text) => [text, withoutOtherPrograms(text)]));
  for (const found of started) all.add(found);
  let budget = MOST_TEXT * command.length + 100_000;
  for (const text of all) {
    step(TEXT_STEPS);
    budget -= text.length;
    if (budget < 0) refuseTooLarge();
    const read = shell.get(text) ?? text;
    const inner = pwsh ? commandsInStrings(read) : nestedCommands(read).filter((n) => !quotedOnly || n.quoted || n.around).map((n) => n.text);
    const spelled = pwsh ? [] : [{ text: read }, ...nestedCommands(read)].flatMap((n) => spelledOut(n.text, { own: quotedOnly, harmless: onlyPrints }));
    for (const found of [...inner, ...optionCommands(read), ...spelled]) all.add(found);
  }
  return [...all];
}
