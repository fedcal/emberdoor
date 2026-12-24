/**
 * How a command or a script is read before any rule looks at it: comment lines dropped,
 * continued lines joined, substitutions taken apart, quotes and wrappers removed. The word
 * splitting is the kernel's own (lib/switchboard-write.mjs), so the gates and the scanner read a
 * command the same way. Pure; linear in the text.
 */
import { tokenize, QUOTED_GT } from '../switchboard-write.mjs';

const JOIN_LINES = 60;
const JOIN_CHARS = 8_000;
/** The longest text read as one statement: reading a line costs up to the square of its length. */
export const LINE_CHARS = 8_000;
const OVERLAP = 1_000;

export const pieces = (text) => {
  if (text.length <= LINE_CHARS) return [text];
  const out = [];
  for (let i = 0; i < text.length - OVERLAP; i += LINE_CHARS - OVERLAP) out.push(text.slice(i, i + LINE_CHARS));
  return out;
};
const MAX_DEPTH = 3;
export const TOO_DEEP = `commands nested more than ${MAX_DEPTH} deep; what lies deeper was not judged`;
export const TOO_LONG = `a statement continues over more than ${JOIN_LINES} lines or ${JOIN_CHARS} characters; it was not judged whole`;
/** A continued statement in code matters when it starts or sends something; a long literal does not. */
const ACTS = /\b(exec\w{0,8}|spawn\w{0,8}|system|popen|Popen|run\w{0,20}|call|check_call|check_output|create_subprocess_\w{1,10}|eval|Function|fetch|request|Request|post|put|patch|urlopen)\s{0,3}\(/;

const EXT = { js: 'js', mjs: 'js', cjs: 'js', ts: 'js', jsx: 'js', mts: 'js', cts: 'js', tsx: 'js', py: 'py', sh: 'sh', bash: 'sh', zsh: 'sh', ps1: 'pwsh', psm1: 'pwsh', cmd: 'pwsh', bat: 'pwsh' };

/** 'sh' | 'pwsh' | 'js' | 'py' | 'other', from the name and the `#!` line. */
export function languageOf(file, text) {
  const ext = /\.([a-z0-9]+)$/i.exec(file)?.[1]?.toLowerCase();
  if (EXT[ext]) return EXT[ext];
  const bang = /^#![^\n]{0,200}/.exec(text)?.[0] ?? '';
  if (/python/.test(bang)) return 'py';
  if (/node|deno|bun/.test(bang)) return 'js';
  if (/pwsh|powershell/.test(bang)) return 'pwsh';
  if (/sh\b/.test(bang)) return 'sh';
  return 'other';
}

/**
 * Lines that are only a comment are blanked. A trailing comment is left: telling it apart from
 * the same characters inside a string needs a parser, and guessing wrong hides code.
 */
function blankComments(lines, lang) {
  if (lang === 'js') {
    const out = [...lines];
    for (let i = 0; i < out.length; i += 1) {
      if (/^\s*\/\//.test(out[i]) || /^\s*\/\*[^*`'"]*\*\/\s*$/.test(out[i])) out[i] = '';
      else if (/^\s*\/\*\*?\s*$/.test(out[i])) {
        let j = i + 1;
        while (j < out.length && /^\s*\*(?!\/)/.test(out[j]) && !out[j].includes('*/')) j += 1;
        if (j < out.length && /^\s*\*\/\s*$/.test(out[j])) { out.fill('', i, j + 1); i = j; }
      }
    }
    return out;
  }
  return lines.map((l) => (/^\s*#/.test(l) ? '' : l));
}

/** How many brackets a line leaves open, skipping quoted text. */
function depthChange(line) {
  let depth = 0;
  let quote = null;
  for (let i = 0; i < line.length; i += 1) {
    const c = line[i];
    if (quote) { if (c === '\\') i += 1; else if (c === quote) quote = null; }
    else if (c === '"' || c === "'" || c === '`') quote = c;
    else if (c === '(' || c === '[' || c === '{') depth += 1;
    else if (c === ')' || c === ']' || c === '}') depth -= 1;
  }
  return depth;
}

const STRINGS = /(["'`])(?:\\.|(?!\1)[^\\])*\1/g;

/** [{ text, line }]: one entry per statement, with the line it starts on. */
export function statements(text, lang) {
  const lines = blankComments(text.replace(/\r\n?/g, '\n').split('\n'), lang);
  const code = lang === 'js' || lang === 'py';
  const out = [];
  for (let i = 0; i < lines.length; i += 1) {
    const line = i + 1;
    let joined = lines[i];
    // Only calls are joined in code: a block opened by `{` is not one statement.
    let open = code ? depthChange(joined) : 0;
    for (let n = 0; i + 1 < lines.length; n += 1) {
      const end = joined.trimEnd();
      let next = null;
      if (!code && /(\\|`)$/.test(end) && !(lang === 'sh' && end.endsWith('`'))) next = end.slice(0, -1);
      else if (code && end.endsWith('\\')) next = end.slice(0, -1);
      else if (!code && /(\||&&)$/.test(end)) next = end;
      else if (code && open > 0 && /[([,=+:.{]$|["'`)\]}]$|\w$/.test(end) && !/\)\s*\{$|=>\s*\{$/.test(end)) next = end;
      if (next === null) break;
      if (n >= JOIN_LINES || joined.length >= JOIN_CHARS) {
        // A call written inside a string of the literal is data, not something the statement does.
        if (!code || ACTS.test(joined.slice(0, JOIN_CHARS).replace(STRINGS, '""'))) out.cut = TOO_LONG;
        break;
      }
      i += 1;
      open += code ? depthChange(lines[i]) : 0;
      joined = `${next} ${lines[i].trimStart()}`;
    }
    if (joined.trim()) for (const piece of pieces(joined)) out.push({ text: piece, line });
  }
  return out;
}

/** The text with `$(…)`, `<(…)` and backticks lifted out, and what was in them. */
export function substitutions(line) {
  const parts = [];
  let out = '';
  let single = false;
  let double = false;
  for (let i = 0; i < line.length; i += 1) {
    const c = line[i];
    if (c === '\\' && !single) { out += c + (line[i + 1] ?? ''); i += 1; continue; }
    if (c === "'" && !double) single = !single;
    else if (c === '"' && !single) double = !double;
    const opens = !single && (c === '$' || c === '<') && line[i + 1] === '(' && line[i + 2] !== '(';
    if (opens) {
      let depth = 0;
      let quote = null;
      let j = i + 1;
      for (; j < line.length; j += 1) {
        const d = line[j];
        if (quote) { if (d === '\\' && quote === '"') j += 1; else if (d === quote) quote = null; }
        else if (d === '"' || d === "'") quote = d;
        else if (d === '(') depth += 1;
        else if (d === ')' && (depth -= 1) === 0) break;
      }
      out += `__SUB${parts.length}__`;
      parts.push(line.slice(i + 2, j));
      i = j;
    } else if (!single && c === '`') {
      const j = line.indexOf('`', i + 1);
      if (j === -1) { out += c; continue; }
      out += `__SUB${parts.length}__`;
      parts.push(line.slice(i + 1, j));
      i = j;
    } else out += c;
  }
  return { text: out, parts };
}

const WRAPPERS = new Set(['sudo', 'doas', 'env', 'nohup', 'command', 'exec', 'time', 'nice', 'timeout', 'stdbuf', 'setsid', 'builtin', 'busybox', 'then', 'do', 'else', 'if', 'while', '!', '{', '&']);
/** Options of a wrapper that take the next word. */
const VALUED = { sudo: /^-[ugpCDhrtT]$|^--(user|group)$/, doas: /^-[uC]$/, env: /^-[uCS]$/, nice: /^-n$/, timeout: /^-[sk]$/, stdbuf: /^-[ioe]$/ };

/** An argument written back so that a shell reading keeps it one word. */
export const quoted = (a) => (/^[\w@%+=:,./~-]+$/.test(a) ? a : `'${String(a).replaceAll("'", "'\\''")}'`);

export const baseName = (word) => String(word).split(/[\\/]/).pop().toLowerCase().replace(/\.(exe|cmd|bat)$/, '');

/** One stage of a pipeline: { name, args, word, outputs, inputs }. */
export function stageOf(words) {
  const outputs = [];
  const inputs = [];
  const rest = [];
  for (let i = 0; i < words.length; i += 1) {
    const w = words[i];
    const out = /^(?:\d*|&)>{1,2}[|!]?(.*)$/.exec(w);
    if (w.startsWith('<<<')) inputs.push(w.slice(3) || words[(i += 1)] || '');
    else if (w.startsWith('<<')) continue;
    else if (w.startsWith('<')) { const t = w.slice(1) || words[(i += 1)]; if (t) inputs.push(t); }
    else if (out) { const t = out[1] || words[(i += 1)] || ''; if (!t.startsWith('&')) outputs.push(t); }
    else rest.push(w);
  }
  let at = 0;
  let wrapper = null;
  const wrappers = [];
  while (at < rest.length) {
    const w = rest[at];
    const name = baseName(w);
    if (/^[A-Za-z_]\w*\+?=/.test(w) || /^\$[\w:]+=/.test(w)) at += 1;
    else if (WRAPPERS.has(name) && at + 1 < rest.length) { wrapper = name; wrappers.push(name); at += 1; }
    else if (wrapper && w.startsWith('-')) at += VALUED[wrapper]?.test(w) ? 2 : 1;
    else if (wrapper === 'timeout' && /^\d+(\.\d+)?[smhd]?$/.test(w)) at += 1;
    else break;
  }
  const word = rest[at] ?? '';
  return { name: baseName(word), word, args: rest.slice(at + 1), outputs, inputs, wrappers };
}

/* The word splitting has already read `\\"` and `\\\\` inside double quotes: stripping them again would
 * take one level from the script handed to a nested shell. */
const unescape = (w, pwsh) => (pwsh ? w.replace(/\\/g, '/') : w.replace(/\\([^"\\$`])/g, '$1')).split(QUOTED_GT).join('>');

/** Pipelines of one line: each a list of stages. A `(`, `;`, `&&` or `||` ends a pipeline. */
export function pipelines(line, pwsh = false) {
  const { segments, meta } = tokenize(line, { dqEscapes: !pwsh });
  const out = [];
  let group = null;
  segments.forEach((words, i) => {
    if (!group || meta[i - 1].end !== '|') { group = []; out.push(group); }
    group.push(stageOf(words.map((w) => unescape(w, pwsh))));
  });
  return out;
}

/**
 * The commands a line holds, substitutions first: `[{ pipes, subs }]`, where `subs[n]` is the
 * reading of what `__SUBn__` stands for.
 */
export function readCommand(line, { pwsh = false, depth = 0 } = {}) {
  const lifted = pwsh ? { text: line, parts: [] } : substitutions(line);
  const subs = depth >= MAX_DEPTH ? [] : lifted.parts.map((p) => readCommand(p, { pwsh, depth: depth + 1 }));
  return {
    pipes: pipelines(lifted.text, pwsh),
    subs,
    cut: (depth >= MAX_DEPTH && lifted.parts.length > 0) || subs.some((r) => r.cut),
  };
}

/**
 * A line with an odd quote may close a string opened on an earlier line or in an earlier
 * sentence: what follows the quote is then command text, so it is read that way too.
 */
export function variants(line) {
  const out = [line];
  for (const quote of ['"', "'"]) {
    const at = line.indexOf(quote);
    if (at !== -1 && (line.split(quote).length - 1) % 2 === 1) out.push(line.slice(at + 1));
  }
  return out;
}

/** Quoted strings of a code statement, and each list of strings joined as an argument vector. */
export function literals(statement) {
  const out = [];
  // The space after a string is taken one way only: two ways make a list with no `]` never end.
  const lists = statement.match(/\[\s*(?:(["'])(?:\\.|(?!\1)[^\\\n])*\1\s*(?:,\s*)?){2,}[^\]\n]{0,400}\]/g) ?? [];
  for (const list of lists) {
    const words = [...list.matchAll(/(["'])((?:\\.|(?!\1)[^\\\n])*)\1/g)].map((m) => (/\s/.test(m[2]) ? `'${m[2]}'` : m[2]));
    out.push(words.join(' '));
  }
  for (const m of statement.matchAll(/(["'`])((?:\\.|(?!\1)[^\\])*)\1/g)) {
    if (m[2].length > 3) out.push(m[2].replace(/\\n/g, '\n').replace(/\\(["'`\\])/g, '$1'));
  }
  return out;
}
