/**
 * Which files does a shell command write, judged against the configuration LAYERS (ROADMAP M95): the local file, the
 * global and the managed file, the session records, and the directories above them.
 *
 * lib/switchboard-write.mjs is the rule for the files of a project's state folder, and it stands on its own: guard-bash
 * asks it first and refuses what it refuses. This walk follows the same commands with the paths outside the project in
 * mind, and with `scope: "personal"` it judges a project that never ran `emberdoor init`, whose team files stay ungated.
 * lib/layer-command.mjs asks it, together with the opposite question (what is not known to only read).
 *
 * What a command writes is read by writeTargets() of lib/switchboard-write.mjs, so both rules know the same writers.
 * Linear in the command's length; at most MAX_LOOKUPS targets touch the disk. Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import {
  LOCAL_FILE, SWITCHBOARD_FILE_NAMES, comparable, gatedLayerFiles, homeDirs, landing, personalLayerHit,
} from './config-layers.mjs';
import { foldName } from './fold-name.mjs';
import { step } from './judge-budget.mjs';
import { onlyPrints } from './read-only-commands.mjs';
import { newPlaces } from './real-place.mjs';
import {
  QUOTED_GT, SUBST, commandName, expandBraces, isAbsolute, isOption, optionValues, parse, quoteReadings, toPosix, tokenize, withSubst, withoutArithmetic,
} from './shell-tokens.mjs';
import {
  CD, DIR_HINT, INTERPRETERS, MAX_CWD, SHELL_PROGRAMS, SWITCHBOARD_WORD, WRITERS, changeDirectory, componentCouldBe, couldBeStateDir, cwdPlace, namesSwitchboard,
  pureSubst, resolveAgainst, spellings, withoutPropertyAccess, writeTargets,
} from './switchboard-write.mjs';

/** Targets one command may have looked up on disk. Past it a target counts as a layer file. */
const MAX_LOOKUPS = 64;
/** What a path can be: every configuration file and the folder itself, or in a project without `init` the local file only. */
const EVERYTHING = Object.freeze({ files: SWITCHBOARD_FILE_NAMES, dir: true });
const LOCAL_ONLY = Object.freeze({ files: Object.freeze([LOCAL_FILE]), dir: false });

/** Is a normalised posix path a state folder itself, or one of the judged files directly in it? */
function isLayerPath(p, { files, dir }) {
  const parts = p.split('/').filter((x) => x && x !== '.');
  const last = parts.at(-1);
  if (last === undefined) return false;
  if (dir && !pureSubst(last) && couldBeStateDir(last)) return true;
  return parts.length >= 2 && couldBeStateDir(parts.at(-2)) && files.some((f) => componentCouldBe(last, f));
}

