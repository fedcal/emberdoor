/**
 * Which writes of a shell line, a tool call or a path are edits of this project's code (ROADMAP
 * M94). The shell-write detector itself is lib/switchboard-write.mjs (M82). Node standard library only.
 */
import path from 'node:path';
import { toPosix, isAbsolute } from './switchboard-write.mjs';
import { loadStacks } from './stack-data.mjs';
import { unwrap } from './shell-classify.mjs';
import { projectPlaces } from './project-paths.mjs';

const inList = (list, v) => (list instanceof Set ? list.has(v) : Array.isArray(list) && list.includes(v));

/** A file whose edit is not a claim that code is done: documentation, a licence, an image, an ignore file. */
export function isNonCode(file, data = loadStacks()) {
  if (typeof file !== 'string' || !file) return false;
  const f = toPosix(file);
  const base = path.posix.basename(f).toLowerCase();
  const ext = /\.([a-z0-9]+)$/.exec(base)?.[1];
  if (inList(data.nonCodeNames, base) || inList(data.nonCodeNames, base.replace(/\.(?:txt|md|rst)$/, ''))) return true;
  // A .txt file is a note, except the ones a build reads: requirements.txt, CMakeLists.txt.
  if (ext === 'txt' && (/(?:^|\/)(?:src|lib|app|pkg|internal|cmd)\//.test(f) || /^(?:requirements|constraints|cmakelists|dev-requirements|test-requirements)[\w.-]*\.txt$/i.test(base) || /(?:^|\/)requirements\/[^/]+$/i.test(f))) return false;
  // An .mdx page under a source directory is a component, not a note.
  if (ext === 'mdx' && /(?:^|\/)(?:src|app|pages|components)\//.test(f)) return false;
  return Boolean(ext) && (inList(data.docExtensions, ext) || inList(data.nonCodeExtensions, ext));
}

/**
 * A write the gate does not count at all: a scratch file, something under `.foundry/` (the
 * blackboard, receipts, memory), or a path outside the project. The path is normalised first, so
 * `/tmp/../home/me/project/src/a.js` is what it is.
 */
export function ignoredTarget(file, root, data = loadStacks(), { places = null, cwd = null } = {}) {
  const f = path.posix.normalize(toPosix(String(file ?? '')));
  if (!f || f === '.' || /^(?:nul|con|\$null|\/dev\/null)$/i.test(f)) return true;
  // The project, however the path is spelled: a link, another letter case, `/c/` for `C:\\` (lib/project-paths.mjs).
  const where = places ?? (root ? projectPlaces(root) : null);
  if (where) {
    const at = where.place(f, cwd);
    return !at.inside || at.foundry;
  }
  if (!isAbsolute(f)) return /^\.foundry(?:\/|$)/.test(f) || /^\.\.(?:\/|$)/.test(f);
  return data.scratchPrefixes.some((p) => f.startsWith(p)) || /^[a-z]:\/(?:users\/[^/]+\/appdata\/local\/temp|windows\/temp|te?mp)\//i.test(f);
}

export const hasExtension = (t) => /\.[A-Za-z0-9]{1,8}$/.test(t);
export const NOT_FILES = new Set(['mkdir', 'md', 'rmdir']);
export const REMOVERS = new Set(['rm', 'unlink', 'shred', 'remove-item', 'ri', 'del', 'erase']);
export const INTERPRETERS = new Set(['python', 'python3', 'python2', 'node', 'nodejs', 'deno', 'bun', 'ruby', 'perl', 'php']);
export const CODE_WRITES = /\b(?:write\w*|appendFile\w*|unlink\w*|rename\w*|rmSync|rmdir\w*|mkdir\w*|copyFile\w*|truncate\w*|file_put_contents|fwrite|shutil\.\w+|os\.(?:remove|replace|rename))\b|\bopen\s*\([^()]{0,300}['"][wax]\+?b?['"]/;
const REWRITE_OFF = new Set(['--check', '--diff', '--dry-run', '--list-different', '-l', '-n', '--help', '--version']);

/** Does the command change files it does not name? `git apply`, `patch`, a formatter, an interpreter one-liner that writes. */
export function opaqueWrite(seg, data) {
  if (seg.name === 'patch') return true;
  if (seg.name === 'git') {
    const [sub, next] = seg.operands;
    return ['apply', 'am', 'cherry-pick', 'revert'].includes(sub) || (sub === 'stash' && (next === 'pop' || next === 'apply'));
  }
  if (INTERPRETERS.has(seg.name)) {
    const at = seg.args.findIndex((a) => /^-[A-Za-z]*[ce]$/.test(a) || a === '--eval' || a === 'eval');
    return at >= 0 && CODE_WRITES.test(String(seg.args[at + 1] ?? '').slice(0, 20000));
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
