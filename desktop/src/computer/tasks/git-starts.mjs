/**
 * Which commands of git can start a program that the settings of a repository name. Whoever runs one of them in the project
 * of a person asks first whether the project names such a program, and does not run it when it does.
 *
 * It is the tables of lib/safe-git.mjs of the kernel plugin, which the app cannot import; a test compares the two. What the
 * person's own account names is their choice, and counts for nothing here.
 */
const FILTERS = /^(?:filter\..*\.(?:clean|smudge|process)|lfs\.extension\..*)$/s;
const MERGE_PROGRAMS = /^merge\..*\.driver$/s;
const HOOKS = /^hook\..*\.(?:command|event)$/s;

const NOTHING = ['cat-file', 'check-ignore', 'commit-tree', 'config', 'diff-tree', 'for-each-ref', 'grep', 'hash-object', 'log', 'ls-files', 'ls-tree', 'merge-base', 'mktree', 'remote', 'rev-list', 'rev-parse', 'show', 'symbolic-ref', 'worktree'];
/** What the framework does not run: our own empty repository, and a new folder for the agents. */
export const ONLY_HERE = Object.freeze(['init', 'worktree add']);
export const STARTS = Object.freeze({
  status: [FILTERS, HOOKS],
  diff: [FILTERS, HOOKS],
  'update-index': [FILTERS, HOOKS],
  'read-tree': [FILTERS, HOOKS],
  'merge-tree': [MERGE_PROGRAMS, HOOKS],
  'update-ref': [HOOKS],
  'write-tree': [HOOKS],
  ...Object.fromEntries(NOTHING.map((command) => [command, []])),
  init: [],
  'worktree add': [HOOKS],
});

/** Two options that keep git from every program that shows a difference. */
const NO_PROGRAM = String.raw`(?=.*\0--no-ext-diff(?:\0|$))(?=.*\0--no-textconv(?:\0|$))`;
const ASKED_FOR = String.raw`\0--(?:ext|textc|show-si)|%\(?G`;
/**
 * Forms of these commands that start something which the table does not name: a converter, a signature checker, an editor, a
 * filter, or the hook of a name that is written. Nothing here needs one of them. This is a second line: it stops the forms that it
 * names, and not every spelling that git takes for them. The first line is what the app asks for, the settings of
 * git-reader.mjs and `STARTS`, so a new call is looked at by a person and tried against a repository that names programs. Each is
 * compared with the words up to `--`, every one of them after a zero byte.
 */
export const OTHER_FORMS = Object.freeze({
  'cat-file': /\0--(?:t|filters)/,
  'commit-tree': /\0(?:-S|--g)/,
  config: /\0(?:-e(?:\0|$)|--e|edit(?:\0|$))/,
  diff: new RegExp(String.raw`^(?!${NO_PROGRAM})|${ASKED_FOR}`, 's'),
  'diff-tree': new RegExp(ASKED_FOR),
  'for-each-ref': /%\(\*?signature/,
  grep: /\0(?:-\w*O|--(?:op|textc))/,
  'hash-object': /^(?!.*\0--no-f(?:\0|$|i))/s,
  log: new RegExp(String.raw`${ASKED_FOR}|^(?!${NO_PROGRAM}).*\0(?:-\w*[pucwbUGSL]|--(?:pat|bin|cc|u|rem|ig|dd))`, 's'),
  'ls-files': /\0(?:-\w*m|--m)/,
  remote: /^(?!(?:\0(?:-v|get-url(?:\0.*)?))?$)/s,
  'rev-list': /%\(?G/,
  show: new RegExp(String.raw`${ASKED_FOR}|^(?!${NO_PROGRAM}|.*\0(?:-s|--no-patch)(?:\0|$)|(?:\0-[^\0]*)*\0[^-\0][^\0]*:[^\0]*$)`, 's'),
  'symbolic-ref': /\0(?:-d|-m|--d)|\0[^-\0][^\0]*\0(?:.*\0)?[^-\0]/s,
  worktree: /^(?!\0list(?:\0|$))/,
});
/** Whether these words after a command ask for one of them. */
function isOtherForm(command, words) {
  const end = words.indexOf('--');
  return Object.hasOwn(OTHER_FORMS, command) && OTHER_FORMS[command].test((end < 0 ? words : words.slice(0, end)).map((word) => `\0${word}`).join(''));
}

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
  if (isOtherForm(command, args.slice(at + 1))) throw new Error(`${command} with these options is not a git command that the app runs`);
  return STARTS[command].length > 0 ? namedIn(await ask([...args.slice(0, at), ...LIST]), STARTS[command]) : null;
}
