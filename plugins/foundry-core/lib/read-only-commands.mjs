/**
 * The short list of commands known to only read their operands (ROADMAP M95, security review of
 * 2026-12-17, finding F1). lib/layer-command.mjs denies a command that names a configuration
 * layer file unless every part of it that touches the file is on this list, so a command missing
 * here is a false block and a command wrongly here is a hole. The bar for an entry: no option of
 * it writes a file or starts another program, or the option that does is refused below.
 *
 * Pure functions over the words of one command. Node standard library only.
 */
import { abbreviates, harmlessSetting } from './program-environment.mjs';
import { QUOTED_GT, optionValues, parse, quoteReadings, quotedSubstitutions, tarFile, tokenize } from './shell-tokens.mjs';

/** No option of these writes a file or runs a program, and their operands are only read. */
export const PLAIN_READERS = new Set(['cat', 'head', 'tail', 'wc', 'grep', 'egrep', 'fgrep', 'zgrep', 'zcat', 'ls', 'stat', 'file', 'du', 'df',
  'cmp', 'comm', 'diff', 'md5', 'md5sum', 'shasum', 'sha1sum', 'sha256sum', 'sha512sum', 'cksum', 'od', 'hexdump', 'strings',
  'basename', 'dirname', 'realpath', 'readlink', 'cut', 'tr', 'nl', 'column', 'fold', 'paste', 'rev', 'tac', 'jq', 'seq', 'expr',
  'which', 'whence', 'whereis', 'date', 'id', 'whoami', 'uname', 'pbcopy']);

/** Shell words that run nothing themselves, or only change the state of the shell. */
const SHELL_WORDS = new Set(['', 'echo', 'printf', 'print', 'true', 'false', ':', 'test', '[', '[[', 'pwd', 'cd', 'chdir', 'pushd', 'popd', 'dirs',
  'read', 'mapfile', 'readarray', 'export', 'unset', 'local', 'declare', 'typeset', 'readonly', 'set', 'shift', 'return', 'exit', 'break', 'continue',
  'type', 'sleep', 'wait', 'let', 'for', 'select', 'case', 'esac', 'done', 'fi', 'in', '}', ')', ']]', 'foundry']);

/** Cmdlets and their aliases that only read, or only change the location. */
const PWSH_READERS = new Set(['get-content', 'gc', 'type', 'select-string', 'sls', 'test-path', 'get-item', 'gi', 'get-itemproperty', 'gp',
  'get-childitem', 'gci', 'dir', 'convertfrom-json', 'convertto-json', 'write-output', 'write-host', 'write', 'get-filehash', 'resolve-path', 'rvpa',
  'split-path', 'join-path', 'measure-object', 'measure', 'select-object', 'where-object', 'where', 'out-string', 'out-host', 'out-null',
  'format-table', 'ft', 'format-list', 'fl', 'format-hex', 'compare-object', 'compare', 'get-location', 'gl', 'set-location', 'sl',
  'push-location', 'pop-location', 'else', 'elseif', 'foreach', 'get-acl']);

/** What prints or keeps a NAME, as opposed to the content of a file: its output can become another command's argument. */
const NAME_SOURCES = new Set(['echo', 'printf', 'print', 'ls', 'find', 'fd', 'realpath', 'readlink', 'dirname', 'basename', 'read', 'mapfile', 'readarray',
  'set', 'for', 'select', 'join-path', 'resolve-path', 'rvpa', 'split-path', 'get-childitem', 'gci', 'dir', 'get-item', 'gi', 'write-output', 'write']);
export const producesNames = (name, args) => NAME_SOURCES.has(name)
  || (['grep', 'egrep', 'fgrep', 'rg', 'ag'].includes(name) && args.some((a) => /^-[A-Za-z]*[lL]/.test(a) || /^--files/.test(a)))
  || (name === 'git' && args.some((a) => a === 'ls-files' || /^--name-(?:only|status)$/.test(a)));

const GIT_READS = new Set(['status', 'diff', 'log', 'show', 'blame', 'annotate', 'grep', 'ls-files', 'ls-tree', 'cat-file', 'rev-parse', 'rev-list',
  'check-ignore', 'check-attr', 'describe', 'shortlog', 'whatchanged', 'diff-tree', 'diff-index', 'diff-files', 'name-rev', 'merge-base',
  'for-each-ref', 'reflog', 'add', 'commit', 'tag', 'branch', 'push', 'fetch', 'help', 'version']);
/** Options of the subcommands above that start a program or write the file they name; git accepts them shortened. */
const GIT_ACTS = ['--output', '--ext-diff', '--textconv', '--open-files-in-pager', '--upload-pack', '--receive-pack', '--exec'];
/** `ext::COMMAND` as a remote is a program to run. */
const TRANSPORT = /^[\w+.-]+::/;

