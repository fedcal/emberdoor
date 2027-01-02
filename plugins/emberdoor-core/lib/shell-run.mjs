/**
 * What a shell line ran, in order: verification commands by kind, and file writes (ROADMAP M94).
 *
 * A verification command is credited only on positive evidence (review finding H2): the line is
 * one the reader fully understands, the command's exit status is the line's, it ran in the
 * project, in the foreground, and nothing told it to skip, to run nothing or to ignore failures.
 * Anything else is reported with the reason it proves nothing (`maskedBy`), never as a pass.
 *
 * The exit status of a command is the line's when:
 *  - it is not preceded by `||`, and every separator after it in its list is `&&`;
 *  - in a pipeline it is the last command, or `pipefail` is in force;
 *  - its list is the last of the line, or ends in `|| exit N` (N not 0), or `set -e` is in force
 *    and the command is alone in its list (in `a && b` under `set -e`, a failing `a` does not exit).
 * `set -e` and `set -o pipefail` count only at the start of a list, outside a pipeline and before
 * any `--`. Node standard library only.
 */
import fs from 'node:fs';
import { startsAnother } from './starting-programs.mjs';
import { longOptions } from './shell-options.mjs';
import path from 'node:path';
import { tokenize, parse, writeTargets, toPosix, isAbsolute, CD, IN_PLACE, QUOTED_GT, SUBST } from './switchboard-write.mjs';
import { loadStacks } from './stack-data.mjs';
import { classify, headOf, COMPOUND, environmentFlaw, toolName, optionFlaw } from './shell-classify.mjs';
import { isNonCode, ignoredTarget, opaqueWrite, withoutDir, powershellTarget, hasExtension, NOT_FILES, REMOVERS, UNKNOWN_FILE, UNKNOWN_HERE, INTERPRETERS, scriptTargets } from './shell-edits.mjs';
import { plainLine, GROUP } from './shell-line.mjs';
import { mayChange } from './tree-change.mjs';
import { countsATest, scriptOf } from './test-reach.mjs';
import { projectPlaces, expandPath } from './project-paths.mjs';
import { homeFolder } from './shell-home.mjs';
import { shownCommand } from './shown-command.mjs';
import { shownOutput, mostLines, canPrint, echoed } from './hidden-exit.mjs';
import { expandNames, settledNames, setsUnseen, assign, inherit } from './shell-vars.mjs';
import { startOf, startWithin, plainParts } from './shell-flow.mjs';

// Commands that change what a later word means or what the line's exit status is.
/** How deep a substitution or a `bash -c` is followed; deeper, it is a write of files not known. */
const MAX_DEPTH = 3;
/** Builtins that set variables for every later command, as `export` does. */
const SETTERS = new Set(['export', 'declare', 'typeset', 'readonly', 'local']);
/** `[IO.File]::WriteAllText(…)` and the like: .NET writes PowerShell runs without a cmdlet. */
const DOTNET_WRITE = /\[(?:System\.)?IO\.(?:File|Directory)\]::(?:Write|Append|Create|Copy|Move|Delete|Replace|Open)/i;
/** Output a redirection writes, not code: a log, a report, a table. Not the files a build reads. */
const OUTPUT_FILE = /\.(?:log|txt|out|csv|tsv|tap)$/i;
const BUILD_READS = /(?:^|\/)(?:requirements|constraints|cmakelists|[\w-]*requirements)[\w.-]*\.txt$/i;
const REWIRES = new Set(['trap', 'alias', 'unalias', 'eval', 'source', '.', 'shopt', 'enable', 'hash', 'exit', 'return', 'logout', 'function']);
const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh']);
const QUIET = new Set(['', 'cd', 'echo', 'printf', 'true', 'set', 'export', 'exit', 'false', ':']);
const MATCHERS = new Set(['grep', 'egrep', 'fgrep', 'rg', 'diff']);
const PACKAGE_TOOLS = new Set(['npm', 'pnpm', 'yarn', 'bun']);
const MANY = new Set(['turbo', 'nx', 'lerna']);
const AWAY = /^(?:--prefix|--cwd|--dir|--directory|--project-dir|--manifest-path|--rootdir|-C)(?:=(.*))?$/;
/** Branch names and tags that look like file names: `v1.2.3`, `release-2.0`. */
const VERSION_LIKE = /^(?:[\w-]{0,60}[-/])?v?\d+(?:\.\d+)+(?:[-+][\w.]+)?$/;

/** `source .venv/bin/activate`: sourcing a virtual environment of the project is how its tools are reached. */
const activates = (sg) => (sg.name === 'source' || sg.name === '.') && sg.args.length === 1
  && /^(?:\.\/)?(?:[\w.-]+\/)?\.?venv\/(?:bin|Scripts)\/activate(?:\.(?:sh|fish|csh|ps1))?$/.test(toPosix(sg.args[0]));

/** `|| exit 1`, `|| exit`, `|| false`: the last pipeline of a list that makes any failure the line's. */
const failsLine = (sg) => sg && ((sg.name === 'exit' && (sg.args.length === 0 || /^[1-9]\d{0,2}$/.test(sg.args[0]))) || (sg.name === 'false' && !sg.args.length));

/**
 * The flags of a `set` command: what it turns on and off, and whether it is one the reader cannot
 * follow (`set -n` reads commands without running them).
 */
function setFlags(args) {
  const out = { errexit: null, pipefail: null, unknown: false };
  for (let a = 0; a < args.length; a += 1) {
    const t = args[a];
    if (t === '--' || t === '-') break; // what follows is positional parameters
    if (!/^[-+][A-Za-z]+$/.test(t)) break;
    const on = t[0] === '-';
    if (/n/.test(t)) out.unknown = true;
    if (t.includes('e')) out.errexit = on;
    if (t.endsWith('o')) {
      const name = args[a + 1];
      a += 1;
      if (name === 'pipefail') out.pipefail = on;
      else if (name === 'errexit') out.errexit = on;
      else if (!/^(?:nounset|xtrace|verbose|noglob|noclobber|allexport|posix|vi|emacs|history|monitor|notify|ignoreeof|hashall|braceexpand|physical|privileged|keyword|errtrace|functrace|interactive-comments|onecmd)$/.test(name ?? '')) out.unknown = true;
    }
  }
  return out;
}