/** Does free text name one of the judged files? */
function namesLayer(text, judged) {
  if (judged.dir) return namesSwitchboard(text);
  step(String(text).length);
  return String(text).split(/[\s'"`,;()=+<>|&:]+/).some((raw) => DIR_HINT.test(raw) && spellings(raw).some((t) => isLayerPath(path.posix.normalize(t), judged)));
}

/* ------------------------------------------------------------------ layers outside the project */

// The global and the managed configuration file live outside every project (lib/config-layers.mjs),
// so no `.emberdoor` component marks them. A command reaches them by an absolute path, by `~`, by a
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
export function personalContext() {
  const gated = gatedLayerFiles();
  const absolute = (v) => (typeof v === 'string' && path.isAbsolute(v) ? [toPosix(v)] : []);
  const homes = homeDirs().map(toPosix);
  const values = { HOME: homes, USERPROFILE: homes, XDG_CONFIG_HOME: absolute(process.env.XDG_CONFIG_HOME), APPDATA: absolute(process.env.APPDATA) };
  const places = [...gated.files.map((f) => f.file), ...gated.dirs, ...gated.records];
  const seen = newPlaces();
  const names = [...new Set(places.flatMap((f) => [comparable(f), comparable(landing(f, seen))]))];
  // `.config/emberdoor` and the like: how code that builds the path from the home directory spells it.
  const tails = names.flatMap((n) => homes.map(comparable).filter((h) => n.startsWith(`${h}/`)).map((h) => n.slice(h.length + 1)));
  const mention = [...new Set([...names, ...tails])].map((s) => new RegExp(`${escapeRe(s)}(?![\\w.-])`));
  const leaves = [...new Set(gated.files.map((f) => toPosix(f.file).split('/').pop()))];
  const leaf = new RegExp(`^(?:${leaves.map(escapeRe).join('|')})$`, 'i');
  return { gated, values, names, mention, leaf, lookups: 0 };
}

/** Does free text name a personal or managed layer file, or the directory that holds it? */
export function mentionsPersonal(text, personal) {
  const forms = new Set([String(text), String(text).replace(/\\(.)/g, '$1')]);
  for (const form of forms) {
    for (const reading of [form, ...expandKnown(form, personal.values, true)]) {
      const posix = foldName(toPosix(reading));
      if (personal.mention.some((re) => re.test(posix))) return true;
    }
  }
  return false;
}

/** Could a path holding a glob or an unknown substitution be the gated path `name`? */
export function patternCouldBe(pattern, name) {
  const expansions = expandBraces(pattern);
  // Too many to write out. What stands before the first list is in each of them, unless one climbs with `..`.
  if (expansions === null) return pattern.includes('..') || name.startsWith(comparable(pattern.slice(0, pattern.search(new RegExp(`[${SUBST}*?[{\\\\]`)))));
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
      if (personal.lookups >= MAX_LOOKUPS) { if (state.mentionsPersonal) return true; continue; }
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

/** Is the write target `target`, from directory `cwd` (or the tracked one), a layer file? */
function isProtected(target, state, cwd = state.cwd) {
  if (!target || target === '/dev/null' || /^nul$/i.test(target)) return false;
  if (personalTarget(target, state, cwd === state.cwd ? state.pcwd : cwd)) return true;
  const lands = (t) => {
    if (!state.real.has(t)) {
      if (state.real.size >= MAX_LOOKUPS) return true;
      state.real.set(t, isLayerPath(toPosix(landing(t)), state.judged));
    }
    return state.real.get(t);
  };
  return spellings(target).some((t) => {
    // Built only from a substitution (`$OUT`, `$(…)`): nothing to read but the rest of the command.
    if (pureSubst(t.replace(/\/+$/, ''))) return state.mentionsLayer;
    if (t.includes(SUBST) && state.mentionsLayer) return true;
    if (isAbsolute(t)) return isLayerPath(path.posix.normalize(t), state.judged) || lands(t);
    if (cwd === null) {
      // After a `cd` that cannot be followed ($VAR, -, ~, or a path past MAX_CWD).
      return state.cdMentionedEmberdoor || isLayerPath(path.posix.normalize(t), state.judged)
        || (!t.includes('/') && (SWITCHBOARD_WORD.test(foldName(t)) || /[*?[{]/.test(t)));
    }
    const resolved = resolveAgainst(cwd, t);
    if (isLayerPath(resolved, state.judged)) return true;
    return isAbsolute(resolved) && !resolved.includes(SUBST) && lands(resolved);
  });
}

/* ------------------------------------------------------------------ commands */

/** `ln SRC… DEST` makes a second name for SRC: a link to a layer file is a write path to it. */
function linksLayer(seg, state) {
  if (seg.name !== 'ln') return false;
  const explicitDir = optionValues(seg.args, ['-t', '--target-directory']).length > 0;
  const sources = explicitDir ? seg.operands : seg.operands.slice(0, -1);
  return sources.some((s) => isProtected(s, state));
}

/** Commands whose write targets are not on the command line. */
function opaqueWrite({ name, args, operands }, state) {
  if (INTERPRETERS.has(name)) {
    const fromStdin = !operands.length || operands[0] === '-';
    if (fromStdin && state.mentionsLayer) return true;
    if (args.some((a) => namesLayer(SHELL_PROGRAMS.has(name) ? a : withoutPropertyAccess(a), state.judged))) return true;
    if (args.some((a) => mentionsPersonal(a, state.personal))) return true;
    // Run from inside the global or managed directory, with an argument naming a configuration file.
    if (state.pcwd && state.personal.names.includes(comparable(state.pcwd)) && args.some((a) => SWITCHBOARD_WORD.test(foldName(a)))) return true;
    const place = cwdPlace(state);
    return (place === 'at' || place === 'below') && args.some((a) => SWITCHBOARD_WORD.test(foldName(a)) || (place === 'at' && /[*?]/.test(a) && !isOption(a)));
  }
  if (!state.mentionsLayer) return false;
  if (name === 'find') return args.some((a) => /^-(exec|execdir|ok|okdir|delete|fprint|fprint0|fprintf|fls)$/.test(a));
  if (name === 'awk' || name === 'gawk') return args.some((a) => a.includes(QUOTED_GT) || /system\s*\(|^-i$|inplace/.test(a));
  if (name === 'xargs') {
    const inner = args.find((a) => !isOption(a));
    return Boolean(inner) && WRITERS.has(commandName(inner));
  }
  return false;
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
 * directory (the one that holds `.emberdoor/`) and every directory above it, and every directory
 * above a global or managed file that exists. Removing `.emberdoor/` or the global `emberdoor/`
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
  if (/^(?:trash|trash-put|rmtrash)$/.test(name)) return operands;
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

export function removesContainer(seg, state) {
  const operands = removedOperands(seg);
  if (!operands.length) return false;
  const containers = containerDirs(state);
  if (!containers.size) return false;
  const base = state.pcwd ?? state.cwd;
  // Each word once: the same word has the same answer, and asking may mean a look at the disk.
  for (const operand of new Set(operands)) {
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

/** The written words, each `[word, directory]` once. No directory and one called `undefined` are two. */
export const eachOnce = (targets) => [...new Map(targets.map((t) => [JSON.stringify([t[0], typeof t[1], t[1]]), t])).values()];

/**
 * @param {string} cmd   the command as the tool received it
 * @param {string} [cwd] the session's working directory (absolute)
 * @param {{scope?: 'all'|'personal', governing?: string[], personal?: object}} [options] "all": every configuration file, in and outside
 *        the project. "personal": only the layers one person owns (the local, the global and the managed file), for a
 *        project that never ran `emberdoor init`. `governing`: the project directories whose state folder governs the
 *        session; removing or renaming one of them, or a directory above it, is a write (removesContainer).
 *        `personal`: a personalContext() of the same moment, when the caller has one.
 */
export function writesLayerTarget(cmd, cwd = '', { scope = 'all', governing = [], personal: known = null } = {}) {
  const text = withoutArithmetic(cmd);
  const personal = known ? { ...known, lookups: 0 } : personalContext();
  const judged = scope === 'personal' ? LOCAL_ONLY : EVERYTHING;
  const around = scope === 'personal' ? [] : governing.filter((d) => typeof d === 'string' && d);
  // Either reading of the quotes that finds a write is a write.
  return quoteReadings(text).some((reading) => readingWrites(text, cwd, { ...reading, names: true }, { personal, judged, governing: around }));
}

function readingWrites(text, cwd, reading, { personal, judged, governing }) {
  const start = cwd ? toPosix(cwd) : '';
  const { segments, dqSubst } = tokenize(text, reading);
  const mentionsPersonalFile = mentionsPersonal(text, personal) || [...new Set(segments.flat())].some((w) => mentionsPersonal(w, personal));
  const state = {
    cwd: start.length > MAX_CWD ? null : start,
    // The same walk with `~` and the known variables expanded, for the layers outside the project.
    pcwd: start && start.length <= MAX_CWD && isAbsolute(start) ? start : null,
    cdMentionedEmberdoor: false,
    real: new Map(),
    personal,
    judged,
    governing,
    mentionsPersonal: mentionsPersonalFile,
    mentionsLayer: mentionsPersonalFile || namesLayer(text, judged) || segments.some((ws) => ws.some((w) => namesLayer(w, judged))),
  };
  // A command substitution inside double quotes is one word to the tokenizer, and what it prints can be an option as
  // well as a name. Beside a configuration file it passes only where the whole text is proven to do nothing but print.
  if (dqSubst && state.mentionsLayer && !onlyPrints(text)) return true;
  for (const ws of segments) {
    const seg = parse(ws);
    if (removesContainer(seg, state)) return true;
    if (CD.has(seg.name)) { changeDirectory(seg.operands[0], state); changePersonalDir(seg.operands[0], state); }
    if (eachOnce(writeTargets(seg, state)).some(([t, c]) => isProtected(t, state, c === undefined ? state.cwd : c))) return true;
    if (linksLayer(seg, state)) return true;
    if (opaqueWrite(seg, state)) return true;
  }
  return false;
}
