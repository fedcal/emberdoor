/**
 * A command line as programs and words, for the two rules of the industry line (lib/actuation.mjs,
 * lib/protected-data.mjs). Node standard library only.
 *
 *   commandsOf(text)   [{ words: [{ text, quoted }], writes: [file], reads: [file] }], one for each simple command
 *                      in the line, those inside `bash -c`, `ssh`, `eval`, `$( )` and backticks included.
 *
 * It reads quotes, escapes, comments and redirections. It expands no variable and runs nothing, so a program
 * named only by a variable is not seen: the rules that use it say so.
 */
import { step } from './judge-budget.mjs';

const MAX_DEPTH = 4;
/** Programs whose quoted argument is a command line of its own. */
const RUNS_TEXT = new Set(['bash', 'sh', 'zsh', 'dash', 'ksh', 'ash', 'fish', 'eval', 'ssh', 'su', 'watch', 'sudo', 'doas', 'docker', 'podman', 'kubectl', 'nerdctl', 'tmux', 'screen', 'script', 'nohup', 'timeout', 'env', 'xargs', 'parallel', 'pwsh', 'powershell', 'cmd', 'distrobox', 'toolbox', 'lxc', 'nix-shell', 'make', 'trap', 'expect']);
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

export function commandsOf(text, depth = 0) {
  step(text.length);
  const { commands, inner } = split(text);
  if (depth >= MAX_DEPTH) return commands;
  const nested = commands.flatMap((c) => {
    if (!c.words.some((w) => RUNS_TEXT.has(baseName(w.text)))) return [];
    return c.words.filter((w) => w.quoted && /\s/.test(w.text)).flatMap((w) => commandsOf(w.text, depth + 1));
  });
  return [...commands, ...nested, ...inner.flatMap((t) => commandsOf(t, depth + 1))];
}
