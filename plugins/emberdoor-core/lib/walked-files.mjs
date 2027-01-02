/**
 * Commands that walk a folder and hand what they find to a command that writes. Each is turned into the command that
 * the shell will run for a file of the state folder, `rm .emberdoor/delivery.json` for `find . -name '*.json'
 * -delete`, and lib/shell-writes.mjs judges that one as if it had been typed.
 *
 * Walks: `find` with its tests (lib/find-tests.mjs), `fd`, `grep -rl`, `rg -l`, `git ls-files`, `git grep -l`, and
 * `Get-ChildItem -Recurse`. What they find goes on to: their own `-delete`, `-exec` and `-x`; `xargs`; the variable of
 * `while read`, of `for f in $(…)`, of `X=$(…)` and of `mapfile`; the words of a command, `rm $(find …)`; and, in
 * PowerShell, the next command of the pipeline. A `find` can reach a file that is not there yet; a list of the
 * others holds only files that are there.
 *
 * Below a folder with too many others to look into, a project's state folder counts as there.
 *
 * Not read: a folder to walk that is only a variable the command gives no value to, a list that is kept in a file, and
 * a file that a program or a script receives as an argument (naming it there is not judged either), and a command that
 * is given a whole folder, as `rm -r` and `git checkout -- .` are.
 * Node standard library only; asks the disk only which state folders are there.
 */
import { step, stepDisk } from './judge-budget.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { CD, QUOTED_GT, SUBST, changeDirectory, globCouldBe, gitParts, parse, quoteReadings, toPosix, tokenize } from './switchboard-write.mjs';
import { foldName } from './fold-name.mjs';
import { STATE_DIRS } from './names.mjs';
import { ALWAYS_ASKED, ALWAYS_PROTECTED } from './write-rules.mjs';
import { filledIn, once } from './shell-values.mjs';
import { withUnknown } from './held-names.mjs';
import { nestedCommands } from './nested-commands.mjs';
import { inEachShell } from './starting-programs.mjs';
import { findActs, findReaches, findWritesTo, splitFind } from './find-tests.mjs';

const FINDS = new Set(['find', 'gfind', 'bfs']);
const FDS = new Set(['fd', 'fdfind']);
const GREPS = new Set(['grep', 'egrep', 'fgrep', 'ggrep', 'rg']);
const CHILDREN = new Set(['get-childitem', 'gci', 'ls', 'dir']);
/** A stage of a pipeline that hands on names it receives. */
const HANDS_ON = new Set(['sort', 'gsort', 'uniq', 'head', 'tail', 'sed', 'gsed', 'awk', 'gawk', 'tr', 'cut', 'cat', 'tee', 'shuf', 'perl', 'where-object', '?', 'sort-object', 'select-object']);
const PIPED_WRITERS = new Set(['remove-item', 'ri', 'rm', 'del', 'erase', 'rd', 'clear-content', 'clc', 'set-content', 'sc', 'add-content', 'ac', 'move-item', 'mi', 'mv', 'move', 'rename-item', 'rni', 'ren']);
const FOR_EACH = new Set(['foreach-object', 'foreach', '%']);
const READS_NAMES = new Set(['read', 'mapfile', 'readarray']);
const XARGS = new Set(['xargs', 'gxargs', 'parallel']);
const XARGS_VALUE = /^-[nPLsdEIJRaj]$|^--jobs$|^--(?:max-args|max-procs|max-lines|max-chars|delimiter|eof|replace|arg-file)$/;
const A_WALK = /\b(?:g?find|bfs|fd|fdfind|[efg]?grep|rg|ls-files|gci|dir|ls|get-childitem)\b/i;
const NAME = /^[A-Za-z_]\w*$/;
/** The files that a person is always asked about, and the settings: `delivery.json`, `config.json`, … */
const FILES = [...new Set([...ALWAYS_ASKED, ...ALWAYS_PROTECTED].map((glob) => path.posix.basename(glob)))];
/** Folders that are looked into for the state folder of a project inside this one. */
const MAX_FOLDERS = 2000;
/** State folders of such projects that are looked at one by one. */
const MAX_PROJECTS = 20;
/** In the path of a file that stands for those of the folders not looked into. */
const UNSEEN = '/…/';
const NOT_LOOKED_INTO = new Set(['node_modules', '.git']);
const HOME_OR_HERE = [[/^\$(?:PWD\b|\{PWD\}|\(pwd\))(?=\/|$)/, '.'], [/^\$(?:HOME\b|\{HOME\})(?=\/|$)/, '~']];

