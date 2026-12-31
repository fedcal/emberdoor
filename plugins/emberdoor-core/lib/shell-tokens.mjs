/**
 * The text side of reading a shell command: the tokenizer, the splitting of one command into redirection targets and
 * words, brace and glob matching, and the bodies of the substitutions inside double quotes. Pure functions over
 * strings: nothing here reads the disk or decides anything. lib/switchboard-write.mjs, which gives most of them on to
 * its callers, lib/layer-command.mjs and lib/shell-writes.mjs judge what they return. Node standard library only.
 */
import path from 'node:path';
import { foldName, plainLetters } from './fold-name.mjs';
import { step } from './judge-budget.mjs';

const PREFIX = new Set(['sudo', 'command', 'builtin', 'exec', 'nohup', 'time', 'env', 'doas',
  'coproc', '{', '}', '!', 'then', 'do', 'else', 'elif', 'if', 'while', 'until']);
const MAX_BRACE_GROUPS = 8;
const MAX_BRACE_EXPANSIONS = 256;
// Expanding 256 copies of a 99,000-character word is 25 MB of work for nothing: past this, judge
// the word as a match.
const MAX_EXPANDED_CHARS = 1_000_000;
export const QUOTED_GT = '￿';
// Stands for a substitution the parser cannot evaluate; matches any run of characters,
// a leading dot included.
export const SUBST = '￾';

/* ------------------------------------------------------------------ tokenizer */

// What a backslash escapes inside a double-quoted bash string.
const DQ_ESCAPABLE = new Set('"\\$`\n');

/**
 * The tokenizer options to judge a command under: one reading when no backslash escape can
 * change where a double-quoted string ends, otherwise both (see `tokenize`).
 */
