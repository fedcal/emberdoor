import { ok, cnm, guard, dict } from './result.mjs';
import { decodeText, normalizeNewlines } from './text.mjs';

/**
 * XML tokenizer and a plist reader built on it. This is NOT a validator: it does
 * not check that tags nest, that names are legal, or that a DTD is satisfied.
 * Entity references in text and attributes are decoded for the five predefined
 * entities and numeric references only. A DOCTYPE is skipped and never fetched or
 * expanded, so external entities and entity-expansion bombs have no effect.
 * Binary `bplist00` input is could-not-measure, and so are a repeated attribute, a declared
 * encoding that the bytes are not in, and more tokens or attributes than the bounds allow.
 */

const NAMED = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

export function decodeEntities(s) {
  let bad = null;
  const value = s.replace(/&(#x[0-9a-fA-F]+|#[0-9]+|[A-Za-z]+);/g, (m, body) => {
    if (body[0] === '#') {
      const cp = body[1] === 'x' ? parseInt(body.slice(2), 16) : parseInt(body.slice(1), 10);
      if (!(cp > 0 && cp <= 0x10ffff) || (cp >= 0xd800 && cp <= 0xdfff)) { bad = m; return m; }
      return String.fromCodePoint(cp);
    }
    if (!(body in NAMED)) { bad = m; return m; }
    return NAMED[body];
  });
  return bad === null ? ok(value) : cnm('unknown-entity', `unsupported entity ${bad}`);
}

