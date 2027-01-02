/**
 * The commands that a program given on the command line starts (issue #181). `python3 -c "…"`, `node -e "…"` and their
 * like, and a heredoc that such a program reads, can start another program with its arguments as one text or as a list.
 * The rules read shell text, so each such call is written out as one: `run(['a', '-b'])` gives `a -b`.
 *
 * Only calls written out in the code are seen, with their words as plain strings. What is no string is written `_`.
 * Not seen: a list kept in a variable, a word put together while it runs, a program that is stored in a file.
 * Linear in the text's length: a call is read for MAX_CALL characters at most, and never twice.
 * Node standard library only.
 */
import { step } from './judge-budget.mjs';
import { longOptions } from './shell-options.mjs';

const NAMES = String.raw`(?:python[\d.]*|node|nodejs|deno|bun|ruby|perl|php)`;
const PROGRAM = String.raw`(?:\S*\/)?${NAMES}`;
const IS_PROGRAM = new RegExp(`^${PROGRAM}$`);
const HOLDS_PROGRAM = /\b(?:python|node|deno|bun|ruby|perl|php)/;
/** Options that take a value of their own before the code, by program. In php `-r` is the code. */
const WITH_VALUE = [[/python/, /^-[A-Za-z]*[WX]$/], [/node|bun|deno/, /^(?:-r|-C|--(?:require|import|conditions|loader|experimental-loader|input-type|env-file))$/], [/ruby/, /^-[rICEF]$/], [/perl/, /^-I$/], [/php/, /^-[dcz]$/]];
/** The option whose value is code: `-c`, `-e`, `-pe`, `--eval`; `-r` for php. */
const CODE_NEXT = /^(?:-[A-Za-z]*[ceEpr]|--(?:eval|print)|eval)$/;
const CODE_JOINED = /^(?:-[ceEr]|--(?:eval|print)=)([\s\S]+)$/;
/** A heredoc on the line of such a program, with a delimiter in any form. */
const MARK = String.raw`<<(-?)[ \t]*(?:'([^'\n]+)'|"([^"\n]+)"|\\?([\w.-]+))`;
const READS_HEREDOC = new RegExp(String.raw`(?:^|[;&|(]|\s)${PROGRAM}(?:\s[^;&|]*)?(?<!<)${MARK}`);
/** `cat <<E | python3`: the program gets it through a pipe. */
const PIPED_HEREDOC = new RegExp(String.raw`(?<!<)${MARK}[^;&|]*\|[ \t]*${PROGRAM}(?:[ \t]+-[^;&|]*)?[ \t]*(?:$|[;&|)])`);
/** `python3 <<< '…'`. The folders before the name reach back to the last sign and no further: with `\S*` each of `a;a;a;` reads the rest again. */
const HERE_STRING = new RegExp(String.raw`(?:^|[;&|(]|\s)(?:[^\s;&|(]*\/)?${NAMES}(?:[ \t]+-[^\s;&|<]*)*[ \t]*<<<[ \t]*(?:'([^']*)'|"((?:[^"\\]|\\[\s\S])*)")`, 'g');