/** The word as the program receives it, what is not known in it as SUBST. */
const received = (word) => withUnknown(HOME_OR_HERE.reduce((w, [name, folder]) => w.replace(name, folder), String(word))
  .replaceAll(QUOTED_GT, '>').replace(/\\(.)/g, '$1'));
const real = (p) => { stepDisk(); try { return toPosix(fs.realpathSync.native(p)); } catch { return p; } };
const there = (p) => { stepDisk(); return fs.existsSync(p); };
const isFolder = (p) => { stepDisk(); try { return fs.statSync(p).isDirectory(); } catch { return false; } };

/**
 * The files of the state folders one command can reach, looked up once.
 * @param {string[]} bases the folders that govern the command
 */
export function stateFiles(bases) {
  const inFolders = (folders) => folders.flatMap((dir) => FILES.map((name) => `${dir}/${name}`));
  let known = null;
  const looked = new Map();
  let left = MAX_FOLDERS;
  return {
    real: once(real),
    known: () => (known ??= inFolders([...new Set(bases)].flatMap((base) => STATE_DIRS.map((dir) => `${real(base)}/${dir}`)).filter(isFolder))),
    /** Those of the projects below `folder`. With too many folders to look into, one that stands for them all. */
    below(folder) {
      if (looked.has(folder)) return looked.get(folder);
      const found = [];
      const open = [folder];
      for (let i = 0; i < open.length; i += 1) {
        step(open[i].length);
        stepDisk();
        left -= 1;
        if (left < 0 || found.length > MAX_PROJECTS) { found.push(`${folder.replace(/\/$/, '')}${UNSEEN}${STATE_DIRS.at(-1)}`); break; }
        let entries = [];
        try { entries = fs.readdirSync(open[i], { withFileTypes: true }); } catch { /* not there, or not to be read */ }
        step(entries.length);
        for (const e of entries.filter((x) => x.isDirectory() && !NOT_LOOKED_INTO.has(x.name))) {
          const at = `${open[i].replace(/\/$/, '')}/${e.name}`;
          (STATE_DIRS.includes(foldName(e.name)) ? found : open).push(at);
        }
      }
      looked.set(folder, inFolders(found.slice(-MAX_PROJECTS)));
      return looked.get(folder);
    },
  };
}

/** The names from `folder` down to `file`, [] when they are one, null when the file is elsewhere. */
function partsBelow(folder, file) {
  if (folder === file) return [];
  const start = folder.endsWith('/') ? folder : `${folder}/`;
  return file.startsWith(start) ? file.slice(start.length).split('/') : null;
}

/** Does a simple pattern of grep match? null when it is not simple enough to say. */
function says(pattern, text) {
  if (!/^\^?[\w./\\ -]{1,200}\$?$/.test(pattern) || /\\(?![.\-/])/.test(pattern)) return null;
  return new RegExp(pattern).test(text);
}

/** The options of a grep: `-rl` is two. */
const letters = (args) => args.filter((a) => /^-[A-Za-z.]+$/.test(a)).join('');
const values = (args, name) => args.flatMap((a, i) => (a === name && args[i + 1] !== undefined ? [args[i + 1]] : a.startsWith(`${name}=`) ? [a.slice(name.length + 1)] : []));

