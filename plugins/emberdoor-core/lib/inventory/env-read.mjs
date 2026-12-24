/**
 * Where code reads environment variables: names and lines, by the patterns of
 * data/inventory-rules.json. Text is matched, not parsed, so a read inside a comment or a string is
 * listed too. A default written beside the read is noticed and never quoted. Pure; no I/O.
 */
import { variableName } from './names.mjs';

const MAX_READS = 5000;
/** The argument of a read when it is a plain quoted text. */
const ARGUMENT = /\s*[bru]?(["'`])([^"'`\n]{0,200})\1/y;
/** What can stand between a read and a default for it: closing signs, a cast, a call such as `.trim()`. */
const AFTER_READ = /(?:[\s)\]]|!(?!=))*(?:(?:\?\.|\.)(?!unwrap_or|orElse|getOrElse)\w+(?:\([^()\n]{0,200}\))?|as\s+\w+)?/y;
const FALLBACK = /(?:\|\||\?\?=?|\?:|\bor\b|=(?![=>])|\.(?:unwrap_or|orElse|getOrElse)\w*\()/y;
const SECOND_ARGUMENT = /\s*,/y;
const LITERAL = /\s*(?:[bruf]{0,2}(["'`])(?!\1(?!\1))|\d)/y;
const TERNARY = /\?(?![.?:])/y;
/** A default that surely holds no literal: an empty text, a constant, another name, or an empty call. */
const HARMLESS = /\s*(?:(?:""|''|``|[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*)\s*(?=[;,)\]}]|$|\n)|(?=\)))/y;
const BLOCK_DEFAULT = /\s*\)\s*(?:\{|do\b)/y;
const MAX_STEPS = 50;
const GOES_ON = /\s*(?:\|\||\?|\+|:|\.|&&|\bor\b|["'`])/y;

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

/**
 * Whether a value may be written beside a read that ends at `index`. What is not surely harmless
 * counts as a value. `inCall`: the read is a call that is still open, so a second argument is a default.
 */
function hasDefault(text, index, inCall = false) {
  if (inCall) {
    if (at(BLOCK_DEFAULT, text, index) && text.slice(Math.max(0, index - 260), index).includes('.fetch(')) return true;
    const second = at(SECOND_ARGUMENT, text, index);
    if (second) return !isHarmless(text, index + second[0].length);
  }
  let i = index;
  let steps = 0;
  for (let step = at(AFTER_READ, text, i); step && step[0] !== ''; step = at(AFTER_READ, text, i)) {
    i += step[0].length;
    if ((steps += 1) > MAX_STEPS) return true;
  }
  if (text[i] === ',') return at(LITERAL, text, i + 1) !== null;
  if (at(TERNARY, text, i)) return true;
  const fallback = at(FALLBACK, text, i);
  return fallback !== null && !isHarmless(text, i + fallback[0].length);
}

function isHarmless(text, index) {
  const m = at(HARMLESS, text, index);
  return m !== null && (/[;,)\]}]/.test(text[index + m[0].length] ?? '') || at(GOES_ON, text, index + m[0].length) === null);
}

const PART = /^\s*(?:([A-Za-z_]\w*)\s*(?::\s*[A-Za-z_$][\w$]*\s*)?(?:=\s*(0|""|[A-Za-z_$][\w$.]*)\s*)?|\.\.\.\s*[\w$]+\s*)$/;

/**
 * `const { A, B = 'x', ...rest } = process.env`: the strings are blanked before the names are cut. A
 * list with anything else in it, a comment included, gives no name. Returns the places it has read.
 */
function destructured(text, add) {
  const read = new Set();
  for (const m of text.matchAll(/\{([^{}]{0,2000})\}\s*(?::[^=\n{}]{0,200})?=\s*(?:process|import\.meta|Bun)\.env\b(?!\s*(?:\?\.|\.|\[))/g)) {
    read.add(m.index + m[0].length);
    const body = m[1].replace(/(["'`])(?:\\.|(?!\1)[^\\\n])*\1/g, (s) => (s.length > 2 ? '0' : '""'));
    const parts = body.split(',').filter((p) => p.trim() !== '').map((p) => PART.exec(p));
    if (parts.includes(null)) { add(null, m.index, true); continue; }
    for (const p of parts) add(p[1] ?? null, m.index, p[2] === '0');
  }
  return read;
}

/**
 * `{ reads: [{ name, line }], dynamic: [line], literalDefault, cut }`, or null for a language with no
 * reader. `cut` is true when the file holds more reads than are listed.
 */
export function envReads(text, language, rules) {
  const reader = readerOf(rules, language);
  if (!reader) return null;
  const lineAt = lineCounter(text);
  const reads = new Map();
  const dynamic = new Set();
  let literalDefault = false;
  let cut = false;
  const add = (raw, index, literal = false) => {
    literalDefault ||= literal;
    const name = raw === null ? null : variableName(raw);
    const line = lineAt(index);
    if (reads.size + dynamic.size >= MAX_READS) { cut = true; return; }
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
    add(arg ? arg[2] : null, m.index, arg ? hasDefault(text, end + arg[0].length, m[0].endsWith('(')) : /["'`]/.test(text.slice(end, end + 200)));
  }
  const whole = reader.destructured ? destructured(text, add) : new Set();
  for (const re of reader.bare) for (const m of text.matchAll(re)) {
    if (!whole.has(m.index + m[0].length)) add(null, m.index); // the right-hand side of a list of names is not the whole environment handed on
  }
  return { reads: [...reads.values()].sort((a, b) => a.line - b.line), dynamic: [...dynamic].sort((a, b) => a - b), literalDefault, cut };
}

/** YAML without its comment lines; the line numbers stay. */
const withoutComments = (text) => text.replace(/^[ \t]*#.*$/gm, '');

/** `${NAME}` in a compose file, with its default; `$$` is an escaped dollar. */
export function composeReads(whole) {
  const text = withoutComments(whole);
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
export function workflowReads(whole) {
  const text = withoutComments(whole);
  const lineAt = lineCounter(text);
  const reads = [];
  for (const m of text.matchAll(/\$\{\{([^}\n]{0,500})\}\}/g)) {
    for (const n of m[1].matchAll(/\benv\.([A-Za-z_]\w*)/g)) { const name = variableName(n[1]); if (name) reads.push({ name, line: lineAt(m.index) }); }
  }
  return { reads, dynamic: [], literalDefault: false };
}

/**
 * `$NAME` and `${NAME}` in shell text. Most of them are the script's own variables, and some can be
 * part of a value, so they are candidates: the caller keeps only names that a file declares. Returns
 * `{ found: [{ name, line }], cut }`.
 */
export function shellCandidates(text) {
  const lineAt = lineCounter(text);
  const seen = new Map();
  for (const m of text.matchAll(/\$\{?([A-Za-z_]\w*)/g)) {
    const key = `${m[1]}\0${lineAt(m.index)}`;
    if (seen.has(key)) continue;
    if (seen.size >= MAX_READS) return { found: [...seen.values()], cut: true };
    seen.set(key, { name: m[1], line: lineAt(m.index) });
  }
  return { found: [...seen.values()], cut: false };
}
