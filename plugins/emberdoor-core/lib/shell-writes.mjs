/**
 * Every file a shell command writes, and the content it writes inline, judged by the rules a
 * Write or Edit tool call meets (ROADMAP M82).
 *
 * `lib/switchboard-write.mjs` already finds a command's write targets, but only asks whether
 * one of them is Emberdoor's switchboard. This module reuses that extraction (the tokenizer,
 * `parse`, `writeTargets`, the `cd` tracking) for EVERY target and hands each to
 * `lib/write-rules.mjs`, so a shell write meets the same protected-path globs and the same
 * secret detectors as `hooks/guard-write.mjs` applies.
 *
 * What is read from the command string:
 *  - targets: redirections, and the destinations of cp, mv, install, tee, sed -i, perl -i, dd,
 *    truncate, rm, touch, curl -o and the other writers `writeTargets` knows, plus the PowerShell
 *    write cmdlets. A relative target is resolved against the session's working directory and
 *    every `cd` before it (a `cd` inside `( … )` ends with the subshell). Globs are expanded
 *    against the disk, as the shell expands them; brace groups are expanded textually;
 *  - inline content: the arguments of echo and printf, heredoc bodies and here-strings fed to a
 *    command that copies standard input (cat, tee, a bare redirection), and the script of
 *    sed -i / perl -i. In PowerShell: the arguments of the write cmdlets and a string literal or
 *    here-string at the head of a pipeline. Content is tied to the targets of its own pipeline;
 *  - nested shell: the string of `sh -c '…'`, a heredoc or here-string a shell reads as its script, and the text for
 *    PowerShell or `cmd` (lib/inner-texts.mjs) are judged as commands of their own, MAX_DEPTH deep.
 *  - the body of a heredoc whose end word has no quote: the shell runs the commands in it, whatever program reads it.
 *
 * A target with a variable in it is judged as typed and with every value the command gives the variable
 * (lib/shell-values.mjs).
 *
 * A command that walks folders and hands what it finds to a writer (`find … -exec rm {} +`, `… | xargs rm`) is judged
 * as the command it runs for the files of the state folder (lib/walked-files.mjs). A name under the state folder that
 * is known only in part is judged as the always-asked file it can be (lib/state-names.mjs).
 *
 * A command that names the home folder (`~`, `$HOME`, `cd` alone) or `$PWD` is judged once as typed and once with that
 * folder filled in, unless it sets the name itself. Both readings count, for every rule: a `cd` may fail, not run or be
 * undone, and a name can be given another value in ways nobody lists, so the filled-in folder is never certain.
 *
 * What cannot be read is not guessed silently. A target that is only a substitution (`> "$OUT"`)
 * names no path: nothing is matched, but inline content written to it is still scanned. A
 * target with a leading variable directory, or after a `cd` that cannot be followed, is judged
 * as if it sat in the project root. A glob wider than MAX_GLOB_DIRS directories, more than
 * MAX_TARGETS targets, or nesting deeper than MAX_DEPTH is reported as `unchecked`, which the
 * gate asks about. Writes made by a child process (a script, `npm run`, `make`, an interpreter)
 * are out of reach of a hook that receives only the command string; `gates.md` lists them.
 *
 * Not judged on purpose: `mkdir` and `rmdir` (no file is written), git subcommands other than
 * checkout, restore, rm, mv and apply, and the read-before-write rule of guard-write.
 *
 * Cost. The walk is linear in the command's length and the disk lookups are bounded, but the
 * secret scan runs once per pipeline, and a bare redirection is fed everything produced so far, so
 * thousands of `>f;` after one large echo re-scan that echo each time. At guard-bash's
 * 100,000-character cap the worst case measured was 1.1 s (2026-12-08, one macOS machine), against
 * a 15 s hook timeout. Known false positive: `cp src/* .` asks when the destination holds a
 * protected file, because the source glob's basename is expanded against the destination.
 * Node standard library only.
 */
import { step, stepDisk } from './judge-budget.mjs';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {
  DEST_LAST, IN_PLACE, QUOTED_GT, SUBST, tokenize, parse, writeTargets, optionValues, gitParts,
  expandBraces, globCouldBe, withSubst, toPosix, isAbsolute, quoteReadings, resolveAgainst,
} from './switchboard-write.mjs';
import { ALWAYS_PROTECTED, writeNames, secretExempt, secretIn, protectedFinder, isAlwaysAsked } from './write-rules.mjs';
import { driveFolder, driveWord, folderReadings, knownFolders } from './drive-folder.mjs';
import { newPlaces } from './real-place.mjs';
import { textForWindowsShell } from './inner-texts.mjs';
import { plainWord, writesUnplain } from './unplain-writes.mjs';
import { nestedCommands } from './nested-commands.mjs';
import { everyCommand } from './run-options.mjs';
import { shellReadings } from './shell-comments.mjs';
import { STATE_DIRS } from './names.mjs';
import { secondFolder } from './state-folder-rules.mjs';
import { filledIn, once, orEmpty, saysNothing, shapesOf, surelyKnown, valuesOf, withValues } from './shell-values.mjs';
import { heldTarget, withUnknown } from './held-names.mjs';
import { stateFiles, walkedCommands } from './walked-files.mjs';
import { changeFolder, changesFolder, enterPart, leavePart, madeIn, namesIn, noteMade, startFolders } from './possible-folders.mjs';
import { canEndAsStateFile, endsAsStateFile, folderView, possibleStateFiles, withOutputs } from './state-names.mjs';