/** `{ roots, holds(parts) }` for a walk that lists files by their name or their text, or null when `seg` is none. */
function listing(name, args, git) {
  if (git) {
    if (git.sub !== 'ls-files' && !(git.sub === 'grep' && (/l/i.test(letters(git.rest)) || git.rest.some((a) => /^--(?:name-only|files-with)/.test(a))))) return null;
    const given = git.sub === 'grep' ? git.operands.slice(git.rest.includes('-e') ? 0 : 1) : git.operands;
    const could = (parts) => parts[0] === UNSEEN.slice(1, -1) || given.some((g) => globCouldBe(`x${g.replace(/^\.\//, '')}`, `x${parts.join('/')}`) || parts.join('/').startsWith(`${g.replace(/^\.?\/*|\/+$/g, '')}/`) || g === '.');
    return { roots: ['.'], holds: (parts) => !given.length || could(parts) };
  }
  if (GREPS.has(name)) {
    const short = letters(args);
    const lists = /l/i.test(short) || args.some((a) => /^--files(?:$|-with)/.test(a));
    if (!lists || (name !== 'rg' && !/r/i.test(short) && !args.includes('--recursive'))) return null;
    if (name === 'rg' && !/\.|uu/.test(short) && !args.includes('--hidden')) return null;
    const operands = args.filter((a, i) => !a.startsWith('-') && !/^-[efgmABCtT]$/.test(args[i - 1] ?? ''));
    const roots = operands.slice(args.includes('-e') || args.includes('-f') || args.includes('--files') ? 0 : 1);
    const only = [...values(args, '--include'), ...(name === 'rg' ? values(args, '-g').filter((g) => !g.startsWith('!')) : [])];
    const without = [...values(args, '--exclude-dir'), ...values(args, '--exclude'), ...(name === 'rg' ? values(args, '-g').filter((g) => g.startsWith('!')).map((g) => g.slice(1).replace(/\/\**$/, '')) : [])];
    return { roots: roots.length ? roots : ['.'], holds: (parts) => (!only.length || only.some((g) => globCouldBe(`x${g.replace(/^.*\//, '')}`, `x${parts.at(-1)}`))) && !without.some((g) => !g.includes(SUBST) && parts.some((p) => globCouldBe(`x${g}`, `x${p}`))) };
  }
  if (FDS.has(name)) {
    if (!/[Hu]/.test(letters(args)) && !args.some((a) => /^--(?:hidden|unrestricted)$/.test(a))) return null;
    const operands = args.filter((a, i) => !a.startsWith('-') && !/^-(?:[etdEcjS]|-\w[\w-]*)$/.test(/^--(?:hidden|unrestricted|no-ignore|absolute-path|follow|print0|glob|full-path|fixed-strings|ignore-case|case-sensitive)$/.test(args[i - 1] ?? '') ? '' : args[i - 1] ?? ''));
    const kinds = [...values(args, '-e'), ...values(args, '--extension')];
    return { roots: operands.length > 1 ? operands.slice(1) : ['.'], holds: (parts) => (!operands.length || says(operands[0], parts.at(-1)) !== false || globCouldBe(`x${operands[0]}`, `x${parts.at(-1)}`)) && (!kinds.length || kinds.some((k) => parts.at(-1).endsWith(k))) };
  }
  return null;
}

/** `Get-ChildItem -Recurse`, with `-Filter` and `-Include`. */
function children(args) {
  const lower = args.map((a) => a.toLowerCase());
  if (!lower.some((a) => /^-(?:s|r(?:e(?:c(?:u(?:r(?:s(?:e)?)?)?)?)?)?)$/.test(a))) return null;
  const given = (option) => args.filter((_, i) => new RegExp(`^-${option}$`).test(lower[i - 1] ?? '')).flatMap((a) => a.split(','));
  const only = [...given('fi(?:l(?:t(?:er?)?)?)?'), ...given('i(?:n(?:c(?:l(?:u(?:de?)?)?)?)?)?')];
  const taken = new Set(['filter', 'include', 'exclude', 'depth']);
  const roots = args.filter((a, i) => !a.startsWith('-') && !taken.has((lower[i - 1] ?? '').slice(1)));
  return { roots: roots.length ? roots.flatMap((r) => r.split(',')) : ['.'], holds: (parts) => !only.length || only.some((g) => globCouldBe(`x${g}`, `x${parts.at(-1)}`)) };
}

