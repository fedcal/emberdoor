import { ok, cnm, guard, dict } from './result.mjs';
import { decodeText, normalizeNewlines } from './text.mjs';

/**
 * OpenStep-style `project.pbxproj` tokenizer and a tree reader. Not an Xcode
 * project model: it yields punctuation, strings and (optionally) a nested
 * dictionary/array tree, nothing more. `/* ... *\/` and `//` comments are dropped.
 */

const PUNCT = new Set(['{', '}', '(', ')', '=', ';', ',']);
const BARE = /[A-Za-z0-9_$/.:*+-]/;
const MAX_DEPTH = 256;

function lineOf(text, index) {
  let n = 1;
  for (let i = 0; i < index; i += 1) if (text[i] === '\n') n += 1;
  return n;
}

const SIMPLE_ESCAPES = { n: '\n', t: '\t', r: '\r', '"': '"', '\\': '\\', "'": "'" };

export function tokenizePbxproj(input) {
  return guard(() => {
    const decoded = decodeText(input);
    if (!decoded.ok) return decoded;
    const text = normalizeNewlines(decoded.value);
    const tokens = [];
    let i = 0;
    while (i < text.length) {
      const c = text[i];
      if (/\s/.test(c)) { i += 1; continue; }
      if (c === '/' && text[i + 1] === '*') {
        const end = text.indexOf('*/', i + 2);
        if (end === -1) return cnm('unterminated-comment', 'block comment is never closed', lineOf(text, i));
        i = end + 2;
        continue;
      }
      if (c === '/' && text[i + 1] === '/') {
        const end = text.indexOf('\n', i);
        i = end === -1 ? text.length : end;
        continue;
      }
      if (PUNCT.has(c)) { tokens.push({ type: c }); i += 1; continue; }
      if (c === '"') {
        let value = '';
        let j = i + 1;
        let closed = false;
        while (j < text.length) {
          if (text[j] === '"') { closed = true; break; }
          if (text[j] === '\\') {
            const e = text[j + 1];
            if (e === undefined) break;
            value += SIMPLE_ESCAPES[e] ?? `\\${e}`;
            j += 2;
          } else {
            value += text[j];
            j += 1;
          }
        }
        if (!closed) return cnm('unterminated-string', 'quoted string is never closed', lineOf(text, i));
        tokens.push({ type: 'string', value, quoted: true });
        i = j + 1;
        continue;
      }
      if (BARE.test(c)) {
        let j = i;
        while (j < text.length && BARE.test(text[j])) j += 1;
        tokens.push({ type: 'string', value: text.slice(i, j), quoted: false });
        i = j;
        continue;
      }
      return cnm('bad-character', `unexpected character ${JSON.stringify(c)}`, lineOf(text, i));
    }
    return ok(tokens);
  });
}

class TreeError extends Error {
  constructor(detail) { super(detail); }
}

function value(tokens, state, depth) {
  if (depth > MAX_DEPTH) throw new TreeError('nesting too deep');
  const t = tokens[state.i];
  if (!t) throw new TreeError('input ended inside a value');
  state.i += 1;
  if (t.type === 'string') return t.value;
  if (t.type === '{') {
    const out = dict();
    while (tokens[state.i]?.type !== '}') {
      const k = tokens[state.i];
      if (!k) throw new TreeError('dictionary is never closed');
      if (k.type !== 'string') throw new TreeError(`expected a key, found "${k.type}"`);
      state.i += 1;
      if (tokens[state.i]?.type !== '=') throw new TreeError(`expected "=" after key "${k.value}"`);
      state.i += 1;
      out[k.value] = value(tokens, state, depth + 1);
      if (tokens[state.i]?.type !== ';') throw new TreeError(`expected ";" after key "${k.value}"`);
      state.i += 1;
    }
    state.i += 1;
    return out;
  }
  if (t.type === '(') {
    const out = [];
    while (tokens[state.i]?.type !== ')') {
      if (!tokens[state.i]) throw new TreeError('array is never closed');
      out.push(value(tokens, state, depth + 1));
      if (tokens[state.i]?.type === ',') state.i += 1;
      else if (tokens[state.i]?.type !== ')') throw new TreeError('expected "," or ")" in array');
    }
    state.i += 1;
    return out;
  }
  throw new TreeError(`unexpected "${t.type}"`);
}

export function parsePbxproj(input) {
  return guard(() => {
    const tokens = tokenizePbxproj(input);
    if (!tokens.ok) return tokens;
    const state = { i: 0 };
    try {
      if (tokens.value[0]?.type !== '{') return cnm('bad-pbxproj', 'root is not a dictionary');
      const root = value(tokens.value, state, 0);
      if (state.i !== tokens.value.length) return cnm('bad-pbxproj', 'content after the root dictionary');
      return ok(root);
    } catch (error) {
      if (error instanceof TreeError) return cnm('bad-pbxproj', error.message);
      throw error;
    }
  });
}