const NAME = /[^\s/>=<"']+/y;

export const MAX_TOKENS = 4_000_000;
export const MAX_ATTRIBUTES = 1000;

function lineAt(text, index) {
  let n = 1;
  for (let i = 0; i < index; i += 1) if (text[i] === '\n') n += 1;
  return n;
}

function skipDoctype(text, start) {
  let depth = 0;
  let quote = null;
  for (let i = start; i < text.length; i += 1) {
    const c = text[i];
    if (quote) { if (c === quote) quote = null; continue; }
    if (c === '"' || c === "'") quote = c;
    else if (c === '[') depth += 1;
    else if (c === ']') depth -= 1;
    else if (c === '>' && depth <= 0) return i + 1;
  }
  return -1;
}

function readTag(text, start) {
  // text[start] === '<' and the next char starts a name
  let i = start + 1;
  const isClose = text[i] === '/';
  if (isClose) i += 1;
  NAME.lastIndex = i;
  const nameMatch = NAME.exec(text);
  if (!nameMatch) return cnm('bad-tag', 'tag has no name', lineAt(text, start));
  const name = nameMatch[0];
  i = NAME.lastIndex;
  const attrs = dict();
  let count = 0;
  for (;;) {
    while (/\s/.test(text[i] ?? '')) i += 1;
    if (i >= text.length) return cnm('unterminated-tag', `<${name}> is never closed`, lineAt(text, start));
    if (text[i] === '>') return ok({ name, attrs, isClose, selfClose: false, end: i + 1 });
    if (text[i] === '/' && text[i + 1] === '>') return ok({ name, attrs, isClose, selfClose: true, end: i + 2 });
    if (isClose) return cnm('bad-tag', 'closing tag has content', lineAt(text, i));
    NAME.lastIndex = i;
    const attr = NAME.exec(text);
    if (!attr) return cnm('bad-attribute', 'unexpected character in tag', lineAt(text, i));
    i = NAME.lastIndex;
    while (/\s/.test(text[i] ?? '')) i += 1;
    if (text[i] !== '=') return cnm('bad-attribute', `attribute "${attr[0]}" has no value`, lineAt(text, i));
    i += 1;
    while (/\s/.test(text[i] ?? '')) i += 1;
    const q = text[i];
    if (q !== '"' && q !== "'") return cnm('bad-attribute', `attribute "${attr[0]}" value is not quoted`, lineAt(text, i));
    const close = text.indexOf(q, i + 1);
    if (close === -1) return cnm('unterminated-attribute', `attribute "${attr[0]}" is never closed`, lineAt(text, i));
    const val = decodeEntities(text.slice(i + 1, close));
    if (!val.ok) return val;
    if (attr[0] in attrs) return cnm('duplicate-attribute', `attribute "${attr[0]}" is written twice`, lineAt(text, i));
    count += 1;
    if (count > MAX_ATTRIBUTES) return cnm('too-many-attributes', `<${name}> has more than ${MAX_ATTRIBUTES} attributes`, lineAt(text, start));
    attrs[attr[0]] = val.value;
    i = close + 1;
  }
}

function until(text, i, terminator, type) {
  const end = text.indexOf(terminator, i);
  return end === -1 ? cnm(`unterminated-${type}`, `${type} is never closed`, lineAt(text, i)) : end;
}

/** Why the XML declaration cannot be true of the bytes that were decoded, or null. */
function wrongEncoding(text, used) {
  const declared = /^<\?xml\s[^>]*?\sencoding\s*=\s*["']([^"']*)["']/.exec(text)?.[1].toLowerCase();
  if (declared === undefined || used === 'string') return null;
  if (used.startsWith('utf-16')) return declared === 'utf-16' || declared === used ? null : declared;
  if (declared === 'utf-8' || declared === 'utf8') return null;
  // An 8-bit ASCII superset reads the same as UTF-8 only while every character is ASCII.
  // eslint-disable-next-line no-control-regex
  return /^(us-ascii|ascii|iso-8859-\d+|windows-125\d)$/.test(declared) && /^[\x00-\x7f]*$/.test(text) ? null : declared;
}

export function tokenizeXml(input, { maxTokens = MAX_TOKENS } = {}) {
  return guard(() => {
    const decoded = decodeText(input);
    if (!decoded.ok) return decoded;
    const text = normalizeNewlines(decoded.value);
    const mismatch = wrongEncoding(text, decoded.encoding);
    if (mismatch !== null) return cnm('encoding-mismatch', `the file declares ${mismatch} and is not in it`);
    const tokens = [];
    let i = 0;
    while (i < text.length) {
      if (tokens.length >= maxTokens) return cnm('too-many-tokens', `more than ${maxTokens} XML tokens`);
      if (text[i] !== '<') {
        let end = text.indexOf('<', i);
        if (end === -1) end = text.length;
        const decodedText = decodeEntities(text.slice(i, end));
        if (!decodedText.ok) return { ...decodedText, line: lineAt(text, i) };
        tokens.push({ type: 'text', value: decodedText.value });
        i = end;
        continue;
      }
      let end;
      if (text.startsWith('<!--', i)) {
        end = until(text, i + 4, '-->', 'comment');
        if (typeof end !== 'number') return end;
        tokens.push({ type: 'comment', value: text.slice(i + 4, end) });
        i = end + 3;
      } else if (text.startsWith('<![CDATA[', i)) {
        end = until(text, i + 9, ']]>', 'cdata');
        if (typeof end !== 'number') return end;
        tokens.push({ type: 'cdata', value: text.slice(i + 9, end) });
        i = end + 3;
      } else if (text.startsWith('<?', i)) {
        end = until(text, i + 2, '?>', 'processing-instruction');
        if (typeof end !== 'number') return end;
        tokens.push({ type: 'pi', value: text.slice(i + 2, end) });
        i = end + 2;
      } else if (text.startsWith('<!DOCTYPE', i)) {
        end = skipDoctype(text, i + 9);
        if (end === -1) return cnm('unterminated-doctype', 'DOCTYPE is never closed', lineAt(text, i));
        tokens.push({ type: 'doctype', value: text.slice(i + 9, end - 1).trim() });
        i = end;
      } else {
        const tag = readTag(text, i);
        if (!tag.ok) return tag;
        const t = tag.value;
        if (t.isClose) tokens.push({ type: 'close', name: t.name });
        else tokens.push({ type: t.selfClose ? 'selfclose' : 'open', name: t.name, attrs: t.attrs });
        i = t.end;
      }
    }
    return ok(tokens);
  });
}

/* ----------------------------------------------------------------- plist */

class PlistError extends Error {
  constructor(reason, detail) { super(detail); this.reason = reason; }
}

function plistValue(tokens, state) {
  const t = tokens[state.i];
  if (!t) throw new PlistError('unexpected-end', 'plist ended inside a value');
  state.i += 1;
  if (t.type === 'selfclose') {
    if (t.name === 'true') return true;
    if (t.name === 'false') return false;
    if (t.name === 'dict') return dict();
    if (t.name === 'array') return [];
    if (t.name === 'string') return '';
    throw new PlistError('bad-plist', `unexpected <${t.name}/>`);
  }
  if (t.type !== 'open') throw new PlistError('bad-plist', 'expected a value element');
  if (t.name === 'dict') {
    const out = dict();
    while (tokens[state.i]?.type !== 'close') {
      const k = tokens[state.i];
      if (!k) throw new PlistError('unexpected-end', 'dict is never closed');
      if (k.type !== 'open' || k.name !== 'key') throw new PlistError('bad-plist', 'expected <key> in dict');
      const key = leafText(tokens, state, 'key');
      out[key] = plistValue(tokens, state);
    }
    expectClose(tokens, state, 'dict');
    return out;
  }
  if (t.name === 'array') {
    const out = [];
    while (tokens[state.i]?.type !== 'close') {
      if (!tokens[state.i]) throw new PlistError('unexpected-end', 'array is never closed');
      out.push(plistValue(tokens, state));
    }
    expectClose(tokens, state, 'array');
    return out;
  }
  state.i -= 1;
  const body = leafText(tokens, state, t.name);
  switch (t.name) {
    case 'string': return body;
    case 'integer':
      if (!/^[+-]?\d+$/.test(body.trim())) throw new PlistError('bad-plist', `bad integer "${body}"`);
      return Number(body.trim());
    case 'real': {
      const n = Number(body.trim());
      if (body.trim() === '' || Number.isNaN(n)) throw new PlistError('bad-plist', `bad real "${body}"`);
      return n;
    }
    case 'date': return { date: body.trim() };
    case 'data': return { data: body.replace(/\s+/g, '') };
    default: throw new PlistError('bad-plist', `unsupported element <${t.name}>`);
  }
}

function leafText(tokens, state, name) {
  state.i += 1; // the open token
  let body = '';
  while (tokens[state.i] && (tokens[state.i].type === 'text' || tokens[state.i].type === 'cdata')) {
    body += tokens[state.i].value;
    state.i += 1;
  }
  expectClose(tokens, state, name);
  return body;
}

function expectClose(tokens, state, name) {
  const t = tokens[state.i];
  if (!t || t.type !== 'close' || t.name !== name) throw new PlistError('bad-plist', `expected </${name}>`);
  state.i += 1;
}

/**
 * Read an XML property list into plain values. dict -> null-prototype object,
 * array -> array, <date> -> { date }, <data> -> { data } (base64 text, not decoded).
 */
export function parsePlist(input) {
  return guard(() => {
    const tokens = tokenizeXml(input);
    if (!tokens.ok) return tokens;
    const meaningful = tokens.value.filter((t) => (
      t.type !== 'comment' && t.type !== 'pi' && t.type !== 'doctype' && !(t.type === 'text' && t.value.trim() === '')));
    const first = meaningful[0];
    if (!first || first.type !== 'open' || first.name !== 'plist') return cnm('not-a-plist', 'root element is not <plist>');
    const body = meaningful.slice(1);
    const state = { i: 0 };
    try {
      const value = plistValue(body, state);
      expectClose(body, state, 'plist');
      if (state.i !== body.length) return cnm('bad-plist', 'content after </plist>');
      return ok(value);
    } catch (error) {
      if (error instanceof PlistError) return cnm(error.reason, error.message);
      throw error;
    }
  });
}
