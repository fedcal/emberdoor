/**
 * The part of YAML that pipeline files use, read into plain values. Node standard library only.
 *
 *   readYaml(text) -> value     throws YamlError with the line of what it does not read
 *
 * Mappings and lists by indentation, flow lists and mappings on one line, quoted and plain scalars, block texts (| and >)
 * and comments. Anchors, aliases, tags, merge keys, several documents and a key written twice are not read: they throw, so
 * a file that uses them is "could not measure" and never a file with nothing wrong. A plain scalar stays the text that is
 * written, except true, false, null and whole numbers: `on` is a key and not a yes.
 */
const MAX_BYTES = 1_000_000;
const MAX_DEPTH = 40;

export class YamlError extends Error {
  constructor(line, what) { super(`line ${line}: ${what}`); this.name = 'YamlError'; this.line = line; }
}

/** Where a comment begins in a line, or its end. Quotes count only where a scalar can begin. */
function withoutComment(text) {
  let quote = null;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quote) {
      if (quote === '"' && c === '\\') i += 1;
      else if (c === quote) quote = null;
    } else if ((c === '"' || c === "'") && (i === 0 || /[\s:,[{-]/.test(text[i - 1]))) quote = c;
    else if (c === '#' && (i === 0 || /\s/.test(text[i - 1]))) return text.slice(0, i).trimEnd();
  }
  return text.trimEnd();
}

