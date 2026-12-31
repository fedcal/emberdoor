/**
 * May this shell command write a configuration layer file? (ROADMAP M95; security review of
 * 2026-12-17, findings F1, F2, F3, F5, F11, F13.)
 *
 * lib/switchboard-write.mjs and lib/layer-targets.mjs look for the writes they know. Listing writers cannot converge, so
 * this module asks the opposite question. A command that TOUCHES a layer is denied
 * unless what it runs is known to only read (lib/read-only-commands.mjs), or is a writer whose
 * targets are on the command line and none of them is a layer. A command touches a layer when:
 *
 *  - one of its words is a layer file, the directory that holds one or a session record, as
 *    written, through a link, or inside a longer text (`eval "…"`, `osascript -e '…'`);
 *  - it runs in a directory that could be a layer directory. The walk keeps the SET of directories
 *    the command could be in: a `cd` that may have failed, ran in a pipeline or sits in a loop adds
 *    a directory, it does not replace one;
 *  - it receives a layer's NAME from another command (`echo FILE | xargs cp e`, `read f <<< FILE`).
 *    The CONTENT of a layer file is not its name: `cat FILE | python3 -c …` is a read.
 *
 * The team's own files (config.json and the others beside it) have a closed list of their own, newer
 * and finer than this one: lib/switchboard-write.mjs with the proof of lib/switchboard-reads.mjs. For
 * them this module adds only what that rule does not read: what git, a copy, an archive or a patch
 * puts in place, and the removal of a directory above them.
 *
 * Variables assigned in the same command and \`\${VAR:-default}\` are expanded first. What a copy,
 * an archive or a patch holds is read from the disk (lib/bulk-contents.mjs).
 *
 * Not covered, as for every rule that reads a command line: a script file, a Makefile, a program
 * that builds the path itself, an archive or a copy whose content cannot be read here. Those are
 * what the session record of lib/layer-session.mjs is for.
 *
 * Linear in the command's length, with the sets, the expansions and the disk lookups capped.
 * Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';
import { GLOBAL_DIR, LOCAL_FILE, RECORDS_DIR, SWITCHBOARD_FILE_NAMES, comparable, hardLinkedSwitchboard, identity, landing, personalLayerHit } from './config-layers.mjs';
import { foldName, plainLetters } from './fold-name.mjs';
import { readShell } from './shell-plain-reading.mjs';
import { archivePlaces, bulkOf, copyPlaces, patchPlaces } from './bulk-contents.mjs';
import { BODY_MARK, splitHeredocs, withoutMessages, withoutStoredText } from './layer-text.mjs';
import { gitSteps } from './git-steps.mjs';
import { changesNothing } from './git-worlds.mjs';
import { findReaches, withoutFindExclusions } from './find-removals.mjs';
import { riskyVariable } from './program-environment.mjs';
import { PLAIN_READERS, onlyAsksAbout, producesNames, readsOnly } from './read-only-commands.mjs';
import { applyOperator, printfText } from './shell-parameter.mjs';
import {
  SUBST, QUOTED_GT, commandName, isAbsolute, isOption, parse, quoteReadings, quotedSubstitutions, looseSubstitutions, pwshCopyTargets, tarFile, withoutArithmetic, toPosix, tokenize, withSubst, withoutExclusions,
} from './shell-tokens.mjs';
import {
  CD, DIR_HINT, INTERPRETERS, SHELL_PROGRAMS, componentCouldBe, gitParts, namesSwitchboard, pureSubst, withoutPropertyAccess, writeTargets,
} from './switchboard-write.mjs';
import { mentionsPersonal, patternCouldBe, personalContext, removesContainer, writesLayerTarget } from './layer-targets.mjs';
import { step, stepDisk } from './judge-budget.mjs';
import { PRODUCT_NAMES, STATE_DIRS } from './names.mjs';

const LOCAL_NAMED = new RegExp(LOCAL_FILE.replaceAll('.', '\\.'), 'i');
/** The product under any of its names: a word that can hold the name of a state folder. */
const PRODUCT = new RegExp(PRODUCT_NAMES.join('|'), 'i');
const IN_GLOBAL_DIR = new RegExp(`${GLOBAL_DIR}/[^/]`, 'i');
const IN_RECORDS = new RegExp(`(?:^|/)${GLOBAL_DIR}/+${RECORDS_DIR}(?:/|$)`, 'i');
/** `-o.emberdoor/config.json`: a path glued to a short option. */
const GLUED_PATH = new RegExp(`^-[A-Za-z0-9]*?((?:\\.{0,2}/|~|${STATE_DIRS.map((d) => d.replace('.', '\\.')).join('|')}|config|overrides|approvals|decisions).*)$`, 'i');
const MAX_DIRS = 32;
const MAX_FORMS = 32;
const MAX_ROUNDS = 8;
/** Words looked up on disk. A command past it is denied, like one past MAX_COMPARISONS. The budget of the gate counts them too. */
const MAX_LOOKUPS = 30_000;
const MAX_DEPTH = 6;
/** `${a#$b}`: how deep one parameter is read inside another. */
const MAX_NESTED = 3;
const UNKNOWN_DIR = SUBST;
/** Paths compared for one command. Past it the command is denied: a hook that times out blocks nothing. */
const MAX_COMPARISONS = 40_000;
/** No file system opens a longer path, so there is nothing to look up. */
const MAX_PATH = 4096;
class TooMuchToCheck extends Error {}
/** writesLayer()'s answer when the command names more paths than it may compare: the caller denies. */
export const UNCHECKED = 'unchecked';
/** writesLayer()'s answer when only what git, a patch or an index would do to a layer is in doubt: the caller asks a person. */
export const ASK = 'ask';

/* ------------------------------------------------------------------ is a path a layer? */

/** What a command is judged against: built once per command, shared by its nested commands. */
function layerContext({ cwd, scope, governing, personal }) {
  const all = scope !== 'personal';
  const start = cwd && isAbsolute(toPosix(cwd)) ? path.posix.normalize(toPosix(cwd)) : null;
  // Where a copy into a directory can put a layer file: the governing projects, the directory the
  // session is in and its repository.
  const roots = new Set(governing.map(toPosix));
  if (start) {
    roots.add(start);
    for (let d = start; ; d = path.posix.dirname(d)) {
      if (fs.existsSync(path.posix.join(d, '.git'))) { roots.add(d); break; }
      if (path.posix.dirname(d) === d) break;
    }
  }
  const files = all ? SWITCHBOARD_FILE_NAMES : [LOCAL_FILE];
  const places = [...[...roots].flatMap((r) => STATE_DIRS.flatMap((state) => files.map((f) => path.posix.join(r, state, f)))), ...personal.gated.files.map((f) => toPosix(f.file))];
  const kept = places.filter((p) => fs.existsSync(p));
  const hasLocal = governing.some((d) => STATE_DIRS.some((state) => fs.existsSync(path.join(d, state, LOCAL_FILE))));
  // What the gated files are on disk: anything else with a plain name is none of them (plainPlace below).
  const gatedIds = new Set([...places, ...governing.flatMap((d) => STATE_DIRS.flatMap((state) => ['', ...SWITCHBOARD_FILE_NAMES].map((f) => path.join(d, state, f))))].map(identity).filter(Boolean));
  const ctx = { personal, hasLocal, all, files, governing, places, kept, gatedIds, folders: new Map(), start, roots: [...roots], work: { lookups: 0, comparisons: 0 }, seen: new Map(), told: new WeakMap() };
  // What a command that merely names a file is judged against: the personal files alone.
  ctx.own = all ? { ...ctx, all: false, files: [LOCAL_FILE], seen: new Map(), told: new WeakMap() } : ctx;
  return ctx;
}

