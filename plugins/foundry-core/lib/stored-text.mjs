/**
 * Is a Bash command one that only stores, looks for or files text (issue #272)? A page, a test or an
 * issue may NAME Foundry's configuration without writing it, and lib/switchboard-write.mjs then
 * finds a write in the words of the text.
 *
 * The answer is a proof, or no. writtenPaths() accounts for the whole command: the grammar of
 * lib/heredoc-data.mjs reads all of it, every command is on the list below with options known to
 * write nothing and start nothing, and every path written is spelled out. What the text says then
 * does not matter: no command here runs it. onlyStoresText() asks the released rule about those
 * paths. Anything else is null, and the command is judged as if this file did not exist. A heredoc
 * fed to python3, node or a shell is code, and so is a file the same call runs.
 *
 * Read after a refusal only, so it can lift one and never add one. Bash only: PowerShell reads
 * quotes and backslashes in another way. Node standard library only.
 */
import fs from 'node:fs';

import { nameOf, scan } from './heredoc-data.mjs';
import { isAbsolute, resolveAgainst, toPosix, writesSwitchboard } from './switchboard-write.mjs';

/* ------------------------------------------------------------------ the list */

const GREP = /^(?:-[acEFGHhiIlLnoPqrRsvwx]+|-[ABCm]\d*|-e|--(?:include|exclude|exclude-dir)=[\w.*/-]+)$/;
/** Commands that read files or their input, with the options that keep it so. */
const READERS = new Map(Object.entries({
  cat: /^-[A-Za-z]+$/, ls: /^-[A-Za-z0-9]+$/, wc: /^-[clmw]+$/, head: /^-(?:[nc]?\d*|q)$/, tail: /^-(?:[ncr]?\d*|q)$/,
  cut: /^-[bcdfs][\s\S]{0,40}$/, tr: /^-[cCds]+$/, grep: GREP, uniq: /^-[cdui]+$/, sort: /^-(?:[bdfghnrsuV]+|k[\d.,]+[bdfghnr]*|t.)$/,
}));
/** Commands whose words, whatever they are, do nothing but print. */
const PRINTERS = new Set(['echo', 'true', 'false', ':', 'pwd']);
const GIT = new Map(Object.entries({
  status: /^(?:-sb?|--short|--porcelain|--branch)$/, log: /^(?:--oneline|--stat|-n|-n?\d+|--format=[\s\S]*)$/,
  'rev-parse': /^(?:--short|--abbrev-ref)$/, grep: GREP,
}));
const GH = new Map(Object.entries({ issue: /^(?:create|comment|edit|view|list|close)$/, pr: /^(?:comment|edit|view|list|close)$/ }));
const GH_OPTION = /^(?:-[tbFRlmaLsqc]|--(?:title|body|body-file|repo|label|add-label|remove-label|milestone|assignee|state|limit|json|jq|comment|reason)(?:=[\s\S]*)?)$/;

/* ------------------------------------------------------------------ words and paths */

/** One letter: no shell gives such a name a meaning of its own. */
const ASSIGNS = /^([A-Za-z])=([\s\S]*)$/;
const LITERAL = /^[A-Za-z0-9_./@+-]+$/;
/** A file that holds text. No program loads one of these because of its name and place alone, given `HIDDEN`. */
const TEXT_FILE = /\.(?:json|jsonl|ndjson|txt|md|mdx|csv|tsv|log|[cm]?[jt]s|[jt]sx|py|html|css)$/i;
/** Hidden directories and files hold what programs load by themselves; a worktree and the scratch directory do not. */
const HIDDEN = /\/\./;
const WORKING = /\/\.claude\/worktrees\/[\w-]+(?=\/)|\/\.foundry\/scratch(?=\/|$)/g;
const MOST_DIRECTORIES = 8;
const MOST_PATHS = 40;

/** The word as the shell passes it on, or null when part of it is not known: a variable counts at its start only. */
function valueOf(word, variables, command, start = 0) {
  let text = '';
  let from = 0;
  for (const { at, raw } of word.refs) {
    const set = variables.get(raw.replace(/[${}]/g, ''));
    const next = word.text[at + raw.length];
    if (at !== start || !set || !(set.always || set.list === command.list) || (next !== undefined && next !== '/')) return null;
    text += word.text.slice(from, at) + set.value;
    from = at + raw.length;
  }
  return text + word.text.slice(from);
}

const ALWAYS_BEFORE = new Set(['', ';', '\n']);
const SAME_SHELL_AFTER = new Set(['', ';', '\n', '&&', '||']);

