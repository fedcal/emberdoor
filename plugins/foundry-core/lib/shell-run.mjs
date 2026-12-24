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
import path from 'node:path';
import { tokenize, parse, writeTargets, toPosix, isAbsolute, CD, IN_PLACE, QUOTED_GT } from './switchboard-write.mjs';
import { loadStacks } from './stack-data.mjs';
import { classify, headOf, COMPOUND, environmentFlaw, toolName, optionFlaw } from './shell-classify.mjs';
import { isNonCode, ignoredTarget, opaqueWrite, powershellTarget, hasExtension, NOT_FILES, REMOVERS, UNKNOWN_FILE, INTERPRETERS, CODE_WRITES } from './shell-edits.mjs';
import { plainLine } from './shell-line.mjs';
import { projectPlaces, expandPath } from './project-paths.mjs';
import { shownCommand } from './shown-command.mjs';
import { shownOutput } from './hidden-exit.mjs';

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
const SEPARATORS = new Set(['&&', '||', '|']);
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
  for (let a = 0; a < seg.args.length; a += 1) {
    const t = seg.args[a];
    if (/^--(?:norc|noprofile|login|posix)$/.test(t)) continue;
    if (t === '-o' || t === '+o') { if (seg.args[a + 1] === 'pipefail') start.pipefail = t === '-o'; else if (seg.args[a + 1] === 'errexit') start.errexit = t === '-o'; else start.construct = true; a += 1; continue; }
    if (!/^-[A-Za-z]+$/.test(t)) return null; // a script comes first: `bash ./x.sh -c …` runs the script
    if (/[^lieuxcvo]/.test(t.slice(1))) start.construct = true; // -n reads without running, and the rest is not known
    if (t.includes('e')) start.errexit = true;
    if (t.endsWith('o')) { if (seg.args[a + 1] === 'pipefail') start.pipefail = true; else if (seg.args[a + 1] !== 'errexit') start.construct = true; else start.errexit = true; a += 1; continue; }
    if (t.includes('c')) return typeof seg.args[a + 1] === 'string' ? { line: seg.args[a + 1].replace(new RegExp(QUOTED_GT, 'g'), '>'), start } : null;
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

/** The files a segment writes: names, and UNKNOWN_FILE for one it does not name. `soft`: it changes files without writing code (a branch switch). */
function writesOf(seg, state, data) {
  const ps = powershellTarget(seg);
  if (ps !== undefined) return { files: [ps, ...seg.found], soft: false };
  if (opaqueWrite(seg, data)) return { files: [UNKNOWN_FILE], soft: false }; // `git apply`, `git stash pop`: code that came in
  let targets = [];
  try { targets = writeTargets(seg, { cwd: '' }); } catch { targets = []; }
  let files = NOT_FILES.has(seg.name) ? seg.found : targets.map(([t]) => String(t ?? ''));
  // `grep … > out.txt`: what a redirection writes to a log or a table is output, not code.
  files = files.filter((t) => !(seg.found.includes(t) && OUTPUT_FILE.test(t) && !BUILD_READS.test(toPosix(t))));
  let soft = false;
  if (seg.name === 'git' && ['merge', 'pull', 'rebase'].includes(seg.operands[0])) return { files: [UNKNOWN_FILE], soft: true };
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
    const script = at >= 0 ? seg.args[at + 1] : seg.operands.find((t) => t !== ''); // macOS: `sed -i '' 's/a/b/' file`
    files = files.filter((t) => t !== script && t !== '');
  }
  // `awk -i inplace '…' file`, `npm pkg set`, `npm version`: they rewrite files they do not name as targets.
  if ((seg.name === 'awk' || seg.name === 'gawk') && seg.args.some((a, i) => (a === '-i' || a === '--include') && seg.args[i + 1] === 'inplace')) files = [...files, ...seg.operands.slice(1)];
  if (seg.name === 'npm' && (seg.operands[0] === 'version' || (seg.operands[0] === 'pkg' && ['set', 'delete', 'fix'].includes(seg.operands[1])))) files = [...files, 'package.json'];
  return { files: soft && !files.length ? [UNKNOWN_FILE] : files, soft };
}

/**
 * What a shell line ran, in order.
 *
 * @param {string} line
 * @param {{data?, profiles?, checks?, root?, cwd?, places?, shell?: 'bash'|'powershell', depth?, start?}} ctx
 *   cwd: the directory the line started in (the transcript entry's), by default the project root.
 * @returns {Array<{type:'verify', kind, runner, command, masked, maskedBy, flaw, env, ownOutput}
 *                 |{type:'write', file, soft}>}
 * `maskedBy`: why the line's exit status is not this command's (see listReason), or 'construct',
 * 'elsewhere', 'neutral', 'rewired'. A write in the same pipeline as a verification command comes
 * after it: they ran at the same time.
 */
