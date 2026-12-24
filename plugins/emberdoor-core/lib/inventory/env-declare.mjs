/**
 * Which environment variables a file declares, and whether a value is there. Never the value.
 *
 * Each reader returns `{ names: [{ name, line, value }], malformed: [line], unread: [line] }` where
 * `value` is `present`, `empty` or `reference`. A name is kept only from a line that is understood
 * whole. Any other line gives its number and nothing else: in `malformed` for that line alone, in
 * `unread` when the reader lost its place there and takes nothing more from the block or the file.
 * Pure; no I/O.
 */
import { bareName, declaredName, variableName } from './names.mjs';
import { ODD, closing, isEnd, linesOf, stateOf, uncomment, yamlState } from './scalars.mjs';

const result = () => ({ names: [], malformed: [], unread: [] });

/** A pair with a name no program could use, such as `MY-NAME=x`: wrong, and surely not a piece of a value. */
const isOtherPair = (name, value) => /^[A-Za-z0-9_.-]+$/.test(name) && value !== '' && !/^=+$|["'`]|\\$/.test(value);

/**
 * The last line of a quoted value that starts at `lines[i]` and the text after its closing quote, or
 * null when it cannot be told where the value ends: no closing quote, a `\"` that ends a line (an
 * escape for some programs and the end of a path for others), or a closing quote that looks like the
 * opening one of the next pair.
 */
function quotedValue(lines, i, value) {
  const quote = value[0];
  for (let j = i, text = value, from = 1; ; from = 0) {
    if (ODD.test(lines[j])) return null;
    const end = closing(text, quote, from);
    if (/\\["'`]\s*$/.test(uncomment(text))) return null;
    if (end !== -1) {
      const pairOpens = j > i && /^\s*(?:export\s+)?[A-Za-z_]\w*\s*=\s*$/.test(text.slice(0, end));
      return pairOpens || !isEnd(text.slice(end + 1)) ? null : { last: j, state: j > i ? 'present' : stateOf(text.slice(1, end), { literal: quote === "'" }) };
    }
    j += 1;
    if (j >= lines.length) return null;
    text = lines[j];
  }
}

const oddQuotes = (s) => ['"', '`', "'"].some((q) => (s.replace(/\\./g, '').replace(/(?<=\w)'(?=\w)/g, '').split(q).length - 1) % 2 === 1);

/** A command, a list or an object that goes on below: `A=$(cat <<EOF`, `A={`. */
const staysOpen = (s) => /<</.test(s) || ['()', '{}', '[]'].some(([open, close]) => s.split(open).length > s.split(close).length);

/**
 * `.env` files. After a line that is no pair the reader waits for a blank line or a comment: the
 * lines below may be the rest of a value somebody pasted. After an open quote or bracket, or a key without its
 * end, it takes nothing more from the file.
 */
export function dotenv(text) {
  const out = result();
  const lines = linesOf(text);
  let sure = true;
  const doubt = (i) => { out.malformed.push(i + 1); sure = false; };
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (ODD.test(lines[i])) { doubt(i); continue; }
    if (line === '' || line.startsWith('#')) { sure = true; continue; }
    const eq = line.indexOf('=');
    if (!sure || eq < 1) { doubt(i); continue; }
    const written = line.slice(0, eq).trim();
    const exported = /^export\s/.test(written);
    const name = exported ? written.slice(6).trim() : written;
    const value = line.slice(eq + 1).trim();
    const at = i + 1;
    if (value === '' || value.startsWith('# ') || (value.startsWith('#') && /\s/.test(line[eq + 1]))) {
      if (bareName(name)) out.names.push({ name, line: at, value: 'empty' }); else doubt(i);
      continue;
    }
    if (!declaredName(name) || /^=+$/.test(value)) { if (isOtherPair(name, value)) out.malformed.push(at); else doubt(i); continue; }
    if (/^["'`]/.test(value)) {
      const got = quotedValue(lines, i, value);
      if (!got) { out.unread.push(at); break; }
      out.names.push({ name, line: at, value: got.state });
      i = got.last;
      continue;
    }
    const bare = value[0] === '#' ? `#${uncomment(value.slice(1))}` : uncomment(value); // `A=#x` is a value for some programs
    if (/-----BEGIN /.test(value)) {
      while (i < lines.length && !/-----END /.test(lines[i])) i += 1;
      if (i >= lines.length) { out.unread.push(at); break; }
    } else if (oddQuotes(bare) || staysOpen(bare)) { out.unread.push(at); break; }
    // `export A=1 B=2` is a line of a shell, with more names than one.
    else if (/\s/.test(bare) && (exported || /\s[A-Za-z_]\w*=/.test(bare))) { out.malformed.push(at); continue; }
    out.names.push({ name, line: at, value: stateOf(bare) });
    // The next line may go on with the value or not, and programs differ.
    if (bare.endsWith('\\') && !bare.endsWith('\\\\')) sure = false;
  }
  return out;
}

/** The words of a Dockerfile instruction, or null when a quote stays open. */
function wordsOf(body) {
  const words = [];
  let start = -1;
  let quote = null;
  for (let i = 0; i < body.length; i += 1) {
    const c = body[i];
    if (quote) { if (c === '\\' && quote === '"') i += 1; else if (c === quote) quote = null; continue; }
    if (/\s/.test(c)) { if (start >= 0) words.push(body.slice(start, i)); start = -1; continue; }
    if (start < 0) start = i;
    if (c === '"' || c === "'") quote = c; else if (c === '\\') i += 1;
  }
  if (quote) return null;
  if (start >= 0) words.push(body.slice(start));
  return words;
}

const unquoted = (s) => (/^(["']).*\1$/.test(s) && s.length > 1 && closing(s, s[0], 1) === s.length - 1 ? { bare: s.slice(1, -1), literal: s[0] === "'" } : { bare: s, literal: false });
const valueOf = (s) => { const { bare, literal } = unquoted(s); return stateOf(bare, { literal }); };

/** The pairs of one `ENV` or `ARG`, or null when a word of it is not understood. */
function instruction(kind, words) {
  if (!words?.length) return null;
  if (kind === 'ENV' && !words[0].includes('=')) { // `ENV NAME the rest is the value`
    return words.length > 1 && declaredName(words[0]) ? [{ name: words[0], value: 'present' }] : null;
  }
  if (kind === 'ARG' && words.length === 1 && !words[0].includes('=')) return declaredName(words[0]) ? [{ name: words[0], value: 'empty' }] : null;
  const pairs = words.map((word) => {
    const eq = word.indexOf('=');
    const name = eq < 1 ? null : word.slice(0, eq);
    const value = name === null ? null : valueOf(word.slice(eq + 1));
    return name !== null && (value === 'empty' ? bareName(name) : declaredName(name)) ? { name, value } : null;
  });
  return pairs.includes(null) ? null : pairs;
}

const CONTINUED = /\\[ \t]*$/;

/** `ENV` and `ARG` of a Dockerfile, with their continuation lines. The text of an inline file is passed over. */
export function dockerfile(text) {
  const out = result();
  const lines = linesOf(text);
  const otherEscape = /^\s*#\s*escape\s*=\s*`/im.test(text.slice(0, 1000));
  for (let i = 0; i < lines.length; i += 1) {
    if (skippable(lines[i])) continue;
    const at = i + 1;
    const parts = [];
    for (;; i += 1) {
      const comment = parts.length > 0 && skippable(lines[i]);
      if (!comment) parts.push(lines[i].replace(CONTINUED, ''));
      if ((!comment && !CONTINUED.test(lines[i])) || i + 1 >= lines.length) break;
    }
    const m = /^\s*(ENV|ARG)\s/i.exec(parts[0]);
    if (m) {
      const body = [parts[0].slice(m[0].length), ...parts.slice(1)].join(' ');
      const pairs = ODD.test(body) || (otherEscape && /[`\\]/.test(body)) ? null : instruction(m[1].toUpperCase(), wordsOf(body));
      if (pairs) for (const p of pairs) out.names.push({ ...p, line: at }); else out.malformed.push(at);
      continue;
    }
    for (const [, dash, , word] of parts.join(' ').matchAll(/<<(-?)(["']?)([A-Za-z_]\w*)\2/g)) {
      const ends = (l) => (dash ? l.replace(/^\t+/, '') : l) === word;
      i += 1;
      while (i < lines.length && !ends(lines[i])) i += 1;
      if (i >= lines.length) out.unread.push(at);
    }
  }
  return out;
}

const indentOf = (line) => /^ */.exec(line)[0].length;
const skippable = (line) => /^\s*(?:#|$)/.test(line);
const BLOCK_SCALAR = /(?::|-)\s+[|>][+-]?\d?[+-]?\s*(?:#.*)?$/;
/** Up to the quote that starts a value: `- key: "`. */
const QUOTED_VALUE = /^\s*(?:-\s+)*(?:[\w./-]+\s*:\s+)?(?=["'])/;

/**
 * The line where a quoted text that opens on line `i` at `column` closes, or `lines.length` when it
 * does not, or when something other than a comment follows it on a later line.
 */
function closesAt(lines, i, column) {
  const quote = lines[i][column];
  for (let j = i, from = column + 1; j < lines.length; j += 1, from = 0) {
    const end = closing(lines[j], quote, from, { doubled: true });
    if (end !== -1) return j > i && !/^[\s,:\]}]*(?:#.*)?$/.test(lines[j].slice(end + 1)) ? lines.length : j;
  }
  return lines.length;
}

/**
 * The mappings and lists named by `keys` (`env`, `environment`, `variables`) in a YAML file of any
 * tool. It is a reader of those blocks and not a YAML parser: a block written in a form it does not
 * read is listed in `unread`, by line.
 */
export function yamlBlocks(text, keys) {
  const out = result();
  const lines = linesOf(text);
  const start = new RegExp(`^( *)(?:- +)*(["']?)(?:${keys.join('|')})\\2 *:(?: +(.*))?$`);
  for (let i = 0; i < lines.length; i += 1) {
    if (skippable(lines[i])) continue;
    const m = ODD.test(lines[i]) ? null : start.exec(lines[i]);
    if (!m) {
      const quoted = QUOTED_VALUE.exec(lines[i]);
      if (quoted) {
        const end = closesAt(lines, i, quoted[0].length);
        if (end >= lines.length) out.unread.push(i + 1);
        i = end;
      // The text of `- run: |` is deeper than `run`, and its sibling keys are not part of it.
      } else if (BLOCK_SCALAR.test(lines[i])) i = lastDeeper(lines, i, /:\s+[|>][^:]*$/.test(lines[i]) ? lines[i].search(/[^ -]/) : indentOf(lines[i]));
      continue;
    }
    const rest = uncomment(m[3] ?? '');
    if (rest === '' || /^&\S+$/.test(rest)) i = readBlock(lines, i, lines[i].search(/[^ -]/), out);
    else if (/^[{[*&!|>"']/.test(rest) && !/^(?:\{\s*\}|\[\s*\])$/.test(rest)) out.unread.push(i + 1);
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
  if (j < lines.length && /^ *\t/.test(lines[j])) { out.unread.push(i + 1); return i; } // YAML has no tabs here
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
    const end = pastQuotes(lines, j, lastDeeper(lines, j, child));
    const below = lines.slice(j + 1, end + 1).filter((l) => !skippable(l));
    const text = lines[j].slice(list ? child + 1 : child).trim();
    const item = ODD.test(lines[j]) ? null : list ? listItem(text, below) : mapItem(text, below);
    if (item === 'open') { // a quoted text over more lines, at any indent
      out.unread.push(j + 1);
      last = Math.max(end, closesAt(lines, j, lines[j].indexOf(text, child) + openQuote(text)));
      j = last;
      continue;
    }
    if (item === null) out.malformed.push(j + 1);
    else if (item === 'unread') out.unread.push(j + 1);
    else out.names.push({ ...item, line: j + 1 });
    last = end;
    j = end;
  }
  return last;
}

/** Where the quote of an open value is: the first of a list item, or the first after `name:`. */
const openQuote = (text) => { const key = /^(["'])[A-Za-z0-9_.-]+\1\s*:/.exec(text)?.[0].length ?? 0; return key + text.slice(key).search(/["']/); };

/** `end`, or the line where a quoted text that opens between `i` and `end` closes. */
function pastQuotes(lines, i, end) {
  let last = end;
  for (let k = i + 1; k <= last; k += 1) {
    const quoted = QUOTED_VALUE.exec(lines[k]);
    if (quoted) { k = closesAt(lines, k, quoted[0].length); last = Math.max(last, k); }
  }
  return last;
}

function mapItem(text, below) {
  if (/^<<\s*:/.test(text)) return 'unread';
  const m = /^(["']?)([A-Za-z0-9_.-]+)\1\s*:(?:\s+(.*))?$/.exec(text);
  const name = m && declaredName(m[2]);
  if (!name) return null;
  const state = yamlState(m[3] ?? '');
  if (state === null || state === 'open') return state;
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
    const state = yamlState(below[at].slice(below[at].indexOf(':') + 1));
    return { name, value: state === 'empty' && indentOf(below[at + 1] ?? '') <= indentOf(below[at]) ? 'empty' : state === 'reference' ? state : 'present' };
  }
  let item = uncomment(text);
  if (/^["']/.test(text)) {
    const end = closing(text, text[0], 1, { doubled: true });
    if (end === -1) return 'open';
    if (!isEnd(text.slice(end + 1))) return null;
    item = text.slice(1, end);
  }
  const eq = item.indexOf('=');
  if (eq === -1) return bareName(item) && !below.length ? { name: item, value: 'reference' } : null; // passed on from the machine that runs it
  const name = item.slice(0, eq);
  const value = stateOf(item.slice(eq + 1).trim());
  if (!(value === 'empty' ? bareName(name) : declaredName(name))) return null;
  return { name, value: value === 'empty' && below.length ? 'present' : value };
}
