/**
 * Which environment variables a file declares, and whether a value is there. Never the value.
 *
 * Each reader returns `{ names: [{ name, line, value }], malformed: [line], unread: [line] }` where
 * `value` is `present`, `empty` or `reference` (it only names another variable). A line that cannot
 * be understood gives its number and nothing else. Pure; no I/O.
 */
import { variableName } from './names.mjs';

const result = () => ({ names: [], malformed: [], unread: [] });

/** `present`, `empty` or `reference`, from the text after the separator. */
function valueState(raw) {
  const s = raw.trim();
  if (s === '' || s.startsWith('#')) return 'empty';
  const quote = s[0] === '"' || s[0] === "'" ? s[0] : null;
  const bare = quote ? s.slice(1, s.indexOf(quote, 1) === -1 ? undefined : s.indexOf(quote, 1)) : s.replace(/\s#.*$/, '').trim();
  if (bare === '' || (!quote && (bare === '~' || bare === 'null'))) return 'empty';
  if (/^\$(?:[A-Za-z_]\w*|\{[A-Za-z_]\w*\})$/.test(bare)) return 'reference';
  if (/^\$\{\{[^{}'"]*\}\}$/.test(bare)) return 'reference'; // a workflow expression with no literal in it
  return 'present';
}

/** `.env` files. A quoted value may span lines; one that never closes ends the reading there. */
export function dotenv(text) {
  const out = result();
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (line === '' || line.startsWith('#')) continue;
    const eq = line.indexOf('=');
    const name = eq < 1 ? null : variableName(line.slice(0, eq).replace(/^export\s+/, '').trim());
    if (name === null) { out.malformed.push(i + 1); continue; }
    const at = i + 1;
    const value = line.slice(eq + 1).trim();
    const quote = /^["'`]/.exec(value)?.[0];
    if (quote) {
      let rest = value.slice(1);
      let end = closing(rest, quote);
      const first = end === -1 ? 'present' : rest.slice(0, end) === '' ? 'empty' : valueState(rest.slice(0, end));
      while (end === -1 && i + 1 < lines.length) { i += 1; rest = lines[i]; end = closing(rest, quote); }
      out.names.push({ name, line: at, value: first });
      if (end === -1) { out.unread.push(at); break; }
      continue;
    }
    out.names.push({ name, line: at, value: valueState(value) });
    if (/-----BEGIN /.test(value)) while (i + 1 < lines.length && !/-----END /.test(lines[i])) i += 1;
    else while (/(?:^|[^\\])\\$/.test(lines[i]) && i + 1 < lines.length) i += 1;
  }
  return out;
}

function closing(s, quote) {
  for (let i = 0; i < s.length; i += 1) {
    if (s[i] === '\\' && quote !== "'") i += 1;
    else if (s[i] === quote) return i;
  }
  return -1;
}

/** `ENV` and `ARG` of a Dockerfile, with their continuation lines. */
export function dockerfile(text) {
  const out = result();
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i += 1) {
    const m = /^\s*(ENV|ARG)\s+(.*)$/i.exec(lines[i]);
    if (!m) { while (/\\\s*$/.test(lines[i]) && i + 1 < lines.length) i += 1; continue; }
    const at = i + 1;
    let body = m[2];
    while (/\\\s*$/.test(body) && i + 1 < lines.length) { i += 1; body = `${body.replace(/\\\s*$/, '')} ${/^\s*#/.test(lines[i]) ? '\\' : lines[i].trim()}`; }
    const words = body.match(/(?:"(?:\\.|[^"\\])*"|'[^']*'|\\.|[^\s"'\\])+/g) ?? [];
    const old = m[1].toUpperCase() === 'ENV' && !/^[^\s=]+=/.test(words[0] ?? ''); // `ENV NAME the rest is the value`
    for (const word of old ? words.slice(0, 1) : words) {
      const eq = word.indexOf('=');
      const name = variableName(eq === -1 ? word : word.slice(0, eq));
      if (name === null) { if (!out.malformed.includes(at)) out.malformed.push(at); break; }
      out.names.push({ name, line: at, value: old ? valueState(words.slice(1).join(' ')) : eq === -1 ? 'empty' : valueState(word.slice(eq + 1)) });
    }
  }
  return out;
}

const indentOf = (line) => /^ */.exec(line)[0].length;
const skippable = (line) => /^\s*(?:#|$)/.test(line);
const BLOCK_SCALAR = /(?::|-)\s+[|>][+-]?\d?[+-]?\s*(?:#.*)?$/;

/**
 * The mappings and lists named by `keys` (`env`, `environment`, `variables`) in a YAML file of any
 * tool. It is a reader of those blocks and not a YAML parser: a block written in a form it does not
 * read is listed in `unread`, by line.
 */
export function yamlBlocks(text, keys) {
  const out = result();
  const lines = text.split(/\r?\n/);
  const start = new RegExp(`^( *)(?:- +)*(["']?)(?:${keys.join('|')})\\2 *:(?: +(.*))?$`);
  for (let i = 0; i < lines.length; i += 1) {
    if (skippable(lines[i])) continue;
    const m = start.exec(lines[i]);
    if (!m) {
      // The text of `- run: |` is deeper than `run`, and its sibling keys are not part of it.
      if (BLOCK_SCALAR.test(lines[i])) i = lastDeeper(lines, i, /:\s+[|>][^:]*$/.test(lines[i]) ? lines[i].search(/[^ -]/) : indentOf(lines[i]));
      continue;
    }
    const rest = (m[3] ?? '').replace(/(?:^|\s)#.*$/, '').trim();
    if (rest === '' || /^&\S+$/.test(rest)) i = readBlock(lines, i, lines[i].search(/[^ -]/), out);
    else if (/^[{[*]/.test(rest) && !/^(?:\{\s*\}|\[\s*\])$/.test(rest)) out.unread.push(i + 1);
  }
  return out;
}

/** The last line that belongs to a node which starts at line `i` with the given indent. */
function lastDeeper(lines, i, indent) {
  let last = i;
  for (let j = i + 1; j < lines.length && (lines[j].trim() === '' || indentOf(lines[j]) > indent); j += 1) if (lines[j].trim() !== '') last = j;
  return last;
}

/** Reads one block whose key is at column `column` of line `i`; returns its last line. */
function readBlock(lines, i, column, out) {
  let j = i + 1;
  while (j < lines.length && skippable(lines[j])) j += 1;
  const child = j < lines.length ? indentOf(lines[j]) : -1;
  const list = j < lines.length && /^ *-(?: |$)/.test(lines[j]);
  if (child < column || (child === column && !list)) return i;
  let last = i;
  for (; j < lines.length; j += 1) {
    if (skippable(lines[j])) continue;
    const indent = indentOf(lines[j]);
    if (indent < child || (indent === child && list && !/^ *-(?: |$)/.test(lines[j]))) break;
    last = j;
    if (indent > child) continue; // the rest of a value, or a key below one
    const end = lastDeeper(lines, j, child);
    const below = lines.slice(j + 1, end + 1).filter((l) => !skippable(l));
    const item = list ? listItem(lines[j].slice(child + 1).trim(), below) : mapItem(lines[j].trim(), below);
    if (item === null) out.malformed.push(j + 1);
    else if (item === 'unread') out.unread.push(j + 1);
    else out.names.push({ ...item, line: j + 1 });
    last = end;
    j = end;
  }
  return last;
}

function mapItem(text, below) {
  if (/^<<\s*:/.test(text)) return 'unread';
  const m = /^(["']?)([A-Za-z0-9_.-]+)\1\s*:(?:\s+(.*))?$/.exec(text);
  const name = m && variableName(m[2]);
  if (!name) return null;
  const state = valueState(m[3] ?? '');
  return { name, value: state === 'empty' && below.length ? 'present' : state };
}

function listItem(text, below) {
  const named = /^name\s*:\s+(["']?)([A-Za-z0-9_.-]+)\1\s*(?:#.*)?$/.exec(text); // `- name: X` with `value:` below it
  if (named) {
    const name = variableName(named[2]);
    if (!name) return null;
    if (below.some((l) => /^\s*valueFrom\s*:/.test(l))) return { name, value: 'reference' };
    const at = below.findIndex((l) => /^\s*value\s*:/.test(l));
    if (at === -1) return { name, value: 'empty' };
    const state = valueState(below[at].slice(below[at].indexOf(':') + 1));
    return { name, value: state === 'empty' && indentOf(below[at + 1] ?? '') > indentOf(below[at]) ? 'present' : state };
  }
  const plain = text.replace(/^(["'])(.*)\1\s*(?:#.*)?$/, '$2');
  const eq = plain.indexOf('=');
  const name = variableName(eq === -1 ? plain.replace(/\s+#.*$/, '') : plain.slice(0, eq));
  if (!name) return null;
  if (eq === -1) return { name, value: 'reference' }; // passed on from the machine that runs it
  const state = valueState(plain.slice(eq + 1));
  return { name, value: state === 'empty' && below.length ? 'present' : state };
}