/** The line inside `bash -c "…"` and the options it starts with; null when the shell is not run that way. */
function shellLine(seg) {
  const start = { errexit: false, pipefail: false, construct: false };
  const args = longOptions(seg.name, seg.args);
  for (let a = 0; a < args.length; a += 1) {
    const t = args[a];
    if (/^--(?:norc|noprofile|login|posix)$/.test(t)) continue;
    if (t === '-o' || t === '+o') { if (args[a + 1] === 'pipefail') start.pipefail = t === '-o'; else if (args[a + 1] === 'errexit') start.errexit = t === '-o'; else start.construct = true; a += 1; continue; }
    if (!/^-[A-Za-z]+$/.test(t)) return null; // a script comes first: `bash ./x.sh -c …` runs the script
    if (/[^lieuxcvo]/.test(t.slice(1))) start.construct = true; // -n reads without running, and the rest is not known
    if (t.includes('e')) start.errexit = true;
    if (t.endsWith('o')) { if (args[a + 1] === 'pipefail') start.pipefail = true; else if (args[a + 1] !== 'errexit') start.construct = true; else start.errexit = true; a += 1; continue; }
    if (t.includes('c')) return typeof args[a + 1] === 'string' ? { line: args[a + 1].replace(new RegExp(QUOTED_GT, 'g'), '>'), start } : null;
  }
  return null;
}

/** The pipelines of each list: lists end at `;`, a newline or `&`; pipelines are joined by `&&` and `||`. */
function listsOf(meta) {
  const lists = [];
  let list = { pipelines: [], end: '' };
  let pipeline = { segs: [], before: null };
  for (let k = 0; k < meta.length; k += 1) {
    pipeline.segs.push(k);
    const sep = meta[k].end;
    if (sep === '|') continue;
    list.pipelines.push(pipeline);
    if (sep === '&&' || sep === '||') { pipeline = { segs: [], before: sep }; continue; }
    list.end = sep;
    lists.push(list);
    list = { pipelines: [], end: '' };
    pipeline = { segs: [], before: null };
  }
  if (pipeline.segs.length) list.pipelines.push(pipeline);
  if (list.pipelines.length) lists.push(list);
  return lists;
}

/**
 * Why the exit status of the command at `seg` (pipeline `p` of list `l`) is not the line's; null when it is.
 */
function listReason(lists, l, p, seg, segs, state) {
  const list = lists[l];
  const pipeline = list.pipelines[p];
  if (list.end === '&') return 'background';
  if (pipeline.before === '||') return 'list';
  if (seg !== pipeline.segs.at(-1) && !state.pipefail) return 'list';
  let guarded = false;
  for (let q = p + 1; q < list.pipelines.length; q += 1) {
    const next = list.pipelines[q];
    if (next.before === '&&') continue;
    if (q === list.pipelines.length - 1 && next.segs.length === 1 && failsLine(segs[next.segs[0]])) { guarded = true; continue; }
    return 'list';
  }
  const later = lists.slice(l + 1).some((x) => x.pipelines.length);
  if (!later || guarded) return null;
  if (state.errexit && list.pipelines.length === 1) return null;
  return 'list';
}

/** `git restore --staged f` and a reset that is not hard change the index and HEAD, not a file in the working tree. */
function indexOnly(seg) {
  if (seg.name !== 'git') return false;
  const has = (long, short) => seg.args.some((x) => x === long || new RegExp(`^-[A-Za-z]*${short}`).test(x));
  if (seg.operands[0] === 'restore') return has('--staged', 'S') && !has('--worktree', 'W');
  if (seg.operands[0] === 'reset') return !seg.args.some((x) => /^--(?:hard|merge|keep)$/.test(x));
  return false;
}

/** Does it run the tests of several packages, one after another? The end of its output is then the end of the last one only. */
function runsSeveral(seg, dir) {
  if (MANY.has(seg.name) || seg.args.some((a) => /^(?:-ws|--workspaces|-r|--recursive|--no-fail-fast)$/.test(a) || MANY.has(a))) return true;
  if (!PACKAGE_TOOLS.has(seg.name) || dir === null) return false;
  try { return Boolean(JSON.parse(fs.readFileSync(path.join(dir, 'package.json'), 'utf8')).workspaces); } catch { return false; }
}

/** The directory a `cd` leads to: a path, or null when it cannot be known. */
function changeTo(seg, cwd, home) {
  if (seg.name === 'popd' || cwd === null) return null;
  const ops = seg.args.filter((a) => a !== '--' && !/^-[LPe@]$/.test(a));
  if (ops.length > 1) return null;
  const to = ops.length ? ops[0] : '~';
  if (to === '-') return null;
  const full = expandPath(to, { cwd, home });
  if (full === null) return null;
  return isAbsolute(full) ? path.posix.normalize(full) : path.posix.normalize(path.posix.join(cwd, full));
}

/** Commands that change files they do not name, without writing code: a merge, a stash, `find … -delete`, `xargs sed -i`. */
function changesTree(seg) {
  const [sub, next] = seg.operands;
  if (seg.name === 'git') return ['merge', 'pull', 'rebase'].includes(sub) || (sub === 'stash' && !['list', 'show', 'drop', 'clear', 'create', 'store'].includes(next));
  if (seg.name === 'gh') return sub === 'pr' && next === 'checkout';
  if (seg.name === 'find') return seg.args.includes('-delete');
  return seg.name === 'xargs' && seg.args.some((a) => IN_PLACE.has(a)) && seg.args.some((a) => /^-i/.test(a));
}

