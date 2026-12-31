/**
 * A command line as programs and words, for the two rules of the industry line (lib/actuation.mjs,
 * lib/protected-data.mjs). Node standard library only.
 *
 *   commandsOf(text)   [{ words: [{ text, quoted }], writes: [file], reads: [file] }], one for each simple command
 *                      in the line, those inside `bash -c`, `ssh`, `eval`, `$( )` and backticks included.
 *
 * It reads quotes, escapes, comments and redirections, and runs nothing. A variable that gets its value in the same
 * line (`D=data; cat $D/a`, `for f in a b; do cat $f; done`) is replaced by it; any other stays as it is written.
 * A command whose variables take more than MAX_COPIES combinations of values is read with each value once, not with
 * each combination. Every loop is linear in the text it reads and counted (lib/judge-budget.mjs).
 */
import { step } from './judge-budget.mjs';
import { decodeAnsiC } from './switchboard-write.mjs';

const MAX_DEPTH = 4;
/** Programs whose quoted argument is a command line of its own. `sudo` and `docker exec` are not: they start one program. */
const RUNS_TEXT = new Set(['bash', 'sh', 'zsh', 'dash', 'ksh', 'ash', 'fish', 'eval', 'ssh', 'su', 'watch', 'tmux', 'screen', 'script', 'env', 'parallel', 'pwsh', 'powershell', 'cmd', 'distrobox', 'toolbox', 'lxc', 'nix-shell', 'make', 'trap', 'expect', 'npx', 'npm', 'pnpm', 'yarn', 'bunx', 'concurrently', 'flock', 'runuser', 'adb', 'vagrant', 'start']);
export const baseName = (word) => word.split(/[\\/]/).pop().replace(/\.(?:exe|cmd|bat|ps1)$/i, '').toLowerCase();

/** One level: the simple commands of `text`, and the texts of the substitutions found in it. */
function split(text) {
  const commands = [];
  const inner = [];
  let words = [];
  let writes = [];
  let reads = [];
  let word = null;
  let quoted = false;
  let redirect = null;
  const endWord = () => {
    if (word === null) return;
    if (redirect === '>') writes.push(word); else if (redirect === '<') reads.push(word); else words.push({ text: word, quoted });
    word = null; quoted = false; redirect = null;
  };
  const endCommand = () => { endWord(); if (words.length || writes.length || reads.length) commands.push({ words, writes, reads }); words = []; writes = []; reads = []; redirect = null; };
  const add = (s) => { word = (word ?? '') + s; };
  /** From an opening `(` at i: the text inside and the index after it. */
  const group = (i) => {
    let depth = 0;
    for (let j = i; j < text.length; j += 1) {
      if (text[j] === '\\') { j += 1; continue; }
      if (text[j] === '(') depth += 1;
      else if (text[j] === ')' && (depth -= 1) === 0) return { body: text.slice(i + 1, j), next: j + 1 };
    }
    return { body: text.slice(i + 1), next: text.length };
  };
  let i = 0;
  while (i < text.length) {
    // `$'west'` and `$"west"` are quotes too, the first with escapes: `$'\x77est'`.
    if (text[i] === '$' && text[i + 1] === '"') i += 1;
    const c = text[i];
    if (c === '$' && text[i + 1] === "'") {
      let end = i + 2;
      while (end < text.length && text[end] !== "'") end += text[end] === '\\' ? 2 : 1;
      add(decodeAnsiC(text.slice(i + 2, end))); quoted = true; i = end + 1;
    } else if (c === "'") {
      const end = text.indexOf("'", i + 1);
      const stop = end === -1 ? text.length : end;
      add(text.slice(i + 1, stop)); quoted = true; i = stop + 1;
    } else if (c === '"') {
      quoted = true; add('');
      i += 1;
      while (i < text.length && text[i] !== '"') {
        if (text[i] === '\\' && i + 1 < text.length) { add(text[i + 1]); i += 2; } else if (text[i] === '$' && text[i + 1] === '(') { const g = group(i + 1); inner.push(g.body); add(' '); i = g.next; } else if (text[i] === '`') { const e = text.indexOf('`', i + 1); const stop = e === -1 ? text.length : e; inner.push(text.slice(i + 1, stop)); add(' '); i = stop + 1; } else { add(text[i]); i += 1; }
      }
      i += 1;
    } else if (c === '\\') { if (text[i + 1] === '\n') i += 2; else { add(text[i + 1] ?? ''); i += 2; } } else if ((c === '$' || c === '<' || c === '>') && text[i + 1] === '(') { const g = group(i + 1); inner.push(g.body); add(' '); i = g.next; } else if (c === '`') { const e = text.indexOf('`', i + 1); const stop = e === -1 ? text.length : e; inner.push(text.slice(i + 1, stop)); i = stop + 1; } else if (c === '#' && word === null) { const e = text.indexOf('\n', i); i = e === -1 ? text.length : e; } else if (c === '>' || c === '<') {
      if (/^\d*$/.test(word ?? '')) { word = null; quoted = false; }
      endWord();
      let j = i;
      while (text[j] === c || text[j] === '|') j += 1;
      redirect = c;
      if (text[j] === '&') { redirect = null; j += 1; while (/[\d-]/.test(text[j] ?? '')) j += 1; }
      if (c === '<' && j - i > 1) redirect = null; // a heredoc or a here-string: no file
      i = j;
    } else if (/[;\n|&(){}]/.test(c) && !((c === '{' || c === '}') && word !== null) && !(c === '{' && /\S/.test(text[i + 1] ?? ' '))) { endCommand(); i += 1; } else if (/\s/.test(c)) { endWord(); i += 1; } else { add(c); i += 1; }
  }
  endCommand();
  return { commands, inner };
}