export function commandEvents(line, ctx = {}) {
  const { data = loadStacks(), profiles = null, checks = null, root = null, shell = 'bash', depth = 0, start = {} } = ctx;
  const places = ctx.places ?? (root ? projectPlaces(root) : null);
  const home = ctx.home;
  if (depth > MAX_DEPTH) return [{ type: 'write', file: null }];
  const plain = plainLine(String(line ?? '').slice(0, 200_000), { shell });
  let tokenised;
  try { tokenised = tokenize(plain.text, { dqEscapes: shell !== 'powershell' }); } catch { return []; }
  const { segments, meta } = tokenised;
  if (!segments.length) return [];
  const heads = segments.map((ws) => headOf(ws));
  const segs = segments.map((ws, k) => { const p = parse(ws); return { ...p, name: toolName(p.name), raw: heads[k].raw }; });
  const lists = listsOf(meta);
  // The whole line is a command the project declares as several (`npm run lint && npm run unit`).
  if (depth === 0 && !plain.hazard) {
    const flat = (s) => String(s).trim().replace(/\s+/g, ' ');
    for (const [kind, commands] of Object.entries(profiles ?? {})) {
      for (const c of commands ?? []) {
        if (tokenize(String(c)).segments.length > 1 && flat(c) === flat(plain.text)) {
          const away = places && !places.place(toPosix(ctx.cwd ?? root ?? '.'), null, { directory: true }).inside;
          return [{ type: 'verify', kind, runner: null, command: shownCommand(flat(c).split(' ')), masked: Boolean(away), maskedBy: away ? 'elsewhere' : null, flaw: null, env: [], ownOutput: true }];
        }
      }
    }
  }
  // Default deny: what the reader cannot follow makes every command of the line prove nothing.
  // A redirection with no target is a syntax error the shell reports however it is recorded.
  const dangling = segments.some((ws) => /^(?:\d*|&)>{1,2}[|!]?$/.test(ws.at(-1) ?? ''));
  let construct = plain.hazard !== null || dangling || start.construct === true || meta.some((m) => m.pre || ['(', ')', '`'].includes(m.end))
    || heads.some((h) => h.compound) || segs.some((sg, k) => (REWIRES.has(sg.name) && !activates(sg) && !(sg.name === 'exit' && failsLine(sg) && meta[k - 1]?.end === '||')) || COMPOUND.has(sg.name));
  const state = {
    errexit: start.errexit === true, pipefail: start.pipefail === true,
    cwd: toPosix(ctx.cwd ?? root ?? '.'), env: [],
  };
  const inProject = (dir) => dir !== null && (!places || places.place(dir, null, { directory: true }).inside);
  const events = [];
  let body = 0; // the next here-document body
  const kinds = new Map(); // segment -> kind of the verification command it is
  const hiddenRuns = []; // test runs whose exit code the line hides, judged when the whole line is read
  const placed = (file) => (file === UNKNOWN_FILE ? UNKNOWN_FILE : isAbsolute(toPosix(file)) || state.cwd === null ? toPosix(file) : path.posix.join(state.cwd, toPosix(file)));
  const pushWrites = (files, soft) => {
    const seen = new Set();
    for (const w of files) {
      const full = w === UNKNOWN_FILE ? null : path.posix.normalize(placed(w));
      if (full !== null && ignoredTarget(full, root, data, { places })) continue;
      const rel = full !== null && places ? places.place(full).rel : null;
      const file = full === null ? null : rel ?? full;
      if (seen.has(file)) continue;
      seen.add(file);
      events.push({ type: 'write', file, ...(soft ? { soft: true } : {}) });
    }
  };

  for (let l = 0; l < lists.length; l += 1) {
    const list = lists[l];
    for (let p = 0; p < list.pipelines.length; p += 1) {
      const pipeline = list.pipelines[p];
      const alone = pipeline.segs.length === 1;
      const certain = alone && pipeline.before !== '||' && list.pipelines[p + 1]?.before !== '||' && list.end !== '&';
      const verifies = [];
      const written = [];
      let softWrite = false;
      for (const k of pipeline.segs) {
        const seg = segs[k];
        const ws = segments[k];
        const head = heads[k];
        for (const marker of ws) {
          if (!/^<<-?EOF$/.test(marker)) continue;
          const text = plain.bodies[body] ?? '';
          const literal = plain.quoted[body] !== false;
          body += 1;
          // A here-document fed to a shell is a script: it proves nothing, and what it writes is written.
          if (SHELLS.has(seg.name)) {
            construct = true;
            for (const e of commandEvents(text, { ...ctx, places, depth: depth + 1, cwd: state.cwd })) if (e.type === 'write') written.push(e.file ?? UNKNOWN_FILE);
          }
          // Fed to an interpreter it may write files; an unquoted one runs its substitutions wherever it goes.
          if (INTERPRETERS.has(seg.name) && CODE_WRITES.test(text.slice(0, 20000))) written.push(UNKNOWN_FILE);
          if (!literal && /\$\(|`/.test(text)) written.push(...substitutionWrites(text, { ...ctx, places, depth: depth + 1, cwd: state.cwd }));
        }
        if (shell === 'powershell' && ws.some((w) => DOTNET_WRITE.test(w))) written.push(UNKNOWN_FILE);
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
          continue;
        }
        if (CD.has(seg.name) || seg.name === 'popd') {
          state.cwd = certain ? changeTo(seg, state.cwd, home) : null;
          continue;
        }
        if (SHELLS.has(seg.name)) {
          const inner = depth < 2 ? shellLine(seg) : null;
          if (inner) {
            for (const e of commandEvents(inner.line, { ...ctx, places, depth: depth + 1, cwd: state.cwd, start: inner.start })) {
              if (e.type === 'verify') verifies.push({ ...e, at: k, inner: true });
              else verifies.length ? written.push(e.file ?? UNKNOWN_FILE) : events.push(e);
            }
            continue;
          }
          if (depth >= 2 && seg.args.some((a) => /^-[A-Za-z]*c$/.test(a))) construct = true;
        }
        const v = classify(seg, { data, profiles, checks, places, cwd: state.cwd });
        if (v) {
          kinds.set(k, v.kind);
          const env = [...state.env, ...head.variables];
          const away = seg.args.some((a, n) => {
            const m = AWAY.exec(a);
            const value = m ? m[1] ?? seg.args[n + 1] : null;
            return typeof value === 'string' && !inProject(changeTo({ name: 'cd', args: [value] }, state.cwd, home));
          });
          const envFlaw = env.length ? environmentFlaw(env, seg.args, seg.name, { data, places, cwd: state.cwd }) : null;
          const flaw = envFlaw === 'rewired' || envFlaw === 'neutral' ? envFlaw : v.flaw === 'neutral' || v.flaw === 'rewired' ? v.flaw : v.flaw ?? envFlaw;
          const redirected = ws.some((w) => /^(?:1|&)?>{1,2}/.test(w) || /[^\d&>]>{1,2}\S/.test(w));
          verifies.push({
            type: 'verify', kind: v.kind, runner: v.runner, command: shownCommand(ws), at: k,
            hidden: flaw === 'neutral' || flaw === 'rewired' ? flaw : away || !inProject(state.cwd) ? 'elsewhere' : null,
            flaw: flaw === 'may-skip' ? 'may-skip' : null,
            env: [...new Set(env.map(([n]) => n))].slice(0, 10),
            ownOutput: !redirected,
            rewrites: flaw === null && opaqueWrite(seg, data),
          });
          continue;
        }
        const w = writesOf(seg, state, data);
        softWrite = softWrite || w.soft;
        written.push(...w.files);
      }
      if (!verifies.length) { pushWrites(written, softWrite); continue; }
      // `eslint --fix` is a lint run and an edit: the edit comes first, so an earlier test run is stale.
      if (verifies.some((v) => v.rewrites)) events.push({ type: 'write', file: null });
      for (const v of verifies) {
        const own = construct ? 'construct' : listReason(lists, l, p, v.at, segs, state);
        const by = v.inner ? v.maskedBy ?? own : v.hidden ?? own;
        const { at, hidden, inner, rewrites, ...rest } = v;
        const event = { ...rest, type: 'verify', masked: by !== null, maskedBy: by };
        events.push(event);
        if (inner) kinds.set(at, 'test'); // a `bash -c` beside it may print a summary of its own
        else if (by === 'list' && v.kind === 'test' && v.ownOutput && v.flaw === null) hiddenRuns.push([event, at]);
      }
      // What the same pipeline wrote ran beside the check, so it comes after it; the check's own log is output, not an edit.
      pushWrites(written.filter((w) => w === UNKNOWN_FILE || !(isNonCode(w, data) || (OUTPUT_FILE.test(w) && !BUILD_READS.test(toPosix(w))))), softWrite);
    }
  }
  for (const [event, at] of hiddenRuns) {
    const shown = construct || plain.inner.length ? null : shownOutput(lists, segs, kinds, at);
    if (shown) event.shown = shown;
  }
  // A substitution runs before its command; where that falls among the checks is not read, so its writes come last.
  for (const text of plain.inner) for (const e of commandEvents(text, { ...ctx, places, depth: depth + 1, cwd: state.cwd })) if (e.type === 'write') events.push(e);
  return events;
}

/** The writes of the substitutions in an unquoted here-document, which run before its command. */
function substitutionWrites(text, ctx) {
  const inQuotes = plainLine(`"${text.replace(/["\\]/g, (c) => `\\${c}`)}"`);
  if (inQuotes.hazard) return [UNKNOWN_FILE];
  return inQuotes.inner.flatMap((inner) => commandEvents(inner, ctx).filter((e) => e.type === 'write').map((e) => e.file ?? UNKNOWN_FILE));
}

export { optionFlaw };
