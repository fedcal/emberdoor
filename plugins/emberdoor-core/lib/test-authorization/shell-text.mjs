/**
 * A command of a POSIX shell made ready for command-runs.mjs: what is a text for a program is set apart from what is a command.
 *
 *   prepare(command, isListed)     { text, texts, doubt }: comments are gone; a heredoc is a here-string `<<< \ue200N` whose text is texts[N] =
 *                                { body, quoted }, added to the `texts` it is given; `( … )` is `{ …; }`; the values of an array, and arithmetic, are left out
 *   literals(command)              Map: each variable that the command gives a value once, in full, and changes nowhere else
 *   writtenFiles(command)          the names of the files the command writes with a redirection or with tee
 *   substitutions(body)            the commands in `$( … )` and backticks of a heredoc the shell expands
 *
 * When this reader loses its way (a quote never closed, too many heredocs), it gives the text back as it was, with `lost`: then a
 * heredoc is judged line by line as commands. `doubt`: there is an apostrophe in a `"${…}"`, which is a sign for some shells and a
 * quote for others. It is taken for a sign, and with `quotes` for a quote, whose text is left out. Reads nothing from disk. Each character is
 * read a fixed number of times, whatever the text holds: test/authorization-long.test.mjs. Node standard library only.
 */
import { step } from '../judge-budget.mjs';
import { spelledOut } from '../spelled-words.mjs';

export const TEXT_AT = 0xe200;
const BLANK = /[ \t]/;

/** The delimiter after `<<`: { word, quoted, end }, its quotes removed. */
function delimiter(text, at) {
  let i = at;
  while (BLANK.test(text[i] ?? '')) i += 1;
  let word = '';
  let quoted = false;
  for (; i < text.length && !/[\s;|&<>()]/.test(text[i]); i += 1) {
    const ch = text[i];
    if (ch === "'" || ch === '"') {
      const close = text.indexOf(ch, i + 1);
      if (close < 0) return null;
      word += text.slice(i + 1, close);
      [quoted, i] = [true, close];
    } else if (ch === '\\') { quoted = true; i += 1; word += text[i] ?? ''; } else word += ch;
  }
  return word ? { word, quoted, end: i } : null;
}

/** A longer one is read as commands. */
const MAX_ARITHMETIC = 1000;
/** `((1 << 2))` holds no heredoc and no command. With a listed name or another sign in it, it is not taken for arithmetic. */
function arithmetic(text, at, isListed) {
  const near = text.slice(at + 2, at + 2 + MAX_ARITHMETIC);
  let close = 0;
  for (let depth = 0; close < near.length && (depth || near[close] !== ')'); close += 1) depth += near[close] === '(' ? 1 : near[close] === ')' ? -1 : 0;
  if (near[close + 1] !== ')') return -1;
  const inside = near.slice(0, close);
  return /^[\w\s+\-*/%<>=!&|?:,()$~^]*$/.test(inside) && !isListed(inside) ? at + close + 4 : -1;
}

/** What is left out of a text still runs the commands in its `$( … )`. */
const kept = (text) => substitutions(text).map((s) => `$(${s})\n`).join('');

/** Where the pattern of a `case` begins at the end of `text`: at the last `in`, or at the sign that ended the branch before. -1: there is none. */
function patternStart(text) {
  const sign = Math.max(text.lastIndexOf('\n'), text.lastIndexOf(';'), text.lastIndexOf('&'));
  const found = /^[^]*\bin(?=\s)/.exec(text.slice(sign + 1));
  if (found) return sign + 1 + found[0].length - 2;
  if (text[sign] === '\n') return /\bin$/.test(text.slice(Math.max(0, sign - 3), sign)) ? sign - 2 : sign;
  const ended = /(?:;;&?|;&)$/.exec(text.slice(Math.max(0, sign - 2), sign + 1));
  return ended ? sign + 1 - ended[0].length : -1;
}