/** git: the subcommand reads, or records what is already there. `parts` is gitParts() of the same words. */
function gitReads(args, parts) {
  const dryRun = parts.sub === 'clean' && parts.rest.some((a) => /^(?:--dry-run|-[A-Za-z]*n[A-Za-z]*)$/.test(a));
  if (!GIT_READS.has(parts.sub) && !dryRun && !onlyUnstages(parts)) return false;
  if (parts.rest.some((a) => abbreviates(a, GIT_ACTS, ['--text']))) return false;
  if (parts.sub === 'grep' && parts.rest.some((a) => /^-[A-Za-z]*O/.test(a))) return false;
  if ((parts.sub === 'fetch' || parts.sub === 'push') && parts.rest.some((a) => TRANSPORT.test(a))) return false;
  const global = args.slice(0, args.length - parts.rest.length - 1);
  if (global.some((a) => /^--(?:exec-path=|config-env)/.test(a))) return false;
  return optionValues(global, ['-c']).every(harmlessSetting);
}

/**
 * `git reset -- FILE` and `git restore --staged FILE` take a file out of the next commit and leave
 * the file alone. True when every path named is one of the team files: for the local file the
 * index is what says it is tracked.
 */
export function onlyUnstages({ sub, rest, operands }) {
  const index = (sub === 'reset' && !rest.some((a) => /^--(?:hard|merge|keep)$/.test(a)))
    || (sub === 'restore' && rest.some((a) => a === '--staged' || a === '-S') && !rest.some((a) => a === '--worktree' || a === '-W'));
  return index && operands.every((o) => !/foundry/i.test(o) || /(?:^|\/)\.foundry\/(?:config|overrides|approvals)\.json$/.test(o));
}

