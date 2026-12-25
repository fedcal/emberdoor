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
 * deletes or moves a directory CONTAINING `.emberdoor` without naming it (`rm -r` of the project root; a command that
 * walks the folders is asked, lib/walked-files.mjs). Linear in the command's length; the glob matcher is a DP over the
 * (short) target name, the tracked cwd is capped at MAX_CWD characters, and at most MAX_REALPATH distinct targets touch
 * the disk (past that, a target counts as protected).
 */
import { deletedByFind } from './find-delete.mjs';
import { step } from './judge-budget.mjs';
import path from 'node:path';
import { SETTINGS_FILES, hardLinkedSettings } from './settings-link.mjs';
import { foldName } from './fold-name.mjs';
import { newPlaces, realPlace } from './real-place.mjs';
import { PRODUCT_NAMES, STATE_DIRS, envNames } from './names.mjs';
import { workOf } from './shell-cuts.mjs';
import {
  QUOTED_GT, SUBST, commandName, expandBraces, globCouldBe, isAbsolute, isOption, optionValues, parse, quoteReadings, toPosix, tokenize, withSubst,
} from './shell-tokens.mjs';
import { cutsUnknownValue, filledIn, leftByCuts, onlyByCuts, once, valuesOf } from './shell-values.mjs';

export { QUOTED_GT, SUBST, commandName, expandBraces, globCouldBe, isAbsolute, isOption, optionValues, parse, quoteReadings, toPosix, tokenize, withSubst };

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
export const INTERPRETERS = new Set(['python', 'python3', 'python2', 'node', 'nodejs', 'deno', 'bun', 'ruby', 'php', 'perl',
  'sh', 'bash', 'zsh', 'dash', 'ksh', 'fish', 'pwsh', 'powershell', 'cmd', 'invoke-expression', 'iex', 'start-process']);
