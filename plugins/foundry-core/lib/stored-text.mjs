/**
 * Is a Bash command one of a few that only store, print, search or file a text (issue #272)? Such a
 * text may NAME Foundry's configuration, and lib/switchboard-write.mjs then finds a write in its
 * words.
 *
 * The list is closed and so is the shape. The whole command, character by character, must be one of
 * the forms below; there is no parser here that could read it in another way than the shell, and
 * nothing is looked for: what does not match is not excused.
 *
 *   cat > FILE <<'END'                      the text up to the line END
 *   echo 'text'    printf '%s\n' 'text'     into a FILE or not
 *   grep                                    with the options below, into a FILE or not
 *   gh issue create|comment|edit            with --title, --body and --body-file, and the number
 *
 * joined by `&&`, `;` or a new line. A word is plain letters, or one quoted text; nothing the shell
 * expands, no variable, no backslash in double quotes, no line joined to the next. FILE is a text
 * file with its path spelled out, and the released rule judges it.
 *
 * Read after a refusal of writesSwitchboard() only, so it can lift that one and never add one. The
 * other question, whether a command that names these files only reads them (lib/switchboard-reads.mjs),
 * is asked all the same. Bash only: PowerShell reads quotes in another way. Node standard library only.
 */
import fs from 'node:fs';
import path from 'node:path';

import { isAbsolute, toPosix, writesSwitchboard } from './switchboard-write.mjs';

const FILE = String.raw`[A-Za-z0-9_/.][A-Za-z0-9_./@+-]*`;
const END = String.raw`(?= *(?:;|&&|\n|$))`;
const STORE = [
  new RegExp(String.raw`cat >{1,2} ?(?<file>${FILE}) <<'(?<end>[A-Za-z0-9_]+)'\n`, 'y'),
  new RegExp(String.raw`cat <<'(?<end>[A-Za-z0-9_]+)' >{1,2} ?(?<file>${FILE})\n`, 'y'),
];
const PROGRAM = /(?:echo|printf|grep|gh issue (?:create|comment|edit))(?= )/y;
/** A quoted text, with a long option before it or not, or a plain word. The space or the end after it is part of the shape. */
const WORD = / +(?:(?<option>--[a-z-]+=)?(?:'(?<single>[^']*)'|"(?<double>[^"\\$`!]*)")|(?<plain>[A-Za-z0-9_./@%+,:-][A-Za-z0-9_./@%+,:=-]*))(?=[ ;\n]|&&|$)/y;
const INTO = new RegExp(` +>{1,2} ?(?<file>${FILE})${END}`, 'y');
const NEXT = / *(?:;|&&|\n)[ \n]*/y;
const GAP = /[ \n]*/y;
/** Characters a terminal or a shell gives a meaning of its own, and a line joined to the next one. */
const CONTROL = /[\0-\x08\x0b-\x1f\x7f]/;
const JOINED = /\\\n/;

/** The options of grep: the ones that stand alone, then the ones followed by a number or by a pattern. */
const ALONE = /^(?:-[rnilLcowxvEFhHqs]+|-[ABCm]\d+|--(?:include|exclude|exclude-dir)=[^-][\s\S]*)$/;
const BEFORE_NUMBER = /^-[ABCm]$/;

/** A file that holds text. */
const TEXT_FILE = /\.(?:json|jsonl|ndjson|txt|md|mdx|csv|tsv|log|[cm]?[jt]s|[jt]sx|py|html|css)$/i;
/** Hidden directories hold what programs load by themselves; a worktree and the scratch directory do not. */
const HIDDEN = /\/\./;
const WORKING = /\/\.claude\/worktrees\/[\w-]+(?=\/)|\/\.foundry\/scratch(?=\/|$)/g;
const MOST_FILES = 40;

function at(shape, text, index) {
  shape.lastIndex = index;
  return shape.exec(text);
}

/** Are the words of a search only its known options, patterns and places? */
function searches(words) {
  for (let i = 0; i < words.length; i += 1) {
    const { value } = words[i];
    if (!value.startsWith('-') || ALONE.test(value)) continue;
    const next = words[i + 1]?.value;
    if (next === undefined || !(BEFORE_NUMBER.test(value) ? /^\d+$/.test(next) : value === '-e' && !next.startsWith('-'))) return false;
    i += 1;
  }
  return words.length > 0;
}