const awkWrites = (args) => args.some((a) => a.includes(QUOTED_GT) || /system\s*\(|\|\s*(?:getline|")|"\s*\||^-i$|^-[A-Za-z]*f|inplace/.test(a));
/** `s/a/b/g` with no `w` or `e` flag, the one sed script that may quote a layer's name. */
const PLAIN_SUBSTITUTION = /^(?:[\d,$]*)s([^\w\s\\])(?:(?!\1)[\s\S])*\1(?:(?!\1)[\s\S])*\1[gIp\d]*$/;

/** Options of tar that start a program, remove what they read or write a second file. */
const TAR_ACTS = ['--remove-files', '--to-command', '--use-compress-program', '--checkpoint-action', '--rsh-command', '--rmt-command', '--info-script',
  '--new-volume-script', '--listed-incremental', '--index-file', '--volno-file'];
/** tar that writes or lists an archive, with the archive itself for the caller to check. */
function tarReads(args) {
  if (args.some((a) => abbreviates(a, TAR_ACTS, ['--file']) || /^-[A-Za-z]*[IFg]$/.test(a))) return null;
  const mode = args.find((a, i) => (i === 0 && /^[A-Za-z]+$/.test(a)) || /^-[A-Za-z]+$/.test(a)) ?? '';
  const long = args.some((a) => /^--(?:create|list|compare|diff)$/.test(a));
  if (args.some((a) => abbreviates(a, ['--extract', '--get'])) || (!long && (!/[ctd]/.test(mode) || /x/.test(mode)))) return null;
  return { writes: [tarFile(args)].filter((f) => f !== undefined) };
}

/**
 * Does the command only read the files it names? `{ writes: [word] }` when it does, with the
 * files it still writes (an archive) for the caller to check, else null. `mentionsInText(word)`
 * says that a word quotes a layer's name inside a longer text instead of being its path.
 */
export function readsOnly({ name, args, operands }, { git = null, pwsh = false, mentionsInText = () => false } = {}) {
  const ok = { writes: [] };
  const yes = (cond) => (cond ? ok : null);
  if (pwsh && PWSH_READERS.has(name)) return ok;
  if (SHELL_WORDS.has(name) || PLAIN_READERS.has(name)) return ok;
  switch (name) {
    case 'git': return yes(git && gitReads(args, git));
    case 'gh': return yes(!args.slice(0, 3).some((a) => /^(?:download|clone|archive|checkout|sync|extension|alias|codespace|cs|config)$/.test(a)));
    case 'rg': case 'ag': case 'ack': return yes(!args.some((a) => /^--(?:pre|pager|hostname-bin)(?:=|$)/.test(a)));
    case 'bat': return yes(!args.some((a) => /^--pager(?:=|$)/.test(a)));
    case 'less': case 'more': return yes(!args.some((a) => /^-[A-Za-z]*[oO]|^--log|^\+/i.test(a)));
    case 'sort': case 'gsort': return yes(!args.some((a) => /^-[A-Za-z]*o/.test(a) || abbreviates(a, ['--output', '--compress-program'])));
    case 'base64': return yes(!args.some((a) => /^-[A-Za-z]*o/.test(a) || abbreviates(a, ['--output'])));
    case 'uniq': return yes(operands.length <= 1);
    case 'xxd': return yes(operands.length <= 1 && !args.some((a) => /^-[a-z]*r/.test(a)));
    case 'tree': return yes(!args.some((a) => /^-[A-Za-z]*o/.test(a)));
    case 'sed': case 'gsed':
      return yes(!args.some((a) => /^-[A-Za-z]*[iIf]/.test(a) || abbreviates(a, ['--in-place', '--file'])) && args.every((a) => !mentionsInText(a) || PLAIN_SUBSTITUTION.test(a)));
    case 'awk': case 'gawk': case 'mawk': case 'nawk': return yes(!awkWrites(args) && !args.some(mentionsInText));
    case 'find': return yes(findReads(args));
    case 'xargs': return yes(PLAIN_READERS.has(xargsCommand(args)) || xargsCommand(args) === 'echo');
    case 'tar': case 'gtar': case 'bsdtar': return tarReads(args);
    case 'zip': return args.some((a) => /^-[A-Za-z]*[mTO]|^-l[fa]$/.test(a) || abbreviates(a, ['--move', '--unzip-command', '--output-file', '--logfile-path'])) ? null : { writes: operands.slice(0, 1) };
    case 'python': case 'python3': return yes(isJsonTool(args));
    default: return null;
  }
}

/** Every argument asks for a version or a help text: the program does nothing else. */
export const onlyAsksAbout = (args) => args.length > 0 && args.every((a) => /^(?:-v|-V|-h|--version|--help)$/.test(a));

/** `python3 -m json.tool [options] [FILE]`: a second operand is the file it writes. */
export function isJsonTool(args) {
  if (args[0] !== '-m' || args[1] !== 'json.tool') return false;
  const rest = args.slice(2);
  return rest.filter((a, i) => !a.startsWith('-') && rest[i - 1] !== '--indent').length <= 1;
}

/** find without -delete, without a file it writes, and whose -exec runs a plain reader. */
export function findReads(args) {
  return args.every((a, i) => !/^-(?:delete|fprint0?|fprintf|fls)$/.test(a)
    && (!/^-(?:exec|execdir|ok|okdir)$/.test(a) || PLAIN_READERS.has(String(args[i + 1] ?? '').replace(/^(?:\/usr)?\/bin\//, ''))));
}

const XARGS_VALUE = /^-[IdEeLlnPsaJR]$/;
/** The command xargs runs, past its own options. */
export function xargsCommand(args) {
  let i = 0;
  while (i < args.length && args[i].startsWith('-')) i += XARGS_VALUE.test(args[i]) ? 2 : 1;
  return args[i] ?? 'echo';
}

const MOST_NESTED = 2;
/** Commands that print or look and take no argument they evaluate, load or write. */
const PRINTS = new Set(['cat', 'echo', 'grep', 'head', 'jq', 'ls', 'pwd', 'tail', 'wc', 'cd']);
/** Everything the shell could read as more than a word: only `$(`, quotes, pipes and separators are left. */
// A `#` can start a comment whose quotes the shell does not see; other scripts have their own spaces.
const MORE_THAN_WORDS = /[\\`<>{}=!#]|[^\n\t\x20-\x7e]|\$(?!\()|(?<!\$)\(|\(\(/;
const GIT_ROOT = /^--show-(?:toplevel|cdup|prefix)$/;

/**
 * Does the text do nothing but print? For a command whose directory cannot be followed (issue #230:
 * `cd "$(git rev-parse --show-toplevel)" && cat FILE`): where nothing can write, it does not matter
 * where it runs. So this is a proof and not a search. Every command, the ones inside its
 * substitutions included, is one of PRINTS or asks git for the project's root, and the text has no variable, no
 * assignment, no redirection but to /dev/null, no arithmetic, no glob qualifier and no escape.
 */
export function onlyPrints(text, depth = 0) {
  const plain = String(text).replace(/\s2?>\s?\/dev\/null(?=$|[\s;&|)])/g, ' ');
  if (MORE_THAN_WORDS.test(plain)) return false;
  const bodies = quotedSubstitutions(plain);
  if (bodies === null || (bodies.length && depth >= MOST_NESTED) || !bodies.every((b) => onlyPrints(b, depth + 1))) return false;
  return quoteReadings(plain).every((reading) => tokenize(plain, reading).segments.every((ws) => {
    return ws.length === 0 || PRINTS.has(ws[0]) || (ws[0] === 'git' && ws[1] === 'rev-parse' && ws.length === 3 && GIT_ROOT.test(ws[2]));
  }));
}