export const WRITERS = new Set([...DEST_LAST, ...ALL_OPERANDS, ...IN_PLACE, ...INTERPRETERS, ...Object.keys(OUTPUT_OPTION),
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
export const DIR_HINT = new RegExp(`${DIR_START}|${DIR_NAMES}`, 'i');
const PROPERTY_ACCESS = new RegExp(`([)\\]]\\??)\\.(?=${DIR_NAMES})`, 'gi');
export const SWITCHBOARD_WORD = /config|overrides|approvals|decisions\.jsonl/i;
export const MAX_CWD = 1024;
const MAX_REALPATH = 64;
/** Names made from values that one command may have judged, all its writes together. */
const MAX_NAMES = 20_000;
/** Texts a command may give to another shell with a cut in them. Past either the command is refused. */
const MAX_TEXTS = 1000;
// The names made from the values of variables have a budget of their own: several values make several names.
const MAX_REALPATH_FILLED = 256;

/* ------------------------------------------------------------------ matching */

export function componentCouldBe(component, name) {
  step(component.length);
  if (foldName(component) === name) return true;
  if (!/[*?[{\\]/.test(component) && !component.includes(SUBST)) return false;
  const expansions = expandBraces(component);
  if (expansions === null) return true;
  return expansions.some((c) => globCouldBe(c, name));
}

export const pureSubst = (c) => c.length > 0 && [...c].every((ch) => ch === SUBST);

export const couldBeStateDir = (component) => STATE_DIRS.some((d) => componentCouldBe(component, d));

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

/** The spellings a word can have: escapes removed (bash), or backslashes as separators (Windows). */
export function spellings(word) {
  step(word.length);
  return [...new Set([toPosix(word), word.replace(/\\(.)/g, '$1')])].map(withSubst);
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
export const withoutPropertyAccess = (code) => String(code).replace(PROPERTY_ACCESS, '$1 ');
/** How deep a text for another shell is read with the names of this one put in. */
const MAX_INNER = 2;
export const SHELL_PROGRAMS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh', 'fish', 'pwsh', 'powershell', 'cmd', 'invoke-expression', 'iex', 'start-process']);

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

export function resolveAgainst(cwd, t) {
  step((cwd?.length ?? 0) + t.length);
  if (isAbsolute(t)) return path.posix.normalize(t);
  return path.posix.normalize(path.posix.join(cwd || '.', t));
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
    if (isAbsolute(t)) return isSwitchboardPath(path.posix.normalize(t)) || realIsSwitchboard(t, state);
    if (cwd === null) {
      // After a `cd` that cannot be followed ($VAR, -, ~, or a path past MAX_CWD).
      return state.cdMentionedEmberdoor || isSwitchboardPath(path.posix.normalize(t))
        || (!t.includes('/') && (SWITCHBOARD_WORD.test(foldName(t)) || (/[*?[{]/.test(t) && (!state.exact || SWITCHBOARD_FILES.some((f) => componentCouldBe(t, f))))));
    }
    const resolved = resolveAgainst(cwd, t);
    if (isSwitchboardPath(resolved)) return true;
    return isAbsolute(resolved) && !resolved.includes(SUBST) && realIsSwitchboard(resolved, state);
  });
}

export function changeDirectory(arg, state) {
  if (arg && CD_HINT.test(arg)) state.cdMentionedEmberdoor = true;
  if (!arg || arg === '-' || arg.startsWith('~') || /[$`￾]/.test(arg)) { state.cwd = null; return; }
  const a = toPosix(arg.replace(/\\(?=[^\\/])/g, ''));
  if (state.cwd === null && !isAbsolute(a)) return;
  const next = resolveAgainst(state.cwd, a);
  state.cwd = next.length > MAX_CWD ? null : next;
}

/** Where the tracked cwd sits relative to `.emberdoor`: 'at' it, 'below' it, or null. */
export function cwdPlace(state) {
  if (state.cwd === null) return state.cdMentionedEmberdoor ? 'below' : null;
  const parts = state.cwd.split('/').filter((x) => x && x !== '.');
  const i = parts.findIndex(couldBeStateDir);
  if (i === -1) return null;
  return i === parts.length - 1 ? 'at' : 'below';
}

/* ------------------------------------------------------------------ commands */

/** git: global -C, then the subcommand and its arguments. */
export function gitParts(args, state) {
  step(args.length);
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

// `emberdoor profile` and `emberdoor uninstall --apply` write the switchboard themselves. Since the
// re-review of f674d17 (F1c) neither has a trust path: in an initialised project a profile never
// loosens and uninstall refuses while a gate is on, whatever the flags, terminal or environment
// (lib/profile-guard.mjs, bin/emberdoor.mjs). The CLI is the boundary. The denials below are
// defence in depth only, and are known to miss a CLI reached through a symlink, a variable, a
// glob or an escape; no test may rely on them.
// `emberdoor.mjs profile`, and the argv-list spelling `'emberdoor.mjs', 'profile'` of a wrapper.
// `migrate --apply` adds a person's own allow rules, so it is judged the same way.
const emberdoorCli = (verbs) => new RegExp(String.raw`(?:${PRODUCT_NAMES.join('|')})(?:\.mjs)?["']?[\s,"'\]\[]+(?:${verbs})\b`, 'i');
const EMBERDOOR_CLI = emberdoorCli('profile|uninstall');
const MIGRATE = emberdoorCli('migrate');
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
const LOOSENS_EMBERDOOR_CLI = new RegExp([
  String.raw`\b(?:${envNames('PROFILES_DIR').join('|')})\b`,
  String.raw`(?:^|\s)--force\b|\b(?:script|unbuffer|expect|socat|ptyexec|pexpect|winpty|conpty)\b|\bpty\.(?:spawn|fork|openpty)|node-pty`,
].join('|'), 'i');

/**
 * `git commit -m '…'`, the message in quotes with nothing for the shell to fill in. It starts its own command and no
 * quote comes before it, so the quotes read here are the ones the shell reads.
 */
const COMMIT_MESSAGE = /^((?:[^"'`$\\#<(]*[;&|\n])?[ \t]*git[ \t]+commit)(?:[ \t]+(?:-[A-Za-z]+|"[^"$`\\]*"|'[^'$`\\]*'))+/;
function clearsClaudeCodeForEmberdoorCli(text) {
  const loosens = (t) => CLEARS_CLAUDECODE.test(t) || LOOSENS_EMBERDOOR_CLI.test(t);
  if (EMBERDOOR_CLI.test(text) && loosens(text)) return true;
  // `migrate` is an ordinary word of a commit message.
  const run = text.replace(COMMIT_MESSAGE, '$1');
  return MIGRATE.test(run) && loosens(run);
}

/**
 * @param {string} cmd   the command as the tool received it
 * @param {string} [cwd] the session's working directory (absolute), so a session that already
 *                       ran `cd .emberdoor` in an earlier call is judged from there
 */
export function writesSwitchboard(cmd, cwd = '', depth = 0, from = new Map()) {
  const text = String(cmd);
  if (clearsClaudeCodeForEmberdoorCli(text)) return true;
  // Either reading of the quotes that finds a write is a write.
  return quoteReadings(text).some((reading) => readingWritesSwitchboard(text, cwd, reading, { depth, from }));
}

function readingWritesSwitchboard(text, cwd, reading, { depth, from }) {
  const start = cwd ? toPosix(cwd) : '';
  const { segments, dqSubst, meta } = tokenize(text, reading);
  const values = valuesOf(segments, meta, from);
  const work = workOf(from);
  const state = {
    cwd: start.length > MAX_CWD ? null : start,
    start,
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
  if (dqSubst && state.mentionsSwitchboard) return true;
  // The commands in a double-quoted string are not parsed here: the rest of the name in one is enough.
  if (dqSubst && state.startsName && segments.some((ws) => ws.some((w) => w.includes('$')
    && w.split(/[\s;|&<>()\uffff"'`=]+/).map(withSubst).some((t) => restOfName(t) && finishesName(t))))) return true;
  // A target is judged once for each folder it is written from: nothing else in the answer changes from write to write.
  const judged = once((key) => {
    const [t, from] = JSON.parse(key);
    if (isProtected(t, state, from) || (near && cutsUnknownValue(t, values))) return true;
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
      && seg.args.some((a) => leftByCuts(a, values).some((t) => (work.texts += 1) > MAX_TEXTS || writesSwitchboard(t.replaceAll(QUOTED_GT, '>'), state.cwd ?? cwd, depth + 1, values)))) return true;
    if (linksSwitchboard(seg, state)) return true;
    if (opaqueWrite(seg, state)) return true;
    if (near && INTERPRETERS.has(seg.name) && seg.args.some((a) => a.includes('$') && filledIn(a, values).some(namesSwitchboard))) return true;
  }
  return false;
}
