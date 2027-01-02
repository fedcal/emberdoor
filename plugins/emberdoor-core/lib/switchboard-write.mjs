/**
 * Does a shell command write Emberdoor's switchboard: the `.emberdoor/` directory itself, or one of
 * the files directly inside it that decide whether a gate is on and what it lets through
 * (config.json, overrides.json, approvals.json, decisions.jsonl)? Nothing else under `.emberdoor/` is the
 * switchboard: memory, runbooks, the blackboard and scratch are written there on purpose, by
 * Emberdoor's own shipped commands (re-review of fdbe3cf, R1).
 *
 * The rule finds each command's WRITE TARGETS and resolves them against a working directory that
 * starts at the session's cwd and follows `cd` (in any position: `(cd …)`, `{ cd …; }`, `then cd
 * …`, `cd -- …`), then through symlinks on disk (the deepest existing ancestor is realpath'd, so
 * `f -> .emberdoor` makes `f/overrides.json` the switchboard):
 *  - redirections (`>`, `>>`, `>|`, `>!`, `&>`, `>& file`, `<>`), except fd duplication and
 *    /dev/null;
 *  - destinations: cp, install, ln, rsync, scp, ditto, git mv (last operand or -t), every operand
 *    of mv, tee, touch, truncate, rm, unlink, shred, ed, ex and the PowerShell write cmdlets,
 *    `sed -i` / `perl -i` operands, `dd of=`, `uniq IN OUT`, the `split` prefix, `cpio -p DIR`,
 *    and the output option of sort -o, base64 -o, openssl -out, wget -O, curl -o/--output;
 *  - extraction into a directory: tar -x (-C), unzip (-d), patch (-d, -o, file operand), and git
 *    checkout/restore/rm/reset/clean/apply paths, all resolved against `git -C`;
 *  - `ln` whose SOURCE is the switchboard (a link to it is a second name for it);
 *  - a path whose directory or file name is a glob, a brace expansion (more than 8 groups or
 *    256 alternatives counts as a match), a `$'…'` string (decoded), a shell escape, or contains a
 *    substitution (`$X`, `${X}`, `$(…)`, backticks) that could spell it.
 * Commands whose writes cannot be read from outside are judged by what they can see:
 *  - an interpreter (python, node, sh, pwsh …): a write when an argument names the switchboard;
 *    when its script comes from stdin (no operand, `-`: a pipe, a heredoc) and the command names
 *    it anywhere; or when it runs in or below `.emberdoor/` with an argument naming a switchboard
 *    file;
 *  - `find` with -exec/-delete/-fprint, `awk` with an output redirection, system() or -i,
 *    `xargs` running a writer, and a double-quoted `$(…)` or backtick: when the command names the
 *    switchboard;
 *  - a target built only from a substitution (`> $OUT`): when the command names the switchboard;
 *  - a target with a variable in it is judged with the values the command gives it (lib/shell-values.mjs),
 *    and as one of the files when the command holds the start of its name and the target can be the rest.
 * Not covered: a name assembled from pieces in an interpreter (`'.fou'+'ndry'`), a script file or Makefile that
 * writes it, an archive or patch extracted at the project root whose members name `.emberdoor/…`, git commands that
 * rewrite tracked files wholesale (checkout of a branch, reset, stash, `git clean` with no path), and any command that
 * deletes or moves a directory CONTAINING `.emberdoor` without naming it (`rm -r` of the project root is asked,
 * lib/shell-questions.mjs; so is a command that walks the folders, lib/walked-files.mjs). Linear in the command's length; the glob matcher is a DP over the
 * (short) target name, the tracked cwd is capped at MAX_CWD characters, and at most MAX_REALPATH distinct targets touch
 * the disk (past that, a target counts as protected).
 */
import { deletedByFind } from './find-delete.mjs';
import { step } from './judge-budget.mjs';
import path from 'node:path';
import { driveFolder, driveWord, folderReadings, folderWord, quotedDrive } from './drive-folder.mjs';
import { SETTINGS_FILES, hardLinkedSettings } from './settings-link.mjs';
import { foldName } from './fold-name.mjs';
import { newPlaces, realPlace } from './real-place.mjs';
import { STATE_DIRS } from './names.mjs';
import { settledNames } from './settled-names.mjs';
import { clearsClaudeCodeForEmberdoorCli } from './switchboard-cli.mjs';
import { workOf } from './shell-cuts.mjs';
import { programAt } from './starting-programs.mjs';
import { cutsUnknownValue, filledIn, leftByCuts, onlyByCuts, once, valuesOf } from './shell-values.mjs';

export const CD = new Set(['cd', 'pushd', 'chdir', 'set-location', 'sl', 'push-location']);
export const DEST_LAST = new Set(['cp', 'install', 'ln', 'rsync', 'scp', 'ditto', 'copy-item', 'cpi', 'copy', 'cpp']);
const ALL_OPERANDS = new Set(['mv', 'tee', 'touch', 'truncate', 'rm', 'unlink', 'shred', 'rmdir', 'mkdir', 'ed', 'red', 'ex',
  'move-item', 'mi', 'move', 'set-content', 'sc', 'add-content', 'ac', 'out-file', 'new-item', 'ni',
  'remove-item', 'ri', 'del', 'erase', 'clear-content', 'clc', 'rename-item', 'rni', 'ren', 'tee-object']);