/** `~`, `$HOME` or `$PWD` where a path starts: alone, after a redirection, or after `of=`. */
const STARTS_AT = /^((?:\d*|&)[<>]{1,2}[|!&]?|[\w-]+=)?(~|\$HOME\b|\$\{HOME\}|\$env:USERPROFILE\b|\$PWD\b|\$\{PWD\})(?=[\\/]|$)/;
const NAMES_HOME = /~|\$\{?HOME\b|USERPROFILE|(?:^|[\s;&|(])cd[ \t]*(?:$|[;&|)\n])/;
const SETS_HOME = /(?<![\w$])(?:HOME|USERPROFILE)\s*=/;
/** Can the text name its folder, perhaps in pieces that quotes or codes keep apart? */
const namesHere = (text) => /pwd|~\+|Get-Location|\bgl\b/i.test(text.replace(/["'\\]/g, '')) || /\$'/.test(text);
/** The other ways to write `$PWD`, in PowerShell and in the other shells. */
const PWSH_HERE = /\$?\([ \t]*(?:\$pwd|\$\{pwd\}|pwd|Get-Location|gl)(?:\.(?:Path|ProviderPath))?[ \t]*\)(?:\.(?:Path|ProviderPath)\b)?|\$(?:\{pwd\}|pwd\b)(?:\.(?:Path|ProviderPath)\b)?/gi;
const SHELL_HERE = /\$\([ \t]*pwd(?:[ \t]+-[LP])?[ \t]*\)|`pwd(?:[ \t]+-[LP])?`|\$\{PWD(?:%%?\/|:?[-?=][^{}$`]*)\}/g;
const hereAs = (text, pwsh) => (pwsh ? text.replace(PWSH_HERE, '$PWD') : text.replace(SHELL_HERE, '$PWD').replace(/(^|[\s=<>:])~\+(?=[\/\s;&|)]|$)/g, '$1$PWD'));
const SETS_HERE = /(?<![\w$])PWD\s*=/;
function homeFolder() { try { return toPosix(os.homedir()) || null; } catch { return null; } }
/** The word with the folder it starts at filled in, where that folder is known. */
const placedWord = (word, home, cwd) => word.replace(STARTS_AT, (all, before = '', name) => {
  const folder = /PWD/.test(name) ? cwd : home;
  return folder && isAbsolute(folder) ? before + folder : all;
});

const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh']);
const ECHO = new Set(['echo', 'printf', 'print']);
// Commands that copy standard input to their target. '' is a bare redirection (`> f <<EOF`).
const PASSTHROUGH = new Set(['', 'cat', 'tee', 'dd', 'sponge']);
const PWSH_CONTENT = new Set(['set-content', 'sc', 'add-content', 'ac', 'out-file', 'new-item', 'ni', 'tee-object',
  'echo', 'write-output', 'write', 'write-host']);
const NOT_FILES = new Set(['mkdir', 'rmdir', 'md']);
const MAKES_FOLDERS = new Set(['mkdir', 'md']);
const DELETES = new Set(['rm', 'unlink', 'remove-item', 'ri', 'del', 'erase', 'rd']);
const GIT_PATH_WRITERS = new Set(['checkout', 'restore', 'rm', 'mv', 'apply']);
const DEVICE = /^(?:\/dev\/|(?:nul|con|\$null)$)/i;
const GLOB_CHARS = /[*?[]/;
const mayBeSettings = (t) => GLOB_CHARS.test(t) && ['settings.json', 'settings.local.json'].some((n) => globCouldBe(path.posix.basename(t), n));
// A private-use character marks where a heredoc body was lifted out; it is removed from the
// command first, so a marker can only be one this module wrote.
const MARK = '\uE000';
const MARKED = new RegExp(`<<${MARK}\\d+`, 'g');
const HEREDOC_WORD = new RegExp(`^<<${MARK}(\\d+)$`);
const HEREDOC_OPEN = /^<<(-?)[ \t]*((?:'[^'\n]*'|"[^"\n]*"|\\.|[^\s;&|<>()'"`\\])+)/;
// Where a heredoc stood and where its body ended, in a text that gets its heredocs back (innerCommands).
const KEPT = new RegExp(`<<${MARK}(\\d+)`, 'g');
const KEPT_END = '\uE001';
const KEPT_ENDS = new RegExp(`${KEPT_END}(\\d+)${KEPT_END}`, 'g');
// `$(( 1 << 2 ))`: a shift, and no heredoc.
const ARITHMETIC = /^\$?\(\((?:[^()\n]|\([^()\n]*\))*\)\)/;
const HEREDOC_LOOKAHEAD = 256;
const MAX_DEPTH = 3;
const MAX_TARGETS = 64;
// Names made from the values of variables, counted apart: several values make several names.
const MAX_FILLED_TARGETS = 256;
// Names in the other folders the command can be in, counted apart as well.
const MAX_OTHER_TARGETS = 4096;
const MAX_GLOB_DIRS = 256;
const MAX_GLOB_RESULTS = 1024;

/* ------------------------------------------------------------------ heredocs */

/** The lines of one heredoc body starting at `from`, the index just past its terminator, and whether it has one. */
function readBody(cmd, from, { delim, strip }) {
  const lines = [];
  let i = from;
  let ended = false;
  while (i < cmd.length) {
    const nl = cmd.indexOf('\n', i);
    const end = nl === -1 ? cmd.length : nl;
    const line = strip ? cmd.slice(i, end).replace(/^\t+/, '') : cmd.slice(i, end);
    i = Math.min(end + 1, cmd.length);
    if (line === delim) { ended = true; break; }
    lines.push(line);
  }
  return { body: lines.join('\n'), next: i, ended };
}

/**
 * Step over one character that is inside quotes, or opens or closes a quote or a `$( … )`;
 * returns how many characters it consumed, or 0 when `ch` is ordinary command text. `stack`
 * holds the open contexts: `'` and `"` for quotes, `(` for a substitution or a group inside one, IN_BODY for a body that
 * the shell fills in, and a backtick for a command in it.
 */
const IN_BODY = 'body';
function stepQuoting(cmd, i, stack) {
  const ch = cmd[i];
  const top = stack[stack.length - 1];
  if (top === "'") { if (ch === "'") stack.pop(); return 1; }
  if (top === '"') {
    if (ch === '\\' && i + 1 < cmd.length) return 2;
    if (ch === '"') stack.pop();
    else if (ch === '$' && cmd[i + 1] === '(') { stack.push('('); return 2; }
    return 1;
  }
  if (ch === '\\' && i + 1 < cmd.length) return 2;
  if (ch === '`' && (top === IN_BODY || stack.includes('`'))) { if (top === IN_BODY) stack.push(ch); else while (stack.pop() !== ch); return 1; }
  if (top === IN_BODY) { if (ch === '$' && cmd[i + 1] === '(') { stack.push('('); return 2; } return 1; }
  if (ch === '"' || ch === "'") { stack.push(ch); return 1; }
  if (ch === '(' && stack.length) { stack.push('('); return 1; }
  if (ch === ')' && top === '(') { stack.pop(); return 1; }
  return 0;
}

/**
 * Lift every heredoc body out of `cmd` in one pass. The operator is replaced by a marker word
 * naming the body's index, so the tokenizer never reads body text as commands and each body can
 * be handed to the command it feeds. A heredoc inside `"$( … )"` is lifted too: that is how a
 * commit message or a pull-request body is usually passed (`git commit -m "$(cat <<'EOF' …)"`),
 * and its prose must not be read as redirections.
 *
 * `heredocs` says of each body how it was opened, whether the shell fills it in (no quote in the end word) and whether it
 * has an end. `inBody`: `cmd` is such a body itself. `keep`: the text says where each body ended, for withHeredocs().
 */
function liftHeredocs(cmd, { inBody = false, keep = false } = {}) {
  const chunks = [];
  const heredocs = [];
  const stack = inBody ? [IN_BODY] : [];
  let pending = [];
  let i = 0;
  step(cmd.length);
  while (i < cmd.length) {
    const at = stack.at(-1);
    const counts = at !== "'" && (cmd.startsWith('$((', i) || (at !== '"' && at !== IN_BODY && cmd.startsWith('((', i)));
    const quoted = (counts && ARITHMETIC.exec(cmd.slice(i, i + HEREDOC_LOOKAHEAD))?.[0].length) || stepQuoting(cmd, i, stack);
    if (quoted) { chunks.push(cmd.slice(i, i + quoted)); i += quoted; continue; }
    const ch = cmd[i];
    if (ch === '<' && cmd[i + 1] === '<' && cmd[i + 2] !== '<' && cmd[i - 1] !== '<') {
      const m = HEREDOC_OPEN.exec(cmd.slice(i, i + HEREDOC_LOOKAHEAD));
      if (m) {
        chunks.push(` <<${MARK}${heredocs.length + pending.length} `);
        pending.push({ typed: m[0], delim: m[2].replace(/\\(.)|['"]/g, '$1'), strip: m[1] === '-', filled: !/['"\\]/.test(m[2]) });
        i += m[0].length;
        continue;
      }
    }
    if (ch === '\n' && pending.length) {
      i += 1;
      for (const p of pending) {
        const { body, next, ended } = readBody(cmd, i, p);
        heredocs.push({ ...p, body, ended });
        i = next;
      }
      chunks.push('\n', ...(keep ? pending.map((_, n) => `${KEPT_END}${heredocs.length - pending.length + n}${KEPT_END}`) : []));
      pending = [];
      continue;
    }
    chunks.push(ch);
    i += 1;
  }
  return { text: chunks.join(''), heredocs };
}

/** A text with the heredocs that liftHeredocs() took out of it. */
const withHeredocs = (text, heredocs) => text.replace(KEPT, (_, n) => heredocs[n]?.typed ?? '').replace(KEPT_ENDS, (_, n) => `${heredocs[n].body}\n${heredocs[n].delim}\n`);

/** A shell takes the backslash from these signs when it fills in a body. */
const filledBody = (body) => body.replace(/\\([\\$`\n])/g, (_, ch) => (ch === '\n' ? '' : ch));

/* ------------------------------------------------------------------ one segment */

const clean = (word) => word.replaceAll(QUOTED_GT, '>');

/** The heredoc bodies and here-strings a segment's words attach to its standard input. */
function stdinTexts(ws, heredocs) {
  const out = [];
  ws.forEach((w, i) => {
    const m = HEREDOC_WORD.exec(w);
    const { body = '', filled = false } = heredocs[m?.[1]] ?? {};
    if (m) out.push(...new Set([body, filled ? filledBody(body) : body]));
    else if (w.startsWith('<<<')) out.push(clean(w.slice(3) || ws[i + 1] || ''));
  });
  return out;
}

/** The arguments of `sed -i` / `perl -i` that are the script, not a file. */
function inlineScripts(name, args, operands) {
  const takesScript = name === 'perl'
    ? (a) => /^-[A-Za-z]*[eE]$/.test(a)
    : (a) => a === '--expression' || a === '--file' || /^-[A-Za-z]*[ef]$/.test(a);
  const flagged = args.filter((a, i) => i > 0 && takesScript(args[i - 1]));
  if (flagged.length || name === 'perl') return flagged;
  const first = operands.find((o) => o !== '');
  return first === undefined ? [] : [first];
}

function isDirectory(target, cwd) {
  if (cwd === null || target.includes('$') || target.includes(SUBST)) return false;
  stepDisk();
  try { return fs.statSync(path.resolve(cwd || '.', target)).isDirectory(); } catch { return false; }
}

/**
 * cp, install, ln, mv and their kin: the destination, each source of a move (it is removed), and
 * destination/basename(source) when the destination is a directory. `writeTargets` adds that last
 * form always, which is right for the switchboard and wrong here: `cp yarn.lock /tmp/backup`
 * writes one file, not `/tmp/backup/yarn.lock`.
 */
function copyTargets({ name, args, operands }, state) {
  const dirs = optionValues(args, ['-t', '--target-directory']);
  const dest = dirs.length ? dirs[dirs.length - 1] : operands[operands.length - 1];
  step(dirs.length * operands.length + (dest?.length ?? 0) * operands.length);
  const sources = dirs.length ? operands.filter((o) => !dirs.includes(o)) : operands.slice(0, -1);
  if (dest === undefined) return [];
  const out = name === 'mv' ? sources.map((s) => [s]) : [];
  out.push([dest]);
  const intoDirectory = dirs.length > 0 || sources.length > 1 || /[\\/]$/.test(dest) || isDirectory(dest, state.cwd);
  if (!intoDirectory) return out;
  for (const src of sources) {
    const base = path.posix.basename(toPosix(src).replace(/\/+$/, ''));
    if (base && base !== '.' && base !== '..') out.push([`${toPosix(dest).replace(/\/+$/, '')}/${base}`]);
  }
  return out;
}

/**
 * Does a sed or perl invocation edit its operands in place? `writeTargets` reads any option
 * cluster holding an `i`, which also catches perl's `-Ilib` and `-Mstrict`; those read files.
 */
const editsInPlace = ({ name, args }) => IN_PLACE.has(name)
  && args.some((a) => a.startsWith('--in-place') || (/^-[A-Za-z]*i/.test(a) && !(name === 'perl' && /^-[IMm]/.test(a))));

/** Every (target, cwd) pair a segment writes a file to. */
function fileTargets(seg, state) {
  const redirections = seg.found.map((t) => [t]);
  if (NOT_FILES.has(seg.name)) return redirections;
  if (IN_PLACE.has(seg.name) && !editsInPlace(seg)) return redirections;
  if (seg.name === 'git' && !GIT_PATH_WRITERS.has(gitParts(seg.args, state).sub)) return redirections;
  if (DEST_LAST.has(seg.name) || seg.name === 'mv') return [...redirections, ...copyTargets(seg, state)];
  return writeTargets(seg, state);
}

/** The words after `-C` of a call of git. */
const gitFolderOf = (args) => args.filter((a, i) => args[i - 1] === '-C');
/** Notes in `state.unsure` the folder `now`, null too, when a word of `to` is no plain name or goes on from such a folder. */
function noteFolder(to, now, state, before) {
  if (!state.exact) return;
  const fromHere = !to.some((word) => isAbsolute(driveWord(toPosix(word))));
  if ((to.length && fromHere && state.unsure.has(before)) || !to.every((word) => plainWord(word, state))) state.unsure.add(now);
}

/** `name`, a value of `word`, with each folder for its `$PWD`: the ones it was made in, else this folder and those before it. */
function inFolders(name, word, folder, state) {
  if (!state.here || !name.includes('PWD')) return [name];
  const made = madeIn(word, state);
  return [...new Set((made?.length ? made : [folder, ...state.been]).map((f) => placedWord(name, null, f)))];
}

/** What one segment writes: its targets, the content it supplies, and any shell script it runs. */
function readSegment(ws, seg, { meta, heredocs, dialect, state, segIn = () => seg }) {
  step(ws.length);
  const { name, args, operands } = seg;
  const pwsh = dialect === 'powershell';
  const stdin = stdinTexts(ws, heredocs);
  const scriptArgs = editsInPlace(seg) ? inlineScripts(name, args, operands) : [];
  const contents = scriptArgs.map(clean);
  const scripts = [];
  const windows = []; // texts for PowerShell or cmd
  if (ECHO.has(name) || (pwsh && PWSH_CONTENT.has(name))) contents.push(args.map(clean).join(' '));
  if (pwsh && meta.literal) contents.push(ws.map(clean).join(' '));
  if (SHELLS.has(name)) {
    const at = args.findIndex((a) => /^-[A-Za-z]*c$/.test(a));
    if (at !== -1 && args[at + 1] !== undefined) scripts.push(clean(args[at + 1]));
    else if (!operands.length || operands[0] === '-') scripts.push(...stdin);
  } else if (textForWindowsShell(name, args) !== null) {
    windows.push(clean(textForWindowsShell(name, args)));
  } else if (PASSTHROUGH.has(name)) {
    contents.push(...stdin);
  }
  const skip = new Set(scriptArgs);
  // After a `cd` to a folder that is not told, a new state folder is left to the other project it may belong to (secondFolderOf).
  const plainly = (made) => (state.cwd === null ? made.filter(([, folder]) => folder === null) : made);
  const everywhere = (t) => [state.cwd, ...state.places].map((c) => [t, c]);
  // In each folder the command can be in; the ones beside `state.cwd` are marked, and counted apart.
  const targets = [state.cwd, ...state.places].flatMap((folder, at) => fileTargets(at ? segIn(folder) : seg, at ? { ...state, cwd: folder } : state)
    .filter(([t]) => t && !skip.has(t))
    .flatMap(([t, cwd = folder]) => [[t, cwd, false, at > 0], ...filledIn(t, state.values).flatMap((name) => inFolders(name, t, folder, state)).map((name, nth) => [name, isAbsolute(name) ? state.cwd : cwd, true, at > 0 || nth > 0])]));
  const folders = MAKES_FOLDERS.has(name) ? operands.flatMap(everywhere) : [];
  // What `scratch$X` can be depends on whether `scratch` is a folder (lib/state-names.mjs): these can make one.
  const made = MAKES_FOLDERS.has(name) ? folders.flatMap(([t, c]) => [[t, c], ...filledIn(t, state.values).map((n) => [n, c])])
    : DEST_LAST.has(name) || name === 'mv' ? targets.map(([t, c]) => [t, c]) : [];
  if (seg.name === 'git') noteFolder(gitFolderOf(args), gitParts(args, state).cwd, state, state.cwd);
  return { targets, contents, scripts, windows, unplain: state.exact && writesUnplain(seg, targets, state), made, created: plainly(DELETES.has(name) || name === 'find' ? folders : [...targets, ...folders]) };
}

/* ------------------------------------------------------------------ one command */

/** The words of `cmd` in one reading of its quotes, with the heredoc bodies apart. Nobody changes what it returns. */
function wordsOf(cmd, reading) {
  const { text, heredocs } = liftHeredocs(cmd.replaceAll(MARK, ' '));
  const { segments, meta } = tokenize(text, reading);
  return { heredocs, segments, meta };
}

/** What the walk of a text takes beside its letters: the maps of its values. Most inner texts are short, so this is most of their work. */
const WALK_STEPS = 300;
/**
 * Was this text walked in the same circumstances? What it adds is then there already. `folders` and the reading of the
 * quotes change nothing in a text without a backslash, to which no value and no home folder adds one. `out.here` is not asked
 * for: it changes only a text with `$PWD` in it or in its values, and of two passes over such a text one alone is `placed`.
 */
function walkedBefore(cmd, cwd, dialect, depth, out, { dqEscapes }, values, given, pwsh, others) {
  const nothing = !given.size && saysNothing(values);
  const plain = nothing && !out.home && dialect === 'bash' && !cmd.includes('\\');
  const key = JSON.stringify([cmd, cwd, dialect, depth, pwsh, out.home, out.placed, out.unsure.size, others.places, others.many, ...(nothing ? [] : [out.idOf(values), out.idOf(given)]), ...(plain ? [] : [dqEscapes, out.folders])]);
  if (out.walks.has(key)) return true;
  out.walks.add(key);
  return false;
}

/**
 * Walk `cmd` and append to `out.groups` one group per pipeline: the file targets of its stages
 * and the inline content they are fed. A redirection with no command (`{ …; } > f`, `( … ) > f`)
 * is fed everything the command has produced so far.
 */
function collect(typedText, cwd, dialect, depth, out, reading, values = new Map(), given = new Map(), pwsh = dialect === 'powershell' && depth === 0, others = { places: [], many: false }) {
  const cmd = out.here ? hereAs(typedText, dialect === 'powershell') : typedText;
  if (walkedBefore(cmd, cwd, dialect, depth, out, reading, values, given, pwsh, others)) return;
  step(WALK_STEPS);
  const { heredocs, segments: typed, meta } = out.wordsOf[reading.dqEscapes ? 'escapes' : 'plain'](cmd);
  const segments = out.home ? typed.map((ws) => ws.map((w) => (/PWD/.test(w) ? w : placedWord(w, out.home, null)))) : typed;
  // Judged twice for its quotes, a text has words in the reading that is not its shell's that nobody typed.
  const exact = pwsh ? !reading.dqEscapes : reading.dqEscapes || quoteReadings(cmd).length === 1;
  const state = { ...startFolders(cwd, others, out.keep), pwsh, here: out.here, folders: out.folders, exact, known: out.known, unsure: out.unsure, cdMentionedEmberdoor: false, real: new Map(), mentionsSwitchboard: false, madeIn: new Map(), given: new Set(), values: withValues(values, valuesOf(segments, meta, values)) };
  const walked = walkedCommands(segments, meta, { cwd, dialect, pwsh, folders: out.folders, values: state.values, files: out.files, where: out.where });
  // The files a variable can hold because a walk found them, beside what the command says of it.
  const files = walked.names.size || given.size ? new Map([...given, ...walked.names]) : null;
  const withFiles = files && withValues(state.values, files);
  const withHere = once(() => withValues(state.values, new Map([['PWD', ['/']]])));
  /**
   * The folders that a word with names in it can be, and whether it is for `sure` one of them; null when none is told.
   * `before`: what was said of a word for another folder, the same where the folders its values were made in are known.
   */
  const told = (word, folder, before) => {
    if (!word?.includes('$')) return null;
    if (before.has(word)) return before.get(word);
    const inside = `${clean(word)}/.`; // a word that is only a name has nothing for filledIn() to say
    const names = filledIn(inside, state.values).flatMap((name) => inFolders(name, word, folder, state));
    const folders = names.filter((name) => !name.includes('$'));
    if (!folders.length) return null;
    const said = { folders, sure: folders.length === names.length && namesIn(word).every((name) => state.given.has(name)) && surelyKnown(inside, withHere()) };
    if (state.here && folders.every(isAbsolute) && madeIn(word, state)?.length) before.set(word, said);
    return said;
  };
  const inParts = { pwsh: dialect === 'powershell', branches: segments.some((ws) => ws.includes('case')) };
  const produced = [];
  let group = null;
  segments.forEach((words, i) => {
    enterPart(words, meta[i], meta[i - 1]?.end, state, inParts);
    if (!group || meta[i - 1].end !== '|') { group = { targets: [], contents: [], unplaced: [], as: out.home || out.here ? 'placed' : 'typed' }; out.groups.push(group); }
    const inFolder = (folder) => (out.here ? words.map((w) => placedWord(w, null, folder)) : words);
    const ws = inFolder(state.cwd);
    const seg = parse(ws);
    if (changesFolder(seg.name)) {
      const from = state.cwd;
      const next = segments[i + 1] && parse(segments[i + 1]).name;
      const to = (folder) => (out.here ? parse(inFolder(folder)) : seg).operands[0];
      const before = new Map();
      changeFolder(seg, { to, told: (folder) => told(to(folder), folder, before), before: meta[i - 1]?.end, after: meta[i].end, next, home: pwsh ? null : out.home, isFolder: out.isFolder }, state);
      if (seg.operands[0]) noteFolder([seg.operands[0]], state.cwd, state, from);
    }
    noteMade(words, { before: meta[i - 1]?.end, after: meta[i].end }, state);
    const piece = readSegment(ws, seg, { meta: meta[i], heredocs, dialect, state, segIn: out.here ? (folder) => parse(inFolder(folder)) : undefined });
    leavePart(words, meta[i], state, inParts);
    if (state.many && piece.targets.some(([t]) => !isAbsolute(clean(t)) && !DEVICE.test(clean(t)))) out.overflow = true;
    group.targets.push(...piece.targets);
    if (out.placed) group.unplaced.push(...piece.targets.flatMap(([t, c, filled]) => (filled ? [] : tailOf(t, c, state.values))));
    out.unplain ||= piece.unplain;
    out.open.push(...piece.targets.flatMap(([t, c, filled]) => shapesOfTarget(t === ws.at(-1) ? t + meta[i].rest : t, filled, state.values).map((s) => [s, c])));
    group.targets.push(...piece.targets.filter(([, , filled]) => !filled).flatMap(([t, c, , other]) => emptied(t, state.values).map((name) => [name, c, true, other])));
    if (withFiles) group.targets.push(...piece.targets.filter(([, , filled]) => !filled).flatMap(([t, c, , other]) => (t.includes('$') ? filledIn(t, withFiles) : []).map((name) => [name, c, true, other])));
    for (const { words, file, cwd: from } of walked.at.get(i) ?? []) {
      const inner = parse(words);
      const own = { ...state, cwd: from, places: [] };
      const does = readSegment(words, inner, { meta: { literal: false }, heredocs: [], dialect, state: own });
      group.targets.push(...does.targets.map(([t, c]) => [t, c, true]));
      const text = scriptWithArguments(inner, file);
      if (text !== null && depth >= MAX_DEPTH) out.overflow = true;
      else if (text !== null) collect(text, from, dialect, depth + 1, out, reading, state.values);
    }
    group.contents.push(...piece.contents);
    out.created.push(...piece.created);
    out.made.push(...piece.made);
    out.notKnown.push(...piece.targets.filter(([t, , filled]) => !filled && notKnown(t, state.values)).map(([t]) => t));
    produced.push(...piece.contents);
    if (!seg.name && piece.targets.length) {
      step(produced.reduce((sum, text) => sum + text.length + 1, 0));
      group.contents.push(...produced);
    }
    out.scripts.push(...piece.scripts);
    for (const text of piece.windows) {
      if (depth >= MAX_DEPTH) out.overflow = true;
      else for (const read of quoteReadings(text)) collect(text, state.cwd, 'powershell', depth + 1, out, read, state.values, files ?? undefined, true, { places: state.places, many: state.many });
    }
    for (const script of piece.scripts) {
      if (depth >= MAX_DEPTH) out.overflow = true;
      else for (const read of new Set([script, ...out.hiddenIn[dialect](script)])) collect(read, state.cwd, dialect, depth + 1, out, reading, state.values, files ?? undefined, undefined, { places: state.places, many: state.many });
    }
  });
}

/** What is left of a target whose folder the command does not tell: `[tail]`, else `[]`. */
function tailOf(t, cwd, values) {
  const parts = toPosix(withSubst(clean(t))).split('/');
  const from = parts.findIndex((p) => !p.includes(SUBST) && !p.startsWith('~'));
  if (from === -1) return [];
  const tail = [path.posix.normalize(parts.slice(from).join('/'))];
  if (from > 0) return parts[0] !== '' && (parts[0].startsWith('~') || notKnown(t, values)) ? tail : [];
  return cwd === null && !isAbsolute(clean(t)) ? tail : [];
}

/** What a target can be where the command does not say all of it. A value that is known is a target of its own. */
function shapesOfTarget(t, filled, values) {
  if ((filled && t.includes('$')) || !canEndAsStateFile(t)) return [];
  if (!t.includes('$')) return [t];
  return surelyKnown(clean(t), values) ? [] : shapesOf(withOutputs(t), values);
}

/** A value is known only if its assignment happened: the state files that a target is with some of its names empty. */
function emptied(t, values) {
  const word = clean(t);
  return word.includes('$') && surelyKnown(word, values) ? orEmpty(word, values).filter(endsAsStateFile) : [];
}

/** `sh -c 'rm "$1"' _ FILE`: the text the shell runs, with FILE for each of `$1`, `$@` and `for f; do`; null for another command. */
function scriptWithArguments({ name, args }, file) {
  const at = SHELLS.has(name) ? args.findIndex((a) => /^-[A-Za-z]*c$/.test(a)) : -1;
  if (at === -1 || args[at + 1] === undefined) return null;
  const script = clean(args[at + 1]);
  if (file === undefined || !args.slice(at + 2).includes(file)) return script;
  const value = `'${file.replaceAll("'", '')}'`;
  return `walked=${value}\n${script.replace(/\$(?:([0-9@*])|\{([0-9@*])(?=[^A-Za-z0-9_]))/g, (_, plain) => (plain ? '${walked}' : '${walked')).replace(/\bfor[ \t]+(\w+)[ \t]*[;\n]?\s*do\b/g, `for $1 in ${value}; do`)}`;
}

/** A file name with something in it that the command does not say. */
const notKnown = (t, values) => {
  if (!withUnknown(clean(t)).includes(SUBST)) return false;
  const names = filledIn(t, values);
  return !names.length || names.some((n) => n.includes('$'));
};

/**
 * What the tokenizer does not split off: a command inside "…", one an option starts, the words after a `$(…)`, and what
 * the shell runs in the body of a heredoc. A body with no end may be none, as after a shift over two lines: then it is the commands below.
 */
function hiddenCommands(cmd, pwsh) {
  const { text: lifted, heredocs } = liftHeredocs(cmd.replaceAll(MARK, ' '));
  const text = lifted.replace(MARKED, ' ');
  const found = everyCommand(text, { pwsh, quotedOnly: true }).filter((t) => t !== text);
  const inBodies = heredocs.flatMap((h) => [...(h.ended ? [] : [h.body]), ...(h.filled && !pwsh ? innerCommands(h.body, { inBody: true }) : [])]);
  return [...new Set([...found, ...(pwsh || !heredocs.length ? [] : innerCommands(cmd)), ...inBodies.flatMap((t) => [t, ...hiddenCommands(t, pwsh)])])];
}

/** The commands inside a text, each with its heredocs: all of a body, and of another text those in "…" that have one. */
function innerCommands(cmd, { inBody = false } = {}) {
  if (!/[`(]/.test(cmd)) return [];
  const { text, heredocs } = liftHeredocs(cmd.replaceAll(MARK, ' ').replaceAll(KEPT_END, ' '), { inBody, keep: true });
  return nestedCommands(text, { body: inBody }).slice(0, -1).filter((n) => inBody || (n.quoted && n.text.includes(MARK))).map((n) => withHeredocs(n.text, heredocs));
}

/* ------------------------------------------------------------------ resolution */

/** What is in a folder, read from the disk once for one command; null past the budget, which counts every look. */
function listDir(dir, { budget, listed }) {
  step(dir.length);
  budget.dirs -= 1;
  if (budget.dirs < 0) return null;
  if (!listed.has(dir)) listed.set(dir, entriesOf(dir));
  return listed.get(dir);
}
function entriesOf(dir) {
  stepDisk();
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { /* not there, or not to be read */ }
  step(entries.length);
  return entries;
}

/** `dirs` and every directory below them, breadth first, or null past the budget. */
function descend(dirs, ctx) {
  const all = [...dirs];
  for (let i = 0; i < all.length; i += 1) {
    const entries = listDir(all[i], ctx);
    if (entries === null || all.length > MAX_GLOB_RESULTS) return null;
    for (const e of entries) if (e.isDirectory()) all.push(path.posix.join(all[i], e.name));
  }
  return all;
}

/**
 * The paths an absolute glob names on disk, as the shell would expand it; the pattern itself
 * when nothing matches (the shell then passes it through literally); null past the budget.
 * `**` is walked recursively, which is what zsh and bash's globstar do.
 */
function expandOnDisk(pattern, ctx) {
  const parts = pattern.split('/');
  let found = [parts[0] === '' ? '/' : `${parts[0]}/`];
  for (const part of parts.slice(1)) {
    if (!part) continue;
    if (!GLOB_CHARS.test(part)) { found = found.map((f) => path.posix.join(f, part)); continue; }
    if (part === '**') { found = descend(found, ctx); if (found === null) return null; continue; }
    const next = [];
    for (const dir of found) {
      const entries = listDir(dir, ctx);
      if (entries === null) return null;
      for (const e of entries) if (globCouldBe(part, e.name)) next.push(path.posix.join(dir, e.name));
      if (next.length > MAX_GLOB_RESULTS) return null;
    }
    found = next;
  }
  return found.length ? found : [pattern];
}

const pureSubst = (part) => part.length > 0 && [...part].every((c) => c === SUBST);

/** How a word may be spelled as a path: shell escapes removed, or backslashes as separators. */
function spellings(word, dialect) {
  step(word.length);
  const unescaped = clean(word).replace(/\\(.)/g, '$1');
  const separators = toPosix(clean(word));
  return dialect === 'powershell' || process.platform === 'win32' ? [...new Set([separators, unescaped])] : [unescaped];
}

/**
 * The absolute paths one spelling of a target names: `{ files }`, `{ unknown: true }` when it is
 * built only from a substitution, or `{ overflow: true }` when it is too wide to expand.
 */
function resolveSpelling(spelling, cwd, ctx) {
  let t = spelling === '~' || spelling.startsWith('~/') ? `${toPosix(os.homedir())}${spelling.slice(1)}` : spelling;
  let dir = cwd === null ? ctx.fallback : isAbsolute(cwd) ? cwd : path.posix.join(ctx.fallback, cwd || '.');
  t = withSubst(driveWord(t));
  if (t.includes(SUBST)) {
    const parts = t.split('/');
    const literalFrom = parts.findIndex((p) => !pureSubst(p));
    if (literalFrom === -1) return { unknown: true };
    // A leading variable directory: only the tail can be read, judged as if in the project root.
    if (literalFrom > 0) { t = parts.slice(literalFrom).join('/'); dir = ctx.fallback; }
    t = t.replaceAll(SUBST, 'x');
  }
  const expanded = expandBraces(t);
  if (expanded === null) return { overflow: true };
  const files = [];
  for (const e of expanded) {
    const abs = resolveAgainst(dir, e); // also in PowerShell: what `/c/x` can mean there is judged as the drive
    const onDisk = GLOB_CHARS.test(abs) ? expandOnDisk(abs, ctx) : [abs];
    if (onDisk === null) return { overflow: true };
    files.push(...onDisk);
  }
  return { files };
}

/** Every file a target word names, or null when it is not a file at all (/dev/null, `-`). */
function resolveTarget(word, cwd, ctx) {
  const real = spellings(word, ctx.dialect).filter((s) => s && s !== '-' && !DEVICE.test(s));
  if (!real.length) return null;
  const out = { files: [], unknown: false, overflow: false };
  for (const s of real) {
    const r = resolveSpelling(s, cwd, ctx);
    out.unknown ||= Boolean(r.unknown);
    out.overflow ||= Boolean(r.overflow);
    for (const f of r.files || []) {
      ctx.budget.targets -= 1;
      if (ctx.budget.targets < 0) { out.overflow = true; return out; }
      out.files.push(f);
    }
  }
  return out;
}

/* ------------------------------------------------------------------ judgement */

const NAMES_STATE = new RegExp(STATE_DIRS.map((d) => d.replace('.', '\\.')).join('|'), 'i');

/**
 * The second state folder a command would create (lib/state-folder-rules.mjs), or null. Only where
 * the command says so plainly: a path under a variable or after a `cd` that cannot be followed is
 * left alone, because the folder may belong to another project, and nothing is loosened by it.
 */
function secondFolderOf(created, where) {
  const ctx = { ...where, budget: { targets: MAX_TARGETS, dirs: MAX_GLOB_DIRS } };
  for (const [word, dir] of created) {
    if (dir === null || !NAMES_STATE.test(word) || withSubst(clean(word)).includes(SUBST)) continue;
    const hit = (resolveTarget(word, dir, ctx)?.files ?? []).map(secondFolder).find(Boolean);
    if (hit) return hit;
  }
  return null;
}

/**
 * Judge every write `cmd` makes by the rules of lib/write-rules.mjs.
 *
 * @param {string} cmd  the command as the shell tool received it
 * @param {{ policy: object, stateRoot: string, cwd?: string, dialect?: 'bash'|'powershell' }} where
 *        `policy` from gatePolicy(), `stateRoot` from projectRoot(), `cwd` the session's
 *        working directory
 * @returns {{ secret: { detector: object, rel: string|null }|null,
 *             protected: { rel: string, realRel: string|null, hit: string }|null,
 *             second: { own: string, other: string }|null, unchecked: boolean }}
 *          `secret`: inline content written to a non-exempt file trips a detector (the scan runs
 *          only when `secretScan` is on). `protected`: a target matches a protected glob.
 *          `second`: the command would create a state folder beside the one the project has.
 *          `held`: a file that cannot be told, `{ target, name, hit }`, where the command holds a protected name.
 *          `watched`: the writes to a file for which the caller's `watched(file)` says `what` it is, `{ target, rel, contents, what }`.
 *          One whose folder is not told is `unplaced` when `watched.unplaced(tail)` says that its name can be such a file.
 *          `unplain`: on Windows, a write by a name that can stand for another file (lib/unplain-writes.mjs); the gate asks.
 *          `unchecked`: something was too wide or too deep to read; the gate asks.
 */
export function judgeShellWrites(cmd, { policy, stateRoot, cwd = '', dialect = 'bash', watched = () => null }) {
  // Both readings of a backslash inside double quotes (lib/switchboard-write.mjs, tokenize): a
  // target or a secret either one finds is judged.
  const typed = String(cmd);
  // And every text the shell may read in it (lib/shell-comments.mjs): where a backslash joins two lines, `<\`
  // and `<<` are a here-string, and the lines below it commands.
  const pwsh = dialect === 'powershell';
  const readings = shellReadings(typed, { pwsh });
  const ctx = { dialect, fallback: toPosix(policy.root), listed: new Map() };
  // Each reading of the folders has its own allowance: one and the same name is spelled differently in the two.
  const allowances = () => Object.fromEntries(Object.entries({ plain: MAX_TARGETS, filled: MAX_FILLED_TARGETS, other: MAX_OTHER_TARGETS }).map(([kind, targets]) => [kind, { ...ctx, budget: { targets, dirs: MAX_GLOB_DIRS } }]));
  const allowed = { typed: allowances(), placed: allowances() };
  const folders = { ...ctx, budget: { targets: MAX_FILLED_TARGETS, dirs: MAX_GLOB_DIRS } };
  const foldersOf = once((key) => {
    const named = resolveTarget(...JSON.parse(key), folders);
    found.overflow ||= Boolean(named?.overflow);
    return named?.files ?? [];
  });
  let ids = 0;
  const found = {
    groups: [], created: [], made: [], notKnown: [], open: [], scripts: [], overflow: false, unplain: false, unsure: new Set(),
    here: false, home: null, // this pass has `$PWD`, or the home folder, filled in
    placed: true, // it is the last pass of its text: the one that says which folders are not told
    folders: null, // how a backslash is read in the folders of this pass (folderReadings)
    known: knownFolders([cwd, policy.root, stateRoot, os.tmpdir(), os.homedir()]),
    keep: [cwd && driveFolder(toPosix(cwd), { pwsh }), toPosix(policy.root)],
    isFolder: once((dir) => isDirectory('.', dir)),
    files: stateFiles([...policy.chain, stateRoot]),
    where: (word, from) => foldersOf(JSON.stringify([word, from])),
    walks: new Set(),
    idOf: once(() => ids += 1),
    // An inner text comes back in each pass below, up to twelve times on Windows, and says the same each time.
    wordsOf: { plain: once((text) => wordsOf(text, { dqEscapes: false })), escapes: once((text) => wordsOf(text, { dqEscapes: true })) },
    hiddenIn: { bash: once((text) => hiddenCommands(text, false)), powershell: once((text) => hiddenCommands(text, true)) },
  };
  const whole = tokenize(liftHeredocs(typed.replaceAll(MARK, ' ')).text);
  const values = valuesOf(whole.segments, whole.meta);
  for (const text of new Set([...readings, ...readings.flatMap(found.hiddenIn[dialect])])) for (const reading of quoteReadings(text)) {
    const home = NAMES_HOME.test(text) && !SETS_HOME.test(typed) ? homeFolder() : null;
    const here = namesHere(text) && !SETS_HERE.test(typed);
    const typedOnly = { home: null, here: false };
    const passes = home || here ? [typedOnly, { home, here }] : [typedOnly];
    for (const as of folderReadings(text)) for (const pass of passes) {
      Object.assign(found, { folders: as, ...pass, placed: pass === passes.at(-1) });
      collect(text, cwd ? driveFolder(toPosix(cwd), { pwsh }) : '', dialect, 0, found, reading, values);
    }
  }
  const verdict = { secret: null, protected: null, unchecked: found.overflow, second: secondFolderOf(found.created, ctx), held: null, watched: [], unplain: found.unplain };
  const judged = new Set();
  const known = new Map();
  // A file is looked up on the disk once, however many writes name it. The key is the name as it is spelled.
  const seen = newPlaces();
  const namesOf = once((file) => writeNames({ policy, stateRoot, cwd: stateRoot, file, seen }));
  const protectedBy = protectedFinder(policy.cfg.protectedPaths);
  const globOf = once(({ names }) => protectedBy(names));
  for (const group of found.groups) {
    const key = JSON.stringify([group.targets, group.contents, group.unplaced]);
    if (judged.has(key)) continue;
    judged.add(key);
    for (const tail of group.unplaced) if (watched.unplaced?.(tail)) verdict.watched.push({ target: null, rel: tail, contents: group.contents, what: 'unplaced' });
    // One word is met many times and in several texts: it is judged once, and counts once against the budget.
    const resolved = [...new Set(group.targets.map((target) => JSON.stringify(target)))].map((name) => {
      const [word, from, filled, other] = JSON.parse(name);
      if (!known.has(name)) known.set(name, resolveTarget(word, from, allowed[group.as][other ? 'other' : filled ? 'filled' : 'plain']));
      return known.get(name);
    }).filter(Boolean);
    if (!resolved.length) continue;
    const named = resolved.flatMap((r) => r.files.map(namesOf));
    const opaque = resolved.some((r) => r.unknown || r.overflow);
    verdict.unchecked ||= resolved.some((r) => r.overflow);
    // The exemptions hold only when every target of the pipeline is provably exempt.
    if (!verdict.secret && group.contents.length && (opaque || !named.every(secretExempt))) {
      const detector = secretIn(policy.cfg, group.contents.join('\n'));
      if (detector) verdict.secret = { detector, rel: named[0]?.rel ?? null };
    }
    for (const n of named) {
      const what = watched(n.target);
      // `cp a.md .claude/`: the file that it writes in there is named beside the folder. Not so when the folder is not
      // there, which `a` then becomes, nor with a program that can copy what is in `a`, nor with `a/*`.
      const inside = what === 'folder' && !/\b(?:rsync|ditto)\b/.test(typed) && !group.targets.some(([t]) => mayBeSettings(t)) && isDirectory(n.target, ctx.fallback) && named.some((o) => path.dirname(o.target) === n.target);
      if (what && !inside) verdict.watched.push({ target: n.target, rel: n.rel, contents: group.contents, what });
    }
    // The first protected target is reported, except that an always-asked one replaces it: an
    // override covers the first kind only, and must not hide the second.
    for (const n of isAlwaysAsked(verdict.protected?.hit) ? [] : named) {
      const hit = globOf(n);
      if (hit && (!verdict.protected || isAlwaysAsked(hit))) verdict.protected = { rel: n.rel, realRel: n.realRel, hit };
    }
  }
  // A file under a state folder whose name is not known is the tenant file, or a settings file, when it can be.
  const view = folderView(() => found.made.flatMap(([word, from]) => found.where(word, from)));
  if (!isAlwaysAsked(verdict.protected?.hit)) {
    for (const [word, from] of new Map(found.open.map((o) => [`${o[0]} ${o[1]}`, o])).values()) {
      const dir = from === null ? ctx.fallback : isAbsolute(from) ? from : path.posix.join(ctx.fallback, from || '.');
      const home = (s) => (s === '~' || s.startsWith('~/') ? `${toPosix(os.homedir())}${s.slice(1)}` : s);
      const n = spellings(word, dialect).flatMap((s) => possibleStateFiles(home(s), dir, ctx.fallback, view)).map(namesOf).find((x) => isAlwaysAsked(globOf(x)) || ALWAYS_PROTECTED.includes(globOf(x)));
      if (n) { verdict.protected = { rel: n.rel, realRel: n.realRel, hit: globOf(n), possible: true }; break; }
    }
  }
  if (dialect === 'bash') {
    const names = (name) => [path.posix.normalize(name), path.posix.basename(name)];
    const held = heldTarget([...new Set(found.notKnown)], [...readings, ...found.scripts], (name) => protectedBy(names(name)));
    if (held?.name) verdict.held = held;
    verdict.unchecked ||= held?.name === null;
  }
  return verdict;
}