function plain(text, line) {
  if (/^[&*!%@`]/.test(text)) throw new YamlError(line, 'an anchor, an alias or a tag is not read');
  if (text === '' || text === '~' || text === 'null') return null;
  if (text === 'true') return true;
  if (text === 'false') return false;
  return /^-?(?:0|[1-9]\d{0,14})$/.test(text) ? Number(text) : text;
}

const ESCAPES = { n: '\n', t: '\t', r: '\r', '"': '"', '\\': '\\', '/': '/', 0: '\0', ' ': ' ' };

/** One scalar or flow value from `s.text` at `s.at`; `ends` are the characters that end a plain scalar inside a flow. */
function flow(s, ends, depth = 0) {
  const skip = () => { while (/\s/.test(s.text[s.at] ?? '')) s.at += 1; };
  const fail = (what) => { throw new YamlError(s.line, what); };
  if (depth > MAX_DEPTH) fail('too deep');
  skip();
  const c = s.text[s.at];
  if (c === '"' || c === "'") return quoted(s, c, fail);
  if (c === '[') {
    const out = [];
    s.at += 1;
    for (skip(); s.text[s.at] !== ']'; skip()) {
      out.push(flow(s, ',]', depth + 1)); skip();
      if (s.text[s.at] === ',') s.at += 1; else if (s.text[s.at] !== ']') fail('a list on one line does not end');
    }
    s.at += 1;
    return out;
  }
  if (c === '{') {
    const pairs = [];
    s.at += 1;
    for (skip(); s.text[s.at] !== '}'; skip()) {
      const key = flow(s, ':,}', depth + 1); skip();
      if (s.text[s.at] !== ':') fail('a mapping on one line has a key with no value');
      s.at += 1;
      pairs.push([String(key), flow(s, ',}', depth + 1)]); skip();
      if (s.text[s.at] === ',') s.at += 1; else if (s.text[s.at] !== '}') fail('a mapping on one line does not end');
    }
    s.at += 1;
    return Object.fromEntries(pairs);
  }
  const from = s.at;
  while (s.at < s.text.length && !ends.includes(s.text[s.at])) s.at += 1;
  return plain(s.text.slice(from, s.at).trim(), s.line);
}

function quoted(s, q, fail) {
  let out = '';
  for (s.at += 1; s.at < s.text.length; s.at += 1) {
    const c = s.text[s.at];
    if (c === q) {
      if (q === "'" && s.text[s.at + 1] === "'") { out += "'"; s.at += 1; continue; }
      s.at += 1;
      return out;
    }
    if (q === '"' && c === '\\') {
      s.at += 1;
      const e = s.text[s.at];
      const hex = { x: 2, u: 4 }[e];
      if (hex) {
        const digits = s.text.slice(s.at + 1, s.at + 1 + hex);
        if (!/^[0-9a-f]+$/i.test(digits) || digits.length !== hex) fail('an escape that is not read');
        out += String.fromCharCode(parseInt(digits, 16)); s.at += hex;
      } else if (Object.hasOwn(ESCAPES, e)) out += ESCAPES[e]; else fail('an escape that is not read');
    } else out += c;
  }
  return fail('a quoted text goes over more than one line');
}

function inline(text, line) {
  if (!/^["'[{]/.test(text)) return plain(text, line);
  const s = { text, at: 0, line };
  const value = flow(s, '');
  if (s.text.slice(s.at).trim()) throw new YamlError(line, 'something follows a value');
  return value;
}

/** `key: rest` of a line, or null when it is no mapping entry. */
function keyOf(text, line) {
  if (/^["']/.test(text)) {
    const s = { text, at: 0, line };
    const key = flow(s, '');
    const rest = /^\s*:(?:\s+(.*))?$/.exec(text.slice(s.at));
    return rest ? { key: String(key), rest: rest[1] ?? '' } : null;
  }
  const m = /^([^\s#&*!|>%@`[\]{},?-][^#]*?|-[^\s#][^#]*?)\s*:(?:\s+(.*))?$/.exec(text);
  return m && !/:\s/.test(m[1]) ? { key: m[1], rest: m[2] ?? '' } : null;
}

export function readYaml(source) {
  if (Buffer.byteLength(source) > MAX_BYTES) throw new YamlError(1, 'the file is too large');
  const raw = source.replace(/^\uFEFF/, '').split(/\r?\n/);
  const indentOf = (l) => /^ */.exec(l)[0].length;
  let at = 0;
  const fail = (what) => { throw new YamlError(at + 1, what); };

  /** The next line that says something: { indent, text }; null at the end. */
  function peek() {
    for (; at < raw.length; at += 1) {
      if (/^\s*(#.*)?$/.test(raw[at])) continue;
      if (/^ *\t/.test(raw[at])) fail('a tab in the indentation');
      if (/^(---|\.\.\.)(\s|$)/.test(raw[at])) { if (at === raw.findIndex((l) => !/^\s*(#.*)?$/.test(l)) && raw[at].trim() === '---') continue; fail('more than one document is not read'); }
      const indent = indentOf(raw[at]);
      return { indent, text: withoutComment(raw[at].slice(indent)) };
    }
    return null;
  }

  function blockText(header, parent) {
    const m = /^([|>])([+-]?)(\d?)([+-]?)$/.exec(header);
    if (!m) fail('a block text with a head that is not read');
    const lines = [];
    let indent = m[3] ? parent + Number(m[3]) : null;
    for (at += 1; at < raw.length; at += 1) {
      if (!raw[at].trim()) { lines.push(''); continue; }
      const mine = indentOf(raw[at]);
      indent ??= mine;
      if (mine < indent || mine <= parent) break;
      lines.push(raw[at].slice(indent));
    }
    while (lines.at(-1) === '') lines.pop();
    const text = m[1] === '|' ? lines.join('\n') : lines.join('\n').replace(/([^\n])\n(?=[^\n\s])/g, '$1 ').replace(/\n\n/g, '\n');
    return m[2] === '-' || m[4] === '-' || !text ? text : `${text}\n`;
  }

  /** What stands after `key:` or `- `, or the block below it. `parent` is the indentation of the key. */
  function valueOf(rest, parent, depth, isKey) {
    const text = rest.trim();
    if (/^[|>]/.test(text)) return blockText(text, parent);
    if (text) {
      const line = at + 1;
      at += 1;
      const next = peek();
      if (next && next.indent > parent) fail('a text that goes on in the next line is not read');
      return inline(text, line);
    }
    at += 1;
    const next = peek();
    // A list may stand at the same indentation as its key.
    if (next && (next.indent > parent || (isKey && next.indent === parent && /^-(\s|$)/.test(next.text)))) return block(next.indent, depth + 1);
    return null;
  }

  function list(indent, depth) {
    const out = [];
    for (let l = peek(); l && l.indent === indent && /^-(\s|$)/.test(l.text); l = peek()) {
      const inner = l.text.slice(1);
      const text = inner.trimStart();
      const column = indent + 1 + (inner.length - text.length);
      if (text && (keyOf(text, at + 1) || /^-(\s|$)/.test(text)) && !/^[|>]/.test(text)) {
        // The item is a block that begins on this line: read it as if the dash were a blank.
        raw[at] = ' '.repeat(column) + raw[at].slice(column);
        out.push(block(column, depth + 1));
      } else out.push(valueOf(text, indent, depth, false));
    }
    return out;
  }

  function mapping(indent, depth) {
    const pairs = new Map();
    for (let l = peek(); l && l.indent === indent; l = peek()) {
      const entry = keyOf(l.text, at + 1);
      if (!entry) fail('neither a key nor an item of a list');
      if (entry.key === '<<' || pairs.has(entry.key)) fail('a merge key, or a key written twice, is not read');
      pairs.set(entry.key, valueOf(entry.rest, indent, depth, true));
    }
    return Object.fromEntries(pairs);
  }

  function block(indent, depth) {
    if (depth > MAX_DEPTH) fail('too deep');
    const l = peek();
    return /^-(\s|$)/.test(l.text) ? list(indent, depth) : mapping(indent, depth);
  }

  const first = peek();
  if (!first) return null;
  const value = /^[[{]/.test(first.text) ? valueOf(first.text, first.indent, 0, false) : block(first.indent, 0);
  if (peek()) fail('the indentation does not fit');
  return value;
}
