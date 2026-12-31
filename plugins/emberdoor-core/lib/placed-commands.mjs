/**
 * The simple commands of a shell text, each with the folder it runs in, for the questions of lib/shell-questions.mjs.
 *
 * A question about ordinary work must not come from text that only names a command, so this reads one text only, as the
 * shell does: without comments and heredocs, but for one that a shell reads, quotes as quotes. `cd` is followed,
 * and ends with the `( … )` it stands in. A variable is filled in when the command gives it one value. What `sh -c`,
 * `eval` and a quoted `$( … )` hold, and what `xargs` or `timeout` start, are commands too.
 * `cwd` is null where the folder cannot be told. Linear in the text's length; reads nothing from disk, but for the name
 * of the home folder. Node standard library only.
 */
import { step } from './judge-budget.mjs';
import os from 'node:os';
import { driveFolder, driveWord } from './drive-folder.mjs';
import { nestedCommands } from './nested-commands.mjs';
import { shellReadings, withoutComments } from './shell-comments.mjs';
import { CD, QUOTED_GT, SUBST, changeDirectory, commandName, parse, toPosix, tokenize } from './switchboard-write.mjs';
import { filledIn, surelyKnown, valuesOf } from './shell-values.mjs';

const SHELLS = new Set(['sh', 'bash', 'zsh', 'dash', 'ksh', 'fish']);
/** Programs that start the command among their arguments. */
const STARTS = new Set(['xargs', 'timeout', 'gtimeout', 'nice', 'stdbuf', 'caffeinate', 'setsid']);
const STARTED = new Set(['git', 'rm', 'mv']);
const MAX_DEPTH = 3;
const HOME = /^(?:~|\$HOME\b|\$\{HOME\}|\$env:USERPROFILE\b)(?=[\\/]|$)/i;
/** `rm -r C:\\x` without quotes names nothing in Git Bash. It is read as what the person meant. */
const DRIVE_PATH = /^[A-Za-z]:\\/;
const TAKES = new Set(['rm', 'mv', 'rmdir', 'rd', 'del', 'erase']);
const HERE = /^(?:\$PWD\b|\$\{PWD\})(?=[\\/]|$)/;

const OPENS = /(?<!<)<<(-?)[ \t]*(?:'([^'\n]+)'|"([^"\n]+)"|\\?([\w.-]+))/g;
const TO_SHELL = /(?:^|[;&|(]|\s)(?:\S*\/)?(?:ba|z|da|k)?sh\b[^;&|]*$/;
const PIPED_TO_SHELL = /\|\s*(?:sudo\s+)?(?:\S*\/)?(?:ba|z|da|k)?sh\b/;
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
    for (const m of line.matchAll(OPENS)) {
      if (TO_SHELL.test(line.slice(0, m.index)) || PIPED_TO_SHELL.test(line.slice(m.index))) break;
      const ends = at.get(m[2] ?? m[3] ?? m[4]);
      while (ends?.length && ends[0] <= i) ends.shift();
      if (ends?.length) i = ends[0];
    }
  }
  return kept.join('\n');
}

/** The word as the program receives it, or null when the text does not say. */
function received(word, values, state, takes) {
  const text = word.replaceAll(QUOTED_GT, '>').replace(HOME, () => toPosix(os.homedir())).replace(HERE, (all) => state.cwd ?? all);
  const plain = (t) => (state.pwsh || (takes && process.platform === 'win32' && DRIVE_PATH.test(t)) ? toPosix(t) : t.replace(/\\([\s\S])/g, '$1'));
  if (!/[$`]/.test(text) && !text.includes(SUBST)) return plain(text);
  if (text.includes(SUBST) || !surelyKnown(text, values)) return null;
  const all = filledIn(text, values);
  return all.length === 1 ? plain(all[0].replace(HOME, () => toPosix(os.homedir()))) : null;
}

/** The texts that this command runs as commands of their own. */
function innerTexts(name, args) {
  if (name === 'eval') return [args.filter((a) => a !== null).join(' ')];
  const at = SHELLS.has(name) ? args.findIndex((a) => /^-[A-Za-z]*c$/.test(a ?? '')) : -1;
  return at !== -1 && args[at + 1] ? [args[at + 1]] : [];
}

/** The text that `cmd /c` runs: its one word, or its words with quotes around those that hold a space. */
const cmdText = (words) => (words.length === 1 ? words[0] : words.map((w) => (/\s/.test(w) ? `"${w}"` : w)).join(' ')).replaceAll(QUOTED_GT, '>');

function commandsIn(text, start, depth) {
  const out = [];
  const { segments, meta } = tokenize(text, { dqEscapes: !start.pwsh });
  const values = valuesOf(segments, meta);
  const state = { ...start, cdMentionedEmberdoor: false };
  const outer = [];
  segments.forEach((words, i) => {
    step(words.length);
    for (const p of meta[i].pre) { if (p === '(') outer.push(state.cwd); else if (outer.length) state.cwd = outer.pop(); }
    const seg = parse(words);
    const args = seg.args.map((a) => received(a, values, state, TAKES.has(seg.name)));
    if (CD.has(seg.name)) {
      const to = args.find((a) => a === null || a === '-' || !/^-./.test(a));
      if (to) changeDirectory(driveWord(to), state); else state.cwd = to === undefined ? toPosix(os.homedir()) : null;
      return;
    }
    if (!seg.name) return;
    const from = STARTS.has(seg.name) ? args.findIndex((a) => STARTED.has(commandName(a ?? ''))) : -1;
    out.push(from === -1 ? { name: seg.name, args, cwd: state.cwd, pwsh: state.pwsh } : { name: commandName(args[from]), args: args.slice(from + 1), cwd: state.cwd, pwsh: state.pwsh });
    if (depth < MAX_DEPTH) for (const inner of innerTexts(seg.name, args)) out.push(...commandsIn(inner, { ...state, pwsh: false }, depth + 1));
    // `cmd /c rd /s C:\\x`, `cmd //c "rd /s C:\\x"`: in that shell too a backslash parts the folders.
    const run = seg.name === 'cmd' && depth < MAX_DEPTH ? seg.args.findIndex((a) => /^\/{1,2}[ck]$/i.test(a)) : -1;
    if (run !== -1) out.push(...commandsIn(cmdText(seg.args.slice(run + 1)), { ...state, pwsh: true }, depth + 1));
  });
  return out;
}

/**
 * @returns {{ name: string, args: (string|null)[], cwd: string|null, pwsh: boolean }[]} `args`: null for one that is
 * not known. `pwsh`: does PowerShell or `cmd` run it, where a backslash parts folders and `/c/x` names no drive?
 */
export function placedCommands(command, cwd, { pwsh = false } = {}) {
  const start = { cwd: cwd ? driveFolder(toPosix(cwd), { pwsh }) : null, pwsh };
  if (pwsh) return commandsIn(shellReadings(command, { pwsh }).at(-1), start, 0);
  const text = withoutComments(withoutHeredocs(command)).text.replaceAll('\\\n', '');
  const quoted = nestedCommands(text).filter((n) => n.quoted).flatMap((n) => commandsIn(n.text, { ...start, cwd: null }, 1));
  return [...commandsIn(text, start, 0), ...quoted];
}