/** The files a segment writes: names, and UNKNOWN_FILE for one it does not name. `soft`: it changes files without writing code (a branch switch). */
function writesOf(seg, state, data, known) {
  const ps = powershellTarget(seg);
  if (ps !== undefined) return { files: [ps, ...seg.found], soft: false };
  if (opaqueWrite(seg, data)) return { files: [UNKNOWN_HERE], soft: false }; // `git apply`, `git stash pop`: code that came in
  let targets = [];
  try { targets = writeTargets(seg, { cwd: '' }); } catch { targets = []; }
  let files = NOT_FILES.has(seg.name) ? seg.found : targets.map(([t]) => String(t ?? ''));
  // `grep … > out.txt`: what a redirection writes to a log or a table is output, not code.
  files = files.filter((t) => !(seg.found.includes(t) && OUTPUT_FILE.test(t) && !BUILD_READS.test(toPosix(t))));
  // `cp x.bak docs/page.md` offers `docs/page.md/x.bak` too, in case the target is a directory.
  files = files.filter((t) => !files.some((o) => o !== t && hasExtension(o) && t.startsWith(`${o}/`)));
  let soft = false;
  if (changesTree(seg)) return { files: [...files, UNKNOWN_HERE], soft: true };
  const saved = seg.name === 'curl' ? seg.args.findIndex((a) => /^-[a-zA-Z]*o$|^--output$/.test(a)) : -1;
  if (saved >= 0 && seg.args[saved + 1]) files = [...files, seg.args[saved + 1]];
  if (indexOnly(seg)) return { files: [], soft: false };
  const branchy = seg.name === 'git' && !seg.args.includes('--') && ['checkout', 'switch', 'reset', 'clean', 'restore'].includes(seg.operands[0]);
  if (REMOVERS.has(seg.name) || branchy) {
    const named = new Set(seg.args.filter((a, i) => /^-[bBcC]$|^--orphan$/.test(seg.args[i - 1] ?? '')));
    files = files.filter((t) => (hasExtension(t) && !VERSION_LIKE.test(t) && !named.has(t)) || seg.found.includes(t));
    // A branch switch changes files without naming them (soft); `git restore src/a.js` names its file (an edit); `git checkout -b x` changes none.
    soft = branchy && !files.length && !(named.size && seg.operands.length <= 2);
  }
  if (IN_PLACE.has(seg.name)) {
    // The script of `sed -i 's/a/b/' file` is an operand too, and not a file.
    const at = seg.args.findIndex((a) => /^-[A-Za-z]*[ef]$/.test(a) || a === '--expression' || a === '--file');
    const scripts = at >= 0 ? seg.args.filter((_, i) => /^-[A-Za-z]*[ef]$|^--(?:expression|file)$/.test(seg.args[i - 1] ?? '')) : [seg.operands.find((t) => t !== '')]; // macOS: `sed -i '' 's/a/b/' file`
    files = files.filter((t) => !scripts.includes(t) && t !== '');
  }
  // `awk -i inplace '…' file`, `npm pkg set`, `npm version`: they rewrite files they do not name as targets.
  if ((seg.name === 'awk' || seg.name === 'gawk') && seg.args.some((a, i) => (a === '-i' || a === '--include') && seg.args[i + 1] === 'inplace')) files = [...files, ...seg.operands.slice(1)];
  if (seg.name === 'npm' && (seg.operands[0] === 'version' || setsManifest(seg))) files = [...files, 'package.json'];
  if (INTERPRETERS.has(seg.name)) files = [...files, ...inlineScript(seg, known(seg.args))];
  return { files: soft && !files.length ? [UNKNOWN_HERE] : files, soft };
}

/** `npm pkg set scripts.test=…`: it writes the manifest and prints nothing. */
const setsManifest = (seg) => seg.name === 'npm' && seg.operands[0] === 'pkg' && ['set', 'delete', 'fix'].includes(seg.operands[1]);

/** The files the script in the arguments of an interpreter writes (`python3 -c "…"`). */
function inlineScript(seg, args) {
  const at = seg.args.findIndex((a) => /^-[A-Za-z]*[ce]$/.test(a) || a === '--eval' || a === 'eval');
  return at < 0 ? [] : scriptTargets(seg.name, seg.args[at + 1], argvOf(seg, args.slice(at + 2), false));
}