/** Words that stand in front of the program: assignments, keywords of the shell, and programs that start the rest. */
const BEFORE = new Set(['sudo', 'doas', 'env', 'nohup', 'time', 'command', 'exec', 'nice', 'ionice', 'setsid', 'stdbuf', 'timeout', 'gtimeout', 'then', 'else', 'elif', 'do', 'if', 'while', 'until', '!']);
/** The index of the program in the words of one command. */
export function programAt(words) {
  let i = 0;
  let wrapped = false;
  while (i < words.length && (/^\w+=/.test(words[i].text) || BEFORE.has(baseName(words[i].text)) || (wrapped && /^-|^\d+(?:\.\d+)?[smhd]?$/.test(words[i].text)))) { wrapped ||= !/^\w+=/.test(words[i].text); i += 1; }
  return i;
}

const MAX_COPIES = 400;
/** { NAME: Set of values } of the assignments and the `for` loops of the line. */
function valuesIn(commands) {
  const values = new Map();
  const add = (name, value) => { const known = values.get(name); if (known) known.add(value); else values.set(name, new Set([value])); };
  for (const { words } of commands) {
    step(words.length);
    const at = /^(?:export|declare|local|readonly|typeset)$/.test(words[0]?.text) ? 1 : 0;
    for (let i = at; i < words.length; i += 1) { const m = /^(\w+)=(.*)$/s.exec(words[i].text); if (m) add(m[1], m[2]); else if (!at || !words[i].text.startsWith('-')) break; }
    if (words[0]?.text === 'for' && words[2]?.text === 'in') for (let i = 3; i < words.length; i += 1) add(words[1].text, words[i].text);
  }
  return values;
}

const NAMED = /\$(?:(\w+)|\{(\w+)\})/g;
/** One choice of a value for each variable that `texts` name, after the other: every combination, or each value once. */
function choices(texts, values) {
  const names = new Set();
  for (const t of texts) { step(t.length); if (t.includes('$')) for (const [, a, b] of t.matchAll(NAMED)) if (values.has(a ?? b)) names.add(a ?? b); }
  if (!names.size) return [];
  const lists = [...names].map((name) => ({ name, list: values.get(name) }));
  const all = lists.reduce((n, { list }) => Math.min(n * list.length, MAX_COPIES + 1), 1);
  const count = all <= MAX_COPIES ? all : lists.reduce((n, { list }) => Math.max(n, list.length), 0);
  return Array.from({ length: count }, (_, copy) => {
    step(lists.length);
    let turn = copy;
    return new Map(lists.map(({ name, list }) => { const value = list[turn % list.length]; if (all <= MAX_COPIES) turn = Math.floor(turn / list.length); return [name, value]; }));
  });
}
const put = (text, chosen) => { step(text.length + 1); return text.includes('$') ? text.replace(NAMED, (whole, a, b) => { const value = chosen.get(a ?? b); if (value === undefined) return whole; step(value.length); return value; }) : text; };
/** A word without quotes is split where the value has spaces, and one that comes out empty is no word. */
function putWord(w, chosen) {
  const text = put(w.text, chosen);
  if (text === w.text || w.quoted) return [{ ...w, text }];
  return text.trim() ? text.split(/\s+/).filter(Boolean).map((t) => ({ text: t, quoted: false })) : [{ text: ' ', quoted: false }];
}

/** The commands with the values of the line in place of its variables: one command for each value a variable takes. */
function withValues(commands) {
  const raw = valuesIn(commands);
  if (!raw.size) return commands;
  const lists = new Map([...raw].map(([name, set]) => [name, [...set]]));
  // A value can name another variable of the line, and that one a third.
  const values = new Map([...lists].map(([name, list]) => {
    const seen = new Set();
    for (const v of list) {
      const chosen = seen.size < MAX_COPIES ? choices([v], lists) : [];
      if (chosen.length) for (const c of chosen) seen.add(put(v, c)); else seen.add(v);
    }
    return [name, [...seen]];
  }));
  return commands.flatMap((c) => {
    const chosen = choices([...c.words.map((w) => w.text), ...c.writes, ...c.reads], values);
    return chosen.length ? chosen.map((x) => ({ words: c.words.flatMap((w) => putWord(w, x)), writes: c.writes.map((t) => put(t, x)), reads: c.reads.map((t) => put(t, x)) })) : [c];
  });
}
export const commandsOf = (text) => withValues(commandsIn(text));

function commandsIn(text, depth = 0) {
  step(text.length);
  const { commands, inner } = split(text);
  if (depth >= MAX_DEPTH) return commands;
  const nested = commands.flatMap((c) => {
    if (!c.words.some((w) => RUNS_TEXT.has(baseName(w.text)))) return [];
    return c.words.filter((w) => w.quoted && /\s/.test(w.text)).flatMap((w) => commandsIn(w.text, depth + 1));
  });
  return [...commands, ...nested, ...inner.flatMap((t) => commandsIn(t, depth + 1))];
}
