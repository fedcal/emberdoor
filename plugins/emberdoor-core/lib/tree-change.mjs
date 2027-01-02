/**
 * Commands that may change the tree without saying which files (ROADMAP M94, third and fourth review).
 *
 * A pass speaks of the tree it ran on. Removing a directory, installing a package or running a
 * program whose writes the gate cannot see may change that tree, so a pass before it is in doubt: it
 * is never `verified`, and nothing is refused either. The question is asked the other way round from
 * a list of writers: a program of the project, a package tool or a build tool may change files unless
 * its subcommand only reads (`programs` in data/stacks.json). An option makes a program read only when
 * it is the program's own: `node gen.js --version 1.2` runs gen.js, and what `./gen.sh --version` does
 * with its argument is for gen.sh to say. A check the gate knows never comes here, and neither does an
 * edit it can name. Not asked: a system program with a name of its own (`curl`, `protoc`), which the
 * Limits page says. Node standard library only.
 */
import { REMOVERS, INTERPRETERS, NOT_FILES } from './shell-edits.mjs';
import { longOptions } from './shell-options.mjs';
import { parse, IN_PLACE } from './switchboard-write.mjs';

const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh']);
/** Options under which an interpreter or a tool reads or answers, and runs nothing. */
const ONLY_READS = new Set(['--check', '--version', '--help', '-V']);
/** Options that carry the script on the line, where lib/shell-edits.mjs reads what it writes. */
const INLINE = /^-[A-Za-z]*[cep]$|^--(?:eval|print)$/;
/** A script that starts another program or moves whole directories: what it writes is not on the line. */
const STARTS_ANOTHER = /\b(?:subprocess|child_process|runpy|Popen|popen|execSync|execFile\w*|spawn\w*|shell_exec|passthru|cpSync|renameSync|FileUtils)\b|\bshutil\.(?:copytree|rmtree|move)\b|\bsystem\b[ \t]{0,4}[("'`]|\b(?:exec|eval)[ \t]{0,4}\(|\bos\.exec|%x[[({]|`[^`\n]{1,300}`/;
const SYSTEM_DIR = /^\/(?:usr|bin|sbin|opt)\//;
const GIT_CHANGES = new Set(['submodule', 'sparse-checkout', 'lfs', 'bisect', 'read-tree', 'checkout-index']);
/** What git does to files it was given by `xargs` or `find`. */
const GIT_WRITES = new Set(['checkout', 'restore', 'reset', 'clean', 'apply', 'rm', 'mv', ...GIT_CHANGES]);
/** Commands that run the command after them, and the options of theirs that take a value. */
const RUNS_ANOTHER = new Set(['timeout', 'gtimeout', 'nice', 'ionice', 'nohup', 'env', 'time', 'stdbuf', 'caffeinate', 'command', 'sudo', 'setsid', 'xargs', 'gxargs']);
const VALUED = /^-(?:[unkscIPLdEa]|S)$/;
/** Their first word is the name of a program, not a subcommand that may only read. */
const RUNS_NAMED = new Set(['npx', 'bunx', 'pnpx', 'uvx']);
/** Writers that take their files from `xargs` or `find`, so the line does not name them. */
const WRITERS = new Set([...REMOVERS, 'rmdir', 'mv', 'cp', 'ln', 'tee', 'touch', 'truncate', 'install', 'dd', 'patch']);

/** The arguments before the first word that is not an option: those of the program itself. */
function ownOptions(args) {
  const at = args.findIndex((a) => !a.startsWith('-') || a === '-');
  return at < 0 ? args : args.slice(0, at);
}

/** Does this interpreter or shell run a script the gate does not read: a file, a module, or what is fed to it? */
function runsScript({ name, args: words }, { piped, fed, script }) {
  const args = longOptions(name, words);
  const own = ownOptions(args);
  if (own.some((a) => ONLY_READS.has(a))) return false;
  const shell = SHELLS.has(name);
  if (shell && own.some((a) => /^-[A-Za-z]*n/.test(a))) return false; // `bash -n x.sh` reads it
  const inline = own.findIndex((a) => (shell ? /^-[A-Za-z]*c$/ : INLINE).test(a));
  if (inline >= 0) return !shell && STARTS_ANOTHER.test(String(args[inline + 1] ?? '')); // a shell's own line was read where it stands
  if (own.includes('-m')) return true;
  const first = args[own.length];
  if (first !== undefined && first !== '-' && !(shell && own.includes('-s'))) return true;
  if (script !== null) return !shell && STARTS_ANOTHER.test(script);
  return piped || fed;
}

/** The command that `timeout 5`, `xargs -n 1` or `find … -exec` runs, as words; null when this is none of them. */
function innerWords({ name, args }) {
  if (name === 'find' || name === 'gfind') {
    const at = args.findIndex((a) => /^-(?:exec|execdir|ok|okdir)$/.test(a));
    return at < 0 ? [] : args.slice(at + 1).filter((a) => a !== '{}' && a !== '+' && a !== ';' && a !== '\\;');
  }
  if (!RUNS_ANOTHER.has(name)) return null;
  let k = 0;
  while (k < args.length && (/^-/.test(args[k]) || /^[A-Za-z_]\w*=/.test(args[k]) || /^\d+(?:\.\d+)?[smhd]?$/.test(args[k]))) k += VALUED.test(args[k]) ? 2 : 1;
  return args.slice(k);
}

/** Does it write the files that `xargs` or `find` hands it? */
const writesGiven = (seg) => WRITERS.has(seg.name) || (seg.name === 'git' && GIT_WRITES.has(seg.operands[0]))
  || (IN_PLACE.has(seg.name) && seg.args.some((a) => /^-[a-z]{0,3}i/.test(a))) || seg.args.some((a) => /^--(?:write|fix|in-place)\b/.test(a));

/** Is it a program the line gives by its place (`./gen.sh`, `scripts/gen`) or by a variable (`$CMD`, which may be anything)? */
const ofTheProject = (raw) => /^(?:\$|\uFFFE)/.test(raw) || (/\//.test(raw) && !SYSTEM_DIR.test(raw));

/** Does a program of the project, a package tool or a build tool run here, with a subcommand that is not known to only read? */
function runsProgram(seg, ctx, depth = 0) {
  const { name, args, operands, raw = '' } = seg;
  if (name === 'eval') return true;
  if (name === 'source' || name === '.') return !/(?:^|\/)activate(?:\.\w{1,8})?$/.test(args[0] ?? ''); // a virtual environment
  const inner = depth < 4 ? innerWords(seg) : null;
  if (inner !== null) {
    if (!inner.length) return false;
    const next = { ...parse(inner), raw: inner[0] };
    const given = name === 'find' || name === 'gfind' || name === 'xargs' || name === 'gxargs';
    return (given && writesGiven(next)) || runsProgram(next, given ? { ...ctx, piped: false, fed: false } : ctx, depth + 1);
  }
  if (INTERPRETERS.has(name) || SHELLS.has(name)) return runsScript(seg, ctx);
  if (name === 'java') return args.some((a) => !a.startsWith('-')); // a class or an archive; `java -version` names none
  if (name === 'git') return GIT_CHANGES.has(operands[0]);
  const { tools = [], tasks = [], reads = [] } = ctx.data.programs ?? {};
  // `npm --version` is a tool that answers. A program of the project does with the same word what it likes.
  if (args.length === 1 && ONLY_READS.has(args[0])) return ofTheProject(raw);
  if (tasks.includes(name)) return true; // the names of their targets say nothing
  if (RUNS_NAMED.has(name)) return !(args.length === 2 && args[0] === operands[0] && ONLY_READS.has(args[1])); // `npx tsc --version`
  if (tools.includes(name)) return !reads.includes(operands[0] ?? '');
  return ofTheProject(raw);
}

/**
 * The checkout a command may have changed: its path in the project, null when it is not known which,
 * undefined when nothing in this project can have changed.
 * @param {{name, args, operands, raw}} seg
 * @param {{data, places, cwd: string|null, expand: (words: string[]) => string[], piped?: boolean, fed?: boolean, script?: string|null}} ctx
 *   cwd: null when it is not known; piped, fed: another command or a file is its input; script: the here-document it reads
 */
export function mayChange(seg, { data, places, cwd, expand, piped = false, fed = false, script = null }) {
  const at = cwd === null || !places ? null : places.place(cwd, null, { directory: true });
  const here = at === null ? (places ? null : '') : at.inside ? at.checkout ?? '' : undefined;
  if (REMOVERS.has(seg.name) || seg.name === 'rmdir') {
    const recursive = seg.args.some((a) => /^-[A-Za-z]*[rR]|^--recursive$/.test(a));
    for (const target of expand(seg.operands)) {
      if (!recursive && /[^/]\.[A-Za-z0-9]{1,8}$/.test(target)) continue; // one file, by name: lib/shell-edits.mjs says what it is
      if (/[$`*?{}\uE000-\uF8FF\uFFF0-\uFFFF]/.test(target) || !places) return here;
      const place = places.place(target, cwd);
      if (place.inside && !place.state) return place.checkout ?? '';
    }
    return undefined;
  }
  if (NOT_FILES.has(seg.name)) return undefined;
  return runsProgram(seg, { data, piped, fed, script }) ? here : undefined;
}
