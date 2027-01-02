/**
 * The simple commands of a shell text, each with the folder it runs in, for the questions of lib/shell-questions.mjs.
 *
 * A question about ordinary work must not come from text that only names a command, so this reads one text only, as the
 * shell does: without comments and heredocs, but for one that a shell reads, quotes as quotes. `cd` is followed,
 * and ends with the `( … )` it stands in; where bash and zsh part (`command cd a`), a command is given with the folder of each. A variable is filled in when the command gives it one value. What `sh -c`,
 * `eval` and a quoted `$( … )` hold, and what `xargs` or `timeout` start, are commands too.
 * `cwd` is null where the folder cannot be told. Linear in the text's length; reads nothing from disk, but for the name
 * of the home folder. Node standard library only.
 */
import { step } from './judge-budget.mjs';
import { longOptions } from './shell-options.mjs';
import { driveFolder, driveWord, folderWord } from './drive-folder.mjs';
import { textForWindowsShell } from './inner-texts.mjs';
import { nestedCommands } from './nested-commands.mjs';
import { shellReadings, withoutComments } from './shell-comments.mjs';
import { homeFolder } from './shell-home.mjs';
import { CD, QUOTED_GT, SUBST, changeDirectory, commandName, parse, resolveAgainst, toPosix, tokenize } from './switchboard-write.mjs';
import { filledIn, surelyKnown, valuesOf } from './shell-values.mjs';
import { WRAPPERS, inEachShell } from './starting-programs.mjs';

const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh', 'fish']);
/** Programs that start the command among their arguments. */
export const STARTS = new Set(['xargs', ...[...WRAPPERS].filter(([, w]) => w.here).map(([name]) => name)]);
const STARTED = new Set(['git', 'rm', 'mv']);
/** What runs the text it is given: on its input, as its words or as its file. */
const RUNS_TEXT = '(?:ba|z|da|k|a|mk|tc|c)?sh|fish|xargs|parallel|eval|source';
/** These do it behind a pipe; elsewhere they are ordinary words, such as `at`. */
const RUNS_INPUT = 'su|at|batch|crontab|pwsh|powershell|cmd|sudo[ \\t]+-[A-Za-z]*[si]';
/**
 * May something in the command run what another program of it prints? Asked of the whole command, wherever the two stand: a pipe
 * (`{ …; } | (sh)`), a loop that reads lines, a file that is written first and then run, a substitution, a variable in the place of a command. So a printer beside
 * `sh build.sh` counts too: nothing here follows what goes from one to the other.
 */
const READS_PRINTED = new RegExp([
  `(?:^|[\\s;&|(){}\`'"/])(?:${RUNS_TEXT})(?![\\w./-])`,
  `\\|&?\\s*(?:sudo[ \\t]+)?(?:[^\\s;&|]*/)?(?:${RUNS_INPUT})(?:\\.exe)?(?![\\w./-])`,
  '\\bsh\\b[^;&|\\n]{0,200}(?:\\$\\(|`|<\\()',
  '(?:^|[;&|({\\n])[ \\t]*(?:\\.[ \\t]|\\$[({\\w]|`|<\\(|chmod[ \\t])',
].join('|'));
/** Behind a starting program these only print or search: the words after them are no command, unless a shell reads what they print. */
const QUIET = new Set(['echo', 'printf', 'grep', 'egrep', 'fgrep', 'rg', 'ag', 'cat', 'ls', 'head', 'tail', 'less', 'more']);
/**
 * May the command stand among the words of `seg`? `timeout 5 rm`; `timeout 5 x git …`, where a child runs the second program,
 * whatever it is (`time x git …` too); and `sudo --odd v git …`, where the word taken for the program may be the value of the option.
 * `toShell`: a shell of the command may read what `seg` prints.
 */
const holdsCommand = (seg, toShell) => {
  if (STARTS.has(seg.name) || (seg.started && seg.others.length > 0)) return true;
  // `command -v git` only names it.
  return Boolean(seg.started || (seg.behind && !seg.word.startsWith('-'))) && (toShell || !(QUIET.has(seg.name) || STARTED.has(seg.name) || seg.name === 'claude'));
};
/** `r\m` is `rm` to the shell: read as a path, its program would be `m`. Only for the names that a question is about. */
function spelledName(seg, pwsh) {
  const name = !pwsh && seg.word.includes('\\') ? commandName(seg.word.replace(/\\([A-Za-z])/g, '$1')) : null;
  return name !== null && (STARTED.has(name) || name === 'claude') ? name : seg.name;
}
const MAX_DEPTH = 3;
const HOME = /^(?:~|\$HOME\b|\$\{HOME\}|\$env:USERPROFILE\b)(?=[\\/]|$)/i;
/** Commands whose words name folders. */
const TAKES = new Set([...CD, 'git', 'rm', 'mv', 'rmdir', 'rd', 'del', 'erase']);
const HERE = /^(?:\$PWD\b|\$\{PWD\})(?=[\\/]|$)/;