export const IN_PLACE = new Set(['sed', 'gsed', 'perl']);
// Options whose value is an output file.
const OUTPUT_OPTION = {
  sort: ['-o', '--output'], gsort: ['-o', '--output'], base64: ['-o', '--output'], gbase64: ['-o', '--output'],
  openssl: ['-out'], wget: ['-O', '--output-document'], curl: ['-o', '--output'], patch: ['-o', '--output'],
};
const INTERPRETERS = new Set(['python', 'python3', 'python2', 'node', 'nodejs', 'deno', 'bun', 'ruby', 'php', 'perl',
  'sh', 'bash', 'zsh', 'dash', 'ksh', 'fish', 'pwsh', 'powershell', 'cmd', 'invoke-expression', 'iex', 'start-process']);
const WRITERS = new Set([...DEST_LAST, ...ALL_OPERANDS, ...IN_PLACE, ...INTERPRETERS, ...Object.keys(OUTPUT_OPTION),
  'dd', 'uniq', 'split', 'cpio', 'tar', 'unzip', 'git']);
// STATE_DIRS (lib/names.mjs): the folders that hold the switchboard, one per name the product has had.
// Every rule here and in lib/switchboard-reads.mjs is built from that list.
export { STATE_DIRS };
const SWITCHBOARD_FILES = SETTINGS_FILES;
const DIR_NAMES = STATE_DIRS.map((d) => d.slice(1)).join('|');
/** The start of such a folder's name, or its name without the dot: a word worth looking at. */
const DIR_START = STATE_DIRS.map((d, i) => `${i ? '(?<![\\w-])' : ''}\\.${d[1]}`).join('|');
/** Where a `cd` that cannot be followed may lead. `~/site.example` is no start of a newer folder name. */
const CD_HINT = new RegExp(STATE_DIRS.map((d, i) => `${i ? '(?<![\\w-])' : ''}\\.${d[1]}`).join('|'), 'i');
const DIR_HINT = new RegExp(`${DIR_START}|${DIR_NAMES}`, 'i');
const PROPERTY_ACCESS = new RegExp(`([)\\]]\\??)\\.(?=${DIR_NAMES})`, 'gi');
const SWITCHBOARD_WORD = /config|overrides|approvals|decisions\.jsonl/i;
const MAX_CWD = 1024;
const MAX_REALPATH = 64;
/** Names made from values that one command may have judged, all its writes together. */
const MAX_NAMES = 20_000;
/** Texts a command may give to another shell with a cut in them. Past either the command is refused. */
const MAX_TEXTS = 1000;
// The names made from the values of variables have a budget of their own: several values make several names.
const MAX_REALPATH_FILLED = 256;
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