/** The words after the options of `xargs`, and the mark that a name replaces. */
function xargsCommand({ name, args }) {
  let mark = name === 'parallel' ? '{}' : null;
  let i = 0;
  while (i < args.length && args[i].startsWith('-')) {
    const a = args[i];
    if (a === '-a' || a.startsWith('--arg-file')) return null;
    if (a === '-I' || a === '-J') mark = args[i + 1] ?? null;
    else if (/^-[IJ]./.test(a)) mark = a.slice(2);
    else if (a === '-i' || a === '--replace') mark = '{}';
    i += XARGS_VALUE.test(a) ? 2 : 1;
  }
  return { mark, words: args.slice(i) };
}

/** Does a filter of a pipeline leave this name out? */
function leftOut(seg, shown) {
  if (!GREPS.has(seg.name) || shown.includes(UNSEEN)) return false;
  const patterns = [...values(seg.args, '-e'), ...(seg.args.includes('-e') ? [] : seg.operands.slice(0, 1))].map((p) => p.replaceAll(QUOTED_GT, '>'));
  const said = patterns.flatMap((p) => p.split(/\\?\|/)).map((p) => says(p, shown));
  if (!said.length || said.includes(null)) return false;
  return said.some(Boolean) === /v/.test(letters(seg.args));
}

/**
 * @param {string[][]} segments
 * @param {object[]} meta both from tokenize()
 * @param {{ cwd: string|null, dialect: string, pwsh: boolean, values: Map, files: ReturnType<typeof stateFiles>, where: (word: string, cwd: string|null) => string[] }} ctx
 *        `where`: the absolute folders a word names; `pwsh`: false in a text that PowerShell gives to another shell
 * @returns {{ at: Map<number, { words: string[], file?: string, cwd: string|null }[]>, names: Map<string, string[]>}}
 *          `at`: for a segment, the commands the shell runs for each file; `names`: the files a variable can hold
 */
export function walkedCommands(segments, meta, ctx) {
  const out = { at: new Map(), names: new Map() };
  if (!segments.some((ws) => ws.some((w) => A_WALK.test(w)))) return out;
  for (const found of inEachShell((stays) => walkedFrom(segments, meta, { ...ctx, stays }))) for (const kind of ['at', 'names']) {
    for (const [key, list] of found[kind]) out[kind].set(key, [...new Set([...(out[kind].get(key) ?? []), ...list])]);
  }
  return out;
}

