/**
 * Commands that may change the tree without saying which files (ROADMAP M94, after the third review).
 *
 * A pass speaks of the tree it ran on. Removing a directory, installing a package or running a
 * program whose writes the gate cannot see may change that tree, so a pass before it is in doubt: it
 * is never `verified`, and nothing is refused either. The question is asked the other way round from
 * a list of writers: a program of the project, a package tool or a build tool may change files unless
 * its subcommand only reads (`programs` in data/stacks.json). A check the gate knows never comes here,
 * and neither does an edit it can name. Not asked: a system program with a name of its own (`curl`,
 * `docker`), which the Limits page says. Node standard library only.
 */
import { REMOVERS, INTERPRETERS, NOT_FILES } from './shell-edits.mjs';

const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh']);
/** Options under which an interpreter or a shell reads a script and does not run it. */
const ONLY_READS = new Set(['--check', '--version', '--help', '-V']);
/** Options that carry the script on the line, where lib/shell-edits.mjs reads it. */
const INLINE = /^-[A-Za-z]*[cep]$|^--(?:eval|print)$/;
const SYSTEM_DIR = /^\/(?:usr|bin|sbin|opt)\//;
const GIT_CHANGES = new Set(['submodule', 'sparse-checkout', 'lfs', 'bisect']);

/** Does this interpreter or shell run a script file, or a module? */
function runsFile(seg) {
  if (seg.args.some((a) => ONLY_READS.has(a))) return false;
  if (SHELLS.has(seg.name)) return !seg.args.includes('-n') && !seg.args.some((a) => /^-[A-Za-z]*c$/.test(a)) && seg.operands.length > 0;
  if (seg.args.some((a) => INLINE.test(a))) return false;
  return seg.args.includes('-m') || (seg.operands.length > 0 && seg.operands[0] !== '-');
}

/** Does a program of the project, a package tool or a build tool run here, with a subcommand that is not known to only read? */
function runsProgram(seg, data) {
  if (INTERPRETERS.has(seg.name) || SHELLS.has(seg.name)) return runsFile(seg);
  const { tools = [], tasks = [], reads = [] } = data.programs ?? {};
  if (seg.args.some((a) => ONLY_READS.has(a))) return false;
  if (tasks.includes(seg.name)) return true; // the names of their targets say nothing
  if (tools.includes(seg.name)) return !reads.includes(seg.operands[0] ?? '');
  return /\//.test(seg.raw ?? '') && !SYSTEM_DIR.test(seg.raw); // `./gen.sh`, `scripts/gen`
}

/**
 * The checkout a command may have changed: its path in the project, null when it is not known which,
 * undefined when nothing in this project can have changed.
 * @param {{name, args, operands, raw}} seg
 * @param {{data, places, cwd: string|null, expand: (words: string[]) => string[]}} ctx  cwd: null when it is not known
 */
export function mayChange(seg, { data, places, cwd, expand }) {
  const at = cwd === null || !places ? null : places.place(cwd, null, { directory: true });
  const here = at === null ? (places ? null : '') : at.inside ? at.checkout ?? '' : undefined;
  if (REMOVERS.has(seg.name) || seg.name === 'rmdir') {
    const recursive = seg.args.some((a) => /^-[A-Za-z]*[rR]|^--recursive$/.test(a));
    for (const target of expand(seg.operands)) {
      if (!recursive && /[^/]\.[A-Za-z0-9]{1,8}$/.test(target)) continue; // one file, by name: lib/shell-edits.mjs says what it is
      if (/[$`*?{}\uE000-\uF8FF\uFFF0-\uFFFF]/.test(target) || !places) return here;
      const place = places.place(target, cwd);
      if (place.inside && !place.foundry) return place.checkout ?? '';
    }
    return undefined;
  }
  if (NOT_FILES.has(seg.name)) return undefined;
  if (seg.name === 'git' ? GIT_CHANGES.has(seg.operands[0]) : runsProgram(seg, data)) return here;
  return undefined;
}
