/**
 * Is `emberdoor decide` only text in this bash call? For the question of guard-bash and nothing else:
 * no rule that blocks a command reads this file. Node standard library only, linear.
 *
 *   onlyReads(command)   true only when EVERY command the call starts is one listed here, which reads,
 *                        prints, stores or searches text and runs none of it. A program that is not
 *                        listed, an option that makes a listed one run something, a grammar the scanner
 *                        does not know: false, and the person is asked.
 */

import { startedCommands } from './heredoc-data.mjs';
import { step } from './judge-budget.mjs';
import { PRODUCT_NAMES } from './names.mjs';

const FOLDER = /^(?:\/(?:usr\/(?:local\/)?)?bin|\/opt\/homebrew\/bin)\//;
/** The command line under every name the product has had: the older one still works. */
export const EMBERDOOR = new RegExp(`(?:^|/)@?(?:${PRODUCT_NAMES.join('|')})(?:-core)?(?:@[\\w.^~-]+)?(?:\\.(?:mjs|js|cmd|ps1|exe))?$`, 'i');
const EMBERDOOR_READS = new Set(['decisions', 'signoff', 'register', 'notice', 'departments']);

/** Reader -> the arguments with which it can run something, or write where git would run it. Null: none. */
const READERS = new Map(Object.entries({
  grep: null, egrep: null, fgrep: null, cat: null, head: null, tail: null, wc: null, ls: null, cd: null, pwd: null, echo: null, true: null,
  cut: null, tr: null, jq: null,
  // `test` and `[` work out arithmetic in zsh, and `-v` a subscript: both run what a `$( … )` in them says.
  test: /^-(?:v|eq|ne|lt|le|gt|ge)$/, '[': /^-(?:v|eq|ne|lt|le|gt|ge)$/,
  rg: /^--(?:pre|hostname)/, ag: /^--pa/, less: /^[-+]/, more: /^[-+]/, printf: /^-v/, sort: /^-[^-]*o|^--(?:o|c)/,
}));
const GIT_READS = new Set(['grep', 'log', 'show', 'commit', 'tag', 'add', 'status', 'diff', 'rev-parse', 'branch']);
const GIT_RUNS = /^--o[pu]/; // --open-files-in-pager, --output, and their short forms
/** Of `git push`: a program named for the other end, and a remote that is itself a command (`ext::`). */
const PUSH_RUNS = /^--(?:rec|ex)|::/;
/** The names a `for` may give its values to: no shell or reader takes a setting from them. */
const LOOP_NAMES = new Set(['f', 'file', 'd', 'dir', 'i', 'x']);
const GH_READS = new Set(['issue', 'pr']);

function gitReads(args) {
  const [sub, ...rest] = args[0] === '-C' ? args.slice(2) : args;
  if (sub === 'push') return !rest.some((a) => PUSH_RUNS.test(a));
  // A new branch where HEAD is: it changes no file.
  if (sub === 'checkout' || sub === 'switch') return rest.length === 2 && rest[0] === (sub === 'checkout' ? '-b' : '-c') && !rest[1].startsWith('-');
  return GIT_READS.has(sub) && !rest.some((a) => GIT_RUNS.test(a) || (sub === 'grep' && /^-[^-]*O/.test(a)));
}

/** `find`: every command it is told to run is a reader, and it writes no list to a file. */
function findReads(args) {
  if (args.some((a) => /^-(?:ok|execdir|fprint|fls)/.test(a))) return false;
  return args.every((a, i) => {
    if (a !== '-exec') return true;
    step(args.length - i); // the words after it are copied and looked through, for each -exec
    const rest = args.slice(i + 1);
    const end = rest.findIndex((x) => x === ';' || x === '+');
    return end > 0 && plainReader(rest.slice(0, end));
  });
}

function plainReader([name, ...args]) {
  const program = name.replace(FOLDER, '');
  return READERS.has(program) && !args.some((a) => READERS.get(program)?.test(a));
}

/** `emberdoor decide --help` as the whole call. As one word of a longer one it could be the reason that is recorded. */
function emberdoorReads(words) {
  const [name, sub, ...rest] = ['npx', 'node'].includes(words[0]) ? words.slice(1) : words;
  if (!EMBERDOOR.test(name ?? '')) return false;
  return EMBERDOOR_READS.has(sub) || (sub === 'decide' && rest.length === 1 && rest[0] === '--help');
}

function reads({ words }) {
  if (!words.length) return true; // a bare redirection
  const [name, ...args] = words[0] === 'sudo' ? words.slice(1) : words;
  switch ((name ?? '').replace(FOLDER, '')) {
    case '': return false;
    case 'git': return gitReads(args);
    case 'gh': return GH_READS.has(args[0]);
    case 'find': return findReads(args);
    case 'xargs': { // what it adds comes from its input, so only a reader no argument can turn into a runner
      const rest = /^-[0r]+$/.test(args[0] ?? '') ? args.slice(1) : args;
      return rest.length > 0 && plainReader(rest) && READERS.get(rest[0].replace(FOLDER, '')) === null;
    }
    case 'sed': return args[0] === '-n' && /^[\d,$;p]+$/.test(args[1] ?? '') && !args.slice(2).some((a) => a.startsWith('-'));
    case 'uniq': return args.filter((a) => !a.startsWith('-')).length < 2; // the second name is a file it writes
    default: return plainReader([name, ...args]) || emberdoorReads([name, ...args]);
  }
}

/** A reader no argument can turn into a program that runs something: what is safe on a value the command does not show. */
const alwaysReader = ([name, ...args]) => plainReader([name ?? '', ...args]) && READERS.get((name ?? '').replace(FOLDER, '')) === null;

/**
 * `for f in a b; do grep x $f; done`. The values must be written out and be no options, and the whole call may
 * then start only the loop and readers that stay readers whatever they are given.
 */
function loopReads(commands) {
  return commands.every(({ words }) => {
    if (words[0] === 'for') return LOOP_NAMES.has(words[1]) && words[2] === 'in' && words.slice(3).every((w) => !/^[-*?[~]|[$`{]/.test(w));
    if (words[0] === 'done') return words.length === 1;
    const rest = words[0] === 'do' ? words.slice(1) : words;
    return !rest.length || alwaysReader(rest);
  });
}

export function onlyReads(command) {
  const commands = startedCommands(command);
  if (!commands?.length) return false;
  if (commands.some((c) => c.words[0] === 'for')) return loopReads(commands);
  if (!commands.every(reads)) return false;
  // git and gh run hooks and configured programs: a call that also writes a file may have just written one.
  return !(commands.some((c) => c.toFile) && commands.some((c) => c.words.some((w) => /(?:^|\/)(?:git|gh)$/.test(w))));
}
