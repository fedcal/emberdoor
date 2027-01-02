/**
 * A command with each word written as the program receives it: the pieces of a word joined, quotes and escapes read as
 * the shell reads them, and the word of a default value in the place of the variable. The rules that look for a program
 * and its words read this text beside the typed one (everyCommand() of lib/run-options.mjs), so that no rule has to
 * know how a word can be quoted. Separators, comments and what cannot be followed stay as typed.
 *
 *   spelledOut(command)                  [text] when it says something else than the command, or [], and the same for
 *                                        each text that the command gives to a shell
 *   spelledOut(command, { defaults })    only when a default value was put in place, heredocs left as typed
 *   spelledOut(command, { own })         the command in full, and a text for a shell only when it holds a default value:
 *                                        for a reader that opens those texts by itself, and knows which run here
 *
 * One pass over the characters, also where heredocs stand in the bodies of others: each character is read by the innermost one
 * only, and the end of a body is looked up. test/reader-work.test.mjs counts it. Node standard library only.
 */
import { step } from './judge-budget.mjs';
import { HEREDOC, skipBodies } from './shell-comments.mjs';
import { decodeAnsiC } from './switchboard-write.mjs';

/** A word that means the same with and without quotes. */
const PLAIN = /^[\w@%+=:,./-]+$/;
/** `${NAME:-`, with the forms of zsh: what follows is a word of the command. */
const DEFAULT = /\$\{(?:\([^()\s]{0,64}\))?[!#^=~+]{0,2}(?:\w{0,256}|[@*?$-])(?:\[[^\][\s]{0,64}\])?(?:::=|:?[-=+])/y;
const AFTER_INNER = /(?:::=|:?[-=+])/y;
/** `2>&1` and `>/dev/null` keep nothing of what a program prints. */
const NOT_KEPT = />&\d|>\s*\/dev\/null\b/y;
const at = (re, text, i) => { re.lastIndex = i; return re.exec(text)?.[0].length ?? 0; };
const heredocAt = (cmd, i) => { HEREDOC.lastIndex = i; const [, strip, delim] = HEREDOC.exec(cmd); return { strip: strip === '-', delim: delim.replace(/['"\\]/g, ''), quoted: /['"\\]/.test(delim) }; };
/** `C:\tmp\a.txt` is meant as a path of Windows, whatever the shell makes of it: without its backslashes it would name another file. */
const DRIVE_PATH = /^(?:[\w.-]{1,64}=|-[A-Za-z])?[A-Za-z]:\\/;
/** Programs that take a text and run it as a command. */
const TAKES_COMMAND = /^(?:.*\/)?(?:(?:ba|da|k|z)?sh|ssh|su|eval)$/;
/** An apostrophe goes between double quotes: a reader that keeps backslashes (tokenize) gets the same word as one that does not. */
const quoted = (value) => `'${value.replaceAll("'", `'"'"'`)}'`;

/** What the shell takes out of a body whose end word has no quote. */
const ESCAPED = /\\([$`\\\n])/g;

/**
 * Where the heredocs in the bodies of one text end. A body inside a body is a part of the same text, so each line is looked at
 * once, and not again at every depth.
 */
class Lines {
  constructor(text) { Object.assign(this, { text, places: new Map() }); }

  /** The first line between `from` and `to` that says only `delim`: where the one behind it begins, or `to`. */
  endOf({ delim, strip }, from, to) {
    if (!this.places.has(strip)) this.places.set(strip, this.placesOf(strip));
    const starts = this.places.get(strip).get(delim) ?? [];
    let [low, high] = [0, starts.length];
    while (low < high) { const middle = (low + high) >> 1; if (starts[middle] < from) low = middle + 1; else high = middle; }
    if (low === starts.length || starts[low] >= to) return to;
    const end = this.text.indexOf('\n', starts[low]);
    return end === -1 ? to : Math.min(end + 1, to);
  }

  /** Each line by what it says, and where it begins; `strip`: without the tabs before it. */
  placesOf(strip) {
    const { text } = this;
    const all = new Map();
    for (let from = 0; from < text.length;) {
      const nl = text.indexOf('\n', from);
      const end = nl === -1 ? text.length : nl;
      const line = strip ? text.slice(from, end).replace(/^\t+/, '') : text.slice(from, end);
      if (all.has(line)) all.get(line).push(from); else all.set(line, [from]);
      from = end + 1;
    }
    return all;
  }
}

/** What is no sign in a word, and none inside "…". */
const IN_WORD = /[^\\'"$}#<>|&;()`\s]+/y;
const IN_DOUBLE = /[^\\"$}`]+/y;

class Speller {
  /**
   * `inside`: the one whose heredoc this body is. Both write into one text. `lines` and `base`: the text that the body is a part
   * of, and where. `plain`: it holds no backslash that the shell would take out of it.
   */
  constructor(cmd, { bodies, lines = new Lines(cmd), base = 0, plain = false, inside = null }) { Object.assign(this, { cmd, bodies, lines, base, plain, inside, i: 0, out: inside?.out ?? [], pipelines: [], from: 0, keeps: false, word: null, braces: [], heredocs: [], waiting: [], defaults: false, open: false, starts: false, texts: [], scripts: inside?.scripts ?? [] }); }

  begin() { this.word ??= { from: this.i, value: [], live: false, quoted: false }; return this.word; }
  add(piece, next) { this.begin().value.push(piece); this.i = next; }
  /** The character here, and those behind it that are no sign, in one piece. */
  addRun(plain) { plain.lastIndex = this.i + 1; this.add(this.cmd.slice(this.i, plain.test(this.cmd) ? plain.lastIndex : this.i + 1), plain.lastIndex || this.i + 1); }

  endWord() {
    const { word } = this;
    if (!word) return;
    this.word = null;
    const typed = this.cmd.slice(word.from, this.i);
    const value = word.value.join('');
    this.starts ||= TAKES_COMMAND.test(value);
    if (!word.live && /\s/.test(value) && /['"\\]|\$\{/.test(value)) this.texts.push(value);
    const whole = typed.length === value.length + 2 && /^['"]/.test(typed) && typed.slice(1, -1) === value;
    if (word.live || typed === value || DRIVE_PATH.test(typed)) this.out.push(typed);
    else if (PLAIN.test(value)) this.out.push(value);
    else if (whole) this.out.push(typed);
    else if (value || word.quoted) this.out.push(quoted(value));
  }
  copy(length) { this.endWord(); this.out.push(this.cmd.slice(this.i, this.i + length)); this.i += length; }
  endPipeline() {
    this.endWord();
    if (!this.inside) { this.pipelines.push({ typed: this.cmd.slice(this.from, this.i), text: this.out.join(''), keeps: this.keeps }); this.out = []; }
    // A text on either side of the shell: `sh -c '…'`, `echo '…' | sh`.
    if (this.starts) this.scripts.push(...this.texts);
    this.texts = []; this.from = this.i; this.keeps = false; this.starts = false;
  }

  /** `${`: a default value goes on as part of the word; anything else is kept as it stands, up to its end. */
  brace() {
    this.begin();
    const { cmd } = this;
    const length = at(DEFAULT, cmd, this.i);
    if (length) { this.braces.push('default'); this.defaults = true; this.i += length; return; }
    if (cmd.startsWith('${${', this.i)) { this.braces.push(this.word.value.length); this.i += 2; return; }
    const end = cmd.indexOf('}', this.i);
    const stop = end === -1 ? cmd.length : end + 1;
    this.add(cmd.slice(this.i, stop), stop);
    // zsh: `${${NAME}:-word}`.
    const mark = this.braces.at(-1);
    const op = typeof mark === 'number' ? at(AFTER_INNER, cmd, this.i) : 0;
    if (op) { this.word.value.length = Math.min(mark, this.word.value.length); this.braces[this.braces.length - 1] = 'default'; this.defaults = true; this.i += op; }
  }

  closeBrace() {
    const { value } = this.begin();
    const mark = this.braces.pop();
    if (typeof mark === 'number') { value[Math.min(mark, value.length)] = `\${${value[mark] ?? ''}`; value.push('}'); }
    this.i += 1;
  }

  /** From a `"` to the one that closes it. False when there is none. */
  double() {
    const { cmd } = this;
    const word = this.begin();
    word.quoted = true;
    const outer = this.braces.length;
    this.i += 1;
    while (this.i < cmd.length) {
      const ch = cmd[this.i];
      if (ch === '\\') { const next = cmd[this.i + 1] ?? ''; this.add(next === '\n' ? '' : '$`"\\'.includes(next) ? next : ch + next, this.i + 2); }
      else if (ch === '"') { this.i += 1; if (this.braces.length === outer) return true; }
      else if (ch === '$' && cmd[this.i + 1] === '{') this.brace();
      else if (ch === '}' && this.braces.length > outer) this.closeBrace();
      else if (ch === '`' || (ch === '$' && cmd[this.i + 1] === '(')) { word.live = true; this.add('', this.endOfOutput()); }
      else this.addRun(IN_DOUBLE);
    }
    return false;
  }
  /** Past a `$( … )` or a pair of backticks inside "…": it is read as a command of its own by others. */
  endOfOutput() {
    const { cmd, i } = this;
    if (cmd[i] === '`') { const end = cmd.indexOf('`', i + 1); return end === -1 ? cmd.length : end + 1; }
    const open = ['(']; // what is open: a `(`, or a `"` inside which only `$(` opens one
    let heredocs = [];
    for (let j = i + 2; j < cmd.length; j += 1) {
      const ch = cmd[j];
      const text = open.at(-1) === '"';
      if (ch === '\\') j += 1;
      else if (ch === '"') { if (text) open.pop(); else open.push('"'); }
      else if (ch === '(' && (!text || cmd[j - 1] === '$')) open.push('(');
      else if (text) continue;
      else if (ch === ')') { open.pop(); if (!open.length) return j + 1; }
      else if (ch === "'") j = this.endOfQuote(j);
      else if (ch === '#' && /[\s;&|(]/.test(cmd[j - 1])) { const end = cmd.indexOf('\n', j); j = (end === -1 ? cmd.length : end) - 1; }
      else if (ch === '<' && cmd[j + 1] === '<') {
        if (cmd[j + 2] === '<') { j += 2; continue; }
        const length = at(HEREDOC, cmd, j);
        if (length) { heredocs.push(heredocAt(cmd, j)); j += length - 1; }
      } else if (ch === '\n' && heredocs.length) { j = skipBodies(cmd, j + 1, heredocs) - 1; heredocs = []; }
    }
    return cmd.length;
  }
  /** The place of the `'` that closes the one at `from`, or the end; in `$'…'` a backslash keeps the next character. */
  endOfQuote(from) {
    const { cmd } = this;
    if (cmd[from - 1] !== '$') { const end = cmd.indexOf("'", from + 1); return end === -1 ? cmd.length : end; }
    let end = from + 1;
    while (end < cmd.length && cmd[end] !== "'") end += cmd[end] === '\\' ? 2 : 1;
    return end;
  }

  /** The next body that is to be read as a command of its own, before this one goes on. Null when none is left: the line is over. */
  nextBody() {
    while (this.waiting.length) {
      const heredoc = this.waiting.pop();
      const [from, to] = [this.base + this.i, this.base + this.cmd.length];
      const end = this.inside ? this.lines.endOf(heredoc, from, to) - this.base : skipBodies(this.cmd, this.i, [heredoc]);
      const typed = this.cmd.slice(this.i, end);
      this.i = end;
      if (!this.bodies) { this.out.push(typed); continue; }
      // Without quotes on its end word the shell takes these backslashes out before the program gets the body.
      const looked = !heredoc.quoted && !this.plain;
      const body = looked ? typed.replace(ESCAPED, (_, c) => (c === '\n' ? '' : c)) : typed;
      step(body.length);
      if (body.length !== typed.length) return new Speller(body, { bodies: true, inside: this });
      return new Speller(body, { bodies: true, inside: this, lines: this.lines, base: from, plain: this.plain || looked });
    }
    this.endPipeline();
    return null;
  }

  /** Reads on, to a body that is to be read first (nextBody) or to the end: null. */
  run() {
    const { cmd } = this;
    while (this.i < cmd.length) {
      const ch = cmd[this.i];
      const next = cmd[this.i + 1];
      if (ch === '\\') this.add(next === '\n' ? '' : next ?? '', this.i + 2);
      else if (ch === "'" || (ch === '$' && next === "'")) {
        const escapes = ch === '$';
        const from = this.i + (escapes ? 2 : 1);
        const end = this.endOfQuote(from - 1);
        if (end >= cmd.length) { this.begin(); this.open = true; break; }
        this.begin().quoted = true;
        this.add(escapes ? decodeAnsiC(cmd.slice(from, end)) : cmd.slice(from, end), end + 1);
      } else if (ch === '"' || (ch === '$' && next === '"')) {
        this.begin();
        if (ch === '$') this.i += 1;
        if (!this.double()) { this.open = true; break; }
      } else if (ch === '$' && next === '{') this.brace();
      else if (ch === '}' && this.braces.length) this.closeBrace();
      else if (ch === '#' && !this.word) { const end = cmd.indexOf('\n', this.i); this.copy((end === -1 ? cmd.length : end) - this.i); }
      else if (ch === '<' && next === '<') {
        const length = cmd[this.i + 2] === '<' ? 0 : at(HEREDOC, cmd, this.i);
        if (length) this.heredocs.push(heredocAt(cmd, this.i));
        this.copy(length || (cmd[this.i + 2] === '<' ? 3 : 2));
      } else if (ch === '\n') {
        this.copy(1);
        [this.waiting, this.heredocs] = [this.heredocs.reverse(), []];
        const body = this.nextBody();
        if (body) return body;
      }
      else if (ch === '|' && next === '&') this.copy(2); // `|&` is a pipe: its `&` ends no command
      else if (ch === '|' && next === '|') { this.copy(2); this.endPipeline(); }
      else if (ch === '&' && next !== '>' && !'<>'.includes(cmd[this.i - 1] ?? ' ')) { this.copy(next === '&' ? 2 : 1); this.endPipeline(); }
      else if (ch === ';') { this.copy(1); this.endPipeline(); }
      else if (ch === '>') { this.keeps ||= !at(NOT_KEPT, cmd, this.i); this.copy(1); }
      else if (/[\s|&()<`]/.test(ch)) this.copy(1);
      else this.addRun(IN_WORD);
    }
    if (this.i < cmd.length || this.open) { // a quote that is never closed: from this word on the text stays as typed
      if (this.word) { this.out.push(cmd.slice(this.word.from)); this.word = null; }
      this.i = cmd.length;
    }
    this.endPipeline();
    return null;
  }
}

function read(cmd, options) {
  step(cmd.length);
  const whole = new Speller(cmd, options);
  // A loop, and no call in a call: the stack has an end, and a text may open a heredoc in every line.
  for (let [reader, body] = [whole, whole.run()]; body || reader.inside;) {
    if (body) { reader = body; body = reader.run(); continue; }
    reader.inside.defaults ||= reader.defaults;
    reader = reader.inside;
    body = reader.nextBody() ?? reader.run();
  }
  const { pipelines, defaults, scripts } = whole;
  return { pipelines, defaults, scripts, text: pipelines.map((p) => p.text).join('') };
}

/**
 * `harmless(text)`: does a pipeline only print or search? What it prints is then no command, and it stays as typed,
 * unless it is kept in a file that another part of the command can run.
 */
export function spelledOut(command, { defaults = false, own = false, harmless = () => false } = {}) {
  const cmd = String(command);
  if (!/['"\\]|\$\{/.test(cmd)) return [];
  const all = read(cmd, { bodies: !defaults });
  const scripts = all.scripts.flatMap((text) => spelledOut(text, { defaults: defaults || own, harmless }));
  if (defaults && !all.defaults) return scripts;
  const parts = all.pipelines.map((p) => ({ ...p, prints: p.text !== p.typed && harmless(p.text) }));
  const quiet = parts.some((p) => p.prints && p.keeps) && parts.every((p) => p.prints || (p.text === p.typed && harmless(p.text)));
  const text = parts.map((p) => (p.prints && (quiet || !p.keeps) ? p.typed : p.text)).join('');
  return text === cmd ? scripts : [text, ...scripts];
}
