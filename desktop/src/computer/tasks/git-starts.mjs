/**
 * Which commands of git can start a program that the settings of a repository name. Whoever runs one of them in the project
 * of a person asks first whether the project names such a program, and does not run it when it does.
 *
 * It is the table of lib/safe-git.mjs of the kernel plugin, which the app cannot import; a test compares the two. What the
 * person's own account names is their choice, and counts for nothing here.
 */
const FILTERS = /^(?:filter\..*\.(?:clean|smudge|process)|lfs\.extension\..*)$/s;
const MERGE_PROGRAMS = /^merge\..*\.driver$/s;
const HOOKS = /^hook\..*\.(?:command|event)$/s;

const NOTHING = ['cat-file', 'check-ignore', 'commit-tree', 'config', 'diff-tree', 'for-each-ref', 'grep', 'hash-object', 'log', 'ls-files', 'ls-tree', 'merge-base', 'mktree', 'remote', 'rev-list', 'rev-parse', 'show', 'symbolic-ref', 'worktree', 'write-tree'];
/** What the framework does not run: our own empty repository, and a new folder for the agents. */
export const ONLY_HERE = Object.freeze(['init', 'worktree add']);
export const STARTS = Object.freeze({
  status: [FILTERS, HOOKS],
  diff: [FILTERS, HOOKS],
  'update-index': [FILTERS, HOOKS],
  'read-tree': [FILTERS, HOOKS],
  'merge-tree': [MERGE_PROGRAMS, HOOKS],
  'update-ref': [HOOKS],
  ...Object.fromEntries(NOTHING.map((command) => [command, []])),
  init: [],
  'worktree add': [HOOKS],
});
/** They run only where the caller opened a way to a remote, which is our own repository with the address of the project. */
const TO_A_REMOTE = ['ls-remote', 'fetch'];

const LIST = ['config', '--show-scope', '-z', '--name-only', '--list'];
const THE_PERSONS = new Set(['system', 'global', 'command']);

/** The place of the command, after the options of git itself. */
function commandAt(args) {
  let i = 0;
  while (i < args.length && args[i].startsWith('-')) i += args[i] === '-C' || args[i] === '-c' ? 2 : 1;
  return i;
}

/** The first setting of the project, not of the person's account, that matches. A byte that is no text is another character here, and matches all the same. */
function namedIn({ code, stdout }, patterns) {
  const fields = stdout.split('\0');
  if (code !== 0 || fields.pop() !== '' || fields.length % 2) return 'settings that cannot be told';
  return fields.find((key, i) => i % 2 === 1 && !THE_PERSONS.has(fields[i - 1]) && patterns.some((one) => one.test(key))) ?? null;
}

/**
 * The setting of the project that names a program which this command could start, or null when there is none. `ask` runs git as the
 * command itself would run. With `isOpen` a remote may be asked. A command that is not in the table is a mistake of the app.
 */
export async function namedFor(args, ask, { isOpen = false } = {}) {
  const at = commandAt(args);
  const command = args[at] === 'worktree' && args[at + 1] !== 'list' ? `worktree ${args[at + 1]}` : args[at];
  if (isOpen && TO_A_REMOTE.includes(command)) return null;
  if (!Object.hasOwn(STARTS, command ?? '')) throw new Error(`${command ?? 'nothing'} is not a git command that the app runs`);
  return STARTS[command].length > 0 ? namedIn(await ask([...args.slice(0, at), ...LIST]), STARTS[command]) : null;
}