/** What `sys.argv` or `process.argv` holds in the script: the words after `-`, or after the script; null for one that is not a literal. */
function argvOf(seg, args, fed) {
  const own = args.filter((a, i) => !/^\d*[<>]/.test(a) && !/^\d*[<>]+$/.test(args[i - 1] ?? ''));
  const from = fed ? own.indexOf('-') + 1 : 0;
  if (fed && from === 0) return [];
  // `node - a` has the script's place filled by `-`; `python3 -` and `node -e` have not.
  const before = fed && !/^python/.test(seg.name) ? [null, null] : [null];
  return [...before, ...own.slice(from).map((a) => (/[$`*?~{}\uE000-\uF8FF\uFFF0-\uFFFF]/.test(a) ? null : a))];
}

/** The file standard output goes to; null when it is not redirected, undefined when it is and the file is not one this line made, or not a plain word. */
function outputFile(ws) {
  let file = null;
  ws.forEach((w, i) => {
    const m = /^(?:1|&)?(>{1,2})\|?(.*)$/.exec(w) ?? /[^\d&>](>{1,2})(\S.*)$/.exec(w);
    if (m) file = m[1] === '>>' ? 0 : m[2] || ws[i + 1]; // appended to: what was there before is in it too
  });
  return file === null ? null : typeof file === 'string' && !/[*?`]|\uFFFE|^&/.test(file) ? file : undefined;
}

/** `$D/a.js`, where nothing says what D is. */
const IN_UNKNOWN_DIR = /^\$(?:\w+|\{\w+\})[\\/]|^\uFFFE[\\/]/;
/** `> $F`: a file whose name and directory are not on the line. */
const NAME_ONLY = /^\$(?:\w+|\{\w+\})$/;
/** A name the shell completes: a pattern, a set of names, a variable, a substitution. */
const COMPLETED = /[$*?{}\uE000-\uF8FF\uFFF0-\uFFFF]/;
/** The project root, as the runtime names it for its hooks and commands. */
const PROJECT_DIR = /^\$(?:CLAUDE_PROJECT_DIR|\{CLAUDE_PROJECT_DIR\})(?=\/|$)/;
/** The end of a loop, a condition or a block, where a command starts. */
const BLOCK_END = /(?:^|[;\n&|])[ \t]{0,200}(?:done|fi|esac|\})(?=$|[\s;&|<>])/g;
const isDirectory = (dir) => { try { return fs.statSync(dir).isDirectory(); } catch { return false; } };
/** The exit code of an earlier command, kept in a variable: `rc=$?`. */
const KEEPS_CODE = /^(?:\$\?|\$\{?(?:PIPESTATUS|pipestatus)\S{0,20}|\d{1,3})$/;
/** `sed -i`, `perl -pi`: it writes its files and prints nothing. */
const editsInPlace = (seg) => IN_PLACE.has(seg.name) && seg.args.some((a) => /^-[a-z]{0,3}i/.test(a));

/**
 * What a shell line ran, in order.
 *
 * @param {string} line
 * @param {{data?, profiles?, checks?, root?, cwd?, places?, shell?: 'bash'|'powershell', depth?, start?}} ctx
 *   cwd: the directory the line started in (the transcript entry's), by default the project root.
 * @returns {Array<{type:'verify', kind, runner, command, masked, maskedBy, started, shown, dir, flaw, env, ownOutput}
 *                 |{type:'write', file, soft}|{type:'change', command, checkout}>}
 * A `change` may have written files the line does not name (lib/tree-change.mjs).
 * `maskedBy`: why the line's exit status is not this command's (see listReason), or 'construct',
 * 'elsewhere' (another project), 'unplaced' (a directory that is not known), 'neutral', 'rewired'.
 * `checkout`: the checkout of the project it ran in, or null when it is not known. A write has one
 * too, with `rel`, its path in the project; `placeless`: the line does not say which file it is.
 * `codes`: patterns of the lines that print this run's own exit code; `echoes`: of all its echoes.
 * `neighbour`: null, or `{until?}` when another command of the line may print a count of tests. With
 * `until` one comes after this run: the npm or pnpm script it starts, or null when it starts none.
 * `started`: is it certain that it ran (lib/shell-flow.mjs)? `shown`: how much of its output the
 * line shows (lib/hidden-exit.mjs). `dir`: where in the project it ran. The array carries
 * `prints`: can a command of the line that is no test print a summary? A write in the same pipeline as a verification command comes
 * after it: they ran at the same time.
 */
export function commandEvents(line, ctx = {}) {
  const { data = loadStacks(), profiles = null, checks = null, root = null, shell = 'bash', depth = 0, start = {} } = ctx;
  const places = ctx.places ?? (root ? projectPlaces(root) : null);
  const home = /(?<![\w$])HOME=/.test(String(line ?? '')) ? null : ctx.home === undefined ? homeFolder(shell) : ctx.home; // `~` is then another place
  if (depth > MAX_DEPTH) return Object.assign([{ type: 'write', file: null }], { prints: true });
  const plain = plainLine(String(line ?? '').slice(0, 200_000), { shell });
  let tokenised;
  try { tokenised = tokenize(plain.text, { dqEscapes: shell !== 'powershell' }); } catch { return Object.defineProperty([], 'prints', { value: true }); }
  const { segments, meta } = tokenised;
  if (!segments.length) return Object.defineProperty([], 'prints', { value: false });
  const heads = segments.map((ws) => headOf(ws));
  const segs = segments.map((ws, k) => { const p = parse(ws); return { ...p, name: toolName(p.name), raw: startsAnother(heads[k].raw) ? p.word : heads[k].raw }; });
  const lists = listsOf(meta);
  // The whole line is a command the project declares as several (`npm run lint && npm run unit`).
  if (depth === 0 && !plain.hazard) {
    const flat = (s) => String(s).trim().replace(/\s+/g, ' ');
    for (const [kind, commands] of Object.entries(profiles ?? {})) {
      for (const c of commands ?? []) {
        if (tokenize(String(c)).segments.length > 1 && flat(c) === flat(plain.text)) {
          const at = places?.place(toPosix(ctx.cwd ?? root ?? '.'), null, { directory: true });
          const away = places && !at.inside;
          return [{ type: 'verify', kind, runner: null, command: shownCommand(flat(c).split(' ')), masked: Boolean(away), maskedBy: away ? 'elsewhere' : null, started: 'yes', shown: null, dir: at?.rel ?? '', checkout: away ? null : at?.checkout ?? '', flaw: null, env: [], ownOutput: true }];
        }
      }
    }
  }
  // Default deny: what the reader cannot follow makes every command of the line prove nothing.
  // A redirection with no target is a syntax error the shell reports however it is recorded.
  const dangling = segments.some((ws) => /^(?:\d*|&)>{1,2}[|!]?$/.test(ws.at(-1) ?? ''));
  const rewires = (k) => (REWIRES.has(segs[k].name) && !activates(segs[k]) && !(segs[k].name === 'exit' && failsLine(segs[k]) && meta[k - 1]?.end === '||'));
  let construct = plain.hazard !== null || dangling || start.construct === true || meta.some((m) => m.pre || ['(', ')', '`'].includes(m.end));
  // A loop after the tests does not undo that they ran: only what is inside one, or after a word that rewires the shell, is lost.
  const { inside, lost, any: compound, closed } = plainParts(segments, COMPOUND, rewires);
  // A reserved word in quotes (`"done"`, `do"ne"`) is a command of that name and ends no loop: the ends are counted again as written.
  if (compound && closed !== (plain.text.match(BLOCK_END) ?? []).length) construct = true;
  const state = {
    errexit: start.errexit === true, pipefail: start.pipefail === true,
    cwd: toPosix(ctx.cwd ?? root ?? '.'), env: ctx.env ?? [],
    vars: plain.hazard === null ? inherit(ctx.vars, plain.text) : new Map(),
  };
  const isCertain = (list, p) => {
    const { segs: own, before } = list.pipelines[p];
    const next = list.pipelines[p + 1];
    const caught = next?.before === '||' && !(next.segs.length === 1 && failsLine(segs[next.segs[0]])); // `cd x || exit 1` went there or ended the line
    return own.length === 1 && before !== '||' && !caught && list.end !== '&' && !inside.has(own[0]);
  };
  // In a line that defines a function, any assignment may be the function's: it counts only where that makes no difference.
  const defines = plain.hazard === 'a subshell or a function';
  const settled = (plain.hazard !== null && !defines) || setsUnseen(String(line ?? '')) ? new Set() : settledNames(plain.text, lists.flatMap((list) => list.pipelines.flatMap(({ segs: [k], before }, p) => (
    !segs[k].name && isCertain(list, p) ? heads[k].variables.map(([name]) => ({ name, conditional: defines || before === '&&' })) : []))));
  const inProject = (dir) => dir !== null && (!places || places.place(dir, null, { directory: true }).inside);
  /** Where a directory is: 'unplaced' when it cannot be known, 'elsewhere' in another project, null in this one. */
  const outOfPlace = (dir) => (dir === null ? 'unplaced' : inProject(dir) ? null : 'elsewhere');
  const checkoutOf = (dir) => (dir === null || !inProject(dir) ? null : places ? places.place(dir, null, { directory: true }).checkout : '');
  const relative = (dir) => (dir !== null && places ? places.place(dir, null, { directory: true }).rel ?? '' : '');
  const events = [];
  let body = 0; // the next here-document body
  const kinds = new Map(); // segment -> kind of the verification command it is
  const testRuns = []; // test runs, whose summary is judged when the whole line is read
  const sure = new Set(); // segments that cannot have failed: a `cd` into a directory that exists
  const within = new Map(); // segment -> what the line inside it (a group, `bash -c`) says of itself
  const about = new Map(); // segment -> the script it was fed, and the directory it ran in
  const codes = new Set(); // variables that hold an exit code
  /** `for f in src/*.js`: the name is of files here. */
  const loops = (w) => new RegExp(`\\bfor\\s+${w.replace(/\W/g, '')}\\s`).test(plain.text);
  /** Does this name, or pattern of names, say that it is code, in a directory of the project the line gives (`src/*.js`)? */
  const placedCode = (w, cwd) => {
    if (!places || w.startsWith('$') || !hasExtension(w) || isNonCode(w, data)) return false;
    const fixed = toPosix(w).split(COMPLETED)[0];
    const dir = fixed.slice(0, fixed.lastIndexOf('/') + 1);
    if (cwd === null && !isAbsolute(dir)) return false;
    const at = places.place(dir || '.', cwd, { directory: true });
    return at.inside && !at.state;
  };
  /** The code a loop hands to `$f`, as the words of `for f in …` name it. */
  const loopedCode = (w, cwd) => (new RegExp(`\\bfor\\s+${w.replace(/\W/g, '')}\\s+in\\s+([^;\\n]{1,2000})`).exec(plain.text)?.[1] ?? '').split(/\s+/).filter((word) => word && placedCode(word, cwd));
  /** Writes with the directory each was made in; an event of an inner line is already placed. */
  const pushWrites = (writes, soft) => {
    const seen = new Set();
    const named = writes.flatMap((x) => {
      const looped = !x.event && typeof x.file === 'string' && NAME_ONLY.test(x.file) ? loopedCode(x.file, x.cwd) : [];
      return looped.length ? looped.map((file) => ({ file, cwd: x.cwd })) : [x];
    });
    for (const { file: raw, cwd, event } of named) {
      if (event) { events.push(event); continue; }
      const w = typeof raw === 'string' ? expandPath(root ? raw.replace(PROJECT_DIR, () => toPosix(root)) : raw, { cwd, home }) ?? raw : raw;
      const unknown = w === UNKNOWN_FILE || w === UNKNOWN_HERE;
      if (unknown && !inProject(cwd) && cwd !== null) {
        // `git apply` in another checkout changes that checkout. A script there may write anywhere: it
        // claims nothing here, and what passed before it is stale.
        if (w === UNKNOWN_FILE && !seen.has(w)) { seen.add(w); events.push({ type: 'write', file: null, checkout: null, soft: true }); }
        continue;
      }
      const full = unknown ? null : path.posix.normalize(isAbsolute(toPosix(w)) || cwd === null ? toPosix(w) : path.posix.join(cwd, toPosix(w)));
      if (full !== null && ignoredTarget(full, root, data, { places })) continue;
      const at = full !== null && places ? places.place(full) : null;
      const rel = at?.rel ?? null;
      const file = full === null ? null : rel ?? full;
      const key = file ?? w;
      if (seen.has(key)) continue;
      seen.add(key);
      // In a directory that is not known, as for a run there: it says nothing of this project, and no pass stands on it.
      const unplaced = !unknown && !isNonCode(w, data) && (IN_UNKNOWN_DIR.test(w) || (NAME_ONLY.test(w) && !loops(w)) || (cwd === null && !isAbsolute(toPosix(w))));
      // `src/*.js` names no one file, and still says that code of this project was edited.
      const placeless = w === UNKNOWN_FILE || (typeof w === 'string' && COMPLETED.test(w) && !placedCode(w, cwd));
      const where = placeless || unplaced ? { checkout: null } : w === UNKNOWN_HERE ? { checkout: checkoutOf(cwd), rel: `${relative(cwd)}/` } : { checkout: at?.checkout ?? '', rel, ...(at?.shown && at.shown !== rel ? { shown: at.shown } : {}) };
      events.push({ type: 'write', file, ...where, ...(soft || unplaced ? { soft: true } : {}), ...(placeless ? { placeless: true } : {}) });
    }
  };

  for (let l = 0; l < lists.length; l += 1) {
    const list = lists[l];
    for (let p = 0; p < list.pipelines.length; p += 1) {
      const pipeline = list.pipelines[p];
      const alone = pipeline.segs.length === 1;
      const certain = isCertain(list, p);
      const verifies = [];
      const written = [];
      let softWrite = false;
      const write = (files, cwd = state.cwd) => written.push(...files.map((f) => (f !== null && typeof f === 'object' ? { event: f } : { file: expandNames(f, state.vars), cwd })));
      for (const k of pipeline.segs) {
        const seg = segs[k];
        const ws = segments[k];
        const head = heads[k];
        if (k >= lost) state.vars = new Map(); // `. env.sh`, `eval`: every name may have changed
        const known = (words) => words.map((w) => expandNames(w, state.vars));
        about.set(k, { cwd: state.cwd, script: null });
        /** Read a line that runs inside this one, and take over what it ran and wrote. */
        const enter = (line_, start_, vars) => {
          const inner = commandEvents(line_, { ...ctx, places, depth: depth + 1, cwd: state.cwd, env: [...state.env, ...head.variables], start: start_, vars });
          within.set(k, { prints: inner.prints, lines: inner.lines });
          for (const e of inner) {
            if (e.type === 'verify') verifies.push({ ...e, at: k, inner: true });
            else if (verifies.length) write([e]);
            else events.push(e);
          }
        };
        for (const marker of ws) {
          if (!/^<<-?EOF$/.test(marker)) continue;
          const text = plain.bodies[body] ?? '';
          const literal = plain.quoted[body] !== false;
          body += 1;
          // A here-document fed to a shell is a script: it proves nothing, and what it writes is written.
          if (SHELLS.has(seg.name)) {
            construct = true;
            write(commandEvents(text, { ...ctx, places, depth: depth + 1, cwd: state.cwd, vars: null }).filter((e) => e.type !== 'verify'));
          }
          about.set(k, { cwd: state.cwd, script: text });
          // Fed to an interpreter it may write files; an unquoted one runs its substitutions wherever it goes.
          if (INTERPRETERS.has(seg.name)) write(scriptTargets(seg.name, text, argvOf(seg, known(seg.args), true)).map((f) => (typeof f === 'string' && f.includes('$') ? UNKNOWN_FILE : f)));
          if (!literal && /\$\(|`/.test(text)) write(substitutionWrites(text, { ...ctx, places, depth: depth + 1, cwd: state.cwd, vars: state.vars }));
        }
        if (shell === 'powershell' && ws.some((w) => DOTNET_WRITE.test(w))) write([UNKNOWN_FILE]);
        if (head.replaces) construct = true; // `exec cmd`: the shell ends with it
        if (seg.name === 'set') {
          const f = setFlags(seg.args);
          if (f.unknown) construct = true;
          const first = p === 0 && alone && list.end !== '&';
          if (f.errexit === false || (f.errexit === true && first)) state.errexit = f.errexit;
          if (f.pipefail === false || (f.pipefail === true && first)) state.pipefail = f.pipefail;
          continue;
        }
        // `export PATH=…`, `PATH=…` alone: the variables every later command runs with.
        if (SETTERS.has(seg.name) || (!seg.name && head.variables.length)) {
          const set = SETTERS.has(seg.name) ? seg.args.filter((a) => !a.startsWith('-')).map((a) => [a.slice(0, a.indexOf('=')), a.slice(a.indexOf('=') + 1)]).filter(([n]) => n) : head.variables;
          state.env = [...state.env, ...set];
          state.vars = assign(state.vars, set, settled, defines || pipeline.before === '&&');
          for (const [n, v] of set) { if (KEEPS_CODE.test(v)) codes.add(n); else codes.delete(n); }
          continue;
        }
        if (CD.has(seg.name) || seg.name === 'popd') {
          if (k !== pipeline.segs.at(-1)) continue; // `cd web | true`: a command of a pipeline moves a shell of its own
          // Where bash and zsh part, nothing says which folder it is.
          state.cwd = certain && !seg.stays ? changeTo({ ...seg, args: known(seg.args) }, state.cwd, home) : null;
          if (state.cwd !== null && isDirectory(state.cwd)) sure.add(k);
          continue;
        }
        if (ws[0].startsWith(GROUP) && plain.groups[ws[0].slice(GROUP.length)] !== undefined) {
          enter(plain.groups[ws[0].slice(GROUP.length)], { errexit: state.errexit, pipefail: state.pipefail }, state.vars);
          write(seg.found);
          continue;
        }
        if (SHELLS.has(seg.name)) {
          const inner = depth < 2 ? shellLine(seg) : null;
          if (inner) { enter(inner.line, inner.start); continue; }
          if (depth >= 2 && longOptions(seg.name, seg.args).some((a) => /^-[A-Za-z]*c$/.test(a))) construct = true;
        }
        const v = classify(seg, { data, profiles, checks, places, cwd: state.cwd });
        if (v) {
          kinds.set(k, v.kind);
          const env = [...state.env, ...head.variables];
          // `npm --prefix web test`, `make -C native test`: the tool goes there itself.
          const dirs = seg.args.map((a, n) => { const m = AWAY.exec(a); return m ? m[1] ?? seg.args[n + 1] : null; })
            .filter((v) => typeof v === 'string').map((v) => changeTo({ name: 'cd', args: known([v]) }, state.cwd, home));
          const place = dirs.map(outOfPlace).find(Boolean) ?? outOfPlace(state.cwd);
          const envFlaw = env.length ? environmentFlaw(env, seg.args, seg.name, { data, places, cwd: state.cwd }) : null;
          const flaw = envFlaw === 'rewired' || envFlaw === 'neutral' ? envFlaw : v.flaw === 'neutral' || v.flaw === 'rewired' ? v.flaw : v.flaw ?? envFlaw;
          const log = outputFile(ws);
          verifies.push({
            type: 'verify', kind: v.kind, runner: v.runner, command: shownCommand(ws), at: k,
            hidden: flaw === 'neutral' || flaw === 'rewired' ? flaw : place,
            flaw: flaw === 'may-skip' ? 'may-skip' : null,
            env: [...new Set(env.map(([n]) => n))].slice(0, 10),
            ownOutput: log === null,
            log,
            dir: relative(dirs[0] ?? state.cwd),
            checkout: dirs.includes(null) ? null : checkoutOf(dirs[0] ?? state.cwd),
            several: runsSeveral(seg, dirs[0] ?? state.cwd),
            rewrites: flaw === null && opaqueWrite(seg, data),
          });
          continue;
        }
        const w = writesOf(withoutDir(seg), state, data, known);
        softWrite = softWrite || w.soft;
        const at = seg.name === 'git' && seg.args[0] === '-C' && seg.args[1] ? changeTo({ name: 'cd', args: known([seg.args[1]]) }, state.cwd, home) : state.cwd;
        for (const f of w.files) write([f], seg.found.includes(f) ? state.cwd : at);
        const changed = mayChange(seg, {
          data, places, cwd: at, expand: (words) => known(words).map((t) => expandPath(t, { cwd: at, home }) ?? t),
          piped: k !== pipeline.segs[0], fed: ws.some((x) => /^<(?!<)/.test(x)), script: about.get(k).script,
        });
        if (changed !== undefined) write([{ type: 'change', command: shownCommand(ws), checkout: changed }]);
      }
      if (!verifies.length) { pushWrites(written, softWrite); continue; }
      // `eslint --fix` is a lint run and an edit: the edit comes first, so an earlier test run is stale.
      if (verifies.some((v) => v.rewrites)) pushWrites([{ file: UNKNOWN_HERE, cwd: state.cwd }], false);
      const guarded = lists.slice(0, l).some((x) => x.pipelines.some((y) => y.before === '||'));
      const unclear = (k) => construct || k >= lost || inside.has(k);
      const outer = pipeline.segs.some(unclear) ? null : startOf(lists, { l, p }, { segs, sure, errexit: state.errexit, guarded });
      for (const v of verifies) {
        const own = unclear(v.at) ? 'construct' : listReason(lists, l, p, v.at, segs, state) ?? (compound || lost < segs.length ? 'construct' : null);
        const by = v.inner ? v.maskedBy ?? own : v.hidden ?? own;
        const { at, hidden, inner, rewrites, log, several, ...rest } = v;
        const event = { ...rest, type: 'verify', masked: by !== null, maskedBy: by, started: inner ? startWithin(v.started, outer, own === null) : outer, shown: inner ? v.shown : null };
        events.push(event);
        if (v.kind === 'test') kinds.set(at, 'test');
        // `$?` after this list is the run's own code when nothing else in the list can have set it.
        const owns = !(inner && v.maskedBy) && listReason(lists.slice(0, l + 1), l, p, v.at, segs, state) === null;
        if (v.kind === 'test') testRuns.push({ event, at, l, p, owns, inner, several, log: inner ? null : log, clear: !unclear(v.at) });
      }
      // What the same pipeline wrote ran beside the check, so it comes after it; the check's own log is output, not an edit.
      pushWrites(written.filter(({ file: w }) => typeof w !== 'string' || !(isNonCode(w, data) || (OUTPUT_FILE.test(w) && !BUILD_READS.test(toPosix(w))))), softWrite);
    }
  }
  /** Can the command at `k`, which is not the test run, print a summary? */
  const logs = new Map(segments.map((ws, k) => [outputFile(ws), k]).filter(([file]) => typeof file === 'string'));
  const prints = (k, first, asWritten = false) => {
    if (/^(?:for|select)$/.test(segments[k][0])) return false; // the words of a loop, not a command
    if (!asWritten && typeof outputFile(segments[k]) === 'string') return false; // it prints to a file
    if (k >= lost && rewires(k)) return true;
    if (within.has(k)) return kinds.get(k) === 'test' || within.get(k).prints;
    // `eslint .` and `tsc` print no summary; a build may run the tests, and what a script of the project runs is not known.
    if (kinds.get(k) === 'test') return true;
    if (['lint', 'typecheck'].includes(kinds.get(k)) && !(PACKAGE_TOOLS.has(segs[k].name) || INTERPRETERS.has(segs[k].name) || segs[k].name === 'make')) return false;
    if (editsInPlace(segs[k]) || setsManifest(segs[k]) || (SETTERS.has(segs[k].name) && segs[k].args.some((a) => a.includes('=')))) return false;
    if (/^(?:echo|printf)$/.test(segs[k].name) && countsATest(segs[k].args.join(' ').replace(/\\n/g, '\n'), data)) return true;
    return canPrint(segs[k], { first, script: about.get(k)?.script ?? null, codes, data });
  };
  const startsPipeline = new Set(lists.flatMap((list) => list.pipelines.map((x) => x.segs[0])));
  /** The script npm or pnpm starts here, whose name they print before it runs; null for any other command. */
  const announced = (k) => (['npm', 'pnpm'].includes(segs[k].name) && !segs[k].args.some((a) => /^(?:-s|--silent|--loglevel.*|--reporter.*)$/.test(a)) && (kinds.has(k) || /^run/.test(segs[k].operands[0] ?? '')) ? scriptOf(segs[k].args) : null);
  /** The commands beside the run that may have printed a count of tests; null when there is none. A lint or type check, a script of the project too, counts none. */
  const neighbourOf = (at) => {
    const loud = segs.map((_, k) => k).filter((k) => k !== at && !['lint', 'typecheck'].includes(kinds.get(k)) && prints(k, startsPipeline.has(k)));
    const next = loud.find((k) => k > at);
    return !loud.length ? null : next === undefined ? {} : { until: announced(next) };
  };
  // `… | grep fail` ends with 1 when nothing matched: that status is about the filter, not about a failure.
  const endsInMatch = MATCHERS.has(segs.at(-1).name);
  if (endsInMatch) for (const e of events) if (e.type === 'verify') e.endsInMatch = true;
  const most = (own) => (own.some((k) => inside.has(k) || k >= lost) ? Infinity : mostLines(own, { segs, words: segments, toFile: (k) => typeof outputFile(segments[k]) === 'string', inner: (k) => within.get(k)?.lines, prints, codes, data }));
  const named = (k) => segs[k].name === '' || SETTERS.has(segs[k].name) || segs[k].name === 'read';
  /** What the line echoes after a run: every line, and those that print the run's own exit code. */
  const echoesAfter = ({ at, l, p, owns }) => {
    const { pipelines } = lists[l];
    const nth = pipelines[p].segs.indexOf(at);
    const last = p === pipelines.length - 1;
    const saved = new Set();
    const group = (word) => {
      if (word === '$?') return owns ? '(\\d{1,3})' : null;
      const m = /^\$\{?(PIPESTATUS|pipestatus)\[(\d|@|\*)\]/.exec(word);
      if (!m || !last) return null;
      if (/\d/.test(m[2])) return Number(m[2]) - (m[1] === 'pipestatus' ? 1 : 0) === nth ? '(\\d{1,3})' : null;
      return `(?:\\d{1,3} ){${nth}}(\\d{1,3})(?: \\d{1,3})*`;
    };
    const out = [];
    lists.slice(l + 1).forEach((list, n) => list.pipelines.forEach(({ segs: own }, q) => {
      const [k] = own;
      const next = n === 0 && q === 0; // the first command after the run's list: `$?` is still that list's
      if (own.length > 1 || inside.has(k) || k >= lost) return;
      if (!segs[k].name) for (const [name, value] of heads[k].variables) { if (next && group(value)) saved.add(`$${name}`); else saved.delete(`$${name}`); }
      else if (named(k)) saved.clear();
      if (segs[k].name === 'echo' && outputFile(segments[k]) === null) out.push(echoed(segs[k].args, (word) => (saved.has(word.replace(/[{}]/g, '')) ? '(\\d{1,3})' : next ? group(word) : null)));
    }));
    return out;
  };
  for (const run of testRuns) {
    const { event, at, inner, several, log, clear } = run;
    if (clear && !construct) {
      const echoes = echoesAfter(run);
      event.echoes = echoes.map((e) => e.line);
      event.codes = [...(event.codes ?? []), ...echoes.filter((e) => e.code).map((e) => e.line)];
      event.onlyOne = run.p === 0; // a code that is not 0 is this run's, not that of a step before it
    }
    // `$S/t.log` is the same file only while S is not set again.
    const moved = typeof log === 'string' && log.includes('$') && segs.some((_, k) => k > at && named(k));
    const cut = several && (log !== null || at !== lists[run.l].pipelines[run.p].segs.at(-1));
    const shown = cut || construct || !clear || event.flaw !== null || log === undefined || moved ? null : shownOutput(lists, segs, at, prints, most, log, logs);
    const last = lists.findIndex((list) => list.pipelines.some((x) => x.segs.includes(at)));
    event.alone = shown !== null && !segs.some((sg, k) => k > at && !QUIET.has(sg.name) && !lists[last].pipelines.some((x) => x.segs.includes(at) && x.segs.includes(k)));
    event.shown = shown === null || (inner && event.shown === null) ? null : shown.shown === 'part' || event.shown === 'part' ? 'part' : 'end';
    // Lines at the ends of the output that another command may have printed; inside a group, its own neighbours count too.
    if (event.shown !== null) event.beside = { before: shown.before + (inner ? event.beside?.before ?? 0 : 0), after: shown.after + (inner ? event.beside?.after ?? 0 : 0) };
    const near = [inner ? event.neighbour ?? null : null, neighbourOf(at)].filter(Boolean);
    event.neighbour = near.find((x) => x.until !== undefined) ?? near[0] ?? null;
  }
  // A substitution runs before its command; where that falls among the checks is not read, so its writes come last.
  // A check in one ran, and its result went into a word: `out=$(npm test 2>&1)`.
  const owners = lists.flatMap((list, l) => list.pipelines.flatMap(({ segs: own }, p) => own.flatMap((k) => segments[k].flatMap((w) => [...w].filter((c) => c === SUBST).map(() => ({ l, p }))))));
  const later = [];
  plain.inner.forEach((text, n) => {
    const outer = construct || lost < segs.length || compound || owners.length !== plain.inner.length ? null : startOf(lists, owners[n], { segs, sure, errexit: state.errexit, guarded: true });
    for (const e of commandEvents(text, { ...ctx, places, depth: depth + 1, cwd: state.cwd, env: state.env.filter(([, v]) => !v.includes(SUBST)), vars: state.vars })) {
      if (e.type !== 'verify') later.push(e);
      else events.push({ ...e, masked: true, maskedBy: e.maskedBy && e.maskedBy !== 'list' ? e.maskedBy : 'construct', started: startWithin(e.started, outer, false), shown: null });
    }
  });
  events.push(...later);
  const loud = lists.some((list) => list.pipelines.some(({ segs: own }) => own.some((k, i) => kinds.get(k) !== 'test' && prints(k, i === 0))));
  const lines = construct || plain.inner.length ? Infinity : lists.reduce((n, list) => list.pipelines.reduce((m, { segs: own }) => m + most(own), n), 0);
  return Object.defineProperties(events, { prints: { value: construct || loud, enumerable: false }, lines: { value: lines, enumerable: false } });
}

/** The writes of the substitutions in an unquoted here-document, which run before its command. */
function substitutionWrites(text, ctx) {
  const inQuotes = plainLine(`"${text.replace(/["\\]/g, (c) => `\\${c}`)}"`);
  if (inQuotes.hazard) return [UNKNOWN_FILE];
  return inQuotes.inner.flatMap((inner) => commandEvents(inner, ctx).filter((e) => e.type !== 'verify'));
}

export { optionFlaw };