/** `S=/some/where`, alone, in the shell itself. Returns the variables with these added, or null. */
function assign(command, variables) {
  if (command.depth || command.toFile || command.heredocs.length || !SAME_SHELL_AFTER.has(command.after)) return null;
  const always = ALWAYS_BEFORE.has(command.before);
  if (!always && command.before !== '&&') return null;
  const all = new Map(variables);
  for (const word of command.words) {
    const m = ASSIGNS.exec(word.text);
    if (!m || word.glob || word.quotedAt < 2 || all.has(m[1])) return null;
    const value = valueOf(word, all, command, 2);
    if (value === null || !LITERAL.test(value.slice(2))) return null;
    all.set(m[1], { value: value.slice(2), always, list: command.list });
  }
  return all;
}

/** The operands of a command whose options all match `option`, or null. */
function operandsOf(words, option, value) {
  const operands = [];
  let ended = false;
  for (const word of words) {
    const text = value(word);
    // A name the shell completes from the file system starts as it is typed, unless a pattern comes first.
    if (text === null || (word.glob && !/^(?:[\w./]|--(?:in|ex)clude)/.test(text))) return null;
    if (ended || !/^-./.test(text)) operands.push(word);
    else if (text === '--') ended = true;
    else if (!option.test(text)) return null;
  }
  return operands;
}

const NO_OPTION = /^$/;

/** The words of the paths a command writes beside its redirections, or null when it is not on the list. */
function namedWrites(name, words, value) {
  if (PRINTERS.has(name)) return [];
  if (name === 'printf') return words.length && !/^-/.test(value(words[0]) ?? '-') && !words[0].glob ? [] : null;
  if (name === 'tee') return operandsOf(words, /^-a$/, value);
  if (name === 'mkdir') return operandsOf(words, /^-pv?$/, value);
  if (READERS.has(name)) {
    const operands = operandsOf(words, READERS.get(name), value);
    return operands && !(name === 'uniq' && operands.length) ? [] : null;
  }
  const [first, second] = words;
  if (name === 'git') {
    if (first?.text === '-C' && second && !second.glob && LITERAL.test(value(second) ?? '')) return namedWrites(name, words.slice(2), value);
    return first?.plain && GIT.has(first.text) && operandsOf(words.slice(1), GIT.get(first.text), value) ? [] : null;
  }
  if (name === 'gh') return first?.plain && second?.plain && GH.get(first.text)?.test(second.text) && operandsOf(words.slice(2), GH_OPTION, value) ? [] : null;
  return null;
}

/**
 * Every path the command writes, absolute, or null when the command is not fully accounted for.
 * After a `cd` a relative path is listed below each directory the call has been in.
 */
export function writtenPaths(command, cwd) {
  const start = toPosix(cwd || '');
  if (!isAbsolute(start)) return null;
  const { ok, commands, heredocs, substitutions } = scan(command);
  if (!ok || substitutions || !heredocs.every((h) => h.quoted || !/[$`\\]/.test(h.body))) return null;
  let variables = new Map();
  let directories = [start];
  const paths = [];
  const literal = (word, value) => {
    const text = value(word);
    return text !== null && LITERAL.test(text) && !text.startsWith('-') && !text.split('/').includes('..') ? text : null;
  };
  const below = (text) => (isAbsolute(text) ? [resolveAgainst('', text)] : directories.map((d) => resolveAgainst(d, text)));
  for (const c of commands) {
    const name = nameOf(c);
    const value = (word) => valueOf(word, variables, c);
    if (name === null) {
      variables = assign(c, variables);
      if (!variables) return null;
      continue;
    }
    const words = c.words.slice(1);
    if (name === 'cd') {
      const to = words.length === 1 ? literal(words[0], value) : null;
      if (to === null || c.toFile) return null;
      directories = [...new Set([...directories, ...below(to)])];
      if (directories.length > MOST_DIRECTORIES) return null;
      continue;
    }
    const named = name === '' && c.targets.length ? [] : namedWrites(name, words, value);
    if (named === null) return null;
    for (const word of [...named, ...c.targets]) {
      const text = literal(word, value);
      if (text === null || (name !== 'mkdir' && !TEXT_FILE.test(text)) || (name === 'mkdir' && c.toFile)) return null;
      paths.push(...below(text));
      if (paths.length > MOST_PATHS) return null;
    }
  }
  return paths;
}

/** A path that does not exist yet, or an ordinary file or directory. */
function ordinary(file) {
  let stat;
  try { stat = fs.statSync(file, { throwIfNoEntry: false }); } catch { return false; }
  return !stat || stat.isDirectory() || (stat.isFile() && stat.nlink === 1);
}

/** True when the command is proven to write nothing but text files, none of them Foundry's configuration. */
export function onlyStoresText(command, cwd) {
  const paths = writtenPaths(command, cwd);
  if (paths === null) return false;
  return paths.every((p) => !p.includes("'") && !HIDDEN.test(p.replace(WORKING, '')) && ordinary(p))
    && !(paths.length && writesSwitchboard(`tee ${paths.map((p) => `'${p}'`).join(' ')}`, cwd));
}
