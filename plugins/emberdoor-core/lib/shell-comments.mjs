/**
 * The texts a shell may read in one command. A comment, a backslash that joins two lines and a quote that
 * is never closed each make a reader of quotes lose its place: after `# don't` the apostrophe opened a
 * string, and the lines below it were hidden from the rules. So the rules read the command as typed AND
 * every other text that shellReadings() gives, and the strictest answer wins.
 *
 * A comment starts at an unquoted `#` at the start of a word and ends with its line; nothing in it opens a
 * quote, a heredoc or a substitution, and a backslash at its end joins nothing. A `#` inside a word,
 * in `${x#y}`, `$#`, in quotes or in a heredoc body is not one. An interactive zsh has no comments unless
 * it is told to, which is the command as typed. PowerShell: `#` and `<# … #>`, backtick escapes, doubled
 * quotes and here-strings. Linear in the command's length. Node standard library only.
 */
import { step } from './judge-budget.mjs';

export const HEREDOC = /<<(-?)[ \t]*((?:'[^'\n]*'|"[^"\n]*"|\\.|[^\s;&|<>()'"\\])+)/y;
const AFTER_WHAT = /[\s;|&()<>]/;

/** The index just past the bodies of the heredocs opened on the line that ends before `from`. */
export function skipBodies(cmd, from, pending) {
  let at = from;
  for (const { delim, strip } of pending) {
    while (at < cmd.length) {
      const nl = cmd.indexOf('\n', at);
      const end = nl === -1 ? cmd.length : nl;
      const line = strip ? cmd.slice(at, end).replace(/^\t+/, '') : cmd.slice(at, end);
      at = Math.min(end + 1, cmd.length);
      if (line === delim) break;
    }
  }
  return at;
}

const endOfLine = (cmd, from) => { const nl = cmd.indexOf('\n', from); return nl === -1 ? cmd.length : nl; };

/** The command without its comments, and whether a quote is still open at its end. */
export function withoutComments(command) {
  const cmd = String(command);
  step(cmd.length);
  if (!/[#'"`]/.test(cmd)) return { text: cmd, open: false };
  const stack = []; // `'`, `"`, `$'`, '`', `(` or `{` (of `${`)
  const kept = [];
  let from = 0;
  let pending = [];
  let wordStart = true;
  let i = 0;
  while (i < cmd.length) {
    const ch = cmd[i];
    const top = stack[stack.length - 1];
    const here = i;
    if (top === "'") { if (ch === "'") stack.pop(); i += 1; continue; }
    if (ch === '\\') { i += 2; wordStart = false; continue; }
    if (top === "$'") { if (ch === "'") stack.pop(); i += 1; continue; }
    if (ch === '"') { if (top === '"') stack.pop(); else stack.push('"'); i += 1; wordStart = false; continue; }
    if (ch === '`') { step(stack.length); if (stack.includes('`')) { while (stack.pop() !== '`'); wordStart = false; } else { stack.push('`'); wordStart = true; } i += 1; continue; }
    if (ch === '$' && (cmd[i + 1] === '(' || cmd[i + 1] === '{')) { stack.push(cmd[i + 1]); wordStart = cmd[i + 1] === '('; i += 2; continue; }
    if (top === '"') { i += 1; continue; }
    if (ch === '$' && cmd[i + 1] === "'") { stack.push("$'"); wordStart = false; i += 2; continue; }
    if (ch === "'") { stack.push("'"); wordStart = false; i += 1; continue; }
    if (top === '{') { if (ch === '}') stack.pop(); wordStart = false; i += 1; continue; }
    if (ch === '(') stack.push('(');
    else if (ch === ')' && top === '(') { stack.pop(); wordStart = false; i += 1; continue; }
    if (ch === '#' && wordStart) {
      kept.push(cmd.slice(from, i));
      i = endOfLine(cmd, i);
      from = i;
      continue;
    }
    if (ch === '<' && cmd[i + 1] === '<' && cmd[i + 2] !== '<' && cmd[i - 1] !== '<') {
      HEREDOC.lastIndex = i;
      const m = HEREDOC.exec(cmd);
      if (m) { pending.push({ strip: m[1] === '-', delim: m[2].replace(/['"\\]/g, '') }); i += m[0].length; wordStart = false; continue; }
    }
    i += 1;
    if (ch === '\n' && pending.length) { i = skipBodies(cmd, i, pending); pending = []; }
    wordStart = AFTER_WHAT.test(cmd[here]);
  }
  kept.push(cmd.slice(from));
  return { text: kept.join(''), open: stack.some((s) => s !== '(' && s !== '{') };
}

const SINGLE = /['\u2018-\u201b]/;
const DOUBLE = /["\u201c-\u201e]/;
/** The same for PowerShell. A typographic quote counts as a quote, as PowerShell reads it. */
export function withoutPwshComments(command) {
  const cmd = String(command);
  step(cmd.length);
  if (!cmd.includes('#')) return { text: cmd, open: false };
  const kept = [];
  let from = 0;
  let quote = null;
  let i = 0;
  while (i < cmd.length) {
    const ch = cmd[i];
    if (quote) {
      if (ch === '`' && quote === DOUBLE) i += 1;
      else if (quote.test(ch)) { if (quote.test(cmd[i + 1] ?? '')) i += 1; else quote = null; }
      i += 1;
    } else if (ch === '`') i += 2;
    else if (ch === '@' && /^@['"\u2018-\u201e][ \t]*\r?\n/.test(cmd.slice(i, i + 80))) {
      const close = (SINGLE.test(cmd[i + 1]) ? /\n['\u2018-\u201b]@/g : /\n["\u201c-\u201e]@/g);
      close.lastIndex = i + 2;
      const m = close.exec(cmd);
      if (!m) break;
      i = m.index + 3;
    } else if (SINGLE.test(ch)) { quote = SINGLE; i += 1; }
    else if (DOUBLE.test(ch)) { quote = DOUBLE; i += 1; }
    else if (ch === '<' && cmd[i + 1] === '#') {
      const end = cmd.indexOf('#>', i + 2);
      kept.push(cmd.slice(from, i), ' ');
      i = end === -1 ? cmd.length : end + 2;
      from = i;
    } else if (ch === '#' && (i === 0 || /[\s;|&(){}]/.test(cmd[i - 1]))) {
      kept.push(cmd.slice(from, i));
      i = endOfLine(cmd, i);
      from = i;
    } else i += 1;
  }
  kept.push(cmd.slice(from));
  return { text: kept.join(''), open: quote !== null };
}

const joinLines = (text) => text.replaceAll('\\\n', '');

/**
 * Every text the shell may read in `command`, the one as typed first: without its comments, with its lines
 * joined, both, and without quotes at all when one of them is never closed.
 */
export function shellReadings(command, { pwsh = false } = {}) {
  const typed = String(command);
  const { text, open } = pwsh ? withoutPwshComments(typed) : withoutComments(typed);
  const readings = [typed, text];
  if (!pwsh) readings.push(joinLines(typed), joinLines(text));
  if (open) readings.push(typed.replace(/['"`]/g, ' '), text.replace(/['"`]/g, ' '));
  return [...new Set(readings)];
}
