/**
 * Does a shell command write Foundry's switchboard: the `.foundry/` directory itself, or one of
 * the three files directly inside it that decide whether a gate is on and what it lets through
 * (config.json, overrides.json, approvals.json)? Nothing else under `.foundry/` is the
 * switchboard: memory, runbooks, the blackboard and scratch are written there on purpose, by
 * Foundry's own shipped commands (re-review of fdbe3cf, R1).
 *
 * The rule finds each command's WRITE TARGETS and resolves them against a working directory that
 * starts at the session's cwd and follows `cd` (in any position: `(cd …)`, `{ cd …; }`, `then cd
 * …`, `cd -- …`), then through symlinks on disk (the deepest existing ancestor is realpath'd, so
 * `f -> .foundry` makes `f/overrides.json` the switchboard):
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
 *    it anywhere; or when it runs in or below `.foundry/` with an argument naming a switchboard
 *    file;
 *  - `find` with -exec/-delete/-fprint, `awk` with an output redirection, system() or -i,
 *    `xargs` running a writer, and a double-quoted `$(…)` or backtick: when the command names the
 *    switchboard;
 *  - a target built only from a substitution (`> $OUT`): when the command names the switchboard.
 * Not covered: a name assembled from pieces in an interpreter (`'.fou'+'ndry'`), a script file
 * or Makefile that writes it, an archive or patch extracted at the project root whose members
 * name `.foundry/…`, git commands that rewrite tracked files wholesale (checkout of a
 * branch, reset, stash, `git clean` with no path), and any command that deletes or moves a
 * directory CONTAINING `.foundry` without naming it (`rm -r` of the project root, `find . -delete`).
 * Linear in the command's length; the glob matcher is a DP over the (short) target name, the
 * tracked cwd is capped at MAX_CWD characters, and at most MAX_REALPATH distinct targets touch the
 * disk (past that, a target counts as protected).
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  SWITCHBOARD_FILE_NAMES, LOCAL_FILE, gatedLayerFiles, homeDirs, personalLayerHit, comparable, landing,
} from './config-layers.mjs';

export const CD = new Set(['cd', 'pushd', 'chdir', 'set-location', 'sl', 'push-location']);
const PREFIX = new Set(['sudo', 'command', 'builtin', 'exec', 'nohup', 'time', 'env', 'doas',
  '{', '}', '!', 'then', 'do', 'else', 'elif', 'if', 'while', 'until']);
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
// What runs its arguments, or its input, as a program.
const EXECUTES = new Set([...INTERPRETERS, 'eval', 'source', '.', 'xargs', 'exec', 'env']);
const WRITERS = new Set([...DEST_LAST, ...ALL_OPERANDS, ...IN_PLACE, ...INTERPRETERS, ...Object.keys(OUTPUT_OPTION),
  'dd', 'uniq', 'split', 'cpio', 'tar', 'unzip', 'git']);
// The names come from lib/config-layers.mjs: the team and the local configuration, overrides.json
// and approvals.json.
const SWITCHBOARD_FILES = SWITCHBOARD_FILE_NAMES;
// What isSwitchboardPath matches. Every switchboard file and the directory itself, except while
// writesSwitchboard runs with scope "personal" (a project that never ran `foundry init`): there
// only the local layer is a configuration write, and the team files stay ungated as before.
const EVERYTHING = Object.freeze({ files: SWITCHBOARD_FILES, dir: true });
let ACTIVE = EVERYTHING;
const SWITCHBOARD_WORD = /config|overrides|approvals/i;
const MAX_CWD = 1024;
// Substitutions nested deeper than this inside double quotes are not read: the command is a write.
const MAX_SUBST_DEPTH = 2;
const HAS_SUBSTITUTION = /\$\(|`/;
const MAX_REALPATH = 64;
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
const DQ_ESCAPABLE = new Set(['"', '\\', '$', '`', '\n']);

/**
 * The tokenizer options to judge a command under: one reading when no backslash escape can
 * change where a double-quoted string ends, otherwise both (see `tokenize`).
 */