/** Decode the body of an ANSI-C `$'…'` string. It ends at a NUL, as in bash. */
export function decodeAnsiC(body) {
  let out = '';
  for (let i = 0; i < body.length; i += 1) {
    const ch = body[i];
    if (ch !== '\\' || i === body.length - 1) { out += ch; continue; }
    const n = body[i + 1];
    const simple = { a: '\x07', b: '\b', e: '\x1b', E: '\x1b', f: '\f', n: '\n', r: '\r', t: '\t', v: '\v', '\\': '\\', "'": "'", '"': '"', '?': '?' };
    if (n in simple) { out += simple[n]; i += 1; continue; }
    let m;
    if ((m = /^x([0-9a-fA-F]{1,2})/.exec(body.slice(i + 1, i + 4)))) { out += String.fromCharCode(parseInt(m[1], 16)); i += m[0].length; continue; }
    if ((m = /^u([0-9a-fA-F]{1,4})/.exec(body.slice(i + 1, i + 6)))) { out += String.fromCodePoint(parseInt(m[1], 16)); i += m[0].length; continue; }
    if ((m = /^U([0-9a-fA-F]{1,8})/.exec(body.slice(i + 1, i + 10)))) {
      const cp = parseInt(m[1], 16);
      out += cp <= 0x10ffff ? String.fromCodePoint(cp) : SUBST; i += m[0].length; continue;
    }
    if ((m = /^[0-7]{1,3}/.exec(body.slice(i + 1, i + 4)))) { out += String.fromCharCode(parseInt(m[0], 8) & 0xff); i += m[0].length; continue; }
    if (n === 'c' && i + 2 < body.length) { out += String.fromCharCode(body.charCodeAt(i + 2) & 0x1f); i += 2; continue; }
    out += SUBST; i += 1; // an escape we do not know: it could be anything
  }
  return out.split('\0', 1)[0];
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
 * string, `rest`, what stands glued behind a `$( … )` that ends it: `.log` in `> $(date).log`, and `at`, where
 * the segment begins and ends in `cmd`. writesSwitchboard() does not read it.
 *
 * `dqEscapes` reads a backslash inside double quotes as bash does: `\"`, `\\`, `\$`, `` \` `` and
 * a backslash-newline are escapes, so `"\""` is one string holding a quote. Without it the
 * string closed at the escaped quote and the next real quote opened another, which swallowed
 * every redirection after it: `echo "\"" > .emberdoor/config.json` was read as an echo with no
 * target. PowerShell has no such escape (`"\"` is a complete string there), and this function
 * is not told the dialect, so callers judge BOTH readings and act on either (`quoteReadings`).
 */
export function tokenize(cmd, { dqEscapes = false } = {}) {
  step(cmd.length);
  const out = [];
  let ws = [];
  let cur = '';
  let [quote, started, dqSubst, literal, pre] = [null, false, false, false, ''];
  let [from, script] = [0, false]; // where the open quote began in `cur`; is the word a text for another shell?
  const [meta, opened] = [[], []]; // `opened`: for each `(`, the segment before it when that is a `$(`
  let begins = 0; // where the segment begins
  const endWord = () => { if (started || cur) { ws.push(cur); script = cur === 'eval' || /^-[A-Za-z]{0,16}c$/.test(cur); } cur = ''; started = false; };
  const endSegment = (sep = '', to = cmd.length) => {
    endWord();
    if (ws.length) { out.push(ws); meta.push({ end: sep, pre, literal, rest: '', at: [begins, to] }); pre = ''; }
    begins = to + sep.length;
    if (sep === '(' || sep === ')') pre += sep;
    ws = [];
    script = false;
    literal = false;
  };
  const openLiteral = () => { if (!ws.length && (cur === '' || cur === '@')) literal = true; };
  for (let i = 0; i < cmd.length; i += 1) {
    const ch = cmd[i];
    if (quote) {
      if (dqEscapes && quote === '"' && ch === '\\' && DQ_ESCAPABLE.has(cmd[i + 1])) {
        if (cmd[i + 1] !== '\n') cur += cmd[i + 1];
        i += 1;
      } else if (ch === quote) {
        quote = null;
        if (!script) cur = quotedDrive(cur, from);
      } else {
        if (quote === '"' && (ch === '`' || (ch === '$' && cmd[i + 1] === '('))) dqSubst = true;
        cur += ch === '>' ? QUOTED_GT : ch;
      }
    } else if (ch === '$' && cmd[i + 1] === "'") {
      // ANSI-C quoting: `\'` does not close it; an unterminated one runs to the end.
      let j = i + 2;
      while (j < cmd.length && cmd[j] !== "'") j += cmd[j] === '\\' ? 2 : 1;
      openLiteral();
      cur += decodeAnsiC(cmd.slice(i + 2, Math.min(j, cmd.length))).replace(/>/g, QUOTED_GT);
      started = true;
      i = j;
    } else if (ch === '$' && cmd[i + 1] === '"') {
      openLiteral(); quote = '"'; from = cur.length; started = true; i += 1;
    } else if (ch === '"' || ch === "'") {
      openLiteral(); quote = ch; from = cur.length; started = true;
    } else if (ch === '\\' && i + 1 < cmd.length) {
      cur += ch + cmd[i + 1]; started = true; i += 1; // kept: spellings() reads it both ways
    } else if (ch === ';' || ch === '\n' || ch === '(' || ch === ')' || ch === '`') {
      const output = ch === '(' && cur.endsWith('$');
      if (output) cur += SUBST; // `> $(…)/x` keeps a target word
      endSegment(ch, i);
      if (ch === '(') opened.push(output ? meta.length - 1 : -1);
      if (ch === ')') { const at = opened.pop() ?? -1; if (at !== -1) meta[at].rest = GLUED(cmd, i + 1); }
    } else if (ch === '|') {
      if (cmd[i - 1] === '>' || (cmd[i - 1] === '&' && cmd[i - 2] === '>')) cur += ch; // `>|`, `>&|`
      else if (cmd[i + 1] === '|') { endSegment('||', i); i += 1; } else endSegment('|', i);
    } else if (ch === '&') {
      if (cmd[i + 1] === '&') { endSegment('&&', i); i += 1; }
      else if (cmd[i - 1] === '>' || cmd[i - 1] === '<' || cmd[i + 1] === '>') cur += ch;
      else endSegment('&', i);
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

function componentCouldBe(component, name) {
  step(component.length);
  if (foldName(component) === name) return true;
  if (!/[*?[{\\]/.test(component) && !component.includes(SUBST)) return false;
  const expansions = expandBraces(component);
  if (expansions === null) return true;
  return expansions.some((c) => globCouldBe(c, name));
}

const pureSubst = (c) => c.length > 0 && [...c].every((ch) => ch === SUBST);

const couldBeStateDir = (component) => STATE_DIRS.some((d) => componentCouldBe(component, d));

/** Is a normalised posix path `.emberdoor` itself, or a switchboard file directly in it? */
export function isSwitchboardPath(p) {
  step(p.length);
  const parts = p.split('/').filter((x) => x && x !== '.');
  const n = parts.length;
  if (!n) return false;
  const last = parts[n - 1];
  if (!pureSubst(last) && couldBeStateDir(last)) return true;
  return n >= 2 && couldBeStateDir(parts[n - 2])
    && SWITCHBOARD_FILES.some((f) => componentCouldBe(last, f));
}

/** Substitutions (`$X`, `${X}`, `$(`, backticks) become SUBST, so a path made of them is judged. */
export function withSubst(t) {
  return t.replace(/\$\{[^{}$]*\}?|\$[A-Za-z_]\w*|\$[0-9@*#?$!-]|\$(?=￾)|`[^`]*`?/g, SUBST);
}

export const toPosix = (p) => String(p).replace(/\\/g, '/');
export const isAbsolute = (t) => path.posix.isAbsolute(t) || /^[A-Za-z]:\//.test(t);

/** The spellings a word can have: escapes removed (bash), or backslashes as separators (Windows). */
function spellings(word) {
  step(word.length);
  return [...new Set([toPosix(word), word.replace(/\\(.)/g, '$1')].map(driveWord))].map(withSubst);
}

/** `${NAME` up to its operator: `:-`, `=`, `%`, `/` and the others, also of zsh. The text after it can be the name. */
const EXPANSION = /\$\{(?:\([^()\s]{0,64}\))?[!#^=~+]{0,2}(?:\w{0,256}|[@*?$-])(?:\[[^\][\s]{0,64}\])?(?:::=|:?[-=?+]|:?[#%|*^]{1,2}|\/[/#%]?|:)?/g;
/** The same after an inner expansion: `${${NAME}:-`. */
const AFTER_INNER = /\}(?:::=|:?[-=?+#%])/g;
/** The text with what stands inside `${…}` as words of their own. A caller reads it beside the typed text, never instead of it. */
export const openedExpansions = (text) => (text.includes('${') ? text.replace(EXPANSION, ' ').replace(AFTER_INNER, ' ').replace(/[{}]/g, ' ') : text);

/**
 * Does free text (an interpreter's argument, the whole command) name the switchboard? Split into
 * path-like tokens; only those spelling `.f…` or `emberdoor` are judged, so code such as `/.*\/`
 * is not mistaken for a glob of `.emberdoor`.
 */
export function namesSwitchboard(text) {
  const typed = String(text);
  step(typed.length);
  const opened = openedExpansions(typed);
  return hasSwitchboardPath(typed) || (opened !== typed && hasSwitchboardPath(opened)) || listsSwitchboardPath(typed);
}

/** `.{emberdoor,x}/config.json`: a list in braces that a shell opens, also in the text of another program. */
const LISTED = /\{[^{}\s]*(?:,|\.\.)/;
function listsSwitchboardPath(text) {
  if (!LISTED.test(text)) return false;
  return text.split(/[\s'"`;()=+<>|&:]+/).some((word) => word.includes('/') && word.includes('.') && LISTED.test(word)
    && (expandBraces(word) ?? []).some((w) => (w.includes('?') || DIR_HINT.test(w)) && spellings(w).some((t) => isSwitchboardPath(path.posix.normalize(t)))));
}

function hasSwitchboardPath(text) {
  for (const raw of text.split(/[\s'"`,;()=+<>|&:]+/)) {
    if (!raw || !DIR_HINT.test(raw)) continue;
    if (spellings(raw).some((t) => isSwitchboardPath(path.posix.normalize(t)))) return true;
  }
  return false;
}

/**
 * Program code (the argument of `node -e`, `python3 -c`) with its property accesses named
 * `emberdoor` made harmless. `(cfg || {}).emberdoor` and `list[0].emberdoor` read a property; they are
 * not the directory. A path in such code is a string, so it follows a quote, a slash or a space,
 * never a `)` or a `]`. Only for programs that are not shells: in `sh -c "…"` the text is shell,
 * where `$(pwd).emberdoor` could be a path (issue #166).
 */
const withoutPropertyAccess = (code) => String(code).replace(PROPERTY_ACCESS, '$1 ');
/** How deep a text for another shell is read with the names of this one put in. */
const MAX_INNER = 2;
const SHELL_PROGRAMS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh', 'fish', 'pwsh', 'powershell', 'cmd', 'invoke-expression', 'iex', 'start-process']);

/* ------------------------------------------------------------------ resolution */

/**
 * The path a write to `abs` really lands on, or null past MAX_REALPATH distinct lookups: an
 * unresolved target counts as protected rather than letting the next one through unread.
 */
function realResolve(abs, state) {
  if (state.real.has(abs)) return state.real.get(abs);
  if (state.real.size >= state.maxReal) return null;
  const out = toPosix(realPlace(abs, state.seen) ?? abs);
  state.real.set(abs, out);
  return out;
}

function realIsSwitchboard(abs, state) {
  const real = realResolve(abs, state);
  if (real === null || isSwitchboardPath(real)) return true;
  if (!state.hardLinked.has(real)) state.hardLinked.set(real, hardLinkedSettings(real, state.start));
  return state.hardLinked.get(real);
}

/** The folder or file that `t` names from `cwd`, by the one name that lib/drive-folder.mjs gives it on Windows. */
export function resolveAgainst(cwd, t, { pwsh = false } = {}) {
  step((cwd?.length ?? 0) + t.length);
  const word = driveWord(t);
  return driveFolder(path.posix.normalize(isAbsolute(word) ? word : path.posix.join(cwd || '.', word)), { pwsh });
}

/** `.emberdoor/con`: the folder, and the start of the name of one of the files in it. */
function startsSwitchboardName(text) {
  step(text.length);
  if (!DIR_HINT.test(text)) return false;
  return text.split(/[\s=:,;|&<>(){}'"`\uffff]+/).some((word) => word.includes('/') && spellings(word).some((t) => {
    const [dir, last] = path.posix.normalize(t).split('/').slice(-2);
    return Boolean(last) && !dir.includes(SUBST) && couldBeStateDir(dir)
      && SWITCHBOARD_FILES.some((f) => f !== foldName(last) && f.startsWith(foldName(last)));
  }));
}

const STEMS = SWITCHBOARD_FILES.map((f) => f.replace(/\..*$/, ''));
/** `.emberdoor/config.json.bak`, `.emberdoor/*.bak`: a file in the folder of which a cut can leave the name of a settings file. */
function nearSwitchboardFile(text) {
  step(text.length);
  if (!DIR_HINT.test(text)) return false;
  return text.split(/[\s=:,;|&<>(){}'"`\uffff]+/).some((word) => word.includes('/') && spellings(word).some((t) => {
    const [dir, last] = path.posix.normalize(t).split('/').slice(-2);
    return Boolean(last) && !dir.includes(SUBST) && couldBeStateDir(dir) && (/[*?[]/.test(last) || last.includes(SUBST) || STEMS.some((s) => foldName(last).includes(s)));
  }));
}

/** The text after the last variable, when what is before it can be a folder and a start of a name; else null. */
function restOfName(t) {
  const first = t.indexOf(SUBST);
  const rest = t.slice(t.lastIndexOf(SUBST) + 1);
  return first === -1 || !/(?:^|\/)$/.test(t.slice(0, first)) || rest.includes('/') ? null : foldName(rest);
}
/** Can `t` be the start of a name the command holds, with the rest of it? `$X.json`, `$A$B`. */
const finishesName = (t) => { const rest = restOfName(t); return rest !== null && (/[*?[{\\]/.test(rest) || SWITCHBOARD_FILES.some((f) => f.endsWith(rest))); };
/** `${P}config.json`: the whole name of a file, after a value that can be the folder. */
const wholeNameAfterValue = (t) => SWITCHBOARD_FILES.includes(restOfName(t));

/** Is the write target `target`, from directory `cwd` (or the tracked one), the switchboard? */
function isProtected(target, state, cwd = state.cwd) {
  if (!target || target === '/dev/null' || /^nul$/i.test(target)) return false;
  return spellings(target).some((t) => {
    // Built only from a substitution (`$OUT`, `$(…)`): nothing to read but the rest of the command.
    if (pureSubst(t.replace(/\/+$/, ''))) return state.mentionsSwitchboard || state.startsName;
    if (t.includes(SUBST) && (state.mentionsSwitchboard || wholeNameAfterValue(t) || (state.startsName && finishesName(t)))) return true;
    if (isAbsolute(t)) { const file = resolveAgainst(null, t, state); return isSwitchboardPath(file) || realIsSwitchboard(file, state); }
    if (cwd === null) {
      // After a `cd` that cannot be followed ($VAR, -, ~, or a path past MAX_CWD).
      return state.cdMentionedEmberdoor || isSwitchboardPath(path.posix.normalize(t))
        || (!t.includes('/') && (SWITCHBOARD_WORD.test(foldName(t)) || (/[*?[{]/.test(t) && (!state.exact || SWITCHBOARD_FILES.some((f) => componentCouldBe(t, f))))));
    }
    const resolved = resolveAgainst(cwd, t, state);
    if (isSwitchboardPath(resolved)) return true;
    return isAbsolute(resolved) && !resolved.includes(SUBST) && realIsSwitchboard(resolved, state);
  });
}

export function changeDirectory(arg, state) {
  if (arg && CD_HINT.test(arg)) state.cdMentionedEmberdoor = true;
  if (!arg || arg === '-' || arg.startsWith('~') || /[$`￾]/.test(arg)) { state.cwd = null; return; }
  // In PowerShell a backslash parts folders; elsewhere it is an escape, or on Windows either (folderReadings).
  const a = toPosix(folderWord(arg, state, state.pwsh ? arg : arg.replace(/\\(?=[^\\/])/g, '')));
  if (state.cwd === null && !isAbsolute(a)) return;
  const next = resolveAgainst(state.cwd, a, state);
  state.cwd = next.length > MAX_CWD ? null : next;
}

/** Where the tracked cwd sits relative to `.emberdoor`: 'at' it, 'below' it, or null. */
function cwdPlace(state) {
  if (state.cwd === null) return state.cdMentionedEmberdoor ? 'below' : null;
  const parts = state.cwd.split('/').filter((x) => x && x !== '.');
  const i = parts.findIndex(couldBeStateDir);
  if (i === -1) return null;
  return i === parts.length - 1 ? 'at' : 'below';
}

/* ------------------------------------------------------------------ commands */

export const commandName = (w) => path.posix.basename(toPosix(w)).toLowerCase().replace(/\.exe$/, '');
export const isOption = (w) => /^-{1,2}[A-Za-z]/.test(w) || /^\/[A-Za-z]$/.test(w);

/** What moves the shell, and moves nothing when a child of it runs the word (`nice cd a`). */
const MOVES = new Set(['cd', 'chdir', 'pushd', 'popd', 'set-location', 'sl', 'push-location', 'pop-location']);
/**
 * A segment's words split into redirection targets and the command proper: the program itself, behind the ones that only start
 * it (lib/starting-programs.mjs). `word`: its name as typed. `others`: the same where an option of theirs is not known, for a rule that asks.
 * `started`: a child of the shell runs it. A `cd` that a child runs is named so that no rule takes it for one of the shell's.
 * `stays`: the shell for which a child runs it, where bash and zsh part (lib/starting-programs.mjs): both folders count. `behind`: a word before it starts it.
 */
export function parse(ws) {
  step(ws.length);
  const found = [];
  const rest = [];
  for (let i = 0; i < ws.length; i += 1) {
    const w = ws[i];
    const both = /^(?:\d*|\{\w+\})<>(.*)$/s.exec(w);
    if (both) { const t = both[1] || ws[(i += 1)]; if (t) found.push(t); continue; }
    if (w.startsWith('<')) { if (/^<+-?$/.test(w)) i += 1; continue; }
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
  const { words, folder, others, child, stays, behind } = programAt(rest, commandName);
  const command = ([first = '', ...args], dir, started) => {
    const name = commandName(first);
    return { name: started && MOVES.has(name) ? `${name} apart` : name, word: first, args, operands: args.filter((a) => !isOption(a) && a !== '--'), folder: dir, started };
  };
  return { ...command(words, folder, child), stays, behind, found, others: others.map((o) => ({ ...command(o.words, o.folder, o.child), found: [], others: [] })) };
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

/** git: global -C, then the subcommand and its arguments. */
export function gitParts(args, state) {
  step(args.length);
  let cwd = state.cwd;
  let i = 0;
  while (i < args.length && args[i].startsWith('-')) {
    if (args[i] === '-C' && args[i + 1] !== undefined) {
      const d = folderWord(args[i + 1], state, toPosix(args[i + 1]));
      cwd = cwd === null && !isAbsolute(d) ? null : resolveAgainst(cwd, d, state);
      i += 2;
    } else if (args[i] === '-c') i += 2;
    else i += 1;
  }
  const sub = args[i] || '';
  const rest = args.slice(i + 1);
  return { cwd, sub, rest, operands: rest.filter((a) => !isOption(a) && a !== '--') };
}

/** `sort -uo FILE`, `-uoFILE`, `--outp=FILE`: the output option in a group or shortened. */
function sortOutputs(args) {
  return args.flatMap((a, i) => {
    const m = /^-[bcCdfghiMmnRrsuVz]+o(.*)$/s.exec(a) ?? /^--o(?:u(?:t(?:p(?:ut?)?)?)?)?(?:=(.*))?$/s.exec(a);
    // `$O`, `-$O`: it may be that option, and then a later word is the file.
    if (!m && /^-?[$￾]/.test(a)) step(4 * (args.length - i));
    if (!m && /^-?[$￾]/.test(a)) return args.slice(i + 1).filter((t) => !isOption(t));
    return m ? [m[1] || args[i + 1]].filter(Boolean) : [];
  });
}

/** Every (target, cwd) pair a segment names as written. */
export function writeTargets(seg, state) {
  const { name, args, operands, found } = seg;
  step(args.length + found.length);
  const list = found.map((t) => [t]);
  const add = (t, cwd) => list.push(cwd === undefined ? [t] : [t, cwd]);
  if (DEST_LAST.has(name) || name === 'mv') {
    const dirs = optionValues(args, ['-t', '--target-directory']);
    for (const t of dirs) add(t);
    if (DEST_LAST.has(name) && operands.length) add(operands[operands.length - 1]);
    // Into a directory, each source lands at dest/basename(source): `cp -r evil/.emberdoor .` writes
    // ./.emberdoor (re-review of e42bd85, R1 boundary), exactly as the -t form does.
    const dest = dirs.length ? dirs[dirs.length - 1] : operands[operands.length - 1];
    step(dirs.length * operands.length + (dest?.length ?? 0) * operands.length);
    const sources = dirs.length ? operands.filter((o) => !dirs.includes(o)) : operands.slice(0, -1);
    if (dest !== undefined) {
      for (const src of sources) {
        const base = path.posix.basename(toPosix(src).replace(/\/+$/, ''));
        if (base && base !== '.' && base !== '..') add(`${toPosix(dest).replace(/\/+$/, '')}/${base}`);
      }
    }
  }
  if (ALL_OPERANDS.has(name)) for (const t of operands) add(t);
  if (IN_PLACE.has(name) && args.some((a) => /^-[A-Za-z]*i/.test(a) || a.startsWith('--in-place'))) for (const t of operands) add(t);
  if (name === 'find' && args.includes('-delete')) for (const t of deletedByFind(args, (n) => SWITCHBOARD_FILES.filter((f) => globCouldBe(withSubst(n), f)))) add(t);
  if (name === 'dd') for (const a of args) if (a.startsWith('of=')) add(a.slice(3));
  if (Object.hasOwn(OUTPUT_OPTION, name)) for (const t of optionValues(args, OUTPUT_OPTION[name])) add(t);
  if (name === 'sort' || name === 'gsort') for (const t of sortOutputs(args)) add(t);
  if (name === 'uniq' && operands.length >= 2) add(operands[1]);
  if (name === 'split' && operands.length >= 2) add(operands[operands.length - 1]);
  if (name === 'cpio' && args.some((a) => /^-[A-Za-z]*p/.test(a) || a === '--pass-through') && operands.length) add(operands[operands.length - 1]);
  const extracts = args.some((a, i) => (i === 0 && /^[A-Za-z]*x[A-Za-z]*$/.test(a)) || /^-[A-Za-z]*x[A-Za-z]*$/.test(a) || a === '--extract' || a === '--get');
  if (name === 'tar' && extracts) {
    const dirs = optionValues(args, ['-C', '--directory']);
    for (const d of dirs) add(d);
    if (!dirs.length) add('.'); // extracting inside .emberdoor/ itself
    for (const t of operands) add(t, dirs.length ? resolveAgainst(state.cwd, toPosix(dirs[dirs.length - 1]), state) : undefined);
  }
  if (name === 'unzip') {
    const dirs = optionValues(args, ['-d']);
    for (const d of dirs) add(d);
    if (!dirs.length) add('.');
    for (const t of operands.slice(1)) add(t, dirs.length ? resolveAgainst(state.cwd, toPosix(dirs[0]), state) : undefined);
  }
  if (name === 'patch') {
    const dirs = optionValues(args, ['-d', '--directory']);
    for (const d of dirs) add(d);
    if (!dirs.length) add('.');
    if (operands.length) add(operands[0], dirs.length ? resolveAgainst(state.cwd, toPosix(dirs[0]), state) : undefined);
  }
  if (name === 'git') {
    const g = gitParts(args, state);
    if (g.sub === 'mv') for (const o of g.operands) add(o, g.cwd); // each source leaves its place, as with mv
    // `clean` deletes the untracked paths it is given: `git clean -fdx .emberdoor` (issue #169).
    const dryRun = g.sub === 'clean' && g.rest.some((a) => a === '--dry-run' || /^-[A-Za-z]*n/.test(a));
    if (['checkout', 'restore', 'rm', 'reset', 'clean'].includes(g.sub) && !dryRun) for (const t of g.operands) add(t, g.cwd);
    // git apply writes the paths inside the patch, below --directory when given.
    if (g.sub === 'apply') {
      // The patch's paths land below the working directory (or --directory): run inside
      // `.emberdoor/` (`git -C .emberdoor apply`), it can only write there.
      add('.', g.cwd);
      for (const d of optionValues(g.rest, ['--directory'])) add(d, g.cwd);
    }
  }
  return list;
}

/** `ln SRC… DEST` makes a second name for SRC: a link to the switchboard is a write path to it. */
function linksSwitchboard(seg, state) {
  if (seg.name !== 'ln') return false;
  const explicitDir = optionValues(seg.args, ['-t', '--target-directory']).length > 0;
  const sources = explicitDir ? seg.operands : seg.operands.slice(0, -1);
  return sources.some((s) => isProtected(s, state));
}

/** Commands whose write targets are not on the command line. */
function opaqueWrite(seg, state) {
  const { name, args, operands } = seg;
  if (INTERPRETERS.has(name)) {
    const fromStdin = !operands.length || operands[0] === '-';
    if (fromStdin && state.mentionsSwitchboard) return true;
    if (args.some((a) => namesSwitchboard(SHELL_PROGRAMS.has(name) ? a : withoutPropertyAccess(a)))) return true;
    const place = cwdPlace(state);
    return (place === 'at' || place === 'below') && args.some((a) => SWITCHBOARD_WORD.test(foldName(a)) || (place === 'at' && /[*?]/.test(a) && !isOption(a)));
  }
  if (!state.mentionsSwitchboard) return false;
  if (name === 'find') return args.some((a) => /^-(exec|execdir|ok|okdir|delete|fprint|fprint0|fprintf|fls)$/.test(a));
  if (name === 'awk' || name === 'gawk') return args.some((a) => a.includes(QUOTED_GT) || /system\s*\(|^-i$|inplace/.test(a));
  if (name === 'xargs') {
    const inner = args.find((a) => !isOption(a));
    return Boolean(inner) && WRITERS.has(commandName(inner));
  }
  return false;
}

/**
 * @param {string} cmd   the command as the tool received it
 * @param {string} [cwd] the session's working directory (absolute), so a session that already
 *                       ran `cd .emberdoor` in an earlier call is judged from there
 * @param {{ onlyReads?: (text: string) => boolean, pwsh?: boolean, onSettled?: (name: string, values: string[]) => void }} [call]
 *                       `onlyReads`: is every command of the text, also those in a double-quoted `$(…)`, proven to
 *                       only read? `pwsh`: is it a command of PowerShell? `onSettled`: a caller that gives it judges
 *                       the text again with these values in place (lib/config-write-rule.mjs); without it a target
 *                       with a variable is not trusted
 */
export function writesSwitchboard(cmd, cwd = '', depth = 0, from = new Map(), { onlyReads = () => false, onSettled = null, pwsh = false } = {}) {
  const text = String(cmd);
  if (clearsClaudeCodeForEmberdoorCli(text)) return true;
  // Either reading of the quotes that finds a write is a write.
  return quoteReadings(text).some((reading) => folderReadings(text).some((folders) => readingWritesSwitchboard(text, cwd, reading, { depth, from, onlyReads, onSettled, pwsh, folders })));
}

function readingWritesSwitchboard(text, cwd, reading, { depth, from, onlyReads, onSettled, pwsh, folders }) {
  const start = cwd ? driveFolder(toPosix(cwd), { pwsh }) : '';
  const { segments, dqSubst, meta } = tokenize(text, reading);
  const values = valuesOf(segments, meta, from);
  const work = workOf(from);
  const state = {
    cwd: start.length > MAX_CWD ? null : start,
    start,
    pwsh,
    folders,
    hardLinked: new Map(),
    cdMentionedEmberdoor: false,
    real: new Map(),
    seen: newPlaces(),
    maxReal: MAX_REALPATH,
    mentionsSwitchboard: namesSwitchboard(text) || segments.some((ws) => ws.some(namesSwitchboard)),
    startsName: startsSwitchboardName(text) || segments.some((ws) => ws.some(startsSwitchboardName)),
  };
  const near = nearSwitchboardFile(text) || segments.some((ws) => ws.some(nearSwitchboardFile));
  // Read through to `state`, so it follows its `cd`.
  const filledState = Object.create(state, { real: { value: new Map() }, maxReal: { value: MAX_REALPATH_FILLED } });
  // What a cut leaves of a pattern, `*.txt` of `*.html`: a name of a settings file only if the pattern can be one.
  const cutState = Object.create(filledState, { exact: { value: true } });
  if (dqSubst && state.mentionsSwitchboard && !onlyReads(text)) return true;
  // The commands in a double-quoted string are not parsed here: the rest of the name in one is enough.
  if (dqSubst && state.startsName && segments.some((ws) => ws.some((w) => w.includes('$')
    && w.split(/[\s;|&<>()\uffff"'`=]+/).map(withSubst).some((t) => restOfName(t) && finishesName(t))))) return true;
  // With the variable's value in place, a target is judged like any other, also beside a command that names the files.
  const settled = depth || !onSettled ? () => null : settledNames(text, { segments, meta }, values, onSettled);
  const settledState = Object.create(filledState, { mentionsSwitchboard: { value: false } });
  // Nothing is settled beside a `cd`, anywhere in the text, that can lead to the folder of the settings: a loop or a
  // function runs in another order than it is written.
  const toFolder = (o) => o.split('/').some(couldBeStateDir);
  const lost = once(() => segments.map(parse).some(({ name, operands }) => CD.has(name) && (cwdPlace({ ...state, cwd: start || null }) !== null || operands.some(toFolder)
    || (operands.some((o) => /[$`\ufffe]/.test(o)) && (operands.length > 1 || !(settled(operands[0], { tell: false }) ?? [SUBST]).every((to) => !to.includes(SUBST) && !toFolder(to)))))));
  const typedIsProtected = (t, from) => {
    const names = state.mentionsSwitchboard && t.includes('$') && !/[$\ufffe]/.test(from ?? '') && !lost('all') ? settled(t) : null;
    if (!names) return isProtected(t, state, from);
    if (from === null && names.some((n) => !isAbsolute(n) && SWITCHBOARD_FILES.includes(foldName(path.posix.basename(n))))) return true;
    return names.some((n) => isProtected(n, settledState, from));
  };
  // A target is judged once for each folder it is written from: nothing else in the answer changes from write to write.
  const judged = once((key) => {
    const [t, from] = JSON.parse(key);
    if (typedIsProtected(t, from) || (near && cutsUnknownValue(t, values))) return true;
    const filled = filledIn(t, values);
    work.names += filled.length;
    if (work.names > MAX_NAMES) return true; // refused, not left to run out of time
    const byCuts = new Set(onlyByCuts(t, values));
    return filled.some((name) => isProtected(name, byCuts.has(name) ? cutState : filledState, from));
  });
  for (const ws of segments) {
    const seg = parse(ws);
    if (CD.has(seg.name)) changeDirectory(seg.operands[0], state);
    if (writeTargets(seg, state).some(([t, c]) => judged(JSON.stringify([t, c === undefined ? state.cwd : c, state.cdMentionedEmberdoor])))) return true;
    // `sh -c "… ${X%.bak}"`: this shell puts the name in, the other one runs the text.
    if (depth < MAX_INNER && (SHELL_PROGRAMS.has(seg.name) || seg.name === 'eval')
      && seg.args.some((a) => leftByCuts(a, values).some((t) => (work.texts += 1) > MAX_TEXTS || writesSwitchboard(t.replaceAll(QUOTED_GT, '>'), state.cwd ?? cwd, depth + 1, values, { pwsh })))) return true;
    if (linksSwitchboard(seg, state)) return true;
    if (opaqueWrite(seg, state)) return true;
    if (near && INTERPRETERS.has(seg.name) && seg.args.some((a) => a.includes('$') && filledIn(a, values).some(namesSwitchboard))) return true;
  }
  return false;
}