const OPENS = /(?<!<)<<(-?)[ \t]*(?:'([^'\n]+)'|"([^"\n]+)"|\\?([\w.-]+))/g;
/** In a piece of a line without `;`, `&` and `|`. The folders before a name reach back to the last sign and no further, so nothing is read twice. */
const A_SHELL = /(?:^|[(\s])(?:[^\s(]*\/)?(?:ba|z|da|k)?sh\b/;
/** Each `|` with a shell behind it. */
const PIPED_TO_SHELL = /\|(?=\s*(?:sudo\s+)?(?:[^\s|]*\/)?(?:ba|z|da|k)?sh\b)/g;
/** Asked of the heredocs of one line, from the first to the last: does a shell read the one that opens at `index`? */
function readByShell(line) {
  const lastPipe = [...line.matchAll(PIPED_TO_SHELL)].at(-1)?.index ?? -1;
  let [from, before] = [0, false]; // what was looked at, and whether a shell stands in the command that goes on there
  return (index) => {
    const piece = line.slice(from, index);
    const ended = Math.max(piece.lastIndexOf(';'), piece.lastIndexOf('&'), piece.lastIndexOf('|'));
    before = (before && ended === -1) || A_SHELL.test(piece.slice(ended + 1));
    from = index;
    return before || lastPipe >= index;
  };
}
/**
 * The text without its heredocs, but for one that a shell reads on the same line. Notes and programs are written with
 * them, and what they hold is no command of this call. One whose end is not found is left as it is.
 */
export function withoutHeredocs(text) {
  if (!text.includes('<<')) return text;
  const lines = text.split('\n');
  const at = new Map(); // where each line stands, for the end of a heredoc
  lines.forEach((l, i) => { for (const key of new Set([l, l.replace(/^\t+/, '')])) { if (!at.has(key)) at.set(key, []); at.get(key).push(i); } });
  const kept = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    step(line.length);
    kept.push(line);
    if (!line.includes('<<')) continue;
    const toShell = readByShell(line);
    for (const m of line.matchAll(OPENS)) {
      if (toShell(m.index)) break;
      const ends = at.get(m[2] ?? m[3] ?? m[4]);
      while (ends?.length && ends[0] <= i) ends.shift();
      if (ends?.length) i = ends[0];
    }
  }
  return kept.join('\n');
}

/** The word as the program receives it, or null when the text does not say. */
function received(word, values, state, takes) {
  const home = (all) => homeFolder(state.pwsh || /^\$env:/i.test(all) ? 'powershell' : 'bash') ?? all;
  const text = word.replaceAll(QUOTED_GT, '>').replace(HOME, home).replace(HERE, (all) => state.cwd ?? all);
  const plain = (t) => { const typed = state.pwsh ? toPosix(t) : t.replace(/\\([\s\S])/g, '$1'); return takes ? folderWord(t, state, typed) : typed; };
  if (!/[$`]/.test(text) && !text.includes(SUBST)) return plain(text);
  if (text.includes(SUBST) || !surelyKnown(text, values)) return null;
  const all = filledIn(text, values);
  return all.length === 1 ? plain(all[0].replace(HOME, home)) : null;
}

/** The texts that this command runs as commands of their own. */
function innerTexts(name, words) {
  if (name === 'eval') return [words.filter((a) => a !== null).join(' ')];
  const args = longOptions(name, words);
  const at = SHELLS.has(name) ? args.findIndex((a) => /^-[A-Za-z]*c$/.test(a ?? '')) : -1;
  return at !== -1 && args[at + 1] ? [args[at + 1]] : [];
}

/**
 * `text` for a shell, as the one that reads it gets it; and, where the command has `"… $HOME …"` and the two kinds of shell have
 * two home folders, with the folder of the shell that hands it over, which fills the variable in between these quotes.
 */
function handedOver(text, pwsh, state) {
  const [own, other] = [state.pwsh, pwsh].map((is) => homeFolder(is ? 'powershell' : 'bash'));
  if (!state.handsHome || own === other || own === null) return [text];
  return [text, text.replace(/\$\{HOME\}|\$HOME\b/g, () => (/\s/.test(own) ? `'${own}'` : own))];
}

function commandsIn(text, start, depth) {
  const out = [];
  const { segments, meta } = tokenize(text, { dqEscapes: !start.pwsh });
  const values = valuesOf(segments, meta);
  const state = { ...start, cdMentionedEmberdoor: false };
  const outer = [];
  segments.forEach((words, i) => {
    step(words.length);
    for (const p of meta[i].pre) { if (p === '(') outer.push(state.cwd); else if (outer.length) state.cwd = outer.pop(); }
    const read = parse(words);
    const seg = { ...read, name: spelledName(read, state.pwsh) };
    const holds = holdsCommand(seg, state.toShell && !STARTED.has(seg.name));
    const takes = TAKES.has(seg.name) || (holds && seg.args.some((a) => TAKES.has(commandName(a))));
    const args = seg.args.map((a) => received(a, values, state, takes));
    if (CD.has(seg.name)) {
      if (state.stays(seg)) return;
      const to = args.find((a) => a === null || a === '-' || !/^-./.test(a));
      if (to) { changeDirectory(driveWord(to), state); return; }
      // With no folder it goes home. HOME names it as its shell does: `/c/Users/p` is `C:/Users/p`.
      const home = to === undefined ? homeFolder(state.pwsh ? 'powershell' : 'bash') : null;
      const named = home === null ? null : resolveAgainst(null, home, state);
      // `//server/share/p` loses a slash there, and then names no folder of Windows; `//C/p` is a drive.
      state.cwd = home?.startsWith('//') && !/^[A-Za-z]:/.test(named) ? home : named;
      return;
    }
    if (!seg.name) return;
    const from = holds ? args.findIndex((a) => STARTED.has(commandName(a ?? ''))) : -1;
    out.push(from === -1 ? { name: seg.name, args, cwd: state.cwd, pwsh: state.pwsh, ...(holds ? { holds } : {}) } : { name: commandName(args[from]), args: args.slice(from + 1), cwd: state.cwd, pwsh: state.pwsh });
    // Read with its backslashes too: a text between '…' keeps them, and `it\\'s` without one opens a quote that never ends.
    const typed = args.map((a, k) => (a === null ? null : seg.args[k].replaceAll(QUOTED_GT, '>')));
    if (depth < MAX_DEPTH) for (const inner of new Set([...innerTexts(seg.name, args), ...innerTexts(seg.name, typed)].flatMap((t) => handedOver(t, false, state)))) out.push(...commandsIn(inner, { ...state, pwsh: false }, depth + 1));
    const text = depth < MAX_DEPTH ? textForWindowsShell(seg.name, seg.args) : null;
    if (text !== null) for (const inner of handedOver(text.replaceAll(QUOTED_GT, '>'), true, state)) out.push(...commandsIn(inner, { ...state, pwsh: true }, depth + 1));
  });
  return out;
}

/**
 * @returns {{ name: string, args: (string|null)[], cwd: string|null, pwsh: boolean }[]} `args`: null for one that is
 * not known. `folders`: one of folderReadings(). `holds`: its words may be a command that it starts. `pwsh`: does PowerShell or `cmd` run it, where a backslash parts folders and `/c/x` names no drive?
 */
export function placedCommands(command, cwd, { pwsh = false, folders = null } = {}) {
  const start = { cwd: cwd ? driveFolder(toPosix(cwd), { pwsh }) : null, pwsh, folders, toShell: READS_PRINTED.test(command), stays: () => false, handsHome: /"[^"]*\$\{?HOME\b/.test(command) };
  if (pwsh) return commandsIn(shellReadings(command, { pwsh }).at(-1), start, 0);
  const text = withoutComments(withoutHeredocs(command)).text.replaceAll('\\\n', '');
  const quoted = nestedCommands(text).filter((n) => n.quoted).flatMap((n) => commandsIn(n.text, { ...start, cwd: null }, 1));
  return [...inEachShell((stays) => commandsIn(text, { ...start, stays }, 0)).flat(), ...quoted];
}