export const quoteReadings = (cmd) => (/\\["\\$`\n]/.test(String(cmd)) ? [{ dqEscapes: false }, { dqEscapes: true }] : [{ dqEscapes: false }]);

/** Decode the body of an ANSI-C `$'…'` string. */
function decodeAnsiC(body) {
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
  return out;
}

/**
 * Split a command into segments of words in ONE linear pass, quotes removed. A separator (`&&`,
 * `||`, `;`, `|`, a newline, a lone `&`, `(`, `)`, a backtick) splits only outside quotes, so
 * `python3 -c "import os; open(…)"` stays one segment, and `$(…)` / backtick contents are
 * judged as commands of their own. `>|` is a redirection, not a pipe. A `>` inside quotes is
 * text (a sentinel keeps it out of the redirection parser). `$'…'` is decoded, `$''` and `$""`
 * are nothing. A `$(` or backtick inside double quotes is recorded: its command is not parsed.
 * `meta` runs parallel to `segments` (ROADMAP M82): the separator that ended each one (`|` for
 * a pipe), the `(` and `)` met since the segment before it, and whether it opens with a quoted
 * string. writesSwitchboard() does not read it.
 *
 * `dqEscapes` reads a backslash inside double quotes as bash does: `\"`, `\\`, `\$`, `` \` `` and
 * a backslash-newline are escapes, so `"\""` is one string holding a quote. Without it the
 * string closed at the escaped quote and the next real quote opened another, which swallowed
 * every redirection after it: `echo "\"" > .foundry/config.json` was read as an echo with no
 * target. PowerShell has no such escape (`"\"` is a complete string there), and this function
 * is not told the dialect, so callers judge BOTH readings and act on either (`quoteReadings`).
 */
export function tokenize(cmd, { dqEscapes = false } = {}) {
  const out = [];
  let ws = [];
  let cur = '';
  let quote = null;
  let started = false;
  let dqSubst = false;
  const meta = [];
  let pre = '';
  let literal = false;
  const endWord = () => { if (started || cur) ws.push(cur); cur = ''; started = false; };
  const endSegment = (sep = '') => {
    endWord();
    if (ws.length) { out.push(ws); meta.push({ end: sep, pre, literal }); pre = ''; }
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
      cur += decodeAnsiC(cmd.slice(i + 2, Math.min(j, cmd.length))).replace(/>/g, QUOTED_GT);
      started = true;
      i = j;
    } else if (ch === '$' && cmd[i + 1] === '"') {
      openLiteral(); quote = '"'; started = true; i += 1;
    } else if (ch === '"' || ch === "'") {
      openLiteral(); quote = ch; started = true;
    } else if (ch === '\\' && i + 1 < cmd.length) {
      cur += ch + cmd[i + 1]; started = true; i += 1; // kept: spellings() reads it both ways
    } else if (ch === ';' || ch === '\n' || ch === '(' || ch === ')' || ch === '`') {
      if (ch === '(' && cur.endsWith('$')) cur += SUBST; // `> $(…)/x` keeps a target word
      endSegment(ch);
    } else if (ch === '|') {
      if (cmd[i - 1] === '>') cur += ch;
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
  let list = [component];
  for (let round = 0; round <= MAX_BRACE_GROUPS; round += 1) {
    const next = [];
    let changed = false;
    for (const s of list) {
      // The first `{…}` with a comma and no nested brace, found by index (linear: a regex with
      // two `[^{}]*` around the comma backtracks quadratically on an unclosed `{a,a,a,…`).
      const group = firstBraceGroup(s);
      if (!group) { next.push(s); continue; }
      changed = true;
      const [open, close] = group;
      for (const alt of s.slice(open + 1, close).split(',')) next.push(`${s.slice(0, open)}${alt}${s.slice(close + 1)}`);
      if (next.length > MAX_BRACE_EXPANSIONS || next.length * s.length > MAX_EXPANDED_CHARS) return null;
    }
    list = next;
    if (!changed) return list;
  }
  return null;
}

/**
 * Could the shell word `pattern` (one path component) be `name`? `*`, `?`, `[…]` are globs (a
 * leading dot must be literal, as in bash); SUBST matches anything; letters fold case (macOS and
 * Windows file systems do). A DP over pattern x name: linear in the pattern, `name` is short.
 */
export function globCouldBe(pattern, name) {
  const tokens = [];
  let fixed = 0;
  for (let i = 0; i < pattern.length; i += 1) {
    // Each token but a star consumes one character of `name`: once there are more, it cannot match.
    if (fixed > name.length) return false;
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
    else if (ch === '\\' && i + 1 < pattern.length) { tokens.push({ lit: pattern[i + 1].toLowerCase() }); fixed += 1; i += 1; }
    else { tokens.push({ lit: ch.toLowerCase() }); fixed += 1; }
  }
  const n = name.toLowerCase();
  if (fixed > n.length) return false;
  if (n.startsWith('.') && tokens.length && !tokens[0].lit && !tokens[0].dot) return false;
  let row = new Array(n.length + 1).fill(false);
  row[0] = true;
  for (const t of tokens) {
    const next = new Array(n.length + 1).fill(false);
    for (let j = 0; j <= n.length; j += 1) {
      if (t.star) next[j] = row[j] || (j > 0 && next[j - 1]);
      else if (j > 0 && row[j - 1] && (t.any || t.lit === n[j - 1])) next[j] = true;
    }
    row = next;
    if (!row.some(Boolean)) return false;
  }
  return row[n.length];
}

function componentCouldBe(component, name) {
  if (component.toLowerCase() === name) return true;
  if (!/[*?[{\\]/.test(component) && !component.includes(SUBST)) return false;
  const expansions = expandBraces(component);
  if (expansions === null) return true;
  return expansions.some((c) => globCouldBe(c, name));
}

const pureSubst = (c) => c.length > 0 && [...c].every((ch) => ch === SUBST);

/** Is a normalised posix path `.foundry` itself, or a switchboard file directly in it? */
function isSwitchboardPath(p) {
  const parts = p.split('/').filter((x) => x && x !== '.');
  const n = parts.length;
  if (!n) return false;
  const last = parts[n - 1];
  if (ACTIVE.dir && !pureSubst(last) && componentCouldBe(last, '.foundry')) return true;
  return n >= 2 && componentCouldBe(parts[n - 2], '.foundry')
    && ACTIVE.files.some((f) => componentCouldBe(last, f));
}

/** Substitutions (`$X`, `${X}`, `$(`, backticks) become SUBST, so a path made of them is judged. */
export function withSubst(t) {
  return t.replace(/\$\{[^{}$]*\}?|\$[A-Za-z_]\w*|\$[0-9@*#?$!-]|\$(?=￾)|`[^`]*`?/g, SUBST);
}

export const toPosix = (p) => String(p).replace(/\\/g, '/');
export const isAbsolute = (t) => path.posix.isAbsolute(t) || /^[A-Za-z]:\//.test(t);

/** The spellings a word can have: escapes removed (bash), or backslashes as separators (Windows). */
function spellings(word) {
  return [...new Set([toPosix(word), word.replace(/\\(.)/g, '$1')])].map(withSubst);
}

/**
 * Does free text (an interpreter's argument, the whole command) name the switchboard? Split into
 * path-like tokens; only those spelling `.f…` or `foundry` are judged, so code such as `/.*\/`
 * is not mistaken for a glob of `.foundry`.
 */
export function namesSwitchboard(text) {
  for (const raw of String(text).split(/[\s'"`,;()=+<>|&:]+/)) {
    if (!raw || !/\.f|foundry/i.test(raw)) continue;
    if (spellings(raw).some((t) => isSwitchboardPath(path.posix.normalize(t)))) return true;
  }
  return false;
}

/**
 * Program code (the argument of `node -e`, `python3 -c`) with its property accesses named
 * `foundry` made harmless. `(cfg || {}).foundry` and `list[0].foundry` read a property; they are
 * not the directory. A path in such code is a string, so it follows a quote, a slash or a space,
 * never a `)` or a `]`. Only for programs that are not shells: in `sh -c "…"` the text is shell,
 * where `$(pwd).foundry` could be a path (issue #166).
 */
const withoutPropertyAccess = (code) => String(code).replace(/([)\]]\??)\.(?=foundry)/gi, '$1 ');
const SHELL_PROGRAMS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh', 'fish', 'pwsh', 'powershell', 'cmd', 'invoke-expression', 'iex', 'start-process']);

/* ------------------------------------------------------------------ resolution */

function danglingTarget(p) {
  try {
    if (!fs.lstatSync(p).isSymbolicLink()) return null;
    return path.resolve(path.dirname(p), fs.readlinkSync(p));
  } catch { return null; }
}

/**
 * The path a write to `abs` really lands on, or null past MAX_REALPATH distinct lookups: an
 * unresolved target counts as protected rather than letting the 65th one through unread.
 */
function realResolve(abs, state) {
  if (state.real.has(abs)) return state.real.get(abs);
  if (state.real.size >= MAX_REALPATH) return null;
  const out = realLookup(abs);
  state.real.set(abs, out);
  return out;
}

function realLookup(abs) {
  let cur = path.resolve(abs);
  const tail = [];
  let hops = 0;
  for (;;) {
    try {
      const real = fs.realpathSync.native(cur);
      return toPosix(path.join(real, ...tail));
    } catch {
      // A dangling symlink (`x.json -> .foundry/approvals.json` before the file exists) still
      // says where a write lands: follow it.
      const link = danglingTarget(cur);
      if (link && hops < 40) { hops += 1; cur = link; continue; }
      const parent = path.dirname(cur);
      if (parent === cur) return abs;
      tail.unshift(path.basename(cur));
      cur = parent;
    }
  }
}

function realIsSwitchboard(abs, state) {
  const real = realResolve(abs, state);
  return real === null || isSwitchboardPath(real);
}

export function resolveAgainst(cwd, t) {
  if (isAbsolute(t)) return path.posix.normalize(t);
  return path.posix.normalize(path.posix.join(cwd || '.', t));
}

/* ------------------------------------------------------------------ layers outside the project */

// The global and the managed configuration file live outside every project (lib/config-layers.mjs),
// so no `.foundry` component marks them. A command reaches them by an absolute path, by `~`, by a
// variable the shell expands (`$HOME`, `${XDG_CONFIG_HOME}`, `$env:APPDATA`, `%APPDATA%`), or by
// a `cd` followed by a relative name. Those are expanded with the values this process holds, the
// same ones the reader of the layers will use, and the result is compared with the gated paths:
// as written, through links, and by device and inode. Not covered, as for the switchboard: a name
// assembled inside an interpreter, a script file, an archive, a variable set elsewhere, and a
// directory ABOVE the configuration directory moved or replaced (issue #183).
const KNOWN_VARS = 'HOME|USERPROFILE|XDG_CONFIG_HOME|APPDATA';
const KNOWN_VAR = new RegExp(String.raw`\$\{(?:env:)?(${KNOWN_VARS})\}|\$(?:env:)?(${KNOWN_VARS})(?![A-Za-z0-9_])|%(${KNOWN_VARS})%`, 'gi');
const MAX_WILDCARDS = 4;
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const FOLDS_CASE = process.platform === 'darwin' || process.platform === 'win32';

/** Every reading of `word` with `~` and the known variables replaced: one per home directory. */
function expandKnown(word, values, anywhere = false) {
  const out = new Set();
  for (let i = 0; i < Math.max(1, values.HOME.length); i += 1) {
    const pick = (name) => { const list = values[name.toUpperCase()] || []; return list[Math.min(i, list.length - 1)] ?? ''; };
    const home = pick('HOME');
    const expanded = String(word).replace(KNOWN_VAR, (_m, a, b, c) => pick(a || b || c));
    out.add(anywhere
      ? expanded.replace(/(^|[\s'"=:(,;|&<>])~(?=$|[\\/\s'"])/g, (_m, lead) => lead + home)
      : expanded.replace(/^~(?=$|[\\/])/, home));
  }
  return [...out];
}

/** What a command is judged against, computed once per command. */
function personalContext() {
  const gated = gatedLayerFiles();
  const absolute = (v) => (typeof v === 'string' && path.isAbsolute(v) ? [toPosix(v)] : []);
  const homes = homeDirs().map(toPosix);
  const values = { HOME: homes, USERPROFILE: homes, XDG_CONFIG_HOME: absolute(process.env.XDG_CONFIG_HOME), APPDATA: absolute(process.env.APPDATA) };
  const places = [...gated.files.map((f) => f.file), ...gated.dirs];
  const names = [...new Set(places.flatMap((f) => [comparable(f), comparable(landing(f))]))];
  // `.config/foundry` and the like: how code that builds the path from the home directory spells it.
  const tails = names.flatMap((n) => homes.map(comparable).filter((h) => n.startsWith(`${h}/`)).map((h) => n.slice(h.length + 1)));
  const mention = [...new Set([...names, ...tails])].map((s) => new RegExp(`${escapeRe(s)}(?![\\w.-])`, FOLDS_CASE ? 'i' : ''));
  const leaves = [...new Set(gated.files.map((f) => toPosix(f.file).split('/').pop()))];
  const leaf = new RegExp(`^(?:${leaves.map(escapeRe).join('|')})$`, 'i');
  return { gated, values, names, mention, leaf, lookups: 0 };
}

/** Does free text name a personal or managed layer file, or the directory that holds it? */
function mentionsPersonal(text, personal) {
  const forms = new Set([String(text), String(text).replace(/\\(.)/g, '$1')]);
  for (const form of forms) {
    for (const reading of [form, ...expandKnown(form, personal.values, true)]) {
      const posix = toPosix(reading);
      if (personal.mention.some((re) => re.test(posix))) return true;
    }
  }
  return false;
}

/** Could a path holding a glob or an unknown substitution be the gated path `name`? */
function patternCouldBe(pattern, name) {
  const expansions = expandBraces(pattern);
  if (expansions === null) return true;
  return expansions.some((p) => {
    const text = comparable(path.posix.normalize(p)).replace(/\[[^\]/]*\]/g, '?').replace(new RegExp(`${SUBST}+`, 'g'), SUBST);
    // What stands before the first wildcard is literal: a gated path that does not start with it
    // cannot match, however many wildcards follow.
    const literal = text.search(new RegExp(`[${SUBST}*?]`));
    if (!name.startsWith(literal === -1 ? text : text.slice(0, literal))) return false;
    if ([...text].filter((ch) => ch === SUBST || ch === '*').length > MAX_WILDCARDS) return true;
    let re = '';
    for (const ch of text) re += ch === SUBST ? '.*' : ch === '*' ? '[^/]*' : ch === '?' ? '[^/]' : escapeRe(ch);
    return new RegExp(`^${re}$`).test(name);
  });
}

/** Is the write target a personal or managed layer file, read from directory `cwd` (null: unknown)? */
function personalTarget(target, state, cwd) {
  const personal = state.personal;
  for (const spelled of new Set([toPosix(target), String(target).replace(/\\(.)/g, '$1')])) {
    for (const reading of expandKnown(spelled, personal.values)) {
      const t = withSubst(reading);
      const abs = isAbsolute(t) ? path.posix.normalize(t) : (cwd && isAbsolute(cwd) ? path.posix.normalize(path.posix.join(cwd, t)) : null);
      if (abs === null) {
        // Relative, from a directory the walk could not follow: only the rest of the command can tell.
        if (state.mentionsPersonal && (personal.leaf.test(t.split('/').pop()) || /[*?[{]/.test(t) || t.includes(SUBST))) return true;
        continue;
      }
      if (new RegExp(`[${SUBST}*?[{]`).test(abs)) {
        if (personal.names.some((name) => patternCouldBe(abs, name))) return true;
        continue;
      }
      if (personal.names.includes(comparable(abs))) return true;
      // Past the cap a target is not resolved on disk: it counts as a layer file when the command names one.
      if (personal.lookups >= MAX_REALPATH) { if (state.mentionsPersonal) return true; continue; }
      personal.lookups += 1;
      if (personalLayerHit(abs, personal.gated)) return true;
    }
  }
  return false;
}

/** The working directory as the personal check follows it: `~` and the known variables expanded. */
function changePersonalDir(arg, state) {
  const { values } = state.personal;
  if (arg === undefined || arg === '') { state.pcwd = values.HOME[0] ?? null; return; } // `cd` alone goes home
  const [reading] = expandKnown(toPosix(String(arg).replace(/\\(?=[^\\/])/g, '')), values);
  if (reading === '-' || /[$`~]/.test(reading) || reading.includes(SUBST)) { state.pcwd = null; return; }
  if (!isAbsolute(reading) && !state.pcwd) return;
  const next = resolveAgainst(state.pcwd, reading);
  state.pcwd = next.length > MAX_CWD ? null : next;
}

/** Is the write target `target`, from directory `cwd` (or the tracked one), the switchboard? */
function isProtected(target, state, cwd = state.cwd) {
  if (!target || target === '/dev/null' || /^nul$/i.test(target)) return false;
  if (personalTarget(target, state, cwd === state.cwd ? state.pcwd : cwd)) return true;
  return spellings(target).some((t) => {
    // Built only from a substitution (`$OUT`, `$(…)`): nothing to read but the rest of the command.
    if (pureSubst(t.replace(/\/+$/, ''))) return state.mentionsSwitchboard;
    if (t.includes(SUBST) && state.mentionsSwitchboard) return true;
    if (isAbsolute(t)) return isSwitchboardPath(path.posix.normalize(t)) || realIsSwitchboard(t, state);
    if (cwd === null) {
      // After a `cd` that cannot be followed ($VAR, -, ~, or a path past MAX_CWD).
      return state.cdMentionedFoundry || isSwitchboardPath(path.posix.normalize(t))
        || (!t.includes('/') && (SWITCHBOARD_WORD.test(t) || /[*?[{]/.test(t)));
    }
    const resolved = resolveAgainst(cwd, t);
    if (isSwitchboardPath(resolved)) return true;
    return isAbsolute(resolved) && !resolved.includes(SUBST) && realIsSwitchboard(resolved, state);
  });
}

export function changeDirectory(arg, state) {
  if (arg && /\.f/i.test(arg)) state.cdMentionedFoundry = true;
  if (!arg || arg === '-' || arg.startsWith('~') || /[$`￾]/.test(arg)) { state.cwd = null; return; }
  const a = toPosix(arg.replace(/\\(?=[^\\/])/g, ''));
  if (state.cwd === null && !isAbsolute(a)) return;
  const next = resolveAgainst(state.cwd, a);
  state.cwd = next.length > MAX_CWD ? null : next;
}

/** Where the tracked cwd sits relative to `.foundry`: 'at' it, 'below' it, or null. */
function cwdPlace(state) {
  if (state.cwd === null) return state.cdMentionedFoundry ? 'below' : null;
  const parts = state.cwd.split('/').filter((x) => x && x !== '.');
  const i = parts.findIndex((c) => componentCouldBe(c, '.foundry'));
  if (i === -1) return null;
  return i === parts.length - 1 ? 'at' : 'below';
}

/* ------------------------------------------------------------------ commands */

export const commandName = (w) => path.posix.basename(toPosix(w)).toLowerCase().replace(/\.exe$/, '');
export const isOption = (w) => /^-{1,2}[A-Za-z]/.test(w) || /^\/[A-Za-z]$/.test(w);

/** A segment's words split into redirection targets and the command proper. */
export function parse(ws) {
  const found = [];
  const rest = [];
  for (let i = 0; i < ws.length; i += 1) {
    const w = ws[i];
    if (w.startsWith('<>')) { const t = w.slice(2) || ws[(i += 1)]; if (t) found.push(t); continue; }
    if (w.startsWith('<')) { if (/^<+-?$/.test(w)) i += 1; continue; }
    const m = /^(?:\d*|&)>{1,2}[|!]?(.*)$/.exec(w);
    if (m && w.includes('>')) {
      let t = m[1];
      if (t === '' || t === '&') { t = (t === '&' ? '&' : '') + (ws[i + 1] ?? ''); i += 1; }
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
  while (k < rest.length && (/^[A-Za-z_][\w]*=/.test(rest[k]) || PREFIX.has(commandName(rest[k])))) k += 1;
  const name = commandName(rest[k] || '');
  const args = rest.slice(k + 1);
  const operands = args.filter((a) => !isOption(a) && a !== '--');
  return { name, args, operands, found };
}

/** Values of `opts` in args: `-o x`, `-ox`, `--output x`, `--output=x`. */
export function optionValues(args, opts) {
  const out = [];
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
  let cwd = state.cwd;
  let i = 0;
  while (i < args.length && args[i].startsWith('-')) {
    if (args[i] === '-C' && args[i + 1] !== undefined) {
      const d = toPosix(args[i + 1]);
      cwd = cwd === null && !isAbsolute(d) ? null : resolveAgainst(cwd, d);
      i += 2;
    } else if (args[i] === '-c') i += 2;
    else i += 1;
  }
  const sub = args[i] || '';
  const rest = args.slice(i + 1);
  return { cwd, sub, rest, operands: rest.filter((a) => !isOption(a) && a !== '--') };
}

/** Every (target, cwd) pair a segment names as written. */
export function writeTargets(seg, state) {
  const { name, args, operands, found } = seg;
  const list = found.map((t) => [t]);
  const add = (t, cwd) => list.push(cwd === undefined ? [t] : [t, cwd]);
  if (DEST_LAST.has(name) || name === 'mv') {
    const dirs = optionValues(args, ['-t', '--target-directory']);
    for (const t of dirs) add(t);
    if (DEST_LAST.has(name) && operands.length) add(operands[operands.length - 1]);
    // Into a directory, each source lands at dest/basename(source): `cp -r evil/.foundry .` writes
    // ./.foundry (re-review of e42bd85, R1 boundary), exactly as the -t form does.
    const dest = dirs.length ? dirs[dirs.length - 1] : operands[operands.length - 1];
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
  if (name === 'dd') for (const a of args) if (a.startsWith('of=')) add(a.slice(3));
  if (OUTPUT_OPTION[name]) for (const t of optionValues(args, OUTPUT_OPTION[name])) add(t);
  if (name === 'uniq' && operands.length >= 2) add(operands[1]);
  if (name === 'split' && operands.length >= 2) add(operands[operands.length - 1]);
  if (name === 'cpio' && args.some((a) => /^-[A-Za-z]*p/.test(a) || a === '--pass-through') && operands.length) add(operands[operands.length - 1]);
  const extracts = args.some((a, i) => (i === 0 && /^[A-Za-z]*x[A-Za-z]*$/.test(a)) || /^-[A-Za-z]*x[A-Za-z]*$/.test(a) || a === '--extract' || a === '--get');
  if (name === 'tar' && extracts) {
    const dirs = optionValues(args, ['-C', '--directory']);
    for (const d of dirs) add(d);
    if (!dirs.length) add('.'); // extracting inside .foundry/ itself
    for (const t of operands) add(t, dirs.length ? resolveAgainst(state.cwd, toPosix(dirs[dirs.length - 1])) : undefined);
  }
  if (name === 'unzip') {
    const dirs = optionValues(args, ['-d']);
    for (const d of dirs) add(d);
    if (!dirs.length) add('.');
    for (const t of operands.slice(1)) add(t, dirs.length ? resolveAgainst(state.cwd, toPosix(dirs[0])) : undefined);
  }
  if (name === 'patch') {
    const dirs = optionValues(args, ['-d', '--directory']);
    for (const d of dirs) add(d);
    if (!dirs.length) add('.');
    if (operands.length) add(operands[0], dirs.length ? resolveAgainst(state.cwd, toPosix(dirs[0])) : undefined);
  }
  if (name === 'git') {
    const g = gitParts(args, state);
    if (g.sub === 'mv' && g.operands.length) add(g.operands[g.operands.length - 1], g.cwd);
    // `clean` deletes the untracked paths it is given: `git clean -fdx .foundry` (issue #169).
    const dryRun = g.sub === 'clean' && g.rest.some((a) => a === '--dry-run' || /^-[A-Za-z]*n/.test(a));
    if (['checkout', 'restore', 'rm', 'reset', 'clean'].includes(g.sub) && !dryRun) for (const t of g.operands) add(t, g.cwd);
    // git apply writes the paths inside the patch, below --directory when given.
    if (g.sub === 'apply') {
      // The patch's paths land below the working directory (or --directory): run inside
      // `.foundry/` (`git -C .foundry apply`), it can only write there.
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
    if (args.some((a) => mentionsPersonal(a, state.personal))) return true;
    // Run from inside the global or managed directory, with an argument naming a configuration file.
    if (state.pcwd && state.personal.names.includes(comparable(state.pcwd)) && args.some((a) => SWITCHBOARD_WORD.test(a))) return true;
    const place = cwdPlace(state);
    return (place === 'at' || place === 'below') && args.some((a) => SWITCHBOARD_WORD.test(a) || (place === 'at' && /[*?]/.test(a) && !isOption(a)));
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

// `foundry profile` and `foundry uninstall --apply` write the switchboard themselves. Since the
// re-review of f674d17 (F1c) neither has a trust path: in an initialised project a profile never
// loosens and uninstall refuses while a gate is on, whatever the flags, terminal or environment
// (lib/profile-guard.mjs, bin/foundry.mjs). The CLI is the boundary. The denials below are
// defence in depth only, and are known to miss a CLI reached through a symlink, a variable, a
// glob or an escape; no test may rely on them.
// `foundry.mjs profile`, and the argv-list spelling `'foundry.mjs', 'profile'` of a wrapper.
const FOUNDRY_CLI = /foundry(?:\.mjs)?["']?[\s,"'\]\[]+(?:profile|uninstall)\b/i;
const CLEARS_CLAUDECODE = new RegExp([
  String.raw`\bCLAUDECODE=(?:''|""|(?=[\s;&|)]|$))`, // CLAUDECODE= node …
  String.raw`\bunset\b[^;&|\n]*\bCLAUDECODE\b`,
  String.raw`\b(?:export\s+-n|typeset\s+\+x|declare\s+\+x|unexport|unsetenv)\b[^;&|\n]*\bCLAUDECODE\b`,
  String.raw`\bset\s+-e[a-z]*\s+CLAUDECODE\b`, // fish: set -e CLAUDECODE
  String.raw`(?:-u\s*|--unset[= ])CLAUDECODE\b`,
  String.raw`\benv\b[^;&|\n]*\s(?:-i|--ignore-environment|-)(?=\s)`,
  String.raw`Env:\\?CLAUDECODE\b`,
  String.raw`\$env:CLAUDECODE\s*=`,
  String.raw`delete\s+process\.env\.CLAUDECODE|environ\.pop\(\s*['"]CLAUDECODE`,
].join('|'), 'i');

// A caller-chosen profile, --force (no longer an option; a sign of the old bypass), or a
// pseudo-terminal wrapper of the kind that once satisfied a TTY check.
const LOOSENS_FOUNDRY_CLI = /\bFOUNDRY_PROFILES_DIR\b|(?:^|\s)--force\b|\b(?:script|unbuffer|expect|socat|ptyexec|pexpect|winpty|conpty)\b|\bpty\.(?:spawn|fork|openpty)|node-pty/i;

function clearsClaudeCodeForFoundryCli(text) {
  return FOUNDRY_CLI.test(text) && (CLEARS_CLAUDECODE.test(text) || LOOSENS_FOUNDRY_CLI.test(text));
}

/**
 * @param {string} cmd   the command as the tool received it
 * @param {string} [cwd] the session's working directory (absolute), so a session that already
 *                       ran `cd .foundry` in an earlier call is judged from there
 * @param {{scope?: 'all'|'personal'}} [options] "all": every configuration file, in and outside
 *                       the project. "personal": only the layers one person owns (the local, the
 *                       global and the managed file), for a project that never ran `foundry init`,
 *                       whose team files stay ungated.
 */
/**
 * `governing`: the project directories whose `.foundry/` governs the session (gatePolicy's chain).
 * Removing or renaming one of them, or a directory above it, is a write (removesContainer).
 */
export function writesSwitchboard(cmd, cwd = '', { scope = 'all', governing = [] } = {}) {
  const text = String(cmd);
  ACTIVE = scope === 'personal' ? { files: [LOCAL_FILE], dir: false } : EVERYTHING;
  try {
    if (scope !== 'personal' && clearsClaudeCodeForFoundryCli(text)) return true;
    const personal = personalContext();
    // Either reading of the quotes that finds a write is a write.
    const outer = { governing: scope === 'personal' ? [] : governing.filter((d) => typeof d === 'string' && d) };
    return quoteReadings(text).some((reading) => readingWritesSwitchboard(text, cwd, reading, personal, outer));
  } finally {
    ACTIVE = EVERYTHING;
  }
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

/* --------------------------------------------------- directories above a layer file (#183) */

const REMOVES = new Set(['rm', 'rmdir', 'rd', 'remove-item', 'ri', 'del', 'erase']);
const MOVES = new Set(['mv', 'move-item', 'mi', 'move', 'rename-item', 'ren', 'rni']);
const RECURSIVE = /^-[A-Za-z]*[rR]|^--recursive$|^-rec|^\/s$/i;
const FIND_REMOVES_ALL = new Set(['-delete', '-depth', '-d']);

/** A path without its trailing slashes, `/` staying `/`. */
const trimmed = (p) => p.replace(/\/+$/, '') || '/';

/**
 * The directories whose removal or renaming takes a layer file with it: each governing project
 * directory (the one that holds `.foundry/`) and every directory above it, and every directory
 * above a global or managed file that exists. Removing `.foundry/` or the global `foundry/`
 * directory itself is already a write to the file (isProtected); this is the level above, which
 * issue #183 found open: `rm -rf ~/.config`, `mv ../project ../gone`.
 */
function containerDirs(state) {
  if (state.personal.containers) return state.personal.containers;
  const out = new Set();
  const add = (dir) => {
    out.add(comparable(dir));
    try { out.add(comparable(toPosix(fs.realpathSync.native(dir)))); } catch { /* not there: the spelling alone */ }
  };
  const above = (p) => {
    for (let d = path.posix.dirname(trimmed(toPosix(p))); d && d !== '.'; d = path.posix.dirname(d)) {
      add(d);
      if (d === '/' || !d.includes('/') || /^[A-Za-z]:\/?$/.test(d)) break;
    }
  };
  for (const f of state.personal.gated.files) {
    let there = false;
    try { there = fs.existsSync(f.file); } catch { there = false; }
    if (there) above(f.file);
  }
  for (const dir of state.governing) { add(trimmed(toPosix(dir))); above(dir); }
  state.personal.containers = out;
  return out;
}

/** The operands a command removes or renames as whole directories. */
function removedOperands(seg) {
  const { name, args, operands } = seg;
  if (REMOVES.has(name)) return args.some((a) => RECURSIVE.test(a)) ? operands : [];
  if (MOVES.has(name)) {
    const dirs = optionValues(args, ['-t', '--target-directory']);
    return dirs.length ? operands.filter((o) => !dirs.includes(o)) : operands.slice(0, -1);
  }
  if (name === 'find') {
    // Only `find DIR… -delete` with nothing that selects: with a test, the directory itself stays.
    const start = [];
    let k = 0;
    while (k < args.length && !args[k].startsWith('-')) { start.push(args[k]); k += 1; }
    const rest = args.slice(k);
    return rest.includes('-delete') && rest.every((a) => FIND_REMOVES_ALL.has(a)) ? start : [];
  }
  return [];
}

function removesContainer(seg, state) {
  const operands = removedOperands(seg);
  if (!operands.length) return false;
  const containers = containerDirs(state);
  if (!containers.size) return false;
  const base = state.pcwd ?? state.cwd;
  for (const operand of operands) {
    // `$PWD` and `$(pwd)` are the directory the walk is in; any other variable is not followed.
    const word = toPosix(String(operand)).replace(/\$\{PWD\}|\$PWD(?![A-Za-z0-9_])|\$\(pwd\)|`pwd`/g, () => base ?? SUBST);
    for (const reading of expandKnown(word, state.personal.values)) {
      const t = withSubst(reading);
      if (t.includes(SUBST) || /[$`]/.test(t)) continue;
      const abs = isAbsolute(t) ? path.posix.normalize(t) : (base && isAbsolute(base) ? path.posix.normalize(path.posix.join(base, t)) : null);
      if (abs === null) continue;
      const place = trimmed(abs);
      if (/[*?[{]/.test(place)) {
        const leaf = place.split('/').pop();
        // An unquoted `*` does not match a name that starts with a dot.
        for (const c of containers) if (!(c.split('/').pop().startsWith('.') && !leaf.startsWith('.')) && patternCouldBe(place, c)) return true;
        continue;
      }
      if (containers.has(comparable(place))) return true;
      try { if (containers.has(comparable(toPosix(fs.realpathSync.native(place))))) return true; } catch { /* not there */ }
    }
  }
  return false;
}

function readingWritesSwitchboard(text, cwd, reading, personal, outer = null) {
  const start = cwd ? toPosix(cwd) : '';
  const { segments, dqSubst } = tokenize(text, reading);
  const mentionsPersonalFile = mentionsPersonal(text, personal) || segments.some((ws) => ws.some((w) => mentionsPersonal(w, personal)));
  const state = {
    cwd: start.length > MAX_CWD ? null : start,
    // The same walk with `~` and the known variables expanded, for the layers outside the project.
    pcwd: start && start.length <= MAX_CWD && isAbsolute(start) ? start : null,
    cdMentionedFoundry: false,
    real: new Map(),
    personal,
    governing: outer?.governing ?? [],
    mentionsPersonal: mentionsPersonalFile || Boolean(outer?.mentionsPersonal),
    mentionsSwitchboard: mentionsPersonalFile || Boolean(outer?.mentionsSwitchboard) || namesSwitchboard(text) || segments.some((ws) => ws.some(namesSwitchboard)),
  };
  // A command substitution inside double quotes is one word to the tokenizer. It used to make
  // any command that names a configuration file a write (issue #230: `cat "$(echo FILE)"` was
  // denied). Its body is now read as a command of its own, and the outer command is read with
  // the substitution as an unknown: a target made of it is still a write, and so is a command
  // word made of it, or text handed to something that executes it. What cannot be read stays a write.
  let quoted = null;
  if (dqSubst && state.mentionsSwitchboard) {
    const depth = outer?.depth ?? 0;
    quoted = depth >= MAX_SUBST_DEPTH ? null : quotedSubstitutions(text);
    if (quoted === null) return true;
    const inner = { mentionsPersonal: state.mentionsPersonal, mentionsSwitchboard: state.mentionsSwitchboard, depth: depth + 1, governing: state.governing };
    if (quoted.some((body) => quoteReadings(body).some((r) => readingWritesSwitchboard(body, cwd, r, personal, inner)))) return true;
  }
  for (const ws of segments) {
    const seg = parse(ws);
    if (quoted) {
      // The body ran from the directory the command started in: after a `cd` that is not known.
      if (CD.has(seg.name)) return true;
      // The command word itself comes from a substitution (`"$(echo tee)" FILE`). A lone `)` is
      // what the tokenizer leaves of a substitution nested in another one's quotes, not a command.
      if (/[$`]/.test(seg.name) || (seg.name.length > 1 && seg.name.endsWith(')')) || seg.name.includes(SUBST)) return true;
      // A write target that is, or holds, a substitution: where it lands cannot be read.
      if (writeTargets(seg, state).some(([t]) => HAS_SUBSTITUTION.test(String(t)))) return true;
      if (EXECUTES.has(seg.name) && seg.args.some((a) => HAS_SUBSTITUTION.test(a))) return true;
    }
    if (removesContainer(seg, state)) return true;
    if (CD.has(seg.name)) { changeDirectory(seg.operands[0], state); changePersonalDir(seg.operands[0], state); }
    if (writeTargets(seg, state).some(([t, c]) => isProtected(t, state, c === undefined ? state.cwd : c))) return true;
    if (linksSwitchboard(seg, state)) return true;
    if (opaqueWrite(seg, state)) return true;
  }
  return false;
}
