/**
 * Where code reads environment variables: names and lines, by the patterns of
 * data/inventory-rules.json. Text is matched, not parsed, so a read inside a comment or a string is
 * listed too. A default written beside the read is not looked at. Pure; no I/O.
 */
import { variableName } from './names.mjs';

const MAX_READS = 5000;
/** The argument of a read when it is a plain quoted text. */
const ARGUMENT = /\s*[bru]?(["'`])([^"'`\n]{0,200})\1/y;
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

const PART = /^\s*(?:([A-Za-z_]\w*)\s*(?::\s*[A-Za-z_$][\w$]*\s*)?(?:=\s*(?:0|""|[A-Za-z_$][\w$.]*)\s*)?|\.\.\.\s*[\w$]+\s*)$/;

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
    if (parts.includes(null)) { add(null, m.index); continue; }
    for (const p of parts) add(p[1] ?? null, m.index);
  }
  return read;
}

/**
 * `{ reads: [{ name, line }], dynamic: [line], cut }`, or null for a language with no
 * reader. `cut` is true when the file holds more reads than are listed.
 */
export function envReads(text, language, rules) {
  const reader = readerOf(rules, language);
  if (!reader) return null;
  const lineAt = lineCounter(text);
  const reads = new Map();
  const dynamic = new Set();
  let cut = false;
  const add = (raw, index) => {
    const name = raw === null ? null : variableName(raw);
    const line = lineAt(index);
    if (reads.size + dynamic.size >= MAX_READS) { cut = true; return; }
    if (name === null) dynamic.add(line); else reads.set(`${name}\0${line}`, { name, line });
  };
  for (const re of reader.dot) for (const m of text.matchAll(re)) {
    const end = m.index + m[0].length;
    const name = at(/[A-Za-z_$][\w$]*/y, text, end)?.[0] ?? '';
    add(name || null, m.index);
  }
  for (const re of reader.open) for (const m of text.matchAll(re)) {
    const end = m.index + m[0].length;
    const arg = at(ARGUMENT, text, end);
    add(arg ? arg[2] : null, m.index);
  }
  const whole = reader.destructured ? destructured(text, add) : new Set();
  for (const re of reader.bare) for (const m of text.matchAll(re)) {
    if (!whole.has(m.index + m[0].length)) add(null, m.index); // the right-hand side of a list of names is not the whole environment handed on
  }
  return { reads: [...reads.values()].sort((a, b) => a.line - b.line), dynamic: [...dynamic].sort((a, b) => a - b), cut };
}

/** YAML without its comment lines; the line numbers stay. */
const withoutComments = (text) => text.replace(/^[ \t]*#.*$/gm, '');

/** `${NAME}` in a compose file, with or without a default; `$$` is an escaped dollar. */
export function composeReads(whole) {
  const text = withoutComments(whole);
  const lineAt = lineCounter(text);
  const reads = [];
  for (const m of text.matchAll(/(?<!\$)(?:\$\$)*\$\{([A-Za-z_]\w*)(?::?[-+?][^}\n]{0,500})?\}/g)) {
    const name = variableName(m[1]);
    if (name) reads.push({ name, line: lineAt(m.index) });
  }
  return { reads, dynamic: [] };
}

/** `env.NAME` inside a workflow expression. */
export function workflowReads(whole) {
  const text = withoutComments(whole);
  const lineAt = lineCounter(text);
  const reads = [];
  for (const m of text.matchAll(/\$\{\{([^}\n]{0,500})\}\}/g)) {
    for (const n of m[1].matchAll(/\benv\.([A-Za-z_]\w*)/g)) { const name = variableName(n[1]); if (name) reads.push({ name, line: lineAt(m.index) }); }
  }
  return { reads, dynamic: [] };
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