/** `out` ends with a pattern of `case`, and its `)` comes next: what stands in the pattern is no command. Looks back to the last sign that ends a command. */
function dropPattern(out, floor) {
  let from = out.length - 1;
  while (from > floor && !/[\n;&]/.test(out[from])) from -= 1;
  // The three characters before it say whether it is `;;` or `in`. A long piece is parted, not read again at each `)`.
  for (let near = 0; from > floor && near < 3; near += out[from].length) {
    from -= 1;
    if (out[from].length > 3) { out.splice(from, 1, out[from].slice(0, -3), out[from].slice(-3)); from += 1; }
  }
  const text = out.splice(Math.max(floor, from)).join('');
  const at = patternStart(text);
  if (at >= 0) out.push(text.slice(0, at), '\n', kept(text.slice(at))); else out.push(text, '\n');
}

/** Does a command begin at `at`? Looks back over the blanks to the sign or the word before it. */
function startsThere(text, at, fresh) {
  let i = at - 1;
  while (i >= 0 && /\s/.test(text[i])) { if (text[i] === '\n') return true; i -= 1; }
  return i < 0 ? fresh : /[;&|(]/.test(text[i]) || /(?:^|[\s;&|()])(?:do|then|else|if|elif|while|until|time|time -p|coproc|[{!])$/.test(text.slice(Math.max(0, i - 7), i + 1));
}

/** How many `case` of a `$( … )` have no `esac` yet. Counts what was written since the last time. */
function openCases(frame, out) {
  const text = out.slice(frame.seen).join('');
  for (const { index } of text.matchAll(/\bcase\s/g)) if (startsThere(text, index, frame.fresh)) frame.cases += 1;
  frame.cases -= (text.match(/\besac\b/g) ?? []).length;
  [frame.seen, frame.fresh] = [out.length, false];
  return frame.cases > 0;
}

/** What ends a word, so that a `#` behind it begins a comment. No other blank does: not a return, not U+00A0. */
const ENDS_WORD = /[ \t\n;|&()]/;
/** Each has a sign of its own in the text, and these signs come to an end. */
const MAX_TEXTS = 1000;

export function prepare(command, isListed, texts = [], quotes = false) {
  step(command.length);
  let doubt = false;
  const lost = () => ({ text: command, texts: [], doubt, lost: true });
  const out = [];
  const push = (s) => { out.push(s); };
  const cases = /\bcase\b/.test(command);
  // `from`: where the frame begins in `out`. `seen`, `cases` and `fresh` belong to openCases().
  const frame = (kind) => ({ quote: '', kind, from: out.length, seen: out.length, cases: 0, fresh: true });
  const stack = [frame('')];
  const open = (kind, sign, more = {}) => { if (cases && stack.length > 1) openCases(stack.at(-1), out); push(sign); stack.push({ ...frame(kind), ...more }); };
  const shut = (sign) => { push(sign); stack.pop(); stack.at(-1).seen = out.length; };
  // Where a word goes on though the sign before says it ended, as in `a\ #b` and `$(ls)#b`; and where a joined line begins with no word.
  let [goesOn, begins] = [-1, -1];
  const inWord = (i) => i > 0 && i !== begins && (i === goesOn || !ENDS_WORD.test(command[i - 1]));
  let waiting = [];
  for (let i = 0; i < command.length; i += 1) {
    const ch = command[i];
    const top = stack.at(-1);
    if (top.quote === "'") { if (ch === "'") top.quote = ''; push(ch); continue; }
    if (ch === '\\') {
      if (command[i + 1] !== '\n') { push(command.slice(i, i + 2)); goesOn = i + 2; } else if (inWord(i)) goesOn = i + 2; else begins = i + 2;
      i += 1;
      continue;
    }
    if (ch === '`') {
      // The next one closes it, whatever stands open in between, and a command of its own stands there: `$( … )`.
      let end = i + 1;
      while (end < command.length && command[end] !== '`') end += command[end] === '\\' ? 2 : 1;
      const body = command.slice(i + 1, end).replace(top.quote === '"' ? /\\([\\`$"])/g : /\\([\\`$])/g, '$1');
      const inside = end < command.length ? prepare(body, isListed, texts, quotes) : lost();
      doubt ||= inside.doubt;
      if (inside.lost) return lost();
      push(`$(${inside.text})`);
      i = end;
      continue;
    }
    if (ch === '$' && command[i + 1] === '{') {
      open('${', '${', { inText: top.quote === '"' || (top.kind === '${' && top.inText) });
      i += 1;
      continue;
    }
    if (ch === '$' && command[i + 1] === '(') {
      const end = command[i + 2] === '(' ? arithmetic(command, i + 1, isListed) : -1;
      if (end > 0) { push('0'); i = end - 1; goesOn = end; } else { open('$(', '$('); i += 1; }
      continue;
    }
    if (top.quote === '"') { if (ch === '"') top.quote = ''; push(ch); continue; }
    if (top.kind === '${' && top.inText && ch === "'") {
      doubt = true;
      if (!quotes) { push(ch); continue; }
      i = command.indexOf("'", i + 1);
      if (i < 0) return lost();
      continue;
    }
    if (ch === '$' && command[i + 1] === "'") {
      let end = i + 2;
      while (end < command.length && command[end] !== "'") end += command[end] === '\\' ? 2 : 1;
      // An apostrophe in it is written as a code: the readers behind this one end the text at a quote.
      push(command.slice(i, end + 1).replace(/\\([^])/g, (pair, next) => (next === "'" ? '\\x27' : pair))); i = end;
      continue;
    }
    if (ch === "'" || ch === '"') { top.quote = ch; push(ch); continue; }
    // Nothing in `${ … }` is a comment, a heredoc or a group of commands.
    if (top.kind === '${') { if (ch === '}') shut(ch); else push(ch); continue; }
    if (ch === '#' && !inWord(i)) {
      while (i + 1 < command.length && command[i + 1] !== '\n') i += 1;
      continue;
    }
    if (ch === '<' && command[i + 1] === '<' && command[i + 2] === '<') { push('<<< '); i += 2; continue; }
    if (ch === '<' && command[i + 1] === '<') {
      const strip = command[i + 2] === '-';
      const found = delimiter(command, i + (strip ? 3 : 2));
      if (!found) { push('<<'); i += 1; continue; }
      if (texts.length >= MAX_TEXTS) return lost();
      waiting.push({ ...found, strip, at: texts.length });
      texts.push({ body: '', quoted: found.quoted });
      push(` <<< ${String.fromCharCode(TEXT_AT + texts.length - 1)} `);
      i = found.end - 1;
      continue;
    }
    if (ch === '\n' && waiting.length) {
      let from = i + 1;
      for (const doc of waiting) {
        const lines = [];
        for (;;) {
          if (from >= command.length) return lost();
          const end = command.indexOf('\n', from);
          const line = command.slice(from, end < 0 ? command.length : end);
          from = end < 0 ? command.length : end + 1;
          const seen = doc.strip ? line.replace(/^\t+/, '') : line;
          if (seen === doc.word) break;
          lines.push(seen);
        }
        texts[doc.at].body = lines.join('\n');
      }
      waiting = [];
      push('\n');
      i = from - 1;
      continue;
    }
    if (ch === '(') {
      const before = out.slice(-80).map((s) => s.slice(-80)).join('').slice(-80);
      if (command[i + 1] === '(') { const end = arithmetic(command, i, isListed); if (end > 0) { push('true'); i = end - 1; continue; } }
      const defines = /(?:^|[\s;&|{}])[\w-]+[ \t]*$/.exec(before);
      const empty = /^\([ \t]*\)/.exec(command.slice(i, i + 20));
      if (defines && empty) { while (/^[ \t]$/.test(out.at(-1))) out.pop(); while (/^[\w-]$/.test(out.at(-1) ?? '')) out.pop(); i += empty[0].length - 1; continue; }
      if (/[A-Za-z_]\w*\+?=$/.test(before)) { open('array', ''); continue; }
      if (/[<>=]$/.test(before)) { open('$(', '('); continue; }
      // `*(#qN)`, `@(a|b)`: a pattern in brackets goes on with the word it stands in.
      const pattern = inWord(i);
      open('(', '{ ', { pattern });
      if (pattern) goesOn = i + 1;
      continue;
    }
    if (ch === ')') {
      const pattern = stack.length === 1 || (cases && top.kind === '$(' && openCases(top, out));
      if (pattern) { dropPattern(out, top.from); [top.seen, top.fresh] = [out.length, true]; continue; }
      stack.pop();
      if (top.kind === 'array') out.push(kept(out.splice(top.from).join(''))); else push(top.kind === '(' ? '; }' : ')');
      stack.at(-1).seen = out.length;
      if (top.kind !== '(' || top.pattern) goesOn = i + 1;
      continue;
    }
    push(ch);
  }
  if (waiting.length || stack.length > 1 || stack[0].quote) return lost();
  return { text: out.join(''), texts, doubt };
}

const VALUE = `(?:'([^']*)'|"((?:[^"\\\\$\`]|\\\\[^$\`])*)"|([^\\s;&|()<>$\`'"\\\\*?[{~]+))`;
const GIVEN = new RegExp(`(?:^|[\\s;&|({])([A-Za-z_]\\w*)=${VALUE}(?=[\\s;&|)}]|$)`, 'g');
export function literals(command) {
  const out = new Map();
  // With IFS the words of a value are parted by another sign; a file or a text that is run here may give another value.
  if (/\bIFS=|(?:^|[\s;&|({])(?:source|\.|eval)\s/.test(command)) return out;
  step(command.length);
  const stands = new Map();
  for (const [name] of command.matchAll(/(?<![\w$]|\$\{)[A-Za-z_]\w*/g)) stands.set(name, (stands.get(name) ?? 0) + 1);
  for (const [, name, single, double, plain] of command.matchAll(GIVEN)) {
    // Its name without a "$" stands there once: in the assignment. `read X`, `for X in`, a second value or `${X:=…}` make it unknown.
    if (stands.get(name) === 1) out.set(name, single ?? double ?? plain ?? '');
  }
  return out;
}

const base = (word) => word.replace(/^["']|["']$/g, '').split('/').at(-1);
function writtenHere(command) { return new Set([
  ...[...command.matchAll(/>{1,2}\|?\s*("[^"]+"|'[^']+'|[^\s;&|<>()]+)/g)].map((m) => base(m[1])),
  ...[...command.matchAll(/\bdd\b([^;&|\n]*)/g)].flatMap((m) => [...m[1].matchAll(/\bof=(\S+)/g)].map((f) => base(f[1]))),
  ...[...command.matchAll(/\btee\b([^;&|\n<>]*)/g)].flatMap((m) => m[1].split(/\s+/).filter((w) => w && !w.startsWith('-')).map(base)),
].filter((f) => f && f !== 'null')); }
/** The files a command writes, and the names it copies, moves or links them to. */
export function writtenFiles(command) {
  // Their names as typed and as the shell receives them: `> r"u"n.sh` writes run.sh.
  const texts = [command, ...spelledOut(command)];
  const out = new Set(texts.flatMap((text) => [...writtenHere(text)]));
  for (const text of texts) for (const [, given] of text.matchAll(/(?:^|[\s;&|({])(?:cp|mv|ln|install)\s+([^;&|\n<>]+)/g)) {
    const names = given.trim().split(/\s+/).filter((w) => !w.startsWith('-')).map(base);
    if (names.slice(0, -1).some((f) => out.has(f))) out.add(names.at(-1));
  }
  return out;
}

/** The outermost ones: who reads them finds the others inside. */
export function substitutions(body) {
  step(body.length);
  const out = [...body.matchAll(/`([^`]*)`/g)].map((m) => m[1]);
  let end = 0;
  for (let at = body.indexOf('$('); at >= 0; at = body.indexOf('$(', end)) {
    let depth = 1;
    end = at + 2;
    while (end < body.length && depth > 0) { depth += body[end] === '(' ? 1 : body[end] === ')' ? -1 : 0; end += 1; }
    out.push(body.slice(at + 2, depth === 0 ? end - 1 : end));
  }
  return out;
}