export const quoteReadings = (cmd) => (/\\["\\$`\n]/.test(String(cmd)) ? [{ dqEscapes: false }, { dqEscapes: true }] : [{ dqEscapes: false }]);

/** The letters that follow a `$( … )` at once, with SUBST for what is not a plain letter among them. */
const GLUED = (cmd, at) => /^[^\s;|&()<>$`'"\\]*[$`'"\\]?/.exec(cmd.slice(at, at + 256))[0].replace(/[$`'"\\]$/, SUBST);

/** Decode the body of an ANSI-C `$'…'` string. */
function decodeAnsiC(body, names) {
  // Above ASCII a byte is a part of a character that is not put together here: unknown, where names are compared.
  const byte = (n) => (names && n >= 0x80 ? SUBST : String.fromCharCode(n));
  let out = '';
  for (let i = 0; i < body.length; i += 1) {
    const ch = body[i];
    if (ch !== '\\' || i === body.length - 1) { out += ch; continue; }
    const n = body[i + 1];
    const simple = { a: '\x07', b: '\b', e: '\x1b', E: '\x1b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v', '\\': '\\', "'": "'", '"': '"', '?': '?' };
    if (n in simple) { out += simple[n]; i += 1; continue; }
    let m;
    if ((m = /^x([0-9a-fA-F]{1,2})/.exec(body.slice(i + 1, i + 4)))) { out += byte(parseInt(m[1], 16)); i += m[0].length; continue; }
    if ((m = /^u([0-9a-fA-F]{1,4})/.exec(body.slice(i + 1, i + 6)))) { out += String.fromCodePoint(parseInt(m[1], 16)); i += m[0].length; continue; }
    if ((m = /^U([0-9a-fA-F]{1,8})/.exec(body.slice(i + 1, i + 10)))) {
      const cp = parseInt(m[1], 16);
      out += cp <= 0x10ffff ? String.fromCodePoint(cp) : SUBST; i += m[0].length; continue;
    }
    if ((m = /^[0-7]{1,3}/.exec(body.slice(i + 1, i + 4)))) { out += byte(parseInt(m[0], 8) & 0xff); i += m[0].length; continue; }
    if (n === 'c' && i + 2 < body.length) { out += String.fromCharCode(body.charCodeAt(i + 2) & 0x1f); i += 2; continue; }
    out += SUBST; i += 1; // an escape we do not know: it could be anything
  }
  return names ? plainLetters(out) : out;
}

/**
 * Split a command into segments of words in ONE linear pass, quotes removed. A separator (`&&`,
 * `||`, `;`, `|`, a newline, a lone `&`, `(`, `)`, a backtick) splits only outside quotes, so
 * `python3 -c "import os; open(…)"` stays one segment, and `$(…)` / backtick contents are
 * judged as commands of their own. `>|` is a redirection, not a pipe. A `>` inside quotes is
 * text (a sentinel keeps it out of the redirection parser). `$'…'` is decoded, `$''` and `$""`
 * are nothing. A `$(` or backtick inside double quotes is recorded: its command is not parsed.
 * `meta` runs parallel to `segments` (ROADMAP M82): the separator that ended each one (`|` for
 * a pipe), the `(` and `)` met since the segment before it, whether it opens with a quoted
 * string, and `rest`, what stands glued behind a `$( … )` that ends it: `.log` in `> $(date).log`.
 * writesSwitchboard() does not read it.
 *
 * `dqEscapes` reads a backslash inside double quotes as bash does: `\"`, `\\`, `\$`, `` \` `` and
 * a backslash-newline are escapes, so `"\""` is one string holding a quote. Without it the
 * string closed at the escaped quote and the next real quote opened another, which swallowed
 * every redirection after it: `echo "\"" > .emberdoor/config.json` was read as an echo with no
 * target. PowerShell has no such escape (`"\"` is a complete string there), and this function
 * is not told the dialect, so callers judge BOTH readings and act on either (`quoteReadings`).
 *
 * `names`: a letter written as a code in `$'…'` comes out as the plain letter it opens a file by, for a caller that
 * compares names only (lib/layer-command.mjs).
 */
export function tokenize(cmd, { dqEscapes = false, names = false } = {}) {
  step(cmd.length);
  const out = [];
  let ws = [];
  let cur = '';
  let [quote, started, dqSubst, literal, pre] = [null, false, false, false, ''];
  const [meta, opened] = [[], []]; // `opened`: for each `(`, the segment before it when that is a `$(`
  const endWord = () => { if (started || cur) ws.push(cur); cur = ''; started = false; };
  const endSegment = (sep = '') => {
    endWord();
    if (ws.length) { out.push(ws); meta.push({ end: sep, pre, literal, rest: '' }); pre = ''; }
    if (sep === '(' || sep === ')') pre += sep;
    ws = [];
    literal = false;
  };
  const openLiteral = () => { if (!ws.length && (cur === '' || cur === '@')) literal = true; };
  for (let i = 0; i < cmd.length; i += 1) {
    const ch = cmd[i];
    if (quote) {
      if (dqEscapes && quote === '"' && ch === '\\' && DQ_ESCAPABLE.has(cmd[i + 1])) {
        if (cmd[i + 1] !== '\n') cur += cmd[i + 1];
        i += 1;
      } else if (ch === quote) quote = null;
      else {
        if (quote === '"' && (ch === '`' || (ch === '$' && cmd[i + 1] === '('))) dqSubst = true;
        cur += ch === '>' ? QUOTED_GT : ch;
      }
    } else if (ch === '$' && cmd[i + 1] === "'") {
      // ANSI-C quoting: `\'` does not close it; an unterminated one runs to the end.
      let j = i + 2;
      while (j < cmd.length && cmd[j] !== "'") j += cmd[j] === '\\' ? 2 : 1;
      openLiteral();
      cur += decodeAnsiC(cmd.slice(i + 2, Math.min(j, cmd.length)), names).replace(/>/g, QUOTED_GT);
      started = true;
      i = j;
    } else if (ch === '$' && cmd[i + 1] === '"') {
      openLiteral(); quote = '"'; started = true; i += 1;
    } else if (ch === '"' || ch === "'") {
      openLiteral(); quote = ch; started = true;
    } else if (ch === '\\' && i + 1 < cmd.length) {
      cur += ch + cmd[i + 1]; started = true; i += 1; // kept: spellings() reads it both ways
    } else if (ch === ';' || ch === '\n' || ch === '(' || ch === ')' || ch === '`') {
      const output = ch === '(' && cur.endsWith('$');
      if (output) cur += SUBST; // `> $(…)/x` keeps a target word
      endSegment(ch);
      if (ch === '(') opened.push(output ? meta.length - 1 : -1);
      if (ch === ')') { const at = opened.pop() ?? -1; if (at !== -1) meta[at].rest = GLUED(cmd, i + 1); }
    } else if (ch === '|') {
      if (cmd[i - 1] === '>' || (cmd[i - 1] === '&' && cmd[i - 2] === '>')) cur += ch; // `>|`, `>&|`
      else if (cmd[i + 1] === '|') { endSegment('||'); i += 1; } else endSegment('|');
    } else if (ch === '&') {
      if (cmd[i + 1] === '&') { endSegment('&&'); i += 1; }
      else if (cmd[i - 1] === '>' || cmd[i - 1] === '<' || cmd[i + 1] === '>') cur += ch;
      else endSegment('&');
    } else if (/\s/.test(ch)) {
      endWord();
    } else {
      cur += ch; started = true;
    }
  }
  endSegment();
  return { segments: out, dqSubst, meta };
}

/* ------------------------------------------------------------------ matching */

function firstBraceGroup(s) {
  let open = -1;
  for (let i = 0; i < s.length; i += 1) {
    if (s[i] === '{') open = i;
    else if (s[i] === '}' && open !== -1) {
      if (s.slice(open + 1, i).includes(',')) return [open, i];
      open = -1;
    }
  }
  return null;
}

/** Expand brace groups, or null when there are too many to judge (counts as a match). */
export function expandBraces(component) {
  if ((component.match(/\{/g) || []).length > MAX_BRACE_GROUPS) return null;
  // `{a..f}` is one letter, any of them; `{1..9}` is a number, and no name of ours holds one.
  let list = [component.replace(/\{-?\d+\.\.-?\d+(?:\.\.-?\d+)?\}/g, '0').replace(/\{[A-Za-z]\.\.[A-Za-z](?:\.\.-?\d+)?\}/g, '?')];
  for (let round = 0; round <= MAX_BRACE_GROUPS; round += 1) {
    const next = [];
    let changed = false;
    for (const s of list) {
      step(s.length);
      // The first `{…}` with a comma and no nested brace, found by index (linear: a regex with
      // two `[^{}]*` around the comma backtracks quadratically on an unclosed `{a,a,a,…`).
      const group = firstBraceGroup(s);
      if (!group) { next.push(s); continue; }
      changed = true;
      const [open, close] = group;
      const parts = s.slice(open + 1, close).split(',');
      step(parts.length * s.length);
      for (const alt of parts) next.push(`${s.slice(0, open)}${alt}${s.slice(close + 1)}`);
      if (next.length > MAX_BRACE_EXPANSIONS || next.length * s.length > MAX_EXPANDED_CHARS) return null;
    }
    list = next;
    if (!changed) return list;
  }
  return null;
}

/** Names on a disk are not longer than this: a pattern is read as far as such a name needs. */
const LONGEST_NAME = 255;
const PATTERN_STEPS = 8;
let lastPattern = { word: null };

/**
 * The parts of a pattern: `star`, `any` one character, `lit` for that character. `fixed`: how many characters they
 * take at least, `before`: the same without the last part. Read no further than a name of `longest` needs. The last
 * pattern is kept, since one is asked about every name of a folder.
 */
function patternParts(word, longest) {
  if (lastPattern.word === word && lastPattern.longest >= longest) return lastPattern;
  step(word.length);
  const pattern = foldName(word);
  const tokens = [];
  let [fixed, before] = [0, 0];
  for (let i = 0; i < pattern.length; i += 1) {
    before = fixed;
    // Each token but a star consumes one character of the name: once there are more, it cannot match.
    if (fixed > longest) break;
    const ch = pattern[i];
    if (ch === '[') {
      const close = pattern.indexOf(']', i + 2);
      if (close !== -1) { tokens.push({ any: 1 }); fixed += 1; i = close; continue; }
    }
    if (ch === '*' || ch === SUBST) {
      const t = { star: true, dot: ch === SUBST };
      const last = tokens[tokens.length - 1];
      if (last && last.star) { last.dot = last.dot || t.dot; continue; }
      tokens.push(t);
    } else if (ch === '?') { tokens.push({ any: 1 }); fixed += 1; }
    else if (ch === '\\' && i + 1 < pattern.length) { tokens.push({ lit: pattern[i + 1] }); fixed += 1; i += 1; }
    else { tokens.push({ lit: ch }); fixed += 1; }
  }
  lastPattern = { word, longest, tokens, fixed, before };
  return lastPattern;
}

/** Do the parts match the whole name? After a mismatch the last star takes one character more. */
function partsMatch(tokens, name) {
  let [t, at, star, from] = [0, 0, -1, 0];
  let looks = 0;
  while (at < name.length) {
    looks += 1;
    if (looks === LONGEST_NAME) { step(looks); looks = 0; }
    const token = tokens[t];
    if (token?.star) { star = t; from = at; t += 1; }
    else if (token && (token.any || token.lit === name[at])) { t += 1; at += 1; }
    else if (star !== -1) { t = star + 1; from += 1; at = from; }
    else break;
  }
  step(looks);
  while (at === name.length && tokens[t]?.star) t += 1;
  return at === name.length && t === tokens.length;
}

/**
 * Could the shell word `pattern` (one path component) be `name`? `*`, `?`, `[…]` are globs (a
 * leading dot must be literal, as in bash); SUBST matches anything; letters fold case (macOS and
 * Windows file systems do). Linear in the pattern, `name` is short.
 */
export function globCouldBe(word, name) {
  step(PATTERN_STEPS);
  const { tokens, fixed, before } = patternParts(word, Math.max(name.length, LONGEST_NAME));
  if (before > name.length) return false;
  const n = foldName(name);
  if (fixed > n.length) return false;
  if (n.startsWith('.') && tokens.length && !tokens[0].lit && !tokens[0].dot) return false;
  return partsMatch(tokens, n);
}

/** Substitutions (`$X`, `${X}`, `$(`, backticks) become SUBST, so a path made of them is judged. */
export function withSubst(t) {
  return t.replace(/\$\{[^{}$]*\}?|\$[A-Za-z_]\w*|\$[0-9@*#?$!-]|\$(?=￾)|`[^`]*`?/g, SUBST);
}

export const toPosix = (p) => { const s = String(p); return s.includes('\\') ? s.replaceAll('\\', '/') : s; };
export const isAbsolute = (t) => path.posix.isAbsolute(t) || /^[A-Za-z]:\//.test(t);

export const commandName = (w) => (/^[a-z0-9_-]+$/.test(w) ? String(w) : path.posix.basename(toPosix(w)).toLowerCase().replace(/\.exe$/, ''));
export const isOption = (w) => /^-{1,2}[A-Za-z]/.test(w) || /^\/[A-Za-z]$/.test(w);

/**
 * A segment's words split into redirection targets (`found`), what it reads from (`inputs`: a file after `<`, the text
 * of a here-string) and the command proper: `words` as typed, then `name`, `args` and `operands` past the assignments
 * and the bare prefixes. `pwsh`: is it PowerShell that reads them?
 */
export function parse(ws, { pwsh = false } = {}) {
  step(ws.length);
  const found = [];
  const inputs = [];
  const rest = [];
  for (let i = 0; i < ws.length; i += 1) {
    const w = ws[i];
    const both = /^(?:\d*|\{\w+\})<>(.*)$/s.exec(w);
    if (both) { const t = both[1] || ws[(i += 1)]; if (t) found.push(t); continue; }
    if (w.startsWith('<')) { const t = w.replace(/^<+-?/, '') || ws[(i += 1)]; if (t) inputs.push(t); continue; }
    const m = /^(?:\d*|&)>{1,2}[|!]?(.*)$/.exec(w);
    if (m && w.includes('>')) {
      let t = m[1];
      if (t === '' || t === '&') { t = (t === '&' ? '&' : '') + (ws[i + 1] ?? ''); i += 1; }
      if (/^&[|!]/.test(t)) t = t.slice(2) || ws[(i += 1)] || '';
      if (t.startsWith('&')) { t = t.slice(1); if (t === '' || /^\d+-?$|^-$/.test(t)) continue; }
      found.push(t);
      continue;
    }
    // A redirection glued to the end of a word: `echo x>file`, `x>|file`.
    const glued = /^([^>]*[^>\d&])(>{1,2})[|!]?(.+)$/.exec(w);
    if (glued && !/^&(\d+-?|-)?$/.test(glued[3])) {
      rest.push(glued[1]); found.push(glued[3].replace(/^&/, '')); continue;
    }
    rest.push(w);
  }
  let k = 0;
  while (k < rest.length && (/^[A-Za-z_][\w]*=/.test(rest[k]) || PREFIX.has(commandName(rest[k])))) {
    // `coproc NAME { … }`: the word after it is a name when a block follows.
    k += rest[k] === 'coproc' && rest[k + 2] === '{' ? 2 : 1;
  }
  const name = commandName(rest[k] || '');
  const args = rest.slice(k + 1);
  const operands = args.filter((a) => !isOption(a) && a !== '--');
  return { name, args, operands, found, inputs, words: rest, pwsh };
}

/** Values of `opts` in args: `-o x`, `-ox`, `--output x`, `--output=x`. */
export function optionValues(args, opts) {
  const out = [];
  step(args.length * opts.length);
  for (let i = 0; i < args.length; i += 1) {
    const a = args[i];
    for (const o of opts) {
      if (a === o && args[i + 1] !== undefined) out.push(args[i + 1]);
      else if (o.startsWith('--') && a.startsWith(`${o}=`)) out.push(a.slice(o.length + 1));
      else if (/^-[A-Za-z]$/.test(o) && a.startsWith(o) && a.length > 2 && !a.startsWith('--')) out.push(a.slice(2));
    }
  }
  return out;
}

/** The programs in which `-t` names a folder. In rsync it keeps the times, in scp it waits for files. */
const TAKES_FOLDER = /^g?(?:cp|mv|ln|install)$/;
/** Their other letters that stand alone. Not `-S`, `-m`, `-o`, `-g`: a `t` after one of those is its value. Not the `e` of PowerShell's `-Destination`. */
const JOINED_T = /^-[abcCdDfFiHlLnPprRsTuvxZ]*t(.*)$/s;
/** The parameters of Copy-Item and Move-Item, and those every cmdlet has. `-t` alone is left out: see targetFolders(). */
const PARAMETERS = ['path', 'literalpath', 'pspath', 'lp', 'destination', 'container', 'force', 'filter', 'include', 'exclude', 'recurse', 'passthru', 'credential', 'whatif', 'wi',
  'confirm', 'cf', 'fromsession', 'tosession', 'verbose', 'vb', 'debug', 'db', 'erroraction', 'ea', 'errorvariable', 'ev', 'warningaction', 'wa', 'warningvariable', 'wv',
  'informationaction', 'infa', 'informationvariable', 'iv', 'outvariable', 'ov', 'outbuffer', 'ob', 'pipelinevariable', 'pv', 'progressaction', 'proga', 'usetransaction', 'usetx'];
const isParameter = (word) => { const m = /^-([a-z]+)(?::.*)?$/is.exec(word); return m !== null && !/^t$/i.test(m[1]) && PARAMETERS.some((p) => p.startsWith(m[1].toLowerCase())); };
/**
 * The folders that a copy, a move or a link names with `-t`: alone, joined to the folder (`-tDIR`), after other letters
 * (`-ft DIR`) or in full, also cut short (`--target=DIR`), as the GNU programs read it. `null` is a word that is not told.
 *
 * In PowerShell a word with one dash can be the name of a parameter, whole or cut short (`-Path`, `-Lit`, `-Filter`), and
 * then none of its letters is an option. Any other is read as the GNU programs do: on Linux `cp` is that program there too.
 */
export function targetFolders({ name, args, pwsh = false }) {
  if (!TAKES_FOLDER.test(name)) return [];
  step(args.length);
  const out = [];
  for (let i = 0; i < args.length && args[i] !== '--'; i += 1) {
    const long = /^(--t[a-z-]*)(?:=(.*))?$/s.exec(args[i] ?? '');
    const found = long ? '--target-directory'.startsWith(long[1]) && [long[2]] : !(pwsh && isParameter(args[i] ?? '')) && JOINED_T.exec(args[i] ?? '')?.slice(1);
    if (!found) continue;
    if (found[0]) out.push(found[0]);
    else if (i + 1 < args.length) { i += 1; out.push(args[i]); }
  }
  return out;
}

const PWSH_COPIES = /^(?:copy-item|cpi|copy|cp|move-item|mi|move|mv)$/;
/**
 * Where a copy or a move of PowerShell writes: its `-Destination`, which can be cut short, stand anywhere and hold the
 * value after a colon, or else each operand after the first, because the value of `-Filter` looks like one. Nothing for another command or shell.
 */
export function pwshCopyTargets({ name, args, operands, pwsh = true }) {
  if (!pwsh || !PWSH_COPIES.test(name)) return [];
  const at = args.findIndex((a) => /^-des/i.test(a));
  if (at === -1) return operands.slice(1);
  const colon = args[at].indexOf(':');
  return [colon !== -1 && colon + 1 < args[at].length ? args[at].slice(colon + 1) : args[at + 1] ?? SUBST];
}

// The value of these options is a pattern the command leaves alone, not a file it works on.
const LEFT_ALONE = new Set(['--exclude', '--exclude-dir', '--ignore', '--ignore-pattern', '--ignore-path', '--ignore-dir', '--ignore-glob', '--skip', '--skip-dirs']);
/** The arguments without the options that name what to leave alone, and their values. */
export function withoutExclusions(args) {
  const end = args.indexOf('--');
  const inOptions = (i) => i >= 0 && (end === -1 || i < end);
  return args.filter((a, i) => !(inOptions(i) && (LEFT_ALONE.has(a) || LEFT_ALONE.has(a.split('=')[0]))) && !(inOptions(i - 1) && LEFT_ALONE.has(args[i - 1])) && !GIT_EXCLUDE.test(a));
}

/** A git pathspec that takes paths out (`:!dir`, `:^dir`, `:(exclude)dir`): it names what is left alone. */
export const GIT_EXCLUDE = /^:(?:[/]*[!^]|\([^)]*\bexclude\b[^)]*\))/;

/**
 * The archive a tar command names: `-f FILE`, `-fFILE`, `--file=FILE`, and the old style without a
 * dash, where the values follow the letters in their order (`tar cfz FILE`, `tar cbf 20 FILE`).
 */
export function tarFile(args) {
  const bundle = /^[A-Za-z]+$/.test(args[0] ?? '') ? args[0] : '';
  if (bundle.includes('f')) return args[1 + [...bundle.slice(0, bundle.indexOf('f'))].filter((c) => /[bCFgHIKLNTVX]/.test(c)).length];
  for (let i = 0; i < args.length; i += 1) {
    const short = /^-[A-Za-eg-z]*f(.*)$/.exec(args[i]);
    if (short) return short[1] || args[i + 1];
    if (/^--fil?e?$/.test(args[i])) return args[i + 1];
    if (/^--fil?e?=/.test(args[i])) return args[i].slice(args[i].indexOf('=') + 1);
  }
  return undefined;
}

/** The bodies of the `$(…)` and backtick substitutions inside double quotes, or null when they cannot be delimited. */
export function quotedSubstitutions(text) {
  const s = String(text);
  const out = [];
  let dq = false;
  let i = 0;
  const closing = (from) => {
    let depth = 1;
    let q = null;
    for (let k = from; k < s.length; k += 1) {
      const c = s[k];
      if (c === '\\') { k += 1; continue; }
      if (q) { if (c === q) q = null; continue; }
      if (c === "'" || c === '"') { q = c; continue; }
      if (c === '(') depth += 1;
      else if (c === ')') { depth -= 1; if (depth === 0) return k; }
    }
    return -1;
  };
  while (i < s.length) {
    const c = s[i];
    if (c === '\\') { i += 2; continue; }
    if (!dq && c === "'") { const j = s.indexOf("'", i + 1); if (j === -1) return null; i = j + 1; continue; }
    if (c === '"') { dq = !dq; i += 1; continue; }
    if (dq && c === '$' && s[i + 1] === '(') {
      if (s[i + 2] === '(') return null; // arithmetic, or a subshell inside a substitution
      const end = closing(i + 2);
      if (end === -1) return null;
      out.push(s.slice(i + 2, end));
      i = end + 1;
      continue;
    }
    if (dq && c === '`') {
      let j = i + 1;
      while (j < s.length && s[j] !== '`') j += s[j] === '\\' ? 2 : 1;
      if (j >= s.length) return null;
      out.push(s.slice(i + 1, j).replace(/\\([`\\$])/g, '$1'));
      i = j + 1;
      continue;
    }
    i += 1;
  }
  return dq ? null : out;
}

/** `$((2 * 3))`: whole numbers and operators. Never a name: the shell evaluates what a name holds. */
const ARITHMETIC = /\$\(\(\s*\d+(?:\s*[-+*/%]\s*\d+)*\s*\)\)/g;
/**
 * The command with each arithmetic expansion of plain numbers as one unknown. quotedSubstitutions()
 * cannot delimit `$((…))` and gives up on the whole text, the substitutions beside it included.
 */
export const withoutArithmetic = (text) => String(text).replace(ARITHMETIC, SUBST);

const MAX_LOOSE = 64;
/**
 * What could be the body of a substitution in a text quotedSubstitutions() cannot delimit: from
 * each `$(` to the parenthesis that balances it, or to the end, and each part between backticks.
 * More than the shell runs, never less: for a caller that judges every body and denies on any.
 * Null past MAX_LOOSE bodies.
 */
export function looseSubstitutions(text) {
  const s = String(text);
  const out = s.split('`').slice(1).filter((part) => part.trim());
  for (let i = s.indexOf('$('); i !== -1; i = s.indexOf('$(', i + 2)) {
    if (out.length > MAX_LOOSE) return null;
    let depth = 0;
    let k = i + 1;
    for (; k < s.length; k += 1) { if (s[k] === '(') depth += 1; else if (s[k] === ')') { depth -= 1; if (!depth) break; } }
    out.push(s.slice(i + 2, k));
  }
  return out;
}