/** Are the words of a `gh` command its number and the options that carry a text? */
function files(program, words) {
  const creates = program.endsWith('create');
  if (!creates && !(words[0]?.plain && /^\d+$/.test(words[0].value))) return false;
  const given = new Set();
  for (let i = creates ? 0 : 1; i < words.length; i += 2) {
    const [option, value] = [words[i], words[i + 1]];
    if (!option.plain || !/^--(?:title|body|body-file)$/.test(option.value) || !value || value.value.startsWith('-')) return false;
    given.add(option.value);
  }
  const text = given.has('--body') || given.has('--body-file');
  return creates ? text && given.has('--title') : text || (program.endsWith('edit') && given.has('--title'));
}

function known(program, words) {
  if (program === 'echo') return words.length === 1 && words[0].single;
  if (program === 'printf') return words.length === 2 && words.every((w) => w.single) && /^%s(?:\\n)?$/.test(words[0].value);
  return program === 'grep' ? searches(words) : files(program, words);
}

/** The files a command writes, as typed, or null when the command is not one of the forms above. */
export function storedFiles(command) {
  const s = String(command);
  if (CONTROL.test(s)) return null;
  const lines = `${s}\n`;
  const written = [];
  let more = true; // the first command, or the one after `&&`, has to be there
  let i = 0;
  while (more || i < s.length) {
    const store = at(STORE[0], s, i) ?? at(STORE[1], s, i);
    if (store) {
      const { file, end } = store.groups;
      const from = i + store[0].length - 1; // the new line before the text
      const close = lines.indexOf(`\n${end}\n`, from);
      if (close === -1) return null;
      written.push(file);
      i = close + end.length + 2;
      i += at(GAP, lines, i)?.[0].length ?? 0;
      more = false;
      continue;
    }
    const start = i;
    const program = at(PROGRAM, s, i)?.[0];
    if (!program) return null;
    i += program.length;
    const words = [];
    for (let m = at(WORD, s, i); m; m = at(WORD, s, i)) {
      const { option = '', single, double, plain } = m.groups;
      words.push({ value: option + (single ?? double ?? plain), plain: plain !== undefined, single: single !== undefined && !option });
      i += m[0].length;
    }
    if (!known(program, words)) return null;
    const into = program.startsWith('gh') ? null : at(INTO, s, i);
    if (into) { written.push(into.groups.file); i += into[0].length; }
    if (JOINED.test(s.slice(start, i))) return null;
    const next = at(NEXT, s, i)?.[0] ?? at(GAP, s, i)[0];
    i += next.length;
    if (i < s.length && !/[;&\n]/.test(next)) return null;
    more = next.includes('&&');
  }
  return written;
}

/** The path with every link in it followed, as far as it exists. */
function followed(file) {
  let dir = path.posix.dirname(file);
  let rest = path.posix.basename(file);
  for (;;) {
    try { return path.posix.join(toPosix(fs.realpathSync.native(dir)), rest); } catch (err) { if (err?.code !== 'ENOENT') return null; }
    if (path.posix.dirname(dir) === dir) return null;
    rest = `${path.posix.basename(dir)}/${rest}`;
    dir = path.posix.dirname(dir);
  }
}

/** Is the file new, or an ordinary one with a single name? */
function ordinary(file) {
  try {
    const stat = fs.lstatSync(file, { throwIfNoEntry: false });
    return !stat || (stat.isFile() && stat.nlink === 1);
  } catch { return false; }
}

/** True when the command is one of the forms above and writes nothing but text files, none of them Foundry's configuration. */
export function onlyStoresText(command, cwd) {
  const start = toPosix(cwd || '');
  if (!isAbsolute(start)) return false;
  const written = storedFiles(command);
  if (written === null || written.length > MOST_FILES) return false;
  return written.every((typed) => {
    if (!TEXT_FILE.test(typed) || typed.split('/').includes('..')) return false;
    const file = isAbsolute(typed) ? path.posix.normalize(typed) : path.posix.join(start, typed);
    const real = followed(file);
    return real !== null && ordinary(file) && [file, real].every((p) => !p.includes("'") && !HIDDEN.test(p.replace(WORKING, '')) && !writesSwitchboard(`tee '${p}'`, cwd));
  });
}