/** The same in one shell. `ctx.stays(seg)`: does a `cd` of this command leave it where it is? */
function walkedFrom(segments, meta, ctx) {
  const out = { at: new Map(), names: new Map() };
  const state = { cwd: ctx.cwd, cdMentionedEmberdoor: false, pwsh: ctx.pwsh, folders: ctx.folders };
  const run = (i, words, file) => { if (!out.at.has(i)) out.at.set(i, []); out.at.get(i).push({ words, file, cwd: state.cwd }); };
  // `C:\a\b`: on Windows, and in PowerShell, a backslash is also what stands between two folders.
  const windows = ctx.dialect === 'powershell' || process.platform === 'win32';
  /** The folders to walk, as the program receives them (`as`, for the words `typed`) and with their backslashes as slashes. */
  const bothSpellings = (roots, typed, as) => {
    if (!windows) return new Set(roots);
    const slashed = new Map(typed.flatMap((w, k) => (w.includes('\\') ? [[as[k], received(toPosix(w))]] : [])));
    return new Set(roots.flatMap((r) => (slashed.has(r) ? [r, slashed.get(r)] : [r])));
  };
  const give = (name, files) => { if (NAME.test(name) && files.length) out.names.set(name, [...new Set([...(out.names.get(name) ?? []), ...files])]); };

  /** The files below a folder for which `reached(parts, options)` gives an answer, each with it. */
  const reach = (root, reached) => ctx.where(root, state.cwd).flatMap((folder) => {
    const from = ctx.files.real(folder);
    const among = (files) => files.flatMap((file) => {
      const parts = partsBelow(from, file);
      const did = parts && reached(parts, { anyPath: file.includes(UNSEEN) });
      return did ? [{ file, parts, did, shown: `${root}/${parts.join('/')}` }] : [];
    });
    const found = among(ctx.files.known());
    if (found.length) return found;
    // Could it reach the file of a project further down? Only then is the disk asked.
    if (!FILES.some((name) => STATE_DIRS.some((dir) => [[dir, name], ['x', dir, name]].some((parts) => reached(parts, { anyPath: true }))))) return [];
    return among(ctx.files.below(from));
  });

  /** Can a list go to something in this command that takes names? Most lists are only read, and are not looked into. */
  const taken = ctx.dialect === 'powershell' || segments.some((ws) => ws.some((w) => XARGS.has(w) || READS_NAMES.has(w)));
  /** What a segment does with the files it walks to: runs commands for them, and gives a list of them. */
  const walk = (i, seg, { acts = true, lists = true } = {}) => {
    if (FINDS.has(seg.name)) {
      const typed = seg.args.map((a) => a.replaceAll('\\{\\}', '{}'));
      const filled = typed.map((a) => (a.includes('$') ? filledIn(a, ctx.values) : []));
      const ways = Math.max(1, ...filled.map((f) => f.length));
      const listed = [];
      for (let way = 0; way < ways; way += 1) {
        const given = typed.map((a, k) => filled[k][way] ?? filled[k][0] ?? a);
        const args = given.map(received);
        const { roots, at } = splitFind(args);
        const words = args.slice(at);
        if (acts) for (const file of findWritesTo(words)) run(i, ['tee', file]);
        if (!lists && !findActs(words)) continue;
        for (const root of bothSpellings(roots, given, args)) {
          for (const { file, did, shown } of reach(root, (parts, how) => { const did = findReaches(words, root, parts, how); return did && (lists || did.deleted || did.started.length) ? did : null; })) {
            if (acts && did.deleted) run(i, ['rm', file]);
            if (acts) for (const [a, b] of did.started) run(i, typed.slice(at + a, at + b).map((w) => w.replaceAll('{}', file)), file);
            if (did.listed) listed.push({ file, shown });
          }
        }
      }
      return listed;
    }
    const git = seg.name === 'git' ? gitParts(seg.args, state) : null;
    const cut = FDS.has(seg.name) ? seg.args.findIndex((a) => /^(?:-x|-X|--exec|--exec-batch)$/.test(a)) : -1;
    const typed = cut === -1 ? seg.args : seg.args.slice(0, cut);
    const own = typed.map(received);
    const list = CHILDREN.has(seg.name) && ctx.dialect === 'powershell' ? children(own) : listing(seg.name, own, git);
    if (!list || (cut === -1 && !lists)) return [];
    const found = [...bothSpellings(list.roots, typed, own)].flatMap((root) => reach(root, (parts) => (parts.length && list.holds(parts) ? {} : null))).filter(({ file }) => file.includes(UNSEEN) || there(file));
    if (cut === -1) return found;
    const inner = seg.args.slice(cut + 1).filter((w) => w !== '\\;' && w !== ';');
    if (acts) for (const { file } of found) run(i, inner.some((w) => w.includes('{')) ? inner.map((w) => w.replaceAll('{}', file)) : [...inner, file], file);
    return [];
  };

  /** The files that the next stage of a pipeline receives. */
  const handedOn = (seg, files) => {
    if (XARGS.has(seg.name)) return GREPS.has(parse(xargsCommand(seg)?.words ?? []).name) && /l/i.test(letters(seg.args)) ? files : [];
    if (GREPS.has(seg.name)) return files.filter(({ shown }) => !leftOut(seg, shown));
    return HANDS_ON.has(seg.name) ? files : [];
  };
  /** What the commands from segment `i` to the end of the `$( … )` they stand in write out. */
  const outputFrom = (list, ends, i) => {
    const all = [];
    let files = [];
    for (let k = i; k < list.length; k += 1) {
      const seg = parse(list[k]);
      files = k > i && ends[k - 1].end === '|' ? handedOn(seg, files) : walk(k, seg, { acts: false });
      if (ends[k].end !== '|') all.push(...files);
      if (ends[k].end === ')' || ends[k].end === '`') break;
    }
    return all.map(({ file }) => file);
  };
  const quotedOutput = (word) => {
    if (!/\$\(|`/.test(word) || !A_WALK.test(word)) return [];
    return nestedCommands(word.replaceAll(QUOTED_GT, '>')).slice(0, -1).flatMap(({ text }) => quoteReadings(text).flatMap((reading) => {
      const inner = tokenize(text, reading);
      return outputFrom(inner.segments, inner.meta, 0);
    }));
  };

  let files = [];
  const lists = []; // names that a `read` of this command can receive from `< <( … )`
  const readers = [];
  segments.forEach((ws, i) => {
    step(ws.length);
    const seg = parse(ws);
    if (CD.has(seg.name) && !ctx.stays(seg)) changeDirectory(seg.operands[0], state);
    const piped = i > 0 && meta[i - 1].end === '|';
    const arriving = piped ? files : [];
    const reader = ws.findIndex((w) => READS_NAMES.has(w));
    if (reader !== -1) {
      const names = ws.slice(reader + 1).filter((w) => NAME.test(w));
      readers.push(...names);
      for (const name of names) give(name, arriving.map(({ file }) => file));
    }
    if (arriving.length && XARGS.has(seg.name)) {
      const inner = xargsCommand(seg);
      if (inner?.words.length) for (const { file } of arriving) run(i, inner.mark && inner.words.some((w) => w.includes(inner.mark)) ? inner.words.map((w) => w.replaceAll(inner.mark, file)) : [...inner.words, file], file);
    }
    if (arriving.length && ctx.dialect === 'powershell') {
      if (PIPED_WRITERS.has(seg.name)) for (const { file } of arriving) run(i, [seg.name, file]);
      if (FOR_EACH.has(seg.name)) for (const { file } of arriving) run(i, seg.args.map((w) => w.replace(/^\{|\}$/g, '').replace(/\$(?:_|PSItem)(?:\.\w+)?/gi, file)).filter(Boolean));
    }
    files = piped ? handedOn(seg, files) : walk(i, seg, { lists: taken && meta[i].end === '|' });

    // `X=$(find …)`, `for f in $(find …)`, `rm $(find …)`, `done < <(find …)`, and each in backticks or in quotes.
    const last = ws.at(-1);
    const opens = i + 1 < segments.length && ((meta[i].end === '(' && (last.endsWith(SUBST) || last.endsWith('<'))) || meta[i].end === '`');
    const outside = opens ? outputFrom(segments, meta, i + 1) : [];
    if (outside.length && last.endsWith('<')) lists.push(...outside);
    ws.forEach((word, k) => {
      const inside = quotedOutput(word);
      const found = k === ws.length - 1 && !last.endsWith('<') ? [...inside, ...outside] : inside;
      if (!found.length) return;
      const assigned = /^([A-Za-z_]\w*)\+?=/.exec(word);
      const loop = ws.lastIndexOf('for', k);
      if (assigned) give(assigned[1], found);
      else if (loop !== -1 && ws[loop + 2] === 'in' && k > loop + 2) give(ws[loop + 1], found);
      else for (const file of new Set(found)) run(i, k === ws.length - 1 && meta[i].end === '`' ? [...ws, file] : ws.map((w, n) => (n === k ? file : w)));
    });
    const array = i > 0 && meta[i - 1].end === '(' && /^([A-Za-z_]\w*)\+?=$/.exec(segments[i - 1].at(-1));
    if (array && outside.length) give(array[1], outside);
  });
  for (const name of readers) give(name, lists);
  return out;
}