const CALL = /\b(?:system|p?open[23]?|Popen|getoutput|getstatusoutput|exec\w*|spawn\w*|run|call|check_call|check_output|create_subprocess_\w+|Command|capture\w*|passthru|shell_exec)\b(?:Sync)?\s*(?=[(\s'"\x60])/g;
/** Ruby's and Perl's own quotes for a command: `%x(…)`, `qx{…}`. */
const QUOTED_COMMAND = /(?:%x|\bqx)\s?(?:\(([^()\n]{0,400})\)|\{([^{}\n]{0,400})\}|\[([^[\]\n]{0,400})\])/g;
/** Names that any code may give to a function of its own: they start a program only in one of the usual forms. */
const COMMON = /^(?:run|call|Command)$/;
const USUAL_FORM = /^\(\s*(?:args\s*=\s*)?[[(]|^[^\n;]{0,400}\bshell\s*=\s*True\b/;
const MAX_CALL = 4_000;
const MAX_WORDS = 200;
const ESCAPED = { n: '\n', t: '\t', r: '\r' };
/** The words after these are the text of a message, and no command. */
const MESSAGE = /^(?:-[aqsSv]*m|--(?:message|body|title|subject|notes|description|reason|comment|grep|trailer))$/;
/** Programs that run nothing of what they are given. */
const TAKES_TEXT = /^(?:\S*\/)?(?:echo|printf|grep|egrep|fgrep|rg|ag|ack|logger|say)$/;
const SHELL = /^(?:\S*\/)?(?:(?:ba|z|da|k)?sh|cmd(?:\.exe)?|pwsh|powershell)$/;

/** The string that opens at `i`, and where it ends; null when it does not end. */
function stringAt(code, i, end) {
  const quote = code.startsWith(code[i].repeat(3), i) && code[i] !== '`' ? code[i].repeat(3) : code[i];
  let text = '';
  for (let k = i + quote.length; k < end; k += 1) {
    if (code[k] === '\\') { k += 1; text += ESCAPED[code[k]] ?? code[k] ?? ''; } else if (code.startsWith(quote, k)) return { text, next: k + quote.length };
    else text += code[k];
  }
  return null;
}

/** The words that the call whose arguments start at `from` gives to a program, and where reading stopped. */
function wordsOf(code, from) {
  const end = Math.min(code.length, from + MAX_CALL);
  const words = [];
  const open = [];
  let i = from;
  for (; i < end && words.length < MAX_WORDS; i += 1) {
    const ch = code[i];
    if (ch === '"' || ch === "'" || ch === '`') {
      const found = stringAt(code, i, end);
      if (!found) return { words, next: end };
      words.push(found.text);
      i = found.next - 1;
      if (!open.length && !/^\s*,/.test(code.slice(i + 1, i + 40))) break; // `system 'a', 'b'`, with no parentheses
    } else if (ch === '(' || ch === '[') open.push(ch);
    else if (ch === ')' || ch === ']') {
      open.pop();
      if (ch === ']' || !open.length) { i += 1; break; }
    } else if (ch === '{') {
      const list = /^\{\s*args\s*:\s*(?=\[)/.exec(code.slice(i, i + 200));
      if (!list) break;
      i += list[0].length - 1;
    } else if (/^(?:%w|qw)[[({<|]/.test(code.slice(i, i + 3))) {
      const close = /[\])}>|]/g;
      close.lastIndex = i + 3;
      const at = close.exec(code)?.index ?? end;
      words.push(...code.slice(i + 3, Math.min(at, end)).split(/\s+/).filter(Boolean));
      i = at;
      if (!open.length) { i += 1; break; }
    } else if (/[\w$]/.test(ch)) {
      const start = i;
      const name = /^[\w$.]+/.exec(code.slice(i, i + 200))[0];
      i += name.length - 1;
      const next = code.slice(i + 1, i + 12);
      // `args=[…]`, `r'…'`: a name before a value, or a letter before a string.
      // `...a` and `*a` are words of their own number, perhaps none, and `shell=True` is no word: they take no place.
      if (!/^\s*[=:]/.test(next) && !/^['"]/.test(next) && !/(?:\.\.\.|\*|=\s?)$/.test(code.slice(Math.max(from, start - 3), start))) words.push('_');
    } else if (!/[\s,*&.]/.test(ch) && !open.length) break;
  }
  return { words, next: Math.max(i, from) };
}

/** A list of words as the command it starts. The rules know a program by its place, so what is unknown before it goes. */
function asCommands(words) {
  if (!words.some((w) => w !== '_')) return [];
  if (words.length === 1) return words;
  let own = words.slice(words.findIndex((w) => w !== '_'));
  // `execvp('a', ['a', '-b'])`: the name, then the list that begins with it.
  if (own.length > 1 && own[1].split('/').at(-1) === own[0].split('/').at(-1)) own = own.slice(1);
  const texts = SHELL.test(own[0]) ? own.slice(1).filter((w) => /\s/.test(w)) : [];
  // What such a program is given is a text to print or to look for, whatever words it holds.
  const shown = TAKES_TEXT.test(own[0]) || (/(?:^|\/)git$/.test(own[0]) && own[1] === 'grep');
  return [own.map((w, i) => (MESSAGE.test(own[i - 1] ?? '') || (shown && /\s/.test(w)) ? 'message' : w)).join(' '), ...texts];
}

/** The commands started by calls that stand in `code`. */
export function startedBy(code) {
  step(code.length);
  const found = [...code.matchAll(QUOTED_COMMAND)].map((m) => m[1] ?? m[2] ?? m[3]).filter(Boolean);
  let from = 0;
  for (const m of code.matchAll(CALL)) {
    if (m.index < from) continue;
    const at = m.index + m[0].length;
    if (COMMON.test(m[0].trim()) && !/(?:subprocess|\bsp|Deno)\.$/.test(code.slice(Math.max(0, m.index - 12), m.index)) && !USUAL_FORM.test(code.slice(at, at + 500))) continue;
    const { words, next } = wordsOf(code, at);
    step(next - at);
    // An inner call may stand in the arguments of this one: only what gave words is passed over.
    if (words.length) { found.push(...asCommands(words)); from = next; }
  }
  return found;
}

/** The text that a shell in the words of one command is given, when it may start such a program: `sh -c 'python3 -c …'`. */
export function shellTextIn(words) {
  const at = words.findIndex((w) => SHELL.test(w));
  const args = at === -1 ? [] : longOptions(words[at].split('/').at(-1), words.slice(at + 1));
  const option = args.findIndex((w) => /^-[A-Za-z]*c$/.test(w));
  const text = option === -1 ? '' : args[option + 1] ?? '';
  return /\s/.test(text) && HOLDS_PROGRAM.test(text) ? [text] : [];
}

/** The code in the words of one command, quotes taken off: `python3 -c CODE`. */
export function codeIn(words) {
  const at = words.findIndex((w) => IS_PROGRAM.test(w));
  if (at === -1) return [];
  const withValue = WITH_VALUE.find(([program]) => program.test(words[at]))?.[1];
  for (let i = at + 1; i < words.length; i += 1) {
    if (withValue?.test(words[i])) { i += 1; continue; }
    if (CODE_NEXT.test(words[i])) return words.slice(i + 1, i + 2);
    const joined = CODE_JOINED.exec(words[i]);
    if (joined) return [joined[1]];
    if (!words[i].startsWith('-')) return [];
  }
  return [];
}

/** The heredocs and here-strings that such a program reads: with no file to run, or `-`, it runs them. */
export function heredocCode(command) {
  if (!command.includes('<<')) return [];
  const lines = command.split('\n');
  const found = step(command.length) ?? [...command.matchAll(HERE_STRING)].map((m) => m[1] ?? m[2].replace(/\\([\\"$`])/g, '$1'));
  for (let i = 0; i < lines.length; i += 1) {
    step(lines[i].length);
    const line = lines[i].slice(0, MAX_CALL);
    const m = READS_HEREDOC.exec(line) ?? PIPED_HEREDOC.exec(line);
    if (!m) continue;
    const name = m[2] ?? m[3] ?? m[4];
    const end = lines.findIndex((l, k) => k > i && (m[1] ? l.replace(/^\t+/, '') : l) === name);
    step(lines.length);
    if (end === -1) continue;
    found.push(lines.slice(i + 1, end).join('\n'));
    i = end;
  }
  return found;
}
