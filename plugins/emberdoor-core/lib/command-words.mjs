/**
 * A command line as programs and words, for the two rules of the industry line (lib/actuation.mjs,
 * lib/protected-data.mjs). Node standard library only.
 *
 *   commandsOf(text)   [{ words: [{ text, quoted }], writes: [file], reads: [file] }], one for each simple command
 *                      in the line, those inside `bash -c`, `ssh`, `eval`, `$( )` and backticks included.
 *
 * It reads quotes, escapes, comments and redirections, and runs nothing. A variable that gets its value in the same
 * line (`D=data; cat $D/a`, `for f in a b; do cat $f; done`) is replaced by it; any other stays as it is written.
 */
import { step } from './judge-budget.mjs';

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
    const c = text[i];
    if (c === "'") {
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

const MAX_VALUES = 20;
/** { NAME: [values] } of the assignments and the `for` loops of the line. */
function valuesIn(commands) {
  const values = new Map();
  const add = (name, value) => { const list = values.get(name) ?? []; if (list.length < MAX_VALUES && !list.includes(value)) values.set(name, [...list, value]); };
  for (const { words } of commands) {
    const at = /^(?:export|declare|local|readonly|typeset)$/.test(words[0]?.text) ? 1 : 0;
    for (const w of words.slice(at)) { const m = /^(\w+)=(.*)$/s.exec(w.text); if (m) add(m[1], m[2]); else if (!at || !w.text.startsWith('-')) break; }
    const loop = words[0]?.text === 'for' && words[2]?.text === 'in';
    if (loop) for (const w of words.slice(3)) add(words[1].text, w.text);
  }
  return values;
}

/** The commands with the values of the line in place of its variables: one command for each value a variable takes. */
function withValues(commands) {
  const values = valuesIn(commands);
  if (!values.size) return commands;
  const used = (c) => [...values.keys()].filter((n) => [...c.words.map((w) => w.text), ...c.writes, ...c.reads].some((t) => new RegExp(`\\$(?:${n}\\b|\\{${n}\\})`).test(t)));
  const put = (t, n, v) => t.replace(new RegExp(`\\$(?:${n}\\b|\\{${n}\\})`, 'g'), () => v);
  const words = (w, n, v) => { const text = put(w.text, n, v); return text === w.text || w.quoted ? [{ ...w, text }] : text.trim() ? text.split(/\s+/).filter(Boolean).map((t) => ({ text: t, quoted: false })) : [{ text: ' ', quoted: false }]; };
  const each = (c, names) => names.reduce((list, n) => list.flatMap((x) => values.get(n).map((v) => ({ words: x.words.flatMap((w) => words(w, n, v)), writes: x.writes.map((t) => put(t, n, v)), reads: x.reads.map((t) => put(t, n, v)) }))).slice(0, MAX_VALUES), [c]);
  // Twice: a value can name another variable of the line.
  return commands.flatMap((c) => each(c, used(c))).flatMap((c) => each(c, used(c)));
}
export const commandsOf = (text) => { const all = commandsIn(text); step(all.length); return withValues(all); };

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