/** Counts one path looked at for the first time. The same word again costs a step and no more. */
function compared(ctx) {
  ctx.work.comparisons += 1;
  if (ctx.work.comparisons > MAX_COMPARISONS) throw new TooMuchToCheck();
}

/**
 * componentCouldBe(), and "no" for a list in braces too long to write out that has not the letters of the name: a
 * brace list makes nothing but pieces of itself, and the text of a program is full of braces.
 */
function couldBe(component, name) {
  if (component.includes('{') && !/[*?[\\]|\.\./.test(component) && !component.includes(SUBST)) {
    const letters = foldName(component);
    if (![...name].every((c) => letters.includes(c))) return false;
  }
  return componentCouldBe(component, name);
}
const couldBeState = (component) => STATE_DIRS.some((d) => couldBe(component, d));

const WILD = new RegExp(`[${SUBST}*?[{]`);

/**
 * "file" when `pattern` (a path that may hold globs and unknown parts) could be a layer file or a
 * session record, "dir" when it could be a directory that holds one, else null. A path whose
 * directory is wholly unknown counts only for the local file's own name: `$DIR/config.json` is
 * every project's configuration.
 */
function classifyText(pattern, ctx) {
  const parts = pattern.split('/').filter((x) => x && x !== '.');
  const last = parts[parts.length - 1];
  const prev = parts[parts.length - 2];
  if (last === undefined || pureSubst(last)) return prev !== undefined && couldBeState(prev) && !pureSubst(prev) ? 'file' : null;
  if (couldBeState(last)) return 'dir';
  if (prev !== undefined && couldBeState(prev) && ctx.files.some((f) => couldBe(last, f))
    && (!pureSubst(prev) || foldName(last) === LOCAL_FILE)) return 'file';
  if (!isAbsolute(pattern) && !pattern.startsWith(SUBST)) return null;
  if (!WILD.test(pattern)) {
    const p = comparable(pattern);
    return ctx.personal.names.includes(p) || IN_RECORDS.test(p) ? 'file' : null;
  }
  // `$X/emberdoor/config.json` names the global file; `$X/emberdoor` may be any directory of that name.
  const literal = pattern.split(SUBST).pop();
  if (pattern.startsWith(SUBST) && !IN_GLOBAL_DIR.test(literal)) return null;
  return ctx.personal.names.some((name) => patternCouldBe(pattern, name)) ? 'file' : null;
}

const DRIVE = /^[A-Za-z]:$/;
/**
 * Where `pattern` leads when that takes one question to the disk: a name that is not there, or a file or folder that is
 * no link and none of the gated files, in a folder resolved once for all its names. Null for every other: the caller
 * then resolves the whole path.
 */
function plainPlace(pattern, ctx) {
  const dir = path.posix.dirname(pattern);
  if (dir === '/' || dir === '.' || DRIVE.test(dir)) return null;
  stepDisk();
  let id = null;
  try {
    const s = fs.lstatSync(pattern, { bigint: true });
    if (!s.ino || (!s.isFile() && !s.isDirectory())) return null;
    id = `${s.dev}:${s.ino}`;
    if (ctx.gatedIds.has(id)) return null;
  } catch (err) {
    if (err.code !== 'ENOENT' && err.code !== 'ENOTDIR') return null;
  }
  if (!ctx.folders.has(dir)) ctx.folders.set(dir, toPosix(landing(dir)).replace(/\/+$/, ''));
  return { lands: `${ctx.folders.get(dir)}/${path.posix.basename(pattern)}`, id };
}

/** classifyText() of an absolute path, and of where it leads on disk. */
function classify(pattern, ctx) {
  step(1);
  if (ctx.seen.has(pattern)) return ctx.seen.get(pattern);
  step(pattern.length);
  compared(ctx);
  let hit = classifyText(pattern, ctx);
  if (!hit && isAbsolute(pattern) && pattern.length <= MAX_PATH && !WILD.test(pattern)) {
    ctx.work.lookups += 1;
    if (ctx.work.lookups > MAX_LOOKUPS) throw new TooMuchToCheck();
    const plain = plainPlace(pattern, ctx);
    if (personalLayerHit(pattern, ctx.personal.gated, ctx.governing, plain)) hit = 'file';
    else if (!plain && ctx.all && hardLinkedSwitchboard(pattern, ctx.governing)) hit = 'file';
    else hit = classifyText(plain ? plain.lands : toPosix(landing(pattern)), ctx);
  }
  ctx.seen.set(pattern, hit);
  return hit;
}

const under = (dir, t) => (isAbsolute(t) ? path.posix.normalize(t) : path.posix.normalize(`${dir}/${t}`));

/* ------------------------------------------------------------------ words */

/** `$(…)` and backticks inside a quoted word become one unknown; `$(pwd)` is the working directory. */
function withoutCommands(word) {
  const s = String(word).replace(/\$\(pwd\)|`pwd`/g, '$PWD');
  let out = '';
  for (let i = 0; i < s.length; i += 1) {
    if (s[i] === '`') { const j = s.indexOf('`', i + 1); out += SUBST; i = j === -1 ? s.length : j; continue; }
    if (s[i] !== '$' || s[i + 1] !== '(') { out += s[i]; continue; }
    let depth = 0;
    let j = i + 1;
    for (; j < s.length; j += 1) { if (s[j] === '(') depth += 1; else if (s[j] === ')') { depth -= 1; if (!depth) break; } }
    out += SUBST;
    i = j;
  }
  return out.replace(new RegExp(`\\$(?=${SUBST})`, 'g'), '');
}

const VARIABLE = /\$\{(?:env:)?(\w+|[@*#?])(?:(:?[-=+?])([^{}]*)|([^{}]+))?\}|\$(?:env:)?([A-Za-z_]\w*|[0-9@*])|%(USERPROFILE|APPDATA)%/i;

/** The values a variable can have where a command uses it; SUBST stands for one that cannot be told. */
function valuesOf(name, dirs, env) {
  const upper = name.toUpperCase();
  if (env.vars.has(name) || env.vars.has(name.toLowerCase())) return [...(env.vars.get(name) ?? env.vars.get(name.toLowerCase()))];
  if (upper === 'PWD') return [...dirs];
  if (upper === 'OLDPWD') return [...env.visited];
  return env.ctx.personal.values[upper] ?? [];
}

/** `${name<op>}` for one value: computed when the value and the operator can be read, else unknown. */
function operated(value, op, dirs, env, depth) {
  if (depth >= MAX_NESTED) return [SUBST];
  const operators = VARIABLE.test(op) ? formsOf(op, dirs, env, depth + 1) : [op];
  return formsOf(value, dirs, env, depth + 1).flatMap((v) => operators.map((o) => {
    if (v.includes(SUBST) || o.includes(SUBST) || o.startsWith('[')) return SUBST;
    const out = applyOperator(v, o);
    // The text holds the value and an operator this gate cannot compute: it may spell anything.
    if (out === null) env.nameFlow = true;
    return out ?? SUBST;
  }));
}

/** `${!q}`: the variable whose name `q` holds. */
const indirect = (word, env) => word.replace(/\$\{!(\w+)\}/g, (_, q) => {
  const names = [...(env.vars.get(q) ?? [])];
  return names.length === 1 && /^\w+$/.test(names[0]) ? `\${${names[0]}}` : SUBST;
});

const HOME_WORD = /^~[\w.-]*(?=$|[\\/])/;

/** Every reading of a word with variables, `~` and substitutions replaced. At most MAX_FORMS. */
function formsOf(word, dirs, env, depth = 0) {
  step(String(word).length);
  if (!/[$`~%]/.test(word) && !String(word).includes(SUBST)) return [withSubst(String(word))];
  compared(env.ctx);
  let list = [withoutCommands(indirect(String(word), env))];
  for (let round = 0; round < MAX_ROUNDS && list.some((s) => VARIABLE.test(s)); round += 1) {
    const next = new Set();
    for (const s of list) {
      const m = VARIABLE.exec(s);
      if (!m) { next.add(s); continue; }
      const name = m[1] ?? m[5] ?? m[6];
      const values = valuesOf(name, dirs, env).flatMap((v) => (m[4] ? operated(v, m[4], dirs, env, depth) : [v]));
      if (m[2]) values.push(m[3] ?? '');
      for (const v of values.length ? values : [SUBST]) next.add(s.slice(0, m.index) + withoutCommands(v) + s.slice(m.index + m[0].length));
      if (next.size > MAX_FORMS) return [withSubst(withoutCommands(word))];
    }
    list = [...next];
  }
  const homes = env.ctx.personal.values.HOME;
  return [...new Set(list.map(withSubst).flatMap((s) => (HOME_WORD.test(s) ? homes.map((h) => s.replace(HOME_WORD, () => h)) : [s])))];
}

const spellings = (form) => [...new Set([toPosix(form), form.replace(/\\(.)/g, '$1')])];

/** The path a word may carry inside it: the word, the value after `=` or `:`, the value glued to a short option. */
function* pathsIn(form) {
  yield form;
  if (form.includes(':') && form.length <= MAX_PATH) yield* form.split(':').filter(Boolean); // docker -v FROM:TO
  const eq = form.indexOf('=');
  if (eq > 0) yield form.slice(eq + 1);
  if (/^-{1,2}[A-Za-z]/.test(form)) {
    const colon = form.indexOf(':');
    if (colon > 0) yield form.slice(colon + 1);
    const tail = GLUED_PATH.exec(form);
    if (tail) yield tail[1];
  }
}

// A word the shell leaves as it is: what it says depends on the directories and on nothing else.
const AS_TYPED = /^[\w./+,-]+$/;
/** `ask()`, once for each key and set of directories: a long command says the same few things over and over. */
function told(memory, dirs, key, ask) {
  step(1);
  if (!memory.has(dirs)) memory.set(dirs, new Map());
  const known = memory.get(dirs);
  const full = `${dirs.size} ${key}`; // the set of the directories visited grows
  if (!known.has(full)) known.set(full, ask());
  return known.get(full);
}

/** "file", "dir" or null: the strongest reading of a word as a path, from any of the directories. */
const touches = (word, dirs, env) => (AS_TYPED.test(word) ? told(env.ctx.told, dirs, `touches ${word}`, () => touchesNow(word, dirs, env)) : touchesNow(word, dirs, env));
function touchesNow(word, dirs, env) {
  let found = null;
  for (const form of formsOf(word, dirs, env)) {
    for (const p of pathsIn(form)) {
      const tilde = HOME_WORD.test(p) ? env.ctx.personal.values.HOME.map((h) => p.replace(HOME_WORD, () => h)) : [p];
      for (const t of tilde.flatMap(spellings)) {
        if (!t || /^[a-z][a-z0-9+.-]+:\/\//i.test(t)) continue;
        for (const dir of dirs) {
          // What starts with an unknown may be absolute, or a name in the directory.
          const hit = classify(under(dir, t), env.ctx) ?? (t.startsWith(SUBST) ? classify(path.posix.normalize(t), env.ctx) : null);
          if (hit === 'file') return 'file';
          found = found ?? hit;
        }
      }
    }
  }
  return found;
}

/** The lines a here-string or a heredoc hands to a command: short ones may be the names of files. */
const MAX_LINES = 200;
const handed = (inputs, env) => inputs.flatMap((w) => {
  if (!w.startsWith(BODY_MARK)) return [w];
  const body = env.heredocs[Number(w.slice(BODY_MARK.length))]?.body ?? '';
  return [...body.split('\n').slice(0, MAX_LINES).filter((l) => l && !/\s/.test(l.trim())).map((l) => l.trim())];
});

/** Does a heredoc body spell a layer's path? Read as text: nothing in it is expanded. */
const bodyMentions = (inputs, dirs, env) => inputs.some((w) => w.startsWith(BODY_MARK)
  && (env.heredocs[Number(w.slice(BODY_MARK.length))]?.body ?? '').split(/[\s'"`,;()=<>|&]+/).some((t) => PRODUCT.test(t) && !WILD.test(t) && !t.includes('$') && mentions(t, dirs, env)));

/** `cat <<EOF` prints its body: a list of names when a line of it is one. */
const printsNames = (name, inputs, dirs, env) => (name === 'cat' || name === 'tee') && inputs.some((w) => w.startsWith(BODY_MARK)) && handed(inputs, env).some((l) => !/\s/.test(l) && touches(l, dirs, env));

/** Does a word quote a layer's name inside a longer text: code, a message, a nested command? */
const mentions = (word, dirs, env, program = null) => (AS_TYPED.test(word)
  ? told(env.ctx.told, dirs, `mentions ${program} ${word}`, () => mentionsNow(word, dirs, env, program)) : mentionsNow(word, dirs, env, program));
function mentionsNow(word, dirs, env, program) {
  for (const raw of [String(word), ...formsOf(word, dirs, env)]) {
    const text = program && !SHELL_PROGRAMS.has(program) ? withoutPropertyAccess(raw) : raw;
    for (const token of text.replaceAll(QUOTED_GT, ' ').split(/[\s'"`,;()=+<>|&]+/)) {
      if (!token || !DIR_HINT.test(token)) continue;
      const hit = spellings(withSubst(token)).map((t) => classifyText(path.posix.normalize(t.replace(/^~(?=\/)/, env.ctx.personal.values.HOME[0] ?? '~')), env.ctx));
      if (hit.includes('file') || (env.ctx.all && hit.includes('dir'))) return true;
    }
    if (env.ctx.personal.mention.some((re) => re.test(foldName(toPosix(text))))) return true;
  }
  return false;
}

/* ------------------------------------------------------------------ the command proper */

const GLUE = new Set(['{', '}', '!', 'then', 'do', 'else', 'elif', 'if', 'while', 'until', '&', '.']);
/** Programs that run their arguments, with the options of theirs that take a value. */
const WRAPPERS = {
  sudo: /^-[ughpCTUDRrt]$/, doas: /^-[uC]$/, env: /^-[uS]$|^--unset$/, nice: /^-n$/, ionice: /^-[cn]$/, timeout: /^-[ks]$/, gtimeout: /^-[ks]$/,
  stdbuf: /^-[ioe]$/, time: /^-[fo]$/, command: null, builtin: null, exec: /^-a$/, nohup: null,
};
const ASSIGNMENT = /^(?:\$(?:env:)?)?([A-Za-z_]\w*)\+?=([\s\S]*)$/;

/** The command behind glue words, assignments and the wrappers above: its words, its assignments and where it runs. */
function unwrap(words, pwsh) {
  const prefix = [];
  let i = 0;
  let dir = null;
  let wrapped = false;
  for (;;) {
    while (i < words.length && ((GLUE.has(words[i]) && !(words[i] === '.' && !pwsh)) || ASSIGNMENT.test(words[i]))) { if (!GLUE.has(words[i])) prefix.push(words[i]); i += 1; }
    if (pwsh && /^\$[\w:]+$/.test(words[i] ?? '') && words[i + 1] === '=') { i += 2; continue; }
    const name = commandName(words[i] ?? '');
    if (!Object.hasOwn(WRAPPERS, name) || words[i + 1] === undefined) break;
    const start = i;
    i += 1;
    while (i < words.length && words[i].startsWith('-')) {
      if (name === 'command' && /^-[vV]/.test(words[i])) return { words: ['which', ...words.slice(i + 1)], prefix, dir, wrapped };
      if (name === 'env' && /^(?:-C|--chdir)/.test(words[i])) { dir = words[i].includes('=') ? words[i].split('=')[1] : words[(i += 1)]; i += 1; continue; }
      i += WRAPPERS[name]?.test(words[i]) ? 2 : 1;
    }
    if (/timeout$/.test(name)) i += 1;
    wrapped = true;
    if (i >= words.length) { i = start; break; }
  }
  return { words: words.slice(i), prefix, dir, wrapped };
}

/** parse() of a segment, and unwrap() of its words: taken apart once, read by several steps. Neither is changed. */
const taken = new WeakMap();
const parsed = (ws) => { if (!taken.has(ws)) taken.set(ws, parse(ws)); return taken.get(ws); };
const bare = [new WeakMap(), new WeakMap()];
const proper = (ws, pwsh) => { const known = bare[Number(Boolean(pwsh))]; if (!known.has(ws)) known.set(ws, unwrap(parsed(ws).words, pwsh)); return known.get(ws); };

const SYSTEM_BIN = /^(?:\/(?:usr\/(?:local\/)?)?s?bin\/|\/opt\/homebrew\/bin\/)?[^/]*$/;
/** `NAME=value` in front of a command: can it make a reader run or write something else? */
const riskyAssignment = (word) => { const m = ASSIGNMENT.exec(word); return m !== null && riskyVariable(m[1], m[2]); };
/** A `PATH` with an entry in the project, in a temporary directory or relative finds another `cat`. */
const riskyPath = (value, ctx) => String(value).split(':').some((e) => e && !/^\$\{?PATH\}?$/.test(e)
  && (/^\.|^\$\{?PWD/.test(e) || /^\/(?:private\/)?(?:tmp|var)\//.test(e) || (!/^[/~$]/.test(e)) || [ctx.start, ...ctx.governing].some((d) => d && comparable(e).startsWith(`${comparable(d)}/`))));

/** Writers whose every target is on the command line, where lib/switchboard-write.mjs finds it. */
const UNDERSTOOD = new Set(['cp', 'gcp', 'mv', 'tee', 'touch', 'mkdir', 'rm', 'rmdir', 'install', 'dd', 'rsync', 'scp', 'ditto', 'truncate', 'unlink',
  'copy-item', 'cpi', 'copy', 'move-item', 'mi', 'move', 'remove-item', 'ri', 'del', 'erase', 'set-content', 'add-content', 'ac', 'out-file', 'new-item', 'ni', 'tee-object']);
/** Programs that write an archive to the file one of their words names. */
const ARCHIVERS = new Set(['tar', 'gtar', 'bsdtar', 'zip']);
const COPIERS = new Set(['copy-item', 'cpi', 'copy']);
const MAKES_LINKS = /^-[A-Za-z]*[ls]|^--(?:link|symbolic-link|link-dest|copy-dest|compare-dest|files-from|backup-dir|partial-dir|log-file|write-batch|temp-dir)(?:=|$)|^-(?:itemtype|type|itemType|ItemType|Type)$/;

function understood(seg) {
  if (!UNDERSTOOD.has(seg.name)) return false;
  if (['cp', 'gcp', 'rsync', 'new-item', 'ni'].includes(seg.name)) {
    const flags = seg.args.filter((a) => a.startsWith('-'));
    return !flags.some((a) => (seg.name === 'rsync' ? /^--/.test(a) : true) && MAKES_LINKS.test(a));
  }
  return true;
}

/* ------------------------------------------------------------------ the walk */

const REPEATS = /(?:^|[\s;&|(){}])(?:for|while|until|select|function|trap|case|alias)\s|\w\s{0,8}\(\s{0,8}\)/;
const DEFINES = /(?:^|[\s;&|(){}])(?:function\s+([\w.-]+)|([\w.-]{1,64})\s{0,8}\(\s{0,8}\)|alias\s+(?:-\w+\s+)*([\w.-]+)=)/g;

/** The variables a command sets, with every value it gives them; SUBST for one that cannot be read. */
function collectVariables(segments, pwsh, text) {
  const vars = new Map();
  const key = (n) => (pwsh ? n.toLowerCase() : n);
  const add = (n, v) => { const k = key(n); if (!vars.has(k)) vars.set(k, new Set()); vars.get(k).add(v); };
  // An addition to a variable: each value it may have had, with the new text after it.
  const put = (word, n, v) => { if (/^\$?\w+\+=/.test(word)) for (const had of [...(vars.get(key(n)) ?? [])].slice(0, MAX_FORMS)) add(n, had + v); add(n, v); };
  for (const m of text.matchAll(/\$\{(\w{1,64}):?=([^{}]{0,4096})\}/g)) add(m[1], m[2]);
  for (const ws of segments) {
    let i = 0;
    while (i < ws.length && GLUE.has(ws[i])) i += 1;
    for (; i < ws.length; i += 1) { const m = ASSIGNMENT.exec(ws[i]); if (!m) break; put(ws[i], m[1], m[2]); }
    if (pwsh && /^\$[\w:]+$/.test(ws[i] ?? '') && ws[i + 1] === '=') add(ws[i].slice(1).replace(/^env:/i, ''), ws[i + 2] ?? SUBST);
    const name = commandName(ws[i] ?? '');
    const rest = ws.slice(i + 1);
    if (['export', 'local', 'declare', 'typeset', 'readonly'].includes(name)) for (const w of rest) { const m = ASSIGNMENT.exec(w); if (m) put(w, m[1], m[2]); }
    if ((name === 'for' || name === 'select') && rest[0]) { const at = rest.indexOf('in'); for (const w of at === -1 ? [SUBST] : rest.slice(at + 1)) add(rest[0], w); }
    if (['read', 'mapfile', 'readarray'].includes(name)) for (const w of rest) if (/^[A-Za-z_]\w*$/.test(w)) add(w, SUBST);
    if (name === 'printf' && rest[0] === '-v' && rest[1]) add(rest[1], printfText(rest[2] ?? '', rest.slice(3)) ?? SUBST);
    if (name === 'set') rest.filter((w) => w !== '--').forEach((w, k) => { add(String(k + 1), w); add('@', w); add('*', w); });
  }
  return vars;
}

const REMOVERS = new Set(['rm', 'rmdir', 'mv', 'unlink', 'chmod', 'umount', 'remove-item']);
const isDirectory = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };
const capped = (set) => (set.size <= MAX_DIRS ? set : new Set([...[...set].slice(0, MAX_DIRS), UNKNOWN_DIR]));

/**
 * The directories each segment could run in. `cd` replaces the set only when it must have worked:
 * a plain command, not behind `||` or a pipe, to a directory that is there now, in a command that
 * removes nothing. Otherwise it adds. A loop, a function or a trap can run a later line first, so
 * there every segment could run in every directory the command mentions.
 */
function walkDirectories(segments, meta, from, env, text, pwsh) {
  const jumps = pwsh || REPEATS.test(text);
  const removes = segments.some((ws) => ws.some((w) => REMOVERS.has(commandName(w))));
  let cur = new Set(from);
  let base = cur;
  let sure = true;
  const stack = [];
  const out = [];
  segments.forEach((ws, i) => {
    for (const paren of meta[i].pre) {
      if (jumps) continue;
      if (paren === '(') stack.push([cur, base, sure]);
      else if (stack.length) [cur, base, sure] = stack.pop();
    }
    const before = i ? meta[i - 1].end : '';
    if (before !== '&&') { base = cur; sure = before !== '||'; }
    out.push(cur);
    const { words } = proper(ws, pwsh);
    const name = commandName(words[0] ?? '');
    const back = name === 'popd' || name === 'pop-location' || (CD.has(name) && words.slice(1).includes('-'));
    if (back) cur = capped(new Set([...cur, ...env.visited]));
    else if (CD.has(name)) {
      const arg = words.slice(1).find((w) => !isOption(w) && w !== '--' && w !== '}');
      const targets = arg === undefined ? env.ctx.personal.values.HOME : formsOf(arg, cur, env).flatMap((f) => [...cur].map((d) => under(d, toPosix(f))));
      const next = new Set(targets.map((t) => (pureSubst(t.replace(/\/+$/, '')) ? UNKNOWN_DIR : t.replace(/(.)\/+$/, '$1'))));
      const certain = sure && !jumps && !removes && commandName(ws[0]) === name && !['|', '&'].includes(meta[i].end) && [...next].every(isDirectory);
      cur = capped(certain || meta[i].end === '&&' ? next : new Set([...cur, ...next]));
      for (const d of next) env.visited.add(d);
      if (certain) base = cur;
    } else sure = false;
    if (!['&&', ''].includes(meta[i].end) && cur !== base) cur = capped(new Set([...cur, ...base]));
  });
  if (!jumps) return out;
  const everywhere = capped(new Set([...from, ...env.visited]));
  return segments.map(() => everywhere);
}

/** The git commands that change what git tracks without naming a layer file (finding F5). */
function tampersWithIndex(seg, git, dirs, env) {
  if (!env.ctx.hasLocal) return false;
  if (git) {
    if (git.sub === 'read-tree') return true;
    if (git.sub === 'update-index') return git.rest.some((a) => /^--(?:force-remove|remove|stdin|index-info|cacheinfo|add|replace)/.test(a));
    const forced = git.sub === 'add' && git.rest.some((a) => a === '--force' || /^-[A-Za-z]*f/.test(a));
    return forced && (git.rest.some((a) => /^(?:--all|-[A-Za-z]*A[A-Za-z]*)$/.test(a)) || git.operands.some((o) => /^(?::\/|[.*]|\.\/)$/.test(o) || touches(o, dirs, env)));
  }
  return !readsOnly(seg) && [...seg.operands, ...seg.found].some((w) => formsOf(w, dirs, env).some((f) => [...dirs].some((d) => /(?:^|\/)\.git\/index$/.test(under(d, toPosix(f))))));
}

/** Would what this command copies, unpacks or patches in put a layer file in place (finding F3)? */
function bulkHits(seg, git, dirs, env) {
  const bulk = bulkOf(seg, git);
  if (!bulk) return false;
  const known = (word, dir) => formsOf(word, dirs, env).flatMap(spellings).map((f) => under(dir, f)).filter((p) => p.length <= MAX_PATH && !WILD.test(p) && isAbsolute(p));
  const { places } = env.ctx;
  for (const dir of bulk.cwd ? [bulk.cwd] : dirs) {
    // `git apply --directory` counts from the top of the repository, wherever it runs.
    const unmoved = bulk.moved ? env.ctx.roots : [dir].filter((d) => isAbsolute(d));
    const dests = bulk.dest === undefined ? unmoved : known(bulk.dest, dir);
    for (const dest of dests) {
      if (bulk.kind === 'copy') {
        if (places.some((p) => bulk.sources.some((s) => known(s, dir).some((src) => copyPlaces(src, dest, p))))) return true;
        if (seg.name === 'rsync' && seg.args.some((a) => /^--del/.test(a)) && places.some((p) => comparable(p).startsWith(`${comparable(dest)}/`) && fs.existsSync(p))) return true;
      } else if (bulk.kind === 'archive') {
        if (known(bulk.file, dir).some((f) => archivePlaces(f, dest, places))) return true;
      } else if (bulk.files.some((f) => known(f, dir).some((file) => patchPlaces(file, dest, places, bulk.strip)))) return true;
    }
  }
  return false;
}

/**
 * Can the word hold what another command of this text printed? A substitution, a positional or
 * loop value, or a variable this text fills from one. `"$OUT"`, set outside, cannot.
 */
const takesOutput = (word, env) => word.includes(SUBST) || /\$\(|`|\$\{?(?:[0-9@*_]|REPLY|MAPFILE)/.test(word)
  || [...String(word).matchAll(/\$\{?(?:env:)?([A-Za-z_]\w*)/gi)].some((m) => [...(env.vars.get(m[1]) ?? env.vars.get(m[1].toLowerCase()) ?? [])].some((v) => v.includes(SUBST) || /[$`]/.test(v)));

/**
 * Whether a script given to `sh -c` only reads: every command of it is a plain reader, and nothing in it is redirected,
 * substituted, assigned or defined. A proof, not a search: what is not seen to read counts as a write.
 */
const READS_NO_MORE = /[`\\<>={}!#]|\$\(|\(|[^\n\t\x20-\x7e]/;
const scriptOnlyReads = (script) => !READS_NO_MORE.test(script) && quoteReadings(script).every((reading) => {
  const lines = tokenize(script, reading).segments.filter((ws) => ws.length);
  return lines.length > 0 && lines.every((ws) => PLAIN_READERS.has(ws[0]));
});

const fromSystem = (word) => SYSTEM_BIN.test(toPosix(word).replace(/^\/(?=[^/]+$)/, ''));
/** Whether a program that `find -exec` runs only reads what it is given. */
function onlyReads(words, env) {
  const name = commandName(words[0] ?? '');
  if (!fromSystem(words[0] ?? '') || env.risky || env.defined.size) return false;
  if (['sh', 'bash', 'dash', 'zsh', 'ksh'].includes(name) && words[1] === '-c') return scriptOnlyReads(words[2] ?? '');
  return PLAIN_READERS.has(name);
}

/**
 * `find … -exec cp A B ;` where no word stands for the file found: the same copy again and again, to a file that is no
 * layer and no folder. `-execdir` runs it beside each file found, so it is not this case.
 */
function copiesElsewhere(words, action, dirs, env) {
  const [program, ...operands] = words;
  if (!/^-(?:exec|ok)$/.test(action) || program !== 'cp' || operands.length !== 2 || !operands.every((w) => /^\w[\w./-]*$/.test(w))) return false;
  const isFolder = (at) => { stepDisk(); try { return fs.statSync(at).isDirectory(); } catch (err) { return err.code !== 'ENOENT'; } };
  return !touches(operands[1], dirs, env) && [...dirs].every((d) => isAbsolute(d) && !isFolder(under(d, operands[1])));
}

/** Where a command runs: `env -C DIR` and `sudo -D DIR` run it in another directory. */
const placesOf = (inner, dirs, env) => (inner.dir === null ? dirs : new Set(formsOf(inner.dir, dirs, env).flatMap((f) => [...dirs].map((d) => under(d, toPosix(f))))));

/** Programs that run the words they are given, or a text; and those that unpack files nobody listed. */
const RUNS_WORDS = new Set([...SHELL_PROGRAMS, 'eval', 'source', '.', 'xargs', 'find', 'parallel', 'watch']);
const UNPACKS = new Set(['tar', 'gtar', 'bsdtar', 'unzip', 'cpio', 'patch', 'gpatch']);
const IN_GIT_DIR = /(?:^|\/)\.git(?:\/|$)/;

/** The commands of the text as steps for lib/git-steps.mjs. */
function stepsOf(segments, places, env, pwsh) {
  return segments.map((ws, i) => {
    const inner = proper(ws, pwsh);
    const { found } = parsed(ws);
    const args = inner.words.slice(1);
    const name = commandName(formsOf(inner.words[0] ?? '', places[i], env)[0] ?? '');
    if (found.some((t) => IN_GIT_DIR.test(toPosix(t)))) return 'unknown';
    if (name === 'git') {
      const here = placesOf(inner, places[i], env);
      const git = gitParts(args, { cwd: [...here][0] });
      if (here.size > 1) return changesNothing(git.sub, git.rest) ? 'other' : 'unknown';
      return { git, args, prefix: inner.prefix, unknown: args.some((a) => IN_GIT_DIR.test(a)) };
    }
    if (readsOnly({ name, args, operands: args.filter((a) => !isOption(a)) }, { pwsh })) return 'other';
    return UNPACKS.has(name) || args.some((a) => IN_GIT_DIR.test(toPosix(a)) || (RUNS_WORDS.has(name) && /\bgit\b/.test(a))) ? 'unknown' : 'other';
  });
}

/** Can the commands run in another order than the one they are written in, or run a git command that is not among them? */
function outOfOrder(segments, meta, { bodies, heredocs, pwsh, depth }) {
  if (depth > 0) return true;
  if (segments.some((ws, i) => /^(?:for|foreach|foreach-object|%|while|until|select|function|trap|alias|switch)$/i.test(ws[0] ?? '') || meta[i].pre.includes('()'))) return true;
  const runsGit = (text) => quoteReadings(text).some((reading) => tokenize(text, { ...reading, names: true }).segments
    .some((ws) => ws.some((w, i) => commandName(w) === 'git' && !changesNothing(ws[i + 1] ?? '', ws.slice(i + 2)))));
  if (bodies.some((b) => runsGit(splitHeredocs(b).text))) return true;
  return heredocs.some(({ body }) => /\bgit\b/.test(body)) && segments.some((ws) => RUNS_TEXT(commandName(proper(ws, pwsh).words[0] ?? ''), ''));
}

/** One command of the text: `{ deny }`, and whether it hands a layer's name to the next one. */
function judgeSegment(ws, dirs, env, { piped, pwsh, afterParen, i }) {
  const { ctx } = env;
  const raw = parsed(ws);
  const inner = proper(ws, pwsh);
  const here = placesOf(inner, dirs, env);
  const typed = inner.words[0] ?? '';
  const readings = formsOf(typed, here, env);
  const name = commandName(readings[0] ?? '');
  const args = inner.words.slice(1);
  const seg = { name, args, operands: withoutExclusions(args).filter((a) => !isOption(a) && a !== '--'), found: raw.found, inputs: raw.inputs, pwsh };
  const git = name === 'git' ? gitParts(args, { cwd: [...here][0] }) : null;

  // What it writes, where that can be read.
  if (name === 'find' && [...here].some((d) => findReaches(args, ctx.kept, (w) => formsOf(w, here, env).map((f) => under(d, toPosix(f))).filter((p) => !WILD.test(p)), (_, ws, action) => (onlyReads(ws, env) && !inner.prefix.some(riskyAssignment)) || copiesElsewhere(ws, action, here, env)))) return { deny: true };
  if (raw.found.some((t) => touches(t, dirs, env) === 'file')) return { deny: true };
  if (ARCHIVERS.has(name) && [name === 'zip' ? seg.operands[0] : tarFile(args)].some((w) => w && touches(w, here, env) === 'file')) return { deny: true };
  const opaque = (w) => (env.cuts && w.includes('$')) || (takesOutput(w, env) || /\$\{/.test(w)) && formsOf(w, here, env).some((f) => f.includes(SUBST));
  if (env.nameFlow && raw.found.some(opaque)) return { deny: true };
  if (bulkHits(seg, git, here, env)) { if (bulkOf(seg, git).kind !== 'patch') return { deny: true }; ctx.ask = true; }
  // What git would do to a layer nobody named is asked, not refused.
  if (tampersWithIndex(seg, git, here, env)) ctx.ask = true;
  if (name === 'git' && (here.size === 1 ? env.gitWrites(i) : [...here].some((d) => gitSteps([{ git: gitParts(args, { cwd: d }), args, prefix: inner.prefix }], [''], { followed: false, assigned: [], ctx })(0)))) ctx.ask = true;
  for (const dir of here) {
    const expanded = { ...seg, operands: seg.operands.flatMap((o) => formsOf(o, here, env)), args: seg.args.flatMap((a) => formsOf(a, here, env)) };
    if (removesContainer(expanded, { personal: ctx.personal, governing: ctx.all ? ctx.governing : [], pcwd: isAbsolute(dir) ? dir : null, cwd: isAbsolute(dir) ? dir : null })) return { deny: true };
  }

  // A target put together from variables, for the team files too: `v=.emb; v+=…; cp e.json "$v"`.
  const targetsOf = () => (pwsh && /^(?:copy-item|cpi|copy|cp)$/.test(name) ? pwshCopyTargets(seg).map((t) => [t]) : [...here].flatMap((d) => writeTargets(seg, { cwd: d })));
  if (UNDERSTOOD.has(name) && args.some((a) => a.includes('$')) && targetsOf().some(([t]) => String(t).includes('$') && touches(t, here, env) === 'file')) return { deny: true };

  // Does it touch a personal layer at all? What names a team file is judged by the rule for those.
  env = { ...env, ctx: ctx.own };
  const words = [...inner.prefix.map((p) => p.replace(/^[^=]*=/, '')), ...(inner.dir !== null ? [inner.dir] : []), typed, ...withoutExclusions(name === 'find' ? withoutFindExclusions(args) : args), ...handed(raw.inputs, env)];
  const counted = (hit) => hit === 'file' || (hit === 'dir' && !UNDERSTOOD.has(name));
  const path1 = words.some((w) => counted(touches(w, here, env)));
  const inText = (w) => mentions(w, here, env, INTERPRETERS.has(name) ? name : null);
  const named = path1 || words.some(inText) || bodyMentions(raw.inputs, here, env);
  const inLayer = [...here].some((d) => classify(d, env.ctx) && name);
  const fed = piped || (env.nameFlow && args.some(opaque));
  const flows = (named && producesNames(name, args)) || printsNames(name, raw.inputs, here, env);
  // A program run from inside the directory without naming a layer: what an interpreter does there
  // it can do from anywhere, and a version or a help text writes nothing.
  const harmless = (INTERPRETERS.has(name) && !args.some((a) => SWITCHBOARD_FILE_NAMES.some((f) => a.toLowerCase().includes(f)))) || onlyAsksAbout(args);
  if (!named && !fed && (!inLayer || harmless)) return { deny: false, flows: false };
  if (named && !raw.words.length) return { deny: false, flows: raw.inputs.length > 0 };
  if (afterParen && pwsh && /^[-.]/.test(typed) && !named) return { deny: false, flows: false };

  // It does: every reading of it must be a known reader, found where the system keeps it.
  const trusted = readings.every((r) => commandName(r) === name && SYSTEM_BIN.test(toPosix(r).replace(/^\/(?=[^/]+$)/, ''))) && !env.defined.has(name)
    && !env.risky && !inner.prefix.some(riskyAssignment);
  if (!trusted) return { deny: true };
  const onlyAssigns = !typed;
  if (onlyAssigns) return { deny: false, flows: false };
  const reads = readsOnly(seg, { git, pwsh, mentionsInText: (a) => mentions(a, here, env) && !touches(a, here, env) });
  if (reads) return { deny: reads.writes.some((w) => touches(w, here, env)), flows };
  if (!understood(seg)) return { deny: true };
  if (env.nameFlow && seg.operands.some(opaque)) return { deny: true };
  // `-LiteralPath:FILE` and `--target-directory=DIR`: a value glued to its option, the source of a copy excepted.
  if (args.some((a) => isOption(a) && /[:=]/.test(a) && !/^-(?:path|literalpath):/i.test(COPIERS.has(name) ? a : '') && counted(touches(a, here, env)))) return { deny: true };
  return { deny: targetsOf().some(([t]) => counted(touches(t, here, env))), flows };
}

/** The commands a word holds as text: the string of `sh -c`, the words of `eval`, the programs `rsync` starts. */
function nestedCommands(ws, pwsh) {
  const { words } = proper(ws, pwsh);
  const name = commandName(words[0] ?? '');
  if (name === 'eval') return [words.slice(1).join(' ').replaceAll(QUOTED_GT, '>')];
  if (name === 'rsync') return words.flatMap((w, i) => {
    const value = /^--(?:rsh|rsync-path)(?:=([\s\S]*))?$/.exec(w) ?? /^-[A-Za-z]*?e([\s\S]*)$/.exec(w);
    return value ? [(value[1] || words[i + 1] || '').replace(/^=/, '').replaceAll(QUOTED_GT, '>')] : [];
  });
  if (!SHELL_PROGRAMS.has(name)) return [];
  const at = words.findIndex((w) => /^-[A-Za-z]*c(?:ommand)?$/i.test(w) || /^\/c$/i.test(w));
  return at === -1 || words[at + 1] === undefined ? [] : [words[at + 1].replaceAll(QUOTED_GT, '>')];
}

/** What can run a file or a text: with one of these in the command, a heredoc body is read as commands. */
const RUNS_TEXT = (name, word) => SHELL_PROGRAMS.has(name) || ['eval', 'source', '.', 'chmod', 'ssh', 'make', 'parallel', 'at', 'batch', 'crontab'].includes(name) || word.includes('/');

/** A heredoc body is data unless something in the command could run it; an unquoted one still runs its `$(…)`. */
function bodiesWrite(bodies, segments, dirs, ctx, { depth, vars }) {
  if (!bodies.length) return false;
  const runs = segments.some((ws) => { const { words } = proper(ws, false); return RUNS_TEXT(commandName(words[0] ?? ''), words[0] ?? ''); });
  return bodies.some(({ body, expands }) => {
    if (runs && judge(body, dirs, ctx, { pwsh: false, depth: depth + 1, vars })) return true;
    const run = expands ? quotedSubstitutions(`"${body.replace(/"/g, ' ')}"`) ?? [] : [];
    return run.some((b) => judge(b, dirs, ctx, { pwsh: false, depth: depth + 1, vars }));
  });
}

/** The text as typed, and with only the words the shell hands on: a write in either is a write. */
function judge(command, dirs, ctx, options) {
  const { text: plain, lost } = readShell(command, options);
  if (judgeText(command, dirs, ctx, options)) return true;
  // A quote or a heredoc that never ends: what follows it may be a command or a text.
  if (lost && !options.pwsh && (mentionsPersonal(command, ctx.personal) || (ctx.all && namesSwitchboard(command)) || LOCAL_NAMED.test(command))) return true;
  if (plain === command) return false;
  if (options.depth === 0) Object.assign(ctx.work, { comparisons: 0, lookups: 0 }); // the same names again: not twice as many
  return judgeText(plain, dirs, ctx, options);
}

function judgeText(command, dirs, ctx, { pwsh, depth, vars = null }) {
  if (depth > MAX_DEPTH) return true;
  const { text, bodies: heredocs } = pwsh ? { text: command, bodies: [] } : splitHeredocs(command);
  return quoteReadings(text).some((reading) => {
    const { segments, dqSubst, meta } = tokenize(text, { ...reading, names: true });
    const env = {
      ctx, heredocs, vars: new Map([...(vars ?? []), ...collectVariables(segments, pwsh, text)]), visited: new Set(dirs), nameFlow: false,
      defined: new Set([...text.matchAll(DEFINES)].map((m) => (m[1] ?? m[2] ?? m[3]).toLowerCase())),
    };
    env.risky = !pwsh && [...(env.vars.get('PATH') ?? [])].some((v) => riskyPath(v, ctx));
    env.cuts = !pwsh && PRODUCT.test(text) && [...(env.vars.get('IFS') ?? [])].some((v) => /\S/.test(v.replace(/^\$|\\[tnr]/g, '')));
    // An editor, a pager or a trace file set here reaches a later command that names nothing.
    for (const [name, values] of env.vars) {
      for (const v of values) {
        if (!riskyVariable(name, v)) continue;
        if (touches(v, env.visited, env) === 'file' || mentions(v, env.visited, env)) return true;
        if (!pwsh) env.risky = true;
      }
    }
    const places = walkDirectories(segments, meta, dirs, env, text, pwsh);
    if (bodiesWrite(heredocs, segments, env.visited, ctx, { depth, vars: env.vars })) return true;
    const bodies = dqSubst ? quotedSubstitutions(text) ?? looseSubstitutions(text) : [];
    if (bodies === null) return true;
    let writesTree = null;
    env.gitWrites = (i) => {
      writesTree ??= gitSteps(stepsOf(segments, places, env, pwsh), meta.map((m) => m.end), { followed: !outOfOrder(segments, meta, { bodies, heredocs, pwsh, depth }), assigned: [...env.vars.keys()], ctx });
      return writesTree(i);
    };
    for (const body of bodies) if (judge(body, env.visited, ctx, { pwsh, depth: depth + 1, vars: env.vars })) return true;
    // A name handed on, by a variable or a substitution, reaches every command of the text.
    const flowsOut = (ws, at) => {
      const seg = parsed(ws);
      const { words } = proper(ws, pwsh);
      const all = [...words.slice(1), ...handed(seg.inputs, env)];
      return (producesNames(commandName(words[0] ?? ''), words.slice(1)) && all.some((w) => touches(w, at, env) || mentions(w, at, env)))
        || printsNames(commandName(words[0] ?? ''), seg.inputs, at, env);
    };
    const memory = new WeakMap(); // of this reading alone: its variables and heredocs are the same for every segment
    env.nameFlow = env.cuts || segments.some((ws, i) => told(memory, places[i], `flows ${JSON.stringify(ws)}`, () => flowsOut(ws, places[i])))
      || bodies.some((body) => quoteReadings(body).some((r) => tokenize(body, { ...r, names: true }).segments.some((ws) => flowsOut(ws, env.visited))));
    let piped = false;
    let group = [];
    for (let i = 0; i < segments.length; i += 1) {
      const joined = i > 0 && (meta[i - 1].end === '|' || (pwsh && ['(', ')', '|'].includes(meta[i - 1].end)));
      if (!joined) { piped = false; group = []; }
      const how = { piped, pwsh, afterParen: meta[i].pre.includes(')'), i };
      // The same git command answers otherwise after another one.
      const same = `judged ${env.nameFlow} ${piped} ${how.afterParen} ${segments[i].some((w) => w.includes('git')) ? i : ''} ${JSON.stringify(segments[i])}`;
      const verdict = told(memory, places[i], same, () => {
        const said = judgeSegment(segments[i], places[i], env, how);
        return said.deny || !nestedCommands(segments[i], pwsh).some((c) => judge(c, places[i], ctx, { pwsh: false, depth: depth + 1, vars: env.vars })) ? said : { deny: true };
      });
      if (verdict.deny) return true;
      group.push(i);
      // In PowerShell a parenthesis is an argument: the command around it receives the name too.
      if (verdict.flows && pwsh && meta[i].pre.includes('(')) {
        for (const j of group.slice(0, -1)) if (judgeSegment(segments[j], places[j], env, { piped: true, pwsh, afterParen: false, i: j }).deny) return true;
      }
      piped = piped || Boolean(verdict.flows);
    }
    return false;
  });
}

/**
 * @param {string} cmd the command as the tool received it (PowerShell: normalised)
 * @param {string} [cwd] the session's working directory, absolute
 * @param {{scope?: 'all'|'personal', governing?: string[], pwsh?: boolean}} [options] as for
 *   writesLayerTarget(): with scope "personal" the team files and the plain making or removing of
 *   `.emberdoor/` are left alone, for a project that never ran `emberdoor init`.
 * @returns {boolean | 'ask' | 'unchecked'} true when it may write a layer file, ASK when only git or a patch might
 */
export function writesLayer(cmd, cwd = '', options = {}) {
  const text = String(cmd);
  // A name spelled with look-alike letters opens the plain one on some volumes: both are judged.
  const plain = plainLetters(text);
  const typed = writesLayerAs(text, cwd, options);
  if (plain === text || (typed && typed !== ASK)) return typed;
  return writesLayerAs(plain, cwd, options) || typed;
}

function writesLayerAs(cmd, cwd, { scope = 'all', governing = [], pwsh = false }) {
  const text = pwsh ? String(cmd) : withoutArithmetic(withoutMessages(withoutStoredText(String(cmd))));
  const personal = personalContext(); // asked of the disk once for the three readings below
  if (writesLayerTarget(text, cwd, { scope, governing, personal, pwsh })) return true;
  // A comment or `0<file` after the command hides which word is its last.
  const plain = pwsh ? text : readShell(text).text;
  if (plain !== text && writesLayerTarget(plain, cwd, { scope, governing, personal, pwsh })) return true;
  const ctx = layerContext({ personal, cwd, scope, governing: governing.filter((d) => typeof d === 'string' && d) });
  try {
    return judge(text, new Set([ctx.start ?? UNKNOWN_DIR]), ctx, { pwsh, depth: 0 }) || (ctx.ask ? ASK : false);
  } catch (err) {
    if (err instanceof TooMuchToCheck) return UNCHECKED;
    throw err;
  }
}
