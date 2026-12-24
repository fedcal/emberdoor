/**
 * Where code reads environment variables: names and lines, by the patterns of
 * data/inventory-rules.json. Text is matched, not parsed, so a read inside a comment or a string is
 * listed too. A default written beside the read is noticed and never quoted. Pure; no I/O.
 */
import { variableName } from './names.mjs';

const MAX_READS = 5000;
/** The argument of a read when it is a plain quoted text. */
const ARGUMENT = /\s*[bru]?(["'`])([^"'`\n]{0,200})\1/y;
/** A literal, unless it is the empty text. */
const LITERAL = '(?:[bruf]{0,2}(["\'`])(?!\\1(?!\\1))|\\d)';
const DEFAULT_AFTER = new RegExp(`[\\s)\\]!]*(?:\\|\\||\\?\\?=?|\\?:|,|\\bor\\b|=(?!=)|\\.(?:unwrap_or|orElse|getOrElse)\\()\\s*(?:String::from\\(|str\\()?${LITERAL}`, 'y');
const TERNARY_AFTER = /[^\n;?]{0,200}\?(?![.?])[^\n;]{0,200}?:\s*(["'`])(?!\1(?!\1))/y;

const compiled = new Map();
function readerOf(rules, language) {
  if (!compiled.has(language)) {
    let spec = rules.envReaders[language];
    if (spec?.like) spec = rules.envReaders[spec.like];
    const all = (list) => (list ?? []).map((p) => new RegExp(p, 'g'));
    compiled.set(language, spec ? { dot: all(spec.dot), open: all(spec.open), bare: all(spec.bare), destructured: spec.destructured === true } : null);
  }
  return compiled.get(language);
}

/** Line numbers for offsets that only grow within one pattern; each call costs a binary search. */
function lineCounter(text) {
  const starts = [0];
  for (let i = text.indexOf('\n'); i !== -1; i = text.indexOf('\n', i + 1)) starts.push(i + 1);
  return (offset) => {
    let lo = 0;
    let hi = starts.length - 1;
    while (lo < hi) { const mid = (lo + hi + 1) >> 1; if (starts[mid] <= offset) lo = mid; else hi = mid - 1; }
    return lo + 1;
  };
}

const at = (re, text, index) => { re.lastIndex = index; return re.exec(text); };
const hasDefault = (text, index) => at(DEFAULT_AFTER, text, index) !== null || at(TERNARY_AFTER, text, index) !== null;

/** `const { A, B = 'x', ...rest } = process.env`: the strings are blanked before the names are cut. */
function destructured(text, add) {
  for (const m of text.matchAll(/\{([^{}]{0,2000})\}\s*(?::[^=\n{}]{0,200})?=\s*(?:process|import\.meta|Bun)\.env\b(?!\s*(?:\?\.|\.|\[))/g)) {
    const body = m[1].replace(/(["'`])(?:\\.|(?!\1)[^\\\n])*\1/g, (s) => (s.length > 2 ? '0' : '""'));
    if (/["'`]/.test(body.replaceAll('""', ''))) { add(null, m.index, true); continue; }
    for (const part of body.split(',')) {
      if (part.trim() === '') continue;
      const p = /^\s*([A-Za-z_]\w*)\s*(?:$|:|=)/.exec(part);
      add(p ? p[1] : null, m.index, /=\s*(?:0|[^\s"])/.test(part));
    }
  }
}

/** `{ reads: [{ name, line }], dynamic: [line], literalDefault }`, or null for a language with no reader. */
export function envReads(text, language, rules) {
  const reader = readerOf(rules, language);
  if (!reader) return null;
  const lineAt = lineCounter(text);
  const reads = new Map();
  const dynamic = new Set();
  let literalDefault = false;
  const add = (raw, index, literal = false) => {
    literalDefault ||= literal;
    const name = raw === null ? null : variableName(raw);
    const line = lineAt(index);
    if (reads.size + dynamic.size >= MAX_READS) return;
    if (name === null) dynamic.add(line); else reads.set(`${name}\0${line}`, { name, line });
  };
  for (const re of reader.dot) for (const m of text.matchAll(re)) {
    const end = m.index + m[0].length;
    const name = at(/[A-Za-z_$][\w$]*/y, text, end)?.[0] ?? '';
    add(name || null, m.index, hasDefault(text, end + name.length));
  }
  for (const re of reader.open) for (const m of text.matchAll(re)) {
    const end = m.index + m[0].length;
    const arg = at(ARGUMENT, text, end);
    add(arg ? arg[2] : null, m.index, arg ? hasDefault(text, end + arg[0].length) : /^[^\n]{0,200}["'`]/.test(text.slice(end, end + 200)));
  }
  if (reader.destructured) destructured(text, add);
  for (const re of reader.bare) for (const m of text.matchAll(re)) {
    // The right-hand side of a destructuring is not the whole environment handed on.
    if (reader.destructured && /\}\s*(?::[^=\n{}]{0,200})?=\s*$/.test(text.slice(Math.max(0, m.index - 220), m.index))) continue;
    add(null, m.index);
  }
  return { reads: [...reads.values()].sort((a, b) => a.line - b.line), dynamic: [...dynamic].sort((a, b) => a - b), literalDefault };
}

/** `${NAME}` in a compose file, with its default; `$$` is an escaped dollar. */
export function composeReads(text) {
  const lineAt = lineCounter(text);
  const reads = [];
  let literalDefault = false;
  for (const m of text.matchAll(/(?<!\$)(?:\$\$)*\$\{([A-Za-z_]\w*)(?::?([-+?])([^}\n]{0,500}))?\}/g)) {
    if ((m[2] === '-' || m[2] === '+') && m[3] !== '') literalDefault = true;
    const name = variableName(m[1]);
    if (name) reads.push({ name, line: lineAt(m.index) });
  }
  return { reads, dynamic: [], literalDefault };
}

/** `env.NAME` inside a workflow expression. */
export function workflowReads(text) {
  const lineAt = lineCounter(text);
  const reads = [];
  for (const m of text.matchAll(/\$\{\{([^}\n]{0,500})\}\}/g)) {
    for (const n of m[1].matchAll(/\benv\.([A-Za-z_]\w*)/g)) { const name = variableName(n[1]); if (name) reads.push({ name, line: lineAt(m.index) }); }
  }
  return { reads, dynamic: [], literalDefault: false };
}

/**
 * `$NAME` and `${NAME}` in shell text. Most of them are the script's own variables, and some can be
 * part of a value, so they are candidates: the caller keeps only names that a file declares.
 */
export function shellCandidates(text) {
  const lineAt = lineCounter(text);
  const seen = new Map();
  for (const m of text.matchAll(/\$\{?([A-Za-z_]\w*)/g)) {
    const key = `${m[1]}\0${lineAt(m.index)}`;
    if (!seen.has(key)) seen.set(key, { name: m[1], line: lineAt(m.index) });
    if (seen.size >= MAX_READS) break;
  }
  return [...seen.values()];
}
