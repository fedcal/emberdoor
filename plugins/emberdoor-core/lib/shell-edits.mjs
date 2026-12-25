/**
 * Which writes of a shell line, a tool call or a path are edits of this project's code (ROADMAP
 * M94). The shell-write detector itself is lib/switchboard-write.mjs (M82). Node standard library only.
 */
import path from 'node:path';
import { toPosix, isAbsolute, QUOTED_GT } from './switchboard-write.mjs';
import { loadStacks } from './stack-data.mjs';
import { unwrap } from './shell-classify.mjs';
import { projectPlaces, isStatePath } from './project-paths.mjs';
import { scriptWrites, MAX_SCRIPT } from './script-writes.mjs';

const inList = (list, v) => (list instanceof Set ? list.has(v) : Array.isArray(list) && list.includes(v));

/** A file whose edit is not a claim that code is done: documentation, a licence, an image, an ignore file. */
export function isNonCode(file, data = loadStacks()) {
  if (typeof file !== 'string' || !file) return false;
  const f = toPosix(file);
  const base = path.posix.basename(f).toLowerCase();
  const ext = /\.([a-z0-9]+)$/.exec(base)?.[1];
  if (/(?:^|\/)\.github\/(?:ISSUE|DISCUSSION)_TEMPLATE\//i.test(f)) return true;
  if (inList(data.nonCodeNames, base) || inList(data.nonCodeNames, base.replace(/\.(?:txt|md|rst)$/, ''))) return true;
  // An .mdx page under a source directory is a component, not a note; in a content collection it is a page of text.
  if (ext === 'mdx' && /(?:^|\/)(?:src|app|pages|components)\//.test(f) && !/(?:^|\/)content\//.test(f)) return false;
  return Boolean(ext) && (inList(data.docExtensions, ext) || inList(data.nonCodeExtensions, ext));
}

/**
 * A write the gate does not count at all: a scratch file, something in the state folder, under any name it has had (the
 * blackboard, receipts, memory), an installed package, or a path outside the project. The path is normalised first, so
 * `/tmp/../home/me/project/src/a.js` is what it is.
 */
export function ignoredTarget(file, root, data = loadStacks(), { places = null, cwd = null } = {}) {
  const f = path.posix.normalize(toPosix(String(file ?? '')));
  if (!f || f === '.' || /^(?:nul|con|\$null|\/dev\/null)$/i.test(f)) return true;
  if (/(?:^|\/)node_modules(?:\/|$)/.test(f)) return true;
  // The project, however the path is spelled: a link, another letter case, `/c/` for `C:\\` (lib/project-paths.mjs).
  const where = places ?? (root ? projectPlaces(root) : null);
  if (where) {
    const at = where.place(f, cwd);
    return !at.inside || at.state;
  }
  if (!isAbsolute(f)) return isStatePath(f) || /^\.\.(?:\/|$)/.test(f);
  return data.scratchPrefixes.some((p) => f.startsWith(p)) || /^[a-z]:\/(?:users\/[^/]+\/appdata\/local\/temp|windows\/temp|te?mp)\//i.test(f);
}

export const hasExtension = (t) => /\.[A-Za-z0-9]{1,8}$/.test(t);
export const NOT_FILES = new Set(['mkdir', 'md', 'rmdir']);
export const REMOVERS = new Set(['rm', 'unlink', 'shred', 'remove-item', 'ri', 'del', 'erase']);
export const INTERPRETERS = new Set(['python', 'python3', 'python2', 'node', 'nodejs', 'deno', 'bun', 'ruby', 'perl', 'php']);
export const CODE_WRITES = /(?<!std(?:out|err)\.)\b(?:write\w*|appendFile\w*|unlink\w*|rename\w*|rmSync|rmdir\w*|mkdir\w*|copyFile\w*|truncate\w*|file_put_contents|fwrite|shutil\.\w+|os\.(?:remove|replace|rename))\b|\bopen\s*\([^()]{0,300}['"][wax]\+?b?['"]/;
const REWRITE_OFF = new Set(['--check', '--diff', '--dry-run', '--list-different', '-l', '-n', '--help', '--version']);

/** `git -C dir checkout x` is `git checkout x`, run in `dir`. */
export function withoutDir(seg) {
  if (seg.name !== 'git' || seg.args[0] !== '-C' || !seg.args[1]) return seg;
  const at = seg.operands.indexOf(seg.args[1]);
  return { ...seg, args: seg.args.slice(2), operands: seg.operands.filter((_, i) => i !== at) };
}

/** Does the command change files it does not name, in the directory it runs in? `git apply`, `patch`, a formatter. */
export function opaqueWrite(seg, data) {
  if (seg.name === 'patch') return true;
  // `npm run lint -- --fix`: whatever the script runs, it was asked to rewrite.
  if (/^(?:npm|pnpm|yarn|bun)$/.test(seg.name) && seg.args.some((a) => a === '--fix' || a === '--write')) return true;
  if (seg.name === 'git') {
    const [sub, next] = seg.operands;
    return ['apply', 'am', 'cherry-pick', 'revert'].includes(sub) || (sub === 'stash' && (next === 'pop' || next === 'apply'));
  }
  const [name, args] = unwrap(seg.name, seg.args, data);
  if ([...seg.args, ...args].some((a) => REWRITE_OFF.has(a))) return false;
  return (data.rewriters ?? []).some(([cmd, flag]) => (cmd === seg.name && (!flag || seg.args.includes(flag))) || (cmd === name && (!flag || args.includes(flag))));
}

/* ------------------------------------------------------------------ PowerShell writes */

// The guard's question is "could this touch a protected path", so writeTargets() offers every
// operand of a write cmdlet. The gate's question is "which file was edited", and for a cmdlet the
// content is an operand too: `Set-Content notes.md 'hello'` edits notes.md, not hello.
const PS_WRITES = new Set(['set-content', 'sc', 'add-content', 'ac', 'out-file', 'new-item', 'ni', 'tee-object', 'clear-content', 'clc']);
const PS_COPIES = new Set(['copy-item', 'cpi', 'move-item', 'mi']);
const PS_PATH = ['-path', '-literalpath', '-filepath', '-pspath', '-lp'];
const PS_VALUED = new Set([...PS_PATH, '-destination', '-name', '-value', '-itemtype', '-type', '-encoding', '-inputobject', '-filter', '-include', '-exclude', '-width', '-stream', '-credential', '-variable']);
/** A path the command line does not spell out: a variable, an expression, a substitution. */
export const UNKNOWN_FILE = Symbol('unknown file');
/** Files a command changes without naming them, all in the directory it runs in. */
export const UNKNOWN_HERE = Symbol('unknown file here');

const READ_SCRIPTS = new Set(['python', 'python3', 'python2', 'node', 'nodejs', 'deno', 'bun']);
/** The files a script given to an interpreter writes: the paths it spells out or gets as an argument, and UNKNOWN_FILE for one it does not. */
export function scriptTargets(name, script, argv = []) {
  const text = String(script ?? '').replace(new RegExp(QUOTED_GT, 'g'), '>');
  if (text.length <= MAX_SCRIPT && !CODE_WRITES.test(text)) return [];
  if (!READ_SCRIPTS.has(name)) return [UNKNOWN_FILE];
  const { files, unknown } = scriptWrites(text, argv);
  return unknown ? [...files, UNKNOWN_FILE] : files;
}

/**
 * The file a PowerShell write cmdlet writes. undefined: not such a cmdlet. UNKNOWN_FILE: it is
 * one, and the path is a variable or an expression — an edit all the same, of a file not known.
 */
export function powershellTarget(seg) {
  const copies = PS_COPIES.has(seg.name);
  if (!copies && !PS_WRITES.has(seg.name)) return undefined;
  const named = {};
  const positional = [];
  for (let i = 0; i < seg.args.length; i += 1) {
    const key = seg.args[i].toLowerCase();
    if (PS_VALUED.has(key)) { named[key] = seg.args[i + 1]; i += 1; continue; }
    if (/^-[a-z]/.test(key)) continue; // a switch: -Force, -NoNewline, -Append
    positional.push(seg.args[i]);
  }
  const source = PS_PATH.map((o) => named[o]).find((v) => v !== undefined);
  let target = copies ? named['-destination'] ?? positional[source === undefined ? 1 : 0] : source ?? positional[0];
  if (!copies && named['-name'] !== undefined) target = `${String(source ?? positional[0] ?? '.').replace(/[\\/]+$/, '')}/${named['-name']}`;
  if (typeof target !== 'string' || target === '' || /[$()`{}*?]|^@|￾|￿/.test(target)) return UNKNOWN_FILE;
  return target;
}
